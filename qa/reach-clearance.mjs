// Continuous external clearance bounds for the 7500 controls. Run from the
// source root with node qa/reach-clearance.mjs. Distances printed in mm.
// Use the production Deck, its full-detail control and every surrounding
// visible fixture. The handle's own axle and bearing are internal interfaces.
import assert from 'node:assert/strict'
import * as T from 'three'
import { Vehicle } from '../src/truck.js'
import { Sim } from '../src/physics.js'
import { DEG } from '../src/spec.js'

const V=T.Vector3, Box=T.Box3
const ctx=new Proxy({
  measureText:()=>({width:450}),createLinearGradient:()=>({addColorStop(){}}),
  createRadialGradient:()=>({addColorStop(){}})
},{get:(o,k)=>o[k]??(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx}),getElementById:()=>null}
const scene=new T.Group(), truck=new Vehicle(scene), deck=truck.deck
const state=new Sim({truck:'7500',spawn:'open',height:.17,mass:0})
state.o.set(0,0,0)
state.q.identity()
truck.update(state)
const assembly=deck.root.getObjectByName('Travel pin assembly')
assembly.levels.forEach(({object},i)=>object.visible=i===0)
const detail=assembly.levels[0].object, travel=detail.getObjectByName('Travel')
const tiller=deck.tiller, centre=tiller.getWorldPosition(new V())
const grip=[], moving=[], fixtures=new Map()
const parent=(o,n)=>{for(;o;o=o.parent)if(o===n)return true;return false}
const secondary=deck.root.getObjectByName('7500 • secondary handgrip')
const pocket=deck.root.getObjectByName('Rear grip • pocket, curved bridge and red edge')
const cheek=deck.root.getObjectByName('Console • fixed cheek and armrest')
const parts=['bezel','dashboard','armrest','rear grip','truck']
for(const group of parts)fixtures.set(group,[])
// Keep whole triangles wherever they cross the work region. Below we
// verify the moving parts remain 25 mm or more inside the clipped faces.
const minY=1.13, maxY=1.53, minZ=-.26, limit=.025
function checkRegion(box){
  assert.ok(box.min.y>minY+limit && box.max.y<maxY-limit && box.min.z>minZ+limit,
    'Widen the checked region for the new control positions')
}
function triangles(o,matrix,accept,crop=true) {
  const {index,attributes:{position:a}}=o.geometry
  const vertices=Array.from({length:a.count},(_,i)=>new V().fromBufferAttribute(a,i).applyMatrix4(matrix))
  const at=i=>vertices[index?index.getX(i):i]
  for(let i=0;i<(index?.count??a.count);i+=3){
    const a=at(i),b=at(i+1),c=at(i+2)
    if(crop && (Math.max(a.y,b.y,c.y)<minY||Math.min(a.y,b.y,c.y)>maxY||Math.max(a.z,b.z,c.z)<minZ))continue
    const t=new T.Triangle(a,b,c)
    if(t.getArea()>1e-15)accept(t)
  }
}
scene.updateMatrixWorld(true)
let count=0
truck.g.traverseVisible(o=>{
  if(!o.isMesh)return
  if(parent(o,detail)){
    count+=o.geometry.index.count/3
    if(parent(o,travel))grip.push(o)
    return
  }
  if(parent(o,tiller)){
    triangles(o,o.matrixWorld,t=>moving.push(t),false)
    return
  }
  const key=parent(o,deck.ring)?'bezel':parent(o,deck.reachDashboard)?'dashboard':
    parent(o,secondary)||parent(o,pocket)?'rear grip':parent(o,cheek)?'armrest':'truck'
  const record=t=>fixtures.get(key).push(t)
  if(o.isInstancedMesh){
    for(let i=0;i<o.count;i++){
      const m=new T.Matrix4()
      o.getMatrixAt(i,m)
      triangles(o,m.premultiply(o.matrixWorld),record)
    }
  }else triangles(o,o.matrixWorld,record)
})
assert.equal(count,219380)
assert.equal(grip.length,6)
assert.ok(moving.length>1000)
for(const [name,tris] of fixtures)assert.ok(tris.length,'No surfaces for '+name)
assert.ok(tiller.localToWorld(new V(0,1,0)).sub(centre).distanceTo(new V(0,1,0))<1e-8)
console.log('7500 · full-detail control ·',count,'triangles')
const conflicts=[]
function report(component,fixture,gap){
  console.log('  '+fixture.padEnd(12),'>= '+(Math.floor(gap*1e6)/1000).toFixed(3)+' mm')
  if(!(gap>1e-6))conflicts.push(component+' vs '+fixture)
}

