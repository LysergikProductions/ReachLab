import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { massGroups, loadBase, loadCentre } from '../src/inertia.js'
import { branch } from '../src/forecast.js'
import { cargoPose } from '../src/loadMarker.js'
import { truckBoxes } from '../src/geometry.js'
import { monitorCamera, neutralGuideY } from '../src/cab.js'
import { PerspectiveCamera, Vector3 as V } from 'three'
import { face } from '../src/inertia.js'
import { freight } from '../src/freight.js'
const advance = (s, n, u = {}) => {
  for (let i = 0; i < n; i++) s.step(u)
}
const almost = (a, b, epsilon = 1e-6) => assert.ok(Math.abs(a - b) < epsilon, a + ' != ' + b)
test('Mixed receiving and rack stock have unique identities, varied weights, envelopes and composite centres', () => {
  const s = new Sim({ spawn: 'mixed', kind: 'ibc', fill: 50 })
  const all = [...s.stock.map((b) => b.p), s.load]
  assert.equal(all.length, new Set(all.map((p) => p.uid)).size)
  assert.deepEqual(new Set(all.map((p) => p.kind)), new Set(['ibc', 'cartons', 'crate', 'drums', 'salt', 'chep']))
  for (const b of s.stock) {
    // The cartons over the door stand on a sloping deck. For level
    // stock the normal's Y component is 1 and the projection is unchanged.
    const { centre, normal } = cargoPose(s, b)
    almost(b.p.y + normal.y * b.p.height / 2, b.o.y)
    almost(b.b, b.l[0]*Math.abs(b.e[0].y) + b.p.height/2*normal.y + b.l[2]*Math.abs(b.e[2].y))
    almost(centre.y, b.p.y + normal.y * (0.127 + b.p.cargoY))
    assert.ok(centre.y < b.p.y + b.p.height)
  }
  const line = s.stock.slice(-4).map((b) => b.p)
  assert.deepEqual(
    line.map((p) => p.mass),
    [1680, 460, 310, 960],
  )
  assert.equal(s.load.mass, 560)
  almost(s.mass.mass, 4662)
  almost(s.world(loadCentre(s, s.load)).distanceTo(cargoPose(s).centre), 0)
  assert.ok(Math.abs(s.displayCom.z - cargoPose(s).centre.z) > 1)
})
test('Moving water changes the load centre, fork flex and wheel reactions, leaving gross mass unchanged', () => {
  const a = new Sim({ kind: 'ibc', fill: 50, height: 1.7 }),
    b = new Sim({ ...a.cfg, liquidMotion: false })
  for (const s of [a, b]) {
    advance(s, 150)
    advance(s, 270, { drive: 1 })
    advance(s, 100, { brake: true })
  }
  assert.ok(Math.abs(a.load.depth - 0.6) > 0.01)
  assert.equal(b.load.depth, 0.6)
  almost(a.mass.mass, b.mass.mass)
  assert.ok(a.mass.c.distanceTo(b.mass.c) > 0.0005)
  assert.ok(Math.abs(a.flex.right.tip - b.flex.right.tip) > 0.00001)
  assert.ok(a.wheels.some((w, i) => Math.abs(w.normal - b.wheels[i].normal) > 2))
  const snapshot = { ...a.load },
    c = branch(a)
  advance(c, 120, { steer: 1, drive: -1 })
  assert.deepEqual(a.load, snapshot)
  advance(a, 120, { steer: 1, drive: -1 })
  assert.deepEqual(a.load, c.load)
  almost(a.com.distanceTo(c.com), 0)
})
test('A tote can transfer to the floor without changing identity, losing water or contaminating a prediction', () => {
  const s = new Sim({ kind: 'ibc', fill: 43, height: 0.25 })
  const uid = s.load.uid,
    n = s.stock.length
  advance(s, 350, { lift: -1 })
  assert.equal(s.load, null)
  assert.equal(s.stock.length, n + 1)
  const b = s.stock.find((b) => b.p.uid === uid)
  assert.equal(b.p.mass, 490)
  assert.equal(b.p.fill, 43)
  assert.ok(Math.abs(b.p.y) < 0.003)
  const c = branch(s)
  const before = { ...b.p }
  advance(c, 210, { lift: 1 })
  assert.deepEqual(b.p, before)
  advance(s, 210, { lift: 1 })
  const p = s.load || s.pickup?.box?.p
  assert.equal(p.uid, uid)
  assert.equal(p.mass, 490)
  assert.ok((s.load ? s.world(loadBase(s)).y : b.p.y) > 0.15)
})
test('Gripper requires alignment and pedal input, carries a real mass, sets down and can lift the same drum again', () => {
  const s = new Sim({ spawn: 'drum' })
  const initial = s.stock.length
  const empty = s.mass.mass
  almost(empty, 4170)
  assert.equal(massGroups(s.mass).find((v) => v.name === 'Gripper').m, 68)
  advance(s, 15)
  assert.ok(s.canGrip)
  s.step({ grip: true, brake: true })
  assert.equal(s.load, null)
  s.step({ grip: true })
  assert.equal(s.jaws.mode, 'closing')
  assert.equal(s.load, null)
  advance(s, 90)
  assert.equal(s.load.kind, 'drum')
  almost(s.mass.mass, empty + 218)
  assert.equal(s.stock.length, initial - 1)
  assert.equal(truckBoxes(s).filter((x) => x.clampPart).length, 5)
  const uid = s.load.uid
  advance(s, 180, { lift: 1 })
  assert.ok(s.world(loadBase(s)).y > 0.3)
  advance(s, 640, { lift: -1 })
  advance(s, 160, { tilt: -1, lift: -1 })
  assert.ok(Math.abs(s.pitch) < 0.18 && !s.lifted)
  assert.ok(s.world(loadBase(s)).y < 0.01)
  s.step({ grip: true })
  advance(s, 135)
  assert.equal(s.load, null)
  assert.equal(s.stock.length, initial)
  almost(s.mass.mass, empty)
  s.step({ grip: true })
  advance(s, 90)
  assert.equal(s.load.uid, uid)
  advance(s, 180, { lift: 1 })
  s.step({ grip: true })
  const b = s.stock.at(-1)
  assert.ok(b.p.y > 0.3)
  advance(s, 280)
  assert.ok(Math.abs(b.p.y) < 0.004)
  assert.equal(b.p.uid, uid)
})
test('An open gripper cannot capture an out-of-range drum', () => {
  const s = new Sim({ attachment: 'clamp', mass: 160 })
  advance(s, 120, { lift: 1 })
  s.step({ grip: true })
  assert.equal(s.load, null)
  assert.equal(s.canGrip, false)
})
test('The static guide calibrates to standard forks or sleeves, independent of tilt', () => {
  for (const attachment of ['forks', 'extensions']) {
    const s = new Sim({ attachment, mass: 0 })
    const cam = new PerspectiveCamera(52, 16 / 9, 0.02, 120)
    monitorCamera(s, cam, false)
    const expected = s.world(new V(0, 0, -s.flex.length).add(face(s))).project(cam).y
    almost(neutralGuideY(cam, s.flex.length), expected)
    s.tilt = -3
    monitorCamera(s, cam, false)
    almost(neutralGuideY(cam, s.flex.length), expected)
  }
})
test('Sixteen receiving deliveries are repeatable, ordered and distinct', () => {
  const seen = new Set()
  for (let delivery = 1; delivery <= 16; delivery++) {
    const collect = () => new Sim({ spawn: 'mixed', delivery, mass: 0 }).stock.slice(-4).map((b) => b.p)
    const line = collect()
    assert.deepEqual(line, collect())
    assert.ok(line[0].lateral >= -0.18 && line[0].lateral <= 0.18)
    assert.equal(line[3].mass, 60 + line[3].fill * 10)
    assert.equal(new Set(line.map((b) => b.uid)).size, 4)
    seen.add(line.map((p) => p.mass).join('/'))
  }
  assert.equal(seen.size, 16)
})
