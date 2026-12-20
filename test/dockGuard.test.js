import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Box3, Raycaster, Vector3 as V } from 'three'
import { dockCab } from '../src/dockGuard.js'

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
