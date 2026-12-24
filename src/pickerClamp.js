// Wide automatic pallet clamp. The 5000 Series option accepts a centre
// stringer from 31.75 to 127 mm. Dimensions and spring response below are
// estimated. Coordinates are metres from the heel in the fork frame.
import {DT,clamp,move,palletPocket} from './spec.js'
import {isBlockPallet,runnerWidth,halfDepth,maxEntrySkew} from './palletDims.js'
import {inPocket} from './geometry.js'
import {Vector3 as V} from 'three'
import {face,forkRot,carriageVelocity} from './inertia.js'
import {patch,wake} from './stock.js'
import {rest,open,cableGap,contactJaw} from './pickerJaw.js'
export {rest,open} from './pickerJaw.js'

function spring(s,key,vKey,floor,initial){
  if(initial || s[key]==null){
    s[key]=floor
    s[vKey]=0
    return
  }
  // Closed-form damped return. The cable and the wood are hard lower
  // bounds on the opening. Preserve outward momentum when a corner passes.
  const old=s[key], x=old-rest, v=s[vKey]
  const c=Math.cos(17*DT),d=Math.sin(17*DT),decay=Math.exp(-20*DT)
  const free=rest+decay*(x*c+(v+20*x)/17*d)
  const next=clamp(free,floor,open)
  s[vKey]=next>=open?0:free<=floor?clamp((next-old)/DT,0,.24):
    decay*(v*c-(20*v+689*x)/17*d)
  s[key]=next
}
export function updateGrippers(s,initial=false){
  const box=s.pickup?.box||s.near
  const p=s.load||box?.p
  const width=runnerWidth(p)
  const r=width && !s.tip ? (s.load||inPocket(s,p)) : null
  const az=r?(s.load?p.az||0:p.yaw-s.yaw()):0
  const dz=r?.dz||0
  // Sliding down one guide can yaw the wood. Keep projecting both
  // corners throughout longitudinal fork entry. A side-entry block
  // pallet can admit the blades without presenting a centre stringer.
  const align=Math.abs(Math.sin(az))<maxEntrySkew
  const valid=!!r && align && (s.load||r.ok) && dz>=-.045 && dz<.32
  const present=valid && Math.abs(r.dx||0)<.078
  const id=p?.uid??p?.id
  // Project each side of the timber and the advancing end into its own
  // frame. Even a slight approach angle changes which tooth touches first.
  const yaw=Math.atan(Math.tan(az)),cos=Math.cos(yaw),sin=Math.sin(yaw)
  const length=halfDepth(p), x=r?.dx||0
  const shift=x*cos+(length+dz)*sin
  const front=(length+dz)*cos-x*sin-length
  const a=present?contactJaw(width/2+shift,front,yaw):null
  const b=present?contactJaw(width/2-shift,front,-yaw):null
  const fits=present && width>=.03175 && width<=.127+1e-9 && a.fits && b.fits
  // A mechanical pedal sets a minimum pad opening. The cable can
  // go slack against a wider runner. No stored release or latched grip.
  // Cable tension vanishes as soon as the foot lifts. The pedal returns
  // on its own spring, independently of any wood holding the pads apart.
  s.releaseTravel=move(s.releaseTravel||0,+!!s.releaseHeld,DT/(s.releaseHeld?.16:.085))
  const u=s.releaseTravel
  const cable=s.releaseHeld?cableGap(u):rest
  s.releaseActive=!!s.releaseHeld && u>0
  const left=a?.gap??rest,right=b?.gap??rest
  spring(s,'jawLeft','jawLeftV',Math.max(left,cable),initial)
  spring(s,'jawRight','jawRightV',Math.max(right,cable),initial)
  s.clampWidth=present?width:0
  s.clampX=r?.dx||0
  s.clampZ=dz
  s.clampYaw=az
  s.clampBlock=isBlockPallet(p)
  s.clampFloor=s.load?(s.flex?.origin?.y||0)-palletPocket:-(r?.top??palletPocket)
  // Both rounded faces must bear on the timber. Pressure depends solely
  // on the independent return springs, never on drive force or history.
  const penetration=present?Math.min(a.overlap,b.overlap):0
  const contact=fits && cable<Math.min(left,right) && penetration>0 &&
    Math.abs(s.jawLeft-left)<.0004 && Math.abs(s.jawRight-right)<.0004
  // A short contact patch builds as the runner passes the tangent.
  const area=clamp(penetration/.012,0,1)
  const padForce=gap=>2480+springRate*(gap-rest)
  s.gripN=contact?area*texture*(padForce(left)+padForce(right)):0
  // Entry force acts only where a leading corner is driving a jaw.
  // Estimate the transmission efficiency, with leverage from the profile.
  function entry(p,jaw){
    if(!p || p.gap<=cable || jaw>p.gap+.0004 || !p.leverage)return 0
    return .26*padForce(p.gap)*Math.min(1,p.leverage)
  }
  const l=entry(a,s.jawLeft),rr=entry(b,s.jawRight)
  s.entryN=l+rr
  // Keep the yaw moment of a one-sided push. Until the second jaw
  // meets the timber the resultant passes through the leading corner.
  if(s.entryN){
    s.gripDepth=(l*a.reach+rr*b.reach)/s.entryN
    s.gripX=(shift*cos-front*sin)+width*.5*cos*(l-rr)/s.entryN
  }else{
    s.gripDepth=contact?(a.reach+b.reach)*.5:0
    s.gripX=contact?(shift-s.gripDepth*sin)/cos:0
  }
  if(contact&&!s.palletGripped)s.note('Gripping centre runner')
  s.palletGripped=!!contact
  s.gripUID=contact?id:null
  s.runnerUID=(contact||s.entryN)?id:null
}

// Effective pad preload, spring rate, damping and texture are estimates.
// A 110 mm stringer gives about 4 kN total axial capacity. This is the
// same force budget used by the carried-load equilibrium in bearing.js.
const springRate=30000, damping=1000, texture=.53
export function runnerContact(s,contacts,rel,hinge){
  const box=s.pickup?.box||s.near
  if(!(s.gripN||s.entryN) || s.load || s.tip || !box || s.runnerUID!==(box.p.uid??box.p.id))return
  const q=s.q.clone().multiply(forkRot(s))
  const offset=(s.jawLeft-s.jawRight)/2
  const armWorld=new V(s.gripX,-.019,-s.gripDepth).applyQuaternion(q)
  const point=s.world(face(s)).add(armWorld)
  const dv=rel.clone().add(carriageVelocity(s).applyQuaternion(s.q))
  if(hinge)dv.add(new V().crossVectors(hinge,armWorld))
  const n=new V(0,1,0).applyQuaternion(q), axial=new V(0,0,1).applyQuaternion(q)
  const c=patch(s,wake(s,box),{point,n,depth:0},0,dv,axial)
  c.kind='carriage'
  c.runnerLimit=(s.gripN || -s.entryN)*DT
  // Differential compression tends to centre the runner. Implicit spring
  // and damper on the lateral tangent. No vertical impulse or height bias.
  const k=2*springRate, d=damping+k*DT
  c.u.goal+=k*offset/d
  c.u.soft=1/(DT*d)
  c.u.k=1/(1/c.u.k+c.u.soft)
  contacts.push(c)
  return c
}
