// Keyboard steering uses one second of drive-wheel speed, sampled once per
// completed physics step. All samples are magnitudes, including in reverse.
import { TPS } from './spec.js'
import { driveIndex } from './wheels.js'

export const baseRate = 1.6 // rad/s
export function steeringRate(rpm) {
  // 100 rpm is a scale parameter. There is no speed band or hard cutoff.
  const x = rpm / 100
  return baseRate * (0.25 + 0.75 / (1 + x*x))
}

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
