import test from 'node:test'
import assert from 'node:assert/strict'
import { traces } from '../qa/traction-trace.mjs'

for (const sign of [1, -1]) {
  test(`7500 full plug report · ${sign > 0 ? 'forks' : 'power unit'} first`, () => {
    const hz = 240
    const { dry, wet, slick } = traces({ plug: true, sign, hz })
    const baseline = dry.filter(r => r.s <= 0)
    assert.ok(baseline[0].s < 0)
    assert.equal(baseline.at(-1).s, 0)
    assert.ok(baseline.every(r => Math.abs(r.ground_kmh - 12.9) < .1 &&
      r.distance_m === 0 && r.motor_iq_est_A > 0))

    for (const run of [dry, wet, slick]) {
      assert.deepEqual(run.filter(r => r.s <= 0), baseline)
      const first = run[baseline.length]
      assert.ok(first.motor_iq_est_A < -200 && first.motor_est_A > 200 && first.pack_A < 0)

      // End at the first chassis zero, even when the wheel reverses much earlier.
      const stop = run.at(-1), prev = run.at(-2)
      assert.ok(run.slice(0, -1).every(r => r.ground_kmh > 0))
      assert.equal(stop.ground_kmh, 0)
      assert.ok(prev.ground_kmh < .1 && stop.s > prev.s && stop.s - prev.s <= 1 / hz + 1e-9)
      const meters = run.slice(baseline.length).reduce((sum, r) => sum + r.ground_kmh / (3.6 * hz), 0)
      assert.ok(Math.abs(stop.distance_m - meters) < .03)
    }

    // The report should interpolate crossings, not round all stops up to a tick.
    assert.ok([dry, wet, slick].some(run => run.at(-1).s - run.at(-2).s < 1 / hz - 1e-9))
    assert.ok(dry.every(r => r.reverse_spin === false && Math.abs(r.slip_mps) < .05))
    for (const run of [wet, slick]) {
      assert.ok(run.some(r => r.reverse_spin && r.ground_kmh > 5 && r.drive_kmh < -5 &&
        r.wheel_rpm < 0 && r.motor_iq_est_A < 0 && r.pack_A > 0))
      assert.ok(run.some(r => r.state === 'reduce' && r.limit_pct < 60))
      assert.ok(run.some(r => r.state === 'recover' && Math.abs(r.slip_mps) < .07))
    }
    for (const key of ['s', 'distance_m']) {
      assert.ok(dry.at(-1)[key] < wet.at(-1)[key] && wet.at(-1)[key] < slick.at(-1)[key])
    }
  })
}
