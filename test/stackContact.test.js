import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { palletBox } from '../src/geometry.js'
import { Sim } from '../src/physics.js'
import { chepFreight } from '../src/shipment.js'
import { DT, G, TPS, setPhysicsRate } from '../src/spec.js'
import { stockContacts, advanceStock, wake, patch } from '../src/stock.js'

// Take the first Door 11 stack (including the placement variation) and
// isolate it on level concrete. Use the same solve as the whole vehicle.
function rig() {
  const load = chepFreight().slice(0, 15)
  const { x, z } = load[0]
  const stock = load.map(p => palletBox({ ...p, x: p.x - x, z: p.z - z }))
  return {
    cfg: { slope: 0, palletMu: .4 }, fixed: [], stock, awake: new Set(),
    motion: 0, clock: 0, solveContacts: Sim.prototype.solveContacts,
  }
}
function tick(s, contacts = []) {
  stockContacts(s, contacts)
  s.solveContacts(contacts, 45)
  advanceStock(s, contacts)
  s.clock += DT
  return contacts
}
function near(value, target, tolerance) {
  assert.ok(Math.abs(value - target) < tolerance, value + ' vs ' + target)
}
// Four rising bearing points under the selected level of wood, leaving
// every layer free to separate. Compare actual reactions with the mass
// carried and the mass left on the floor.
function lift(s, box, h) {
  box.supported = true
  const a = wake(s, box), bearings = []
  for (const x of [-.42, .42]) for (const z of [-.24, .24]) {
    const point = new V(x, box.p.y, z)
    const c = patch(a, null, { point, n: new V(0, 1, 0), depth: h - point.y }, .3)
    c.normal.goal = (h - point.y) / DT
    bearings.push(c)
  }
  tick(s, bearings.slice())
  return bearings.reduce((f, c) => f + c.normal.p / (G * DT), 0)
}

for (const rate of [60, 120, 240]) {
  test('Stack transmits pressure and goes to sleep together at ' + rate + ' TPS', t => {
    const original = TPS
    t.after(() => setPhysicsRate(original))
    setPhysicsRate(rate)
    const s = rig()
    wake(s, s.stock[0])
    const contacts = tick(s)
    assert.equal(s.awake.size, 15)
    const rows = contacts.filter(c => c.normal.b)
    assert.equal(rows.length, 14)
    const forces = rows.map(c => c.normal.p / (G * DT)).sort((a, b) => a - b)
    forces.forEach((force, i) => near(force, (i + 1) * 29, .01))
    // Deliberately stagger the quiet timers by one frame.
    s.stock.at(-1).body.quiet = 0
    for (let i = 0; i < rate && s.awake.size; i++) {
      tick(s)
      assert.ok(!s.awake.size || s.awake.size === 15)
    }
    assert.equal(s.awake.size, 0)
    near(s.stock[14].p.y - s.stock[0].p.y, 14 * .141, .0001)
  })

  test('Lifting level 8 separates 232 kg from the bottom seven at ' + rate + ' TPS', t => {
    const original = TPS
    t.after(() => setPhysicsRate(original))
    setPhysicsRate(rate)
    const s = rig(), box = s.stock[7], h = box.p.y
    let kg = 0
    for (let i = 0; i < rate; i++) kg = lift(s, box, h + Math.min(.1, s.clock * .2))
    near(kg, 232, .5)
    for (let i = 0; i < 15; i++) near(s.stock[i].p.y, i * .141 + (i < 7 ? 0 : .1), .001)
  })

  test('A lateral impulse knocks just the top pallet off at ' + rate + ' TPS', t => {
    const original = TPS
    t.after(() => setPhysicsRate(original))
    setPhysicsRate(rate)
    const s = rig(), top = s.stock.at(-1)
    wake(s, top).v.x = 4
    for (let i = 0; i < 2 * rate && s.awake.size; i++) tick(s)
    assert.ok(top.p.x > 1.25)
    near(top.p.y, 0, .005)
    near(s.stock[13].p.y, 13 * .141, .005)
    assert.ok(Math.abs(s.stock[13].p.x) < .05)
  })
}
