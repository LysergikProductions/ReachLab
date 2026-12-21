// World metres. A leveler pivots on the warehouse side, with an articulated
// lip supported by the rear of the van. No simulation state lives in the map.
import { ground, terrain, depot, clamp } from './spec.js'
import { van, mixedVan } from './shipment.js'

export const joint=Object.freeze({hinge:-13,end:-17.84,toe:-18.22,halfWidth:1.3,
  sideGap:.032,hingeGap:.036,lipGap:.022,closedEnd:-17.19,closedGap:.028})
const {hinge,end,toe,halfWidth,closedEnd}=joint
const length=hinge-toe, main=hinge-end, lip=end-toe

// All vans face west with the same sill x. Resolve the strip from world z,
// including the footprint margin when probing an edge with a wheel or box.
const inStrip=(z,centre,width)=>z>=centre-width && z<=centre+width
const centreOf=(s,b)=>b.centre ?? (b===s.mixedBed ? mixedVan.centre : van.centre)
export function bedAt(s,z,margin=0) {
  if(!s) return null
  const width=halfWidth+margin
  if(s.dockBed && inStrip(z,centreOf(s,s.dockBed),width)) return s.dockBed
  if(s.mixedBed && inStrip(z,centreOf(s,s.mixedBed),width)) return s.mixedBed
  if(s.empty7Bed && inStrip(z,s.empty7Bed.centre,width)) return s.empty7Bed
  if(s.empty9Bed && inStrip(z,s.empty9Bed.centre,width)) return s.empty9Bed
  if(s.chepBed && inStrip(z,s.chepBed.centre,width)) return s.chepBed
  return null
}
export function deckProfile(s,b=s.dockBed) {
  const bedY=b ? b.y+b.slope*(toe-van.mouth) : 0
  const joints=b && s.cfg.dockJoints!==false
  return {hingeY:0,endY:bedY*main/length+(joints ? .013 : 0),toeY:bedY+(joints ? .006 : 0),bedY}
}
export function bedShare(s,x,z,b=bedAt(s,z)) {
  return !b || x>=hinge || x<van.mouth-van.length-.05 || !inStrip(z,centreOf(s,b),halfWidth) ?
    0 : clamp((hinge-x)/length,0,1)
}
export function floorVelocity(s,x,z) {
  if(x>=hinge) return 0
  const b=bedAt(s,z), f=bedShare(s,x,z,b)
  return f ? f*(b.vy+b.slopeV*(Math.min(x,toe)-van.mouth)) : 0
}
// Solid hulls and broad pallet feet bridge narrow clearances. The smaller
// rolling contact probes below also resolve the slot edges and the lip step.
function surface(s,x,z,n) {
  const b=x<=hinge && x>=van.mouth-van.length-.05 && bedAt(s,z)
  if (!b)
    return n ? terrain(x,z,s.cfg.slope,n) : ground(x,z,s.cfg.slope)
  let y,g
  if (x<toe) {
    g=b.slope
    y=b.y+g*(x-van.mouth)
  } else {
    const p=deckProfile(s,b)
    if (x>=end) {
      g=-p.endY/main
      y=(x-hinge)*g
    } else {
      g=(p.endY-p.toeY)/lip
      y=p.toeY+(x-toe)*g
    }
  }
  if(n) n.set(-g,1,0).normalize()
  return y
}
export function floorHeight(s,x,z) { return surface(s,x,z,null) }
export function floorTerrain(s,x,z,n) { return surface(s,x,z,n) }

// Choose the higher of the two circular supports at a slot. A small roller
// drops further into the same slot. Derive normal and height from the same
// arc so crossing speed, axle spacing and suspension set the forces.
export function wheelTerrain(s,x,z,n,r) {
  let y=surface(s,x,z,n)
  if(s.cfg.dockJoints===false || x>hinge+.03 || x<toe-r) return y
  let side=Infinity
  for(const c of depot.docks) if(Math.abs(z-c)<Math.abs(side)) side=z-c
  const dist=Math.abs(side)-halfWidth
  if(dist>r) return y
  const active=bedAt(s,z,r)
  const finish=active?toe:closedEnd
  if (x<finish-r) return y
  if (active && x < toe+.04 && dist<=0) {
    // A sharp steel edge loads a finite tread patch. Approximate the
    // half-length using a 3 mm compliant radial depth. Integrate the height
    // by midpoint quadrature and use the exact end difference for slope.
    // This preserves the work needed to climb the lip in either direction.
    const half = Math.sqrt(2*r*.003), t=x-toe
    if(t < -half-Math.sqrt(2*r*.006) || t>half) return y
    const p=deckProfile(s,active), grade=(p.endY-p.toeY)/lip, slope=active.slope
    let sum=0
    const width=2*half
    for(let i=0;i<8;i++) sum+=edgeProfile(t+width*((i+.5)/8-.5),r,slope,grade)
    const g=(edgeProfile(t+half,r,slope,grade)-edgeProfile(t-half,r,slope,grade))/width
    n.set(-g,1,0).normalize()
    return p.bedY+sum/8
  }
  if(x>=finish && x<=hinge && Math.abs(dist)<r && x>=van.mouth) {
    // Outside the side slot a high plate can still carry the wheel, and
    // conversely concrete can bridge a low plate. Only probe near its edge.
    const hw=joint.sideGap/2
    const steelD=Math.max(0,dist+hw), floorD=Math.max(0,hw-dist)
    const a=Math.sqrt(Math.max(0,r*r-steelD*steelD))
    const b=Math.sqrt(Math.max(0,r*r-floorD*floorD))
    const steel=active?surface(s,x,centreOf(s,active),n):0
    if(a && (!b || steel+a>=b)) {
      y=steel+(a-r)
      n.set(n.x/n.y,1,Math.sign(side)*steelD/a).normalize()
    } else if(b) {
      y=b-r
      n.set(0,1,-Math.sign(side)*floorD/b).normalize()
    }
  }
  if(dist>0) return y
  let offset=x-hinge, width=joint.hingeGap
  if(x<hinge-.1) {
    offset=x-(active?end:closedEnd)
    width=active?joint.lipGap:joint.closedGap
  }
  const d=width*.5-Math.abs(offset)
  if(d<=0) return y
  const h=Math.sqrt(Math.max(1e-12,r*r-d*d))
  n.set(n.x/n.y-Math.sign(offset)*d/h,1,n.z/n.y).normalize()
  return y+(h-r)
}

function edgeProfile(d,r,slope,grade) {
  if (d>=0) return .006+grade*d
  return Math.max(slope*d,.006+Math.sqrt(Math.max(0,r*r-d*d))-r)
}
