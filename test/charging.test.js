import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Sim, levelTilt } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { Fleet } from '../src/fleet.js'
import { Walker } from '../src/walking.js'
import { DEG, DT, TPS, bays, setPhysicsRate } from '../src/spec.js'
import { branch } from '../src/forecast.js'
import { restore, snapshot } from '../src/snapshot.js'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))

function start(truck, charge = 37) {
  const s = new Sim({truck, spawn:'charging', mass:0, charge, height:.17, tilt:0})
  settleStart(s)
  return new Fleet(s)
}
function run(fleet, time, input, until) {
  for (let n = 0; n < Math.round(time * TPS); n++) {
    if (until?.()) return
    fleet.step(typeof input === 'function' ? input() : input)
  }
  if (until) assert.ok(until(), 'Control sequence timed out at ' + until)
}
function checkStandby(bay) {
  assert.equal(bay.state, 'standby')
  assert.equal(bay.unit, null)
  assert.equal(bay.amps, 0)
}
function checkCharging(bay, unit) {
  assert.equal(bay.state, 'charging')
  assert.ok(bay.unit === unit)
  assert.equal(unit.sim.chargingBay, bay.index)
  assert.ok(bay.amps > 0 && bay.volts > 0)
  assert.ok(bay.secondsLeft > 0 && Number.isFinite(bay.secondsLeft))
}

for (const hz of [60, 120, 240]) for (const truck of ['4250','7500']) {
  test(truck+' · reverse into 05, step off, operate another truck and return to the same charging pack at '+hz+' TPS', () => {
    setPhysicsRate(hz)
    const fleet = start(truck), initial = fleet.active, w = new Walker()
    const s = initial.sim, pack = s.pack, health = pack.health
    assert.equal(fleet.chargers.length, 5)
    for (let i = 0; i < 4; i++) checkCharging(fleet.chargers[i],fleet.units[i+1])
    const bay = fleet.chargers[4], fourth = fleet.chargers[3]
    checkStandby(bay)
    assert.equal(fleet.candidate(),null)
    const spare = fleet.units[4], spareStart = spare.sim.pack.charge

    // Only cab and walking controls from here. A moving or occupied
    // truck cannot take power even after its body crosses the bay line.
    run(fleet,9,{drive:-.29},() => s.o.z >= 14.8)
    assert.equal(fleet.park(),false)
    checkStandby(bay)
    run(fleet,.85,{brake:true})
    assert.ok(fleet.candidate() === bay)
    assert.equal(s.impacts,0)
    checkStandby(bay)
    assert.ok(spare.sim.pack.charge > spareStart)
    const before = pack.charge
    assert.ok(w.exit(s,initial.id))
    assert.ok(fleet.park())
    assert.equal(pack.charge,before)
    checkCharging(bay,initial)
    assert.ok(w.nearest(fleet.units) === initial)
    const seconds = bay.secondsLeft
    for (let n = 0; n < TPS; n++) fleet.idle()
    assert.ok(Math.abs(seconds - bay.secondsLeft - 1) < 1e-5)
    assert.ok(pack.charge > before && bay.addedAh > 0)
    assert.ok(Math.abs(bay.addedAh - (pack.charge-before)*pack.ah/100) < 1e-7)

    const keys = new Set(['KeyW'])
    function walkTo(x,z) {
      const gap = () => Math.hypot(w.x-x,w.z-z)
      for (let n = 0; n < 4*TPS && gap() > .16; n++) {
        w.look((w.yaw-Math.atan2(w.x-x,w.z-z))/.0036,0)
        w.step(fleet.world,keys,DT)
        fleet.idle()
      }
      assert.ok(gap() <= .16)
    }
    walkTo(10.9,w.z)
    assert.ok(w.nearest(fleet.units) === spare)
    const other = fleet.board(w.nearest(fleet.units))
    assert.ok(other === spare.sim)
    checkStandby(fourth)
    checkCharging(bay,initial)
    const atSwap = pack.charge

    // Forecast ticks must not count a second time on live chargers.
    for (const future of [branch(other),restore(structuredClone(snapshot(other)))])
      for(let k=0;k<8;k++) future.step({brake:true})
    assert.equal(pack.charge,atSwap)
    run(fleet,2,() => ({tilt:levelTilt(other)}))
    run(fleet,.4,{lift:1,fine:true})
    run(fleet,8,{drive:.3},() => other.o.z <= 11.5)
    run(fleet,.85,{brake:true})
    assert.ok(pack.charge > atSwap)
    const offBay = other.pack.charge
    assert.ok(w.exit(other,spare.id))
    assert.ok(fleet.park())
    checkStandby(fourth)
    walkTo(11.98,12.5)
    walkTo(12,15.74)
    walkTo(13.2,15.74)
    assert.ok(w.nearest(fleet.units) === initial)
    const charged = pack.charge
    assert.ok(fleet.board(w.nearest(fleet.units)) === s)
    checkStandby(bay)
    assert.equal(s.chargingBay,null)
    assert.ok(s.pack === pack)
    assert.equal(pack.charge,charged)
    assert.equal(pack.health,health)
    run(fleet,2,{drive:.22})
    assert.ok(s.o.z < 14.25)
    assert.ok(pack.charge < charged)
    assert.equal(other.pack.charge,offBay)
    assert.equal(fleet.candidate(),null)
  })
}

