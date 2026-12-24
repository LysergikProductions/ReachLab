// Keyboard and touch arrows share both curves with the wheel inspector.
import { TPS } from './spec.js'
import { driveIndex } from './wheels.js'

export const baseRate = 1.6 // rad/s
export function steeringRate(rpm) {
  // 100 rpm is a scale parameter. There is no speed band or hard cutoff.
  const x = rpm / 100
  return baseRate * (0.25 + 0.75 / (1 + x*x))
}

// Use the Ground gauge at the steering axle, including lateral motion.
// The 9 km/h scale and 40% asymptote are simulator tuning choices.
export function reachSteeringRate(kmh) {
  const x = kmh / 9
  return baseRate * (.40 + .60 / (1 + x*x))
}
const groundCurve = {
  input: s => s.groundSpeed * 3.6, rate: reachSteeringRate, unit: 'km/h', step: 5
}
const driveCurve = {
  input: s => s.driveRpmSMA, rate: steeringRate, unit: 'rpm', step: 100
}
export const steeringCurve = s => s.dock || s.picker ? driveCurve : groundCurve
export function keySteeringRate(s) {
  const curve = steeringCurve(s)
  return curve.rate(curve.input(s))
}

// Retain one second of absolute drive RPM on all models.
export function resetDriveRpm(s) {
  // Before starting, the truck has been stationary for the entire window.
  s.rpmSamples = new Float64Array(TPS)
  s.rpmCursor = s.rpmSum = s.rpmBlock = s.driveRpmSMA = 0
}

export function sampleDriveRpm(s) {
  const ring = s.rpmSamples
  const left = Math.abs(s.wheels[driveIndex(s)].rpm)
  // On the 4250 the inside drive can spin backwards in a tight turn.
  const rpm = s.dock ? (left + Math.abs(s.wheels[1].rpm)) * 0.5 : left
  const i = s.rpmCursor
  s.rpmSum += rpm - ring[i]
  ring[i] = rpm
  s.rpmBlock += rpm
  s.rpmCursor = i + 1
  if (s.rpmCursor === ring.length) {
    // Rebase every wrap to bound cumulative floating-point drift, O(1) per tick.
    s.rpmSum = s.rpmBlock
    s.rpmBlock = s.rpmCursor = 0
  }
  s.driveRpmSMA = Math.max(0, s.rpmSum) / ring.length
  return s.driveRpmSMA
}
