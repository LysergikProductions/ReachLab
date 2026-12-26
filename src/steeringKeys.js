import { clamp, DEG } from './spec.js'

// The 4250 retains its original 12% start and 550 ms ramp.
// Integrate over the exact active interval of each key press.
export const dockRampSeconds = 0.55
const initial = 0.12
function integral(t) {
  const x = Math.min(1, t / dockRampSeconds)
  return initial * t + (1 - initial) *
    (dockRampSeconds * x * x * x * (1 - x / 2) + Math.max(0, t - dockRampSeconds))
}
function steeringTime(held, dt) {
  return held >= dockRampSeconds ? dt : integral(held + dt) - integral(held)
}

// The original tap response is symmetric through 100 ms. Ease the extra
// return rate in with a second smoothstep that finishes at the same 550 ms.
export const unwindFactor = 1.3
const tapTime = 0.10
const fadeTime = dockRampSeconds - tapTime
function bonusIntegral(t) {
  if (t <= tapTime) return 0
  const x = Math.min(1, (t - tapTime) / fadeTime)
  return (unwindFactor - 1) *
    (fadeTime * x*x*x * (1 - x/2) + Math.max(0, t - dockRampSeconds))
}
function returnTime(held, dt) {
  if (held >= dockRampSeconds) return dt * unwindFactor
  return steeringTime(held, dt) + bonusIntegral(held + dt) - bonusIntegral(held)
}

// The current axle angle determines the direction to centre, including in
// reverse and when the handwheel has spun beyond the mechanical stop.
function dockStep(angle, command, held, dt, rate) {
  if (angle * command >= 0 || held + dt <= tapTime)
    return command * steeringTime(held, dt) * rate

  const toward = returnTime(held, dt)
  const needed = Math.abs(angle) / rate
  if (toward <= needed) return command * toward * rate

  // Centre lies strictly inside this step. Find the crossing in time, then
  // integrate the rest of the SAME key press at its ordinary outward rate.
  let cross = needed / unwindFactor
  if (held < dockRampSeconds) {
    let lo = 0, hi = dt
    for (let i=0; i<42; i++) {
      const mid = (lo+hi)*0.5
      if (returnTime(held,mid) < needed) lo = mid
      else hi = mid
    }
    cross = (lo+hi)*0.5
  }
  return -angle + command * steeringTime(held+cross, dt-cross) * rate
}

// Preserve short taps, then raise the rate linearly on a fresh turn.
const pickerReturnSeconds = .55
const reachReturnSeconds = .45
const tapRate = .08
const centreBand = 6 * DEG
export function keyRampSeconds(s, towardCentre) {
  if (s.dock) return dockRampSeconds
  if (towardCentre) return s.picker ? pickerReturnSeconds : reachReturnSeconds
  return .30 + .25*speedBlend(s)
}
// Ramp progress is a fraction, independent of the current speed limit.
// Split at the tap boundary and the plateau, integrating the rate exactly.
function turnStep(s, held, dt, duration) {
  const active = Math.min(dt, Math.max(0, held+dt-tapTime))
  const span = duration-tapTime
  const start = s.steerRise
  const rise = Math.min(active, (1-start)*span)
  const end = Math.min(1, start + rise/span)
  s.steerRise = end
  return tapRate*dt + (1-tapRate)*(rise*(start+end)/2 + (active-rise))
}

// A return keeps building speed until the wheel needs to brake for centre.
function returnArea(t, duration) {
  const span = duration-tapTime
  const x = clamp((t-tapTime)/span, 0, 1)
  return tapRate*t + (unwindFactor-tapRate)*(span*x*x*x*(1-x/2) + Math.max(0,t-duration))
}
function returnGain(t, duration) {
  const x = clamp((t-tapTime)/(duration-tapTime), 0, 1)
  return tapRate + (unwindFactor-tapRate)*x*x*(3-2*x)
}

export function resetSteeringRamp(s) {
  s.steerHold = 0
  s.steerRise = 0
  s.steerCross = null
}
// Fresh turns, the catch and the following pickup all use ground speed,
// even when the drive tire spins. The blend saturates at 12 km/h.
function speedBlend(s) {
  const x = clamp(Math.abs(s.groundSpeed)*3.6/12, 0, 1)
  return x*x*(3-2*x)
}
export function catchSeconds(s) { return .040 + .020*speedBlend(s) }
export function exitRampSeconds(s) { return .100 + .060*speedBlend(s) }

