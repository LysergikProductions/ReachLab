import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { setPhysicsRate, TPS, DT } from '../src/spec.js'
import { resetDriveRpm, sampleDriveRpm, steeringRate, reachSteeringRate, keySteeringRate } from '../src/steeringRate.js'
import { Predictor } from '../src/forecast.js'
import { snapshot } from '../src/snapshot.js'
import { makeTask } from '../src/forecastTask.js'

const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-9, a+' vs '+b)
const key = {keySteer:true, steer:1}
function fill(s,rpm) {
  s.wheels[3].rpm = rpm
  for (let i=0;i<TPS;i++) sampleDriveRpm(s)
}

for (const hz of [60,120,240]) {
  test('Absolute drive RPM uses the last '+hz+' ticks at '+hz+' TPS', () => {
    setPhysicsRate(hz)
    const s = new Sim({truck:'5500'})
    assert.ok(s.rpmSamples instanceof Float64Array)
    assert.equal(s.rpmSamples.length,hz)
    near(s.driveRpmSMA,0)
    const history = Array(hz).fill(0)
    s.wheels[0].rpm = s.wheels[1].rpm = s.wheels[2].rpm = 999
    for (let i=0;i<4*hz;i++) {
      const rpm = i<3*hz ? (i%2 ? -1 : 1) * (1+(57*i)%167) : 0
      s.wheels[3].rpm = rpm
      sampleDriveRpm(s)
      history.shift()
      history.push(Math.abs(rpm))
      near(s.driveRpmSMA,history.reduce((a,b)=>a+b,0)/hz)
    }
    near(s.driveRpmSMA,0)
    fill(s,-100)
    for (let i=0;i<hz;i++) s.steering(key)
    // The first 100 ms are flat, then mean gain is (0.08+1)/2. At 100 rpm the plateau is 1 rad/s.
    near(s.steer,.1*.08+.20*.54+.70)
    const angle = s.steer
    s.steering(key)
    near((s.steer-angle)/DT,1)
  })
}

test('The steering rate is smooth around standstill and keeps decreasing through the working range',()=>{
  near(steeringRate(0),1.6)
  near(steeringRate(50),1.36)
  near(steeringRate(100),1)
  near(steeringRate(200),.64)
  let last = steeringRate(0)
  for (let i=1;i<=1200;i++) {
    const rpm = i/4
    const v = steeringRate(rpm)
    assert.ok(v < last && v > .4)
    near(v,.4+12000/(10000+rpm*rpm))
    last=v
  }
  assert.ok(Math.abs(steeringRate(.001)-steeringRate(0)) < 1e-9)
})

test('Both powered wheels contribute equally on the 4250 even when turning in opposite directions',()=>{
  const s = new Sim({truck:'4250'})
  s.wheels[2].rpm = s.wheels[3].rpm = 800
  for (let i=0;i<TPS;i++) {
    s.wheels[0].rpm = i%2 ? -120 : 40
    s.wheels[1].rpm = i%2 ? 40 : -120
    sampleDriveRpm(s)
  }
  near(s.driveRpmSMA,80)
  resetDriveRpm(s)
  assert.ok(s.rpmSamples.every(n=>n===0))
  near(s.driveRpmSMA,0)
})

test('5500 RPM changes during a hold update both directions and Shift without shortening full lock',()=>{
  setPhysicsRate(120)
  for (const sign of [-1,1]) {
    const s = new Sim({truck:'5500',assist:false})
    const u = {keySteer:true,steer:sign}
    for (let i=0;i<TPS;i++) s.steering(u)
    fill(s,-sign*200)
    const start=s.steer
    s.steering({...u,fine:true})
    near((s.steer-start)/DT,sign*.64*.35)
    for (let i=0;i<3*TPS;i++) s.steering(u)
    near(s.steer,sign*s.spec.steerLimit)
    assert.equal(s.lockCount,1)
    s.steering({steer:-sign,keySteer:true})
    assert.ok(Math.abs(s.steer)<s.spec.steerLimit)
    const held=s.steer
    fill(s,0)
    s.steering({})
    near(s.steer,held)
  }
})

