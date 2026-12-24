// A passive truck and the live truck share the same component inertia,
// but the operator has stepped off. Keep the solver data transferable:
// no Sim, fleet, mesh or battery references inside a passive body.
import {Quaternion, Matrix3, Vector3 as V} from 'three'
import {massProps, rotateTensor, up, right, forward, forkRot, face, loadBase, loadRot} from './inertia.js'
import {DT,specFor} from './spec.js'
import {mastExtension,pickerCarryExtension} from './mast.js'
import {obb,forkChords} from './geometry.js'
import {parkedShapes} from './parkedShapes.js'

const slidePart=k=>['fork','shank','carriage','load'].includes(k)
const axes=[right,up,forward]
export function parkBody(unit){
  const s=unit.sim
  const cfg={...s.cfg,operator:0}
  const props=massProps({...s,cfg})
  const axis=(s.dock||s.picker)?up.clone().applyQuaternion(forkRot(s)):up.clone()
  const b={
    rig:{cfg,picker:s.picker,h:s.h,slack:s.slack,stageProgress:s.stageProgress,
      tilt:s.tilt,reach:s.reach,shift:s.shift,mastDX:s.mastDX,mastDZ:s.mastDZ},
    cargo:s.load?{p:{...s.load},base:loadBase(s),rot:loadRot(s).toArray()}:null,
    id:unit.id, picker:s.picker, dock:s.dock, flex:s.flex, forkBase:face(s), forkRot:forkRot(s), forkRevision:0, axis, moment:new V(),
    slide:0, speed:0, initialH:s.h, initialSlack:s.slack, max:s.spec.lift-s.h,
    o:s.o,q:s.q,com:s.world(props.c),v:new V(),omega:new V(),L:new V(),inv:rotateTensor(props.inv,s.q),
    awake:!!s.lifted||!!s.parkContact||!!(s.dockBed&&s.o.x< -12)||
      [s.flex.left,s.flex.right].some(b=>b.plastic?.flowing||b.profile||Math.abs(b.contactFy||0)>5000), rest:0, angle:s.angle||0, wheels:s.wheels.map(w=>({
      x:w.x,z:w.z,radius:w.radius,width:w.width,k:w.k,damping:w.damping,steer:w.steer,
      powered:w.powered,mu:w.mu,rollingFactor:w.rollingFactor,gap:w.gap,
      normal:w.normal,surfaceX:w.surfaceX??s.o.x,surfaceZ:w.surfaceZ??s.o.z,surfaceN:w.surfaceN,
    })),
  }
  const back=s.q.clone().invert()
  const shapes=parkedShapes(s)
  if(s.picker){
    // Hulls are stored at the actual parked height, which can already
    // include float. The hydraulic position stays put until boarding.
    b.railBase=mastExtension(s)
    b.railFloor=mastExtension({...s,h:s.h-s.slack,slack:0})
    b.stages=shapes.map(a=>a.stage||0)
    b.guideSides=shapes.map(a=>a.guideSide || 0)
  }
  resizeHead(b,props)
  b.kinds=shapes.map(a=>a.kind)
  b.tines=shapes.map(a=>a.forkSide||0)
  // Store hulls in chassis space. Update all world boxes in place.
  b.shape=new Float64Array(shapes.length*15)
  shapes.forEach((a,i)=>{
    const j=i*15
    a.o.clone().sub(s.o).applyQuaternion(back).toArray(b.shape,j)
    for(let k=0;k<3;k++)a.e[k].clone().applyQuaternion(back).toArray(b.shape,j+3+3*k)
    b.shape.set(a.l,j+12)
  })
  return b
}
// Rebuild at the actual picker height as the platform moves, including
// any separation of steel or cargo. Other trucks use a fixed reference
// centre plus the slide displacement.
export function resizeHead(b,props){
  const h=b.initialH+b.slide
  const wasCarrying=b.carrying, oldBeta=b.beta
  if(b.picker){
    const carry=pickerCarryExtension(h)
    b.carrying=carry>b.railFloor
    b.railTravel=Math.max(b.railFloor,carry)-b.railBase
  }
  const prior=wasCarrying!=null&&wasCarrying!==b.carrying?b.moment.clone():null
  const {mass,c,inv,parts}=props??massProps({...b.rig,dock:b.dock,spec:specFor(b.rig.cfg),
    flex:b.flex,load:b.cargo?.p,h:b.picker?h:b.initialH,
    slack:b.picker?Math.max(0,b.initialSlack+b.slide):b.initialSlack})
  b.mass=mass
  b.im=1/mass
  b.localInv=inv
  b.c=c
  let head=0,swept=0
  b.moment.set(0,0,0)
  // The middle stage climbs half as fast as the inner one. Its
  // contribution to supported weight scales with speed ratio, while
  // its kinetic energy scales with the square of that ratio.
  for(const p of parts){
    let rate=+['Carriage','Forks','Pallet','Extensions','Gripper'].includes(p.name)
    if(b.carrying&&p.name==='Middle mast')rate=.5
    if(b.carrying&&p.name==='Inner mast')rate=1
    if(!rate)continue
    head+=p.m*rate
    swept+=p.m*rate*rate
    b.moment.addScaledVector(p.pos.clone().sub(c).cross(b.axis),p.m*rate)
  }
  b.beta=head/mass
  const spin=b.moment.clone().applyMatrix3(inv)
  b.reduced=(swept===head?head*(1-b.beta):swept-head*b.beta)-b.moment.dot(spin)
  if(prior){
    // Inelastic stop. Project the old motion onto the new guide at
    // fixed total momentum instead of giving both rails free speed.
    const common=mass*(Math.min(oldBeta,b.beta)-oldBeta*b.beta)
    b.speed*=(common-prior.dot(spin))/b.reduced
  }
}
export function centreOffset(b){
  const c=b.c.clone()
  if(!b.picker)c.addScaledVector(b.axis,b.slide*b.beta)
  return c.applyQuaternion(b.q)
}
// Chassis-space blade chords use the original guide origin. The pose
// function adds carriage float later, exactly once.
export function refreshForks(b){
  const out=[]
  const box=(pos,w,h,d,kind,q)=>out.push(obb(pos,q,w,h,d,kind))
  for(const side of [-1,1])forkChords(b.flex,b.dock,side,b.forkRot,b.forkBase,b.forkRot,box,out)
  for(let i=0,k=0;i<b.tines.length;i++)if(b.tines[i]){
    const j=i*15,a=out[k++]
    a.o.toArray(b.shape,j)
    for(let m=0;m<3;m++)a.e[m].toArray(b.shape,j+3+3*m)
    b.shape.set(a.l,j+12)
    b.boxes[i].l=[...a.l]
  }
  b.forkRevision++
}
function pose(b){
  b.minX=b.minZ=Infinity
  b.maxX=b.maxY=b.maxZ=-Infinity
  for(let i=0;i<b.boxes.length;i++){
    const a=b.boxes[i], j=i*15
    a.o.fromArray(b.shape,j)
    if(a.stage){
      a.head=b.carrying?a.stage:0
      a.o.addScaledVector(b.axis,b.railTravel*a.stage)
    }else if(a.head)a.o.addScaledVector(b.axis,b.slide)
    a.o.applyQuaternion(b.q).add(b.o)
    for(let k=0;k<3;k++)a.e[k].fromArray(b.shape,j+3+3*k).applyQuaternion(b.q)
    a.a=a.radius(axes[0]); a.b=a.radius(axes[1]); a.c=a.radius(axes[2])
    b.minX=Math.min(b.minX,a.o.x-a.a); b.maxX=Math.max(b.maxX,a.o.x+a.a)
    b.maxY=Math.max(b.maxY,a.o.y+a.b)
    b.minZ=Math.min(b.minZ,a.o.z-a.c); b.maxZ=Math.max(b.maxZ,a.o.z+a.c)
  }
}
export function installBodies(s,bodies,base){
  s.parkBodies=bodies
  s.parked=[]
  for(const [i,b] of bodies.entries()){
    if(!b.boxes)b.boxes=b.kinds.map((kind,k)=>{
      const j=k*15+12
      const a=obb(new V(),new Quaternion(),2*b.shape[j],2*b.shape[j+1],2*b.shape[j+2],'parked truck')
      a.parked=b.id
      a.component=kind
      a.passiveSide=b.tines[k]
      if(b.picker){
        a.stage=b.stages[k]
        if(b.guideSides?.[k]){a.pocketPart='clamp'; a.guideSide=b.guideSides[k]}
      }
      a.head=slidePart(kind)
      if(kind==='fork'||kind==='leg')a.pocketPart=kind
      return a
    })
    for(const a of b.boxes)a.parkIndex=i
    pose(b)
    s.parked.push(...b.boxes)
  }
  s.fixed=s.parked.concat(base)
  s.parkedWheels=s.dockBed?bodies.flatMap(b=>b.wheels):[]
}
export function packBodies(s){
  return s.parkBodies?.map(({boxes,...b})=>b)
}
export function unpackBodies(raw){
  return raw.map(d=>{
    const b={...d,wheels:d.wheels.map(w=>({...w}))}
    for(const k of ['com','c','v','L','o','omega','moment','axis'])b[k]=new V().copy(d[k])
    b.forkBase=new V().copy(d.forkBase)
    b.forkRot=new Quaternion(d.forkRot._x,d.forkRot._y,d.forkRot._z,d.forkRot._w)
    // Parked contacts mutate station data, too. Isolate each prediction.
    b.shape=d.shape.slice()
    b.kinds=d.kinds.slice()
    b.tines=d.tines.slice()
    if(d.stages)b.stages=d.stages.slice()
    if(d.cargo)b.cargo=structuredClone(d.cargo)
    b.flex=structuredClone(d.flex)
    b.q=new Quaternion(d.q._x,d.q._y,d.q._z,d.q._w)
    for(const k of ['localInv','inv'])b[k]=new Matrix3().fromArray(d[k].elements)
    return b
  })
}
export function wakeParked(s,box){
  const b=s.parkBodies[box.parkIndex]
  b.awake=true
  return b
}
// Passive carriage motion has one degree of freedom along the guides.
// Project it at fixed total linear and angular momentum. The chain can
// slacken as the low forks meet the ground, but cannot push them down.
export function passiveGuide(b){
  const axis=b.axis.clone().applyQuaternion(b.q)
  const spin=b.moment.clone().applyQuaternion(b.q).applyMatrix3(b.inv)
  return {axis,spin,free:b.speed,speed:b.speed,inv:1/b.reduced,beta:b.beta,
    low:-(b.initialSlack+b.slide)/DT, high:(b.max-b.slide)/DT}
}
export function bindPassive(c,g,onHead,second=false){
  for(const r of [c.normal,c.t,c.u]){
    const coeff=(second?-1:1)*(((onHead||0)-g.beta)*r.n.dot(g.axis)-(second?r.tb:r.ta).dot(g.spin))
    r.k=1/(1/r.k+coeff*coeff*g.inv)
    if(second){r.passiveB=g; r.pb=coeff}
    else {r.passiveA=g; r.pa=coeff}
  }
}
export function moveGuide(g,impulse){
  g.free+=impulse*g.inv
  g.speed=Math.min(g.high,Math.max(g.low,g.free))
}
export function advanceBody(b,g){
  b.slide+=g.speed*DT
  b.speed=g.speed
  b.com.addScaledVector(b.v,DT)
  b.omega.copy(b.L).applyMatrix3(b.inv).addScaledVector(g.spin,-b.speed)
  const speed=b.omega.length()
  if(speed>1e-12)b.q.premultiply(new Quaternion().setFromAxisAngle(b.omega.clone().divideScalar(speed),speed*DT)).normalize()
  if(b.picker&&b.speed)resizeHead(b)
  b.inv=rotateTensor(b.localInv,b.q)
  b.omega.copy(b.L).addScaledVector(b.moment.clone().applyQuaternion(b.q),-b.speed).applyMatrix3(b.inv)
  b.o.copy(b.com).sub(centreOffset(b))
  b.angle=Math.acos(Math.max(-1,Math.min(1,1-2*(b.q.x*b.q.x+b.q.z*b.q.z))))*180/Math.PI
  pose(b)
}
