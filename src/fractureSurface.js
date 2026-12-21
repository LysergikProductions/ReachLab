// A visible crack shares the section used by the material solver. Its depth
// and starting face come from the governing flaw. Opening width, roughness
// and colours are illustrative, with the same grain on both fracture faces.
import * as T from 'three'
import { truck } from './spec.js'
import { sleeve } from './sleeves.js'

const steps = [14,2,7,2,14,2,7,2]
const around = steps.reduce((a,b)=>a+b,0)
const mid = (a,b) => a.clone().lerp(b,.5)
const grain = n => {
  const a = Math.sin(n*317.27+21.36)*15327.13
  return a-Math.floor(a)
}
function faceDepth(ring,face) {
  const j = ({top:0,right:2,bottom:4,left:6})[face] ?? 0
  const a = mid(ring[j],ring[j+1]), k = (j+4)%8
  const v = mid(ring[k],ring[k+1]).sub(a)
  v.divideScalar(v.lengthSq()||1)
  return ring.map(p=>Math.max(0,Math.min(1,p.clone().sub(a).dot(v))))
}

// Trace the crack over each chamfer as well as the flat faces. Limit the
// two flanks at the current crack front. Interpolating nearby sections keeps
// the ribbon on the heel radius and follows elastic and permanent bending.
function opening(section, ring, f, depths, triangle) {
  const span = Math.max(.00001,Math.min(.004,.8*f.at))
  const lo = section(f.at-span), hi = section(f.at+span)
  const depth = f.crack
  const scale = .00042+.00165*Math.sqrt(depth)
  const colours = [0xb4bec3,0x0e1317,0x596269]
  let n=0
  for(let i=0;i<8;i++){
    const j=(i+1)%8, a=depths[i], b=depths[j], delta=b-a
    let last
    const start = b<a && depth<a ? (depth-a)/delta : 0
    const stop = a<b && depth<b ? (depth-a)/delta : 1
    for(let s=0;s<=steps[i] && Math.min(a,b)<depth;s++){
      const u = start+(stop-start)*s/steps[i]
      const k = (n+s)%around
      const w = scale*(.72+.47*grain(k))*Math.sqrt(Math.max(0,1-(a+delta*u)/depth))
      const offset = .00135*(grain(k+100)-.5)
      const l = lo[i].clone().lerp(lo[j],u), r = hi[i].clone().lerp(hi[j],u)
      const p = ring[i].clone().lerp(ring[j],u)
      const next = [-1.36,-1,1,1.36].map(x=>{
        const v=(offset+w*x)/span
        return p.clone().lerp(v<0 ? l : r,Math.min(1,Math.abs(v)))
      })
      if(last)for(let m=0;m<3;m++){
        triangle(last[m],next[m],next[m+1],colours[m])
        triangle(last[m],next[m+1],last[m+1],colours[m])
      }
      last=next
    }
    n+=steps[i]
  }
}

// Beyond the core's nose, a severed sleeve reveals a hollow channel.
// The walls match the 9 mm sides and 5 mm skins used for section inertia.
function bore(ring) {
  const x=mid(ring[2],ring[3]).sub(mid(ring[6],ring[7]))
  const y=mid(ring[0],ring[1]).sub(mid(ring[4],ring[5]))
  const c=mid(mid(ring[0],ring[1]),mid(ring[4],ring[5]))
  const w=x.length(),h=y.length()
  x.normalize()
  y.normalize()
  return ring.map(p=>{
    const r=p.clone().sub(c)
    return p.clone().addScaledVector(x,-.018*r.dot(x)/w).addScaledVector(y,-.010*r.dot(y)/h)
  })
}

