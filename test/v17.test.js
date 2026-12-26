import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { Predictor, branch } from '../src/forecast.js'
import { face, forkRot, loadBase, loadCentre } from '../src/inertia.js'
import { truck as T, G, DT } from '../src/spec.js'
import { palletBox, intrudes, truckBoxes } from '../src/geometry.js'
import { accumulate, interval, csv, sample } from '../src/telemetry.js'

const fine = { lift: 1, fine: true },
  raise = { lift: 1 },
  down = { lift: -1 }
function run(s, ticks, u = {}) {
  for (let i = 0; i < ticks; i++) s.step(u)
  return s
}
const testCase = (testSide = 'left', testInsertion = 0.12, mass = 2041, extra = {}) =>
  new Sim({ spawn: 'pick', testSide, testInsertion, mass, ...extra })
const near = (x, y, tol) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y + ' ± ' + tol)
test('No horizontal overlap gives no force. Even a centimetre of steel under the deck responds.', () => {
  const s = testCase('both', 0)
  const p = s.stock.at(-1).p
  s.stock[s.stock.length - 1] = palletBox({ ...p, z: p.z - 0.08 })
  run(s, 180, fine)
  assert.equal(s.pickup, null)
  assert.equal(s.flex.left.tip + s.flex.right.tip, 0)
  const shallow = run(testCase('left', 0.01), 120, fine)
  assert.ok(shallow.flex.left.tip > 0.01 && !shallow.flex.right.tip)
  assert.ok(shallow.flex.left.at > 1.052)
  assert.equal(shallow.pickup.state, 'shared')
})
test('A single elastic tip lifts the near edge. Floor and wheel reactions balance and mirror.', () => {
  let leftTip
  for (const side of ['left', 'right', 'both']) {
    const s = run(run(testCase(side), 180, fine), 360)
    const b = s.pickup.box
    assert.equal(s.pickup.state, 'shared')
    assert.ok(b.p.y > 0.025 && Math.abs(b.o.y - b.b) < 0.0005)
    assert.ok(s.bearingShare > 0.4 && s.bearingShare < 0.6)
    assert.equal(s.lifted, 0)
    assert.ok(s.totalNormal > 48000 && s.totalNormal < 53000)
    near(s.totalNormal / G, s.displayMass.mass, 25)
    if (side === 'both') {
      near(s.flex.left.tip, s.flex.right.tip, 0.0007)
      near(s.flex.left.tip, leftTip / 2, 0.001)
    } else {
      const blade = s.flex[side]
      near(s.flex[side === 'left' ? 'right' : 'left'].tip, 0, 1e-10)
      assert.ok(blade.force > 9500 && blade.force < 11000)
      assert.ok(blade.at > 0.94 && blade.at <= T.forkLength)
      assert.ok(blade.tip > 0.02 && blade.tip < 0.04)
      if (leftTip) near(leftTip, blade.tip, 0.0004)
      leftTip = blade.tip
    }
  }
})
test('Position-dependent reactions vary with load and vanish during a gentle withdrawal', () => {
  const a = run(run(testCase('left', 0.12, 600), 160, fine), 300)
  const b = run(run(testCase('left', 0.12, 2041), 160, fine), 300)
  assert.ok(b.flex.left.tip > a.flex.left.tip * 2)
  run(b, 180, down)
  run(b, 128)
  assert.equal(b.pickup, null)
  assert.equal(b.flex.left.force, 0)
  assert.equal(b.flex.left.tip, 0)
  assert.ok(!b.events.some((e) => e.msg === 'Pallet lost support'))
  near(b.stock.at(-1).o.y - b.stock.at(-1).b, 0, 0.0006)
})
test('Creep under a balanced load can carry it below the legacy 861 mm insertion threshold', () => {
  const s = run(testCase('both', 0.71), 270, fine)
  assert.equal(s.pickup.mass, 2041)
  assert.ok(s.pickup.state === 'carried')
  const bottom = s.load ? s.supportGap(0) : s.pickup.box.o.y - s.pickup.box.b
  assert.ok(bottom > 0.025)
  near(s.displayMass.mass, 6143, 1)
})
test('An angled approach turns the loose pallet toward parallel without prescribed yaw or a height lock', () => {
  const s = new Sim({ spawn: 'pick', mass: 1100 })
  const p = s.stock.at(-1).p
  const b = (s.stock[s.stock.length - 1] = palletBox({ ...p, z: p.z - 0.35, x: p.x + 0.075, yaw: 0.15 }))
  assert.equal(Math.max(...truckBoxes(s).map((a) => intrudes(a, b))), 0)
  let error = Infinity
  for (let i = 0; i < 570; i++) {
    s.step({ drive: 1, fine: true, steer: i > 445 && i < 475 ? -1 : 0 })
    error = Math.min(error, Math.abs(s.yaw() - b.p.yaw))
  }
  assert.ok(error < 0.008 && s.peak < 0.5)
  assert.equal(s.load, null)
})
test('The pallet can roll forward when a 900 mm load centre and a real entry gap put its mass over the bent tips', () => {
  const s = new Sim({ spawn: 'pick', mass: 2041, depth: 0.9 })
  const b = s.stock.at(-1)
  run(s, 420, { drive: 1, fine: true })
  run(s, 180, { brake: true })
  run(s, 384, fine)
  assert.ok(b.e[1].y < 0.93 && b.p.y > 0.15 && s.stock.includes(b))
  run(s, 580)
  assert.ok(b.e[1].y < 0.1)
  near(b.o.y - b.b, 0, 0.002)
  assert.ok(!s.load && s.flex.left.tip === 0)
})
test('An unstable preloaded pallet can slide, leave both tines, fall and rest independently', () => {
  const s = new Sim({ mass: 1900, height: 1.4, tilt: -3, forkMu: 0.05, limits: false })
  const before = s.stock.length
  run(s, 650, { drive: 1 })
  let slip = false,
    lost = false,
    air = false
  for (let i = 0; i < 870; i++) {
    s.step({ brake: true })
    const b = s.stock.at(-1)
    slip ||= s.pickup?.state === 'slipping'
    lost ||= s.pickup?.state === 'released'
    air ||= lost && b.o.y - b.b > 0.05 && b.body?.v.y < -0.1
  }
  assert.ok(slip && lost && air)
  assert.equal(s.stock.length, before + 1)
  assert.equal(s.load, null)
  const b = s.stock.at(-1)
  near(b.o.y - b.b, 0, 0.001)
  near(s.totalNormal, 4102 * G, 2)
  assert.ok(s.flex.left.tip === 0 && s.flex.right.tip === 0)
  assert.ok(s.peak < 1)
})
test('A reversed off-centre pickup keeps cargo in pallet coordinates through the transition', () => {
  const s = testCase('both', 1, 1100, { depth: 0.76, lateral: 0.1 })
  const ref = s.stock.at(-1)
  const b = (s.stock[s.stock.length - 1] = palletBox({ ...ref.p, yaw: Math.PI }))
  const pos = () =>
    s.load ? s.world(loadCentre(s, s.load)) : (b.body?.com.clone() ?? new V(b.p.x - 0.1, 0.727, b.p.z + 0.16))
  let last = pos(),
    peak = 0
  for (let i = 0; i < 610; i++) {
    s.step(i < 300 ? fine : {})
    const point = pos()
    peak = Math.max(peak, Math.hypot(point.x - last.x, point.z - last.z))
    last = point
  }
  assert.ok(s.pickup?.state === 'carried' && peak < 0.003)
  assert.ok(s.flex.left.force > s.flex.right.force)
  assert.ok(last.x < s.o.x - 0.07 && last.z > b.p.z + 0.1)
})
test('A prediction branches during an elastic lift without moving the active pallet. Contact loss occurs at the same tick.', () => {
  const s = run(run(run(testCase(), 180, fine), 360), 125, raise)
  const before = JSON.stringify(s)
  const predictor = new Predictor(),
    p = predictor.read(s, raise)
  assert.equal(JSON.stringify(s), before)
  assert.ok(p.loss > 0 && p.loss < 0.5)
  assert.notEqual(predictor.future.flex.left, s.flex.left)
  const copy = branch(s)
  assert.notEqual(copy.pickup.box, s.pickup.box)
  assert.notEqual(copy.flex.left.profile, s.flex.left.profile)
  let loss = null
  for (let i = 1; i <= 120; i++) {
    s.step(raise)
    if (s.pickup?.state === 'released' && loss === null) loss = i * DT
  }
  assert.equal(loss, p.loss)
  assert.equal(s.line.margin, p.line.margin)
  assert.ok(predictor.future.stock.at(-1).q.equals(s.stock.at(-1).q))
  assert.equal(s.pickup.state, 'released')
  run(s, 420)
  assert.equal(s.flex.left.tip, 0)
  near(s.stock.at(-1).o.y - s.stock.at(-1).b, 0, 0.0006)
})
test('Contact-aware telemetry preserves the original columns and records impulses between samples', () => {
  const s = testCase('left')
  run(s, 130, fine)
  const win = interval()
  for (let i = 0; i < 12; i++) {
    s.step(fine)
    accumulate(win, s)
  }
  const [fields, row] = csv([sample(s, fine, null, win)])
    .trim()
    .split('\r\n')
    .map((v) => v.split(','))
  assert.equal(fields.length, row.length)
  assert.equal(fields[118], 'deck_roll_deg')
  assert.equal(row[fields.indexOf('support_state')], 'shared')
  assert.equal(row[fields.indexOf('test_side')], 'left')
  assert.ok(+row[fields.indexOf('interval_left_peak_N')] >= +row[fields.indexOf('left_fork_load_N')])
  assert.equal(row[fields.indexOf('right_pressure_m')], '')
  // Keep the impact inside the original 12-tick telemetry interval.
  const t = new Sim({ spawn: 'push', height: 0.22, acceleration: 'hard' })
  const delayed = interval()
  t.step({})
  run(t, 491, { drive: 1, fine: true })
  for (let i = 0; i < 12; i++) {
    t.step({ drive: 1, fine: true })
    accumulate(delayed, t)
  }
  assert.ok(delayed.peak > 50000 && delayed.peak > t.pushN * 3 && delayed.impulse >= delayed.peak * DT)
})
