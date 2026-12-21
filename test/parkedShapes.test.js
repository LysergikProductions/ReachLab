import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, Quaternion, Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { overlap, truckBoxes } from '../src/geometry.js'
import { parkedShapes } from '../src/parkedShapes.js'
import { up } from '../src/inertia.js'

function level(truck) {
  const s = new Sim({ truck, mass:0, height:.055, tilt:0 })
  s.o.set(0, 0, 0)
  s.q.identity()
  return s
}

function contacts(active, targets, height) {
  active.h = height
  const hits = []
  for (const b of truckBoxes(active)) {
    if (b.kind !== 'fork') continue
    for (const t of targets) {
      const hit = overlap(b, t)
      if (hit) hits.push({ t, hit, side:b.forkSide })
    }
  }
  return hits
}

test('Level forks clear the 4250 pan and meet the rear covers and side skid rails on raising', () => {
  const targets = parkedShapes(level('4250'))
  const active = level('4250')
  for (const side of [false, true]) {
    active.o.set(side ? 2.47 : 0, 0, side ? -.644 : 2.34)
    active.q.setFromAxisAngle(up, side ? Math.PI / 2 : 0)
    const underside = side ? .0605 : .064
    assert.equal(contacts(active, targets, .055).length, 0)
    assert.equal(contacts(active, targets, underside - .0001).length, 0)
    const hits = contacts(active, targets, underside + .0001)
    assert.equal(new Set(hits.map(h => h.side)).size, 2)
    for (const {t, hit} of hits) {
      assert.equal(t.kind, 'body')
      assert.ok(Math.abs(t.o.y - t.b - underside) < 1e-10)
      assert.ok(hit.n.y < -.999)
    }
  }
})

test('The 7500 rear tyres stop a straight entry but an offset pair clears them and bears on the step', () => {
  const targets = parkedShapes(level('7500'))
  const active = level('4250')
  active.o.z = 2.58
  const hits = contacts(active, targets, .055)
  assert.deepEqual(new Set(hits.map(h => h.t.wheelIndex)), new Set([2,3]))
  active.o.x = .20
  assert.equal(contacts(active, targets, .055).length, 0)
  const raised = contacts(active, targets, .151)
  assert.equal(new Set(raised.map(h => h.side)).size, 2)
  assert.ok(raised.every(h => h.t.kind === 'body'))
})

for (const truck of ['4250', '7500']) {
  test(truck + ' parked tread follows steering, wheel centres and tandem spacing in world space', () => {
    const s = level(truck)
    s.o.set(3.4, .2, -8.8)
    s.q.setFromEuler(new Euler(.06, 1.01, -.14))
    s.steer = .8
    s.wheels[2].steer = .94
    s.wheels[3].steer = .66
    const shapes = parkedShapes(s)
    for (const [i,w] of s.wheels.entries()) {
      const swivel = s.dock && i >= 2
      const steer = new Quaternion().setFromAxisAngle(up, swivel ? s.steer : w.steer)
      const yaw = s.q.clone().multiply(steer)
      const group = shapes.filter(b => b.kind === 'wheel' && b.wheelIndex === i)
      for (const dz of w.count === 2 ? [-.0665, .0665] : [0]) {
        const centre = new V(w.axleX, w.radius, w.z + dz)
        if (swivel) centre.applyQuaternion(steer)
        const origin = s.world(centre)
        const pieces = group.filter(b => b.o.distanceTo(origin) < 1e-10)
        assert.ok(pieces.length)
        for (const b of pieces) {
          assert.ok(Math.abs(2 * b.radius(new V(1,0,0).applyQuaternion(yaw)) - w.width) < 1e-10)
          for (const [axis, bound] of [[new V(1,0,0), b.a], [up, b.b], [new V(0,0,1), b.c]])
            assert.ok(Math.abs(b.radius(axis) - bound) < 1e-10)
        }
        for (let j = 0; j < 180; j++) {
          const a = Math.PI * j / 180
          const normal = new V(0, Math.cos(a), Math.sin(a)).applyQuaternion(yaw)
          const radius = Math.max(...pieces.map(b => b.radius(normal)))
          assert.ok(radius >= w.radius - 1e-10 && radius <= w.radius + .0053)
        }
      }
    }
  })

  test(truck + ' parking preserves mast, guard, freight and individual sleeve poses', () => {
    const s = new Sim({ truck, mass:900, height:1.25, tilt:1.8, attachment:'extensions' })
    const upper = b => !['wheel', 'leg', 'body'].includes(b.kind)
    const expected = truckBoxes(s).filter(upper)
    assert.ok(expected.some(b => b.kind === 'load'))
    assert.ok(expected.some(b => b.kind === 'fork' && b.forkAt > 1.4))
    assert.deepEqual(parkedShapes(s).filter(upper), expected)
  })
}
