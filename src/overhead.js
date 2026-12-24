// Fixed warehouse members in metres. Build both the steelwork instances
// and the contact fixtures from these spans, including the open truss webs.
import {Quaternion, Vector3 as V} from 'three'
import {warehouse} from './spec.js'

const {west,east,north,south} = warehouse
const width = east-west, depth = south-north
const cx = (west+east)/2, cz = (north+south)/2
const pipeY = 10.574, pipeRadius = .052
export const overheadBottom = pipeY-pipeRadius

// The long local axis of a diagonal is Y, like the square rods in art.js.
const run = width/60, rise = 12.07-11.06
const webLength = Math.hypot(run,rise)
const webRotation = [-1,1].map(sign => new Quaternion().setFromUnitVectors(
  new V(0,1,0), new V(run,sign*rise,0).normalize()))

export function forEachOverhead(emit) {
  emit({kind:'ceiling',part:'sheet',x:cx,y:12.3,z:cz,w:width,h:.1,d:depth})
  for (let z=north+2; z<south; z+=6) {
    for (const y of [11.05,12.06])
      emit({kind:'rafter',part:'chord',x:cx,y,z,w:width,h:.143,d:.161})
    for (let j=0; j<60; j++) {
      const x = west+(j+.5)*run
      emit({kind:'rafter',part:'web',x,y:(11.06+12.07)/2,z,
        w:.091,h:webLength,d:.091,rotation:webRotation[j%2]})
    }
    for (let x=west+3; x<east; x+=7) {
      emit({kind:'light',part:'housing',x,y:10.886,z,w:2.78,h:.183,d:.659})
      for (const side of [-1,1])
        emit({kind:'light',part:'lens',x,y:10.773,z:z+.143*side,w:2.63,h:.059,d:.214})
    }
  }
  for (let x=west+1; x<east; x+=2)
    emit({kind:'rafter',part:'purlin',x,y:12.157,z:cz,w:.09,h:.147,d:depth})
  for (let x=west+4; x<east; x+=13)
    emit({kind:'pipe',part:'pipe',x,y:pipeY,z:cz,w:2*pipeRadius,h:2*pipeRadius,d:depth,pipeRadius})
}

export function addOverheadFixtures(obb, fixed) {
  const identity = new Quaternion()
  forEachOverhead(({kind,x,y,z,w,h,d,rotation,pipeRadius}) => {
    const b = obb(new V(x,y,z),rotation || identity,w,h,d,kind)
    b.overhead = true
    // The enclosing box only bounds a round pipe for the spatial query.
    if (pipeRadius) b.pipeRadius = pipeRadius
    fixed.push(b)
  })
}
