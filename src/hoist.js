import { pressureGuide, settlePressure } from './pressure.js'
import { parkedLoad, loadedRate, limitLift, projectLift, settleLift } from './liftLimit.js'
// The hoist sets a lower bound on carriage travel. Grounded steel may move
// above that bound. A sliding carriage has one extra velocity along the mast.
// It is solved together with the tyres and contact patches, in SI units.
import { scrapeSpeed } from './acoustics.js'
import { forkImpact } from './mast.js'
import { Vector3 } from 'three'
import { DT, G, truck as T } from './spec.js'
import { up, right, tiltPivot, forkRot, dockPivot } from './inertia.js'
import { pinSetback } from './pivot.js'

const slideAxis = (s) => (s.dock||s.picker) ? up.clone().applyQuaternion(forkRot(s)) : up.clone()

export function resetHoist(s) {
  s.slack = s.liftFlow = s.underForce = s.underMoment = 0
  s.parkedLiftN = 0
  s.liftRelief = false
  s.tiltStall = false
}

// These are simulation estimates, independent of the truck speed governor.
// Close the return valve when the carriage is resting on something. A positive
// command takes up slack gently before normal lift acceleration resumes.
export function metered(s, velocity) {
  if (s.slack > 0.00015) return Math.min(Math.max(0, velocity), 0.15)
  if (velocity > 0 && s.parkedLiftN > 0) return loadedRate(s, velocity)
  return velocity
}

export function resistTilt(s, rate) {
  // Approximate the maximum opposing torque on downward tilt by the unloaded
  // assembly weight at 90% blade length. Passive motion remains available.
  const limit = s.cfg.truck === '4250'
    ? (s.cfg.carriage + s.spec.forks) * G * (s.spec.head + dockPivot.z + 0.9 * s.spec.forkLength)
    : (s.cfg.carriage + T.forks) * G * (pinSetback + T.forkLength * 0.9)
  s.tiltStall = rate < 0 && (s.underMoment > limit || s.slack >= 0.032 ||
    (s.gripTakeup && s.gripExternal > 0 && s.gripStroke < 1e-5))
  return s.tiltStall ? 0 : rate
}

// The geometry includes this tick's commanded motion already. Recover the
// previous signed gap to avoid counting the same actuator sweep twice.
export function seatGoal(depth, relative) {
  const previous = depth + relative * DT
  const separation = previous < 0 ? previous / DT : Math.min(0.35, (0.25 * previous) / DT)
  return separation - relative
}

export function guideRows(s, contacts, before) {
  s.underForce = s.underMoment = 0
  s.bladeNormal = s.bladeSlip = s.bladePan = 0
  s.parkedLiftN = 0
  s.liftRelief = false
  if (s.tip || (!s.gripTakeup && !s.slack && !contacts.some((c) => c.under || c.gripSeat || parkedLoad(c, s)))) return null
  // With the linear and angular momentum of the assembly held fixed,
  // carriage motion also translates and rotates the chassis. Eliminate
  // those motions from the extra coordinate with a Schur complement.
  const n = slideAxis(s)
  const H = new Vector3()
  let moving = 0
  for (const p of s.mass.parts) {
    if (
      p.name !== 'Carriage' &&
      p.name !== 'Forks' &&
      p.name !== 'Pallet' &&
      p.name !== 'Extensions' &&
      p.name !== 'Gripper' && !(s.picker && p.name==='Operator')
    )
      continue
    moving += p.m
    // Angular momentum of one unit of slide speed, sum m (r x n).
    if (s.dock||s.picker) {
      const dx = p.pos.x - s.mass.c.x
      H.x += p.m * ((p.pos.y - s.mass.c.y) * n.z - (p.pos.z - s.mass.c.z) * n.y)
      H.y -= p.m * dx * n.z
      H.z += p.m * dx * n.y
    } else {
      H.x -= p.m * (p.pos.z - s.mass.c.z)
      H.z += p.m * (p.pos.x - s.mass.c.x)
    }
  }
  n.applyQuaternion(s.q)
  H.applyQuaternion(s.q)
  const beta = moving * s.im
  const spin = H.clone().applyMatrix3(s.inv)
  const mass = moving * (1 - beta) - H.dot(spin)
  const low = -s.slack / DT
  // A uniform gravity field accelerates the whole assembly together. The
  // road holding the chassis up is what makes the free carriage descend
  // relative to the mast. Do not add a second gravitational acceleration.
  const free = before - s.act.h
  const guide = pressureGuide(s, contacts, moving, mass, before, n) ||
    { free, low, speed: Math.max(low, free), inv: 1 / mass }
  function bind(r, follows) {
    const value = (follows - beta) * (r.axis || r.n).dot(n) - (r.t || r.ta).dot(spin)
    r.guide = guide
    r.gh = value
    r.k = 1 / (1 / r.k + value * value * guide.inv)
  }
  for (const c of contacts) {
    if (c.pair && c.normal.a !== s) continue
    if (parkedLoad(c, s)) guide.parked = true
    const on = +(c.kind === 'fork' || c.kind === 'carriage' || c.kind === 'load' || c.kind === 'support')
    bind(c.normal, on)
    bind(c.pair ? c.t : c.sideways, on)
    bind(c.pair ? c.u : c.longitudinal, on)
  }
  if (guide.parked) limitLift(s, guide)
  return guide
}

// Project the accumulated guide impulse against the one-way chain stop.
// Only positive chain tension can enforce this bound. An external upward
// force can unload it, including with the control held in Lower.
export function slide(r, delta) {
  const g = r.guide
  g.free += r.gh * delta * g.inv
  if (g.capacity) projectLift(g)
  else g.speed = Math.max(g.low, g.free)
}

export function settleGuide(s, guide, contacts) {
  const axis = slideAxis(s).applyQuaternion(s.q)
  const pivot = s.world(tiltPivot(s)).sub(s.com)
  const x = right.clone().applyQuaternion(s.q)
  let impulse = 0,
    approach = 0
  for (const c of contacts)
    if (c.under) {
      const r = c.normal,
        normal = r.n || r.axis,
        force = (c.pair ? r.p : r.lambda) / DT
      if (!(force > 0)) continue
      if (c.bladeSpeed !== undefined) {
        impulse += r.lambda
        s.bladeSlip += r.lambda * Math.hypot(scrapeSpeed(s, c.sideways), scrapeSpeed(s, c.longitudinal))
        s.bladePan += r.lambda * c.side
        approach = Math.max(approach, c.bladeSpeed)
      }
      s.underForce += force * normal.dot(axis)
      s.underMoment += force * ((r.ta || r.t).dot(x) - new Vector3().crossVectors(pivot, normal).dot(x))
    }
  if (impulse > 0) {
    s.bladeNormal = impulse / DT
    s.bladeSlip /= impulse
    s.bladePan /= impulse
  }
  forkImpact(s, impulse, approach)
  const v = Math.min(guide.speed, ((s.spec || T).lift - s.h) / DT)
  s.h += DT * v
  if (!guide.pressure) s.slack = Math.max(0, s.slack + DT * v)
  if (s.slack < 1e-10) s.slack = 0
  s.act.h += v
  if (guide.parked) settleLift(s, guide, contacts)
  if (guide.pressure) settlePressure(s, contacts, v)
  if (s.slack > 0.00015 && s.liftFlow < 0) s.liftFlow = 0
  return v
}
