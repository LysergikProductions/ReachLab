import test from 'node:test'
import assert from 'node:assert/strict'
import { Fleet } from '../src/fleet.js'
import { Sim } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { TPS, physicsRates, setPhysicsRate } from '../src/spec.js'
import { csv, runSample } from '../src/telemetry.js'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))

// Match the Tip test overload button in settings.js. Only the hoist
// controls act on the pallet. All contact forces come from the solve.
function start(hz, overrides = {}) {
  setPhysicsRate(hz)
  const s = new Sim({
    truck: '4250', spawn: 'pick', kind: 'cartons', attachment: 'forks', mass: 3200,
    depth: .20, cargoY: .60, lateral: -.27, testSide: 'right', testInsertion: .02,
    extension: 0, tilt: 0, shift: 0, height: .12, drumStack: false, drumSide: false,
    ...overrides,
  })
  settleStart(s)
  const fleet = new Fleet(s)
  function run(seconds, lift = 0) {
    const input = lift ? { lift, fine: true } : {}
    for (let i = 0; i < Math.round(seconds * hz); i++) fleet.step(input)
  }
  return { s, run }
}

function channels(samples) {
  const [head, ...rows] = csv(samples).trimEnd().split('\r\n')
  const names = head.split(',')
  return rows.map(row => {
    const values = row.split(',')
    assert.equal(values.length, names.length)
    return Object.fromEntries(names.map((name, i) => [name, Number(values[i])]))
  })
}

for (const hz of physicsRates) {
  test('Tip test overload leaves a measurable right set after release at ' + hz + ' TPS', () => {
    const { s, run } = start(hz)
    assert.equal(s.flex.right.tip, 0)
    run(1.3, 1)
    const loaded = runSample(s, { lift: 1, fine: true })
    const right = s.flex.right
    assert.ok(right.force > 21000 && right.tip > .09)
    assert.equal(s.flex.left.force, 0)
    assert.ok(right.plastic.flowing && !right.plastic.limited)
    run(.4)
    const set = right.plastic.tipY
    assert.ok(set > .0015 && set < .002, 'Unloaded prediction in mm: ' + set * 1000)
    run(1.5, -1)
    run(.6)
    assert.ok(!s.tip && !s.load)
    assert.equal(s.flex.left.tip, 0)
    assert.equal(s.flex.right.force, 0)
    assert.equal(s.flex.right.tip, set)
    assert.equal(s.flex.right.plastic.tipY, set)

    const [underLoad, released] = channels([loaded, runSample(s, {})])
    assert.ok(underLoad.right_fork_trial_MPa > 1100)
    assert.ok(underLoad.right_fork_heel_H_MPa > 1000)
    assert.equal(underLoad.right_fork_yielding, 1)
    assert.equal(released.right_fork_yielding, 0)
    assert.equal(released.right_fork_trial_MPa, 0)
    assert.equal(released.right_fork_strain_limited, 0)
    assert.equal(released.left_fork_set_down_mm, 0)
    assert.ok(Math.abs(released.right_fork_set_down_mm - set * 1000) < 1e-6)
    assert.ok(released.right_fork_peak_trial_MPa >= underLoad.right_fork_trial_MPa)
  })

  test('Centring the same pallet across both blades keeps each elastic at ' + hz + ' TPS', () => {
    const { s, run } = start(hz, { testSide: 'both', lateral: 0 })
    run(1.3, 1)
    for (const blade of [s.flex.left, s.flex.right]) {
      assert.ok(blade.force > 9500 && blade.force < 12500)
      assert.ok(blade.tip > .04)
    }
    run(.4)
    run(1.5, -1)
    run(.6)
    for (const blade of [s.flex.left, s.flex.right]) {
      assert.ok(blade.plastic.peak > .65 && blade.plastic.peak < 1)
      assert.equal(blade.plastic.tipY, 0)
      assert.equal(blade.tip, 0)
    }
  })
}
