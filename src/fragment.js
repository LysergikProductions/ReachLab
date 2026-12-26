// A fork becomes a separate body in the common impulse solve. All distances
// are in m. Local +Y is up from the nominal upper surface, -Z toward the toe.
import {Vector3 as V, Quaternion, Matrix3} from 'three'
import {truck, dockTruck, DT, G} from './spec.js'
import {sleeve, sleeveHeight, sleeveWidth} from './sleeves.js'
import {width, thickness, drop, sideBend, shortening, tangent, taper} from './flex.js'
import {carriageVelocity, face, forkRot, mastOmega, rotateTensor} from './inertia.js'
import {fragmentMass, sleeveArea} from './fragmentMass.js'
import {obb, broad, overlap, manifold, floorPoints, fixedNear, stockShapes} from './geometry.js'
import {floorTerrain, floorVelocity, bedShare} from './dockSurface.js'
import {seatGoal} from './hoist.js'
import {patch, wake} from './stock.js'
import {wakeParked} from './parkedBody.js'
import {engage} from './pushback.js'

const cross=(a,b)=>new V().crossVectors(a,b)
const top=(b,u)=>new V(sideBend(b,u),-drop(b,u),-u+shortening(b,u))
const X=new V(1,0,0), Y=new V(0,1,0)
const diagonal=(x,y,z)=>new Matrix3().set(x,0,0,0,y,0,0,0,z)

// Build chord boxes along the current material profile. The tapered
// core and extension have separate masses but move as one rigid body.
// The chord boxes also supply the centroid and the full inertia tensor.
function material(b,parts){
  const spec=b.dock?dockTruck:truck
  const lengths=[.1,.2,.35,.5,taper,.74,.81,.88,.95,1.01,1.04,1.059,truck.forkLength]
  if(b.extended)lengths.push(1.15,sleeve.taper,1.30,1.37,1.44,1.475,1.49,sleeve.length)
  let start=b.plastic.fracture.at, core=0, shell=0
  const shape=[]
  for(const end of lengths){
    if(end<=start)continue
    const p=top(b,start), r=top(b,end), d=r.clone().sub(p)
    const u=(start+end)*.5, du=end-start
    const h=b.extended?sleeveHeight(u):thickness(u,spec.blade)
    const w=b.extended?sleeveWidth(u):width(u)
    const q=new Quaternion().setFromAxisAngle(Y,-Math.atan2(d.x,-d.z))
      .multiply(new Quaternion().setFromAxisAngle(X,Math.atan2(d.y,Math.hypot(d.x,d.z))))
    const o=p.lerp(r,.5).add(new V(0,-h/2,0).applyQuaternion(q))
    const c=u<truck.forkLength?width(u)*thickness(u,spec.blade)*du:0
    const e=b.extended?sleeveArea(u)*du:0
    core+=c
    shell+=e
    shape.push({o,q,w,h,d:d.length(),c,e})
    start=end
  }
  const centre=new V()
  for(const box of shape){
    box.m=(core?box.c*parts.core/core:0)+(shell?box.e*parts.shell/shell:0)
    centre.addScaledVector(box.o,box.m/parts.mass)
  }
  const I=diagonal(0,0,0)
  let radius=0
  for(const {o,q,w,h,d,m} of shape){
    o.sub(centre)
    radius=Math.max(radius,o.length()+.5*Math.hypot(w,h,d))
    const local=diagonal(h*h+d*d,w*w+d*d,w*w+h*h).multiplyScalar(m/12)
    const tensor=rotateTensor(local,q).elements
    const r=o.toArray()
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)
      I.elements[3*i+j]+=tensor[3*i+j]+m*((i===j?o.lengthSq():0)-r[i]*r[j])
  }
  return {centre,shape,radius,I}
}

