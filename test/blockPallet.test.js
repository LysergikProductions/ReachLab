import assert from 'node:assert/strict'
import test from 'node:test'
import { Sim } from '../src/physics.js'
import { palletBox, inPocket, stockShapes, truckBoxes } from '../src/geometry.js'
import { saltFreight } from '../src/shipment.js'
import { loadBase, loadCentre } from '../src/inertia.js'
import { wake } from '../src/stock.js'

const near = (v, target, tol = 1e-10) =>
  assert.ok(Math.abs(v - target) < tol, `${v} differs from ${target} by more than ${tol}`)
const run = (s, n, u = {}) => {
  for (let i = 0; i < n; i++) s.step(u)
}
const testPallet = (s, az, offset) => {
  const p = saltFreight(s.cfg)[0]
  p.uid = 'isolated-pallet'
  delete p.lot
  p.x = s.o.x
  p.z = s.o.z - s.spec.head - offset
  p.yaw = az
  const b = palletBox(p)
  s.stock.push(b)
  return b
}

test('The salt pallet has two distinct fork openings, three runners, nine blocks and three bearers', () => {
  const s = new Sim({ truck: '4250', mass: 0, height: 0.092 })
  const b = testPallet(s, 0, 0.6096)
  near(b.a, 0.508)
  near(b.c, 0.6096)
  near(b.b * 2, 1.101)
  const parts = stockShapes({ kind: 'fork' }, b)
  const [deck] = parts
  const bearers = parts.filter(p => p.bearer)
  const runners = parts.filter(p => p.o.y < 0.021)
  const blocks = parts.filter(p => p.o.y > 0.021 && p.o.y < 0.111)
  assert.equal(runners.length, 3)
  assert.equal(blocks.length, 9)
  assert.equal(bearers.length, 3)
  near(deck.o.y - deck.b, 0.127)
  near(runners[0].o.y + runners[0].b, 0.021)
  near(bearers[0].o.y - bearers[0].b, 0.111)
  near(blocks[3].o.x - blocks[0].o.x - blocks[3].a - blocks[0].a, 0.318)
  near(blocks[1].o.z - blocks[0].o.z - blocks[1].c - blocks[0].c, 0.37)
  const body = wake(s, b)
  near(body.com.x, b.p.x)
  near(body.com.z, b.p.z)
  near(body.com.y, b.p.cargoY + 0.127)
})

for (const [name, az, half] of [
  ['40-inch face', 0, 0.6096],
  ['48-inch face', Math.PI / 2, 0.508],
]) {
  test('Salt load enters through the ' + name + ', transfers its mass and retains orientation on set-down', () => {
    const s = new Sim({ truck: '4250', mass: 0, height: 0.092 })
    const tare = s.mass.mass
    const b = testPallet(s, az, half + 1.1)
    const gross = b.p.mass
    const count = s.stock.length
    // The 4250 rolls another ~9 cm under braking from fine travel.
    while (s.clock < 4 && inPocket(s, b.p).insertion < 0.92) s.step({ drive: 1, fine: true })
    run(s, 130, { brake: true })
    const pocket = inPocket(s, b.p)
    assert.ok(pocket.ok && pocket.insertion > 0.99)
    assert.equal(s.netKg, 0)
    near(pocket.dz, s.o.z - b.p.z - s.spec.head - half, 0.001)
    run(s, 210, { lift: 1, fine: true })
    run(s, 140)
    assert.equal(s.load?.uid, b.p.uid)
    near(s.mass.mass, tare + gross, 0.001)
    near(s.netKg, gross, 1)
    const hull = truckBoxes(s).at(-1)
    near(hull.l[0], 0.508)
    near(hull.l[2], 0.6096)
    near(loadBase(s).distanceTo(loadCentre(s, s.load)), b.p.cargoY + 0.127)
    near(Math.cos(s.load.az - az), 1, 0.001)
    run(s, 300, { drive: -1, fine: true })
    run(s, 160, { brake: true })
    run(s, 200, { lift: -1 })
    run(s, 140)
    const returned = s.stock.find(o => o.p.uid === b.p.uid)
    assert.equal(s.stock.length, count)
    assert.equal(s.load, null)
    near(returned.p.y, 0, 0.001)
    near(Math.cos(returned.p.yaw - az), 1, 0.001)
    near(s.mass.mass, tare, 0.001)
    near(s.netKg, 0, 1)
  })
}
