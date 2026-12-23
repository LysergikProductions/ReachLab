import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim, levelTilt } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { Walker } from '../src/walking.js'
import { receipt } from '../src/shipment.js'
import { inPocket } from '../src/geometry.js'
import { DT, TPS, setPhysicsRate, clamp, levels, aisleCentres, rackRows } from '../src/spec.js'
import { settleStart } from '../src/circuit.js'

// Exercise the route entirely through controls. No repositioning, load
// substitution, resets or shortcuts around the rolling and lifting solvers.
for (const rate of [60, 120, 240]) {
  test('Dock 02 to the top of aisle A via a walking truck change at ' + rate + ' TPS', () => {
    setPhysicsRate(rate)
    const dock = new Sim({spawn:'trailer', deadman:'immediate', snow:true})
    settleStart(dock)
    const fleet = new Fleet(dock)
    let truck = dock
    const run = (seconds, control = {}, until) => {
      for (let i = 0; i < Math.round(seconds * TPS); ++i) {
        if (until?.()) return
        truck.step(typeof control === 'function' ? control() : control)
      }
      if (until) assert.ok(until(), 'Timed out waiting for ' + until)
    }
    const stop = (seconds = .8) => run(seconds, {brake:true})
    const first = dock.stock.find(b => b.p.lot === 1)
    const { uid, mass } = first.p, x = first.o.x
    const count = dock.stock.length
    assert.equal(receipt(dock).inside, 24)
    assert.equal(dock.spec.name, '4250-C40TT')

    // Drive onto the snowy plate. Use a lower second approach speed
    // to stop before making contact with the next row of salt.
    run(12, {drive:.55}, () => dock.o.x < x + 6.5)
    run(12, {drive:.14}, () => dock.o.x < x + 2.65)
    stop(1.1)
    assert.ok(inPocket(dock, first.p).insertion > .8)
    assert.ok(dock.dockBed.truckN > 0)
    run(.5, {lift:1})
    stop(.75)
    assert.equal(dock.load?.uid, uid)
    run(12, {drive:-.41}, () => dock.o.x > -7.7)
    stop(1.9)
    assert.ok(Math.abs(dock.netKg - mass) < 2)
    run(4, {lift:-1, fine:true}, () => dock.h < .095)
    run(.75)
    run(5, {drive:-.22}, () => dock.o.x > -5)
    stop()
    const staged = dock.stock.find(b => b.p.uid === uid)
    assert.equal(receipt(dock).received, 1)
    assert.ok(Math.abs(staged.p.y) < .001)
    assert.equal(dock.load, null)

    // Retreat out of the working lane, stop near the chargers, then
    // walk around the outer flank to the rear step of the first 7500.
    run(7, {drive:-.42, steer:-.57}, () => dock.yaw() < .35)
    run(7, {drive:-.33, center:true}, () => dock.o.z > 11)
    stop()
    const walker = new Walker()
    const parkedAt = dock.o.clone(), charge = dock.pack.charge
    assert.ok(walker.exit(dock, fleet.active.id))
    assert.ok(fleet.park())
    const forward = new Set(['KeyW','ShiftLeft'])
    for (const [x,z] of [[1,18], [1,26.4], [6.85,26.4], [6.85,25]]) {
      const distance = () => Math.hypot(x - walker.x, z - walker.z)
      for (let n = 0; n < 5 * TPS && distance() > .18; ++n) {
        walker.look((walker.yaw - Math.atan2(walker.x - x, walker.z - z)) / .0036, 0)
        walker.step(dock, forward, DT)
        fleet.idle()
      }
      assert.ok(distance() <= .18, 'Could not walk to the next waypoint')
    }
    const next = walker.nearest(fleet.units)
    assert.equal(next?.id, fleet.units[1].id)
    truck = fleet.board(next)
    assert.equal(truck.spec.name, '7500-R45TT')
    assert.equal(truck.dockBed, dock.dockBed)
    assert.equal(truck.stock, dock.stock)
    assert.ok(truck.stock.includes(staged))
    assert.equal(receipt(truck).received, 1)
    assert.notEqual(truck.pack.charge, charge)
    assert.notEqual(truck.pack.health, dock.pack.health)

    // The parked 7500 starts with the blades tilted onto the slab.
    // Use the same levelling control as the cab before taking up slack.
    assert.equal(truck.tilt,truck.spec.tiltDown)
    run(2.5, () => ({tilt:levelTilt(truck)}), () => truck.tilt===0 && truck.act.tilt===0)
    assert.equal(truck.slack,0)

    // Use the unsteered load-wheel axle to track the centre of the lane.
    // A wrapped heading error keeps the feedback continuous through ±π.
    const west = Math.PI / 2
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
    const pivotX = () => truck.o.x - Math.sin(truck.yaw()) * truck.spec.wheelbase
    const pivotZ = () => truck.o.z - Math.cos(truck.yaw()) * truck.spec.wheelbase
    const heading = (yaw, drive, correction = 0) => ({
      drive, steer:clamp((wrap(truck.yaw() - yaw) + correction) * Math.sign(drive) * 2.1, -.8, .8),
    })
    run(.23, {lift:1, fine:true})
    // Clear the neighbouring forks, turn north down the apron, then
    // swing west into the original staging lane opposite Dock 02.
    run(7, {drive:.3}, () => pivotX() < 2.7)
    run(8, {drive:.34, steer:.53}, () => truck.yaw() < .3)
    run(25, () => heading(0, .3, (1.45 - pivotX()) * .45), () => pivotZ() < staged.o.z + 2.4)
    run(8, {drive:.38, steer:-.45}, () => truck.yaw() > 1.2)
    run(12, () => heading(west, .25, (pivotZ() - staged.o.z) * .47), () => truck.o.x < staged.o.x + 3.5)
    stop()
    run(4, {drive:.135, center:true}, () => truck.o.x < staged.o.x + 1.94)
    stop()
    assert.ok(inPocket(truck, staged.p).insertion > .9)
    run(.95, {lift:1})
    run(.75)
    assert.equal(truck.load?.uid, uid)
    assert.ok(Math.abs(truck.netKg - mass) < 2)
    assert.equal(receipt(truck).received, 0)
    assert.equal(receipt(truck).active, 1)
    assert.equal(truck.stock.length, count - 1)

    // Back along the dock and turn into aisle A. Leave space for the
    // rear of the truck to swing while squaring up to the second bay.
    run(8, {drive:-.38}, () => truck.o.x > -4)
    run(8, {drive:-.38, steer:.49}, () => truck.yaw() > 2.75)
    run(12, () => heading(Math.PI, -.36), () => pivotZ() < aisleCentres[0] + 2.2)
    run(9, {drive:-.38, steer:-.49}, () => wrap(truck.yaw() - west) < .42)
    const lane = aisleCentres[0] - .82
    for (const [speed, x] of [[-.48,10], [-.38,17], [-.18,22.27]]) {
      run(15, () => heading(west, speed, (lane - pivotZ()) * .41), () => truck.o.x > x)
    }
    stop()
    run(1.1, {steer:-.972})
    run(8, {drive:-.21, steer:-.972}, () => truck.yaw() < .065)
    stop()
    run(1.2, {center:true})

    // Lift clear of the beams before approaching. Verify actual support
    // after the full reach stroke, lowering, retraction and withdrawal.
    const top = levels.at(-1)
    run(20, {lift:1}, () => truck.h > top + .231)
    run(.9)
    run(8, {drive:.26}, () => truck.o.z < aisleCentres[0] + .13)
    stop()
    run(.95)
    run(3, {extend:1})
    run(.7)
    assert.equal(truck.reach, truck.spec.reach)
    assert.equal(truck.load?.uid, uid)
    run(4, {lift:-1, fine:true}, () => truck.h < top + .095)
    run(.7)
    run(3, {extend:-1})
    run(.8)
    run(8, {drive:-.25}, () => truck.o.z > aisleCentres[0] + .99)
    stop()
    assert.equal(truck.load, null)
    assert.equal(truck.stock.length, count)
    const [racked, duplicate] = truck.stock.filter(b => b.p.uid === uid)
    assert.ok(racked && !duplicate && !truck.awake.has(racked))
    assert.ok(Math.abs(racked.p.y - top) < .001)
    assert.ok(Math.abs(racked.p.x - 20.98) < .20)
    assert.ok(Math.abs(racked.p.z - rackRows[0]) < .06)
    assert.equal(inPocket(truck, racked.p).insertion, 0)
    const result = receipt(truck)
    assert.deepEqual([result.received, result.inside, result.moving, result.gross], [1, 23, 0, mass])
    assert.equal(result.state[0], 'received')
    assert.ok(dock.o.equals(parkedAt))
    assert.equal(dock.pack.charge, charge)
    assert.ok(!truck.tip && !dock.tip)
    assert.equal(truck.impacts + dock.impacts, 0)
  })
}
