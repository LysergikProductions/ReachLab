import test from 'node:test'
import assert from 'node:assert/strict'
import { SteeringKeys } from '../src/steeringKeys.js'
import { Sim } from '../src/physics.js'
import { setPhysicsRate, DT, DEG, TPS } from '../src/spec.js'
import { Predictor, matches } from '../src/forecast.js'
import { makeTask } from '../src/forecastTask.js'
import { snapshot } from '../src/snapshot.js'

const near = (a,b) => assert.ok(Math.abs(a-b)<1e-10, a+' vs '+b)
function run(events, seconds = 1, cfg = {}) {
  const sim = new Sim({assist:false,...cfg})
  const keys = new SteeringKeys()
  for (const [at,dir,fine=false] of events) keys.change(at,dir,fine)
  for (let i=0;i<Math.round(seconds*TPS);i++) sim.steering(keys.sample({},i/TPS,DT))
  return sim
}

for (const hz of [60,120,240]) {
  test('Quick keyboard taps, phase offsets and full rate at '+hz+' TPS', () => {
    setPhysicsRate(hz)
    for (const sign of [-1,1]) {
      const start = .00219
      // Values from integrating 1.6 × (0.12 + 0.88 × smoothstep) radians/s.
      for (const [ms,degrees] of [[5,.055037132532793],[50,.5818599493031],[100,1.34252061219414],[550,28.235360144047]]) {
        const s=run([[start,sign],[start+ms/1000,0]])
        near(s.steer/DEG,sign*degrees)
        near(s.discAngle,s.steer*s.cfg.tillerRatio)
        near(s.steerHold,0)
      }
      const s=run([[0,sign]],.55)
      near(s.steer/DEG,sign*28.235360144047)
      const before=s.steer
      s.steering({keySteer:true,steer:sign})
      near((s.steer-before)/DT,sign*1.6)
    }
  })
}
test('Releases and new directions start a fresh ramp even between physics steps',()=>{
  setPhysicsRate(60)
  const tap=.5818599493031*DEG
  near(run([[.002,1],[.052,0],[.053,1],[.103,0]]).steer,2*tap)
  near(run([[.002,1],[.052,0],[.052,1],[.102,0]]).steer,2*tap)
  near(run([[.002,1],[.052,-1],[.102,0]]).steer,0)
  near(run([[0,1],[.55,-1],[.60,0]]).steer,28.235360144047*DEG-tap)
  near(run([[0,1],[.1,1],[.2,1],[.55,0]]).steer,28.235360144047*DEG)
  near(run([[0,1],[.05,0]],1,{assist:true}).steer,0)
})
test('Shift scales movement without restarting the curve. Lock reverses immediately',()=>{
  setPhysicsRate(240)
  near(run([[.007,-1,true],[.057,0]]).steer,-.35*.5818599493031*DEG)
  near(run([[0,1],[.55,1,true],[.65,0]]).steer,28.235360144047*DEG+.35*.1*1.6)
  const s=run([[0,1],[1.4,-1],[1.45,0]],1.6)
  near(s.steer,s.spec.steerLimit-.5818599493031*DEG)
  assert.equal(s.lockCount,1)
  s.steering({center:true})
  for (let i=0;i<TPS;i++) s.steering({})
  near(s.steer,0)
})
test('USB wheel, scripted inputs and disc preserve their own response',()=>{
  const s=new Sim({assist:false}), keys=new SteeringKeys()
  keys.change(0,-1,false)
  s.steering(keys.sample({steer:1,usb:true},0,DT))
  near(s.steer,DT*1.6)
  s.steering({steer:.72})
  near(s.steer,2*DT*1.6)
  s.steering({encoder:[.5]})
  near(s.steer,2*DT*1.6+.5/s.cfg.tillerRatio)
  const h=keys.sample({steer:null,usb:true},DT,DT)
  assert.equal(h.keySteer,true)
  assert.equal(h.steer,-1)
  assert.equal(matches({steer:-1},h),false)
  keys.reset()
  assert.equal(keys.sample({},2*DT,DT).steer,0)
})
test('A held steering prediction continues the ramp and consumes past edges only once',()=>{
  setPhysicsRate(240)
  const s=new Sim({spawn:'open',assist:false}), keys=new SteeringKeys()
  keys.change(.0007,1,false)
  const u=keys.sample({},0,DT)
  s.step(u)
  const output=makeTask()({state:snapshot(s),input:u})
  const p=new Predictor()
  p.read(s,u)
  const past=s.steer
  for (let i=1;i<=TPS/2;i++) {
    s.step(keys.sample({},i/TPS,DT))
    near(output[i-1].steer,s.steer)
    near(output[i-1].steerHold,s.steerHold)
  }
  near(s.steer,p.future.steer)
  assert.ok(s.steer>past)
})
test('A disabled steering interval clears the ramp and never accumulates deferred movement',()=>{
  const s=new Sim({assist:false})
  const u={keySteer:true,steer:1}
  for(let i=0;i<30;i++) s.step(u)
  const before=s.steer
  s.deadmanTime=4
  s.deadmanTicks=4*TPS
  s.step({...u,brake:true})
  near(s.steer,before)
  near(s.steerHold,0)
})