test('Bays reject a wrong heading, a straddling truck and a second claim on the same charger', () => {
  const fleet = start('7500'), s = fleet.world
  const place = (x,z,degrees) => {
    s.o.set(x,s.o.y,z)
    s.q.setFromAxisAngle(new Vector3(0,1,0),degrees*DEG)
    s.com = s.world(s.mass.c)
    return fleet.candidate()
  }
  const {x,z} = bays[4]
  assert.ok(place(x,z,0) === fleet.chargers[4])
  for (const args of [[x,z,180],[x,z,-90],[x,z,35],[x-1.25,z,0],[x,13.3,0],[x,15.5,0],[x,17.8,0],
    [bays[0].x,bays[0].z,0]]) assert.equal(place(...args),null)
  const before = s.pack.charge
  assert.ok(fleet.park())
  fleet.charge(30)
  assert.equal(s.pack.charge,before)
  checkCharging(fleet.chargers[0],fleet.units[1])
  checkStandby(fleet.chargers[4])
})

test('A fully discharged truck recovers under charge, stays connected at full, then boards under power', () => {
  // Deliberately initialise a stranded unit in an empty bay. It cannot
  // drive itself there because drive and lift have both cut out.
  const fleet = start('4250',0), s = fleet.world, first = fleet.active
  const {x,z} = bays[4], bay = fleet.chargers[4]
  s.o.set(x,s.o.y,z)
  s.com = s.world(s.mass.c)
  assert.ok(s.pack.depleted)
  assert.ok(fleet.park())
  checkCharging(bay,first)
  fleet.charge(120)
  assert.ok(!s.pack.depleted && s.pack.charge > 0)
  fleet.charge(12*3600)
  assert.equal(bay.state,'full')
  assert.ok(bay.unit === first)
  assert.equal(s.chargingBay,4)
  assert.equal(bay.amps,0)
  assert.equal(bay.secondsLeft,0)
  assert.equal(s.pack.charge,100)
  const delivered = bay.addedAh
  fleet.charge(3600)
  assert.equal(bay.addedAh,delivered)
  assert.equal(s.pack.charge,100)
  assert.ok(fleet.board(first) === s)
  checkStandby(bay)
  run(fleet,1.5,{drive:.2})
  assert.ok(!s.powerLoss && !s.lowerOnly)
  assert.ok(s.o.z < z-.3)
  const fresh = start('4250')
  checkStandby(fresh.chargers[4])
  assert.ok(fresh.world.pack.charge <= 37 && fresh.world.pack.charge > 36.9)
  for (const u of fresh.units.slice(1)) assert.ok(u.sim.pack.charge < 100)
})
