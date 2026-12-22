import { DT, G, hoistRate, payloadKg } from './spec.js'
import { vertical } from './loadScale.js'

// A truck supported on the moving attachment is one load. A tyre or a
// baseleg supporting another truck bypasses the chain entirely.
export function parkedLoad(c, s) {
  return (c.parked || c.fragment) && c.pair && c.normal.a === s && !c.under &&
    (c.kind === 'fork' || c.kind === 'carriage' || c.kind === 'load')
}

// Use the measured reaction for the pump's speed curve. Preserve the
// command ramp when a parked truck first comes onto the blades. Pressure
// limiting below acts immediately, including the first tick of contact.
export function loadedRate(s, velocity) {
  const kg = payloadKg(s) + s.toolKg + s.parkedLiftN / G
  // The force includes acceleration. Follow the curve over the pump's
  // estimated 80 ms response to avoid a one-tick speed/force oscillation.
  const target = hoistRate(s, kg, false)
  const rate = s.liftFlow + (target - s.liftFlow) * (1 - Math.exp(-DT / 0.08))
  return Math.min(velocity, Math.max(rate, s.liftFlow - 2 * DT))
}

// Equivalent chain tension at relief, referred to carriage travel. Use
// bare tare plus one rated load as an estimate. The guide's moving mass
// already contains the installed tools and payload. Wheel, payload and
// parked truck impulses all act on the same coordinate during the solve.
export function limitLift(s, guide) {
  if (guide.pressure || s.act.h <= 0) return
  const tension = (s.cfg.carriage + s.spec.forks + (s.picker?s.cfg.operator:0) + s.spec.cap) * G
  guide.capacity = tension * DT * guide.inv
  guide.hold = guide.low - s.act.h
  projectLift(guide)
}

export function projectLift(g) {
  // Free motion above the stop gives slack. Otherwise the pump may add
  // at most F dt / m to the free velocity. The load-holding check valve
  // prevents back-driving the cylinder when that is insufficient.
  g.speed = g.free >= g.low ? g.free :
    Math.max(g.hold, Math.min(g.low, g.free + g.capacity))
}

export function settleLift(s, guide, contacts) {
  let impulse = 0
  // Include vertical friction when a side face also bears on the steel.
  for (const c of contacts) if (parkedLoad(c, s)) impulse -= vertical(c)
  s.parkedLiftN = Math.max(0, impulse / DT)
  if (guide.capacity && guide.speed < guide.low) {
    // Discard bypass flow to avoid winding up the next acceleration ramp.
    s.liftFlow = Math.max(0, s.liftFlow + guide.speed - guide.low)
    s.liftRelief = true
  }
}
