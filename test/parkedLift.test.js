import test from 'node:test'
import assert from 'node:assert/strict'
import { Fleet } from '../src/fleet.js'
import { Sim, levelTilt } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { G, TPS, setPhysicsRate, stalls } from '../src/spec.js'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))

function hold(fleet, seconds, command) {
  for (let i = 0; i < Math.round(seconds * TPS); i++)
    fleet.step(typeof command === 'function' ? command() : command)
}

function checkReaction(s, target) {
  assert.equal(s.parkContact.id, target.id)
  assert.ok(Math.abs(s.parkContact.force - s.parkedLiftN) < 100)
  // At rest the added tyre loading must match the upward blade force.
  // Neither the target's mass nor an invented pallet belongs on the truck.
  const ground = s.wheels.reduce((sum, w) => sum + w.normal, 0)
  assert.ok(Math.abs(ground - s.mass.mass * G - s.parkedLiftN) < 600)
  assert.ok(!s.load && !s.pickup)
  assert.ok(!s.tip && !target.sim.tip)
}

for (const hz of [60, 120, 240]) {
  test('End lift · the 7500 raises one side of D-05, holds it and sets it down at ' + hz + ' TPS', () => {
    setPhysicsRate(hz)
    const s = new Sim({ truck:'7500', spawn:'endLift', height:.055, tilt:0, extension:.577, mass:0 })
    settleStart(s)
    const fleet = new Fleet(s), target = fleet.units[4], p = target.sim
    assert.equal(target.id, 'D-05')
    assert.equal(p.chargingBay, 3)
    assert.ok(p.wheels.every(w => w.normal > 0))
    const energy = s.pack.usedWh
    hold(fleet, .9, {lift:1, fine:true})
    hold(fleet, .3, {})
    checkReaction(s, target)
    assert.ok(s.pack.usedWh > energy)
    assert.ok(s.parkedLiftN > 12000 && s.parkedLiftN < 22500)
    assert.ok(p.wheels[1].gap > .09 && p.wheels[1].normal < 50)
    assert.ok(p.wheels[0].gap <= 0 && p.wheels[0].normal > 5000)
    assert.ok(p.angle > 6 && p.angle < 18)
    assert.ok(s.parkContact.lift > .09 && s.parkContact.wheels > 0)
    assert.equal(fleet.canBoard(target), false)
    assert.equal(p.chargingBay, null)
    assert.equal(fleet.chargers[3].state, 'standby')

    hold(fleet, 1.6, {lift:-1, fine:true})
    hold(fleet, .3, {})
    assert.equal(s.parkedLiftN, 0)
    assert.equal(s.parkContact, null)
    assert.ok(p.wheels.every(w => w.normal > 1000 && w.gap <= 0))
    assert.ok(p.angle < .3)
    assert.equal(fleet.canBoard(target), true)
  })

  test('Relief · a 4250 cannot raise the rear of another 4250 at ' + hz + ' TPS', () => {
    setPhysicsRate(hz)
    // Park the first truck straight ahead of bay 04. From here on the
    // second truck takes up the load entirely through driving controls.
    const p = new Sim({ truck:'4250', spawn:'charging', mass:0, height:.055, tilt:-3 })
    p.o.z = stalls[3].z
    p.com = p.world(p.mass.c)
    settleStart(p)
    const fleet = new Fleet(p), target = fleet.active
    assert.ok(fleet.park())
    const s = fleet.board(fleet.units[4])
    hold(fleet, 2, () => ({tilt:levelTilt(s)}))
    // Approach to the same insertion depth on the slower creep ramp.
    for (let n=0; n<4*TPS && s.o.x-p.o.x>2.43; ++n) fleet.step({drive:1,fine:true})
    hold(fleet, .5, {brake:true})
    assert.equal(s.impacts, 0)
    assert.ok(Math.abs(s.o.x - p.o.x - 2.36) < .05)
    const rear = () => p.wheels[2].normal + p.wheels[3].normal
    const before = rear()
    hold(fleet, .4, {lift:1, fine:true})
    const stopped = s.h
    hold(fleet, .4, {lift:1, fine:true})
    checkReaction(s, target)
    assert.ok(s.liftRelief && s.parkContact.stalled)
    assert.ok(Math.abs(s.parkedLiftN / (s.spec.cap * G) - 1) < .10)
    assert.ok(Math.abs(s.h - stopped) < .001)
    assert.ok(s.h > .06 && s.h < .10)
    assert.ok(rear() < before * .4)
    assert.ok(p.wheels.every(w => w.normal > 0 && w.gap <= 0))
    assert.equal(s.parkContact.wheels, 0)
    hold(fleet, .5, {lift:-1, fine:true})
    assert.ok(!s.liftRelief && s.parkedLiftN === 0)
    assert.ok(rear() > .9 * before)
  })
}
