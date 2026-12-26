import test from 'node:test'
import assert from 'node:assert/strict'
import {bladeStress, pickerStress} from '../src/pickerStress.js'
import {truck, dockTruck, pickerTruck, G, DT, TPS, setPhysicsRate} from '../src/spec.js'
import {E} from '../src/flex.js'
import {Vector3} from 'three'
import {Sim} from '../src/physics.js'
import {settleStart} from '../src/circuit.js'
import {palletBox} from '../src/geometry.js'
import {testFreight} from '../src/freight.js'
import {captureContact} from '../src/bladeReadout.js'
import {LoadDisplay} from '../src/loadDisplay.js'
import {face, forkRot} from '../src/inertia.js'
import {bladeRows, finishBlades} from '../src/bladeContact.js'

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const sample=(left={},right={})=>({flex:{
  left:{force:0,at:0,...left},right:{force:0,at:0,...right}
}})
const stress=(M,s)=>Math.abs(M)*6/(s.forkWidth*s.blade**2)*1e-6

for(const spec of [truck,dockTruck,pickerTruck]){
  test(spec.name+' • heel-to-tip stress uses the actual gauge and independent blade loads',()=>{
    const empty=bladeStress(sample(),{spec})
    const load=sample({force:6000,at:.6},{force:3500,at:.35})
    const field=bladeStress(load,{spec})
    assert.equal(field.spanMM,spec.forkLength*1000)
    assert.equal(field.upper.length,33)
    assert.ok(empty.root>0 && empty.upperTwist>0)
    close(field.root-empty.root,3600)
    close(field.upper[0]-empty.upper[0],stress(3600,spec))
    close(field.lower[0]-empty.lower[0],stress(1225,spec))
    const x=spec.forkLength*12/32
    close(field.upper[12]-empty.upper[12],stress(6000*(.6-x),spec))
    close(field.lower[12],empty.lower[12])
    close(field.upper.at(-1),0)
    const EI=E*spec.forkWidth*spec.blade**3/12
    close(field.upperTwist-empty.upperTwist,6000*.6**2/(2*EI)*180/Math.PI,2e-5)
    if(spec===pickerTruck)assert.deepEqual(field,pickerStress(load))
  })
}

test('Floor reaction opposes deck pressure and reverses slope without negative colours',()=>{
  const spec=truck
  const empty=bladeStress(sample(),{spec})
  const stale=sample({force:9500,at:.8})
  const floor={contactFy:8000,contactMx:4000}
  const balanced=bladeStress(stale,{spec,...sample({...floor,force:8000,at:.5})})
  balanced.upper.forEach((v,i)=>close(v,empty.upper[i]))
  close(balanced.upperTwist,empty.upperTwist)
  const up=bladeStress(stale,{spec,...sample(floor)})
  close(up.root,4000-empty.root)
  close(up.upper[0],stress(4000-empty.root,spec))
  assert.ok(up.upperTwist<0)
  assert.ok(up.upper.every(v=>v>=0))
  assert.deepEqual(up.upper.slice(16),empty.upper.slice(16))
})

test('Fracture removes steel and deck loads beyond the cut but keeps live rack forces',()=>{
  const spec=dockTruck, end=.29
  const cut={plastic:{fracture:{broken:true,at:end}}}
  const stale=sample({force:9000,at:.6})
  const stump=bladeStress(stale,{spec,...sample({...cut,force:9000,at:.6},cut)})
  const weight=7850*G*spec.blade*spec.forkWidth*end
  close(stump.root,weight*end/2)
  assert.ok(stump.upper.slice(9).every(x=>x===0))
  const contact=bladeStress(stale,{spec,...sample({...cut,contactFy:-2500,contactMx:-625},cut)})
  close(contact.root-stump.root,625)
  close(contact.upper[0]-stump.upper[0],stress(625,spec))
  assert.deepEqual(contact.lower,stump.lower)
})

