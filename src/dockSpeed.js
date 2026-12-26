// 4250 turn-speed controller. Settings use degrees and km/h, solver values
// are radians and m/s. The three breakpoints and reduced limits are estimates.
import { def, DEG, DT } from './spec.js'

// Time in simulated seconds. Keep elapsed time in seconds across tick rates.
const rampSeconds = 1.5

export function configureTurnBands(c) {
  const {turnAngle1:a, turnAngle2:b, turnAngle3:d, turnSpeed1:v, turnSpeed2:w, turnSpeed3:x} = c
  if (![a,b,d].every(Number.isFinite) || !(1 <= a && a < b && b < d && d <= 87)) {
    c.turnAngle1 = def.turnAngle1
    c.turnAngle2 = def.turnAngle2
    c.turnAngle3 = def.turnAngle3
  }
  if (![v,w,x].every(Number.isFinite) || !(.5 <= x && x < w && w < v && v <= 12.8)) {
    c.turnSpeed1 = def.turnSpeed1
    c.turnSpeed2 = def.turnSpeed2
    c.turnSpeed3 = def.turnSpeed3
  }
}

export function resetTurnLimit(s) {
  s.turnFrom = s.turnTarget = s.turnCap = s.spec.travelMax
  s.turnTime = rampSeconds
  return s.turnCap
}

export function stepTurnLimit(s) {
  const c = s.cfg
  if (!c.limits) return resetTurnLimit(s)
  // While both steering tyres are clear, keep the last grounded limit.
  // An unloaded swivel must not change front drive torque or launch yaw.
  if (s.wheels[2].gap > 0 && s.wheels[3].gap > 0) return s.turnCap
  // Use the actual rear swivel position after steering has been integrated.
  // The spinner can continue rotating against the stops.
  const a = Math.abs(s.steer)
  const next = a >= c.turnAngle3 * DEG ? c.turnSpeed3 / 3.6
             : a >= c.turnAngle2 * DEG ? c.turnSpeed2 / 3.6
             : a >= c.turnAngle1 * DEG ? c.turnSpeed1 / 3.6 : s.spec.travelMax
  if (next !== s.turnTarget) {
    // A second crossing or reversal starts at the current interpolated cap.
    s.turnFrom = s.turnCap
    s.turnTarget = next
    s.turnTime = 0
  }
  if (s.turnTime < rampSeconds) {
    const time = s.turnTime + DT
    s.turnTime = time >= rampSeconds - 1e-10 ? rampSeconds : time
    const t = s.turnTime / rampSeconds
    const eased = t * t * (3 - 2 * t)
    s.turnCap = t === 1 ? next : s.turnFrom + (next - s.turnFrom) * eased
  }
  return s.turnCap
}

// Path speed is at the rear steering pivot, the same point reported as
// Ground in the HUD. Its horizontal magnitude remains meaningful at lock
// when longitudinal speed approaches zero and the inner drive reverses.
// Reduce the common path command for overspeed before projecting it onto
// each front contact. The tyre and motor solve still controls deceleration.
export function governGroundSpeed(s, request) {
  if (s.turnCap >= s.spec.travelMax || s.limit !== s.turnCap || s.groundSpeed <= s.limit)
    return request
  const ceiling = Math.max(0, s.limit - .5 * (s.groundSpeed - s.limit))
  return Math.sign(request) * Math.min(Math.abs(request), ceiling)
}
