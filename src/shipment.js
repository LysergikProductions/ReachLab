// Docks 02 and 05 face west. The rear axle approaches along -X. Local pallet
// width is X and pallet depth is Z before the 90 degree rotation.
import { clamp, def, palletPocket } from './spec.js'
import { freight } from './freight.js'
import { halfDepth } from './palletDims.js'

export const van = Object.freeze({
  mouth: -18, centre: 5, length: 16.002, inside: 2.5781,
  opening: 2.497, ceiling: 2.794, separation: 1.124,
  pitch: 1.2842, noseGap: 0.052, rows: 12,
})
export const mixedVan = Object.freeze({...van, centre:26})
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

// Read-only unloading ledger. A lot has one identity across the dynamic
// contact solver, the no-slip carried phase, placement and repeated pickup.
// Recompute the count from those bodies, so reloading reverses progress.
export function receipt(s,model=van) {
  const mixed=model.centre===mixedVan.centre
  const key=mixed?'mixedLot':'lot'
  const state=Array(model.rows*2).fill('moving')
  const parked=mixed?s.parkedMixedLots:s.parkedLots
  for (const lot of parked || []) state[lot-1]='lifting'
  if (s.load?.[key]) state[s.load[key]-1]='lifting'
  let gross=0
  for (const b of s.stock) {
    const lot=b.p[key]
    if (!lot || state[lot-1]!=='moving') continue
    const i=lot-1
    if (b.supported) state[i]='lifting'
    else if (b.o.x+b.a<=model.mouth+0.001 && b.o.x-b.a>=model.mouth-model.length-0.01 &&
      Math.abs(b.o.z-model.centre)+b.c<=model.inside/2+0.001) state[i]='inside'
    else if (b.o.x-b.a>=-13 && b.e[1].y>0.97 && !s.awake.has(b)) {
      state[i]='received'
      gross+=b.p.mass
    }
  }
  const count = status => state.reduce((n,v)=>n+Number(v===status),0)
  const received=count('received'), inside=count('inside')
  const m=mixed?null:manifest(s.cfg)
  return {state,received,inside,moving:state.length-received-inside,
    net:m?mass(received*m.net):0, gross:mass(gross), bags:m?received*m.bags:0,
    active:state.indexOf('lifting')+1}
}
