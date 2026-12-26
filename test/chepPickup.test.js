import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { chepFreight } from '../src/shipment.js'
import { palletBox, stockShapes, inPocket, chepPocket } from '../src/geometry.js'
import { cargoPose } from '../src/loadMarker.js'
import { G, TPS, setPhysicsRate } from '../src/spec.js'

const near = (v, target, tol = 1e-8) =>
  assert.ok(Math.abs(v - target) < tol, `${v} differs from ${target} by more than ${tol}`)

// Use door 11's actual pallet specifications and placement scatter on a
// level floor. The truck drives straight along -Z in this test fixture.
function column(level, side = false, approach = false) {
  const s = new Sim({ truck: '4250', spawn: 'open', mass: 0, height: 0.092 + (level - 1) * 0.141 })
  settleStart(s)
  const freight = chepFreight().filter(p => p.chepLot === 1)
  const first = freight[0]
  const x = s.o.x
  const z = s.o.z - s.spec.head - (side ? 0.508 : 0.6096) - (approach ? 1.1 : 0.05)
  const stack = freight.map(p => palletBox({
    ...p, uid: 'test-' + p.uid, yaw: side ? Math.PI / 2 : 0,
    x: x + p.x - first.x, z: z + p.z - first.z,
  }))
  s.stock.push(...stack)
  return { s, stack }
}

function run(s, seconds, controls) {
  for (let i = 0; i < Math.round(TPS * seconds); i++) s.step(controls)
}

function checkLift(s, lifted) {
  const [base] = lifted
  assert.equal(s.pickup?.box, base)
  assert.equal(s.pickup.state, 'carried')
  assert.equal(s.load, null)
  const mass = lifted.length * 29
  near(s.supportedKg, mass)
  near(s.stackKg, mass - 29)
  near(s.displayMass.mass, s.mass.mass + mass)
  assert.equal(new Set(lifted.map(b => b.body)).size, lifted.length)
  assert.ok(lifted.every(b => b.body && s.awake.has(b) && s.stock.includes(b)))
  const cog = new V()
  for (const b of lifted) cog.addScaledVector(b.body.com, 29 / mass)
  const combined = s.com.clone().lerp(cog, mass / (s.mass.mass + mass))
  near(s.displayCom.distanceTo(combined), 0)
  const pose = cargoPose(s, base)
  near(pose.centre.distanceTo(cog), 0)
  near(pose.mass, mass)
  assert.equal(pose.count, lifted.length)
  near(pose.height, lifted.length * 0.141 / 2, 0.015)
  near(pose.foot.clone().sub(pose.base).dot(pose.normal), 0)
  const pinned = cargoPose(s, base, true)
  near(pinned.height, 0.0705)
  assert.equal(pinned.mass, 29)
  assert.equal(pinned.count, 1)
  assert.ok(s.events.some(e => e.msg === 'Picked up ' + mass + ' kg'))
  // The load cell measures instantaneous force. Average a short hold,
  // including the reactions actually bending both blades.
  let scale = 0, steel = 0
  const n = TPS / 4
  for (let i = 0; i < n; i++) {
    s.step()
    scale += s.netKg / n
    steel += (s.flex.left.force + s.flex.right.force) / (G * n)
  }
  near(scale, mass, mass * 0.02)
  near(steel, mass, mass * 0.02)
}

test('Each of the 15 CHEP layers has its own unobstructed fork opening and solid timber', () => {
  const { s, stack } = column(8)
  const selected = stack[7]
  assert.deepEqual(stack.filter(b => chepPocket(s, b)?.ok), [selected])
  near(selected.b * 2, 0.141)
  near(selected.a, 0.508)
  near(selected.c, 0.6096)
  const parts = stockShapes({ kind: 'fork' }, selected)
  assert.equal(parts.length, 1 + 3 + 9 + 3)
  near(parts[0].o.y + parts[0].b - selected.p.y, 0.141)
  near(parts[0].o.y - parts[0].b - selected.p.y, 0.127)
  assert.equal(parts.filter(p => p.bearer).length, 3)
})

test('Drive in, lift all 435 kg on both blades, reverse with 15 independent pallets, set down', t => {
  const hz = TPS
  t.after(() => setPhysicsRate(hz))
  setPhysicsRate(120)
  const { s, stack } = column(1, false, true)
  const [base] = stack
  // Brake at the same fork depth and reverse distance across launch ramps.
  for (let i = 0; i < 4 * TPS && inPocket(s, base.p).insertion < 0.915; ++i)
    s.step({ drive: 1, fine: true })
  run(s, 130 / 240, { brake: true })
  assert.ok(inPocket(s, base.p).insertion > 0.9)
  assert.equal(s.near, base)
  near(s.netKg, 0)
  run(s, 0.85, { lift: 1, fine: true })
  run(s, 0.5)
  checkLift(s, stack)
  const start = base.p.z
  for (let i = 0; i < 3 * TPS && base.p.z < start + 0.56; ++i)
    s.step({ drive: -1, fine: true })
  run(s, 0.65, { brake: true })
  assert.ok(base.p.z > start + 0.5)
  near(s.supportedKg, 435)
  run(s, 0.8, { lift: -1 })
  run(s, 0.3)
  near(s.netKg, 0)
  near(s.supportedKg, 0)
  near(base.p.y, 0, 0.003)
  assert.equal(s.carrying, false)
  assert.ok(s.events.some(e => e.msg === 'Pallet set down'))
})

for (const [level, side] of [[8, false], [15, true]]) {
  test('Lifting at level ' + level + ' takes only the upper ' + (16 - level) + ' and leaves the rest behind', () => {
    const { s, stack } = column(level, side)
    const selected = stack[level - 1]
    run(s, 0.15)
    assert.equal(s.near, selected)
    assert.ok(inPocket(s, selected.p).ok)
    const start = selected.p.y
    run(s, 0.85, { lift: 1, fine: true })
    run(s, 0.4)
    assert.ok(selected.p.y > start + 0.05)
    near(stack[level - 2].p.y, start - 0.141, 0.01)
    near(inPocket(s, selected.p).top, side ? 0.111 : 0.127, 0.004)
    checkLift(s, stack.slice(level - 1))
    if (level === 8) {
      // A lateral impulse dislodges just the top pallet. Its mass must
      // disappear from the scale and both CoGs as soon as it separates.
      const top = stack.at(-1)
      top.body.v.x += 4
      run(s, 0.65)
      assert.ok(top.p.x - selected.p.x > 1.5 && top.p.y < 1.4)
      near(s.supportedKg, 203)
      near(s.displayMass.mass, s.mass.mass + 203)
      const pose = cargoPose(s, selected)
      assert.equal(pose.count, 7)
      near(pose.mass, 203)
      near(pose.height, 7 * 0.141 / 2, 0.01)
    }
  })
}
