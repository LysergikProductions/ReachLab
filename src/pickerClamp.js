// Wide automatic pallet clamp. The 5000 Series option accepts a centre
// stringer from 31.75 to 127 mm. Dimensions and spring response below are
// estimated. Coordinates are metres from the heel in the fork frame.
import {DT,clamp,move,palletPocket} from './spec.js'
import {isBlockPallet,runnerWidth,halfDepth} from './palletDims.js'
import {inPocket} from './geometry.js'

export const stud=.120, arm=.085, tooth=.0235, rest=.012, open=.070
export const camAngle=gap=>Math.acos(clamp((stud-tooth-gap)/arm,-1,1))
const depth=.129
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
export function updateLatch(s,initial=false){
  const box=s.pickup?.box||s.near
  const p=s.load||box?.p
  const width=runnerWidth(p)
  const r=width && !s.tip ? (s.load||inPocket(s,p)) : null
  const az=r?(s.load?p.az||0:p.yaw-s.yaw()):0
  const dz=r?.dz||0
  const align=Math.abs(Math.sin(az))<.04
  const valid=!!r && align && (s.load||r.ok) && dz>=-.045 && dz<.32
  // Resolve the centre line at the cam, independently of cargo CoG.
  const dx=valid?(r.dx||0)+(halfDepth(p)+dz-.08)*Math.tan(az):0
  const half=width/(2*Math.max(.95,Math.abs(Math.cos(az))))
  const id=p?.uid??p?.id
  const same=valid && s.lockUID!=null && s.lockUID===id
  const fits=valid && width>=.03175 && width<=.127+1e-9 &&
    half-Math.abs(dx)>=rest && half+Math.abs(dx)<=open
  if(!valid || dz>.285 || id!==s.releasedUID)s.releasedUID=null
  const released=s.releasedUID!=null
  s.releaseTravel=move(s.releaseTravel||0,+released,DT/.16)
  // The two cables take up from their current bites so even the widest
  // stringer gets the full release stroke. Once clear, let the springs
  // snap back independently of the pedal.
  const u=s.releaseTravel, pull=u*u*(3-2*u)
  const cable=from=>released?from+(open-from)*pull:rest
  const a=half+dx,b=half-dx
  const present=valid && Math.abs(dx)<.078
  const left=present?contactGap(a,dz):rest
  const right=present?contactGap(b,dz):rest
  spring(s,'jawLeft','jawLeftV',Math.max(left,cable(s.releaseLeft)),initial)
  spring(s,'jawRight','jawRightV',Math.max(right,cable(s.releaseRight)),initial)
  s.clampWidth=present?width:0
  s.clampX=r?.dx||0
  s.clampZ=dz
  s.clampYaw=az
  s.clampBlock=isBlockPallet(p)
  s.clampFloor=s.load?(s.flex?.origin?.y||0)-palletPocket:-(r?.top??palletPocket)
  const contact=Math.abs(s.jawLeft-a)<.0004 && Math.abs(s.jawRight-b)<.0004
  const next=!!(fits && !released && (same ? Math.abs(dz)<.052 : Math.abs(dz)<.036 && contact))
  if(next&&!s.palletLocked)s.note('Centre stringer locked')
  s.palletLocked=next
  s.lockUID=next?id:null
}
