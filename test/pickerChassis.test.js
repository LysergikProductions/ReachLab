import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Vector3 as V } from 'three'
import { PickerChassis } from '../src/pickerChassis.js'
import { mastExtension } from '../src/mast.js'
import { pickerTruck as P } from '../src/spec.js'
import { buildWheels } from '../src/wheels.js'
import { forkRot, onPickerMast } from '../src/inertia.js'

const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
const bounds=part=>new Box3().setFromObject(part,true)

function fixture(compact=false) {
  const cfg={truck:'5500',durometer:85,rollingMM:3}
  const s={picker:true,tilt:0,h:P.minLift,slack:0,spec:P,cfg,wheels:buildWheels(cfg)}
  for(const w of s.wheels)w.gap=.02 // Flat reference plane, rocker at rest.
  const doc=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const ink=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,measureText:()=>({width:800})},{get:(target,key)=>target[key]??(()=>{})})
  let chassis
  try {
    globalThis.document={createElement:()=>({getContext:()=>ink})}
    chassis=new PickerChassis(new Group(),compact)
  }finally{
    if(doc)globalThis.document=doc
    else delete globalThis.document
  }
  const root=chassis.root
  const part=name=>root.getObjectByName(name)
  const draw=()=>{
    chassis.update(s,mastExtension(s))
    root.updateMatrixWorld(true)
  }
  draw()
  return {root,s,part,draw}
}

test('5500 • flared legs carry two load rollers per side and one steerable drive',()=>{
  for(const compact of [false,true]){
    const {s,part,root,draw}=fixture(compact)
    const b=bounds(root)
    near(b.min.y,0,1e-5)
    near(b.max.z+P.head,1.930)
    near(b.max.x,.711,.0005)
    near(b.min.x,-.711,.0005)
    near(b.max.y,P.collapsed)
    const drive=part('305 × 127 drive tyre')
    near(bounds(drive).max.y,.305)
    s.wheels[3].steer=.74
    s.wheels[3].spin=1.54
    s.wheels[0].spin=-.86
    s.wheels[1].spin=.67
    draw()
    near(drive.parent.rotation.y,.74)
    near(drive.rotation.x,-1.54)
    for(const [i,name] of ['Left','Right'].entries()){
      const bogie=part(name+' load wheel compensator')
      const centre=bogie.getWorldPosition(new V())
      const lead=bogie.getObjectByName('Leading load roller')
      const trail=bogie.getObjectByName('Trailing load roller')
      near(centre.x,s.wheels[i].x)
      near(centre.z,s.wheels[i].z)
      near(lead.getWorldPosition(new V()).z,-1.524)
      near(lead.getWorldPosition(new V()).distanceTo(trail.getWorldPosition(new V())),.178)
      near(lead.rotation.x,-s.wheels[i].spin)
      near(trail.rotation.x,-s.wheels[i].spin)
    }
  }
})

test('5500 • four reeved chains keep constant pitch length during transfer and full elevation',()=>{
  const {s,draw,root,part}=fixture()
  const chains=[]
  root.traverse(m=>{if(m.name==='Reeved lift chains')chains.push(m)})
  assert.equal(chains.length,2)
  const y=object=>object.getWorldPosition(new V()).y
  const middle=part('Outer telescopic and side cylinder rods')
  const inner=part('Inner telescopic and free-lift barrel')
  const runner=part('Carriage runners and chain anchors')
  const sheaves=part('Free lift crosshead')
  const lengths=[]
  const positions=[P.minLift,P.free,P.handoff,P.handoff+.01,3.95,5.46,8.44,P.lift]
  for(const h of positions){
    s.h=h
    draw()
    const e=mastExtension(s)
    near(y(runner),h)
    near(y(middle),e/2)
    near(y(inner),e)
    near(y(sheaves),1.818+e+(h-e-P.minLift)/2)
    // Each pair has two independent runs. Integrate the actual centre
    // profile from the first anchor, over the sheave and down to the yoke.
    for(const [i,chain] of chains.entries()){
      const p=chain.geometry.attributes.position, uv=chain.geometry.attributes.uv
      for(let j=0;j<2;j++){
        const begin=p.count*j/2,end=begin+p.count/2
        let last,length=0
        for(let k=begin;k<end;k+=8){
          const v=new V().fromBufferAttribute(p,k).lerp(new V().fromBufferAttribute(p,k+4),.5)
          if(last)length+=last.distanceTo(v)
          last=v
        }
        const index=2*i+j
        lengths[index]??=[length,uv.getY(end-1)]
        near(length,lengths[index][0],.001)
        near(uv.getY(end-1),lengths[index][1],.0001)
        near(p.getY(begin)/1000,i ? .303+e : .127)
        near(p.getY(end-1)/1000,i ? h+.144 : .220+e)
      }
    }
  }
  near(bounds(root).max.y,10.320)
  near(bounds(inner).max.y-s.h,1.024)
  assert.ok(bounds(middle).max.y-bounds(inner).min.y>.56)
  assert.ok(P.collapsed-bounds(middle).min.y>.58)
  // The mast and deck should remain registered under roll and pitch.
  s.mastDX=.047
  s.mastDZ=-.053
  draw()
  const actual=runner.localToWorld(new V(0,0,-980))
  const target=onPickerMast(new V(0,s.h,-.980),forkRot(s))
  near(actual.distanceTo(target),0)
})
