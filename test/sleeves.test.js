import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { palletBox, stockShapes, truckBoxes, emptyClearance, intrudes } from '../src/geometry.js'
import { ForkFlex, tipLocal, sleeveCompliance, compliance, drop } from '../src/flex.js'
import { sleeve, forkLength } from '../src/sleeves.js'
import { forkMeshes } from '../src/forkmesh.js'
import { truck, DEG, G, palletPocket } from '../src/spec.js'

const extended = { attachment: 'extensions' }
function advance(s, n, command = {}) {
  for (let i = 0; i < n; i++) s.step(command)
  return s
}
const near = (a, b, d = 1e-9) => assert.ok(Math.abs(a - b) <= d, a + ' vs ' + b + ' ± ' + d)
test('Sleeve flexibility is reciprocal and remains positive beyond the steel core', () => {
  assert.equal(forkLength({}), truck.forkLength)
  assert.equal(forkLength(extended), 1.5)
  for (const a of [0.25, 0.64, 0.99, 1.18, 1.4, 1.5]) {
    near(sleeveCompliance(a, 1.38), sleeveCompliance(1.38, a), 1e-17)
    assert.ok(sleeveCompliance(a, a) > 0)
  }
  assert.ok(sleeveCompliance(0.6, 0.6) < compliance(0.6, 0.6))
  const f = new ForkFlex({ mass: 1100, lateral: 0.03, cargoY: 0.6, depth: 0.6, dz: 0.78 }, 0, 'extensions')
  assert.ok(f.right.tip > f.left.tip && f.left.tip > 0.01)
  for (const b of [f.left, f.right]) {
    near(b.tip, drop(b, 1.5))
    assert.ok(drop(b, 1.5) > drop(b, 1.1))
  }
})
test('3D forks switch profile in place. Both tips follow the deflected 1.5 m beam', () => {
  const base = new Group()
  const update = forkMeshes(base)
  const short = new ForkFlex(null)
  const long = new ForkFlex({ mass: 1300, depth: 0.7, lateral: 0.08, cargoY: 0.6 }, 0, 'extensions')
  for (const f of [short, long, short, long]) {
    update(f)
    assert.equal(base.children.length, 2)
    for (let i = 0; i < 2; i++) {
      const v = base.children[i].geometry.getAttribute('position')
      let far = 0,
        y = -Infinity
      for (let k = 0; k < v.count; k++) {
        far = Math.min(far, v.getZ(k))
        if (Math.abs(v.getZ(k) + f.length) < 1e-6) y = Math.max(y, v.getY(k))
      }
      const tip = tipLocal({ flex: f }, i ? 1 : -1)
      near(far, tip.z, 1e-6)
      near(y, tip.y, 1e-6)
    }
  }
})
test('Stock hull height follows the load. A freestanding drum has no pallet pocket', () => {
  for (const [kind, height] of [
    ['cartons', 1.21],
    ['crate', 0.94],
    ['drums', 1.04],
    ['ibc', 1.16],
    ['drum', 0.88],
  ]) {
    const b = palletBox({ kind, height, x: 2, y: 1.7, z: 0, yaw: 0 })
    near(b.o.y - b.b, 1.7)
    near(b.o.y + b.b, 1.7 + height)
    const parts = stockShapes({ kind: 'fork' }, b)
    if (kind === 'drum') {
      assert.deepEqual(parts, [b])
      near(b.a, 0.29)
      near(b.c, 0.29)
    } else {
      near(parts[0].o.y - parts[0].b, 1.7 + palletPocket)
      near(parts[0].o.y + parts[0].b, 1.7 + height)
    }
  }
})
test('Extension weight, contact range and limiting floor clearance follow the attachment', () => {
  const s = new Sim({ ...extended, mass: 0, height: 0.25 })
  const stock = new Sim({ mass: 0, height: 0.25 })
  near(s.mass.mass - stock.mass.mass, sleeve.mass)
  assert.ok(s.mass.c.z < stock.mass.c.z)
  s.q.identity()
  s.o.y = 0
  for (const tilt of [-3, 0, 3]) {
    s.tilt = tilt
    const boxes = truckBoxes(s).filter((b) => b.kind === 'fork')
    near(emptyClearance(tilt * DEG, 'extensions'), s.h - Math.min(...boxes.map((b) => b.o.y - b.b)))
    if (!tilt) near(Math.min(...boxes.map((b) => b.o.z - b.c)), s.o.z - truck.head - s.reach - 1.5)
  }
})
test('One sleeve takes partial support beyond 1.067 m and releases without capturing a pallet', () => {
  const s = new Sim({ ...extended, spawn: 'pick', testSide: 'left', testInsertion: 0.1, mass: 1100 })
  advance(s, 180, { lift: 1, fine: true })
  assert.equal(s.pickup?.state, 'shared')
  assert.ok(s.flex.left.at > 1.35 && s.flex.left.tip > 0.01)
  assert.ok(s.flex.right.force < 1 && s.flex.left.force > 2000)
  const copy = branch(s)
  assert.notEqual(copy.flex.left.profile, s.flex.left.profile)
  advance(copy, 15)
  advance(s, 15)
  near(s.flex.left.tip, copy.flex.left.tip)
  advance(advance(s, 190, { lift: -1 }), 160)
  assert.equal(s.pickup, null)
  near(s.flex.left.tip, 0, 1e-6)
})
test('The overhanging section supports a balanced pallet and transfers it back to the floor', () => {
  const s = new Sim({ ...extended, spawn: 'pick', testSide: 'both', testInsertion: 0.71, mass: 1100 })
  advance(advance(s, 200, { lift: 1, fine: true }), 120)
  assert.equal(s.pickup?.state, 'carried')
  assert.ok(s.flex.left.at > 1.3 && s.flex.right.at > 1.3)
  near(s.flex.left.force + s.flex.right.force, 1100 * G, 120)
  advance(advance(s, 215, { lift: -1 }), 160)
  assert.equal(s.load, null)
  assert.equal(s.pickup, null)
  near(s.stock.at(-1).o.y - s.stock.at(-1).b, 0, 0.002)
  near(s.flex.right.force, 0)
})

test('An upright drum rotated 45° fits between open jaws and keeps its pose through grip and release', () => {
  const s = new Sim({ spawn: 'drum', mass: 218 })
  const initial = s.stock.at(-1).p
  const b = (s.stock[s.stock.length - 1] = palletBox({ ...initial, yaw: Math.PI / 4 }))
  const jaws = truckBoxes(s).filter((a) => a.clampPart)
  assert.ok(jaws.length >= 2)
  for (const a of jaws) near(intrudes(a, b), 0)
  advance(s, 12)
  assert.ok(s.canGrip)
  advance(s, 1, { grip: true })
  advance(s, 90)
  assert.equal(s.load?.kind, 'drum')
  near(s.load.mass, 218)
  near(s.load.az, Math.PI / 4, 0.0001)
  advance(s, 1, { grip: true })
  assert.equal(s.load, null)
  near(s.stock.at(-1).p.yaw, Math.PI / 4, 0.0005)
  near(s.flex.left.tip + s.flex.right.tip, 0)
})
