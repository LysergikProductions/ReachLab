// Project the 4250 carriage weight and two independent blade wrenches
// onto the eight unit cases solved by test/strain-study/dock-bars.js.
import {dockSection as section} from './flex.js'
import {G, DEG, dockTruck as t} from './spec.js'
export const dockScales={stressScale:16,rotationScale:2.5e5,forceScale:10}

export function dockModes(gauges) {
  const a=gauges.tilt*DEG,c=Math.cos(a),s=Math.sin(a)
  const modes=[c,s]
  const blade=.625*t.forks*G/2,shank=.375*t.forks*G/2
  const tare=blade*(section.u*c-section.y*s)+shank*(-t.shank/2*c-.272*s)
  for(const b of [gauges.flex.left,gauges.flex.right]){
    const normal=Math.max(0,b.force),down=normal+(blade+shank)*c
    modes.push(down/8000,-down*s/c/1000,(normal*b.at+tare)/4000)
  }
  return modes
}