// Sweep the complete spinning assembly, including the grip, both crescent
// end mounts and fasteners. Clip each triangle to 0.25 mm height bands.
// In each band every swept point is inside the [min radius,max radius]
// annulus, even between adjacent polygon edges and at arbitrary steering.
const dh=.00025, radii=p=>Math.hypot(p.x,p.z)
function cut(poly,y,above){
  const kept=[]
  for(let j=0;j<poly.length;j++){
    const a=poly[j],b=poly[(j+1)%poly.length]
    const first=above?a.y>=y:a.y<=y,second=above?b.y>=y:b.y<=y
    if(first)kept.push(a)
    if(first!==second)kept.push(a.clone().lerp(b,(y-a.y)/(b.y-a.y)))
  }
  return kept
}
const underside=new Box().setFromObject(tiller,true).min.y
for(const {a,b,c} of moving)for(const point of [a,b,c]){
  const p=point.clone().sub(centre)
  assert.ok(p.y>-.040+limit && p.y<.120-limit && radii(p)<.18-limit)
}
let supportFaces=0
function annuli(tris,bezel=false){
  const bands=new Map()
  for(const t of tris){
    const v=[t.a,t.b,t.c].map(p=>p.clone().sub(centre))
    if(Math.min(...v.map(p=>p.x))>.18||Math.max(...v.map(p=>p.x))<-.18)continue
    // The bearing face seats directly against the underside. Omit just
    // the horizontal contact patch. An intruding cover still fails.
    if(bezel && v.every(p=>Math.abs(p.y+centre.y-underside)<1e-7 && radii(p)<=.128)){
      supportFaces++
      continue
    }
    const lo=Math.max(-160,Math.floor(Math.min(...v.map(p=>p.y))/dh))
    const hi=Math.min(480,Math.floor(Math.max(...v.map(p=>p.y))/dh))
    for(let k=lo;k<=hi;k++){
      const poly=cut(cut(v,k*dh,true),(k+1)*dh,false)
      if(!poly.length)continue
      if(!bands.has(k))bands.set(k,{k,min:Infinity,max:0})
      const band=bands.get(k)
      let left=true,right=true,area=0
      for(let j=0;j<poly.length;j++){
        const a=poly[j],b=poly[(j+1)%poly.length]
        const x=b.x-a.x,z=b.z-a.z,cross=a.x*b.z-a.z*b.x
        if(cross>0)right=false
        if(cross<0)left=false
        area+=cross
        const f=Math.min(1,Math.max(0,-(a.x*x+a.z*z)/(x*x+z*z||1)))
        band.min=Math.min(band.min,Math.hypot(a.x+x*f,a.z+z*f))
        band.max=Math.max(band.max,radii(a))
      }
      if((left||right)&&Math.abs(area)>1e-16)band.min=0
    }
  }
  return [...bands.values()]
}
const disk=annuli(moving)
const radius=Math.max(...disk.map(b=>b.max))
assert.ok(radius>.128 && radius<.15 && disk.every(b=>b.k>-55 && b.k<375))
const spinBox=new Box(new V(centre.x-radius,centre.y+Math.min(...disk.map(b=>b.k))*dh,centre.z-radius),
  new V(centre.x+radius,centre.y+(1+Math.max(...disk.map(b=>b.k)))*dh,centre.z+radius))
