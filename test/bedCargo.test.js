import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { DT, G } from '../src/spec.js'
import { van, saltFreight } from '../src/shipment.js'
import { freight } from '../src/freight.js'
import { palletBox } from '../src/geometry.js'
import { floorHeight } from '../src/dockSurface.js'
import { vertical } from '../src/loadScale.js'
import { advanceStock, solvePair, stockContacts, syncBedCargo, wake } from '../src/stock.js'
import { Sim } from '../src/physics.js'

// Prescribe heave and pitch independently of the suspension tuning. These
// tests use the same contact rows and time step as the live truck.
function rig(items = [saltFreight()[4]]) {
  const s = {
    stock: items.map(palletBox), awake: new Set(), fixed: [], motion: 0, clock: 0,
    cfg: { slope: 0, palletMu: 0.4, suspension: true, dockJoints: true },
    dockBed: { y: 0.105, slope: 0.003, vy: 0.035, slopeV: 0.001 },
  }
  syncBedCargo(s)
  return s
}
function tick(s) {
  const contacts = []
  stockContacts(s, contacts)
  for (let j = 0; j < 25; j++) {
    for (let k = 0; k < contacts.length; k++) solvePair(contacts[j % 2 ? k : contacts.length - 1 - k])
  }
  const d = s.dockBed, before = { ...d }
  d.y += d.vy * DT
  d.slope += d.slopeV * DT
  advanceStock(s, contacts)
  syncBedCargo(s, before)
  s.clock += DT
  return contacts
}
const support = contacts => contacts.reduce((force, c) => force + vertical(c) / DT, 0)
const gap = (s, p) => p.y - floorHeight(s, p.x, p.z)
const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, a + ' vs ' + b)

test('Sleeping freight stays registered with the pitching bed without waking the warehouse', () => {
  const stock = saltFreight()
  const rack = freight('cartons', 2000, { x: 1, y: 1.6, z: 5, yaw: 0.5 })
  const s = rig([...stock, rack]), original = s.stock.at(-1).o.clone()
  const d = s.dockBed
  for (let i = 0; i < 1200; i++) {
    const before = { ...d }
    d.y = 0.12 * Math.sin(i / 180)
    d.slope = 0.006 * Math.cos(i / 140)
    syncBedCargo(s, before)
  }
  assert.equal(s.awake.size, 0)
  assert.ok(s.stock.at(-1).o.equals(original))
  for (const b of s.stock.slice(0, -1)) {
    assert.equal(b.body, null)
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const point = new V(b.p.x, b.p.y, b.p.z)
        .addScaledVector(b.e[0], i * b.l[0]).addScaledVector(b.e[2], j * b.l[2])
      near(gap(s, point), 0)
    }
  }
})

test('Waking inherits bed velocity. Partial support transfers only the residual impulse', () => {
  const s = rig(), b = s.stock[0], d = s.dockBed
  const a = wake(s, b), w = d.slopeV / (1 + d.slope ** 2)
  near(a.omega.z, w)
  near(a.v.x, -w * (a.com.y - d.y))
  near(a.v.y + G * DT, d.vy + w * (a.com.x - van.mouth))
  a.v.y += G * DT * 0.45
  const contacts = tick(s)
  assert.equal(contacts.length, 4)
  assert.ok(contacts.every(c => Number.isFinite(c.cargoX) && Number.isFinite(c.cargoZ)))
  near(support(contacts) / (b.p.mass * G), 0.55, 0.001)
  a.v.y += 0.45
  near(support(tick(s)), 0)
  assert.ok(gap(s, b.p) > 0.001)
  for (let j = 0; j < 240; j++) tick(s)
  assert.equal(s.awake.size, 0)
  near(gap(s, b.p), 0, 0.0004)
  const com = a.c.clone().applyQuaternion(b.q).add(b.p)
  near(a.com.distanceTo(com), 0)
})

test('Loose drums and carton pallets also ride a raised trailer', () => {
  for (const kind of ['drum', 'cartons']) {
    const s = rig([freight(kind, 2000, { x: -22, y: 0, z: 5, yaw: 0 })])
    const b = s.stock[0]
    wake(s, b)
    near(support(tick(s)) / (b.p.mass * G), 1, 0.002)
    for (let i = 0; i < 110; i++) tick(s)
    assert.equal(s.awake.size, 0)
    near(gap(s, b.p), 0, 0.0004)
  }
})

test('Live Dockstocker picks up and replaces a lot on a sprung trailer 80 mm above the dock', () => {
  const s = new Sim({ spawn: 'trailer', trailerHeight: 80, snow: false, suspension: true, dockJoints: true })
  const lot = s.stock.find(b => b.p.lot === 1), x = lot.o.x
  const d = s.dockBed, kg = lot.p.mass
  let shared = false
  function run(ticks, controls, go = () => true) {
    for (let i = 0; i < ticks && go(); i++) {
      s.step(controls)
      if (s.pickup?.state === 'shared') shared = true
    }
  }
  run(3000, { drive: 0.55 }, () => s.o.x > x + 6.5)
  run(3000, { drive: 0.16 }, () => s.o.x > x + 2.5)
  run(160, { brake: true })
  assert.ok(d.y < 0.075)
  run(120, { lift: 1 })
  run(180, {})
  assert.ok(shared)
  assert.equal(s.load?.uid, lot.p.uid)
  near(s.netKg, kg, 2)
  near((d.referenceN - d.cargoN) / G, kg, 2)
  run(900, { lift: -1, fine: true }, () => s.h > 0.095)
  run(180, {})
  run(700, { drive: -1, fine: true })
  run(250, { brake: true })
  const landed = s.stock.find(b => b.p.uid === lot.p.uid)
  assert.ok(landed && !s.awake.has(landed))
  near(gap(s, landed.p), 0, 0.0005)
  near(s.netKg, 0, 1)
  near(d.cargoN, d.referenceN, 1)
})
