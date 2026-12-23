import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { circuitConfig } from '../src/circuit.js'
import { truck, dockTruck, ratioForTurns, turnsForRatio, setPhysicsRate, TPS } from '../src/spec.js'
import { savedTillerRatio } from '../src/settings.js'
import { snapshot, restore } from '../src/snapshot.js'
import { driveIndex } from '../src/wheels.js'

const rev = Math.PI * 2
const near = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b)
function stop(s, sign, input) {
  const from = s.discAngle
  for (let n=0; n<30*TPS; ++n) {
    s.steering({...input,steer:sign})
    if (s.steer===sign*s.spec.steerLimit) return (s.discAngle-from)/rev
  }
  assert.fail('Steering did not reach the stop')
}

test('7500 defaults are six revolutions and the 4250 retains its previous settings', () => {
  near(turnsForRatio(truck.tillerRatio),6)
  near(new Sim().cfg.tillerRatio, 6*Math.PI/truck.steerLimit)
  near(new Sim(circuitConfig()).cfg.tillerRatio, truck.tillerRatio)
  near(new Sim({truck:'4250'}).cfg.tillerRatio, 2.75)
  near(new Sim({spawn:'trailer'}).cfg.tillerRatio, dockTruck.tillerRatio)
  near(new Sim({truck:'4250',tillerRatio:3.25}).cfg.tillerRatio, 3.25)
  near(new Sim({truck:'4250',tillerRatio:truck.tillerRatio}).cfg.tillerRatio,dockTruck.tillerRatio)
  near(new Sim({truck:'7500',tillerRatio:Infinity}).cfg.tillerRatio,truck.tillerRatio)
  near(turnsForRatio(new Sim({tillerRatio:ratioForTurns(5.5)}).cfg.tillerRatio),5.5)
})

test('A saved Dockstocker ratio never changes a fresh reach wheel', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const saved = new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>saved.get(key)??null}})
  try {
    near(savedTillerRatio('4250'),3.25)
    saved.set('reachlab.tillerRatio','3.65')
    near(savedTillerRatio('4250'),3.65)
    near(turnsForRatio(savedTillerRatio('7500')),6)
    saved.set('reachlab.tillerRatio.7500',String(ratioForTurns(5.25)))
    near(turnsForRatio(savedTillerRatio('7500')),5.25)
    near(savedTillerRatio('4250'),3.65)
  } finally {
    if (original) Object.defineProperty(globalThis,'localStorage',original)
    else delete globalThis.localStorage
  }
})

for (const hz of [60,120,240]) for (const [truck,turns] of [['7500',6],['5500',3]]) {
  test(truck+' · '+turns+' turns at both key speeds and on USB, even after free spin at '+hz+' TPS', () => {
    setPhysicsRate(hz)
    for (const input of [{keySteer:true},{keySteer:true,fine:true},{usb:true}]) {
      const s = new Sim({truck,assist:false})
      near(stop(s,-1,input),-turns/2)
      near(stop(s,1,input),turns)
      const start=s.discAngle
      for(let i=0;i<hz/2;i++) s.steering({...input,steer:1})
      near(s.discAngle-start,.5*1.6*(input.fine ? .35 : 1)*s.cfg.tillerRatio)
      near(stop(s,-1,input),-turns)
      assert.equal(s.lockCount,3)
      const left=s.discAngle
      s.steering({center:true})
      for(let i=0;i<hz;i++)s.steering({})
      near(s.steer,0)
      near((s.discAngle-left)/rev,turns/2)
    }
  })
}

test('5500 · free spin leaves the drive tyre at lock and reverses on the first encoder sample', () => {
  for (const sign of [-1,1]) {
    const s = new Sim({truck:'5500',assist:false,tillerRatio:ratioForTurns(3.25)})
    const limit = sign*s.spec.steerLimit, ratio = s.cfg.tillerRatio
    const drive = driveIndex(s)
    s.step({encoder:[limit*ratio]})
    near(s.steer,limit)
    const bearing=s.wheels[drive].steer
    s.step({encoder:[sign*5*rev]})
    near(s.wheels[drive].steer,bearing)
    near(s.discAngle,limit*ratio+sign*5*rev)
    const next=restore(snapshot(s))
    next.step({encoder:[sign*.25,-sign*.002]})
    near(next.steer,limit-sign*.002/ratio)
    near(next.discAngle,s.discAngle+sign*.248)
    assert.ok(Math.abs(next.wheels[drive].steer)<Math.abs(bearing))
    assert.equal(next.lockCount,1)
  }
})

test('The 7500 follows direct wheel travel through zero, across a snapshot and into either stop', () => {
  let s=new Sim({truck:'7500',mass:0})
  s.steering({encoder:[-3*rev]})
  near(s.steer,-truck.steerLimit)
  for (let i=1;i<=24;i++) {
    s.steering({encoder:[rev/4]})
    near(s.steer,truck.steerLimit*(i/12-1))
    near(s.discAngle/rev,i/4-3)
    if (i===9) s=restore(snapshot(s))
  }
  assert.equal(s.lockCount,2)
  s.steering({encoder:[-6*rev]})
  near(s.steer,-truck.steerLimit)
  near(s.discAngle/rev,-3)
})

for (const hz of [60,120,240]) {
  test('4250 · crank stops at either lock with no overtravel or delayed reversal at '+hz+' TPS', () => {
    setPhysicsRate(hz)
    for (const ratio of [1.5,3.25,4]) for (const input of [{keySteer:true},{keySteer:true,fine:true},{usb:true}]) {
      const s=new Sim({truck:'4250',assist:false,tillerRatio:ratio})
      for(const sign of [-1,1]) {
        const from=s.steer
        const travel=stop(s,sign,input)
        near(travel*rev,(sign*s.spec.steerLimit-from)*ratio)
        const bearing=s.discAngle, hits=s.lockCount
        for(let n=0;n<hz;n++) s.steering({...input,steer:sign})
        assert.equal(s.discAngle,bearing)
        assert.equal(s.lockCount,hits)
        s.steering({...input,steer:-sign})
        assert.ok(sign*(bearing-s.discAngle)>0)
        near(s.discAngle,s.steer*ratio)
      }
      s.steering({center:true})
      for (let n=0;n<hz;n++) s.steering({})
      assert.equal(s.discAngle,0)
    }
  })
}
test('4250 · extra mouse rotation is discarded before the next sample in the same tick', () => {
  const s=new Sim({truck:'4250',tillerRatio:3.25,assist:false})
  const stopAngle=s.spec.steerLimit*s.cfg.tillerRatio
  for (const sign of [-1,1]) {
    s.steering({encoder:[sign*8*rev,sign*.75,-sign*.002]})
    near(s.discAngle,sign*(stopAngle-.002))
    near(s.steer,s.discAngle/s.cfg.tillerRatio)
    assert.ok(Math.abs(s.steer)<s.spec.steerLimit)
  }
  assert.equal(s.lockCount,2)
})
