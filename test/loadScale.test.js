import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { DT, G, truck } from '../src/spec.js'
import { resetScale, stepScale } from '../src/loadScale.js'

const close = (value, target, tol = 1) => assert.ok(Math.abs(value - target) <= tol, value + ' vs ' + target)
function run(s, n, u = {}) {
  for (let i = 0; i < n; i++) {
    s.step(u)
    assert.ok(s.netKg >= 0 && Number.isFinite(s.netKg))
  }
}
test('Cab scale tares out carriage, extensions and clamp, including during empty hydraulic travel', () => {
  for (const attachment of ['forks', 'extensions', 'clamp']) {
    const s = new Sim({ attachment, mass: 0 })
    assert.equal(s.netKg, 0)
    run(s, 82, { lift: 1, extend: 1 })
    assert.equal(s.netKg, 0)
  }
  const s = new Sim({ attachment: 'extensions', mass: 1200, height: 1.2 })
  assert.equal(s.netKg, 1200)
  // Let acceleration settle after the 7500's valve opening transient.
  run(s, 144, { lift: 1 })
  close(s.hAccel, 0, 1e-7)
  close(s.netKg, 1200)
})
test('One tip weighs only its share. A forecast set-down cannot change the live reading', () => {
  const s = new Sim({ spawn: 'pick', testSide: 'left', testInsertion: 0.12, mass: 2041 })
  run(s, 180, { lift: 1, fine: true })
  run(s, 360)
  assert.equal(s.pickup.state, 'shared')
  assert.ok(s.netKg > 900 && s.netKg < 1200)
  close(s.netKg, s.totalNormal / G - s.mass.mass, 10)
  const before = s.netKg
  const future = branch(s)
  run(future, 180, { lift: -1 })
  run(future, 150)
  assert.equal(future.netKg, 0)
  assert.equal(s.netKg, before)
})
test('Rack support unloads the net scale and retrieval brings the reading back', () => {
  const s = new Sim({ spawn: 'rack', height: 1.96, extension: truck.reach, mass: 1100 })
  assert.equal(s.netKg, 1100)
  run(s, 336, { lift: -1, fine: true })
  run(s, 125)
  assert.equal(s.netKg, 0)
  run(s, 175, { lift: 1 })
  run(s, 210)
  close(s.netKg, 1100)
})
test('A gripped 285 kg drum and a loose 350 kg drum weigh 635 kg in air, less when floor-supported', () => {
  const s = new Sim({ spawn: 'drum', drumStack: true, mass: 285, drumTopMass: 350 })
  const tare = s.mass.mass
  run(s, 20)
  run(s, 1, { grip: true })
  run(s, 220)
  assert.equal(s.load.mass, 285)
  close(s.netKg, 0, 0.5)
  close(s.gripExternal / G, 635, 0.5)
  close(s.displayMass.mass, tare, 0.5)
  close(s.flex.left.tip, 0, 1e-5)
  close(s.netKg, s.totalNormal / G - tare, 8)
  run(s, 180, { lift: 1 })
  run(s, 240)
  close(s.netKg, 635)
  run(s, 1, { grip: true })
  run(s, 240)
  assert.equal(s.netKg, 0)
})
test('Signed reactions on the retained load subtract static support without negative readings', () => {
  const s = { load: { mass: 285 } }
  resetScale(s)
  const zero = { axis: { y: 0 }, lambda: 0 }
  const contact = {
    kind: 'load',
    normal: { axis: { y: 1 }, lambda: 185 * G * DT },
    sideways: zero,
    longitudinal: zero,
  }
  for (let i = 0; i < 240; i++) stepScale(s, [contact])
  close(s.netKg, 100)
  contact.normal.lambda = 350 * G * DT
  for (let i = 0; i < 240; i++) stepScale(s, [contact])
  assert.equal(s.netKg, 0)
})