// A held key pauses at straight (-1 to 0), then accelerates into the
// opposite turn (0 to 1). Store progress so changing speed mid-turn
// cannot skip or repeat a part of the ramp. A release clears both stages.
function exitStep(s, dt, heldEnd, rate) {
  if (s.steerCross === 1) return rate*dt
  if (s.steerCross < 0) {
    const pause = catchSeconds(s)
    const left = -s.steerCross*pause
    s.steerCross = Math.min(0, s.steerCross + dt/pause)
    dt -= left
  }
  // A tap that reaches straight must not start a turn on the far side.
  dt = Math.min(dt, heldEnd-tapTime)
  if (dt <= 0) return 0
  const span = exitRampSeconds(s)
  const start = s.steerCross
  const rise = Math.min(dt, (1-start)*span)
  const end = Math.min(1, start + rise/span)
  s.steerCross = end
  // Integral of smoothstep over this part of the ramp, plus any plateau.
  const area = x => x*x*x*(1-x/2)
  return rate*(span*(area(end)-area(start)) + (dt-rise))
}

// Constant deceleration over the last six degrees. Squared rate is linear
// in angle, ending at the tap rate so even tiny adjustments reach zero.
const brakeSlope = (unwindFactor**2 - tapRate**2)/centreBand
export function keyboardStep(s, command, dt, rate) {
  const held = Math.abs(s.steerHold)
  const remaining = -command * s.steer
  const duration = keyRampSeconds(s, remaining > 0)
  s.steerHold = command * Math.min(duration, held + dt)
  if (s.dock) return dockStep(s.steer, command, held, dt, rate)
  if (remaining <= 0) {
    if (s.steerCross != null) return command * exitStep(s, dt, held+dt, rate)
    return command * rate * turnStep(s, held, dt, duration)
  }

  const start = returnArea(held,duration)
  const freeAngle = t => remaining - rate * (returnArea(held+t,duration)-start)
  const capped = t => returnGain(held+t,duration)**2 >= tapRate**2 + brakeSlope*freeAngle(t)
  if (!capped(dt)) return command * (remaining-freeAngle(dt))

  // Split the tick where the rising request meets the braking curve.
  let entry=0
  if (!capped(0)) {
    let end=dt
    for (let i=0; i<36; i++) {
      const mid=(entry+end)/2
      if (capped(mid)) end=mid
      else entry=mid
    }
  }
  const angle = Math.max(0, freeAngle(entry))
  const gain = Math.sqrt(tapRate**2 + brakeSlope*angle)
  const cross = entry + 2*angle/(rate*(gain+tapRate))
  if (cross > dt+1e-12) {
    const step = rate*(dt-entry)
    return command * (remaining-angle + step*(gain - brakeSlope*step/4))
  }
  s.steerCross = -1
  return command * (remaining + exitStep(s, Math.max(0, dt-cross), held+dt, rate))
}

// Queue transitions on the fixed-step timeline. A press and release may
// arrive together between two draws, or even inside one physics step.
export class SteeringKeys {
  constructor() { this.reset() }
  reset(direction = 0, fine = false) {
    this.events = []
    this.direction = direction
    this.fine = fine
  }
  change(at, direction, fine) {
    if (!direction) fine = false
    const last = this.events.at(-1) || this
    if (direction === last.direction && fine === last.fine) return
    this.events.push({at: Math.max(at, last.at ?? at), direction, fine})
  }
  sample(u, start, dt) {
    const wheel = u.steer != null
    let cursor = start
    const end = start + dt
    while (this.events.length && this.events[0].at < end - 1e-10) {
      const next = this.events.shift()
      const cut = Math.max(cursor, next.at)
      if (!wheel) {
        // Keep zero-duration releases too. They separate consecutive taps.
        u.keyParts ??= []
        u.keyParts.push({dt:cut-cursor, steer:this.direction, fine:this.fine})
      }
      cursor = cut
      this.direction = next.direction
      this.fine = next.fine
    }
    if (!wheel) {
      u.steer = this.direction
      u.keySteer = !!this.direction
      u.keyFine = !!this.direction && this.fine
      if (u.keyParts) u.keyParts.push({dt:end-cursor, steer:this.direction, fine:this.fine})
    }
    return u
  }
}
