import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim, levelTilt } from '../src/physics.js'
import { truck as T, G, DEG } from '../src/spec.js'
import { heelRise } from '../src/pivot.js'
import { Predictor } from '../src/forecast.js'
import { hydraulicSound } from '../src/sound.js'
import { sample, csv } from '../src/telemetry.js'
import { truckBoxes } from '../src/geometry.js'

// Test the actual steel envelope and all four wheel contacts on flat concrete.
// A gauge or an alert can stay quiet even while the contact solver is jacking.
function clearance(s) {
  return Math.min(
    ...truckBoxes(s)
      .filter((b) => b.kind === 'fork')
      .map((b) => b.o.y - b.b),
  )
}
function run(s, ticks, controls = {}) {
  for (let i = 0; i < ticks; i++) {
    s.step(typeof controls === 'function' ? controls(s) : controls)
    assert.equal(s.lifted, 0, 'wheel lift at ' + s.clock + ' s')
    for (const w of s.wheels) {
      assert.ok(w.gap < 0.001, 'tyre separated at ' + s.clock + ' s')
      assert.ok(w.normal > 0, 'wheel unloaded at ' + s.clock + ' s')
    }
  }
}
function onFloor(s) {
  const gap = clearance(s)
  assert.ok(Math.abs(gap) < 0.002, 'lowest blade point ' + 1000 * gap + ' mm from floor')
  assert.ok(s.tilt < -1, 'negative tilt should still work')
  assert.ok(s.h > T.minLift + 0.001 && s.h < T.minLift + 0.04, 'carriage should yield a little')
  assert.ok(Math.abs(s.pitch) < 0.25)
  assert.equal(s.firstLift, null)
  // A stationary, empty attachment cannot keep pushing the chassis up
  // after its own weight has transferred to the ground.
  const supported = s.mass.mass - s.totalNormal / G
  assert.ok(supported >= -2 && supported < s.cfg.carriage + T.forks + 10, 'floor bears ' + supported + ' kg')
}
test('Tip test can lower, tilt against the floor, level and pick up the same pallet on one tip', () => {
  const s = new Sim({ spawn: 'pick', testSide: 'left', testInsertion: 0.12, mass: 2041 })
  run(s, 12, { brake: true })
  run(s, 150, { lift: -1 })
  assert.ok(Math.abs(s.h - T.minLift) < 0.001)
  run(s, 240, { tilt: -1 })
  run(s, 120)
  onFloor(s)
  run(s, 600, (s) => ({ tilt: levelTilt(s) }))
  assert.ok(Math.abs(s.tilt) < 0.02)
  assert.ok(Math.abs(s.h - T.minLift) < 0.001, 'carriage floated up permanently')
  assert.ok(clearance(s) > 0.009)
  run(s, 180, { lift: 1, fine: true })
  run(s, 120)
  assert.equal(s.pickup?.state, 'shared')
  assert.ok(s.flex.left.force > 5000 && s.flex.left.tip > 0.01)
  assert.equal(s.flex.right.force, 0)
})
test('Fine tilt with reach fully retracted cannot ratchet the load wheels off the floor', () => {
  const s = new Sim({ height: T.minLift, extension: 0, mass: 0 })
  run(s, 900, { tilt: -1, fine: true })
  run(s, 120)
  onFloor(s)
})
test('Holding lower and tilt together settles on the floor and leaves lift available', () => {
  const s = new Sim({ height: 0.095, extension: T.reach, mass: 0 })
  run(s, 480, { lift: -1, tilt: -1 })
  run(s, 120)
  onFloor(s)
  run(s, 120, { lift: 1 })
  assert.ok(s.h > 0.2 && clearance(s) > 0.1)
})
test('With tilt already down, a sustained lower command cannot force the blades through the floor', () => {
  const s = new Sim({ height: 0.35, tilt: T.tiltDown, mass: 0, extension: T.reach })
  run(s, 420, { lift: -1 })
  run(s, 120)
  onFloor(s)
  assert.ok(Math.abs(s.tilt - T.tiltDown) < 0.02)
})
test('An empty fork lowered against the 1.72 m shelf cannot lever the front wheels up', () => {
  const s = new Sim({ spawn: 'rack', height: 1.95, extension: T.reach, mass: 0 })
  run(s, 420, { lift: -1 })
  run(s, 120)
  // Level, unloaded blades have a 44 mm section at the heel. Pitch and
  // tyre compression change the apparent floor reference by a few mm.
  assert.ok(Math.abs(s.h - (1.72 + T.blade)) < 0.006)
  assert.ok(Math.abs(s.pitch) < 0.25)
  assert.equal(s.firstLift, null)
  run(s, 120, { lift: 1, fine: true })
  assert.ok(s.h > 1.8)
})
test('The floor takes the free carriage mass. The hoist can take up slack and lift normally', () => {
  for (const carriage of [363, 399]) {
    const s = new Sim({ mass: 0, carriage, extension: T.reach, tilt: -3, height: T.minLift })
    assert.ok(clearance(s) > -1e-6)
    run(s, 180)
    // Chain travel includes the extra rise forced by the new high pivot.
    // The grounded heel still floats by the old 18–24 mm.
    const heelFloat = s.slack + heelRise(s.tilt * DEG)
    assert.ok(heelFloat > 0.018 && heelFloat < 0.024)
    assert.ok(Math.abs(s.underForce - (carriage + T.forks) * G) < 5)
    assert.ok(Math.abs(s.totalNormal + s.underForce - s.mass.mass * G) < 5)
    assert.ok(Math.abs(s.h - s.slack - T.minLift) < 1e-8)
    const initial = s.h,
      slack = s.slack
    run(s, 14, { lift: 1 })
    assert.ok(s.slack < slack && s.slack > 0 && s.liftFlow > 0)
    assert.ok(Math.abs(s.h - initial) < 0.001)
    run(s, 100, { lift: 1 })
    assert.equal(s.slack, 0)
    assert.equal(s.underForce, 0)
    assert.ok(clearance(s) > 0.1)
  }
})
test('Lower only meters return. Passive motion does not drive the lift pump. Powered hydraulics still sound', () => {
  const s = new Sim({ mass: 0, height: 0.25 })
  run(s, 32, { lift: -1 })
  assert.equal(hydraulicSound(s).flow, 0)
  assert.ok(hydraulicSound(s).lower > 0)
  run(s, 160, { lift: -1 })
  assert.deepEqual(hydraulicSound(s), { flow: 0, lower: 0 })
  run(s, 160, { tilt: -1 })
  assert.ok(s.slack > 0 && s.act.h > 0 && !s.liftFlow)
  assert.equal(hydraulicSound(s).flow, Math.abs(s.act.tilt) * 0.16)
  assert.deepEqual(hydraulicSound({ ...s, act: { ...s.act, tilt: 0 } }), { flow: 0, lower: 0 })
  run(s, 140)
  assert.deepEqual(hydraulicSound(s), { flow: 0, lower: 0 })
  run(s, 10, { lift: 1 })
  assert.ok(hydraulicSound(s).flow > 0)
})
test('The half-second preview predicts the float and preserves the live position. Recovery clears slack', () => {
  const s = new Sim({ mass: 0, height: T.minLift, extension: T.reach })
  const u = { tilt: -1 }
  run(s, 123, u)
  const h = s.h
  const p = new Predictor()
  const result = p.read(s, u)
  assert.equal(s.h, h)
  assert.equal(result.lift, null)
  run(s, 120, u)
  assert.equal(s.h, p.future.h)
  assert.equal(s.slack, p.future.slack)
  assert.equal(s.underForce, p.future.underForce)
  assert.ok(s.slack > 0.015)
  assert.ok(s.recover())
  assert.equal(s.slack + s.underForce + Math.abs(s.liftFlow), 0)
})
test('Forks resting on a loose pallet share their weight without levering up the chassis', () => {
  const s = new Sim({ mass: 0, spawn: 'push', height: 1.4, extension: T.reach })
  // Put the same length of the blade over the pallet at any ramp rate.
  const marker = s.o.z - .90
  for (let i=0; i<960 && s.o.z > marker; ++i) s.step({drive:1, fine:true})
  assert.ok(Math.abs(s.o.z - marker) < .003)
  run(s, 270, { brake: true })
  // Impact from a 0.56 m/s descent can momentarily relieve tyre damping.
  // Check physical separation at every tick and sustained force afterwards.
  let transient = 0
  for (let i = 0; i < 420; i++) {
    s.step({ lift: -1 })
    assert.ok(s.wheels.every((w) => w.gap < 0))
    assert.equal(s.lifted, 0)
    if (s.wheels.some((w) => !w.normal)) transient++
  }
  assert.ok(transient <= 2)
  run(s, 120)
  assert.ok(Math.abs(s.h - 1.25) < 0.01)
  assert.ok(s.underForce > 4000 && s.underForce < 5000)
  assert.ok(s.peak < 0.25)
})
test('A supported carriage limits powered tilt and reports the separate valve and actual travel', () => {
  const s = new Sim({ mass: 0, spawn: 'rack', height: 1.95, extension: T.reach })
  run(s, 420, { lift: -1 })
  run(s, 430, { tilt: -1 })
  assert.ok(s.tiltStall && s.tilt > -3 && s.slack < 0.034)
  assert.ok(s.underMoment > 1000 && s.peak < 0.25)
  const [fields, row] = csv([sample(s, { tilt: -1 })])
    .trim()
    .split('\r\n')
    .map((l) => l.split(','))
  assert.equal(fields.length, 169)
  assert.equal(fields[136], 'carriage_float_mm')
  assert.ok(Math.abs(+row[136] - s.slack * 1000) < 1e-5)
  assert.equal(+row[137], 0)
  assert.equal(+row[141], 1)
  run(s, 90, { tilt: 1 })
  assert.ok(!s.tiltStall && s.slack < 0.025)
})
