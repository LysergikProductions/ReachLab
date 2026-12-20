import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { reachFloor, updateReachFloor } from '../src/reachFloor.js'

const near=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
function build() {
  const deck={root:new Group(),text:[]}
  const previous=globalThis.document
  const ctx=new Proxy({fillText:(text)=>deck.text.push(text)},{get:(obj,key)=>obj[key]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try {reachFloor(deck)} finally {
    if(previous)globalThis.document=previous
    else delete globalThis.document
  }
  deck.root.updateMatrixWorld(true)
  return deck
}
const height=(root,x,z)=>new Raycaster(new Vector3(x,.5,z),new Vector3(0,-1,0))
  .intersectObject(root,true)[0]?.point.y

test('7500 • inset front and rear retainers, flat tread and a pierced left-side mat',()=>{
  const {footwell,pedal}=build()
  const fixed=footwell.children.find(c=>c!==pedal)
  for(const z of [-.092,.246]) {
    assert.ok(height(fixed,-.026,z)<.330)
    near(height(fixed,.12,z),.335,.0021)
  }
  for(const x of [.120,.137,.154])near(height(fixed,x,.043),.337)
  near(height(fixed,-.122,.06),.312)
  near(height(fixed,-.122,.132),.336)
  near(height(footwell,-.122,.06),.343)
  // The rear end is round. Two points under its centre miss at the
  // corners, while the straight edge spans the forward part of the shoe.
  for(const x of [-.177,-.067]){
    assert.equal(height(pedal,x,.115),undefined)
    near(height(pedal,x,.018),.343)
  }
  near(height(pedal,-.122,.115),.343)
})

test('7500 • pedal lifts at its rounded end on foot release only and clears the seal',()=>{
  const deck=build(), {pedal,root}=deck
  const pose=(s)=>{
    updateReachFloor(deck,s)
    root.updateMatrixWorld(true)
    return new Box3().setFromObject(pedal,true)
  }
  const down=pose({deadmanTime:0,powerLoss:true})
  near(down.min.x,-.189)
  near(down.max.x,-.055)
  near(down.max.y,.343)
  assert.ok(down.min.y>=.322-1e-6)
  const pin=pedal.getWorldPosition(new Vector3())
  const up=pose({deadmanTime:.35})
  near(up.max.y-down.max.y,.0105,.0001)
  near(pin.distanceTo(pedal.getWorldPosition(new Vector3())),0)
  const release=pedal.rotation.x, v=new Vector3()
  let gap=Infinity
  // Check every vertex along the travel through the straight-sided,
  // round-ended switch opening. The inner seal radius is 68 mm.
  for(let i=0;i<=10;i++){
    pedal.rotation.x=release*i/10
    root.updateMatrixWorld(true)
    pedal.traverse(part=>{
      if(!part.isMesh)return
      const attr=part.geometry.attributes.position
      for(let j=0;j<attr.count;j++){
        v.fromBufferAttribute(attr,j).applyMatrix4(part.matrixWorld).sub(pin)
        gap=Math.min(gap,.068-Math.hypot(v.x,Math.max(0,v.z-.074)),v.z+.008)
      }
    })
  }
  assert.ok(gap>.0008,'seal clearance '+gap)
  near(pose({deadmanTime:0}).max.y,down.max.y)
})

test('7500 • bilingual plate sits vertically below the bolster on the red bulkhead',()=>{
  const {footwell,text}=build()
  const panel=footwell.getObjectByName('7500 • simulator data plate')
  const box=new Box3().setFromObject(panel,true)
  near(box.min.z,-.139)
  near(box.max.z,-.13794)
  near(box.min.y,.402)
  near(box.max.y,.630)
  near(box.min.x,-.076)
  near(box.max.x,.076)
  const hit=new Raycaster(new Vector3(0,.516,.1),new Vector3(0,0,-1)).intersectObject(footwell,true)[0]
  assert.equal(hit.object.name,'SI • English / Français')
  assert.ok(text.includes('7500-R45TT') && text.includes('SIMULATION'))
  assert.ok(text.includes('BATTERY') && text.includes('BATTERIE'))
  for(const field of ['875','1043','1179','7645','577'])assert.ok(text.includes(field))
})