export function makeFragment(s,side,parked=false){
  const b=side<0?s.flex.left:s.flex.right
  const blade=structuredClone(b), parts=fragmentMass(b)
  if(!(parts.mass>0))throw new RangeError('Cannot detach a zero-length fork fragment')
  // Release recoverable strain while preserving the loaded centroid
  // and direction of the cut-to-toe chord. The elastic energy dissipates
  // locally. The permanent bend stays with the separated steel.
  const length=b.extended?sleeve.length:truck.forkLength
  const chord=profile=>top(profile,length).sub(top(profile,parts.at)).normalize()
  const loaded=material(b,parts).centre
  blade.force=blade.rate=blade.armN=0
  blade.profile=null
  for(const k of ['contactX','contactY','contactZ','contactDX','contactDY'])blade[k]=null
  blade.contactFx=blade.contactFy=blade.contactFz=blade.contactMx=0
  blade.contactLoads=null
  blade.tip=drop(blade,length)
  blade.angle=-Math.atan(tangent(blade,length))
  const {centre,shape,radius,I}=material(blade,parts)
  const frame=s.q.clone().multiply(parked?s.forkRot:forkRot(s))
  const q=frame.clone().multiply(new Quaternion().setFromUnitVectors(chord(blade),chord(b)))
  const base=parked ? s.forkBase.clone().addScaledVector(s.axis,s.slide).applyQuaternion(s.q).add(s.o) : s.world(face(s))
  const offset=loaded.addScaledVector(X,side*(s.flex.offset??truck.forkOffset)).applyQuaternion(frame)
  const o=base.add(offset)
  // Inherit the velocity at the cut body's mass centre, including motion
  // around the mast pivot. No arbitrary launch impulse at separation.
  const v=s.v.clone().add(cross(s.omega,o.clone().sub(s.com)))
  const omega=s.omega.clone()
  if(parked){
    v.addScaledVector(s.axis.clone().applyQuaternion(s.q),s.speed*(1-s.beta))
  }else{
    v.add(carriageVelocity(s).applyQuaternion(s.q))
    const spin=mastOmega(s)
    if(spin){
      spin.applyQuaternion(s.q)
      v.add(cross(spin,offset))
      omega.add(spin)
    }
  }
  const L=omega.clone().applyMatrix3(rotateTensor(I,q))
  const localInv=I.invert()
  return {blade,side,centre,shape,radius,...parts,im:1/parts.mass,o,com:o,q,v,L,omega,
    localInv,inv:rotateTensor(localInv,q),prepared:false,sleep:false,quiet:0,hitAt:-Infinity,hitJoules:0}
}

const vector=p=>new V(p.x,p.y,p.z)
const quat=q=>new Quaternion(q._x,q._y,q._z,q._w)
export function unpackFragments(raw=[]){
  return raw.map(r=>{
    const o=vector(r.o),q=quat(r.q),localInv=new Matrix3().fromArray(r.localInv.elements)
    const shape=r.shape.map(b=>({...b,o:vector(b.o),q:quat(b.q)}))
    return {...r,shape,blade:structuredClone(r.blade),centre:vector(r.centre),o,com:o,q,
      v:vector(r.v),omega:vector(r.omega),L:vector(r.L),localInv,inv:rotateTensor(localInv,q)}
  })
}

// Keep derivative collision data out of postMessage snapshots.
const hulls=new WeakMap()
export function fragmentHulls(f){
  const old=hulls.get(f)
  if(old&&old.o.equals(f.o)&&old.q.equals(f.q))return old.boxes
  const boxes=f.shape.map(({o,q,w,h,d})=>{
    const a=obb(o.clone().applyQuaternion(f.q).add(f.o),f.q.clone().multiply(q),w,h,d,'fragment')
    a.pocketPart='fork'
    return a
  })
  hulls.set(f,{o:f.o.clone(),q:f.q.clone(),boxes})
  return boxes
}

