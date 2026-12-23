import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Sim, levelTilt } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { Fleet } from '../src/fleet.js'
import { installBodies } from '../src/parkedBody.js'
import { Walker } from '../src/walking.js'
import { DEG, DT, TPS, bays, setPhysicsRate } from '../src/spec.js'
import { bayWorld, bayLocal, bayYaw, localBays } from '../src/bayLayout.js'
import { branch } from '../src/forecast.js'
import { restore, snapshot } from '../src/snapshot.js'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))
const alongBay = o => bayLocal(o.x,o.z).z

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

test('The five charging bays run north along the new bank with every parked truck facing west', () => {
  const fleet=start('7500')
  assert.equal(bayYaw,Math.PI/2)
  for (const [i,bay] of bays.entries()) {
    assert.equal(bay.x,6.25)
    assert.equal(bay.z,25-2.5*i)
    assert.deepEqual(bayLocal(bay.x,bay.z),localBays[i])
    const truck=i===4?fleet.world:fleet.units[i+1].sim
    assert.ok(Math.abs(truck.yaw()-Math.PI/2)<.001)
    assert.ok(Math.abs(truck.o.z-bay.z)<.001)
    assert.ok(Math.abs(truck.o.x-(i===4?2.55:6.25))<.005)
  }
})

test('A loaded 7500 can drive both ways at x = 12 past all five occupied charging bays', () => {
  setPhysicsRate(120)
  const fleet=start('4250')
  run(fleet,9,{drive:-.29},()=>fleet.world.o.x>=5.85)
  run(fleet,1,{brake:true})
  assert.ok(fleet.park())
  for(const charger of fleet.chargers)assert.equal(charger.state,'charging')

  // Give the passing truck all five passive chassis as well as the real
  // fixed warehouse geometry. None of the parked trucks has to move aside.
  const s=new Sim({truck:'7500',spawn:'open',mass:1100,height:.18,tilt:0})
  s.o.set(12,s.o.y,9)
  s.com=s.world(s.mass.c)
  installBodies(s,fleet.world.parkBodies,s.fixed)
  assert.equal(s.parkBodies.length,5)
  const origins=s.parkBodies.map(b=>b.o.clone())
  settleStart(s)
  for(const [drive,goal] of [[-.65,30],[.65,9]]) {
    const reached=()=>drive<0?s.o.z>=goal:s.o.z<=goal
    for(let n=0;n<16*TPS&&!reached();n++) {
      s.step({drive})
      assert.ok(Math.abs(s.o.x-12)<.30)
      assert.ok(!s.contact&&!s.parkContact)
    }
    assert.ok(reached())
    for(let n=0;n<2.5*TPS;n++)s.step({brake:true})
    assert.ok(s.groundSpeed<.02)
    assert.equal(s.impacts,0)
    assert.equal(s.load?.mass,1100)
    assert.ok(!s.tip)
    for(const [i,b] of s.parkBodies.entries()) assert.ok(b.o.equals(origins[i]))
  }
})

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
    run(fleet,9,{drive:-.29},() => alongBay(s.o) >= 14.8)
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
    function walkTo(u,v) {
      const {x,z}=bayWorld(u,v)
      const gap = () => Math.hypot(w.x-x,w.z-z)
      for (let n = 0; n < 4*TPS && gap() > .16; n++) {
        w.look((w.yaw-Math.atan2(w.x-x,w.z-z))/.0036,0)
        w.step(fleet.world,keys,DT)
        fleet.idle()
      }
      assert.ok(gap() <= .16)
    }
    walkTo(10.9,alongBay(w))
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
    run(fleet,8,{drive:.3},() => alongBay(other.o) <= 11.5)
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
    assert.ok(alongBay(s.o) < 14.25)
    assert.ok(pack.charge < charged)
    assert.equal(other.pack.charge,offBay)
    assert.equal(fleet.candidate(),null)
  })
}

test('Bays reject a wrong heading, a straddling truck and a second claim on the same charger', () => {
  const fleet = start('7500'), s = fleet.world
  const place = (u,v,degrees) => {
    const {x,z}=bayWorld(u,v)
    s.o.set(x,s.o.y,z)
    s.q.setFromAxisAngle(new Vector3(0,1,0),bayYaw+degrees*DEG)
    s.com = s.world(s.mass.c)
    return fleet.candidate()
  }
  const {x,z} = localBays[4]
  assert.ok(place(x,z,0) === fleet.chargers[4])
  for (const args of [[x,z,180],[x,z,-90],[x,z,35],[x-1.25,z,0],[x,13.3,0],[x,15.5,0],[x,17.8,0],
    [localBays[0].x,localBays[0].z,0]]) assert.equal(place(...args),null)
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
  assert.ok(s.o.x < x-.3)
  const fresh = start('4250')
  checkStandby(fresh.chargers[4])
  assert.ok(fresh.world.pack.charge <= 37 && fresh.world.pack.charge > 36.9)
  for (const u of fresh.units.slice(1)) assert.ok(u.sim.pack.charge < 100)
})
