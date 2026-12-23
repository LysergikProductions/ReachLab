// Order picker controls and case transfer. SI units throughout.
// Order picking is an explicit operator action during a stopped, tethered
// dwell. The rack pallet and the collection pallet are normal stock bodies.
import { placeCase } from './casePacking.js'
import { weighCases } from './caseMass.js'
import { Vector3 as V } from 'three'
import { clamp, pickerTruck as P } from './spec.js'
import { face, forkRot, massProps } from './inertia.js'
export { updateGrippers } from './pickerClamp.js'
import { palletBox, nearby, overlap, truckBoxes } from './geometry.js'

const sizes=[[.444,.30,.36],[.36,.26,.34],[.455,.32,.37],[.38,.24,.33],[.42,.28,.37],[.33,.24,.30]]
export const orderLines=[
  [1,1,'A01 · 02','Cobalt',14,0x216691],
  [1,2,'A01 · 03','Ochre',12,0xd68432],
  [2,2,'A02 · 03','Juniper',18,0x32725e],
  [2,3,'A02 · 04','Copper',10,0xb4513e],
  [3,4,'A03 · 05','Slate',16,0x38516b],
  [3,1,'A03 · 02','Saffron',8,0xfaad30],
].map(([bay,level,bin,sku,kg,colour],i)=>({
  x:17.4+2.9*(bay-1), y:level*1.72,z:-12.7,bin,sku,kg,colour,
  uid:'source-'+i,source:i,quantity:2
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
export const orderSize=orderLines.reduce((n,l)=>n+l.quantity,0)
export function caseStock(line){
  const {sku,bin,colour,kg,source,uid}=line
  const [w,h,d]=sizes[source]
  return Array.from({length:4},(_,i)=>({
    id:uid+'-'+i,sku,bin,colour,kg,w,h,d,source,
    x:(i%2?1:-1)*.236,y:.15+h/2,z:.59-d/2-Math.floor(i/2)*(d+.016)
  }))
}
export function startPicker(s) {
  s.gateFraction=0
  s.gateOpen=false
  s.tethered=true
  s.palletGripped=false
  s.gripN=s.dragN=s.releaseTravel=0
  s.gripUID=null
  s.entryN=0
  s.releaseActive=s.releaseHeld=false
  if(s.cfg.spawn==='order'){
    s.load.uid='order-5500'
    weighCases(s.load,[])
    for(const [i,line] of orderLines.entries()){
      const {x,y,z,uid}=line
      s.stock.push(palletBox(weighCases({id:1900+i,uid,x,y,z,yaw:0,kind:'cartons',
        source:i,dx:0,dz:0},caseStock(line))))
    }
  }
}
// 1031794B §8-11. Approximate the optional variable speed curve using
// published end points. Limit the command, never clamp real ground speed.
export function pickerSpeed(s) {
  return s.spec.travelMax - (s.cfg.limits ? clamp((s.h-1.524)/4.572,0,1) * (s.spec.travelMax-.44704) : 0)
}
export function pickerInputs(s,u){
  if(s.gateOpen||s.gateFraction>0||!s.tethered)return {brake:true,powerLoss:!!u.powerLoss}
  return {...u,extend:0,tilt:0,side:0}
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
}
export function orderStatus(s){
  if(s.cfg.spawn!=='order'||!s.picker)return null
  // Recompute outstanding quantities from physical contents. A lost
  // carton sends the operator back for a spare instead of earning credit.
  const aboard=s.load?.uid==='order-5500'
  const p=aboard?s.load:s.stock.find(b=>b.p.uid==='order-5500')?.p
  const count=p?.cases?.length||0
  if(count===orderSize)return {msg:'Order complete  ·  '+p.mass+' kg gross',done:true,count}
  if(!aboard)return {msg:'Lift the order pallet to resume',off:true,count}
  const counts=orderLines.map(()=>0)
  for(const c of p.cases)counts[c.source]++
  const target=orderLines.find(l=>counts[l.source]<l.quantity)
  const remaining=target.quantity-counts[target.source]
  const stock=s.stock.find(b=>b.p.uid===target.uid)
  if(!stock||stock.body||stock.motion||Math.hypot(stock.p.x-target.x,stock.p.y-target.y,stock.p.z-target.z)>.02)
    return {msg:'Source pallet moved · restart run',off:true,count,target,remaining}
  if(!stock.p.cases.length)return {msg:'No spares left · restart run',off:true,count,target,remaining}
  const pose=s.q.clone().multiply(forkRot(s))
  const edge=s.world(new V(-.496,.114,.182).applyQuaternion(forkRot(s)).add(face(s)))
  const delta=new V(target.x,target.y+.30,target.z+.6).sub(edge).applyQuaternion(pose.invert())
  const travel=-delta.z, lift=delta.y-1.03
  const aligned=delta.x<.025&&delta.x>-.86&&Math.abs(s.yaw()+Math.PI/2)<.26
  const msg=s.powerLoss?'Power off':!aligned?'Line up beside rack A' : Math.abs(travel)>.72 ?
    (travel>0?'S  ·  Forks first ':'W  ·  Truck first ')+Math.abs(travel).toFixed(2)+' m' :
    Math.abs(lift)>.49?(lift>0?'↑  Raise ':'↓  Lower ')+Math.abs(lift).toFixed(2)+' m':
    !stopped(s)?'Stop to collect':!s.tethered?'X  ·  Connect tether':!s.palletGripped?'Seat the pallet against the clamp':
    !s.gateOpen?'Q  ·  Raise gates':s.gateFraction<1?'Opening gates…':'E  ·  Collect '+target.sku+' ×'+remaining
  return {stock,count,target,remaining,travel,lift,msg,ready:msg.startsWith('E ')}
}
// Each completed transfer changes both bodies, including their inertia,
// support forces and relative centres. Transfer only while stationary.
export function collectCase(s,caseId){
  const status=orderStatus(s)
  if(!status?.ready)return status?.msg||'Choose Order run in setup'
  const {count,stock,target}=status, old=s.load
  // A tap identifies one carton. Never substitute a different one if the
  // operator touched another line or already moved it on a previous tap.
  // The keyboard still selects the nearer front carton automatically.
  const units=stock.p.cases
  let take
  if(caseId!==undefined){
    take=units.find(c=>c.id===caseId)
    if(!take)return 'Tap '+target.sku+' at '+target.bin
  }else{
    take=units[0]
    for(const c of units)if(c.z>take.z || (c.z===take.z && Math.abs(c.x+status.travel)<Math.abs(take.x+status.travel)))take=c
  }
  const placed=placeCase(old.cases,take)
  if(!placed)return 'No supported space on this pallet'
  const p=weighCases({...old},[...old.cases,placed])
  // Preserve the deck position and validate the new envelope before
  // accepting the transfer. No picks through shelves or loose freight.
  s.load=p
  const box=truckBoxes(s).at(-1)
  if(nearby(s).some(b=>overlap(box,b))){s.load=old;return 'Clear the load space first'}
  s.stock[s.stock.indexOf(stock)]=palletBox(weighCases({...stock.p},units.filter(c=>c!==take)))
  s.near=null
  s.revision++
  s.flex.settle(p)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  s.lastDeckVelocity=null
  s.measure()
  const result=target.sku+'  +'+take.kg+' kg  ·  '+(count+1)+' / '+orderSize
  s.note(result)
  return result
}
