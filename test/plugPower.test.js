import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { drivePower } from '../src/battery.js'
const run = (s, n, drive) => {
  for (let i=0; i<n; i++) s.step({drive})
  return s
}
const eq = (a,b) => assert.ok(Math.abs(a-b)<1e-7, a+' != '+b)
const truckAtSpeed = (truck, mu, sign = 1, charge = 75, health = 100) =>
  run(new Sim({spawn:'open',mass:0,truck,mu,charge,health}),350,.6*sign)

test('Opposing torque costs power near zero shaft speed, generates at speed, then drives through zero',()=>{
  for (const sign of [1,-1]) {
    const w={brakeMode:'plug',driveForce:-7400*sign,tread:0}
    eq(drivePower(w),1250)
    w.tread=0.1*sign
    eq(drivePower(w),1250-740*.57)
    w.tread=2*sign
    eq(drivePower(w),1250-14800*.57)
    w.tread=-sign
    eq(drivePower(w),1250+7400/.86)
    w.brakeMode='locked'
    assert.equal(drivePower(w),0)
  }
})
for(const truck of ['7500','4250']){
  test(truck+' · reverse tread against travel on low grip draws power in either direction',()=>{
    for(const sign of [-1,1]) {
      const s=truckAtSpeed(truck,.15,sign)
      const p=s.pack, drives=s.wheels.filter(w=>w.powered)
      assert.equal(drives.length, truck==='7500'?1:2)
      const cmd={drive:-.3*sign}
      s.step(cmd)
      assert.ok(drives.every(w=>w.driveForce*sign<0 && w.tread*sign>0))
      assert.ok(p.plugActive && !p.plugAuto && p.amps<0 && p.motorWatts<0 && !p.plugSlip)
      run(s,96,cmd.drive)
      assert.ok(s.speed*sign>.2 && p.plugSlip && p.plugHadSlip)
      assert.ok(drives.every(w=>w.rpm*sign<0 && w.rolling*sign>0 && w.driveForce*sign<0 && !w.brakeTorque))
      eq(p.motorWatts,drives.reduce((a,w)=>a+drivePower(w),0))
      assert.ok(p.motorWatts>0 && p.amps>0 && p.volts<p.ocv && p.drop>0)
      eq(p.watts,p.aux+p.hydraulics+p.motorWatts)
      eq(p.watts,p.amps*p.volts)
      console.log(truck, 'sign',sign,'travel km/h', (s.speed*3.6).toFixed(2),
        'tread km/h',(drives[0].tread*3.6).toFixed(2),'current A',p.amps.toFixed(1),'drop V',p.drop.toFixed(2))
    }
  })
  test(truck+' · high grip permits braking through the regen to draw transition without reverse slip',()=>{
    const s=truckAtSpeed(truck,.95)
    let returned=false, draw=false
    const w=s.wheels.find(w=>w.powered)
    // Partial plugging takes longer than the previous full-force reversal.
    for(let i=0;i<720;i++){
      s.step({drive:-.3})
      const p=s.pack
      if(!p.plugActive)break
      assert.equal(p.plugSlip,false)
      if(p.amps<0) returned=true
      if(returned && w.tread>0 && w.driveForce<0 && p.motorWatts>0 && p.drop>0)draw=true
    }
    assert.ok(returned && draw && !s.pack.plugActive && !s.pack.plugHadSlip)
  })
  test(truck+' · weak pack limits motoring during a skid, allowing opposing torque before reversal',()=>{
    const s=truckAtSpeed(truck,.15,1,20,45)
    let limited=0
    s.step({drive:-1})
    assert.ok(s.pack.motorWatts<0 && !s.pack.limited)
    for(let i=0;i<440;i++){
      s.step({drive:-1})
      if(!s.pack.plugActive) break
      const p=s.pack
      if(p.limited && p.plugSlip && p.amps>0) limited++
      assert.ok(p.volts>=28.8-1e-8 && p.watts<=p.budget+1e-7)
    }
    assert.ok(limited>0)
  })
}
test('Plug readings use every tick, hold through coast, reset on a new plug and never import forecasts',()=>{
  const s=truckAtSpeed('7500',.15)
  const p=s.pack
  let low=Infinity, peak=0, drop=0
  for(let i=0;i<450;i++){
    s.step({drive:-.3})
    if(!p.plugActive) break
    low=Math.min(low,p.volts)
    peak=Math.max(peak,p.amps)
    drop=Math.max(drop,p.drop)
  }
  assert.ok(!p.plugActive && p.plugHadSlip && !p.plugSlip)
  run(s,180,-.3)
  run(s,10,0)
  const held=()=>[p.plugMinimum,p.plugPeakDraw,p.plugPeakDrop]
  assert.deepEqual(held(),[low,peak,drop])
  const b=branch(s)
  b.step({drive:.3})
  assert.ok(b.pack.plugActive && !b.pack.plugHadSlip)
  assert.deepEqual(held(),[low,peak,drop])
  s.step({drive:.3})
  assert.deepEqual(held(), [p.volts,Math.max(0,p.amps),Math.max(0,p.drop)])
  assert.deepEqual(b.pack,p)
})
test('Full pack clips regeneration, mechanical and disconnected stops leave no motor draw',()=>{
  const s=truckAtSpeed('4250',.95,1,100)
  s.step({brake:true})
  const p=s.pack
  assert.ok(p.plugAuto && p.plugActive && p.regenLimited && p.motorWatts<0)
  assert.ok(p.amps<=0 && p.amps>-10)
  for(let i=0;i<600 && p.plugActive;i++) s.step({brake:true})
  assert.ok(!p.plugActive && !p.regenLimited && !p.motorWatts && p.amps>0)
  assert.equal(s.wheels[0].brakeMode,'locked')
  const peak=p.plugMinimum
  s.step({powerLoss:true,drive:-1})
  assert.equal(p.amps,0)
  assert.equal(p.motorWatts,0)
  assert.equal(p.plugMinimum,peak)
})
