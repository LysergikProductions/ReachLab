import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { Walker } from '../src/walking.js'
import { inPocket } from '../src/geometry.js'
import { receipt, van, mixedVan } from '../src/shipment.js'
import { DT, TPS, setPhysicsRate, clamp } from '../src/spec.js'
import { settleStart } from '../src/circuit.js'

// Start in a real cab with the complete fleet present. Only use the operator
// controls for approach, entry, lifting, reversing and placement.
function start(t, config) {
  const original = TPS
  t.after(() => setPhysicsRate(original))
  setPhysicsRate(60)
  const dock = new Sim({deadman:'immediate', snow:true, ...config})
  settleStart(dock)
  const fleet = new Fleet(dock)
  const run = (seconds, control = {}, until) => {
    for (let i = 0; i < Math.round(seconds * TPS); ++i) {
      if (until?.()) return
      fleet.step(typeof control === 'function' ? control() : control)
    }
    if (until) assert.ok(until(), 'Timed out waiting for ' + until)
  }
  const stop = (seconds = .8) => run(seconds, {brake:true})
  assert.equal(receipt(dock, van).inside, 24)
  assert.equal(receipt(dock, mixedVan).inside, 24)
  return {dock, fleet, run, stop}
}

function lift({dock, run, stop}, first, bed, other) {
  const x = first.o.x
  run(12, {drive:.14, center:true}, () => dock.o.x < x + 2.65)
  stop(1.1)
  assert.ok(inPocket(dock, first.p).insertion > .8)
  assert.ok(bed.truckN > 10000)
  assert.equal(other.truckN, 0)
  run(.5, {lift:1})
  stop(.75)
  assert.equal(dock.load?.uid, first.p.uid)
  assert.ok(bed.cargoN < bed.referenceN)
  assert.ok(Math.abs(other.cargoN - other.referenceN) < 1)
}

function stage({dock, run, stop}, first, model) {
  const {uid, mass} = first.p
  run(12, {drive:-.41}, () => dock.o.x > -7.7)
  stop(1.9)
  assert.equal(dock.load?.uid, uid)
  assert.equal(dock.dockBed.truckN, 0)
  assert.equal(dock.mixedBed.truckN, 0)
  run(4, {lift:-1, fine:true}, () => dock.h < .095)
  run(.75)
  run(5, {drive:-.22}, () => dock.o.x > -5)
  stop()
  assert.equal(dock.load, null)
  const staged = dock.stock.filter(b => b.p.uid === uid)
  assert.equal(staged.length, 1)
  // Liquid in the tote can still be sloshing after the forks clear it.
  run(12, {brake:true}, () => !dock.awake.has(staged[0]))
  assert.ok(Math.abs(staged[0].p.y) < .001)
  const tally = receipt(dock, model)
  assert.equal(tally.inside, 23)
  assert.equal(tally.received, 1)
  assert.equal(tally.gross, mass)
}

test('Trailer start overrides the truck and lines up on the requested salt lane with both vans live', t => {
  const route = start(t, {spawn:'trailer', lane:'right', truck:'7500'})
  const {dock, run} = route
  const first = dock.stock.find(b => b.p.lot === 2)
  assert.equal(dock.spec.name, '4250-C40TT')
  assert.ok(Math.abs(dock.o.z - first.o.z) < .01)
  run(12, {drive:.55}, () => dock.o.x < first.o.x + 6.5)
  lift(route, first, dock.dockBed, dock.mixedBed)
  stage(route, first, van)
  assert.equal(receipt(dock, mixedVan).inside, 24)
})

test('Ordinary dock start can unload Dock 05 across a walking cab change on the leveler', t => {
  const route = start(t, {spawn:'dock', truck:'4250', mass:0, height:.092})
  const {dock, fleet, run, stop} = route
  const first = dock.stock.find(b => b.p.mixedLot === 1)
  const z = first.o.z
  // Back out of Dock 02 and turn south along the apron. Track the fixed
  // load-wheel axle through the second turn and approach the left pocket.
  const pivotZ = () => dock.o.z - Math.cos(dock.yaw()) * dock.spec.wheelbase
  run(7, {drive:-.4, steer:-.5}, () => dock.yaw() < .35)
  run(24, () => ({drive:-.4, steer:clamp(-dock.yaw()*2.2, -.75, .75)}), () => pivotZ() > z-1.59)
  run(6, {drive:-.35, steer:.55}, () => dock.yaw() > 1.4)
  stop()
  run(18, () => ({
    drive:.3, steer:clamp((dock.yaw()-Math.PI/2 + (pivotZ()-z)*.47)*2.1, -.75, .75),
  }), () => dock.o.x < first.o.x + 6.5)
  lift(route, first, dock.mixedBed, dock.dockBed)

  const walker = new Walker()
  const leave = () => {
    assert.ok(walker.exit(fleet.world, fleet.active.id))
    assert.ok(fleet.park())
  }
  const forward = new Set(['KeyW','ShiftLeft'])
  const walkTo = (x, z) => {
    const distance = () => Math.hypot(x - walker.x, z - walker.z)
    for (let n = 0; n < 12 * TPS && distance() > .18; ++n) {
      walker.look((walker.yaw - Math.atan2(walker.x-x, walker.z-z)) / .0036, 0)
      walker.step(fleet.world, forward, DT)
      fleet.idle()
    }
    assert.ok(distance() <= .18, 'Could not reach the next waypoint')
  }
  leave()
  const {x:stepX, z:stepZ} = walker
  walkTo(-8, stepZ)
  // The south end of the bank lies at the same end as the 7500's step.
  walkTo(1.95, 26.4)
  walkTo(6.65, 26.4)
  walkTo(6.65, 25)
  const reach = fleet.board(walker.nearest(fleet.units))
  assert.equal(reach?.spec.name, '7500-R45TT')
  stop()
  assert.equal(reach.mixedBed, dock.mixedBed)
  assert.equal(reach.dockBed, dock.dockBed)
  assert.ok(reach.mixedBed.truckN > 10000)
  assert.equal(reach.dockBed.truckN, 0)
  assert.equal(receipt(reach, mixedVan).active, 1)
  assert.equal(receipt(reach, van).active, 0)
  leave()
  walkTo(6.65, 26.4)
  walkTo(1.95, 26.4)
  walkTo(-8, stepZ)
  walkTo(stepX, stepZ)
  assert.ok(fleet.board(walker.nearest(fleet.units)) === dock)
  stage(route, first, mixedVan)
  assert.equal(receipt(dock, van).inside, 24)
})
