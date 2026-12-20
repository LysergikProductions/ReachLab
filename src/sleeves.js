// Approximation of a pair of closed steel sleeves. The level upper face
// remains the zero of the lift gauge. Dimensions and wall gauges are
// simulation estimates, not a manufacturer rating or fit specification.
import { truck, clamp } from './spec.js'

export const sleeve = Object.freeze({
  length: 1.5,
  mass: 50,
  width: 0.122,
  thickness: 0.054,
  taper: 1.23,
  radius: 0.025,
  toe: 0.014,
})
export const forkLength = (cfg) => (cfg?.attachment === 'extensions' ? sleeve.length : truck.forkLength)

export const sleeveHeight = (u) =>
  sleeve.thickness -
  (sleeve.thickness - sleeve.toe) * clamp((u - sleeve.taper) / (sleeve.length - sleeve.taper), 0, 1)
export function sleeveWidth(u) {
  const r = sleeve.radius,
    d = clamp(u - sleeve.length + r, 0, r)
  return sleeve.width - 2 * (r - Math.sqrt(Math.max(0, r * r - d * d)))
}

// In the overlapping region the channel and the blade bend together
// without a bonded-interface parallel-axis term. Beyond the original toe
// only the hollow section carries bending moment. Its assumed internal
// clearance is 104 by 44 mm at the heel.
export function makeSleeveCompliance(E, coreStiffness) {
  const N = 768,
    step = sleeve.length / N
  const I0 = new Float64Array(N + 1),
    I1 = I0.slice(),
    I2 = I0.slice()
  for (let i = 1; i <= N; i++) {
    const x = (i - 0.5) * step
    const w = sleeveWidth(x),
      h = sleeveHeight(x)
    const outerEI = (E * (w * h ** 3 - (w - 0.018) * (h - 0.01) ** 3)) / 12
    const c = step / (outerEI + (x < truck.forkLength ? coreStiffness(x) : 0))
    I0[i] = I0[i - 1] + c
    I1[i] = I1[i - 1] + c * x
    I2[i] = I2[i - 1] + c * x * x
  }
  return function sleeveCompliance(u, a, slope = false) {
    const f = clamp(Math.min(u, a) / step, 0, N)
    const i = Math.min(N - 1, Math.floor(f)),
      r = f - i
    const A = I0[i] + r * (I0[i + 1] - I0[i])
    const H = I1[i] + r * (I1[i + 1] - I1[i])
    return slope ? a * A - H : u * a * A - (u + a) * H + I2[i] + r * (I2[i + 1] - I2[i])
  }
}
