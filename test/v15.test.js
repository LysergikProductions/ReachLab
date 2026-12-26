import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim, levelTilt } from '../src/physics.js'
import { Predictor, assess, edgeIndex, stepsAhead } from '../src/forecast.js'
import { DT, truck } from '../src/spec.js'
import { inputsAt } from '../src/testdrive.js'
import { csv, sample } from '../src/telemetry.js'

function run(s, n, u = {}) {
  for (let i = 0; i < n; i++) s.step(u)
  return s
}
function turn(n, height = 5) {
  // Replay the original launch so the scripted turn and crossings stay on the same ticks.
  const s = run(new Sim({ mass: 1900, height, limits: false, spawn: 'turn', acceleration: 'hard' }), 12, { brake: true })
  s.clock = 0
  for (let i = 0; i < n; i++) s.step(inputsAt(i * DT))
  return s
}
function checkPoint(p, s) {
  assert.equal(p.x, s.line.x)
  assert.equal(p.z, s.line.z)
  assert.equal(p.margin, s.line.margin)
}
// Follow a real run with no predictor attached, checking every tick,
// including brief excursions between the displayed points.
function verify(s, u, p) {
  let exit = null,
    lift = null,
    margin = Infinity
  for (let i = 1; i <= 120; i++) {
    s.step(u)
    if (s.tip) {
      assert.equal(p.lean, i * DT)
      assert.equal(p.line, null)
      return
    }
    if (s.line.margin < 0 && !exit) exit = { t: i * DT, edge: edgeIndex(s.line) }
    if (s.liftTime > 0.025 && !lift) lift = i * DT
    margin = Math.min(margin, s.line.margin)
    if (i % 6 === 0) checkPoint(p.path[i / 6 - 1], s)
  }
  assert.equal(p.lean, null)
  assert.equal(p.lift, lift)
  assert.deepEqual(p.crossing, exit)
  assert.equal(p.closest.margin, margin)
  checkPoint(p.line, s)
}

test('Only the held command is forecast, including the first steering tick', () => {
  const s = turn(1272)
  const p = new Predictor()
  assert.equal(stepsAhead, 120)
  assert.equal(stepsAhead * DT, 0.5)
  const straight = p.read(s, { drive: -1 })
  assert.equal(straight.crossing, null)
  assert.ok(straight.line.margin > 0.48)
  const u = inputsAt(1272 * DT)
  s.step(u)
  const preview = p.read(s, u)
  assert.equal(preview.crossing.edge, 3)
  assert.equal(assess(s, preview).title, 'Left edge')
  assert.ok(preview.crossing.t > 0 && preview.crossing.t < preview.lift)
  const independent = turn(1273)
  verify(independent, u, preview)
})

