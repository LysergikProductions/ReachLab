// Order picker controls and case transfer. SI units throughout.
// Order picking is an explicit operator action during a stopped, tethered
// dwell. The rack pallet and the collection pallet are normal stock bodies.
import { Vector3 as V } from 'three'
import { clamp, pickerTruck as P } from './spec.js'
import { face, forkRot, massProps } from './inertia.js'
import { isBlockPallet } from './palletDims.js'
import { palletBox, inPocket, nearby, overlap, truckBoxes } from './geometry.js'

export const orderLines=[
  [1,1,'A01 · 02','Cobalt',14,0x216691],
  [1,2,'A01 · 03','Ochre',12,0xd68432],
  [2,2,'A02 · 03','Juniper',18,0x32725e],
  [2,3,'A02 · 04','Copper',10,0xb4513e],
  [3,4,'A03 · 05','Slate',16,0x38516b],
  [3,1,'A03 · 02','Saffron',8,0xfaad30],
].map(([bay,level,bin,sku,kg,colour],i)=>({
  x:17.4+2.9*(bay-1), y:level*1.72,z:-12.7,bin,sku,kg,colour,
  uid:'source-'+i,slotX:i%2?.232:-.232,slotZ:.38-.38*Math.floor(i/2)
}))

export function configurePicker(cfg,conf) {
  if(cfg.spawn==='order'){
    Object.assign(cfg,{truck:'5500',attachment:'forks',kind:'cartons',height:.17,
      mass:29,cargoY:-.045,depth:.6,lateral:0,limits:true})
    delete cfg.testSide
    delete cfg.testInsertion
  }
  if(cfg.truck!=='5500')return
  if(cfg.kind==='drum'||cfg.spawn==='drum')Object.assign(cfg,{kind:'cartons',mass:0,spawn:'open'})
  if(cfg.spawn==='endLift'||cfg.spawn==='pushback')cfg.spawn='open'
  if(conf.tillerRatio==null)cfg.tillerRatio=P.tillerRatio
  if(cfg.battery<P.batteryMin||cfg.battery>P.batteryMax)cfg.battery=P.battery
  Object.assign(cfg,{attachment:'forks',height:clamp(cfg.height,P.minLift,P.lift),
    extension:0,shift:0,tilt:0,carriage:P.carriage})
}
// Equivalent rectangular inertia from a parallel-axis sum. The box
// representing the pallet stays fixed while case positions change.
function caseInertia(p,items) {
  const bodies=[{m:29,x:0,y:-.045,z:0,w:1,h:.15,d:1.2},...items.map(l=>({
    m:l.kg,x:l.slotX,y:.173,z:l.slotZ,w:.444,h:.3,d:.36
  }))]
  for(const [dim,pos,key,c] of [['W','x','w',p.lateral],['H','y','h',p.cargoY],['D','z','d',.6-p.depth]])
    p['inertia'+dim]=Math.sqrt(bodies.reduce((a,b)=>a+b.m*(b[key]**2+12*(b[pos]-c)**2),0)/p.mass)
  return p
}
export function startPicker(s) {
  s.gateFraction=0
  s.gateOpen=false
  s.tethered=true
  s.palletLocked=false
  s.releasedUID=null
  if(s.cfg.spawn==='order'){
    Object.assign(s.load,{uid:'order-5500',cases:[],height:.15,inertiaH:.15})
    for(const [i,line] of orderLines.entries()){
      const {x,y,z,uid,kg}=line
      s.stock.push(palletBox(caseInertia({id:1900+i,uid,x,y,z,yaw:0,kind:'cartons',
        mass:29+kg,cargoY:(-.045*29+.173*kg)/(29+kg),depth:.6-.391*kg/(29+kg),
        lateral:0,height:.45,source:i,dx:0,dz:0},[{...line,slotX:0,slotZ:.391}])))
    }
  }
}
// 1031794B §8-11. Approximate the optional variable speed curve using
// published end points. Limit the command, never clamp real ground speed.
export function pickerSpeed(s) {
  return s.spec.travelMax - (s.cfg.limits ? clamp((s.h-1.524)/4.572,0,1) * (s.spec.travelMax-.44704) : 0)
}
export function pickerInputs(s,u){
  if(s.gateOpen||s.gateFraction>0||!s.tethered)return {brake:true}
  const held=s.palletLocked&&!s.load
  return {...u,drive:held?0:u.drive,extend:0,tilt:0,side:0}
}
export function updateLatch(s) {
  const b=s.pickup?.box||s.near
  const p=s.load||b?.p
  if(!p||isBlockPallet(p)||p.kind==='ibc'||p.kind==='drum'||s.tip){
    s.palletLocked=false
    if(!p)s.releasedUID=null
    return
  }
  const r=s.load||inPocket(s,p)
  const seat=r&&Math.abs(r.dx||0)<.015&&Math.abs(r.dz||0)<.036&&
    Math.abs(Math.sin(r.az??(s.load?0:p.yaw-s.yaw())))<.04&&
    (s.load||r.ok)
  if(!seat||s.load)s.releasedUID=null
  const next=!!(seat&&(!s.releasedUID||s.releasedUID!==p.uid))
  if(next!==s.palletLocked&&next)s.note('Centre stringer locked')
  s.palletLocked=next
}
const stopped=s=>s.groundSpeed<.035&&Math.abs(s.omega.y)<.04&&Math.abs(s.act.h)<.015&&!s.tip
export function pickerSwitch(s,key) {
  if(!stopped(s))return 'Stop travel and lift first'
  if(key==='gate'){
    s.gateOpen=!s.gateOpen
    return s.gateOpen?'Gates raised · controls inhibited':'Gates down'
  }
  if(key==='tether'){
    if(s.h>.19)return 'Lower the platform before disconnecting'
    s.tethered=!s.tethered
    return s.tethered?'Tether connected':'Connect tether to enable motion'
  }
  if(key==='release'){
    if(!s.palletLocked)return 'No stringer captured'
    if(s.load || s.supportedKg>4 || s.pickup?.airborne)return 'Set down the pallet and lower the blades first'
    s.releasedUID=(s.pickup?.box||s.near)?.p.uid
    s.palletLocked=false
    return 'Pallet released · W to withdraw'
  }
}
export function orderStatus(s){
  if(s.cfg.spawn!=='order'||!s.picker)return null
  const p=s.load, count=p?.cases?.length
  if(count==null || p.uid!=='order-5500'){
    const stored=s.stock.find(b=>b.p.uid==='order-5500')?.p
    if(stored?.cases?.length===orderLines.length)return {msg:'Order complete  ·  '+stored.mass+' kg gross',done:true,count:orderLines.length}
    return {msg:'Lift the order pallet to resume',off:true,count:stored?.cases?.length||0}
  }
  const target=orderLines[count]
  if(!target)return {msg:'Order complete  ·  '+p.mass+' kg gross',done:true,count}
  const stock=s.stock.find(b=>b.p.uid===target.uid)
  if(!stock||stock.p.picked||stock.body||stock.motion||Math.hypot(stock.p.x-target.x,stock.p.y-target.y,stock.p.z-target.z)>.02)
    return {msg:'Source pallet moved · restart run',off:true}
  const pose=s.q.clone().multiply(forkRot(s))
  const edge=s.world(new V(-.496,.114,.182).applyQuaternion(forkRot(s)).add(face(s)))
  const delta=new V(target.x,target.y+.30,target.z+.6).sub(edge).applyQuaternion(pose.invert())
  const travel=-delta.z, lift=delta.y-1.03
  const aligned=delta.x<-.03&&delta.x>-.63&&Math.abs(s.yaw()+Math.PI/2)<.17
  const msg=!aligned?'Line up beside rack A' : Math.abs(travel)>.32 ?
    (travel>0?'S  ·  Forks first ':'W  ·  Truck first ')+Math.abs(travel).toFixed(2)+' m' :
    Math.abs(lift)>.185?(lift>0?'↑  Raise ':'↓  Lower ')+Math.abs(lift).toFixed(2)+' m':
    !stopped(s)?'Stop to collect':!s.tethered?'X  ·  Connect tether':!s.palletLocked?'Seat the pallet against the clamp':
    !s.gateOpen?'Q  ·  Raise gates':s.gateFraction<1?'Opening gates…':'E  ·  Collect '+target.sku
  return {stock,count,target,travel,lift,msg,ready:msg.startsWith('E ')}
}
// Each completed transfer changes both bodies, including their inertia,
// support forces and relative centres. Transfer only while stationary.
export function collectCase(s){
  const status=orderStatus(s)
  if(!status?.ready)return status?.msg||'Choose Order run in setup'
  const {count,stock,target}=status, old=s.load
  const {kg,slotX,slotZ}=target, mass=old.mass+kg
  const p={...old,cases:[...old.cases,count],height:.45,mass,
    lateral:(old.lateral*old.mass+slotX*kg)/mass,
    depth:(old.depth*old.mass+(.6-slotZ)*kg)/mass,
    cargoY:(old.cargoY*old.mass+.173*kg)/mass}
  // Preserve the deck position and validate the new envelope before
  // accepting the transfer. No picks through shelves or loose freight.
  s.load=p
  const box=truckBoxes(s).at(-1)
  if(nearby(s).some(b=>overlap(box,b))){s.load=old;return 'Clear the load space first'}
  caseInertia(p,p.cases.map(i=>orderLines[i]))
  s.stock[s.stock.indexOf(stock)]=palletBox(caseInertia({...stock.p,picked:true,height:.15,cargoY:-.045,depth:.6,mass:29},[]))
  s.revision++
  s.flex.settle(p)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  s.lastDeckVelocity=null
  s.measure()
  const result=target.sku+'  +'+kg+' kg  ·  '+(count+1)+' / '+orderLines.length
  s.note(result)
  return result
}
