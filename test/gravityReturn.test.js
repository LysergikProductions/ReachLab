import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { hydraulicSound } from '../src/sound.js'
import { availableLift } from '../src/battery.js'

const run = (s,n,input={})=>{
  for(let j=0;j<n;j++) s.step(input)
  return s
}
const down={lift:-1}
for(const truck of ['7500','4250']){
  // Avoid the estimated 4250 1.395 m transfer dwell when measuring
  // uninterrupted valve flow. The long descent tests the transfer itself.
  const make = options=>new Sim({truck,spawn:'open',height:truck==="4250"?1.31:1.6,charge:0,health:40,mass:0,...options})
  test(truck+' · gravity return works during a reversal while the battery is at the voltage floor',()=>{
    const s=run(make({charge:5,mu:.25}),300,{drive:1})
    let simultaneous=0
    for(let i=0;i<280;i++){
      s.step({drive:-1,lift:-1})
      if(s.pack.limited && Math.abs(s.pack.volts-28.8)<1e-7 && s.liftFlow<0) {
        assert.ok(s.pack.charge>0 && !s.powerLoss)
        assert.equal(s.pack.hydraulics,0)
        assert.ok(hydraulicSound(s).lower>0)
        simultaneous++
      }
    }
    assert.ok(simultaneous>0)
    assert.ok(s.h<s.cfg.height-.4)
  })
  test(truck+' · losing the last usable charge during a powered lift retains controlled lowering',()=>{
    const s=run(make({charge:.001,height:truck==="4250"?1.25:1.5,mass:1800}),100,{lift:1})
    assert.ok(Math.abs(s.pack.minimum-28.8)<1e-7 && s.pack.depleted && s.powerLoss && s.lowerOnly)
    assert.ok(s.h>s.cfg.height)
    const top=s.h
    run(s,80,{drive:1,lift:1,tilt:1,side:1,extend:1,steer:1})
    assert.equal(s.h,top)
    assert.equal(availableLift(s,.4),0)
    assert.equal(availableLift(s,-.4),-.4)
    const input=Object.freeze({lift:-1,drive:-1,tilt:-1,extend:1,side:-1,steer:-1})
    run(s,240,input)
    assert.ok(s.h<top-.3)
    assert.ok(s.wheels.filter(w=>w.powered).every(w=>w.brakeMode==='locked' && !w.rpm && !w.driveForce))
    assert.deepEqual([s.tilt,s.shift,s.reach,s.steer,s.handle],[0,0,0,0,0])
    for(const k of ['charge','amps','watts','hydraulics','motorWatts','aux'])assert.equal(s.pack[k],0,k)
    assert.ok(hydraulicSound(s).lower>0 && hydraulicSound(s).flow===0)
    run(s,100)
    const stopped=s.h
    run(s,120)
    assert.equal(s.h,stopped)
    assert.equal(hydraulicSound(s).lower,0)
  })
  test(truck+' · start empty, cross the mast changeover, set down a loaded pallet and stop at the lift limit',()=>{
    const s=make({height:3.2,mass:1200})
    assert.equal(s.load.mass,1200)
    let transferHiss=false
    for(let i=0;i<2000;i++) {
      s.step(down)
      if(s.transferring && hydraulicSound(s).lower>0) transferHiss=true
      assert.equal(s.pack.hydraulics,0)
      assert.equal(s.pack.amps,0)
      assert.equal(s.deadmanTime,0)
    }
    assert.ok(transferHiss)
    assert.equal(s.mastHits,1)
    assert.equal(s.mastDir,-1)
    assert.equal(s.h,s.spec.minLift)
    assert.equal(s.load,null)
    const pallet=s.stock.at(-1)
    assert.equal(pallet.p.mass,1200)
    assert.ok(Math.abs(pallet.o.y-pallet.b)<.001)
    assert.ok(Math.abs(s.netKg)<.01)
    assert.deepEqual(hydraulicSound(s),{flow:0,lower:0})
  })
  test(truck+' · depletion during descent preserves fine control and the predicted trajectory',()=>{
    const s=run(make({charge:.00002,height:2.9}),10,down)
    assert.ok(s.pack.charge>0 && s.liftFlow<0)
    const future=branch(s)
    run(future,120,down)
    assert.ok(future.lowerOnly && !s.lowerOnly)
    for(let i=0;i<120;i++) {
      const h=s.h
      s.step(down)
      assert.ok(s.h<h)
    }
    assert.equal(s.h,future.h)
    const fine=run(make(),200,{lift:-1,fine:true})
    const full=run(make(),200,down)
    assert.ok(full.h<fine.h && fine.h<fine.cfg.height)
    assert.ok(hydraulicSound(fine).lower<hydraulicSound(full).lower)
  })
}
test('An explicit disconnect overrides the valve even with a depleted pack. The pedal timeout remains separate.',()=>{
  const s=new Sim({spawn:'open',height:1.7,charge:0,deadmanDelay:1,mass:0})
  run(s,300,{powerLoss:true,lift:-1})
  assert.ok(s.powerLoss && !s.lowerOnly)
  assert.equal(s.h,1.7)
  assert.deepEqual(hydraulicSound(s),{flow:0,lower:0})
  run(s,120,{brake:true,lift:-1})
  assert.ok(s.lowerOnly && s.h<1.6)
  run(s,200,{brake:true,lift:-1})
  const stopped=s.h
  run(s,180,{brake:true,lift:-1})
  assert.equal(s.h,stopped)
  assert.deepEqual(hydraulicSound(s),{flow:0,lower:0})
  run(s,100,down)
  assert.ok(s.h<stopped && s.deadmanTime===0)
})
