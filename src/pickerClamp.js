// Wide automatic pallet clamp. The 5000 Series option accepts a centre
// stringer from 31.75 to 127 mm. Dimensions and spring response below are
// estimated. Coordinates are metres from the heel in the fork frame.
import {DT,clamp,move,palletPocket} from './spec.js'
import {isBlockPallet,runnerWidth,halfDepth} from './palletDims.js'
import {inPocket} from './geometry.js'
import {Vector3 as V} from 'three'
import {face,forkRot,carriageVelocity} from './inertia.js'
import {patch,wake} from './stock.js'

export const stud=.120, arm=.062, tooth=.0465, rest=.012, open=.070
export const camAngle=gap=>Math.acos(clamp((stud-tooth-gap)/arm,-1,1))
export const depth=.139
// As the runner advances, its leading corners roll the serrated cams
// apart. A unilateral contact pushes each jaw out but never pulls it back.
function contactGap(edge,dz){
  if(edge<=rest || dz>depth+tooth)return rest
  const gap=Math.min(open,edge)
  if(dz<=depth-arm*Math.sin(camAngle(gap)))return gap
  let lo=rest,hi=gap
  for(let i=0;i<12;i++){
    const mid=(lo+hi)/2
    const d=Math.max(0,dz-depth+arm*Math.sin(camAngle(mid)))
    const x=Math.max(0,mid+tooth-edge)
    if(d*d+x*x<tooth*tooth)lo=mid
    else hi=mid
  }
  return lo
}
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
  const align=Math.abs(Math.sin(az))<.04
  const valid=!!r && align && (s.load||r.ok) && dz>=-.045 && dz<.32
  // Resolve the centre line at the cam, independently of cargo CoG.
  const xAt=at=>(r.dx||0)+(halfDepth(p)+dz-at)*Math.tan(az)
  const centre=gap=>depth-arm*Math.sin(camAngle(gap))
  const dx=valid?xAt(centre(width/2)):0
  const half=width/(2*Math.max(.95,Math.abs(Math.cos(az))))
  const id=p?.uid??p?.id
  const fits=valid && width>=.03175 && width<=.127+1e-9 &&
    half-Math.abs(dx)>=rest && half+Math.abs(dx)<=open
  // A mechanical pedal sets a minimum pad opening. The cable can
  // go slack against a wider runner. No stored release or latched grip.
  // Cable tension vanishes as soon as the foot lifts. The pedal returns
  // on its own spring, independently of any wood holding the pads apart.
  s.releaseTravel=move(s.releaseTravel||0,+!!s.releaseHeld,DT/(s.releaseHeld?.16:.085))
  const u=s.releaseTravel
  const cable=s.releaseHeld?rest+(open-rest)*u*u*(3-2*u):rest
  s.releaseActive=!!s.releaseHeld && u>0
  const a=half+dx,b=half-dx
  const present=valid && Math.abs(dx)<.078
  const left=present?contactGap(a,dz):rest
  const right=present?contactGap(b,dz):rest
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
  const at=present?Math.min(centre(a),centre(b)):0
  const contact=fits && cable<Math.min(a,b) && dz<=at &&
    Math.abs(s.jawLeft-a)<.0004 && Math.abs(s.jawRight-b)<.0004
  // Ease in the contact patch over the last 12 mm past the rounded
  // edge. On slip the available area diminishes as the runner exits.
  const area=clamp((at-dz)/.012,0,1)
  const padForce=gap=>2480+springRate*(gap-rest)
  s.gripN=contact?area*texture*(padForce(a)+padForce(b)):0
  // On entry the leading corners push against the curved grippers.
  // Differentiate the cam/runner contact to get the opening per metre
  // of axial travel. A rolling face and its linkage reduce that effort.
  // The truck must overcome the springs or push the whole pallet away.
  const entry=(gap,edge,jaw)=>{
    if(!present || gap<=rest || gap<=cable || jaw>gap+.0004 || dz<=centre(gap))return 0
    const x=Math.max(0,gap+tooth-edge)
    const rise=dz-centre(gap)
    const leverage=1/(1/Math.tan(camAngle(gap))+x/rise)
    return .26*padForce(gap)*Math.min(1,leverage)
  }
  s.entryN=entry(left,a,s.jawLeft)+entry(right,b,s.jawRight)
  s.gripDepth=s.entryN?dz:at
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
  const armWorld=new V(offset,-.019,-s.gripDepth).applyQuaternion(q)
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
