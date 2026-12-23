import { cabDefaults } from './cabProfiles.js'
import { homeEye, placeInCab } from './cab.js'
import { fineSpeed, stoppedSpeed } from './coast.js'
import { DT, DEG, aisleCentres, rackRuns, clamp } from './spec.js'

export const forwardPitch = -0.18
// A repeatable shoulder position within the manual lean envelope. The
// camera looks down just enough to frame the controls at the standard
// field of view. Keep distant objects in sight with a very narrow lens.
export const rearEye = () => homeEye().set(0.023, 1.68, -0.17)
export const rearPitch = fov => -DEG * Math.min(fov * 0.5 - 10, 21 - 0.36 * (fov - 77))

// Facing the tractor reverses the chassis X axis. A 90 mm step to the
// operator's right opens a sight line beside the central lift sheaves.
// Keep the horizon level and the steering lights in the lower frame.
export const pickerTractorEye = () => {
  const eye = homeEye()
  eye.x -= .09
  return eye
}
export const pickerTractorPitch = -.16

// The operator and fork face rise together. The tip is 1.067 m beyond
// the heel and the unleaned eye is 148 mm behind it, 1.704 m above.
// Reserve room above the speed panel for a strip of steel on short
// windows. On tall screens keep more of the aisle above the tips.
export function pickerTipPitch(fov, height = Infinity) {
  const strip = height <= 670 ? 168 : 198
  const down = Math.max(.30, Math.min(.57, 1 - 2 * strip / height))
  return -Math.atan2(1.704 + .01, 1.067 + .148) + Math.atan(down * Math.tan(fov * DEG * .5))
}

const ease = t => t * t * (3 - 2 * t)
const gateStopped = s => s?.picker && s.gateOpen && !s.tip && s.groundSpeed <= stoppedSpeed &&
  Math.abs(s.omega.y) < .04 && Math.abs(s.act.h) < .015

