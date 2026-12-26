import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DEG, def, dockTruck, TPS, setPhysicsRate } from '../src/spec.js'
import { snapshot, restore } from '../src/snapshot.js'
import { agrees, branch, point, Predictor, stepsAhead } from '../src/forecast.js'
import { stepTurnLimit, governGroundSpeed } from '../src/dockSpeed.js'

const dock = options => new Sim({truck:'4250', mass:0, spawn:'open', height:.17, assist:false, ...options})
const run = (s,n,input={}) => {for(let i=0;i<n;i++) s.step(input); return s}
const near = (x,y,tol=1e-8) => assert.ok(Math.abs(x-y)<tol, x+' vs '+y)
const max = dockTruck.travelMax*3.6
const rampSeconds = 1.5

test('4250 • three symmetric thresholds, 1.5 seconds per cap transition at all tick rates',()=>{
  const initial=TPS
  try {
    for(const hz of [60,120,240]) for (const side of [-1,1]) {
      setPhysicsRate(hz)
      const s=dock()
      for(const [a,target] of [[7.99,max],[8,8],[8.01,8],[24.99,8],[25,5],[25.01,5],[39.99,5],[40,4],[40.01,4],[87,4],[39.99,5],[24.99,8],[8,8],[7.99,max]]) {
        const from = s.turnCap*3.6
        s.steer=side*a*DEG
        for(let i=1;i<=hz*rampSeconds;++i) {
          stepTurnLimit(s)
          const t=i/(hz*rampSeconds)
          near(s.turnCap*3.6, from+(target-from)*t*t*(3-2*t))
          assert.ok(s.turnCap>0 && s.turnCap<=dockTruck.travelMax)
        }
        near(s.turnCap*3.6,target)
        near(s.turnTime,rampSeconds)
      }
    }
  } finally {setPhysicsRate(initial)}
})

test('4250 • forward and reverse travel cross the 8°, 25° and 40° thresholds on either side',()=>{
  for(const drive of [-1,1]) for(const side of [-1,1]){
    for(const [angle,before,after] of [[8,max,8],[25,8,5],[40,5,4]]){
      const s=dock()
      s.steer=side*(angle-.01)*DEG
      run(s,TPS*rampSeconds)
      near(s.limit*3.6,before)
      s.steer=side*angle*DEG
      run(s,TPS*rampSeconds/2,{drive})
      near(s.turnTarget*3.6,after)
      near(s.limit*3.6,(before+after)/2)
      run(s,TPS*rampSeconds/2,{drive})
      near(s.limit*3.6,after)
      assert.equal(Math.sign(s.speed),drive)
      s.steer=side*(angle-.01)*DEG
      run(s,TPS*rampSeconds,{drive})
      near(s.limit*3.6,before)
    }
  }
})

test('4250 • crossing another threshold or unwinding mid-ramp retargets from the current limit',()=>{
  const s=dock()
  for(const [deg,next] of [[24,8],[35,5],[58,4],[39,5],[23,8],[0,max]]) {
    const before=s.turnCap*3.6
    s.steer=deg*DEG
    for(let i=0;i<TPS*rampSeconds/2;i++)stepTurnLimit(s)
    near(s.turnFrom*3.6,before)
    near(s.turnTarget*3.6,next)
    near(s.turnCap*3.6,(before+next)/2)
  }
  s.wheels[2].gap=s.wheels[3].gap=.08
  const prior=s.turnCap
  for(let i=0;i<TPS;i++)stepTurnLimit(s)
  near(s.turnCap,prior)
  s.wheels[2].gap=-.002
  for(let i=0;i<TPS*rampSeconds/2;i++)stepTurnLimit(s)
  near(s.turnCap*3.6,max)
})

test('4250 • the 1.5-second ramp is measured in physics time, including while stationary',()=>{
  const s=run(dock(),60)
  s.discAngle=35*DEG*s.cfg.tillerRatio
  run(s,TPS)
  near(s.limit*3.6,max)
  s.steer=22*DEG
  run(s,TPS*rampSeconds/2)
  near(s.limit*3.6,(max+8)/2)
  run(s,TPS*rampSeconds/2)
  near(s.limit*3.6,8)
  s.steer=-65*DEG
  run(s,TPS*rampSeconds/2)
  near(s.limit*3.6,6)
  run(s,TPS*rampSeconds/2)
  near(s.limit*3.6,4)
  assert.ok(s.recover())
  near(s.steer,0)
  near(s.turnCap*3.6,max)
  near(s.limit*3.6,max)
})

test('4250 • Ground feedback is independent of tread slip, RPM and signed fore-aft speed',()=>{
  const s=dock()
  s.limit=s.turnCap=5/3.6
  for(const side of [-1,1]){
    const request=side*s.limit
    s.wheels[0].tread=10
    s.wheels[1].tread=-8
    s.driveRpmSMA=400
    s.speed=side*.02
    s.groundSpeed=4.99/3.6
    near(governGroundSpeed(s,request),request)
    s.groundSpeed=5.6/3.6
    assert.ok(Math.abs(governGroundSpeed(s,request)) < s.limit)
    assert.equal(Math.sign(governGroundSpeed(s,request)),side)
    near(governGroundSpeed(s,request*.5),request*.5)
  }
})

