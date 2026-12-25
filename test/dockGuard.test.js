import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Quaternion, Box3, Raycaster, Vector3 as V } from 'three'
import { dockCab } from '../src/dockGuard.js'
import { DockSpot } from '../src/dockSpot.js'
import { dockTruck } from '../src/spec.js'
import { obb } from '../src/geometry.js'
import { floorHeight } from '../src/dockSurface.js'

function make(){
  const before=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})})}
  try {
    const unit=dockCab(new Group())
    unit.updateMatrixWorld(true)
    return unit
  }finally{
    if(before) globalThis.document=before
    else delete globalThis.document
  }
}
const near=(v,n,tol=1e-6)=>assert.ok(Math.abs(v-n)<tol,v+' vs '+n)

test('4250 • two posts stand on the steering side and follow the real front rake',()=>{
  const unit=make()
  const posts=unit.getObjectByName('Sloping front and straight rear posts')
  const p=new Box3().setFromObject(posts,true)
  assert.ok(p.max.x<-.379)
  near(p.min.y,1.094)
  for(const y of [1.27,1.44,1.65,1.89,2.036]){
    const hits=new Raycaster(new V(-.449,y,.45),new V(0,0,-1)).intersectObject(posts)
    const z=-.792+(y-1.154)*.385/.971
    near(hits[0].point.z,.099+.033)
    near(hits.at(-1).point.z,z+.034*Math.hypot(1,.385/.971))
    assert.ok(hits.every(h=>h.point.z>.06||h.point.z<-.36))
    assert.equal(new Raycaster(new V(.449,y,.45),new V(0,0,-1)).intersectObject(unit).length,0)
  }
})

test('4250 • open transverse lattice, middle spine and roof envelope',()=>{
  const guard=make()
  const b=new Box3().setFromObject(guard,true)
  near(b.max.y,2.235)
  assert.ok(b.max.x<=.494001&&b.min.x>=-.54)
  assert.ok(b.min.z>=-.877&&b.max.z<=.185)
  const fromBelow=(x,z)=>new Raycaster(new V(x,1.88,z),new V(0,1,0)).intersectObject(guard)
  for(const z of [-.66,-.54,-.41,-.28,-.15,-.03,.10]){
    for(const x of [-.12,.12,.35])assert.equal(fromBelow(x,z).length,0)
    assert.ok(fromBelow(0,z).length)
  }
  for(const z of [-.72,-.598,-.472,-.345,-.218,-.091,.036]){
    for(const x of [-.12,.12,.35])assert.ok(fromBelow(x,z).length)
  }
})

function projector() {
  const scene=new Group(), guard=make()
  scene.add(guard)
  const before=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    createRadialGradient:()=>({addColorStop(){}}),fillRect(){}
  })})}
  try {
    return {guard, lamp:new DockSpot(scene,guard.blueSpot),
      s:{dock:true, cfg:{}, fixed:[], stock:[]}}
  }finally{
    if(before) globalThis.document=before
    else delete globalThis.document
  }
}

const centre=lamp=>{
  const p=lamp.spot.geometry.attributes.position
  return new V().fromBufferAttribute(p,(p.count-1)/2)
}

test('4250 • blue spot tracks the rear of the truck through turns and stops',()=>{
  const {guard,lamp,s}=projector()
  const lens=guard.blueSpot.children[0].material
  assert.equal(lens.emissiveIntensity,0)
  for (const yaw of [0,.32,Math.PI/2,-Math.PI,.97]) {
    guard.rotation.y=yaw
    guard.position.set(1,0,4)
    lamp.update(s)
    assert.ok(lamp.spot.visible && lens.emissiveIntensity>0)
    const actual=guard.worldToLocal(centre(lamp))
    near(actual.x,0)
    near(actual.z,dockTruck.rearEdge+3.4)
    near(actual.y,.008)
  }
  for (const condition of [{dock:false},{onFoot:true},{chargingBay:0},{powerLoss:true},
      {pack:{depleted:true}},{operatorInput:{powerLoss:true}}]) {
    lamp.update({...s,...condition})
    assert.ok(!lamp.spot.visible)
    assert.equal(lens.emissiveIntensity,0)
    lamp.update(s)
    assert.ok(lamp.spot.visible)
  }
})

test('4250 • a wall or parked cargo blocks the beam, partial cover masks part of the spot',()=>{
  const {lamp,s}=projector()
  const wall=obb(new V(0,1,2),new Quaternion(),2,2,.1,'wall')
  lamp.update({...s,fixed:[wall]})
  assert.ok(!lamp.spot.visible)
  s.stock.push(wall)
  lamp.update(s)
  assert.ok(!lamp.spot.visible)
  wall.o.x=-1.14
  lamp.update(s)
  assert.ok(lamp.spot.visible)
  const {color}=lamp.spot.geometry.attributes
  assert.ok(Array.from({length:color.count},(_,i)=>color.getW(i)).includes(0))
})

test('4250 • projection lies on the moving dock plate even with a pitched chassis',()=>{
  const {guard,lamp,s}=projector()
  s.dockBed={centre:0,y:.095,slope:.01}
  guard.position.set(-11,0,0)
  guard.rotation.set(0,-Math.PI/2,.036)
  lamp.update(s)
  const p=centre(lamp)
  assert.ok(lamp.spot.visible && p.x< -13 && p.y>.02)
  near(p.y,floorHeight(s,p.x,p.z)+.008,.0001)
  s.dockBed.y=-.085
  lamp.update(s)
  const q=centre(lamp)
  assert.ok(q.y<0 && q.x<p.x)
  near(q.y,floorHeight(s,q.x,q.z)+.008,.0001)
})
