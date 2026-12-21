import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { TPS, setPhysicsRate, truck } from '../src/spec.js'
import { settleStart } from '../src/circuit.js'
import { fixedNear, inPocket } from '../src/geometry.js'
import { lanes, PB, front, normal } from '../src/pushSpec.js'

// Measure both edges of both runners in lane coordinates. Checking only
// the centre height misses a tilted pallet hanging off one of the stops.
function verifyFront(box, lane, stops) {
  const base = box.o.clone().sub(lane.o).addScaledVector(box.e[1], -box.l[1])
  const lip = Math.min(...stops.map(b => b.o.clone().sub(lane.o).dot(front) - b.radius(front)))
  for (const side of [-1, 1]) for (const end of [-1, 1]) {
    const corner = base.clone().addScaledVector(box.e[0], side * PB.gauge / 2)
      .addScaledVector(box.e[2], end * box.l[2])
    assert.ok(Math.abs(corner.dot(normal) - PB.rail) < .001, 'Runner must rest on rail')
    assert.ok(corner.dot(front) <= lip + .00025, 'Runner must clear the stop')
  }
  assert.ok(Math.abs(base.z) < .022, 'Runners must overlap both tracks')
}

for (const rate of [60, 120, 240]) {
  test('Dock 09 · fill both positions, withdraw, retrieve and let the loaded cart return at ' + rate + ' TPS', () => {
    setPhysicsRate(rate)
    const s = new Sim({ spawn: 'pushback', truck: '7500', mass: 1100, height: 3.635,
      extension: truck.reach, tilt: 1.4, deadman: 'immediate', snow: true })
    settleStart(s)
    const i = lanes.findIndex(l => l.label === '09-1-C'), lane = lanes[i], cart = s.push[i]
    const rear = s.stock.find(b => b.p.uid === 'dock-' + i)
    const home = rear.o.clone(), first = s.load.uid
    const count = s.stock.length
    const stops = fixedNear(s,lane.x,lane.z,1,1).filter(b => b.lane === i && b.kind === 'pallet stop')
    assert.equal(stops.length, 2)
    assert.equal(rear.p.mass, 900)
    const run = (duration, input = {}, until) => {
      for (let j=0; j<Math.round(duration*TPS); j++) {
        if (until?.()) return
        s.step(input)
        assert.equal(cart.mode, 'rail')
        assert.equal(cart.broken, 0)
      }
      if (until) assert.ok(until(), 'Did not reach ' + until)
    }
    const brake = duration => run(duration, { brake:true })

    // Contact the first load with the second, easing off near the rear stop.
    run(7, {drive:.3}, () => cart.depth > 1.03)
    run(4, {drive:.08}, () => cart.depth > 1.202)
    brake(.85)
    assert.ok(cart.depth > 1.19 && cart.depth < PB.stroke + .002)
    assert.ok(rear.o.x < home.x - 1.18 && rear.o.y > home.y + .034)
    assert.equal(s.load?.uid, first)

    // Place the incoming pallet on the rails, retract and reverse clear.
    run(2.5, {lift:-1, fine:true}, () => s.h < 3.45)
    run(.7)
    run(3, {extend:-1}, () => s.reach < .01)
    run(3.4, {drive:-.27}, () => s.o.x > -12.24)
    brake(.8)
    const placed = s.stock.find(b => b.p.uid === first)
    assert.ok(placed && !s.load && !placed.supported)
    assert.equal(inPocket(s, placed.p).insertion, 0)
    assert.equal(s.stock.length, count + 1)
    verifyFront(placed, lane, stops)
    assert.ok(cart.depth > 1.18 && Math.abs(cart.speed) < .002)
    assert.equal(cart.rests, 4)

    // An occupied, unattended lane must not creep as other work continues.
    brake(1)
    assert.ok(!cart.active && !s.awake.has(placed) && !s.awake.has(rear))
    const stopped=cart.depth
    brake(1)
    assert.equal(cart.depth,stopped)

    // Re-enter, lift above the front lips and back away. The returning
    // cart must bring the original load with it without replacing either.
    run(2.8, {extend:1}, () => s.reach > .575)
    // Allow the reach truck to cross the deployed leveler's hinge.
    // The insertion depth and all four seating tolerances stay unchanged.
    run(4, {drive:.24}, () => inPocket(s,placed.p).insertion > .93)
    brake(.7)
    assert.ok(inPocket(s, placed.p).insertion > .92)
    run(2.5, {lift:1, fine:true}, () => s.h > 3.59)
    run(.65)
    // While the two loads still touch, the pallet can be supported by
    // the blade contacts before the solver combines it with the truck.
    assert.equal(s.pickup?.state, 'carried')
    assert.equal(s.load?.uid ?? s.pickup?.box?.p.uid, first)
    run(6, {drive:-.4}, () => s.o.x > -11.44)
    brake(1.5)
    assert.equal(s.load?.uid, first)
    assert.equal(s.stock.length, count)
    assert.ok(s.stock.includes(rear))
    assert.ok(Math.abs(cart.depth) < .002 && Math.abs(cart.speed) < .002)
    assert.equal(cart.rests, 4)
    assert.ok(rear.o.distanceTo(home) < .01, 'Rear pallet drifted ' + rear.o.distanceTo(home) + ' m')
    assert.ok(!s.tip)
  })
}
