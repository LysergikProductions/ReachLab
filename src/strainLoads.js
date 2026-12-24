import {barLoad} from './barLoad.js'
// CarriageLab 02.1 load paths, reconciled to the 7500 mass model.
// X forwards, Y upwards, Z operator's right, in the tilted bar frame.
// Shape data in mm and forces in N. The live truck uses m and degrees.
import { section } from './flex.js'
import { DEG, G, truck } from './spec.js'
import { pinSetback, pinHeight } from './pivot.js'

export function strainLoads(gauges, carriage = truck.carriage) {
  const theta = gauges.tilt * DEG
  const c = Math.cos(theta), s = Math.sin(theta)
  const forward = (x,y) => x*c - y*s
  // The front takes 28% of the carriage mass in the main simulator.
  // Split it according to the 38 kg slide + 25 kg tilt frame ratio
  // per side of the wall study. Both 38 kg terms include the bars.
  const k = carriage * 0.28 / 126
  const modes = [k*c, k*s]
  let torque = 2*k*G*(38*forward(62,-225) + 25*forward(-6,-235))
  for (const b of [gauges.flex.left, gauges.flex.right]) {
    const {down,forward:fx,moment}=barLoad(b,truck,section,truck.blade/2,c,s)
    modes.push(down / 8000, fx / 1000, moment / 4000)
    torque += 1000 * (moment + pinSetback*down - pinHeight*fx)
  }
  // Exact projected moment arm of the reconstructed 76.2 mm tilt ram.
  // The pressure is an ideal static cap-end hold, ignoring drag, return
  // chamber pressure, relief limits, hose losses and transient spikes.
  const ex = forward(-11,-476), ey = -11*s - 476*c
  const dx = ex+170, dy = ey+476
  const arm = (ex*dy - ey*dx) / Math.hypot(dx,dy)
  const tiltN = torque / arm
  return {modes, arm, torque, tiltN, tiltMPa: tiltN/(Math.PI*38.1**2)}
}
