// The old 125 ms truncation made four FPS cap the live clock at 50%
// even when the solver had ample headroom. Admit a larger visible-tab
// gap while bounding the solver bill. Never change the integrator's dt.
import { DT } from './spec.js'
export const maxElapsed = 0.5
export function advanceFixed(bank,step,now=()=>performance.now()) {
  const start=now()
  let count=0
  bank=Math.min(bank,maxElapsed)
  while(bank+1e-10>=DT) {
    bank-=DT
    if(step()===false)return 0
    if(++count%8===0 && now()-start>=32)break
  }
  return Math.max(0,bank)
}
