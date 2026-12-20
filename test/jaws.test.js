import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { palletBox, truckBoxes } from '../src/geometry.js'
import { G } from '../src/spec.js'
import { loadBase, loadRot } from '../src/inertia.js'
const run = (s, t, u = {}) => {
  for (let i = 0; i < t; i++) s.step(u)
}
const enter = (s, n = 105) => {
  s.step({ grip: true })
  run(s, n)
}
const near = (v, t, eps = 1e-6) => assert.ok(Math.abs(v - t) < eps, v + ' expected near ' + t)
function scene(options = {}) {
  const s = new Sim({ spawn: 'drum', ...options })
  run(s, 12)
  return s
}
function replace(s, id, props) {
  const i = s.stock.findIndex((b) => b.p.id === id)
  return (s.stock[i] = palletBox({ ...s.stock[i].p, ...props }))
}
test('With no target, jaws close fully, stay closed and reopen. An interrupted stroke reverses immediately', () => {
  const s = scene()
  s.stock.pop()
  s.step({ grip: true })
  run(s, 22)
  const left = s.jaws.left
  assert.ok(left > -0.44 && left < -0.185)
  run(s, 15, { brake: true })
  run(s, 10, { powerLoss: true })
  near(s.jaws.left, left)
  s.step({ grip: true })
  assert.ok(s.jaws.left < left)
  run(s, 70)
  assert.equal(s.jaws.mode, 'open')
  enter(s)
  assert.equal(s.jaws.mode, 'closed')
  near(s.jaws.right - s.jaws.left, 0.37)
  assert.equal(s.load, null)
  run(s, 14)
  enter(s)
  near(s.jaws.right - s.jaws.left, 0.88)
  assert.equal(s.jaws.mode, 'open')
})
test('A low grip captures the lower of two drums. The top contributes to wheels and CoG independently', () => {
  const s = scene({ drumStack: true, mass: 285, drumTopMass: 350 })
  const top = s.stock.at(-1)
  run(s, 112, { lift: -1 })
  run(s, 90)
  assert.ok(s.h < 0.42)
  assert.equal(s.near.p.id, 1000)
  const prev = s.stock.find((b) => b.p.id === 1000).p
  enter(s)
  assert.equal(s.load.uid, prev.uid)
  assert.equal(s.load.mass, 285)
  assert.equal(s.stackBox, top)
  assert.ok(s.load.gripHeight < 0.42)
  assert.ok(s.stock.includes(top))
  run(s, 260, { lift: 1 })
  run(s, 150)
  const base = s.world(loadBase(s))
  assert.ok(base.y > 0.32)
  near(top.p.y - base.y, 0.88, 0.003)
  near(s.stackKg, 350)
  near(s.mass.mass, 4455)
  near(s.displayMass.mass, 4805)
  near(s.totalNormal / G, 4805, 4)
  near(s.flex.left.force + s.flex.right.force, 635 * G, 15)
  const expected = s.com
    .clone()
    .multiplyScalar(s.mass.mass)
    .addScaledVector(top.body.com, 350)
    .divideScalar(4805)
  assert.ok(s.displayCom.distanceTo(expected) < 1e-6)
  const b = branch(s)
  assert.notEqual(b.stackBox, top)
  assert.ok(b.stock.includes(b.stackBox))
  // The loose drum can separate. A horizontal impulse on that body alone
  // removes its contribution without unlatching the bottom one.
  top.body.v.x += 4
  run(s, 170)
  assert.equal(s.stackKg, 0)
  assert.equal(s.stackBox, null)
  near(s.displayMass.mass, 4455)
  assert.equal(s.load.mass, 285)
})
test('The same stroke fits different diameters and captures a misaligned drum without snapping its centre', () => {
  for (const [d, dx, dz] of [
    [0.4, -0.08, 0.07],
    [0.433, 0.056, -0.06],
    [0.58, 0.082, -0.071],
    [0.64, -0.064, 0],
  ]) {
    const s = scene({ drumDiameter: d })
    const p = s.stock.at(-1).p
    const t = replace(s, 1000, { x: p.x + dx, z: p.z + dz, yaw: 0.7 })
    s.step()
    assert.ok(s.canGrip)
    const mass = s.mass.mass
    s.step({ grip: true })
    let n = 0
    while (!s.load && ++n < 116) s.step()
    assert.ok(s.load, 'diameter ' + d)
    near(s.jaws.right - s.jaws.left, d)
    near(s.load.diameter, d)
    near(s.mass.mass, mass + p.mass)
    near(s.load.inertiaW, (Math.sqrt(3) * d) / 2)
    near(s.jaws.z, -1.43 + dz, 0.006)
    near((s.jaws.right + s.jaws.left) / 2, dx, 0.003)
    const b = s.world(loadBase(s))
    near(b.x, t.p.x, 0.0005)
    near(b.z, t.p.z, 0.0005)
    assert.ok(s.q.clone().multiply(loadRot(s)).angleTo(t.q) < 0.001)
    const hull = truckBoxes(s).at(-1)
    near(hull.l[0] * 2, d)
    enter(s)
    near(s.stock.at(-1).l[0] * 2, d)
  }
})
test('Aiming at the seam stops on the rims. Aiming above it picks only the top drum', () => {
  const s = scene({ drumStack: true })
  // Raise to the junction of the two drums.
  run(s, 84, { lift: 1 })
  run(s, 98)
  assert.ok(Math.abs(s.h + 0.02 - 0.88) < 0.045, 'height ' + s.h)
  enter(s)
  assert.equal(s.load, null)
  assert.equal(s.jaws.mode, 'blocked')
  enter(s)
  run(s, 165, { lift: 1 })
  run(s, 95)
  assert.equal(s.near.p.id, 1001)
  enter(s)
  assert.equal(s.load?.id, 1001)
  assert.equal(s.stackBox, null)
  run(s, 132, { lift: 1 })
  near(s.stock.find((o) => o.p.id === 1000).p.y, 0, 0.002)
  assert.ok(s.world(loadBase(s)).y > 1)
})
test('A projected grip advances its own jaw stroke while the live jaws stay untouched', () => {
  const s = scene({ drumDiameter: 0.44 })
  s.step({ grip: true })
  run(s, 12)
  const state = { ...s.jaws },
    future = branch(s)
  run(future, 100)
  assert.equal(future.jaws.mode, 'held')
  assert.deepEqual(s.jaws, state)
  assert.equal(s.load, null)
  run(s, 100)
  assert.deepEqual(s.jaws, future.jaws)
  near(s.displayMass.mass, future.displayMass.mass)
})
test('Closing near a crate cannot capture it or pass through its sides', () => {
  const s = scene()
  const p = s.stock.at(-1).p
  replace(s, 1000, { kind: 'crate', z: p.z - 0.52, height: 0.94 })
  enter(s)
  assert.equal(s.load, null)
  assert.equal(s.jaws.mode, 'blocked')
})
