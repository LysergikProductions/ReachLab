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
  test(truck+' · short taps, phase offsets and 300 ms stationary steering ramp at '+hz+' TPS',()=>{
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
      const s=run([[0,sign]],.30,{truck})
      // 100 ms at 8%, then 200 ms with average gain (8% + 100%) / 2.
      near(s.steer,sign*1.6*(.1*.08+.2*.54))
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
  near(run([[0,1],[.55,-1],[.60,0]]).steer,1.6*(.1*.08+.2*.54+.25)-tap)
  near(run([[0,1],[.1,1],[.2,1],[.55,0]]).steer,1.6*(.1*.08+.2*.54+.25))
  near(run([[0,1],[.05,0]],1,{assist:true}).steer,0)
})
test('Shift scales movement without restarting the curve. Lock reverses immediately',()=>{
  setPhysicsRate(240)
  near(run([[.007,-1,true],[.057,0]]).steer,-.35*.05*.08*1.6)
  near(run([[0,1],[1,1,true],[1.1,0]],1.2).steer,.816*1.6+.35*.1*1.6)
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
    near(output[i-1].steerRise,s.steerRise)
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
    assert.equal(s.steerCross,null)
    const p=new Predictor()
    p.read(s,u)
    const worker=makeTask()({state:structuredClone(snapshot(s)),input:u})
    let from, to
    for(let i=0;i<TPS/2;i++){
      s.step(u)
      for(const point of [worker[i],p.queue[i]]) {
        near(point.steer,s.steer)
        near(point.steerHold,s.steerHold)
        assert.equal(point.steerCross,s.steerCross)
      }
      if(s.steer>=-5*DEG) from??=i
      if(s.steer>=5*DEG) to??=i
    }
    near(s.steerCross,1)
    // A held Reach key sweeps through. The picker still catches at zero.
    const time=(to-from)*DT
    if(s.picker)assert.ok(time>.20 && time<.38)
    else assert.ok(time>.12 && time<.20)
    assert.ok(!s.tip)
  }
})

test('A fresh press eases on the 7500 and rises linearly on the 5500, faster at lower ground speeds',()=>{
  for(const truck of ['7500','5500']) for(const hz of [60,120,240]) for(const sign of [-1,1]){
    setPhysicsRate(hz)
    const s=new Sim({truck,assist:false})
    for(const [kmh,peak] of [[0,.30],[3,.3390625],[6,.425],[9,.5109375],[12,.55],[15,.55]]){
      s.steering({})
      s.steer=s.discAngle=0
      s.groundSpeed=kmh/3.6
      s.speed=-sign*s.groundSpeed
      const rate=truck==='7500' ? .64+.96/(1+(kmh/9)**2) : 1.6
      // Keep wheel RPM fixed to isolate the influence of ground speed.
      for(let i=1;i<=hz*.6;i++){
        s.steering({keySteer:true,steer:sign})
        const t=i/hz, progress=Math.min(1,Math.max(0,(t-.1)/(peak-.1)))
        const rise=Math.min(peak,Math.max(.1,t))-.1
        const mean=truck==='7500' ? progress**2*(1-progress/2) : progress/2
        const area=.08*Math.min(.1,t) + rise*(.08+.92*mean) + Math.max(0,t-peak)
        near(sign*s.steer,rate*area)
        near(s.steerRise,progress)
        assert.equal(s.steerCross,null)
      }
    }
  }
})

test('Changing travel speed and Shift during a fresh turn preserves ramp progress',()=>{
  for (const truck of ['7500','5500']) {
    const s=new Sim({truck,assist:false})
    s.groundSpeed=12/3.6
    s.steerFor(1,.2125,true,false)
    near(s.steerRise,.25)
    s.groundSpeed=0
    const start=s.steer
    s.steerFor(1,.05,true,true)
    near(s.steerRise,.50)
    // Mean of the cubic on [.25, .50] via Simpson quadrature.
    const f=x=>x*x*(3-2*x)
    const mean=truck==='7500' ? (f(.25)+4*f(.375)+f(.5))/6 : .375
    near(s.steer-start,1.6*.35*.05*(.08+.92*mean))
    s.groundSpeed=6/3.6
    s.steerFor(1,.1625,true,false)
    near(s.steerRise,1)
    s.steerFor(-1,.03,true,false)
    near(s.steerRise,0)
  }
})
