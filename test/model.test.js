import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { section, drop } from '../src/flex.js'
import { Sim, signedMargin } from '../src/physics.js'
import { truck as T, G, DT, ground, stretch, liftRate, drain, positions } from '../src/spec.js'
import { inputsAt } from '../src/testdrive.js'
import { csv, sample } from '../src/telemetry.js'

function close(actual, expected, tol = 1e-7) {
  assert.ok(
    Number.isFinite(actual) && Math.abs(actual - expected) < tol,
    'Expected ' + expected + ' ± ' + tol + ', received ' + actual,
  )
}
function run(s, seconds, u = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) s.step(u)
  return s
}
function turn(h, limits = false) {
  const s = run(new Sim({ mass: 1900, height: h, limits, spawn: 'turn' }), 0.05, { brake: 1 })
  s.clock = 0
  for (let i = 0; i < 10 / DT; i++) s.step(inputsAt(i * DT))
  return s
}
test('specified lift range, stroke and mass', () => {
  const s = new Sim({ mass: 0 })
  assert.equal(s.mass.mass, 2922 + 1100 + 80)
  close(T.collapsed + stretch(T.lift), 8.56)
  close(stretch(T.free), 0)
  close(liftRate(0), 0.76)
  close(liftRate(2041), 0.41)
})
test('hand calculation for a pallet centroid and the assembled CoG', () => {
  const a = new Sim({ mass: 0, height: 1.21, extension: 0.54, shift: 0.08 })
  const b = new Sim({
    mass: 1530,
    depth: 0.7,
    cargoY: 0.68,
    lateral: -0.21,
    height: 1.21,
    extension: 0.54,
    shift: 0.08,
  })
  const test = a.mass.c.clone().multiplyScalar(a.mass.mass)
  const { left, right, deck, origin } = b.flex
  const cargo = new Vector3(-0.21, 0.68, -0.1)
    .applyQuaternion(deck)
    .add(origin)
    .add(new Vector3(0.08, 1.21, -1.706))
  test.y -= T.forks * 0.625 * 0.5 * (drop(left, section.u) + drop(right, section.u))
  test.addScaledVector(cargo, 1530).divideScalar(a.mass.mass + 1530)
  close(b.mass.c.distanceTo(test), 0)
  assert.ok(b.mass.I.determinant() > 0)
})
test('static vertical force and moment balance at low and high lift', () => {
  for (const height of [0.34, 5, T.lift])
    for (const mass of [0, 1100, 2041]) {
      const s = run(new Sim({ mass, height, extension: 0.32, lateral: 0.14, shift: 0.05 }), 1.2)
      close(s.totalNormal / (s.mass.mass * G), 1, 0.0002)
      close(s.support.distanceTo(s.plumb), 0, 0.0005)
      assert.equal(s.lifted, 0)
    }
})
test('a higher load raises CoG, reach moves it forward, side shift moves it right', () => {
  const a = new Sim({ mass: 1800 }),
    b = new Sim({ mass: 1800, height: 5 })
  const c = new Sim({ mass: 1800, height: 5, extension: T.reach, shift: T.side })
  assert.ok(b.mass.c.y > a.mass.c.y + 1.5)
  assert.ok(c.mass.c.z < b.mass.c.z - 0.16 && c.mass.c.x > b.mass.c.x + 0.025)
})
test('margin is signed and measured normal to the nearest edge', () => {
  close(signedMargin(0, -T.wheelbase), 0)
  close(signedMargin(0, 0.1), -0.1)
  close(signedMargin(0, -0.2), 0.2)
  close(signedMargin(T.front, -T.wheelbase), 0)
})
test('flat floor is stationary at all spawn points', () => {
  for (const spawn of Object.keys(positions)) {
    const s = new Sim({ spawn, ...(spawn === 'rack' ? { height: 1.96, extension: T.reach } : {}) })
    const start = s.o.clone()
    run(s, 2)
    assert.ok(s.o.distanceTo(start) < 0.001)
    assert.ok(!s.tip && s.impacts === 0)
  }
})
test('lift and reach actuators stop at their physical end points', () => {
  const s = new Sim({ mass: 0 })
  run(s, 13, { lift: 1, extend: 1, side: 1 })
  close(s.h, T.lift)
  close(s.reach, T.reach)
  close(s.shift, T.side)
  run(s, 16, { lift: -1, extend: -1, side: -1 })
  close(s.h, T.minLift)
  close(s.reach, 0)
  close(s.shift, -T.side)
  assert.ok(s.angle < 0.2)
})
test('travel governor and braking act through the tyre model', () => {
  const s = new Sim()
  for (let i=0; i<9/DT && s.speed*3.6<12.06; ++i) s.step({drive:1})
  close(s.speed * 3.6, 12.1, 0.05)
  run(s, 0.1, { brake: 1 })
  assert.ok(s.speed > 0)
  assert.ok(s.wheels[0].share + s.wheels[1].share > 0.5)
  run(s, 3.5, { brake: 1 })
  assert.ok(Math.abs(s.speed) < 0.01)
  const h = run(new Sim({ height: 5 }), 2, { drive: 1 })
  close(h.speed * 3.6, 2.9, 0.06)
})
test('drain slope, inner grate and opposite steering-wheel reactions', () => {
  close(ground(0, 0, 5), 0)
  close(ground(drain.x, drain.z, 5), -0.148)
  close(ground(drain.x + 2, drain.z, 5), -0.065)
  // Compare at the same point on the apron. A softer governor takes
  // longer to reach the slope, and gravity speeds up the downhill run.
  function approach(slope) {
    const s = new Sim({spawn:'drain', slope, height:4})
    const marker = drain.z + 2.15
    for (let i=0; i<7/DT && s.o.z > marker; ++i) s.step({drive:1})
    close(s.o.z, marker, .008)
    return s
  }
  const a = approach(0), b = approach(5)
  assert.ok(Math.abs(a.roll) < 0.1 && b.peak > 2)
  assert.ok(b.o.y < a.o.y - 0.015)
})
test('shallow contact can raise an edge without launching the truck or welding the load', () => {
  const s = run(new Sim({ spawn: 'pick' }), 2.7, { extend: 1 })
  const b = s.stock.at(-1)
  let peak = 0
  for (let i = 0; i < 240; i++) {
    s.step({ lift: 1 })
    peak = Math.max(peak, s.flex.left.tip, s.flex.right.tip)
    assert.equal(s.lifted, 0)
    assert.ok(s.o.y < 0.01)
  }
  assert.equal(s.load, null)
  assert.ok(s.h > 0.2 && peak > 0.003 && b.e[1].y < 0.999)
})
test('drive into a pallet, pick up, then set it back down on the floor', () => {
  const s = new Sim({ spawn: 'pick' })
  const before = s.stock.length
  run(s, 1.75, { drive: 1, fine: true })
  run(s, 0.75, { brake: true })
  run(s, 0.85, { lift: 1 })
  assert.equal(s.pickup.mass, 1100)
  assert.equal(s.pickup.state, 'carried')
  assert.equal(s.stock.length + Number(!!s.load), before)
  close(s.displayMass.mass, 5202)
  assert.ok((s.pickup.box?.p.y ?? s.supportGap(0)) > 0.25)
  run(s, 1.7, { lift: -1 })
  assert.equal(s.load, null)
  assert.equal(s.stock.length, before)
  assert.ok(s.peak < 1)
})
test('rack placement, retraction, insertion, retrieval and weight transfer', () => {
  const s = new Sim({ spawn: 'rack', height: 1.96, extension: T.reach })
  const m = s.mass.mass
  run(s, 1.4, { lift: -1, fine: true })
  assert.equal(s.load, null)
  // The contact solver has a 0.25 mm resting allowance.
  close(s.stock.at(-1).p.y, 1.72, 0.0003)
  close(s.mass.mass, m - 1100)
  run(s, 3, { extend: -1 })
  run(s, 3, { extend: 1 })
  run(s, 0.72, { lift: 1 })
  assert.equal(s.pickup.mass, 1100)
  assert.equal(s.pickup.state, 'carried')
  assert.equal(s.displayMass.mass, m)
  assert.ok(s.h > 2)
})
test('roll arises from motion and contact loss, with identical input at two heights', () => {
  const a = turn(0.34),
    b = turn(5),
    c = turn(5, true)
  assert.ok(!a.tip && a.peak < 1)
  assert.ok(a.firstLift !== null)
  assert.ok(b.firstLift !== null && b.firstLift < b.cutoffAt && b.fallen && b.peak > 80 && b.peak < 110)
  assert.ok(b.heightAGL > 0.48 && b.heightAGL < 0.8)
  assert.ok(!c.tip && c.peak < 1)
  // Pocket side impacts with the moving pallet are now possible.
  for (const trial of [a, b, c])
    assert.ok(!trial.events.some((e) => /Wall|Upright|Dock|Beam|Bollard/.test(e.msg)))
  assert.equal(c.impacts, 0)
  assert.ok(b.stock.length === c.stock.length + 1 && !b.load)
})
test('fixed timestep is repeatable and independent of how UI frames group steps', () => {
  const a = turn(5),
    b = turn(5)
  assert.equal(a.cutoffAt, b.cutoffAt)
  assert.ok(a.q.equals(b.q) && a.o.equals(b.o))
  const c = new Sim(),
    d = new Sim()
  for (let i = 0; i < 60; i++) run(c, 1 / 60, { drive: 1 })
  for (let i = 0; i < 20; i++) run(d, 1 / 20, { drive: 1 })
  assert.ok(c.o.equals(d.o))
})
test('export contains finite measurements and consistent columns before and after a tip', () => {
  const rows = csv([sample(new Sim(), {}), sample(turn(5), {})])
    .trim()
    .split(/\r?\n/)
  assert.equal(rows.length, 3)
  for (const r of rows) {
    assert.equal(r.split(',').length, rows[0].split(',').length)
    assert.ok(!/NaN|Infinity|undefined/.test(r))
  }
})
test('closed dock obstructs travel before the building perimeter', () => {
  // A bare 4250 can reach the shutter under the pushback rack.
  const s = new Sim({ truck:'4250', spawn:'dock', mass:0 })
  s.o.z = 12 // Dock 03 keeps its shutter down.
  s.com.copy(s.world(s.mass.c))
  run(s, 6, { drive:1 })
  assert.ok(s.events.some((e) => e.msg === 'Dock contact'))
  const nose = s.o.x - s.spec.head - s.spec.forkLength
  assert.ok(Math.abs(nose - (-17.195)) < .01)
  assert.ok(Math.abs(s.speed) < 0.04)
})
test('rear steering makes the tail swing opposite the fork-end turn', () => {
  const r = run(new Sim({ mass: 600 }), 2.5, { drive: 1, steer: 0.45, fine: true })
  const l = run(new Sim({ mass: 600 }), 2.5, { drive: 1, steer: -0.45, fine: true })
  assert.ok(r.yaw() < 0 && l.yaw() > 0)
  assert.ok(r.o.x < positions.open[0] && l.o.x > positions.open[0])
  close(r.yaw(), -l.yaw(), 0.02)
})
