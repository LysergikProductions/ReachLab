// The carriage and telescope share the hoist but do not move in lockstep.
// Free height comes from the selected mast table. Transition travel, flow
// law and deceleration below are simulator estimates, see MODEL.md.
import { truck as T, pickerTruck, stretch, clamp, move, DT, payloadKg, stageHeight } from './spec.js'

const takeup = 0.012
const ease = (p) => p * p * (3 - 2 * p)
export const approachAccel = 3.6
export const releaseDecel = 2.58

export function resetMast(s) {
  s.mastDX = s.mastDZ = s.mastVX = s.mastVZ = 0
  s.modeVX = s.modeVZ = s.lastReachSpeed = s.lastSideSpeed = 0
  s.spool = s.priming = 0
  s.stageProgress = +(s.h - s.slack > stageHeight(s.spec || T))
  s.stageDemand = s.stageFlow = s.stageRate = 0
  s.transferring = s.stageLatched = false
  s.mastHits ??= 0
  s.mastDir = s.mastStrength = 0
  s.floorHits ??= 0
  s.floorStrength = 0
  s.lastFloor = s.lastClang = -Infinity
}

// Dynamic deflection about the installed, statically loaded mast position.
// One bending mode in each horizontal direction. The steel, carriage and
// load share these displacements in inertia.js, collision and rendering.
// Scalar state makes a prediction branch independent of the live truck.
export function stepSway(s) {
  const t = s.spec || T, handoff = stageHeight(t)
  const ax = (s.act.shift - s.lastSideSpeed) / DT
  const az = (s.lastReachSpeed - s.act.reach) / DT
  s.lastSideSpeed = s.act.shift
  s.lastReachSpeed = s.act.reach
  const x = s.mastDX, z = s.mastDZ
  if (s.h <= handoff || s.tip) {
    s.mastVX = s.mastVZ = s.modeVX = s.modeVZ = 0
    if (s.tip) return false
    s.mastDX = s.mastDZ = 0
    return !!(x || z)
  }
  // Inverse cantilever stiffness scales with unsupported length cubed.
  // 78 kN/m at maximum lift and 0.19 damping ratio are estimates.
  // The section overlap near free lift suppresses excitation smoothly.
  const mass = payloadKg(s) + (s.toolKg || 0)
  const modal = mass + s.cfg.carriage + t.forks + (s.picker ? s.cfg.operator + 248 + 310*.25 : s.dock ? 180 + 220 * .5 ** 2 : 198 + 247 * 0.45 ** 2)
  // Start from equal EI and scale the cantilever by actual length, then
  // allow extra compliance for the trunnion supports. Neither stiffness
  // nor damping has been measured on a 4250.
  const C = modal * (s.h / T.lift) ** 3 / (s.dock ? 64000 : 78000)
  const excitation = ease(Math.min(1, (s.h - handoff) / 0.85))
  const ratio = (mass + t.forks + (s.picker ? 1 : s.dock ? .6 : .38) * s.cfg.carriage) / modal
  // A vertical acceleration at an eccentric load produces a bending
  // moment. Its equivalent tip force on a cantilever is 3 M / (2 h).
  const lifting = 1.5 * clamp(s.hAccel, -4, 4) / s.h
  const fx = s.accBody.x + ratio * (clamp(ax, -1.4, 1.4) - lifting * (s.shift + (s.load?.lateral || 0)))
  const fz = s.accBody.z + ratio * (clamp(az, -2.8, 2.8) + lifting * (0.23 + s.reach + (s.load?.depth || 0.42)))
  if (!x && !z && !s.modeVX && !s.modeVZ && Math.abs(fx) + Math.abs(fz) < 0.0001) {
    s.mastVX = s.mastVZ = 0
    return false
  }
  // Exact constant-forcing damped response. Integrating this mode with
  // explicit Euler at the slower rates injects energy near free lift.
  const w = 1 / Math.sqrt(C), d = 0.19 * w, b = Math.sqrt(w * w - d * d)
  const e = Math.exp(-d * DT), u = e * Math.cos(b * DT), v = e * Math.sin(b * DT) / b
  const tx = clamp(-C * fx * excitation, -0.068, 0.068)
  const tz = clamp(-C * fz * excitation, -0.068, 0.068)
  const dx = tx + (u + d * v) * (x - tx) + v * s.modeVX
  const dz = tz + (u + d * v) * (z - tz) + v * s.modeVZ
  s.modeVX = (u - d * v) * s.modeVX - v * (x - tx) / C
  s.modeVZ = (u - d * v) * s.modeVZ - v * (z - tz) / C
  // Numerical travel bounds for severe impacts, not measured stops.
  if (Math.abs(dx) > 0.085) s.modeVX = 0
  if (Math.abs(dz) > 0.085) s.modeVZ = 0
  s.mastDX = clamp(dx, -0.085, 0.085)
  s.mastDZ = clamp(dz, -0.085, 0.085)
  if (Math.abs(dx) + Math.abs(dz) < 1e-6 && Math.abs(s.modeVX) + Math.abs(s.modeVZ) < 1e-5) {
    s.mastDX = s.mastDZ = s.modeVX = s.modeVZ = 0
  }
  // Use actual finite-displacement velocities for collision work.
  s.mastVX = (s.mastDX - x) / DT
  s.mastVZ = (s.mastDZ - z) / DT
  return !!(s.mastVX || s.mastVZ)
}

// Model the picker carriage stop engaging the inner stage when another
// truck pushes the platform up. The outer sliding stage travels half as far.
// External travel leaves the command position (h - slack) unchanged.
export function pickerCarryExtension(h) {
  return clamp(h-pickerTruck.handoff,0,pickerTruck.railTravel)
}

