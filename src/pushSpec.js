// Coordinates are measured from the front, top, outer edge of the orange beam.
// Local +X points into receiving, +Z to the operator's left when facing west.
// Keep the drawing dimensions and the inferred site dimensions in one place.
import {Vector3 as V, Quaternion} from 'three'
import {depot} from './spec.js'
export const FRONT_X=-14.62, REAR_X=-17.04, railBase=[3.32,5.19,7.06]
export const PB=Object.freeze({
  grade:1/32, length:2.4892, gauge:.8128, rail:.0381, tread:.0254, flange:.03175,
  axleX:.495, axleY:-.0587375, deck:.1222375, half:.6096, halfW:.4492625,
  start:.6436, stroke:1.208, stop:.01905, lip:.0095, plate:.1016,
  tabY:-.101, play:.00397, mass:68, rolling:.00875, keeperGap:.004, keeperN:4500,
})
export const railQ=new Quaternion().setFromAxisAngle(new V(0,0,1),-Math.atan(PB.grade))
export const front=new V(1,0,0).applyQuaternion(railQ), normal=new V(0,1,0).applyQuaternion(railQ)
export const lanes=[]
for (const [d,centre] of depot.docks.entries()) for (const [l,y] of railBase.entries()) for(const k of [1,0,-1]){
  const z=centre+1.40*k, x=FRONT_X
  const label=String(d+1).padStart(2,'0')+'-'+(l+1)+'-'+'RCL'[k+1]
  lanes.push({x,y,z,o:new V(x,y,z),q:railQ,door:d+1,level:l+1,label})
}
export const onLane=(l,x,y,z)=>new V(x,y,z).applyQuaternion(l.q).add(l.o)
export function addPushFixtures(obb, fixed){
  const q=new Quaternion()
  const put=(kind,x,y,z,w,h,d,rot=q)=>{
    const b=obb(new V(x,y,z),rot,w,h,d,kind)
    b.pushFrame=true
    fixed.push(b)
    return b
  }
  for(const z of depot.docks){
    for(const side of [-1,1]){
      const zz=z+side*2.26
      for(const x of [FRONT_X-.065,REAR_X]){
        put('upright',x,3.945,zz,.12,7.89,.12)
        put('guard',x,.23,zz,.22,.46,.22)
      }
      const span=FRONT_X-.065-REAR_X
      for(let n=0;n<5;n++) {
        const y=.34+n*1.46
        put('brace',REAR_X+span/2,y+.73,zz,Math.hypot(span,1.46),.08,.08,
          new Quaternion().setFromAxisAngle(new V(0,0,1),(n%2?-1:1)*Math.atan2(1.46,span)))
      }
    }
    for(const y of railBase){
      put('pushback beam',FRONT_X-.065,y-.09,z,.13,.18,4.4)
      put('pushback beam',REAR_X,y-.09+(FRONT_X-REAR_X)*PB.grade,z,.13,.18,4.4)
    }
  }
  put('brace',FRONT_X-.065,railBase[1]-.068,57.5,.08,.08,2.36)
  put('stop sign',FRONT_X-.035,4.44,57.5,.07,1.15,1.15)
  for(const [i,l] of lanes.entries()){
    const make=(kind,x,y,z,w,h,d)=>{
      const p=onLane(l,x,y,z)
      const b=put(kind,p.x,p.y,p.z,w,h,d,l.q)
      b.lane=i
      return b
    }
    for(const side of [-1,1]){
      const z=side*PB.gauge/2
      const rail=make('shelf',-PB.length/2,PB.rail/2,z,PB.length,PB.rail,PB.rail)
      rail.track=true
      const underside=PB.deck+PB.tabY+.003175+PB.keeperGap
      for(const [x,length] of [[-.0992,.1524],[-1.25,.3048]]) {
        make('keeper',x,underside+.003175,side*.4693,length,.00635,.03175)
        make('keeper',x,(underside+.012)/2,side*.482,length,underside-.012,.00635)
      }
      make('pallet stop',-.012,.03925,z,.012,.0485,.132)
      make('rear stop',-2.471,.08155,z,.01905,.0869,.1016)
    }
  }
}