// The direction latch belongs to the view, never to the truck or forecast.
// The wheels can turn the other way during a skid or a tight steering turn.
export class CabTurn {
  constructor(truck = '7500') {
    const defaults = cabDefaults(truck)
    this.configure(defaults.turnForwardSpeed, defaults.turnReverseSpeed, defaults.turnCooldown)
    this.reset()
  }
  configure(forwardKmh, reverseKmh, seconds) {
    this.forwardThreshold = forwardKmh / 3.6
    this.reverseThreshold = reverseKmh / 3.6
    this.cooldown = seconds
    this.cooldownTicks = Math.round(seconds / DT)
    this.remaining = Math.min(this.remaining || 0, this.cooldownTicks)
    this.ticks = 0
  }
  // Signed chassis velocity, in m/s. Zero means keep the current view.
  directionAt(speed, s, fine=false) {
    if (s?.picker) {
      if (s.guidance?.mode === 'lost') return 0
      // The power unit leads in forward. Keep each threshold reachable
      // with the governed platform raised or the precision modifier held.
      const cap = .8 * Math.min(s.limit ?? Infinity, fine ? fineSpeed : Infinity)
      if (speed > 0 && speed >= Math.min(cap, this.reverseThreshold)) return 1
      if (speed < 0 && -speed >= Math.min(cap, this.forwardThreshold)) return -1
      return 0
    }
    if (speed >= this.forwardThreshold) return 1
    if (speed <= -this.reverseThreshold) return -1
    return 0
  }
  reset(speed = 0, facing = 1, s) {
    this.cooldownTicks = Math.round(this.cooldown / DT)
    this.cancel()
    this.pending = this.directionAt(speed, s)
    this.direction = this.pending || facing
    this.manualTravel = 0
    this.remaining = 0
    this.ticks = 0
  }
  cancel() {
    this.pending = 0
    this.motion = null
    this.manualGlance = false
  }
  glance(s) {
    // A rack check at rest must allow either travel direction to rearm.
    this.reset(0, Math.abs(s.speed) > stoppedSpeed ? Math.sign(s.speed) : 0)
  }
  throughGate(view) {
    const s = view.current
    if (view.mode !== 'Cab' || !gateStopped(s)) return
    const heading = -Math.sin(s.yaw())
    if (Math.abs(heading) < Math.cos(10 * DEG)) return
    // Measure at the rising operator platform, not the drive wheel. At
    // the first pick the drive wheel is still outside the rack run.
    const {x,z} = s.world(placeInCab(homeEye(), s))
    if (!rackRuns.some(([start,end]) => x >= start && x <= end)) return
    const aisle = aisleCentres.find(c => Math.abs(z-c) <= 1.755)
    if (aisle === undefined) return
    // Look across the nearer gate. Prefer the operator's right on the
    // centreline. Narrow screens need a little more of the console side
    // to keep both the raised gate and a case in the frame.
    const side = (aisle-z) * heading < -.01 ? -1 : 1
    const span = view.w / view.h * Math.tan(view.cabFov * DEG / 2)
    const yaw = side * (100 + 11 * clamp((.85 - span) / .43, 0, 1)) * DEG
    this.glance(s)
    this.turnTo(view, 0, true, yaw, -.51, homeEye())
  }
  observe(speed, s, fine=false) {
    // Holding still keeps the last sight line. Ignore chatter near rest.
    // A brief correction during the cooldown must never be queued for
    // later. Require fresh evidence after the lockout has expired.
    if (this.manualTravel && speed * this.manualTravel <= stoppedSpeed) this.manualTravel = 0
    if (this.remaining > 0) {
      --this.remaining
      return
    }
    const next = this.directionAt(speed, s, fine)
    if (this.manualTravel || !next || next === this.direction) {
      this.ticks = 0
    } else if (++this.ticks >= Math.round(0.05 / DT)) {
      this.ticks = 0
      this.direction = next
      this.remaining = this.cooldownTicks
      this.pending = this.direction
    }
  }
  flip(view) {
    // From a rack-facing glance the operator normally checks the
    // order pallet next. From the forks, End returns to the console.
    const facing = this.motion?.direction || (Math.cos(view.look) >= (view.current?.picker ? .34 : 0) ? 1 : -1)
    this.pending = 0
    if (view.autoLook) {
      // End can set up a rear view without ever reaching the reverse
      // threshold. Honour an in-motion glance until that travel leg ends.
      this.ticks = 0
      this.direction = -facing
      this.manualTravel = this.directionAt(view.current?.speed, view.current) === facing ? facing : 0
    }
    this.begin(view, -facing, true)
    this.manualGlance = facing > 0
    if (this.manualGlance && view.autoSight) view.sight?.release()
  }
  begin(view, direction, manual=false) {
    const rear = direction < 0
    const yaw = rear ? Math.PI : 0
    let target, pitch
    if (view.current?.picker) {
      target = rear && !manual ? pickerTractorEye() : homeEye()
      pitch = manual ? (rear ? -.66 : -1.01) : (rear ? pickerTractorPitch : pickerTipPitch(view.cabFov, view.h))
    } else {
      target = rear ? rearEye() : homeEye()
      pitch = rear ? rearPitch(view.cabFov) : forwardPitch
    }
    this.turnTo(view, direction, manual, yaw, pitch, target)
  }
  turnTo(view, direction, manual, yaw, pitch, target) {
    this.manualGlance = false
    // In truck coordinates a positive yaw turns left. For a half-turn
    // go over the left shoulder and come back the same way. From a
    // side glance use the short arc even after several manual rotations.
    const raw = yaw - view.look
    let arc = Math.atan2(Math.sin(raw), Math.cos(raw))
    if (Math.abs(Math.abs(arc) - Math.PI) < 1e-8) arc = direction < 0 ? Math.PI : -Math.PI
    // End may have lined up the sight before the truck moved.
    if (view.look === yaw && view.tilt === pitch && view.zoom === 1 && view.eye.equals(target)) {
      this.motion = null
      return
    }
    this.motion = {
      direction, manual, yaw, pitch, target, arc, elapsed: 0,
      duration: 0.22 + 0.36 * Math.abs(arc) / Math.PI,
      eye: view.eye.clone(), look: view.look, tilt: view.tilt, zoom: view.zoom,
    }
  }
  // Use elapsed view time so the head still moves naturally in slow motion.
  // Assign the final pose exactly, including the neutral truck-relative eye.
  advance(view, dt) {
    if (view.mode !== 'Cab') return false
    if (this.pending) {
      if (this.motion?.direction !== this.pending) this.begin(view, this.pending)
      this.pending = 0
    }
    const m = this.motion
    if (!m) return false
    if (m.direction === 0 && !gateStopped(view.current)) {
      this.cancel()
      return false
    }
    m.elapsed += Math.max(0, dt)
    if (m.elapsed >= m.duration) {
      view.look = m.yaw
      view.tilt = m.pitch
      view.eye.copy(m.target)
      view.zoom = 1
      this.motion = null
    } else {
      const t = m.elapsed / m.duration
      const centre = ease(Math.min(1, t * 1.45))
      view.look = m.look + m.arc * ease(t)
      view.tilt = m.tilt + (m.pitch - m.tilt) * ease(t)
      view.eye.lerpVectors(m.eye, m.target, centre)
      view.zoom = m.zoom + (1 - m.zoom) * centre
    }
    view.dirty = true
    return true
  }
}
