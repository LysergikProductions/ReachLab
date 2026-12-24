// Pressure is referred to carriage travel (including reeving). These are
// effective simulation parameters, not Raymond cylinder specifications.
import { DT, G, truck as T, clamp } from './spec.js'
import { floorHeight, floorTerrain } from './dockSurface.js'
import { loadBase, loadRot, up } from './inertia.js'
import { compliance, dockCompliance } from './flex.js'

const area = 0.0025, volume = 0.0065, bulk = 7e8
// Oil and the two parallel steel blades act in series. During load
// transfer h is the height at the attachment, stroke is the additional
// fluid volume divided by effective area, less attachment displacement.
export const stiffness = 1 / (volume/(bulk*area*area) + compliance(T.forkLength,T.forkLength)/2)
const dockStiffness = 1 / (volume/(bulk*area*area) + dockCompliance(T.forkLength,T.forkLength)/2)
const damping = 19000
export function gripStart(s) {
  s.gripStroke = 0
  s.gripHeadN = s.gripPressure = 0
  s.gripTakeup = !!s.load
  s.gripExternal = s.load ? s.load.mass * G : 0
  s.gripClear = 0
  s.gripShare = s.load ? 0 : 1
  if (s.load) s.liftFlow = 0
}

// Slow the approach before first contact so a finite valve step cannot
// jump through the floor. These distances meter flow only. The contact
// solver, including lower drums and shelf surfaces, decides actual force.
export function gripFlow(s, rate, things, fine) {
  if (!s.load || !s.jaws) return rate
  if (s.gripTakeup) {
    const flow = fine ? .060 + (.012 - .060) * fine : .060
    return clamp(rate, -Math.min(flow, s.gripStroke/DT), flow)
  }
  if (rate >= 0) return rate
  const at = s.world(loadBase(s))
  const axis = up.clone().applyQuaternion(loadRot(s)).applyQuaternion(s.q)
  const r = (s.load.diameter || 0.58)/2
  const y = at.y - r * Math.hypot(axis.x,axis.z)
  let gap
  if (s.dockBed) {
    // Lowest rim point relative to a sloped plate or pitched trailer.
    const n = up.clone()
    const floor = floorTerrain(s, at.x, at.z, n)
    gap = at.y - floor - r * Math.sqrt(Math.max(0, 1 - axis.dot(n) ** 2)) / n.y
  } else gap = y - floorHeight(s, at.x, at.z)
  for (const b of things) {
    const dy = y - b.o.y - b.b
    if (dy < -0.01 || dy >= gap || !(b.p || b.kind === 'shelf')) continue
    if (Math.abs(at.x-b.o.x)<r+b.a && Math.abs(at.z-b.o.z)<r+b.c) gap = dy
  }
  return Math.max(rate, -Math.sqrt(0.045**2 + 4 * Math.max(0, gap - 0.004)))
}

// Mass is the reduced inertia of the mast coordinate after eliminating
// chassis recoil. v is the correction to the metered actuator velocity.
// Backward Euler: m(v-v0) = dt [tare + K(x - dt v) - c(v + flow)] + J.
// Wheel forces and drum support impulses J enter via the same Jacobian.
export function pressureGuide(s, contacts, moving, mass, before, axis) {
  if (!s.load || !s.jaws) return null
  const rate = s.dock ? dockStiffness : stiffness
  if (!s.gripTakeup) {
    if (!contacts.some(c => c.gripSeat && c.normal.goal > -0.01)) return null
    s.gripTakeup = true
    s.gripClear = 0
    s.gripStroke = s.gripHeadN / rate
  }
  const tare = (moving - s.load.mass) * G * axis.y
  const inv = 1 / (mass + DT * (damping + DT * rate))
  const free = (mass * (before - s.act.h) +
    DT * (tare + rate*s.gripStroke - damping*s.act.h)) * inv
  const low = (T.minLift - s.h) / DT
  return { free, speed:Math.max(low,free), low, inv, pressure:true }
}
export function settlePressure(s, contacts, correction) {
  // Gravity lowering can release pressure but cannot drive the load
  // through its support. Stop the return flow at the tared condition.
  s.gripStroke = Math.max(0, s.gripStroke - correction*DT)
  // Ignore sub-10 µm drift of the resting contact constraint at tare.
  if (s.gripStroke < 1e-5 && s.liftFlow <= 0) {
    s.gripStroke = 0
    s.liftFlow = 0
  }
  s.gripPressure = (s.dock ? dockStiffness : stiffness) * s.gripStroke / area
  const touching = contacts.some(c => c.gripSeat && (c.normal.lambda ?? c.normal.p) > 1e-6)
  s.gripClear = touching ? 0 : s.gripClear+1
  if (s.gripClear * DT >= 1/60) {
    // Once the drum is clear the ordinary speed-controlled lift takes over
    // at the solved velocity. Recompute preload at the next set-down.
    s.gripTakeup = false
    s.gripPressure = s.gripStroke = 0
    s.liftFlow = s.act.h
  }
}
