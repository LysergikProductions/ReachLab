import { clamp, DT } from './spec.js'
import { reachMotorAmps, reachNPerAmp } from './tractionMeter.js'

// Estimated 7500 current map, expressed as equivalent tread force in N.
// The scale stands in for lift pressure. Use only mast and reach position,
// indicated load and requested direction. Power-unit-first torque unloads
// the drive, particularly with a high or extended load. Keep headroom for
// rapid weight transfer on a lever reversal.
export function reachEffort(s, direction, plug) {
  const load = clamp(s.netKg / s.spec.cap, 0, 1)
  const high = Math.max(0, s.h - .6)
  const leverage = 1 + (.04 + .18 * load) * high + (.1 + .9 * load) * s.reach / s.spec.reach
  if (plug) return (direction < 0 ? 7200 - 1200 * load : 7900 - 700 * load) / leverage
  // Switching off travel limits bypasses height and reach derating.
  // The current calibration for the selected payload still applies.
  return (7400 - (direction < 0 ? 275 * load : 0)) / (s.cfg.limits ? leverage : 1)
}

// Encoder and torque-current observer. All speeds are shaft readings
// referred to tread m/s. No tyre forces or ground velocities enter here.
const encoder = w => w.rpm * Math.PI * w.radius / 30
export function sampleTraction(s, w) {
  const shaft = encoder(w)
  const acceleration = (shaft - w.shaftSpeed) / DT
  w.shaftSpeed = shaft
  // Motor effort less reflected inertia estimates the resisting load,
  // including bearing and rolling drag. Avoid a division by speed at zero.
  const f = Math.round(reachMotorAmps(w.driveForce)) * reachNPerAmp
  const alpha = DT / (.035 + DT)
  w.roadForce += alpha * (f - w.spinMass * acceleration - w.roadForce)
  const mass = s.spec.mass + s.spec.battery + s.spec.operator + s.netKg
  w.excessAccel += alpha * (acceleration - f / mass - w.excessAccel)
  // Two passive load-wheel encoders give forward motion and yaw rate.
  // Project the drive's offset and wheelbase onto its steer heading.
  const l = encoder(s.wheels[0]), r = encoder(s.wheels[1])
  const yaw = (r - l) / (2 * s.spec.front)
  const path = ((l + r) / 2 + w.x * yaw) * Math.cos(w.steer) - s.spec.wheelbase * yaw * Math.sin(w.steer)
  w.errorRate = (shaft - path - w.encoderError) / DT
  w.encoderError = shaft - path
}

function reset(w) {
  w.tractionState = 'normal'
  w.tractionScale = 1
  w.tractionTime = w.tractionLimit = w.tractionDirection = 0
}

// The current ceiling acts before pack limiting and before the coupled
// contact solve. It never commands an RPM or a chassis velocity.
export function limitTraction(w, lever, ramped = false) {
  const dir = Math.sign(lever)
  if ((w.brakeMode !== 'plug' && w.brakeMode !== 'drive') ||
      (w.tractionDirection && dir !== w.tractionDirection)) return reset(w)
  const error = dir * w.encoderError
  const request = w.maxP / DT
  if (w.tractionState === 'normal') {
    // A speed ramp can let the tread pull away too gradually to trip
    // the acceleration test. Watch for a large encoder mismatch under
    // power too. Both paths must survive the same 180 ms spin window.
    const runaway = ramped && w.brakeMode === 'drive' && error > Math.max(.22, .15 * Math.abs(w.shaftSpeed))
    if (!(dir * w.shaftSpeed > .04 && dir * w.roadForce > 45 &&
        ((dir * w.excessAccel > 1.5 && error > .12) || runaway))) return
    w.tractionState = 'spin'
    w.tractionDirection = dir
    w.tractionTime = 0
  }
  if (w.tractionState === 'spin') {
    // Let the tyre break away first. A brief spike can clear on its own.
    if (error < .045) return reset(w)
    w.tractionTime += DT
    if (w.tractionTime < .18) return
    w.tractionState = 'reduce'
    w.tractionLimit = request
    w.tractionTime = 0
  }
  if (w.tractionState === 'reduce') {
    // Bleed off current until the shaft and rolling reference agree.
    const target = Math.max(0, .5 * dir * w.roadForce)
    w.tractionLimit += Math.min(0, target - w.tractionLimit) * (1 - Math.exp(-DT / .3))
    w.tractionTime = error < .045 ? w.tractionTime + DT : 0
    if (w.tractionTime >= .08) w.tractionState = 'recover'
  } else {
    // Probe for more torque as grip returns. Check small amounts of
    // renewed overspeed before allowing another full-power launch.
    // Damping on the change in encoder disagreement prevents repeated
    // surges against the same wet patch. Allow ordinary tyre creep.
    const rate = 160000 * (.025 - error) - 9500 * dir * w.errorRate
    w.tractionLimit = Math.max(0, w.tractionLimit + DT * clamp(rate, -24000, 3200))
    if (w.tractionLimit >= request) return reset(w)
  }
  w.tractionScale = Math.min(1, w.tractionLimit / request)
  w.maxP *= w.tractionScale
}