test('Solved contacts preserve a bending couple between stations and clear on release',()=>{
  const s=new Sim({truck:'7500',mass:0,height:1,tilt:3})
  s.step()
  const rot=s.q.clone().multiply(forkRot(s))
  function force(u,y){
    const point=new Vector3(-s.spec.forkOffset,0,-u).applyQuaternion(rot).add(s.world(face(s)))
    const dir=new Vector3(0,Math.sign(y),0).applyQuaternion(rot)
    const c=s.impact(point,dir,0,new Vector3())
    c.kind='fork'
    c.side=-1
    c.normal.lambda=Math.abs(y)*DT
    return c
  }
  const empty=bladeStress(sample(),s)
  finishBlades(s,bladeRows(s,[force(.3,2000),force(.9,-2000)]))
  const live=bladeStress(sample(),s)
  close(live.root-empty.root,1200)
  close(live.upper[0]-empty.upper[0],stress(1200,s.spec))
  const x=s.spec.forkLength/2
  close(live.upper[16]-empty.upper[16],stress(2000*(.9-x),s.spec))
  assert.deepEqual(live.upper.slice(27),empty.upper.slice(27))
  finishBlades(s)
  assert.equal(s.flex.left.contactLoads,null)
  assert.deepEqual(bladeStress(sample(),s),empty)
})

test('5500 • lowering bare fork tips onto an empty pallet shows stress with zero cargo',t=>{
  const original=TPS
  t.after(()=>setPhysicsRate(original))
  setPhysicsRate(240)
  const s=new Sim({truck:'5500',spawn:'open',mass:0,height:.28})
  const p=s.world(face(s))
  // Place the near edge of a floor pallet 140 mm under the two tips.
  s.stock.push(palletBox({...testFreight({...s.cfg,mass:29}),
    x:p.x,y:0,z:p.z-s.flex.length-.46}))
  const gauges=new LoadDisplay()
  gauges.reset(s)
  const empty=bladeStress(gauges,s)
  for(let i=0;i<1.5*TPS;i++){
    s.step({lift:-1})
    gauges.tick(s)
  }
  assert.equal(s.load,null)
  assert.equal(gauges.netN,0)
  const contact=captureContact(null,s), field=bladeStress(gauges,s)
  for(const [side,row] of [['left','upper'],['right','lower']]){
    assert.equal(contact[side].loadDir,'Up')
    close(contact[side].kN,3.25,.15)
    assert.ok(field[row+'Twist']<0)
    close(field[row][0],stress(s.flex[side].contactMx-empty.root,s.spec))
    assert.ok(field[row][0]>100)
    close(field[row][30],empty[row][30])
  }
  close(field.root,2900,150)
})

test('7500 • a shared pallet at the exact fork tips keeps its bending moment after averaging',t=>{
  const original=TPS
  t.after(()=>setPhysicsRate(original))
  setPhysicsRate(240)
  const s=new Sim({truck:'7500',spawn:'pick',mass:3200,kind:'cartons',attachment:'forks',
    testSide:'both',testInsertion:.12,height:.12,lateral:0,depth:.6,tilt:0,shift:0,extension:0})
  settleStart(s)
  const gauges=new LoadDisplay()
  gauges.reset(s)
  gauges.configure(60,false,s)
  const empty=bladeStress(sample(),{spec:s.spec}), length=s.spec.forkLength
  for(let tick=1;tick<=600;tick++){
    s.step(s.h<.348?{lift:1,fine:true}:{})
    gauges.tick(s)
    // Inspect every displayed sample through lifting, release and settling.
    // The ratio of averaged moment to force can drift a few ulps past the tip.
    if(tick<380 || tick%10)continue
    assert.equal(s.pickup.state,'shared')
    const field=bladeStress(gauges,s)
    let peak=0
    for(const [side,row] of [['left','upper'],['right','lower']]){
      const {force,at}=gauges.flex[side]
      assert.ok(force>4000)
      close(at,length,1e-10)
      const root=empty.root+force*length
      peak=Math.max(peak,root)
      close(field[row][0],stress(root,s.spec))
      close(field[row][16],empty[row][16]+stress(force*length/2,s.spec))
      close(field[row][32],0)
    }
    close(field.root,peak)
  }
})
