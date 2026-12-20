// Dock 02 faces west. The rear axle approaches along -X. Local pallet
// width is X and pallet depth is Z before the 90 degree rotation.
import { clamp, def, palletPocket } from './spec.js'

export const van = Object.freeze({
  mouth: -18, centre: 5, length: 16.002, inside: 2.5781,
  opening: 2.497, ceiling: 2.794, separation: 1.124,
  pitch: 1.2842, noseGap: 0.052, rows: 12,
})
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
export function configureTrailer(c) {
  const m=manifest(c)
  c.trailerHeight=value(c.trailerHeight,0,-160,160)
  c.suspension=c.suspension!==false
  c.dockJoints=c.dockJoints!==false
  if (c.truck!=='4250') c.battery=1240
  Object.assign(c,{truck:'4250',attachment:'forks',kind:'cartons',mass:0,
    lane:c.lane==='right'?'right':'left',height:0.092,tilt:0,extension:0,shift:0,
    palletKg:m.pallet,bagG:m.bagG,wrapKg:m.wrap})
  delete c.testInsertion
  delete c.testSide
  return c
}
export const laneZ = right => van.centre+(right?-1:1)*van.separation/2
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
    const row=Math.floor(i/2)
    return {kind:'salt',id:5301+i,uid:'salt-'+(i+1),lot:i+1,net:m.net,
      mass:m.gross,depth:d/2,lateral:0,cargoY:y-palletPocket,
      height:h+H,inertiaW:w,inertiaD:d,inertiaH,
      x:van.mouth-van.length+van.noseGap+d/2+(van.rows-1-row)*van.pitch,
      y:0,z:laneZ(i%2),yaw:Math.PI/2,dx:0,dz:0}
  })
}

// Read-only unloading ledger. A lot has one identity across the dynamic
// contact solver, the no-slip carried phase, placement and repeated pickup.
// Recompute the count from those bodies, so reloading reverses progress.
export function receipt(s) {
  const m = manifest(s.cfg)
  const state = Array(m.count).fill('moving')
  for (const b of s.stock) {
    if (b.p.kind !== 'salt') continue
    const i = b.p.lot-1
    if (b.supported) state[i]='lifting'
    else if (b.o.x + b.a <= van.mouth + 0.001) state[i]='inside'
    else if (b.o.x - b.a >= -13 && b.e[1].y > 0.97 && !s.awake.has(b)) state[i]='received'
  }
  for(const lot of s.parkedLots || []) state[lot-1]='lifting'
  if (s.load?.kind === 'salt') state[s.load.lot-1]='lifting'
  const count = status => state.reduce((n,v)=>n+Number(v===status),0)
  const received=count('received')
  return {state,received,inside:count('inside'),moving:m.count-received-count('inside'),
    net:mass(received*m.net), gross:mass(received*m.gross), bags:received*m.bags,
    active:state.indexOf('lifting')+1}
}