checkRegion(spinBox)
console.log('Steering disc, spinner and crescent · continuous 360° sweep')
for(const [name,tris] of fixtures){
  const fixed=annuli(tris,name==='bezel')
  let gap=limit
  for(const a of disk)for(const b of fixed){
    const vertical=Math.max(0,Math.abs(a.k-b.k)-1)*dh
    if(vertical>=gap)continue
    gap=Math.min(gap,Math.hypot(vertical,Math.max(0,a.min-b.max,b.min-a.max)))
  }
  report('steering',name,gap)
}
console.log('  Flat bearing contacts omitted',supportFaces)

// Enclose the swept grip and all five carried switches. Bound each
// independent switch movement from its local pivot. For an angular joint,
// 2r sin(angle/2) bounds the travel of any point for a given angular limit.
function switchMotion(mesh){
  const a=mesh.geometry.attributes.position
  let r=0
  const v=new V()
  for(let i=0;i<a.count;i++)r=Math.max(r,v.fromBufferAttribute(a,i).applyMatrix4(mesh.matrix).length())
  switch(mesh.parent.name){
    case 'Travel': return 0
    case 'Lift': return 2*r*Math.sin(25*DEG/2)
    case 'Tilt and shift': return 2*r*Math.sin(11*DEG/2)
    case 'Horn': return .003
    case 'Extend': case 'Retract': return .0026
    default:throw new Error('Unknown grip control '+mesh.parent.name)
  }
}
// Confirm that switch pivots and strokes still match the sweep bounds.
for(const sign of [-1,1]){
  deck.reachHandle({cfg:state.cfg,operatorInput:{lift:sign,tilt:sign,side:sign,extend:sign}},true)
  const joint=name=>detail.getObjectByName(name)
  assert.ok(Math.abs(joint('Lift').rotation.z+sign*25*DEG)<1e-10)
  assert.ok(Math.abs(joint('Tilt and shift').quaternion.angleTo(new T.Quaternion())-11*DEG)<1e-10)
  assert.equal(joint('Horn').position.y,-.003)
  assert.equal(joint(sign>0?'Extend':'Retract').position.y,-.0026)
}
// Between 2° samples, the deviation of a vertex from the chord of its arc
// is at most r(1-cos(1°)). The convex bounds contain all swept triangles.
const pivot=travel.getWorldPosition(new V()),boxes=grip.map(()=>new Box())
for(let j=-10;j<=10;j++){
  deck.reachHandle({cfg:state.cfg,operatorInput:{joystick:j/10}},false)
  scene.updateMatrixWorld(true)
  assert.ok(Math.abs(travel.rotation.x+j*2*DEG)<1e-9)
  for(let i=0;i<grip.length;i++)boxes[i].expandByObject(grip[i],true)
}
for(let i=0;i<grip.length;i++){
  const box=boxes[i]
  const r=box.getSize(new V()).length()+box.getCenter(new V()).distanceTo(pivot)
  box.expandByScalar(switchMotion(grip[i])+r*(1-Math.cos(DEG)))
  checkRegion(box)
}
function gapToTriangle(box,t,limit){
  // An isotropically enlarged AABB covers a sphere of the same radius.
  // Disjoint boxes and triangles give a lower bound on Euclidean distance.
  const work=new Box()
  if(!work.copy(box).expandByScalar(limit).intersectsTriangle(t))return limit
  let lo=0,hi=limit
  for(let i=0;i<17;i++){
    const mid=(lo+hi)/2
    if(work.copy(box).expandByScalar(mid).intersectsTriangle(t))hi=mid
    else lo=mid
  }
  return lo
}
console.log('Travel grip and all carried switches · continuous −20° to +20° sweep')
for(const [name,tris] of fixtures){
  let gap=limit
  for(const box of boxes)for(const t of tris)gap=gapToTriangle(box,t,gap)
  report('handle',name,gap)
}
assert.ok(boxes.every(b=>!spinBox.intersectsBox(b)),'Overlapping steering and grip envelopes')
assert.equal(conflicts.length,0,'Check possible interference: '+conflicts.join(', '))
console.log('PASS')
