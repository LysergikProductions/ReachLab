import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { setPhysicsRate, TPS, DT } from '../src/spec.js'
import { runnerContact, open, rest } from '../src/pickerClamp.js'
import { solvePair } from '../src/stock.js'
import { runSample, csv } from '../src/telemetry.js'
import { Vector3 } from 'three'

function run(s,seconds,u={}){
  for(let i=0;i<Math.round(seconds*TPS);i++)s.step(u)
}
function seated(hz){
  setPhysicsRate(hz)
  const s=new Sim({truck:'5500',spawn:'pick',mass:850,height:.083})
  run(s,.5)
  for(let i=0;i<4*TPS && !s.palletGripped;i++)s.step({drive:.18})
  run(s,.65,{brake:true})
  assert.ok(s.palletGripped && s.near && !s.load)
  return s
}
for(const hz of [60,120,240]){
  test('Excess floor resistance pulls the timber out without a release at '+hz+' TPS',()=>{
    const s=seated(hz)
    const start=s.o.z, p=s.near.p, wood=p.z, capacity=s.gripN, seatedZ=s.clampZ
    s.cfg.palletMu=.8
    run(s,.5,{drive:-1})
    assert.ok(s.dragN>.95*capacity && s.dragN<=capacity+1)
    assert.ok(s.clampZ>seatedZ+.005 && s.releaseTravel===0)
    run(s,2.5,{drive:-1})
    assert.ok(s.o.z-start>1 && Math.abs(p.z-wood)<.015)
    assert.ok(!s.palletGripped && !s.releaseActive)
    assert.equal(s.gripN,0)
    assert.equal(s.dragN,0)
    assert.equal(s.jawLeft+s.jawRight,2*rest)
  })
  test('A spinning drive tyre cannot tow the pallet with too little traction at '+hz+' TPS',()=>{
    const s=seated(hz)
    const start=s.o.z, p=s.near.p, wood=p.z
    s.cfg.mu=.05
    run(s,1.5,{drive:-1})
    assert.ok(Math.abs(s.wheels[3].rpm)>100)
    assert.ok(Math.abs(s.o.z-start)<.012 && Math.abs(p.z-wood)<.012)
    assert.ok(s.palletGripped && s.dragN>200 && s.dragN<s.gripN)
  })
  test('Truck-first floor drag on the order run, turn, stop and withdraw at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const s=new Sim({spawn:'order'})
    run(s,2,{lift:-1})
    run(s,.7)
    const start=s.o.clone(), p=s.near.p, x=p.x,z=p.z
    run(s,.72,{drive:-1,steer:.08})
    assert.ok(s.palletGripped && s.gripUID==='order-5500')
    assert.ok(s.groundSpeed>.5 && s.dragN>50 && s.dragN<200)
    const dist=Math.hypot(p.x-x,p.z-z)
    assert.ok(dist>.18 && Math.abs(dist-s.o.distanceTo(start))<.015)
    assert.ok(Math.abs(s.clampZ)<.005 && !s.load)
    const [head,data]=csv([runSample(s,{drive:-1})]).trim().split('\r\n').map(row=>row.split(','))
    assert.equal(head.length,data.length)
    assert.equal(data[head.indexOf('stringer_gripped')],'1')
    assert.ok(Math.abs(Number(data[head.indexOf('runner_pull_N')])-s.dragN)<.01)
    run(s,1,{brake:true,center:true})
    s.releaseHeld=true
    run(s,.2)
    assert.ok(!s.palletGripped && s.releaseTravel===1)
    const stop=[p.x,p.z]
    run(s,1.1,{drive:-.2})
    assert.ok(Math.hypot(p.x-stop[0],p.z-stop[1])<.015)
    assert.ok(!s.palletGripped && s.releaseActive)
    s.releaseHeld=false
    run(s,.4)
    assert.equal(s.jawLeft+s.jawRight,2*rest)
  })
}
test('The two-body contact conserves linear and angular momentum with no vertical constraint',()=>{
  const s=seated(120), rows=[]
  const c=runnerContact(s,rows,new Vector3(),null)
  const a=c.normal.a,b=c.normal.b
  a.v.addScaledVector(c.t.n,2)
  const linear=body=>body.v.clone().divideScalar(body.im)
  const angular=body=>body.com.clone().cross(linear(body)).add(body.L)
  const total=f=>f(a).add(f(b))
  const p=total(linear),l=total(angular)
  for(let i=0;i<60;i++)solvePair(c)
  assert.equal(c.normal.p,0)
  assert.ok(Math.abs(c.t.p+s.gripN*DT)<1e-6)
  assert.ok(total(linear).distanceTo(p)<1e-7)
  assert.ok(total(angular).distanceTo(l)<1e-7)
})
test('The pedal can retract both empty grippers and the springs return them',()=>{
  setPhysicsRate(120)
  const s=new Sim({truck:'5500',spawn:'open',mass:0,height:.083})
  run(s,.5)
  assert.equal(s.jawLeft+s.jawRight,2*rest)
  s.releaseHeld=true
  run(s,.08)
  assert.ok(s.jawLeft>rest && s.jawRight<open)
  run(s,.12)
  assert.equal(s.jawLeft+s.jawRight,2*open)
  run(s,.5)
  assert.equal(s.jawLeft+s.jawRight,2*open)
  s.releaseHeld=false
  run(s,.4)
  assert.equal(s.jawLeft+s.jawRight,2*rest)
  assert.equal(s.gripN,0)
})

