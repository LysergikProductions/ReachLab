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
  test('4250 keeps its original taps, phase offsets and full rate at '+hz+' TPS', () => {
    setPhysicsRate(hz)
    for (const sign of [-1,1]) {
      const start = .00219
      // Values from integrating 1.6 × (0.12 + 0.88 × smoothstep) radians/s.
      for (const [ms,degrees] of [[5,.055037132532793],[50,.5818599493031],[100,1.34252061219414],[550,28.235360144047]]) {
        const s=run([[start,sign],[start+ms/1000,0]],1,{truck:"4250"})
        near(s.steer/DEG,sign*degrees)
        near(s.discAngle,s.steer*s.cfg.tillerRatio)
        near(s.steerHold,0)
      }
      const s=run([[0,sign]],.55,{truck:"4250"})
      near(s.steer/DEG,sign*28.235360144047)
      const before=s.steer
      s.steering({keySteer:true,steer:sign})
      near((s.steer-before)/DT,sign*1.6)
    }
  })
}
for (const hz of [60,120,240]) for (const truck of ['7500','5500']) {
  test(truck+' · short taps, phase offsets and 550 ms steering ramp at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const sign of [-1,1]) {
      const t=.00219
      for (const duration of [.005,.05,.10]) {
        const s=run([[t,sign],[t+duration,0]],.2,{truck})
        near(s.steer,sign*1.6*.08*duration)
        near(s.discAngle,s.steer*s.cfg.tillerRatio)
        near(s.steerHold,0)
        near(run([[t,sign],[t+duration,-sign],[t+2*duration,0]],.3,{truck}).steer,0)
      }
      const s=run([[0,sign]],.55,{truck})
      // 100 ms at 8%, then 450 ms with average gain (8% + 100%) / 2.
      near(s.steer,sign*1.6*(.1*.08+.45*.54))
      const before=s.steer
      s.steering({keySteer:true,steer:sign})
      near((s.steer-before)/DT,sign*1.6)
    }
  })
}
test('Releases and new directions start a fresh ramp even between physics steps',()=>{
  setPhysicsRate(60)
  const tap=.05*.08*1.6
  near(run([[.002,1],[.052,0],[.053,1],[.103,0]]).steer,2*tap)
  near(run([[.002,1],[.052,0],[.052,1],[.102,0]]).steer,2*tap)
  near(run([[.002,1],[.052,-1],[.102,0]]).steer,0)
  near(run([[0,1],[.55,-1],[.60,0]]).steer,1.6*(.1*.08+.45*.54)-tap)
  near(run([[0,1],[.1,1],[.2,1],[.55,0]]).steer,1.6*(.1*.08+.45*.54))
  near(run([[0,1],[.05,0]],1,{assist:true}).steer,0)
})
test('Shift scales movement without restarting the curve. Lock reverses immediately',()=>{
  setPhysicsRate(240)
  near(run([[.007,-1,true],[.057,0]]).steer,-.35*.05*.08*1.6)
  near(run([[0,1],[1,1,true],[1.1,0]],1.2).steer,.701*1.6+.35*.1*1.6)
  const s=run([[0,1],[1.7,-1],[1.75,0]],1.9)
  near(s.steer,s.spec.steerLimit-.05*.08*1.6)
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

test('A moving lock reversal crosses centre identically in the live, local and worker simulations',()=>{
  setPhysicsRate(120)
  for(const truck of ['7500','5500']) {
    const s=new Sim({truck,spawn:'open',assist:false,height:.31,mass:truck==='7500'?1361:0})
    const u={drive:.4,keySteer:true,steer:1}
    for(let i=0;i<3*TPS;i++) s.step({...u,steer:-1})
    near(s.steer,-s.spec.steerLimit)
    for(let i=0;i<3*TPS && s.steer < -9*DEG;i++) s.step(u)
    assert.ok(s.groundSpeed>1 && s.steer<0)
    near(s.steerCarry,.08+.92*7/27)
    const p=new Predictor()
    p.read(s,u)
    const worker=makeTask()({state:structuredClone(snapshot(s)),input:u})
    let from, to
    for(let i=0;i<TPS/2;i++){
      s.step(u)
      for(const point of [worker[i],p.queue[i]]) {
        near(point.steer,s.steer)
        near(point.steerHold,s.steerHold)
        near(point.steerCarry,s.steerCarry)
        near(point.steerExit,s.steerExit)
      }
      if(s.steer>=-5*DEG) from??=i
      if(s.steer>=5*DEG) to??=i
    }
    near(s.steerExit,.2)
    // The taper and catch still leave time to stop near straight.
    assert.ok((to-from)*DT>.20 && (to-from)*DT<.38)
    assert.ok(!s.tip)
  }
})
