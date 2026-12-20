import { makeHandle } from '../src/handle.js'
import * as T from 'three'
import assert from 'node:assert/strict'
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})}
const g=new T.Group()
console.time('decode')
const update=makeHandle(g)
console.timeEnd('decode')
const root=g.children[0], lod=root.children.find(a=>a.isLOD)
const cam=new T.PerspectiveCamera()
function near(x,y){assert(Math.abs(x-y)<1e-6,x+' vs '+y)}
function inspect(){g.updateMatrixWorld(true)}
const deg=Math.PI/180
inspect()
for (const [i,l] of lod.levels.entries()) {
 let tris=0
 l.object.traverse(o=>{
  if(o.isMesh){
   const geo=o.geometry, idx=geo.index, v=geo.attributes.position,n=geo.attributes.normal
   for (const x of idx.array) assert(x>=0&&x<v.count)
   for (const x of v.array) assert(Number.isFinite(x))
   for(let k=0;k<n.count;k++)assert(Math.abs(Math.hypot(n.getX(k),n.getY(k),n.getZ(k))-1)<1e-4)
   tris+=idx.count/3
  }
 })
 assert.equal(tris,[219380,39625,12799][i])
}
const state={cfg:{truck:'7500'}, handle:0}
for(let i=-20;i<=20;i++){
 const p=i/20
 state.operatorInput={lift:p,extend:p,side:-p,tilt:p,joystick:p}
 update(state,i>0)
 inspect()
 for(const l of lod.levels){
  const at=s=>l.object.getObjectByName(s)
  near(at('Travel').rotation.x,-20*deg*p)
  near(at('Lift').rotation.z,-25*deg*p)
  near(at('Tilt and shift').quaternion.angleTo(new T.Quaternion()),Math.min(Math.sqrt(2)*Math.abs(p),1)*11*deg)
  near(at('Extend').position.y,-.0026*Math.max(0,p))
  near(at('Retract').position.y,-.0026*Math.max(0,-p))
  near(at('Horn').position.y,i>0?-.003:0)
  const box=new T.Box3().setFromObject(at('Travel'),true)
  assert(box.min.y>1.198)
  assert(box.min.x>.279)
  assert(box.max.x<.418)
 }
}
state.cfg.truck='4250'; update(state,false);assert(!root.visible)
state.cfg.truck='7500'; update(state,false);assert(root.visible)
for (const pos of [[0,1.45,.2],[-.035,1.912,.136],[2,2,2]]) {
 cam.position.fromArray(pos)
 cam.updateMatrixWorld()
 lod.update(cam)
 console.log('camera',pos,'LOD',lod.getCurrentLevel())
}
console.log('Handle checks passed')
