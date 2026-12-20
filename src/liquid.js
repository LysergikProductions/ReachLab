// SI, axes of the tote. Local y is measured from the bottom of the pallet.
// SCHÜTZ ECOBULK LX 1000, wood base. Interior geometry and tare split are
// estimates. See LIQUID.md for the measurements, derivation and limits.
import { DT, G, clamp, palletPocket } from './spec.js'

export const TARE = 60,
  CAPACITY = 1000 // kg empty, L nominal
export const TANK_FLOOR = 0.18,
  TANK_HEIGHT = 0.93,
  TANK_WIDTH = 0.94
export const TANK_DEPTH = CAPACITY / 1000 / (TANK_WIDTH * TANK_HEIGHT)
const W = TANK_WIDTH,
  D = TANK_DEPTH,
  H = TANK_HEIGHT
const baseMass = 27,
  shellMass = TARE - baseMass
const baseY = 0.075,
  shellY = TANK_FLOOR + H / 2
const tareMoment = baseMass * baseY + shellMass * shellY
const damping = 0.14

// Equivalent box lengths representing 12 times each central second moment.
// Tare is a uniform base plus a thin rectangular perimeter, water is a prism.
// Frozen at the chosen fill. The centroid itself moves each tick.
function equivalentWidth(outside, span, transverse, kg) {
  const perimeter = (outside ** 2 * (outside + 3 * transverse)) / (outside + transverse)
  return Math.sqrt((baseMass * outside ** 2 + shellMass * perimeter + kg * span ** 2) / (TARE + kg))
}
function mode(span, h) {
  const k = Math.PI / span
  return k * Math.tanh(k * h)
}

export function initTank(p, fill = p.fill ?? 60) {
  const f = clamp(Number.isFinite(fill) ? fill : 60, 0, 100)
  const h = H * (f / 100),
    kg = (CAPACITY / 100) * f // nominal water, 1 kg/L
  const levelY = TANK_FLOOR + h / 2
  const centre = (tareMoment + kg * levelY) / (TARE + kg)
  const heightMoment =
    baseMass * (0.15 ** 2 + 12 * (baseY - centre) ** 2) +
    shellMass * (H ** 2 + 12 * (shellY - centre) ** 2) +
    kg * (h ** 2 + 12 * (levelY - centre) ** 2)
  return Object.assign(p, {
    kind: 'ibc',
    fill: f,
    mass: TARE + kg,
    height: 1.16,
    depth: 0.6,
    lateral: 0,
    cargoY: centre - palletPocket,
    inertiaW: equivalentWidth(1, W, 1.2, kg),
    inertiaH: Math.sqrt(heightMoment / (TARE + kg)),
    inertiaD: equivalentWidth(1.2, D, 1, kg),
    surfaceY: TANK_FLOOR + h,
    slopeX: 0,
    slopeZ: 0,
    sloshX: 0,
    sloshZ: 0,
    rateX: 0,
    rateZ: 0,
    waveKX: mode(W, h),
    waveKZ: mode(D, h),
    levelCargoY: centre - palletPocket,
  })
}

