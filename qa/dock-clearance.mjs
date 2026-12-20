// 4250 grip, bearing cradle and crank clearances, in metres internally.
// Refit a triangle tree as each control moves. Check segment penetration,
// edge pairs, and vertex-to-face distances. Exclude the shaft inside the
// lever and the bearing underneath the crank, which are intentional joints.
// The fixed mounting surfaces are seated in the top skin of the console.
import assert from 'node:assert/strict'
import * as T from 'three'
import {dockBody} from '../src/dockBody.js'
import {dockCab,dockConsole} from '../src/dockCab.js'
const V=T.Vector3
const ctx=new Proxy({measureText:()=>({width:450})},{get:(o,k)=>o[k]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Group()
const deck=dockConsole({root:scene}),{control:h,tiller}=deck
const guard=dockCab(scene),body=dockBody(scene)
scene.updateMatrixWorld(true)
const meshGroups={}
function parent(m,r) {if(!r)return false;for(let p=m;p;p=p.parent)if(p===r)return true;return false}
const get=n=>deck.root.getObjectByName(n)
const bounds=m=>new T.Box3().setFromObject(m,true)
const mm=p=>p.toArray().map(x=>Math.round(1000*x))
scene.traverse(m=>{
 if(!m.isMesh)return
 // The full-detail moulding is the same 219,380-triangle assembly as
 // the 7500. Do not compare against two coincident alternative LODs.
 if(parent(m,h.root)&&!parent(m,h.seat)&&!parent(m,h.levels[0][0])&&!parent(m,h.travel))return
 const b=bounds(m)
 if(b.max.y<.93||b.min.y>1.45||b.max.z<-.81)return
 let g
 if(parent(m,h.travel))g='handle'
 else if(parent(m,tiller))g='crank'
 else if(parent(m,h.root))g=parent(m,h.seat)?'cradle':'bearing'
 else if(parent(m,tiller.parent))g='hub'
 else if(parent(m,body))g='body'
 else if(parent(m,guard))g='posts'
 else if(parent(m,get('Instrument cluster')))g='dash'
 else if(parent(m,h.root.parent))g='saddle'
 else if(parent(m,get('Wraparound dash and storage')))g='frame'
 else g='other'
 if(process.argv.includes('list'))console.log(m.id,g,m.name||m.parent.name,mm(b.min),mm(b.max),m.geometry.attributes.position.count)
 ;(meshGroups[g]??=[]).push(m)
})
if(process.argv.includes('list'))process.exit()
const ray=new T.Ray(),p=new V(),q=new V(),w=new V()
function tree(tris) {
 const box=new T.Box3()
 for(const t of tris)box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c)
 const node={box,size:tris.length}
 if(tris.length<=3) node.tris=tris
 else {
  const size=box.getSize(new V()),k=(size.x>size.y && size.x>size.z)?'x':size.y>size.z?'y':'z'
  tris.sort((a,b)=>a.a[k]+a.b[k]+a.c[k]-b.a[k]-b.b[k]-b.c[k])
  const l=Math.floor(tris.length/2)
  node.a=tree(tris.slice(0,l));node.b=tree(tris.slice(l))
 }
 return node
}
function refit(node) {
 if(node.tris){
  node.box.makeEmpty()
  for(const t of node.tris)node.box.expandByPoint(t.a).expandByPoint(t.b).expandByPoint(t.c)
 } else {
  refit(node.a);refit(node.b);node.box.copy(node.a.box).union(node.b.box)
 }
}
const sets={}
function create(name){return sets[name]??=( {items:[],list:[]})}
for(const [group,meshes] of Object.entries(meshGroups))for(let m of meshes){
 const {index,attributes:{position:a}}=m.geometry
 const verts=Array.from({length:a.count},(_,i)=>new V().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld))
 create(group).items.push({a,m,verts})
 for(let i=0;i<(index?.count??a.count);i+=3){
  const pt=j=>verts[index?index.getX(i+j):i+j]
  const t=new T.Triangle(pt(0),pt(1),pt(2))
  if(t.getArea()<1e-15)continue
  t.id=m.id;t.i=i
  const mid=t.getMidpoint(new V())
  let label=group
  if(group==='hub' && mid.y>1.09)label='spindle'
  if(group==='frame' && mid.x>.15 && mid.y>1.06 && m.geometry.attributes.position.count<4000)label='pad'
  if(label==='frame' && mid.y>1.06201)label='storage'
  if(group==='saddle' && mid.y>1.064)label='cowling'
  create(label).list.push(t)
 }
}
for(let [k,x] of Object.entries(sets)){if(x.list.length)x.tree=tree(x.list)}
function update(group){
 const s=sets[group]
 for(const {a,m,verts} of s.items)for(let i=0;i<verts.length;i++)verts[i].fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld)
 refit(s.tree)
}
function sq(n){return n*n}
function boxDist(a,b){
 return sq(Math.max(0,a.min.x-b.max.x,b.min.x-a.max.x))+
 sq(Math.max(0,a.min.y-b.max.y,b.min.y-a.max.y))+sq(Math.max(0,a.min.z-b.max.z,b.min.z-a.max.z))
}
const U=new V(),D=new V(),W=new V(),bestA=new V(),bestB=new V()
function edges(a,b,c,d){
 U.subVectors(b,a);D.subVectors(d,c);W.subVectors(a,c)
 const aa=U.dot(U),ab=U.dot(D),bb=D.dot(D),aw=U.dot(W),bw=D.dot(W),det=aa*bb-ab*ab
 if(det<=1e-32)return Infinity
 const s=(ab*bw-bb*aw)/det,t=(aa*bw-ab*aw)/det
 if(s<0||s>1||t<0||t>1)return Infinity
 p.copy(a).addScaledVector(U,s);q.copy(c).addScaledVector(D,t)
 return p.distanceToSquared(q)
}
function piercing(a,b,t){
 ray.origin.copy(a);ray.direction.subVectors(b,a)
 return ray.intersectTriangle(t.a,t.b,t.c,false,p) && p.distanceToSquared(a)<=ray.direction.lengthSq()
}
function closest(a,b,best){
 let dd=best.d
 for(let reversed=0;reversed<2;reversed++){
  const t=reversed?b:a,k=reversed?a:b
  for(let i=0;i<3;i++){
   const x=i===0?t.a:i===1?t.b:t.c,y=i===0?t.b:i===1?t.c:t.a
   if(piercing(x,y,k)){dd=0;bestA.copy(p);bestB.copy(p);break}
   const dist=x.distanceToSquared(k.closestPointToPoint(x,q))
   if(dist<dd){dd=dist;bestA.copy(reversed?q:x);bestB.copy(reversed?x:q)}
   if(!reversed)for(let j=0;j<3;j++){
    const d=edges(x,y,j===0?k.a:j===1?k.b:k.c,j===0?k.b:j===1?k.c:k.a)
    if(d<dd){dd=d;bestA.copy(p);bestB.copy(q)}
   }
  }
 }
 if(dd<best.d){
  best.d=dd;best.a=mm(bestA);best.b=mm(bestB);best.ids=[a.id,b.id]
 }
}
function visit(a,b,best,dd){
 if(dd>=best.d)return
 if(a.tris&&b.tris){
  for(const ta of a.tris)for(const tb of b.tris)closest(ta,tb,best)
 } else if(!a.tris&&(b.tris||a.size>b.size)){
  const da=boxDist(a.a.box,b.box),db=boxDist(a.b.box,b.box)
  if(da<db){visit(a.a,b,best,da);visit(a.b,b,best,db)}
  else {visit(a.b,b,best,db);visit(a.a,b,best,da)}
 } else {
  const da=boxDist(a.box,b.a.box),db=boxDist(a.box,b.b.box)
  if(da<db){visit(a,b.a,best,da);visit(a,b.b,best,db)}
  else {visit(a,b.b,best,db);visit(a,b.a,best,da)}
 }
}
// Stop searching past 25 mm. A lower bound is sufficient on remote panels.
const limit=.025
function check(key,fixtures,n,pose){
 const results={}
 for(let j=0;j<n;j++){
  pose(j)
  scene.updateMatrixWorld(true)
  if(key==='handle'||key==='crank')update(key)
  for(const k of fixtures){
   const best=results[k]??={d:limit*limit}
   const d=best.d
   const a=sets[key].tree,b=sets[k].tree
   visit(a,b,best,boxDist(a.box,b.box))
   if(best.d<d)best.pose=j
  }
 }
 console.log(key,' · ',n,'poses')
 for(const [k,r] of Object.entries(results)){
   assert.ok(r.d>1e-12, key+' intersects '+k)
   const gap=(1000*Math.sqrt(r.d)).toFixed(3)
   console.log('  '+k.padEnd(12),r.pose==null?'at least '+limit*1000+' mm':gap+' mm at sample '+r.pose)
 }
}
const all=['body','posts','frame','storage','pad','cowling','saddle','dash']
check('handle',[...all,'cradle','hub','crank'],81,j=>{
 const a=(j-40)/40
 h.update({operatorInput:{joystick:a,lift:j%3-1,tilt:(j%5-2)/2,side:1-j%3,extend:1-j%3}},!!(j%2))
})
check('crank',[...all,'hub','handle','cradle','bearing'],360,j=>tiller.rotation.y=j*Math.PI/180)
check('cradle',['storage','pad','cowling','dash'],1,()=>{})
check('bearing',all,1,()=>{})
console.log('PASS')