test('4250 • full throttle follows the ground-speed cap even when the inside front drive reverses',()=>{
  for(const drive of [-1,1]) for(const angle of [-87,-35,-20,20,35,87]) {
    const s=dock()
    s.steer=angle*DEG
    run(s,TPS*rampSeconds+30)
    run(s,TPS*4.5,{drive})
    const expected=Math.abs(angle)>=40?4:Math.abs(angle)>=25?5:8
    near(s.limit*3.6,expected)
    near(s.groundSpeed*3.6,expected,.13)
    assert.equal(Math.sign(s.speed),drive)
    if(Math.abs(angle)===87){
      assert.ok(s.wheels[0].tread*s.wheels[1].tread<0)
      assert.ok(Math.abs(s.speed)*3.6<.4)
    }
  }
})

test('4250 • partial travel uses the straight-line range throughout all three cap ramps and unwind',()=>{
  for (const sign of [-1,1]) {
    // Check instantaneous lever scaling independently of the launch ramp.
    const s=dock({acceleration:'hard'})
    s.handle=sign*.5
    for (const angle of [8,25,40,18,0]) {
      s.steer=sign*angle*DEG
      for(let i=0;i<TPS*rampSeconds;++i) {
        s.limit=stepTurnLimit(s)
        near(s.travelTarget({drive:sign*.5},false)*3.6,sign*Math.min(max*.5,s.limit*3.6))
        near(s.travelTarget({drive:sign*.25},false)*3.6,sign*max*.25)
        near(s.travelTarget({drive:sign*.5,fine:true},false),sign*.275)
      }
    }
  }
})

test('4250 • half throttle holds 4 km/h at lock, lower demand coasts and half plug stays proportional',()=>{
  for(const sign of [-1,1]) {
    const s=dock({coast:'medium'})
    s.steer=sign*87*DEG
    run(s,TPS*rampSeconds+30)
    run(s,TPS*3,{drive:sign})
    const full=branch(s)
    run(full,TPS,{drive:sign})
    run(s,TPS,{drive:sign*.5})
    near(s.groundSpeed*3.6,4,.13)
    near(s.groundSpeed,full.groundSpeed)
    const plug=branch(s)
    plug.step({drive:-sign*.5})
    for(const w of plug.wheels.filter(w=>w.powered)) {
      assert.equal(w.brakeMode,'plug')
      near(w.maxP*TPS,(3000+(10300-3000)*.5)/2)
    }
    const neutral=branch(s)
    neutral.step()
    s.step({drive:sign*.25})
    for(const w of s.wheels.filter(w=>w.powered)) assert.equal(w.brakeMode,'coast')
    near(s.groundSpeed,neutral.groundSpeed)
    run(s,3*TPS,{drive:sign*.25})
    near(s.groundSpeed*3.6,max*.25,.13)
  }
})

test('4250 • height and steering cap the same half-throttle request',()=>{
  for (const [height,angle,kmh] of [[.17,8,max*.5],[1,8,5.6],[1,25,5],[1,40,4],[3,40,2.9]]) {
    const s=dock({height})
    s.steer=angle*DEG
    run(s,TPS*rampSeconds+30)
    run(s,4*TPS,{drive:.5})
    near(s.groundSpeed*3.6,kmh,.13)
  }
})

test('4250 • configured caps combine with lift limits, fine control and the ungoverned test mode',()=>{
  for (const [height,angle,target] of [[.2,15,max],[.2,20,6.3],[.2,45,6.3],[.2,55,3.4],[1,20,5.6],[1,56,3.4],[1,70,2.2],[3,56,2.9]]) {
    const s=dock({height,turnAngle1:20,turnSpeed1:6.3,turnAngle2:55,turnSpeed2:3.4,turnAngle3:70,turnSpeed3:2.2})
    s.steer=angle*DEG
    run(s,TPS*rampSeconds+12)
    near(s.limit*3.6,target)
    assert.ok(s.travelTarget({fine:true,drive:1},false)<=.55)
    s.cfg.limits=false
    s.step({})
    near(s.limit*3.6,max)
  }
  const invalid=dock({turnAngle1:81,turnAngle2:45,turnSpeed1:2,turnSpeed2:4})
  for(const k of ['turnAngle1','turnAngle2','turnAngle3','turnSpeed1','turnSpeed2','turnSpeed3']) assert.equal(invalid.cfg[k],def[k])
})

test('7500 and 5500 • the Dockstocker turn caps leave other models alone',()=>{
  for(const [truck,top] of [['7500',12.9],['5500',10.4]]) {
    const s=new Sim({truck,mass:0,height:.17,assist:false,spawn:'open'})
    for(const angle of [-78,-40,-25,-8,8,25,40,78]) {
      s.steer=angle*DEG
      run(s,TPS*rampSeconds)
      near(s.limit*3.6,top)
    }
  }
})

test('4250 • local and worker forecasts preserve a partially completed ramp during a turn',()=>{
  const s=dock()
  s.steer=52*DEG
  const u={drive:1}
  run(s,3*TPS/4,u)
  assert.ok(s.turnTime>0 && s.turnTime<rampSeconds)
  const old=point(s), copy=restore(structuredClone(snapshot(s))), b=branch(s)
  assert.ok(agrees(old,b))
  b.turnTime=rampSeconds
  assert.ok(!agrees(old,b))
  const forecast=new Predictor().read(s,u)
  run(s,stepsAhead,u)
  run(copy,stepsAhead,u)
  near(s.limit,copy.limit)
  near(s.groundSpeed,copy.groundSpeed)
  near(s.turnTime,1.25)
  near(s.turnTime,copy.turnTime)
  near(forecast.line.margin,s.line.margin)
})
