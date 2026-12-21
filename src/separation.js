// One topological change per failed blade. Do this after integrating all
// contacts for the current tick, before building the next set of rows.
import {Vector3 as V} from 'three'
import {massProps, rotateTensor} from './inertia.js'
import {makeFragment} from './fragment.js'
import {palletBox, poseStock} from './geometry.js'
import {wake} from './stock.js'
import {specFor} from './spec.js'
import {resizeHead} from './parkedBody.js'

function dropParkedLoad(s,b){
  // A parked load normally travels with the carriage. Switch to a loose
  // pallet at exactly that pose and let the surviving steel catch it.
  const {p,base,rot}=b.cargo
  const pos=new V().copy(base).addScaledVector(b.axis,b.slide).applyQuaternion(b.q).add(b.o)
  const box=palletBox({...p,settle:null,dx:0,dz:0,az:0,x:pos.x,y:pos.y,z:pos.z,yaw:0})
  box.q.fromArray(rot).premultiply(b.q)
  const a=wake(s,box,new V())
  a.omega.copy(b.omega)
  a.L.copy(a.omega).applyMatrix3(a.inv.clone().invert())
  a.v.copy(b.v).add(new V().crossVectors(b.omega,a.com.clone().sub(b.com)))
    .addScaledVector(b.axis.clone().applyQuaternion(b.q),b.speed*(1-b.beta))
  a.lastV=a.v.clone()
  a.filteredAccel=new V()
  poseStock(box)
  s.stock.push(box)
  s.revision++
  if(p.chepId)s.parkedChepLots=s.parkedChepLots?.filter(id=>id!==p.chepId)
  if(p.mixedLot)s.parkedMixedLots=s.parkedMixedLots?.filter(id=>id!==p.mixedLot)
  if(p.lot)s.parkedLots=s.parkedLots?.filter(id=>id!==p.lot)
  // Keep the chassis-space and world-space hull lists in lockstep.
  const keep=h=>h.parked!==b.id||h.component!=='load'
  s.parked=s.parked.filter(keep)
  s.fixed=s.fixed.filter(keep)
  for(let i=b.kinds.length-1;i>=0;i--)if(b.kinds[i]==='load'){
    b.boxes.splice(i,1)
    b.tines.splice(i,1)
    b.kinds.splice(i,1)
    b.shape.copyWithin(i*15,(i+1)*15)
    b.shape=b.shape.slice(0,-15)
  }
  b.cargo=null
  b.dropped=true
  for(const blade of [b.flex.left,b.flex.right]){
    blade.force=blade.armN=0
    blade.profile=null
  }
  return {o:a.com,v:a.v,L:a.L,mass:p.mass}
}

function detach(s,b){
  const l=b.flex.left.plastic?.fracture, r=b.flex.right.plastic?.fracture
  if((!l?.broken||l.released)&&(!r?.broken||r.released))return
  const passive=b!==s
  const pieces=[]
  for(const side of [-1,1]){
    const blade=side<0?b.flex.left:b.flex.right
    const d=blade.plastic?.fracture
    if(!d?.broken||d.released)continue
    const f=makeFragment(b,side,passive)
    f.brokeAt=s.clock
    f.side=side
    d.released=true
    s.fragments.push(f)
    pieces.push(f)
    s.note((passive?b.id+' · ':'')+(side<0?'Left':'Right')+' fork broke · '+Math.round(d.at*1000)+' mm from heel')
    s.motion++
  }
  const previous=b.com.clone()
  const momentum=b.v.clone().multiplyScalar(passive?b.mass:b.mass.mass)
  if(passive){
    if(b.cargo)pieces.push(dropParkedLoad(s,b))
    const rig={...b.rig,dock:b.dock,spec:specFor(b.rig.cfg),flex:b.flex}
    const props=massProps(rig)
    resizeHead(b,props)
    b.com.copy(b.c).addScaledVector(b.axis,b.slide*b.beta).applyQuaternion(b.q).add(b.o)
    b.inv=rotateTensor(b.localInv,b.q)
    b.awake=true
    b.rest=0
  }else{
    // Keep part ordering, and never differentiate the discontinuous
    // change of mass centre as if it were a cylinder moving for one tick.
    b.mass=massProps(b)
    b.com=b.world(b.mass.c)
    b.im=1/b.mass.mass
    b.inv=rotateTensor(b.mass.inv,b.q)
    b.flexUpdated=true
    if(b.load)b.unseat=true
  }
  // Remove spin and orbital angular momentum about the old centre, then
  // re-reference the remainder to the new centre. Even a simultaneous
  // two-blade break is one split, with no scripted kick or pallet drop.
  for(const p of pieces){
    momentum.addScaledVector(p.v,-p.mass)
    b.L.sub(p.L).addScaledVector(p.o.clone().sub(previous).cross(p.v),-p.mass)
  }
  b.L.sub(b.com.clone().sub(previous).cross(momentum))
  b.v.copy(momentum).multiplyScalar(b.im)
  b.omega.copy(b.L)
  if(passive)b.omega.addScaledVector(b.moment.clone().applyQuaternion(b.q),-b.speed)
  else b.lastV.copy(b.v)
  b.omega.applyMatrix3(b.inv)
}
export function separateBlades(s,active=true){
  if(active)detach(s,s)
  if(s.parkBodies)for(const b of s.parkBodies)if(b.awake)detach(s,b)
}
