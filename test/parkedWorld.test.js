import test from 'node:test'
import assert from 'node:assert/strict'
import { Fleet } from '../src/fleet.js'
import { Sim } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { TPS, setPhysicsRate } from '../src/spec.js'
import { bayWorld } from '../src/bayLayout.js'
import { branch } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'

const rate = TPS
test.afterEach(() => setPhysicsRate(rate))
function fixture(single = false) {
  setPhysicsRate(120)
  const s = new Sim({truck:'7500', spawn:'endLift', height:.055, tilt:0, extension:.577, mass:0})
  if (single) {
    Object.assign(s.o,bayWorld(14.25,15.42))
    s.com = s.world(s.mass.c)
  }
  settleStart(s)
  const f = new Fleet(s), target = f.units[4]
  const run = (dt,input={}) => {
    for (let i=0; i<Math.round(dt*TPS); i++) f.step(input)
  }
  if (!single) {
    run(.9, {lift:1, fine:true})
    run(.3)
    assert.ok(s.parkContact.lift > .1)
  }
  return {s, f, run, target, b:target.body}
}

test('Only the blade beneath the chassis bears the corner load', () => {
  const {s,run,target} = fixture(true)
  run(1.4, {drive:1, fine:true})
  run(.85, {brake:true})
  assert.ok(!s.parkContact)
  run(.65, {lift:1, fine:true})
  assert.equal(s.parkContact.id, target.id)
  assert.ok(s.parkContact.lift > .003)
  assert.ok(s.parkedLiftN > 12000 && s.parkedLiftN < 23000)
  assert.ok(s.flex.right.tip > .02 && Math.abs(s.flex.left.tip) < .001)
  assert.ok(target.sim.lifted > 0 && Math.abs(target.sim.roll) > .4)
})

test('Withdrawing support releases the truck under gravity and leaves it boardable on the floor', () => {
  const {s,f,b,target,run} = fixture()
  const h = s.h
  run(.55, {extend:-1})
  assert.ok(!s.parkContact && s.parkedLiftN === 0)
  assert.ok(b.v.y < -.02 && b.lifted && !f.canBoard(target))
  assert.ok(Math.abs(s.h-h) < .001)
  run(2.4, {drive:-1, fine:true})
  assert.ok(b.angle < .25 && b.wheels.every(w=>w.normal>1000))
  assert.ok(f.canBoard(target))
  assert.equal(target.sim.chargingBay, null)
  assert.equal(f.chargers[3].state, 'standby')
})

test('Local and worker predictions reproduce the live lift with independent chassis and tyre state', () => {
  const {s,b} = fixture()
  const before = b.o.clone()
  const copies = [branch(s),restore(structuredClone(snapshot(s)))]
  for (const copy of copies) {
    const other = copy.parkBodies.at(-1)
    assert.notEqual(other.o,b.o)
    assert.notEqual(other.wheels[0],b.wheels[0])
    assert.notEqual(other.boxes[0].o,b.boxes[0].o)
    for(let i=0;i<24;i++) copy.step({lift:-1,fine:true})
  }
  assert.deepEqual(b.o,before)
  for(let i=0;i<24;i++) s.step({lift:-1,fine:true})
  for(const copy of copies) {
    assert.deepEqual(copy.parkBodies.at(-1).q,b.q)
    assert.deepEqual(copy.parkBodies.at(-1).o,b.o)
    assert.deepEqual(copy.parkContact,s.parkContact)
  }
})

test('Walking and reboarding preserve a supported truck and the locked hoist', () => {
  const {s,f,b,target,run} = fixture()
  const driver = f.active, h = s.h, angle = b.angle
  assert.ok(f.park())
  for(let i=0;i<TPS;i++)f.idle()
  assert.ok(!f.board(target))
  assert.ok(Math.abs(b.angle-angle)<1 && b.lifted && b.wheels.some(w=>w.normal>9000))
  assert.equal(f.board(driver),s)
  run(.4)
  assert.ok(Math.abs(s.h-h)<.001 && s.parkedLiftN>10000)
  run(1.6,{lift:-1,fine:true})
  run(.3)
  assert.ok(f.canBoard(target))
})
