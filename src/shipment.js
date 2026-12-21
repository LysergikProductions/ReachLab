// All five vans face west. The rear axle approaches along -X. Local pallet
// width is X and pallet depth is Z before the 90 degree rotation.
import { clamp, def, depot, palletPocket } from './spec.js'
import { freight } from './freight.js'
import { halfDepth } from './palletDims.js'

export const van = Object.freeze({
  door:2, bedKey:'dockBed', mouth: -18, centre: 5, length: 16.002, inside: 2.5781,
  opening: 2.497, ceiling: 2.794, separation: 1.124,
  pitch: 1.2842, noseGap: 0.052, rows: 12,
})
const atDoor = (door,bedKey)=>Object.freeze({...van, door, centre:depot.docks[door-1], bedKey})
export const mixedVan = atDoor(5,'mixedBed')
export const empty7 = atDoor(7,'empty7Bed')
export const empty9 = atDoor(9,'empty9Bed')
export const chepVan = atDoor(11,'chepBed')
export const vans = Object.freeze([van,mixedVan,empty7,empty9,chepVan])
export const bedKeys = Object.freeze(vans.map(v=>v.bedKey))
export const palletSpec = Object.freeze({width:1.016, depth:1.2192, height:0.141, bagsHigh:0.96})
const value = (n, base, lo, hi) => Number.isFinite(n) ? clamp(n,lo,hi) : base
const mass = n => Math.round(n*1e6)/1e6
export function manifest(cfg={}) {
  const pallet=value(cfg.palletKg,def.palletKg,15,60)
  const bagG=value(cfg.bagG,def.bagG,0,300)
  const wrap=value(cfg.wrapKg,def.wrapKg,0,5)
  const bags=60, net=bags*20, count=van.rows*2
  const packaging=mass(bags*bagG/1000+wrap)
  const gross=mass(net+pallet+packaging)
  return {pallet,bagG,wrap,packaging,gross,total:mass(count*gross),net,bags,count}
}
export function configureDocks(c) {
  const m=manifest(c)
  c.trailerHeight=value(c.trailerHeight,0,-160,160)
  c.suspension=c.suspension!==false
  c.dockJoints=c.dockJoints!==false
  Object.assign(c,{palletKg:m.pallet,bagG:m.bagG,wrapKg:m.wrap})
  return c
}
export function configureTrailer(c) {
  configureDocks(c)
  if (c.truck!=='4250') c.battery=1240
  Object.assign(c,{truck:'4250',attachment:'forks',kind:'cartons',mass:0,
    lane:c.lane==='right'?'right':'left',height:0.092,tilt:0,extension:0,shift:0})
  delete c.testInsertion
  delete c.testSide
  return c
}
export const laneZ = (right,model=van) => model.centre+(right?-1:1)*model.separation/2
const rowX = (model,i,depth) =>
  model.mouth-model.length+model.noseGap+depth+(model.rows-1-Math.floor(i/2))*model.pitch
export function saltFreight(cfg) {
  const m=manifest(cfg)
  const {height:h,depth:d,width:w,bagsHigh:H}=palletSpec
  // Separate vertical moments of the boards and wrapped bag stack. For
  // the stored box inertias, use the equivalent uniform cuboid height
  // giving the same vertical second moment about the composite centre.
  const a=h/2, b=h+H/2, top=m.net+m.packaging
  const y=(m.pallet*a+top*b)/m.gross
  const inertiaH=Math.sqrt((m.pallet*(h*h+12*(y-a)**2)+top*(H*H+12*(y-b)**2))/m.gross)
  return Array.from({length:m.count},(_,i)=>{
    return {kind:'salt',id:5301+i,uid:'salt-'+(i+1),lot:i+1,net:m.net,
      mass:m.gross,depth:d/2,lateral:0,cargoY:y-palletPocket,
      height:h+H,inertiaW:w,inertiaD:d,inertiaH,
      x:rowX(van,i,d/2),
      y:0,z:laneZ(i%2),yaw:Math.PI/2,dx:0,dz:0}
  })
}