// Integrate the free surface exactly over the rectangular footprint. A
// partly dry floor, or contact with the lid, must not change fluid mass.
// For high fills we compute the reflected air pocket and use its complement.
// The maximum surface rise is H, so only one clipping plane is needed.
function surface(p) {
  const x = p.slopeX,
    z = p.slopeZ
  const h = H * (p.fill / 100),
    low = Math.min(h, H - h)
  const ax = Math.abs(x) * W,
    az = Math.abs(z) * D
  const a = Math.max(ax, az),
    b = Math.min(ax, az),
    half = (a + b) / 2
  let mx,
    mz,
    variance,
    offset = low
  if (half <= low) {
    mx = (x * W ** 2) / 12
    mz = (z * D ** 2) / 12
    variance = x * mx + z * mz
  } else {
    // On a unit square measured from the high corner, column height is
    // max(0, peak - a*u - b*v). Find peak from its known mean low, then
    // integrate first moments about the centre and mean squared height.
    let peak, major, minor, square
    if (low <= (b * b) / (6 * a)) {
      // Wet triangle.
      peak = Math.cbrt(6 * a * b * low)
      major = low * (0.5 - peak / (4 * a))
      minor = low * (0.5 - peak / (4 * b))
      square = (low * peak) / 2
    } else if (low <= (a - b) * 0.5 + (b * b) / (6 * a)) {
      // Wet trapezoid. Also covers a slope along just one axis.
      const mid = Math.sqrt(2 * a * low - (b * b) / 12)
      peak = mid + b / 2
      square = (mid * (mid * mid + (b * b) / 4)) / (3 * a)
      major = 0.5 * (low - square / a)
      minor = (mid * b) / (12 * a)
    } else {
      // A small dry triangle. Its mean correction is t³/(6ab).
      // Newton derivative is at least 1/2 across this entire interval.
      const k = 1 / (6 * a * b)
      let t = half - low
      for (let i = 0; i < 5; i++) t -= (t - k * t ** 3 + low - half) / (1 - 3 * k * t ** 2)
      peak = 2 * half - t
      const over = k * t ** 3
      major = a / 12 - over * (0.5 - t / (4 * a))
      minor = b / 12 - over * (0.5 - t / (4 * b))
      square = (peak - half) ** 2 + (a * a + b * b) / 12 - (over * t) / 2
    }
    mx = Math.sign(x) * W * (ax >= az ? major : minor)
    mz = Math.sign(z) * D * (ax >= az ? minor : major)
    variance = Math.max(0, square - low * low)
    offset = peak - half
  }
  p.surfaceY = TANK_FLOOR + (h > H / 2 ? H - offset : offset)
  const scale = CAPACITY / (H * p.mass)
  p.sloshX = p.lateral = mx * scale
  p.sloshZ = mz * scale
  p.depth = 0.6 - p.sloshZ
  p.cargoY = p.levelCargoY + 0.5 * variance * scale
}

// Pass the acceleration of the container plus (0,G,0), expressed in its
// own frame. At rest, a tilted tank settles to a horizontal free surface.
// First rectangular gravity mode in each direction, NASA SP-106 eq. 2.13b.
// Use only scalar state so copying the payload also clones its wave history.
export function stepTank(p, ax, ay, az, dt = DT) {
  if (!(p.fill > 0 && p.fill < 100) || !(dt > 0)) return p
  const g = clamp(ay, 0, 2 * G)
  const drive = Math.min(1, (H * g) / Math.max(1e-12, Math.abs(ax) * W + Math.abs(az) * D))
  const drag = 2 * damping * Math.sqrt(Math.max(0.05 * G, g))
  const n = Math.max(1, Math.ceil(dt * 60)),
    sub = dt / n
  for (let i = 0; i < n; ++i) {
    p.rateX -= sub * (p.waveKX * (ax * drive + g * p.slopeX) + drag * Math.sqrt(p.waveKX) * p.rateX)
    p.rateZ -= sub * (p.waveKZ * (az * drive + g * p.slopeZ) + drag * Math.sqrt(p.waveKZ) * p.rateZ)
    p.slopeX += sub * p.rateX
    p.slopeZ += sub * p.rateZ
    const rise = W * Math.abs(p.slopeX) + D * Math.abs(p.slopeZ)
    if (rise > H) {
      // Limit the crest-to-trough range and absorb outward motion at
      // the limit. Components already returning to level remain free.
      p.slopeX *= H / rise
      p.slopeZ *= H / rise
      if (p.slopeX * p.rateX > 0) p.rateX = 0
      if (p.slopeZ * p.rateZ > 0) p.rateZ = 0
    }
  }
  surface(p)
  return p
}