export function mastExtension(s) {
  const powered=hoistExtension(s)
  return s.picker && s.slack>0 ? Math.max(powered,pickerCarryExtension(s.h)) : powered
}

function hoistExtension(s) {
  const h = s.h - (s.slack || 0)
  if (h < stageHeight(s.spec || T) - 1e-9) return 0
  const excess = Math.max(0, h - stageHeight(s.spec || T))
  const extra = stretch(h, s.spec)
  if (excess >= 0.24) return extra
  const p = excess > 1e-9 ? 1 : s.stageProgress || 0
  // Ease the overlap out locally to preserve the specified maximum
  // extension and the nominal chain travel everywhere above the zone.
  return extra + takeup * ease(p) * (1 - ease(excess / 0.24))
}

// The first part of a lift gesture winds up the pump before full flow.
// The controller's actual valve travel is unknown. Model a smooth opening
// over 80 ms, with some residual readiness after closely spaced pulses.
// A long hold decays through the physical acceleration ramp on release.
// Separate the audible pressure build from flow through the carriage.
function valvePickup(s, v, request) {
  s.priming = 0
  if (s.dock || s.jaws || s.powerLoss || s.deadmanTime || s.tip || request < 0) {
    s.spool = 0
    return v
  }
  if (request === 0) {
    if (s.spool > 0) s.spool = Math.max(0, Math.min(s.spool, 0.038) - DT * 0.075)
    // About 0.31 s of overrun at full, unloaded flow. Retain the gentler
    // 2 m/s² fine ramp at low speed. Never open on a released command.
    if (v > 0.18) return Math.max(0.18, v - DT * (releaseDecel - 2))
    return v
  }
  // Gentle creep already meters the approach. Slack take-up has its
  // own speed cap, and the stage transfer controls its own flow.
  if (request <= 0.18 || s.slack > 0.00015 || s.h >= (s.spec||T).lift) {
    s.spool = 0.08
    return v
  }
  if (s.spool < 0.08) {
    const f = ease(Math.min(1, (s.spool + DT * 0.5) / 0.08))
    s.spool = Math.min(0.08, s.spool + DT)
    if (s.liftFlow >= 0 && v > s.liftFlow) {
      s.priming = (1 - f) * Math.min(1, s.spool / 0.023)
      v = s.liftFlow + f * (v - s.liftFlow)
    }
  }
  return v
}

// Use a discrete stopping envelope. The final step reaches the exact
// staging height at a low velocity instead of clamping a fast cylinder.
export function stageSpeed(s, v, request) {
  v = valvePickup(s, v, request)
  const d = stageHeight(s.spec || T) - (s.h - s.slack)
  const p = s.stageProgress
  s.stageFlow = 0
  s.transferring = false
  if (Math.abs(d) > 1e-9) {
    s.stageRate = 0
    if (Math.abs(d) > 0.004) s.stageLatched = false
    if (d * v <= 0) return v
    const distance = Math.abs(d)
    const half = approachAccel * DT * 0.5
    const cap = Math.sqrt(2 * approachAccel * distance + half * half) - half
    return Math.sign(d) * Math.min(Math.abs(v), distance / DT, cap)
  }
  // A hold during handoff retains the relative rail position. Reversing
  // retraces only the uncompleted stroke, without replaying the clank.
  if (p === 0 && request <= 0) return Math.min(0, v)
  if (p === 1 && request >= 0) return Math.max(0, v)
  const fraction = (s.stageDemand = Math.min(1, Math.abs(request) / 0.64))
  const target = Math.sign(request) * 8 * Math.sqrt(fraction)
  const rate = move(s.stageRate, target, DT * 170)
  const next = clamp(p + DT * rate, 0, 1)
  s.stageRate = next === 0 || next === 1 ? 0 : rate
  s.stageProgress = next
  s.transferring = next !== p
  if (s.transferring) s.stageFlow = 0.64 * (rate / 8) * Math.abs(rate / 8)
  return 0
}

// Commit a cue only after the clearance check accepts physical movement.
export function finishStage(s, start, accepted) {
  if (!accepted) {
    s.stageProgress = start
    s.stageRate = s.stageFlow = 0
    s.transferring = false
  } else if (s.transferring && !s.stageLatched) {
    s.stageLatched = true
    s.mastDir = Math.sign(s.stageProgress - start)
    s.mastHits++
    s.mastStrength = clamp(
      0.2 +
        Math.abs(s.stageRate) * 0.1 +
        (payloadKg(s) + (s.toolKg || 0)) / 5200 +
        s.stageDemand * 0.54,
      0,
      1,
    )
    s.note(s.mastDir > 0 ? 'Mast transfer · main lift' : 'Mast transfer · free lift')
  }
}

// All contact points under both blades are one steel-on-concrete event.
// Read the solved normal impulse, never just the proximity of the toe.
export function forkImpact(s, impulse, approach) {
  if (impulse < 0.02) return
  const fresh = s.clock - s.lastFloor > 0.065 && s.clock - s.lastClang > 0.14
  s.lastFloor = s.clock
  if (!fresh || approach < 0.004 || s.clock < DT) return
  s.lastClang = s.clock
  s.floorStrength = clamp(0.74 * Math.sqrt(approach / 0.55) + 0.26 * Math.sqrt(impulse / 190), 0, 1)
  s.floorPan = s.bladePan
  s.floorHits++
  s.note('Forks · floor contact')
}
