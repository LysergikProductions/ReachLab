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

// The Reach and Order Picker keep short taps proportional to their
// duration. After 100 ms, ease up to the truck's current rate ceiling.
export const rampSeconds = .55
export const exitRampSeconds = .20
const reachReturnSeconds = .45
export function keyRampSeconds(s, towardCentre) {
  if (s.dock) return dockRampSeconds
  return towardCentre && !s.picker ? reachReturnSeconds : rampSeconds
}
const tapRate = .08
const centreBand = 14 * DEG

// Preserve the original centre speed independently of the faster starting
// ramp. A small correction crosses at tap speed. A sweep from 60° or more
// crosses at 31.85%, even when Shift or the truck speed changes mid-turn.
const catchAngle = DEG
function crossingGain(angle) {
  const x = clamp((angle - centreBand) / (60 * DEG - centreBand), 0, 1)
  const credit = .40 * x*x*(3-2*x)
  return rampRate(credit, 1, 1)
}
export function resetSteeringRamp(s) {
  s.steerHold = s.steerCarry = s.steerExit = 0
}
// Integral of smoothstep over a ramp, including time beyond its plateau.
function smoothArea(t, span) {
  const x = clamp(t / span, 0, 1)
  return span*x*x*x*(1-x/2) + Math.max(0,t-span)
}
function rampArea(t, peak, duration = rampSeconds) {
  return tapRate*t + (peak-tapRate)*smoothArea(t-tapTime, duration-tapTime)
}
function rampRate(t, peak, duration) {
  const x = clamp((t - tapTime) / (duration - tapTime), 0, 1)
  return tapRate + (peak - tapRate)*x*x*(3-2*x)
}

// A held reversal keeps its crossing rate for the first degree. Split the
// step at that exact angle, then blend from that rate to the normal cap.
// The recovery clock runs in seconds, independent of tick rate and speed.
function exitStep(s, angle, dt, rate) {
  const gain = s.steerCarry
  const catchTime = Math.max(0, catchAngle-angle) / (rate*gain)
  if (catchTime >= dt) return rate*gain*dt
  const t = s.steerExit
  const end = t + (dt-catchTime)
  s.steerExit = Math.min(end, exitRampSeconds)
  const extra = smoothArea(end, exitRampSeconds) - smoothArea(t, exitRampSeconds)
  return rate*(gain*dt + (1-gain)*extra)
}

// Consume the same elapsed key time in live steering and forecasts.
export function keyboardStep(s, command, dt, rate) {
  const held = Math.abs(s.steerHold)
  const remaining = -command * s.steer
  const duration = keyRampSeconds(s, remaining > 0)
  s.steerHold = command * Math.min(duration, held + dt)
  if (s.dock) return dockStep(s.steer, command, held, dt, rate)
  if (remaining <= 0) {
    if (s.steerCarry) return command * exitStep(s, -remaining, dt, rate)
    return command * rate * (rampArea(held+dt,1) - rampArea(held,1))
  }

  if (!s.steerCarry) s.steerCarry = crossingGain(remaining)
  const centreRate = s.steerCarry
  const centreSlope = (unwindFactor - centreRate) / centreBand
  const start = rampArea(held,unwindFactor,duration)
  const freeAngle = t => remaining - rate * (rampArea(held+t,unwindFactor,duration)-start)
  const capped = t => rampRate(held+t,unwindFactor,duration) >= centreRate + centreSlope*freeAngle(t)
  if (!capped(dt)) return command * (remaining-freeAngle(dt))

  // Find the instant the rising request first meets the falling ceiling.
  // Integrate the rest analytically, so a long tick cannot skip the taper.
  let entry=0
  if (!capped(0)) {
    let end=dt
    for (let i=0; i<36; i++) {
      const mid=(entry+end)/2
      if (capped(mid)) end=mid
      else entry=mid
    }
  }
  const angle=freeAngle(entry), k=rate*centreSlope
  const cross=entry + Math.log1p(centreSlope*angle/centreRate)/k
  if (cross>dt+1e-12) {
    const moved=-(angle+centreRate/centreSlope)*Math.expm1(-k*(dt-entry))
    return command * (remaining-angle+moved)
  }
  // Never apply the 30% return bonus past zero.
  return command * (remaining + exitStep(s, 0, Math.max(0, dt-cross), rate))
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
