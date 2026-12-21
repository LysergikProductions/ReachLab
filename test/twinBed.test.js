import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 as V } from 'three'
import { DT, G } from '../src/spec.js'
import { van, mixedVan, saltFreight, mixedFreight } from '../src/shipment.js'
import { obb, palletBox } from '../src/geometry.js'
import { createBed, stepBed } from '../src/suspension.js'
import { bedAt, bedShare, joint, deckProfile, floorHeight, floorVelocity, wheelTerrain } from '../src/dockSurface.js'
import { advanceStock, solvePair, stockContacts, syncBedCargo, wake } from '../src/stock.js'
import { jointSound } from '../src/acoustics.js'
import { roadGrip } from '../src/snow.js'

const near = (a, b, tol = 1e-8) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
function rig() {
  const cfg = { suspension: true, palletMu: 0.4, snow: true, mu: 0.8, slope: 0 }
  return {
    cfg, clock: 0, motion: 0, awake: new Set(), fixed: [], wheels: [],
    dockBed: createBed(cfg), mixedBed: createBed(cfg, mixedVan),
    stock: [...saltFreight(cfg), ...mixedFreight(cfg)].map(palletBox),
  }
}

test('Each deployed leveler follows its own bed, including wheel, snow and lip sound probes', () => {
  const s = rig(), n = new V()
  Object.assign(s.dockBed, { y: -0.09, slope: -0.004, vy: 0.025, slopeV: 0.001 })
  Object.assign(s.mixedBed, { y: 0.14, slope: 0.002, vy: -0.06, slopeV: -0.002 })
  s.jointHits = 0
  s.jointTime = -Infinity
  for (const bed of [s.dockBed, s.mixedBed]) {
    const z = bed.centre, w = { x: 0, wet: 0 }, x = (joint.hinge + joint.toe) / 2
    assert.equal(bedAt(s, z + 1.4), null)
    assert.equal(bedAt(s, z + 1.4, 0.2), bed)
    near(wheelTerrain(s, -22, z, n, 0.127), bed.y - 4 * bed.slope)
    near(-n.x / n.y, bed.slope)
    near(floorHeight(s, joint.end, z), deckProfile(s, bed).endY)
    near(floorVelocity(s, x, z), 0.5 * (bed.vy - 0.22 * bed.slopeV))
    near(floorVelocity(s, -22, z), bed.vy - 4 * bed.slopeV)
    roadGrip(s, w, joint.toe + 0.01, z)
    assert.ok(w.onPlate && w.onSnow)
    roadGrip(s, w, joint.toe - 0.01, z)
    assert.ok(!w.onPlate && !w.onSnow)
    jointSound(s, w, joint.toe + 0.01, z, 10000)
    jointSound(s, w, joint.toe - 0.01, z, 10000)
    s.clock += 0.1
  }
  assert.equal(s.jointHits, 2)
  assert.equal(bedShare(s, -20, mixedVan.centre, s.dockBed), 0)
  assert.equal(bedShare(s, -20, 12), 0)
})

test('Manifest preload, wheel forces and unloading reactions are independent at each door', () => {
  const s = rig(), a = s.dockBed, b = s.mixedBed
  assert.notEqual(a.referenceN, b.referenceN)
  s.wheels.push({ surfaceX: -20, surfaceZ: mixedVan.centre, normal: 40000 })
  for (let i = 0; i < 240; i++) {
    stepBed(s, [])
    stepBed(s, [], b)
  }
  near(a.loadN, a.referenceN)
  near(b.cargoN, b.referenceN)
  near(b.truckN, 40000)
  near(a.y, 0)
  near(a.frontY, 0)
  assert.ok(b.y < -0.01)
  const unloaded = s.stock.shift()
  s.onFoot = true
  s.parkedWheels = s.wheels
  for (let i = 0; i < 240; i++) {
    stepBed(s, [])
    stepBed(s, [], b)
  }
  near(a.truckN, 0)
  near(a.referenceN - a.cargoN, unloaded.p.mass * G)
  near(b.truckN, 40000)
  assert.ok(a.y > 0.002 && b.y < -0.01)
})

test('Sleeping, waking and settling freight follows the moving mixed bed alone', () => {
  const s = rig(), d = s.mixedBed
  const salt = s.stock[0], box = s.stock.find(b => b.p.kind === 'cartons')
  Object.assign(d, { y: 0.1, slope: 0.002, vy: 0.035, slopeV: 0.001 })
  syncBedCargo(s, null, d)
  near(salt.p.y, 0)
  near(box.p.y, floorHeight(s, box.p.x, box.p.z))
  const a = wake(s, box), w = d.slopeV / (1 + d.slope ** 2)
  near(a.omega.z, w)
  near(a.v.y + G * DT, d.vy + w * (a.com.x - van.mouth))
  for (let i = 0; i < 110; i++) {
    const contacts = [], before = { ...d }
    stockContacts(s, contacts)
    if (!i) assert.ok(contacts.length === 4 && contacts.every(c => bedAt(s, c.cargoZ) === d))
    for (let j = 0; j < 25; j++) for (const c of contacts) solvePair(c)
    d.y += d.vy * DT
    d.slope += d.slopeV * DT
    advanceStock(s, contacts)
    syncBedCargo(s, before, d)
    s.clock += DT
  }
  assert.equal(s.awake.size, 0)
  near(salt.p.y, 0)
  near(box.p.y, floorHeight(s, box.p.x, box.p.z), 0.0004)
})

test('A sprung sidewall outside the plate footprint retains its trailer velocity and reaction', () => {
  const s = rig(), d = s.mixedBed
  d.vy = -0.04
  d.slopeV = 0.003
  const p = mixedFreight().find(item => item.kind === 'cartons')
  const edge = d.centre + joint.halfWidth + 0.02
  const box = palletBox({ ...p, y: 0.5 })
  box.o.z = box.p.z = edge - box.c
  const wall = obb(new V(p.x, 1, edge + 0.04), new Quaternion(), 2, 2, 0.08, 'trailer wall')
  Object.assign(wall, { sprung: true, bedCentre: d.centre })
  s.fixed = [wall]
  s.stock = [box]
  wake(s, box)
  const contacts = []
  stockContacts(s, contacts)
  assert.ok(contacts.length > 0)
  for (const c of contacts) {
    assert.equal(bedAt(s, c.point.z), null)
    assert.equal(c.cargoZ, d.centre)
    near(c.t.goal * c.t.n.y + c.u.goal * c.u.n.y, d.vy + d.slopeV * (c.point.x - van.mouth))
    // A vertical friction reaction at this wall loads only its own suspension.
    c.t.p = c.t.n.y * 500 * DT
    c.u.p = c.u.n.y * 500 * DT
  }
  stepBed(s, contacts)
  stepBed(s, contacts, d)
  near(s.dockBed.cargoN, 0)
  near(d.cargoN, contacts.length * 500)
})
