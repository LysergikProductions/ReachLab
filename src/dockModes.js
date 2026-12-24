import {barLoad} from './barLoad.js'
// Project the 4250 carriage weight and two independent blade wrenches
// onto the eight unit cases solved by test/strain-study/dock-bars.js.
import {dockSection as section} from './flex.js'
import {DEG, dockTruck as t} from './spec.js'
export const dockScales={stressScale:16,rotationScale:2.5e5,forceScale:10}

export function dockModes(gauges) {
  const a=gauges.tilt*DEG,c=Math.cos(a),s=Math.sin(a)
  const modes=[c,s]
  for(const b of [gauges.flex.left,gauges.flex.right]){
    const {down,forward,moment}=barLoad(b,t,section,t.shank/2,c,s)
    modes.push(down/8000,forward/1000,moment/4000)
  }
  return modes
}
