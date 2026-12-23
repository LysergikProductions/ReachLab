import test from 'node:test'
import assert from 'node:assert/strict'
import { Fleet } from '../src/fleet.js'
import { Sim, levelTilt } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { G, TPS, setPhysicsRate, stalls } from '../src/spec.js'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))

for (const hz of [60, 120, 240]) {
  test('The 7500 lifts both rear wheels of an empty 4250 while both front tyres stay planted at ' + hz + ' TPS', () => {
    setPhysicsRate(hz)
    // Start the 4250 in front of bay 01, with its own blades clear of
    // the floor throughout the pitch motion. Keep both stock batteries.
    const p = new Sim({ truck:'4250', spawn:'endLift', height:.30, tilt:0, mass:0 })
    assert.equal(p.o.z,stalls[0].z)
    settleStart(p)
    const fleet = new Fleet(p), target = fleet.active
    assert.ok(fleet.park())
    const s = fleet.board(fleet.units[1])
    assert.equal(s.cfg.truck, '7500')
    assert.equal(target.body.mass, p.spec.mass + p.spec.battery)
    const hold = (seconds, command) => {
      for (let i = 0; i < Math.round(seconds * hz); i++)
        fleet.step(typeof command === 'function' ? command() : command)
    }

    // Drive out of the bay with reach retracted. Stop just under the
    // rear sill, where the moment arm about the front axle is longest.
    hold(1.6, () => ({tilt:levelTilt(s)}))
    hold(2.55, {drive:1, fine:true})
    hold(.45, {brake:true})
    assert.equal(s.impacts, 0)
    assert.ok(Math.abs(s.o.x - p.o.x - 2.35) < .025)
    assert.ok(p.wheels.every(w => w.normal > 0))

    hold(1.1, {lift:1, fine:true})
    hold(.3, {})
    assert.equal(s.parkContact.id, target.id)
    assert.equal(s.parkContact.wheels, 2)
    const [fl, fr, rr, rl] = p.wheels
    for (const w of [rr, rl]) {
      assert.ok(w.gap > .065)
      assert.equal(w.normal, 0)
    }
    assert.ok(Math.abs(rr.gap - rl.gap) < .004)
    for (const w of [fl, fr]) assert.ok(w.gap < 0 && w.normal > 9000)
    assert.ok(s.parkedLiftN > 17000 && s.parkedLiftN < 23000)
    const supported = fl.normal + fr.normal + s.parkedLiftN
    assert.ok(Math.abs(supported - target.body.mass * G) < 2000)
    assert.ok(!s.tip && !p.tip && !fleet.canBoard(target))

    hold(1.6, {lift:-1, fine:true})
    assert.ok(p.wheels.every(w => w.gap <= 0 && w.normal > 8000))
    assert.equal(s.parkedLiftN, 0)
    assert.equal(s.parkContact, null)
    assert.ok(fleet.canBoard(target))
  })
}
