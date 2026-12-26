import test from 'node:test'
import assert from 'node:assert/strict'
import {Quaternion,Vector3 as V} from 'three'
import {Sim} from '../src/physics.js'
import {settleStart} from '../src/circuit.js'
import {face} from '../src/inertia.js'
import {obb} from '../src/geometry.js'
import {TPS} from '../src/spec.js'
import {copyPlastic, seedCrack, updatePlastic} from '../src/plastic.js'

const L=1.067
function load(blade, down, lateral=0, seconds=.5, hz=120, arm=L){
  const forces=down||lateral?[{u:arm,x:lateral,y:-down,z:0,dx:0,dy:0}]:[]
  for(let i=0;i<Math.round(hz*seconds);i++)updatePlastic(blade,forces,1/hz)
  return blade.plastic?.fracture
}
const near=(a,b,eps)=>assert.ok(Math.abs(a-b)<=eps, a+' vs '+b)

test('An unflawed 4250 passes from yielding to a growing tensile flaw and separation under a sustained tip overload',()=>{
  for(const hz of [60,120,240]){
    const b={dock:true}
    let partial=false,peak=0,precursor=false
    for(let i=0;i<hz;i++){
      const f=load(b,32000,0,1/hz,hz)
      if(!f)continue
      assert.ok(f.damage>=peak)
      peak=f.damage
      if(peak>0 && peak<1 && !f.crack)precursor=true
      if(f.depthMM>.09 && f.crack<1)partial=true
      if(f.broken)break
    }
    const f=b.plastic.fracture
    assert.ok(precursor&&partial)
    assert.equal(f.broken,true)
    assert.equal(f.crack,1)
    assert.equal(f.face,'top')
    assert.equal(f.cause,'overload')
    assert.equal(f.mode,'toughness')
    assert.ok(f.intensity>=f.critical)
    near(f.at,.5*L/96,1e-12)
    // No further elastic trial history, plastic strain or damage in the
    // severed portion even under a prescribed reversal.
    const version=b.plastic.version
    load(b,-80000)
    assert.equal(b.plastic.version,version)
    assert.equal(b.plastic.util,0)
    assert.equal(b.plastic.pending,false)
  }
})

test('Station geometry, moment arm, orientation and clamp exclusion matter',()=>{
  const thin={dock:true},thick={dock:false},nearHeel={dock:true},gripper={dock:true,isClamp:true}
  assert.ok(load(thin,35000).broken)
  assert.ok(!load(thick,35000).broken)
  assert.ok(!load(nearHeel,35000,0,.5,120,.4).broken)
  assert.equal(load(gripper,35000),undefined)
  assert.equal(load({dock:true},-35000).face,'bottom')
  for(const dir of [-1,1]){
    const f=load({dock:true},0,90000*dir)
    assert.ok(f.broken)
    assert.equal(f.face,dir<0?'left':'right')
  }
})

test('Strong static loading stops accumulating damage at equilibrium. Elastic reversals use finite fatigue life',()=>{
  const b={dock:true}
  const f=load(b,30000,0,2)
  const settled=f.damage
  assert.ok(settled>.35 && settled<.8)
  load(b,30000,0,2)
  near(f.damage,settled,1e-9)
  assert.equal(f.crack,0)
  const elastic={dock:true}
  for(let i=0;i<8;i++){
    load(elastic,12000,0,.15)
    load(elastic,-12000,0,.15)
  }
  const p=elastic.plastic
  assert.equal(p.tipY,0)
  assert.ok(p.peak<1 && p.fracture.fatigue>0 && p.fracture.fatigue<.001)
  assert.equal(p.fracture.damage,p.fracture.fatigue)
})

test('Paris growth under repeated sub-yield loading fractures a prior flaw. A static twin remains intact',()=>{
  const b={dock:true}
  const f=seedCrack(b,2.5)
  load(b,12000,0,.3)
  assert.ok(!f.broken && f.intensity>70 && f.intensity<f.critical)
  near(f.depthMM,2.5,1e-10)
  const twin={dock:true,plastic:copyPlastic(b.plastic)}
  const peak=f.intensity
  load(b,0,0,.3)
  near(f.depthMM,2.5+.5e3*1.65e-11*peak**3,1e-8)
  for(let i=0;i<30 && !f.broken;i++){
    load(b,12000,0,.3)
    if(!f.broken)load(b,0,0,.3)
  }
  assert.ok(f.broken && f.criticalDepthMM>2.5 && b.plastic.peak<1)
  assert.equal(b.plastic.tipY,0)
  assert.equal(f.cause,'pre-existing')
  const g=load(twin,12000,0,2)
  assert.equal(g.broken,false)
  near(g.depthMM,2.5,1e-10)
  assert.notEqual(g.history,f.history)
  assert.notEqual(g.flaws[0],f.flaws[0])
})

test('The crack opens in tension at its own cut and closes under opposite loading',()=>{
  const b={dock:true}
  const f=seedCrack(b,3,'top',.21)
  const at=f.at
  near(at,.21,L/192)
  load(b,-18000)
  assert.equal(f.broken,false)
  assert.equal(f.intensity,0)
  assert.equal(f.depthMM,3)
  load(b,18000)
  assert.ok(f.broken)
  assert.equal(f.at,at)
  assert.equal(f.face,'top')
  assert.throws(()=>seedCrack({dock:true},-1),RangeError)
  assert.throws(()=>seedCrack({dock:true},5,'bottom',2),RangeError)
})

test('A moving truck striking an inclined stop ruptures its unflawed blade through the live contact solve',()=>{
  // A controlled impact at the default 240 TPS. The stop is centred on the
  // right tine and sloped across its path. Only the travel input is driven.
  const s=new Sim({truck:'4250',spawn:'open',mass:0,tilt:5,height:.35,battery:1315,operator:160,acceleration:'hard'})
  settleStart(s)
  const p=s.world(face(s))
  const stop=new V(p.x+s.spec.forkOffset,p.y+5*Math.PI/180,p.z-8)
  const q=new Quaternion().setFromAxisAngle(new V(1,0,0),38*Math.PI/180)
  s.fixed=[obb(stop,q,.21,1.5,.08,'wall')]
  assert.ok(!s.flex.right.plastic?.fracture?.crack)
  let peak=0
  for(let j=0;j<5*TPS && !s.fragments.length;j++){
    s.step({drive:1})
    peak=Math.max(peak,Math.abs(s.flex.right.contactFy||0))
  }
  assert.ok(peak>35000)
  assert.equal(s.flex.right.plastic.fracture.cause,'overload')
  assert.ok(s.flex.right.plastic.fracture.broken)
  assert.ok(!s.flex.left.plastic?.fracture?.broken)
  assert.equal(s.fragments.length,1)
  assert.equal(s.fragments[0].side,1)
})