// Fan the rim into rough facets. The outermost points land exactly on
// the forged skin. Darker regions represent the earlier crack and lighter
// torn steel marks the final separation of the remaining ligament.
function cutFace(ring, f, depths, triangle, inner) {
  const end=inner ? inner.back : ring
  const pivot=mid(mid(end[0],end[1]),mid(end[4],end[5]))
  const out = ring[1].clone().sub(ring[0]).cross(ring[5].clone().sub(ring[0])).normalize()
  const front = f.depthMM ? (f.criticalDepthMM||0)/f.depthMM : 0
  let n=0
  for(let i=0;i<8;i++){
    const j=(i+1)%8
    let last
    for(let s=0;s<=steps[i];s++){
      const u=s/steps[i], h=(n+s)%around, p=ring[i].clone().lerp(ring[j],u)
      const d=depths[i]+(depths[j]-depths[i])*u
      const row=[p]
      const layers=inner?3:5
      const target=inner?inner.rim[i].clone().lerp(inner.rim[j],u):pivot
      for(let r=1;r<layers;r++){
        const k=h+around*r
        const t=(r+.43*(grain(k)-.5))/layers
        row.push(p.clone().lerp(target,t).addScaledVector(out,.0014*(grain(500+k)-.5)))
      }
      if(inner)row.push(target,inner.back[i].clone().lerp(inner.back[j],u))
      row.push(pivot)
      if(last)for(let k=0;k<5;k++){
        if(inner && k>=3){
          // Inner wall and recessed dark terminus. Only a short reveal is
          // needed to shade the cavity when looking along the blade axis.
          triangle(last[k],row[k],row[k+1],k===3?0x26323c:0x0c1217)
          if(k===3)triangle(last[k],row[k+1],last[k+1],0x26323c)
          continue
        }
        const old=d+(.5-d)*(k+.5)/5 < front
        const t=grain(h*7+k+23)
        const light=old ? 0x727e88 : k===0 ? 0xe8eff3 : 0xb1bec9
        const dark=old ? 0x455059 : k===0 ? 0xa2b0b9 : 0x8b98a4
        triangle(last[k],row[k],row[k+1],t<.42 ? dark : light)
        if(k<4)triangle(last[k],row[k+1],last[k+1],t<.65 ? dark : light)
      }
      last=row
    }
    n+=steps[i]
  }
}

function newSurface() {
  const g=new T.BufferGeometry()
  // Each interval around the rim contributes at most nine triangles.
  for(const key of ['position','color']){
    const data=new T.Float32BufferAttribute(around*9*9,3)
    g.setAttribute(key,data.setUsage(T.DynamicDrawUsage))
  }
  const m=new T.Mesh(g,new T.MeshStandardMaterial({
    vertexColors:true, side:T.DoubleSide, roughness:.72, metalness:.24,
    polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2
  }))
  m.receiveShadow=true
  return m
}

const details=new WeakMap()
export function showFracture(mesh,blade,detached=false) {
  const f=blade.plastic?.fracture
  let detail=details.get(mesh)
  if(!f?.broken && !(f?.crack>0)){
    if(detail)detail.visible=false
    return
  }
  if(!detail){
    detail=newSurface()
    details.set(mesh,detail)
    mesh.add(detail)
  }
  detail.visible=true
  const revision=mesh.geometry.attributes.position.version
  const prev=detail.userData
  if(prev.parentGeometry===mesh.geometry.id && revision===prev.revision && prev.crack===f.crack &&
      prev.at===f.at && prev.face===f.face && prev.broken===f.broken)return
  Object.assign(prev,{parentGeometry:mesh.geometry.id,revision,at:f.at,face:f.face,crack:f.crack,broken:f.broken})
  const section=mesh.geometry.userData.section, ring=section(f.at)
  const depth=faceDepth(ring,f.face)
  const g=detail.geometry, {position,color}=g.attributes, tone=new T.Color()
  let i=0
  function vertex(p){
    position.setXYZ(i,p.x,p.y,p.z)
    color.setXYZ(i++,tone.r,tone.g,tone.b)
  }
  function triangle(a,b,c,hex){
    tone.setHex(hex)
    vertex(a)
    vertex(detached?c:b)
    vertex(detached?b:c)
  }
  detail.castShadow=!!f.broken
  if(f.broken){
    detail.name='Exposed fracture surface'
    let inner
    if(blade.extended && f.at>truck.forkLength){
      const back=detached ? Math.min(f.at+.04,sleeve.length) : Math.max(f.at-.04,truck.forkLength)
      inner={rim:bore(ring),back:bore(section(back))}
    }
    cutFace(ring,f,depth,triangle,inner)
  } else {
    detail.name='Surface crack'
    opening(section,ring,f,depth,triangle)
  }
  g.setDrawRange(0,i)
  // Keep cached, unused triangles out of bounds and picking calculations.
  const p=ring[0]
  for(;i<position.count;i++)position.setXYZ(i,p.x,p.y,p.z)
  position.needsUpdate=color.needsUpdate=true
  g.computeVertexNormals()
  g.computeBoundingBox()
  g.computeBoundingSphere()
}