for(const hz of [60,120,240]){
  test('Empty timber can slide ahead until the pedal is held, then seat and grip at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const s=new Sim({truck:'5500',spawn:'pick',kind:'cartons',mass:29,runnerWidth:.110})
    const p=s.stock.at(-1).p,z=p.z
    assert.deepEqual(p.cases,[])
    assert.equal(p.height,.15)
    run(s,.35)
    for(let i=0;i<TPS*4 && p.z>z-.30;i++)s.step({drive:.18})
    assert.ok(z-p.z>.29 && s.clampZ>.12 && s.entryN>0)
    assert.ok(!s.palletGripped && s.dragN< -50 && s.gripN===0)
    run(s,.6,{brake:true})
    s.releaseHeld=true
    run(s,.2)
    const pushed=p.z
    assert.equal(s.jawLeft+s.jawRight,2*open)
    assert.equal(s.entryN,0)
    for(let i=0;i<TPS*3 && s.clampZ>.025;i++)s.step({drive:.09})
    run(s,.45,{brake:true})
    assert.ok(Math.abs(p.z-pushed)<.001 && s.clampZ<.025 && !s.palletGripped)
    s.releaseHeld=false
    run(s,.4)
    assert.ok(s.palletGripped && s.gripN>0 && s.releaseTravel===0)
    assert.ok(Math.abs(s.jawLeft+s.jawRight-.110)<.0004)
    run(s,.6,{drive:-.2})
    assert.ok(p.z-pushed>.1 && s.palletGripped)
    // A moving foot pedal must not latch or brake the truck.
    s.releaseHeld=true
    run(s,.3,{drive:-.2})
    assert.ok(!s.palletGripped && s.releaseTravel===1 && s.groundSpeed>.3)
    const free=p.z
    run(s,.9,{drive:-.2})
    assert.ok(Math.abs(p.z-free)<.01)
    s.releaseHeld=false
    run(s,.4)
    assert.equal(s.jawLeft+s.jawRight,2*rest)
  })
}

for(const hz of [60,120,240]){
  test('L is momentary even with the same seated runner at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const s=new Sim({spawn:'order'})
    run(s,2,{lift:-1})
    run(s,.7)
    const uid=s.gripUID
    for(const duration of [.035,.32,1.2]){
      s.releaseHeld=true
      run(s,duration)
      const down=s.releaseTravel, gap=s.jawLeft+s.jawRight
      assert.ok(down>0)
      if(duration>.16)assert.ok(!s.palletGripped && gap===2*open)
      s.releaseHeld=false
      s.step()
      assert.ok(s.releaseTravel<down && !s.releaseActive)
      if(down===1)assert.ok(s.jawLeft+s.jawRight<gap)
      run(s,.10)
      assert.equal(s.releaseTravel,0)
      run(s,.18)
      assert.ok(s.palletGripped && s.gripUID===uid)
      assert.ok(Math.abs(s.jawLeft+s.jawRight-.094)<.0004)
    }
  })
}