test('Ground speed and drive RPM leave USB steering, scripted targets, encoder and centring alone',()=>{
  const s = new Sim({assist:false})
  s.groundSpeed = 3.5
  fill(s,-200)
  s.steering({usb:true,steer:1})
  s.steering({steer:.72})
  near(s.steer,3.2*DT)
  s.steering({encoder:[.2]})
  near(s.steer,3.2*DT+.2/s.cfg.tillerRatio)
  const before=s.steer
  s.steering({center:true})
  near(before-s.steer,2.6*DT)
})

test('7500 rate decreases continuously, more gently than a steady straight rolling 4250',()=>{
  const dock = new Sim({truck:'4250'})
  let previous = reachSteeringRate(0)
  near(previous,1.6)
  for (let n=1;n<=1290;n++){
    const kmh=n/100
    const rate=reachSteeringRate(kmh)
    dock.driveRpmSMA=kmh/3.6*30/(Math.PI*dock.wheels[0].radius)
    assert.ok(rate < previous && previous-rate < .001)
    assert.ok(rate > keySteeringRate(dock))
    previous=rate
  }
  near(reachSteeringRate(9),1.12)
  assert.ok(Math.abs(reachSteeringRate(.0001)-1.6)<1e-9)
})

for (const hz of [60,120,240]) {
  test('7500 responds to Ground during a hold regardless of drive spin or lock at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for(const sign of [-1,1]) for(const inward of [false,true]){
      const s=new Sim({truck:'7500',assist:false})
      s.steerHold=sign*(inward ? .45 : 1)
      s.steerRise=inward ? 0 : 1
      s.steer=sign*(inward ? -1.32 : .15)
      for(const [kmh,rpm,fine] of [[0,240,false],[9,0,false],[9,-200,false],[12.9,200,true],[5,0,true],[0,0,false]]){
        fill(s,rpm)
        s.groundSpeed=kmh/3.6
        s.speed=sign*s.groundSpeed
        const before=s.steer
        s.steering({keySteer:true,steer:sign,fine})
        const rate=.64+.96/(1+kmh*kmh/81)
        near(sign*(s.steer-before)/DT,rate*(inward?1.3:1)*(fine ? .35 : 1))
      }
    }
  })
}

test('The solved drive RPM enters the window once per step through travel, coast, slip and recovery',()=>{
  setPhysicsRate(60)
  for (const truck of ['7500','4250']) {
    const s = new Sim({truck,spawn:'open',mass:0,deadman:'immediate'})
    const history=Array(TPS).fill(0)
    const cruise = 2.5*TPS
    for (let i=0;i<=cruise+10;i++) {
      s.step(i<cruise ? {drive:truck==='7500' ? 1 : -1} : i<cruise+10 ? {} : {brake:true})
      const drives=s.wheels.filter(w=>w.powered)
      history.shift()
      history.push(drives.reduce((sum,w)=>sum+Math.abs(w.rpm),0)/drives.length)
      near(s.driveRpmSMA,history.reduce((a,b)=>a+b,0)/TPS)
    }
    assert.ok(s.driveRpmSMA>0 && Math.abs(s.speed)>1)
    assert.equal(history.at(-1),0)
    assert.ok(s.recover())
    near(s.driveRpmSMA,0)
    assert.ok(s.rpmSamples.every(n=>n===0))
  }
})

test('Forecasts advance their own nonzero RPM windows and agree with the live steering ramp',()=>{
  setPhysicsRate(120)
  const s=new Sim({spawn:'open',mass:0})
  for (let i=0;i<1.2*TPS;i++) s.step({drive:-1})
  const u={...key,drive:-1}
  for (let i=0;i<.15*TPS;i++) s.step(u)
  const original=s.rpmSamples.slice()
  assert.ok(s.driveRpmSMA>0)
  const local=new Predictor()
  local.read(s,u)
  const worker=makeTask()({state:structuredClone(snapshot(s)),input:u})
  assert.notEqual(local.future.rpmSamples.buffer,s.rpmSamples.buffer)
  assert.deepEqual(s.rpmSamples,original)
  for (let i=0;i<TPS/2;i++) {
    s.step(u)
    near(s.steer,worker[i].steer)
    near(s.steer,local.queue[i].steer)
  }
  near(s.driveRpmSMA,local.future.driveRpmSMA)
  assert.deepEqual(s.rpmSamples,local.future.rpmSamples)
})
