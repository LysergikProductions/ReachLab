// Aisle wire steering for the 5500. The two sensor stations read the
// same straight segment. Only the drive swivel and travel request are
// controlled here. The contact solver still moves the vehicle.
import { guidePaths, guideSlowDistance } from './guidePaths.js'
import { DT, DEG, clamp } from './spec.js'
import { resetSteeringRamp } from './steeringKeys.js'

// 1031794/001E §3 GuideSet and Acquire defaults, SI units.
const acquire = .44704
const slowDistance = .04064, stopDistance = .0762
const slowAngle = 1.6 * DEG, stopAngle = 3 * DEG
// Approximate near-wire envelope, antenna positions and settling times.
// The near coils can pick up a signal at either end before the second
// receiver enters the aisle. Both ends must agree for a lock.
const near = .165, entryAngle = 10 * DEG
const tractor = -.12, load = 1.51
const centre = .013, dwell = .8

export function manualGuidance() {
  return { mode:'off', elapsed:0, path:-1, detected:false, offset:0, heading:0, tractor:0, load:0,
    settled:0, slow:false, end:0, exit:0, reason:'', direction:0 }
}

export function toggleGuidance(s) {
  if (!s.picker) return
  const g = s.guidance
  if (g.mode !== 'off') {
    s.guidance = manualGuidance()
    return 'Manual steering'
  }
  if (s.powerLoss || s.pack.depleted || s.tip) return 'Wire guidance unavailable'
  g.mode = 'search'
  g.elapsed = 0
  return 'Seeking wire · Steer along the groove'
}

export function guided(s) {
  const m = s.guidance?.mode
  return m === 'locked' || m === 'acquiring' || m === 'lost'
}

export function wireLimit(g) {
  if (!g || g.mode === 'off') return Infinity
  if (g.mode === 'lost') return 0
  return g.mode !== 'locked' || g.slow || g.end ? acquire : Infinity
}

function lose(g, reason) {
  g.mode = 'lost'
  g.elapsed = 0
  g.reason = reason
  g.detected = false
  g.slow = false
  g.end = 0
}

export function readGuide(s, u) {
  s.guidance.elapsed += DT
  const g = s.guidance
  if (u.powerLoss || s.pack.depleted || s.tip) {
    if (g.mode !== 'off' || g.detected) s.guidance = manualGuidance()
    return
  }
  if (g.mode === 'lost') return
  // Signed distance measured toward chassis +X. Local -Z is forks
  // first, positive along world X at the Order 01 spawn.
  const yaw = s.yaw()
  const side = yaw < 0 ? 1 : -1
  const heading = yaw + side * Math.PI / 2
  const sin = Math.sin(heading), dx = side * Math.cos(heading)
  const tx = s.o.x + tractor * dx, lx = s.o.x + load * dx
  if (g.mode === 'off' || g.mode === 'search') {
    g.detected = false
    g.path = -1
    if (Math.abs(heading) > entryAngle) return
    for (let i = 0; i < guidePaths.length; i++) {
      const line = guidePaths[i]
      const rear = (s.o.z - line.z) * side
      if (Math.abs(rear) > near + load * Math.abs(sin)) continue
      if ((tx >= line.xMin && tx <= line.xMax && Math.abs(rear - tractor*sin) <= near) ||
          (lx >= line.xMin && lx <= line.xMax && Math.abs(rear - load*sin) <= near)) {
        g.detected = true
        g.path = i
        break
      }
    }
    if (!g.detected || g.mode === 'off' || s.groundSpeed > acquire + .025) return
    g.mode = 'acquiring'
    g.elapsed = 0
  }
  const path = guidePaths[g.path]
  const rear = (s.o.z - path.z) * side
  g.tractor = rear - tractor * sin
  g.load = rear - load * sin
  g.offset = (g.load + g.tractor) * .5
  g.heading = Math.asin(clamp((g.tractor - g.load) / (load - tractor), -1, 1))
  const angle = Math.abs(g.heading), distance = Math.abs(g.offset)
  const both = Math.min(tx, lx) >= path.xMin && Math.max(tx, lx) <= path.xMax
  if (g.mode === 'acquiring') {
    const hasSignal = (tx >= path.xMin && tx <= path.xMax && Math.abs(g.tractor) <= .36) ||
      (lx >= path.xMin && lx <= path.xMax && Math.abs(g.load) <= .36)
    if (!hasSignal || angle > .32) return lose(g, 'Signal lost')
    const aligned = both && Math.max(Math.abs(g.tractor), Math.abs(g.load)) <= centre &&
      angle <= .6 * DEG && Math.abs(s.steer) < .045
    g.settled = aligned ? g.settled + DT : 0
    if (g.settled + 1e-10 < dwell) return
    g.mode = 'locked'
    g.elapsed = 0
  }
  if (!both) return lose(g, 'Wire end')
  if (distance > stopDistance || angle > stopAngle) return lose(g, 'Off wire')
  g.slow = distance > slowDistance || angle > slowAngle
  // Optional paired end magnets, 6.1 m from each wire end. Trigger only
  // outbound. Returning the handle to neutral clears the speed restriction.
  const station = s.o.x + 1.16 * dx
  const zone = station < path.xMin + guideSlowDistance ? -1 :
    station > path.xMax - guideSlowDistance ? 1 : 0
  const outbound = zone && zone * dx * (u.drive || 0) > 0
  if (!zone || (u.drive && !outbound)) g.exit = 0
  if (!u.drive || !outbound) g.end = 0
  if (outbound && g.exit !== zone) g.end = g.exit = zone
}

// A rear-steered bicycle has front-axle cross-track derivative
// -sin(heading) per metre travelled. Proportional offset and heading
// feedback damp that error in both directions. Change the damping sign
// at the actual reversal, including while plugging or coasting.
export function steerOnWire(s, u) {
  const g = s.guidance
  s.centring = false
  resetSteeringRamp(s)
  if (s.powerLoss || s.tip || s.deadmanTime > 0) return
  const length = s.spec.wheelbase
  const lateral = g.tractor - (length - tractor) * Math.sin(g.heading)
  const sign = Math.abs(s.speed) > .025 ? Math.sign(s.speed) : Math.sign(u.drive || 0) || g.direction || -1
  g.direction = sign
  const response = .78 + .19 * Math.abs(s.speed)
  const correction = length * (lateral / (response * response) - 2 * sign * g.heading / response)
  const target = g.mode === 'lost' ? 0 : clamp(Math.atan(correction), -.50, .50)
  // The steering motor turns, but the encoder disc remains in the
  // operator's hand. Never force an angle or translate the chassis.
  s.steer += clamp(target - s.steer, -1.6 * DT, 1.6 * DT)
}