const skin=.0025
const reach=f=>skin+DT*(f.v.length()+f.omega.length()*f.radius)
function register(rows,c,f,g=null){
  c.steel=true
  c.fragment=f
  c.otherFragment=g
  const r=c.normal
  c.closing=(c.bv?c.bv.dot(r.n)+c.bw.dot(r.tb):-G*DT*r.n.y)
    -c.av.dot(r.n)-c.aw.dot(r.ta)-r.shell-(c.relative?.dot(r.n)||0)
  rows.push(c)
}
function contacts(a,b,pad,add){
  const h=overlap(a,b,pad)
  if(h)for(const p of manifold(a,b,h,pad))add(p)
}

function activeRows(s,f,boxes,rows,hulls,pad,rel){
  const spin=mastOmega(s)?.applyQuaternion(s.q)
  pad+=DT*(s.v.length()+s.omega.length()*(s.com.distanceTo(f.o)+f.radius))
  for(const a of hulls){
    if(Math.abs(f.o.x-a.o.x)>f.radius+a.a+pad||Math.abs(f.o.z-a.o.z)>f.radius+a.c+pad)continue
    const moving=a.kind==='fork'||a.kind==='carriage'||a.kind==='load'
    let dv
    for(const box of boxes)contacts(a,box,pad,h=>{
      dv??=rel(a)
      const vel=spin&&moving?dv.clone().add(cross(spin,h.point.clone().sub(a.o))):dv
      const c=patch(s,f,h,.32,vel)
      c.kind=a.kind
      c.side=a.forkSide
      c.relative=vel
      c.normal.goal=seatGoal(h.depth,vel.dot(h.n))
      if(!s.tip&&moving&&a.kind!=='load'&&h.n.y>.6)c.under=true
      register(rows,c,f)
    })
  }
}
function environment(s,f,boxes,rows,pad){
  for(const b of fixedNear(s,f.o.x,f.o.z,f.radius+pad,f.radius+pad,f.o.y+f.radius+pad)){
    if(f.sleep&&!b.parked)continue
    for(const box of boxes)contacts(box,b,pad,h=>{
      const c=patch(f,b.parked?wakeParked(s,b):null,h,.33)
      if(b.parked){c.headB=b.head; c.forkB=b.passiveSide}
      if(b.sprung){
        c.cargoX=h.point.x; c.cargoZ=b.bedCentre??h.point.z
        c.normal.goal+=floorVelocity(s,c.cargoX,c.cargoZ)*h.n.y
      }
      register(rows,c,f)
    })
  }
  for(const b of s.stock){
    if(Math.abs(b.o.x-f.o.x)>b.a+f.radius+pad||Math.abs(b.o.z-f.o.z)>b.c+f.radius+pad)continue
    const gap=pad+DT*(b.body?.v.length()||0)
    for(const box of boxes)if(broad(box,b,gap))for(const part of stockShapes(box,b))
      contacts(box,part,gap,h=>register(rows,patch(f,wake(s,b),h,.32),f))
  }
  for(const cart of s.push||[]){
    if(cart.o.distanceToSquared(f.o)>(f.radius+1+pad)**2)continue
    for(const box of boxes)for(const member of cart.boxes)contacts(box,member,pad,h=>{
      const c=patch(f,engage(s,cart),h,.29)
      c.cart=member.cart
      register(rows,c,f)
    })
  }
}
function ground(s,f,boxes,rows,pad){
  for(const b of boxes)for(const point of floorPoints(b,s,pad)){
    const n=new V(),depth=(floorTerrain(s,point.x,point.z,n)-point.y)*n.y
    if(depth< -pad)continue
    const c=patch(f,null,{point,n,depth},.43)
    c.floor=true
    if(bedShare(s,point.x,point.z)){
      c.cargoX=point.x; c.cargoZ=point.z
      c.normal.goal+=floorVelocity(s,point.x,point.z)*n.y
    }
    register(rows,c,f)
  }
}