test('The 5.375 s turn shows a left crossing before wheel lift while the live line is inside', () => {
  const u = inputsAt(5.375),
    s = turn(1290)
  const preview = new Predictor().read(s, u)
  // The tall, loaded launch breaks traction even with the height
  // governor disabled. The 7500 current cut changes the approach to
  // the turn. Check the forecast against actual events below.
  assert.ok(Math.abs(s.mastDX) + Math.abs(s.mastDZ) > 0)
  assert.equal(Math.round(s.line.margin * 1000), 132)
  assert.equal(Math.round(preview.line.margin * 1000), -588)
  assert.deepEqual(preview.crossing, { t: 9 * DT, edge: 3 })
  assert.equal(preview.lift, 51 * DT)
  const warning = assess(s, preview)
  assert.ok(warning.level === 'red' && warning.ahead)
  verify(s, u, preview)
})
test('Changing a steering request at the same timestamp replaces the prediction', () => {
  const s = turn(1272),
    p = new Predictor()
  const a = p.read(s, { drive: -1, steer: 0.72 })
  const u = { drive: -1, steer: -0.72 }
  const b = p.read(s, u)
  assert.equal(a.crossing.edge, 3)
  assert.equal(b.crossing.edge, 1)
  assert.equal(assess(s, b).title, 'Right edge')
  verify(s, u, b)
})
test('Immediate lock can cross the rear edge and return inside the same half-second', () => {
  const s = turn(480, 7.5),
    u = { brake: true }
  // Same approach, different release laws. Check the transient under
  // ideal shaft lock as well as the full automatic braking prediction.
  const standard = new Predictor().read(s, u)
  assert.ok(standard.closest.margin > 0 && !standard.crossing)
  s.cfg.deadman = 'immediate'
  const p = new Predictor().read(s, u)
  assert.ok(s.line.margin > 0 && p.line.margin > 0 && p.closest.margin < 0)
  assert.deepEqual(p.crossing, { t: 40 * DT, edge: 2 })
  assert.equal(assess(s, p).title, 'Rear edge')
  assert.equal(assess(s, p).level, 'red')
  verify(s, u, p)
})
test('High lean cuts off the ghost and recovery starts a fresh preview', () => {
  const s = turn(1512),
    u = inputsAt(s.clock),
    p = new Predictor()
  const forecast = p.read(s, u)
  assert.ok(forecast.lean > 0 && forecast.lean < 0.5)
  verify(s, u, forecast)
  assert.equal(p.read(s, u), null)
  assert.ok(s.recover())
  assert.deepEqual(p.read(s, {}), new Predictor().read(s, {}))
  assert.equal(assess(s, p.result).level, '')
})
test('The preview cannot move a pallet in the active push chain', () => {
  const u = { drive: 1, fine: true }
  const s = run(new Sim({ spawn: 'push', height: 0.22 }), 1008, u)
  assert.equal(s.awake.size, 2)
  const before = JSON.stringify(s),
    awake = [...s.awake]
  const p = new Predictor()
  const preview = p.read(s, u)
  assert.equal(JSON.stringify(s), before)
  assert.deepEqual([...s.awake], awake)
  for (const b of p.future.awake) {
    assert.ok(p.future.stock.includes(b) && !s.stock.includes(b))
    assert.notEqual(s.stock.find((a) => a.p.id === b.p.id).body.v, b.body.v)
  }
  verify(s, u, preview)
  assert.deepEqual(
    s.stock.slice(-2).map((b) => b.p),
    p.future.stock.slice(-2).map((b) => b.p),
  )
})
test('A speculative pickup leaves identity, mass, events and inventory untouched', () => {
  const s = run(run(new Sim({ spawn: 'pick' }), 420, { drive: 1, fine: true }), 180, { brake: true })
  const before = JSON.stringify(s),
    p = new Predictor(),
    u = { lift: 1 }
  const preview = p.read(s, u)
  assert.equal(p.future.pickup.mass, 1100)
  assert.equal(p.future.pickup.state, 'carried')
  assert.equal(s.load, null)
  assert.equal(s.stock.length, p.future.stock.length + Number(!!p.future.load))
  assert.equal(p.future.displayMass.mass, 5202)
  assert.equal(JSON.stringify(s), before)
  verify(s, u, preview)
  assert.equal(s.pickup.mass, 1100)
  assert.equal(s.pickup.state, 'carried')
})
test('Incremental forecasts match fresh copies with travel, coast, braking and hydraulics', () => {
  const p = new Predictor(),
    s = new Sim({ tilt: 2 })
  for (const u of [
    { drive: 0.7 },
    { steer: 0.48, drive: 0.7 },
    {},
    { lift: 1, side: 1, extend: 1 },
    { brake: true, center: true },
  ]) {
    for (const dt of [1, 4, 12, 30, 19, 6, 120]) {
      run(s, dt, u)
      const a = p.read(s, u)
      assert.deepEqual(a, new Predictor().read(s, u))
      assert.equal(p.read(s, u), a)
    }
    s.cfg.coast = s.cfg.coast === 'long' ? 'short' : 'long'
    assert.deepEqual(p.read(s, u), new Predictor().read(s, u))
  }
  assert.ok(s.recover())
  assert.deepEqual(p.read(s, {}), new Predictor().read(s, {}))
})
test('The disc delta is spent, a fork tap expires and levelling stops at zero', () => {
  const s = new Sim({ tilt: 1 })
  const input = { drive: 0.2, encoder: [0.45], lift: 1, liftTicks: 9, level: true }
  s.step(input)
  const p = new Predictor(),
    preview = p.read(s, input)
  const steer = s.steer
  for (let i = 0; i < 120; i++) s.step({ drive: 0.2, encoder: [], lift: i < 9 ? 1 : 0, tilt: levelTilt(s) })
  checkPoint(preview.line, s)
  assert.equal(p.future.steer, steer)
  assert.equal(p.future.tilt, s.tilt)
  assert.equal(p.future.h, s.h)
})
test('Mass reference is independent of load line and local floor spread uses the drain', () => {
  const heavy = new Sim({ mass: truck.cap + 1 })
  assert.ok(heavy.line.margin > 0.4)
  assert.equal(assess(heavy).title, 'Heavy load')
  assert.equal(assess(new Sim({ mass: truck.cap })).level, '')
  assert.equal(assess(new Sim({ spawn: 'pick', mass: 2600 })).level, '')
  const approach = { spawn: 'drain', acceleration: 'hard' }
  const drain = run(new Sim(approach), 601, { drive: 1 })
  assert.equal(assess(drain).title, 'Uneven floor')
  assert.ok(assess(drain).spread > 0.05)
  assert.equal(assess(run(new Sim({ ...approach, slope: 0 }), 601, { drive: 1 })).spread, 0)
  const u = { drive: 1 }
  verify(drain, u, new Predictor().read(drain, u))
})
test('CSV preserves the original columns and distinguishes missing and negative forecasts', () => {
  const s = turn(1290),
    u = inputsAt(s.clock)
  const p = new Predictor().read(s, u)
  const records = csv([sample(s, u, p), sample(s, u)])
    .trimEnd()
    .split('\r\n')
    .map((r) => r.split(','))
  const [names, row, off] = records,
    start = names.indexOf('forecast_right_m')
  assert.equal(names[start - 1], 'coast_distance_m')
  assert.equal(start, 104)
  assert.equal(names.length, start + 7 + 8 + 17 + 6 + 10 + 13 + 4)
  assert.equal(row.length, names.length)
  assert.deepEqual(row.slice(0, start), off.slice(0, start))
  assert.deepEqual(off.slice(start, start + 7), Array(7).fill(''))
  assert.deepEqual(
    row.slice(start, start + 7),
    [p.line.x, -p.line.z, p.line.margin, p.closest.margin, p.crossing.t, p.lift]
      .map((n) => String(+n.toFixed(6)))
      .concat(''),
  )
})