// Door 05, left and right in unloading order. Gross kg except for the
// water totes, whose fill percentage sets both inertia and gross mass.
// Keep these independent of the practice load selected at setup.
const mixedRows = [
  ['ibc',65],       ['drums',460],
  ['cartons',820],  ['crate',1260],
  ['crate',1470],   ['cartons',980],
  ['drums',410],    ['ibc',85],
  ['cartons',1100], ['drums',490],
  ['ibc',50],       ['crate',1340],
  ['crate',1190],   ['ibc',95],
  ['drums',450],    ['cartons',930],
  ['ibc',80],       ['cartons',780],
  ['crate',1280],   ['drums',390],
  ['cartons',960],  ['crate',1420],
  ['drums',470],    ['ibc',75],
]
export function mixedFreight() {
  return mixedRows.map(([kind,value],i)=>{
    const p=freight(kind,5501+i,{
      uid:'mixedVan-'+(i+1),mixedLot:i+1,y:0,z:laneZ(i%2,mixedVan),yaw:Math.PI/2,
      ...(kind==='ibc'?{fill:value}:{mass:value}),
    })
    p.x=rowX(mixedVan,i,halfDepth(p))
    return p
  })
}
export function mixedManifest() {
  const items=mixedFreight()
  return {items,count:items.length,total:mass(items.reduce((sum,p)=>sum+p.mass,0))}
}

// Door 11 uses the same wood dimensions and default tare as the salt
// pallets. Its manifest is independent of bag and packaging adjustments.
const levels=15, stacks=chepVan.rows*2, tare=def.palletKg
export function chepManifest() {
  return {pallet:tare, count:levels*stacks, stacks, levels, total:levels*stacks*tare}
}
export function chepFreight() {
  const {height:h, depth:d, width:w}=palletSpec
  return Array.from({length:levels*stacks},(_,i)=>{
    const j=Math.floor(i/levels), k=i%levels
    // A few mm of repeatable placement scatter, with the bottom pallet
    // square to the opening. The centre of mass follows each actual pose.
    const dx=k ? .004*Math.sin(i*2.13) : 0, dz=k ? .003*Math.sin(i*1.47) : 0
    return {kind:'chep',id:6101+i,uid:'chep-'+(i+1), chepLot:j+1, chepLevel:k+1,
      chepId:i+1, mass:tare, height:h, depth:d/2, lateral:0, cargoY:h/2-palletPocket,
      inertiaW:w, inertiaD:d, inertiaH:h,
      x:rowX(chepVan,j,d/2)+dx,y:k*h,z:laneZ(j%2,chepVan)+dz,yaw:Math.PI/2,dx:0,dz:0}
  })
}
export function inboundFreight(cfg,model) {
  if(model.centre===van.centre)return saltFreight(cfg)
  if(model.centre===mixedVan.centre)return mixedFreight(cfg)
  if(model.centre===chepVan.centre)return chepFreight()
  return []
}
function insideVan(b,model) {
  return b.o.x+b.a<=model.mouth+.001 && b.o.x-b.a>=model.mouth-model.length-.01 &&
    Math.abs(b.o.z-model.centre)+b.c<=model.inside/2+.001
}
// Only the directly engaged pallet carries the pocket flag. Resolve the
// rest from the load paths, including partial stacks shared with a floor.
function onForks(s,b) {
  return b.supported || s.borne?.some(part=>part.box===b && part.lift>1e-6)
}
// Outbound positions accept any freight, including one pallet from a
// partly unloaded stack. Exclude loads still borne by a machine.
export function aboard(s,model) {
  const boxes=[]
  let total=0
  for(const b of s.stock)if(insideVan(b,model) && !onForks(s,b)){
    boxes.push(b)
    total+=b.p.mass
  }
  return {boxes,count:boxes.length,total:mass(total)}
}

// Read-only unloading ledger. A lot has one identity across the dynamic
// contact solver, the no-slip carried phase, placement and repeated pickup.
// Recompute the count from those bodies, so reloading reverses progress.
export function receipt(s,model=van) {
  const mixed=model.centre===mixedVan.centre, chep=model.centre===chepVan.centre
  const key=chep?'chepId':mixed?'mixedLot':'lot'
  const state=Array(chep?stacks*levels:model.rows*2).fill('moving')
  const parked=chep?s.parkedChepLots:mixed?s.parkedMixedLots:s.parkedLots
  for (const lot of parked || []) state[lot-1]='lifting'
  if (s.load?.[key]) state[s.load[key]-1]='lifting'
  let gross=0
  for (const b of s.stock) {
    const lot=b.p[key]
    if (!lot || state[lot-1]!=='moving') continue
    const i=lot-1
    if (onForks(s,b)) state[i]='lifting'
    else if (insideVan(b,model)) state[i]='inside'
    else if (b.o.x-b.a>=-13 && b.e[1].y>0.97 && !s.awake.has(b)) {
      state[i]='received'
      gross+=b.p.mass
    }
  }
  const count = status => state.reduce((n,v)=>n+Number(v===status),0)
  const received=count('received'), inside=count('inside')
  const m=mixed||chep?null:manifest(s.cfg)
  return {state,received,inside,moving:state.length-received-inside,
    net:m?mass(received*m.net):0, gross:mass(gross), bags:m?received*m.bags:0,
    active:state.indexOf('lifting')+1}
}