// Keep the ordinary fast path for trucks on the other side of the building.
// Include the projection of a tipped tall mast in the conservative radius.
export function nearFragments(s){
  if(!s.fragments?.length)return false
  const range=6+2*Math.hypot(s.q.x,s.q.z)*(s.spec.lift+2)
  return s.fragments.some(f=>Math.hypot(f.o.x-s.o.x,f.o.z-s.o.z)<=range+f.radius+reach(f))
}
export function fragmentRows(s,rows,hulls=[],rel=()=>new V()){
  const list=s.fragments
  if(!list?.length)return
  if(!hulls.length&&!s.awake.size&&!s.pushMoving&&!s.parkBodies?.some(b=>b.awake)&&list.every(f=>f.sleep))return
  const patches=[]
  for(const f of list){
    f.inv=rotateTensor(f.localInv,f.q)
    f.omega.copy(f.L).applyMatrix3(f.inv)
  }
  for(const [i,f] of list.entries()){
    const pad=reach(f),boxes=fragmentHulls(f)
    if(hulls.length)activeRows(s,f,boxes,patches,hulls,pad,rel)
    environment(s,f,boxes,patches,pad)
    for(let j=0;j<i;j++){
      const g=list[j],gap=pad+reach(g)
      if(f.o.distanceToSquared(g.o)>(f.radius+g.radius+gap)**2)continue
      for(const b of boxes)for(const a of fragmentHulls(g))
        contacts(b,a,gap,h=>register(patches,patch(f,g,h,.29),f,g))
    }
  }
  for(const p of patches){
    p.fragment.sleep=false
    if(p.otherFragment)p.otherFragment.sleep=false
  }
  for(const f of list)if(!f.sleep){
    f.prepared=true
    f.v.y-=DT*G
    ground(s,f,fragmentHulls(f),patches,reach(f))
  }
  rows.push(...patches)
}

// Integrate free rotation in the centre-of-mass frame. The intermediate
// angular velocity uses the same world angular momentum at the half pose.
// Resolving fast spins in smaller increments limits drift of a slender rod.
function spinBody(f) {
  const rate=f.omega.length()
  if(rate<1e-11)return
  const n=Math.min(60,Math.max(1,Math.ceil(rate*DT/.08)))
  const delta=new Quaternion()
  const step=(q,w,h)=>{
    const speed=w.length()
    if(speed>1e-11)q.premultiply(delta.setFromAxisAngle(w.clone().divideScalar(speed),speed*h)).normalize()
  }
  for(let i=0;i<n;i++){
    const mid=f.q.clone()
    step(mid,f.omega,DT/(2*n))
    step(f.q,f.L.clone().applyMatrix3(rotateTensor(f.localInv,mid)),DT/n)
    f.inv=rotateTensor(f.localInv,f.q)
    f.omega.copy(f.L).applyMatrix3(f.inv)
  }
}

export function advanceFragments(s,rows){
  for(const f of s.fragments||[]){
    // A fracture in this tick's post-solve phase starts free integration
    // next tick, when its new body can participate in contact resolution.
    if(!f.prepared)continue
    f.prepared=false
    let quiet=true,floor=false,impact=0
    for(const c of rows)if(c.fragment===f||c.otherFragment===f){
      if(!c.floor||c.cargoX!=null)quiet=false
      if(c.floor&&c.normal.p>0)floor=true
      impact+=.5*c.normal.p*Math.max(0,c.closing)
    }
    if(impact>1&&s.clock-f.hitAt>.12){
      f.hitAt=s.clock
      f.hitJoules=impact
    }
    f.o.addScaledVector(f.v,DT)
    spinBody(f)
    s.motion++
    // The residual impulse error of a multi-point resting patch scales
    // with this tick's gravity increment. Scale the sleep test with it
    // too, especially for a long blade that comes to rest on its edge.
    const still=.037*G*DT
    f.quiet=quiet&&floor&&f.v.lengthSq()<still**2&&f.omega.lengthSq()<(2*still)**2?f.quiet+DT:0
    if(f.quiet>.35){
      f.sleep=true
      f.v.set(0,0,0)
      f.L.set(0,0,0)
      f.omega.set(0,0,0)
    }
  }
}
