// The 7500's key-driven lock-to-lock sweep. Sign is relative to the key
// being held. A negative angle is unwinding, positive is turning farther.
import { DEG } from './spec.js'
import { baseRate } from './steeringRate.js'

export const unwindFactor = 1.3
export const reachCentreGain = 35 * DEG / baseRate
export const approachWidth = 14 * DEG
export const departureWidth = 18 * DEG

// Two powers on each side give a tight point and a long, gentler shoulder.
// Both the slope and curvature vanish where each side meets its plateau.
// Keep the point at zero, even though each side has a different slope.
export function sweepGain(x) {
  if (x <= -approachWidth) return unwindFactor
  if (x >= departureWidth) return 1
  if (x === 0) return reachCentreGain
  if (x < 0) {
    const u = 1 + x / approachWidth
    return unwindFactor - (unwindFactor - reachCentreGain) * (.75*u**3.25 + .25*u**20)
  }
  const u = 1 - x / departureWidth
  return 1 - (1 - reachCentreGain) * (.81*u**3.75 + .19*u**40)
}

// Accumulate ∫dθ/gain(θ) once. A tick then advances by rate × dt in this
// coordinate. Invert the same table so even a 60 TPS step that spans zero
// uses both curves and never loses a fraction of the step to a centre snap.
const h = .005 * DEG
const centre = Math.round(approachWidth / h)
const last = centre + Math.round(departureWidth / h)
const distance = new Float64Array(last + 1)
for (let i=1; i<=last; i++){
  const x = (i-centre)*h
  distance[i] = distance[i-1] + h/6*(1/sweepGain(x-h)+4/sweepGain(x-h/2)+1/sweepGain(x))
}
function coordinate(x) {
  if (x <= -approachWidth) return (x+approachWidth)/unwindFactor
  if (x >= departureWidth) return distance[last]+x-departureWidth
  const index = centre+x/h
  const i = Math.min(last-1, Math.floor(index))
  return distance[i]+(index-i)*(distance[i+1]-distance[i])
}
export function advanceSweep(x, step) {
  const d = coordinate(x)+step
  if (d >= distance[last]) return departureWidth+(d-distance[last])
  if (d <= 0) return -approachWidth+unwindFactor*d
  let lo=0, hi=last
  while (hi-lo>1) {
    const mid=(lo+hi)>>>1
    if (d<distance[mid]) hi=mid
    else lo=mid
  }
  return (lo-centre+(d-distance[lo])/(distance[hi]-distance[lo]))*h
}
