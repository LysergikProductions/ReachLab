import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V, Euler } from 'three'
import { dockTruck as D, DEG, G } from '../src/spec.js'
import { Sim } from '../src/physics.js'
import { massGroups, carriageVelocity, dockPivot, face, forkRot, up } from '../src/inertia.js'
import { truckBoxes, hullsClearOfFloor } from '../src/geometry.js'

const truck = (cfg = {}) => new Sim({ truck: '4250', mass: 0, ...cfg })
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance, a + ' vs ' + b)
const run = (s, ticks, controls = {}) => {
  for (let i = 0; i < ticks; ++i) s.step(controls)
}

test('4250 counterweight and twin drives conserve the dry mass budget', () => {
  const s = truck({ extension: 0.577 })
  const parts = massGroups(s.mass)
  const dry = D.mass + s.cfg.operator + s.cfg.battery
  near(s.mass.mass, dry)
  assert.ok(parts.find(p => p.name === 'Counterweight').m > 0)
  assert.ok(parts.every(p => p.name !== 'Baselegs'))
  for (const [name, m] of [['Carriage', D.carriage], ['Forks', D.forks], ['Battery', D.battery]])
    near(parts.find(p => p.name === name).m, m)
  const drives = parts.filter(p => p.name.startsWith('Drive unit'))
  assert.equal(drives.length, 2)
  for (const [i, p] of drives.entries()) {
    near(p.m, D.driveUnit)
    near(p.pos.x, s.wheels[i].x)
    near(p.pos.z, s.wheels[i].z)
  }
  assert.equal(s.reach, 0)
  run(s, 24, { extend: 1 })
  assert.equal(s.reach, 0)
  assert.ok(Math.abs(s.mass.c.z) < D.wheelbase)
  assert.ok(s.mass.I.determinant() > 0)
  const light = truck({ battery: D.batteryMin })
  near(light.mass.mass, dry - D.battery + D.batteryMin)
})

test('4250 heel velocity matches the derivative of the tilted mast transform', () => {
  const s = truck({ height: 4.35, tilt: 4, shift: 0.06 })
  s.act = { h: 0.44, shift: -0.07, tilt: 3.4, reach: 0 }
  const sample = dt => face({
    ...s, h: s.h + dt * s.act.h, shift: s.shift + dt * s.act.shift, tilt: s.tilt + dt * s.act.tilt,
  })
  const eps = 0.00001
  const derivative = sample(eps).sub(sample(-eps)).divideScalar(2 * eps)
  near(carriageVelocity(s).distanceTo(derivative), 0)
  const heel = face(s).sub(dockPivot).applyQuaternion(forkRot(s).invert()).add(dockPivot)
  near(heel.distanceTo(new V(s.shift, s.h, -D.head)), 0)
})

test('4250 rail mass centres, collision hulls and backrest share the same pivot', () => {
  for (const height of [D.free / 2, D.lift]) {
    const s = truck({ height, tilt: D.tiltDown, shift: D.side })
    const boxes = truckBoxes(s)
    const rails = boxes.filter(b => b.kind === 'mast')
    const extension = height === D.lift ? D.railTravel : 0
    assert.deepEqual(rails.map(r => r.stage), [0, 0.5, 1])
    assert.ok(boxes.every(b => b.kind !== 'leg'))
    const axis = up.clone().applyQuaternion(forkRot(s)).applyQuaternion(s.q)
    const centres = s.mass.parts.filter(p => p.name.endsWith(' mast'))
    const along = p => p.clone().sub(s.world(dockPivot)).dot(axis) + dockPivot.y
    for (const [i, b] of rails.entries()) {
      near(b.o.distanceTo(s.world(centres[i].pos)), 0)
      near(b.e[1].dot(axis), 1)
      near(along(b.o) + b.l[1], D.collapsed + b.stage * extension)
    }
    const rest = boxes.find(b => b.kind === 'carriage')
    near(along(rest.o) + rest.l[1], height + (D.extended - D.lift))
    near(along(s.world(face(s))), height)
    near(centres[0].angle, D.tiltDown * DEG)
  }
})

test('4250 front reactions rise under load and again with forward tilt at full lift', () => {
  const fractions = []
  for (const [mass, tilt] of [[0, 0], [D.cap, D.tiltUp], [D.cap, 0], [D.cap, D.tiltDown]]) {
    const s = truck({ mass, height: D.lift, depth: 0.61, tilt })
    run(s, 80)
    assert.ok(s.wheels.every(w => w.normal > 0))
    near(s.mass.mass, D.mass + s.cfg.battery + s.cfg.operator + mass)
    near(s.totalNormal, s.mass.mass * G, 5)
    const front = (s.wheels[0].normal + s.wheels[1].normal) / s.totalNormal
    fractions.push(front)
    near(front, -s.mass.c.z / D.wheelbase, 0.01)
  }
  assert.deepEqual(fractions, [...fractions].sort((a, b) => a - b))
  assert.ok(fractions[2] - fractions[0] > 0.2)
})

test('4250 forward tilt on the floor floats the carriage without lifting a wheel', () => {
  const s = truck({ height: D.minLift })
  run(s, 360, { tilt: -1, lift: -1 })
  assert.equal(s.firstLift, null)
  assert.ok(s.slack > 0.01 && s.slack < 0.045)
  near(s.h - s.slack, D.minLift)
  near(s.underForce, (D.carriage + D.forks) * G, 8)
  run(s, 160, { lift: 1 })
  near(s.slack, 0)
  assert.ok(s.h > 0.15 && s.underForce === 0)
})

test('4250 blades can transfer a partial or full share from floor stock', () => {
  const partial = truck({ spawn: 'pick', testInsertion: 0.12, testSide: 'left', mass: D.cap })
  run(partial, 300, { lift: 1, fine: true })
  assert.equal(partial.pickup.state, 'shared')
  assert.ok(partial.netKg > 100 && partial.netKg < D.cap - 100)
  assert.ok(partial.flex.left.tip > 0.01 && !partial.flex.right.tip)
  const full = truck({ spawn: 'pick', testInsertion: D.forkLength - 0.01, mass: 900 })
  run(full, 300, { lift: 1, fine: true })
  assert.equal(full.pickup.state, 'carried')
  near(full.netKg, 900, 2)
})

test('4250 floor culling cannot skip a low tilted mast, blade or payload', () => {
  let culled = 0
  for (const mass of [0, D.cap]) {
    const s = truck({ height: 0.25, mass, attachment: 'extensions' })
    for (const tilt of [D.tiltDown, D.tiltUp]) {
      s.tilt = tilt
      for (let i = -8; i <= 8; i++) {
        s.q.setFromEuler(new Euler(i * 0.01, 0.7, i * 0.006))
        if (!hullsClearOfFloor(s)) continue
        ++culled
        assert.ok(truckBoxes(s).every(b => b.o.y - b.b > 0.012))
      }
    }
  }
  assert.ok(culled > 0 && culled < 68)
})
