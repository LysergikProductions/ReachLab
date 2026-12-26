import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { reachCoastForces, stoppedSpeed } from '../src/coast.js'
import { def, DT } from '../src/spec.js'
import { drive as poweredWheel } from '../src/wheels.js'
import { sample, csv } from '../src/telemetry.js'
import { mouseDemand } from '../src/travel.js'

const modes = ['short', 'medium', 'long']
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)
function run(s, seconds, input = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) s.step(input)
  return s
}
function cruise(coast, sign = 1, mass = 1100) {
  const s = new Sim({ coast, mass })
  const u = { drive: (sign * 8) / (mass > 680 ? 12.1 : 12.9) }
  while (s.clock < 10 && sign * s.speed < 8 / 3.6 - 0.01) s.step(u)
  run(s, 0.4, u)
  near(sign * s.speed * 3.6, 8, 0.03)
  return s
}
function coastToRest(s) {
  const end = s.clock + 20
  do {
    s.step({})
    assert.ok(!s.contact && !s.tip && s.clock < end)
  } while (s.groundSpeed > stoppedSpeed)
  return s.coastMeter.run
}

test('Medium is the initial and fallback coast selection', () => {
  assert.equal(def.coast, 'medium')
  for (const mode of [undefined, 'constructor', 'invalid', null])
    assert.equal(new Sim({ coast: mode }).cfg.coast, 'medium')
  for (const mode of modes) assert.equal(new Sim({ coast: mode }).cfg.coast, mode)
})
test('flat ground release at 8 km/h gives three distinct distances with a 1,100 kg pallet', () => {
  const expected = [3.566, 9.302, 17.331]
  modes.forEach((mode, i) => {
    const s = cruise(mode)
    const start = s.o.z
    const r = coastToRest(s)
    assert.ok(!r.active && !r.partial)
    assert.equal(r.profile, mode)
    near(r.distance, expected[i], 0.02)
    near(r.elapsed, [3.19, 8.30, 15.46][i], 0.015)
    near(r.distance, start - s.o.z, 0.002)
    run(s, 0.6)
    assert.ok(s.groundSpeed < 0.002)
    assert.equal(s.coastMeter.run, r)
  })
})
test('release order holds in both directions and responds to payload', () => {
  for (const sign of [1, -1]) {
    let lighter
    for (const mass of [0, 2041]) {
      const lengths = modes.map((mode) => coastToRest(cruise(mode, sign, mass)).distance)
      assert.ok(lengths[0] < lengths[1] && lengths[1] < lengths[2])
      if (lighter) {
        assert.ok(lengths[0] > lighter[0] && lengths[1] > lighter[1])
        // With only 50 N of motor drag, shifting weight onto the
        // small front rollers increases rolling loss per unit of mass.
        assert.ok(lengths[2] < lighter[2])
      }
      lighter = lengths
    }
  }
})
test('changing coast has no effect on acceleration, explicit braking or full plugging', () => {
  for (const u of [{ brake: true }, { drive: -1 }, { drive: 0.9 }]) {
    const results = modes.map((mode) => {
      const s = cruise(mode)
      const activeSpeed = s.speed
      run(s, 0.9, u)
      assert.equal(s.coastMeter.run, null)
      return [activeSpeed, s.speed, s.o.z, s.wheels[poweredWheel].tread]
    })
    assert.deepEqual(results[0], results[1])
    assert.deepEqual(results[1], results[2])
  }
})
test('neutral controls real motor effort and the wheel contact still limits deceleration', () => {
  for (const mode of modes) {
    const s = run(cruise(mode), 0.35),
      w = s.wheels[poweredWheel]
    near(w.driveForce, -reachCoastForces[mode], 1)
    assert.equal(w.target, 0)
    assert.ok(s.wheels.every((wheel, i) => i === poweredWheel || wheel.driveForce === 0))
  }
  // The 2.9.6 Medium effort now applies in Short. With the new
  // Medium torque a much slicker surface is needed to saturate grip.
  for (const [mode,mu,seconds] of [['short',.15,.45],['medium',.02,1]]) {
    const dry = cruise(mode)
    const slick = cruise(mode)
    slick.cfg.mu = mu
    run(dry, seconds)
    run(slick, seconds)
    assert.ok(slick.speed > dry.speed + 0.05)
    assert.ok(slick.wheels[poweredWheel].tread < slick.speed)
  }
})
test('releasing Shift and travel together never commands a burst at the higher speed cap', () => {
  for (const mode of modes) {
    const s = run(new Sim({ coast: mode }), 1.5, { drive: 1, fine: true })
    const v = s.speed
    for (let i = 0; i < 75; i++) {
      s.step()
      assert.equal(s.wheels[poweredWheel].target, 0)
      assert.ok(s.speed < v + 0.001)
      assert.ok(s.wheels[poweredWheel].driveForce <= 0)
    }
  }
})
test('mouse neutral and keyboard release produce the same coast from matched travel', () => {
  const a = run(new Sim(), 1.5, { drive: 1 }),
    b = run(new Sim(), 1.5, { drive: mouseDemand(1), mouse: true })
  run(a, 0.8)
  run(b, 0.8, { mouse: true, drive: mouseDemand(0.02) })
  assert.equal(a.speed, b.speed)
  assert.deepEqual(a.coastMeter.run, b.coastMeter.run)
})
test('a curved coast measures rear-axle path length and records interrupted or mixed trials', () => {
  const s = cruise('medium'),
    p = s.o.clone()
  s.cfg.assist = false
  run(s, 0.3, { steer: 1 })
  s.cfg.coast = 'long'
  run(s, 0.6)
  const r = s.coastMeter.run
  assert.ok(r.active && r.distance > Math.hypot(s.o.x - p.x, s.o.z - p.z) + 0.002)
  assert.equal(r.profile, 'mixed')
  const dist = r.distance
  run(s, 0.4, { brake: true })
  assert.ok(r.partial && !r.active)
  assert.equal(dist, r.distance)
  run(s, 0.55, { drive: 1 })
  s.step()
  assert.notEqual(s.coastMeter.run, r)
  assert.ok(s.coastMeter.run.active)
  assert.ok(s.recover())
  assert.equal(s.coastMeter.run, null)
})
test('a dock impact interrupts distance measurement', () => {
  const s = new Sim({ coast: 'long', spawn: 'dock' })
  run(s, 2.15, { drive: 1 })
  assert.ok(!s.contact && s.impacts === 0)
  run(s, 3)
  assert.ok(s.impacts > 0 && s.coastMeter.run.partial && !s.coastMeter.run.active)
})
test('CSV appends profile, neutral activity and measured metres, preserving samples across live changes', () => {
  const s = cruise('medium')
  run(s, 0.5)
  const row = sample(s, {})
  s.cfg.coast = 'long'
  run(s, 0.1, { brake: true })
  const [header, before, after] = csv([row, sample(s, { brake: true })])
    .trim()
    .split(/\r?\n/)
    .map((x) => x.split(','))
  const end = header.indexOf('coast_distance_m') + 1
  assert.deepEqual(header.slice(end - 4, end), [
    'truck_recoveries',
    'coast_setting',
    'coasting',
    'coast_distance_m',
  ])
  assert.equal(before.length, header.length)
  assert.deepEqual(before.slice(end - 3, end - 1), ['medium', '1'])
  assert.deepEqual(after.slice(end - 3, end - 1), ['long', '0'])
  assert.ok(+before[end - 1] > 0)
  assert.equal(before[end - 1], after[end - 1])
})
