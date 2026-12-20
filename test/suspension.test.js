import test from 'node:test'
import assert from 'node:assert/strict'
import { DT, G } from '../src/spec.js'
import { saltFreight, van, manifest } from '../src/shipment.js'
import { createBed, stepBed } from '../src/suspension.js'
import { joint } from '../src/dockSurface.js'

const near = (x, y, error = 1e-8) =>
  assert.ok(Math.abs(x - y) <= error, `${x} differs from ${y} by more than ${error}`)
function rig(settings = {}) {
  const cfg = { spawn: 'trailer', trailerHeight: 0, suspension: true, ...settings }
  return {
    cfg, dockBed: createBed(cfg), stock: saltFreight(cfg).map(p => ({ o: p, p })),
    awake: new Set(), wheels: [],
  }
}
const wheel = (surfaceX, normal, surfaceZ = van.centre) => ({ surfaceX, normal, surfaceZ })
function step(s, n, contacts = []) {
  for (let i = 0; i < n; i++) stepBed(s, contacts)
  return s.dockBed
}

test('Configured height is the full manifest datum, for either sign and any packaging', () => {
  for (const trailerHeight of [-160, 0, 160]) {
    const s = rig({ trailerHeight, palletKg: 40, bagG: 100, wrapKg: 1.5 })
    s.wheels.push(wheel(-10, 23000), wheel(-16, 23000, van.centre + 3))
    const b = step(s, 480)
    near(b.cargoN, G * manifest(s.cfg).total)
    near(b.truckN, 0)
    near(b.y, trailerHeight / 1000)
    near(b.frontY, b.y)
    near(b.vy, 0)
    near(b.slope, 0)
  }
})

test('A truck depresses the end it occupies and a stopped van settles without drift', () => {
  const s = rig()
  s.wheels.push(wheel(-19.5, 45000))
  const b = step(s, 1)
  assert.ok(b.vy < 0 && b.y > -0.001)
  const previous = b.y, slope = b.slope
  step(s, 1)
  near((b.y - previous) / DT, b.vy)
  near((b.slope - slope) / DT, b.slopeV)
  step(s, 720)
  assert.ok(b.y < -0.01 && b.y > -0.04 && b.frontY > 0)
  near(b.vy, 0, 1e-6)
  s.wheels[0].surfaceX = -33
  step(s, 720)
  assert.ok(b.frontY < -0.005 && b.y > 0)
  near(b.frontY, b.y - van.length * b.slope)
  s.wheels = []
  step(s, 720)
  near(b.y, 0)
  near(b.frontY, 0)
})

test('The plate transmits its lever share at the lip, including hull reactions', () => {
  const a = rig(), b = rig()
  const { toe, hinge } = joint
  a.wheels.push(wheel((hinge + toe) / 2, 40000))
  const hull = {
    bedX: (hinge + toe) / 2, bedZ: van.centre,
    normal: { axis: { y: 1 }, lambda: 5000 * DT },
    sideways: { axis: { y: 0 }, lambda: 0 }, longitudinal: { axis: { y: 0 }, lambda: 0 },
  }
  b.wheels.push(wheel(toe, 22500))
  step(a, 120, [hull])
  step(b, 120)
  near(a.dockBed.truckN, 22500)
  near(a.dockBed.y, b.dockBed.y)
  near(a.dockBed.slope, b.dockBed.slope)
})

test('Active cargo counts only remaining floor support, even at partial transfer', () => {
  const s = rig()
  const box = s.stock[0], weight = box.p.mass * G
  s.awake.add(box)
  s.wheels.push(wheel(box.o.x, weight * 0.75))
  const contact = {
    pair: true, cargoX: box.o.x, cargoZ: box.o.z,
    normal: { n: { y: 1 }, p: weight * 0.25 * DT },
    t: { n: { y: 0 }, p: 0 }, u: { n: { y: 0 }, p: 0 },
  }
  const b = step(s, 240, [contact])
  near(b.cargoN, b.referenceN - weight * 0.75)
  near(b.loadN, b.referenceN)
  near(b.y, 0)
  near(b.frontY, 0)
  s.wheels[0].normal = 0
  step(s, 240)
  near(b.cargoN, b.referenceN - weight)
  assert.ok(b.y > 0.002)
})

test('Waking every pallet together preserves the loaded response without contact oscillation', () => {
  const active = rig(), sleeping = rig(), b = active.dockBed
  active.awake = new Set(active.stock)
  const contacts = active.stock.map(({ p }) => ({
    pair: true, cargoX: p.x, cargoZ: p.z, velocity: 0,
    normal: { n: { y: 1 }, p: 0 }, t: { n: { y: 0 }, p: 0 }, u: { n: { y: 0 }, p: 0 },
  }))
  const axle = wheel(-18.4, 0)
  active.wheels.push(axle)
  sleeping.wheels.push(axle)
  for (let i = 0; i < 720; i++) {
    axle.normal = Math.min(1, i / 180) * 45000
    // One ideal sticking floor contact per pallet. The solver advances the
    // cargo to the last known bed velocity before the next suspension step.
    for (const [j, c] of contacts.entries()) {
      const p = active.stock[j].p
      p.y = b.y + b.slope * (p.x - van.mouth)
      const vy = b.vy + b.slopeV * (p.x - van.mouth)
      c.normal.p = p.mass * (vy - c.velocity + G * DT)
      assert.ok(c.normal.p > 0)
      c.velocity = vy
    }
    stepBed(active, contacts)
    stepBed(sleeping, [])
    near(b.y, sleeping.dockBed.y)
    near(b.frontY, sleeping.dockBed.frontY)
  }
  near(b.vy, 0, 1e-6)
})

test('Empty trailer rebounds smoothly and rigid mode still reports current reactions', () => {
  const s = rig({ trailerHeight: -80 })
  s.stock.length = 0
  const b = step(s, 1)
  assert.ok(b.y > -0.08 && b.y < -0.078)
  step(s, 480)
  assert.ok(b.y > -0.03 && b.y < 0)
  assert.ok(b.frontY > -0.07 && b.frontY < b.y)
  near(b.vy, 0, 1e-6)
  s.cfg.suspension = false
  s.wheels.push(wheel(-21, 45000))
  step(s, 15)
  near(b.loadN, 45000)
  near(b.y, -0.08)
  near(b.frontY, -0.08)
  near(b.vy, 0)
  near(b.slopeV, 0)
})
