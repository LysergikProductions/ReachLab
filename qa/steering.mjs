import assert from 'node:assert/strict'
import { Group,Box3,Vector3 } from 'three'
import {rearGear} from '../src/rearGear.js'
const parent=new Group(), update=rearGear(parent)
const wheels=Array.from({length:4},()=>({spin:0,steer:0}))
update({wheels})
const root=parent.children[0]
let triangles=0,draws=0
parent.traverse(p=>{
 if(p.isMesh){triangles+=(p.geometry.index?.count||p.geometry.attributes.position.count)/3;draws++}
 if(p.isGroup) {
 let bbox=new Box3().setFromObject(p,true)
 console.log(p.name, ...[bbox.min,bbox.max].map(q=>q.toArray().map(z=> (z*1e3).toFixed(1)).join(' ')))
 }
})
console.log(triangles,draws)
let maxErr=0,travel=0
for(let i=-1000;i<=1000;i++) {
 let a=i*.00152
 for(const [side,n] of [[-1,3],[1,2]]) wheels[n].steer=Math.atan2(Math.sin(a),Math.cos(a)-side*347*Math.sin(a)/1578)
 update({wheels})
 const rocker=root.children.find(g=>g.name==='Centre rocker')
 for(const [side,n] of [[-1,'Drive drag link'],[1,'Caster drag link']]){
  let p=new Vector3(side*215,0,-56.01).applyQuaternion(rocker.quaternion).add(rocker.position)
  const link=root.children.find(g=>g.name===n)
  let q=new Vector3(364.28369662256,0,0).applyQuaternion(link.quaternion).add(link.position)
  maxErr=Math.max(maxErr,p.distanceTo(q))
  travel=Math.max(travel,Math.abs(rocker.position.z+273.25))
 }
}
console.log({maxErr,travel})
assert(maxErr<.001 && travel<.56)
const names=['Drive drag link','Caster drag link']
for(const [side,index,name] of [[-1,3,names[0]],[1,2,names[1]]]){
 let wMin=999,rMin=999,idxW=0,idxR=0,tMin=1000
 const link=root.children.find(g=>g.name===name)
 let points=[]
 link.traverse(o=>{
   if(!o.isMesh)return
   let v=new Vector3(), p=o.geometry.attributes.position
   for(let i=0;i<p.count;i++) points.push(v.fromBufferAttribute(p,i).clone())
 })
 for(let i=-500;i<=500;i++) {
   let a=i*.00304
   for(const [m,n] of [[-1,3],[1,2]]) wheels[n].steer=Math.atan2(Math.sin(a),Math.cos(a)-m*347*Math.sin(a)/1578)
   update({wheels})
   const theta=wheels[index].steer, c=Math.cos(theta),s=Math.sin(theta)
   const r=side===-1?171.5:101.5, w=side===-1?76:51
   const ca=Math.cos(link.rotation.y),sa=Math.sin(link.rotation.y)
   for(const q of points){
    const x=link.position.x+q.x*ca+q.z*sa, z=link.position.z+q.z*ca-q.x*sa
    const dx=(x-side*347)*c-z*s,dz=z*c+(x-side*347)*s
    const clear=Math.max(Math.abs(dx)-w,Math.hypot(dz,q.y-r)-r)
    const pivot=Math.hypot(x,z+273.25)-25
    if(clear<wMin) {wMin=clear;idxW=i}
    if(pivot<rMin) {rMin=pivot;idxR=i}
    tMin=Math.min(tMin,x*side)
   }
 }
 assert(wMin>0 && rMin>0)
 console.log({name,wMin,rMin,idxW,idxR,tMin})
}
