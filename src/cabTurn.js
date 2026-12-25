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

const ease = t => t * t * (3 - 2 * t)
const ramp = (x, a, b) => ease(clamp((x-a)/(b-a), 0, 1))

// Measure at the platform, independently of which way the head is facing.
// The drive wheel can still be outside the row at the first pick.
function alongside(s) {
  if (!s?.picker || !s.world || !s.yaw) return
  const heading = -Math.sin(s.yaw())
  if (Math.abs(heading) < Math.cos(20 * DEG)) return
  const {x,z} = s.world(placeInCab(homeEye(), s))
  const run = rackRuns.find(([start,end]) => x >= start && x <= end)
  if (!run) return
  const aisle = aisleCentres.find(c => Math.abs(z-c) <= 1.755)
  if (aisle === undefined) return
  return {heading, offset:(aisle-z) * Math.sign(heading), inside:Math.min(x-run[0], run[1]-x)}
}

// Positive is the operator's right when facing the tractor. Blend out
// before the cross aisle, on the centreline and while turning across a row.
function rackSide(s) {
  const row = alongside(s)
  if (!row) return 0
  return Math.sign(row.offset) * ramp(Math.abs(row.offset), .30, .88) *
    ramp(row.inside, 0, 1.35) * ramp(Math.abs(row.heading), Math.cos(20*DEG), Math.cos(7*DEG))
}

// Keep the low travel view through ordinary pickup heights. Looking down
// towards the platform brings the head slightly in from the high lean.
// Both endpoints are at rest so crossing either height is continuous.
export function pickerTravel(height = 0) {
  const t = ease(clamp((height - .34) / (4.77 - .34), 0, 1))
  const eye = homeEye()
  eye.x -= .105 - .015 * t
  eye.y += .100 * (1 - t)
  eye.z += .018 * (1 - t)
  return {eye, look:Math.PI + (.03 + .09 * t), tilt:-.385 - .625 * t}
}

// Travel positions share a physical eye box. Leave its origin alone so
// that looking at the picker pallet, through a gate or over a shoulder
// still starts from the same place. Angles are in radians.
export function travelPose(s, fov = 90) {
  if (s?.picker) return pickerTravel(s.h)
  const eye = homeEye()
  // Keep the fork tips in frame as they pass eye level on a narrower lens.
  const pitchScale = Math.min(1, fov / 90)
  if (s?.cfg?.truck === '7500') {
    // Match the 98° reference at the monitor, mast rails and console.
    // Lower the eye within the lean box, keeping the mast centred in view.
    eye.set(.090, 1.784, .166)
    return {eye, look:.0865, tilt:-.338 * pitchScale}
  }
  // The 4250 eye box is already offset to the right pad by placeInCab.
  if (s?.cfg?.truck === '4250') return {eye, look:.058, tilt:-.363 * pitchScale}
  return {eye, look:0, tilt:forwardPitch}
}

// The operator and fork face rise together. The tip is 1.067 m beyond
// the heel and the unleaned eye is 148 mm behind it, 1.704 m above.
// Reserve room above the speed panel for a strip of steel on short
// windows. On tall screens keep more of the aisle above the tips.
export function pickerTipPitch(fov, height = Infinity) {
  const strip = height <= 670 ? 168 : 198
  const down = Math.max(.30, Math.min(.57, 1 - 2 * strip / height))
  return -Math.atan2(1.704 + .01, 1.067 + .148) + Math.atan(down * Math.tan(fov * DEG * .5))
}

// A step across the platform changes the eye in truck space. Reversing
// changes the gaze independently, so the driver still sees both fork tips.
export function pickerPose(view, direction, manual = false) {
  const {current:s, cabFov:fov, w, h} = view
  const side = view.autoLook && !s.gateOpen ? rackSide(s) : 0
  const span = w / h * Math.tan(fov * DEG / 2)
  if (direction > 0) {
    const eye = homeEye()
    // Take a slightly wider step on the tether side to see past its hook.
    // On narrow portrait lenses leave room for the opposite tip, 279 mm
    // off centre and at least 1.85 m away along the viewing direction.
    const room = Math.max(0, 1.85 * span - .279)
    eye.x -= side * Math.min(side < 0 ? .24 : .21, room)
    return {eye, look:0, tilt:manual ? -1.01 : pickerTipPitch(fov, h)}
  }
  if (manual) return {eye:homeEye(), look:Math.PI, tilt:-.66}
  const pose = pickerTravel(s.h)
  if (!side || s.h <= .34) return pose
  // At a platform reading of 5.54 m the two sides frame differently
  // because the travelling eye is to the right of the console centre.
  const left = side < 0
  const blend = Math.abs(side) * ramp(s.h, .34, 1.72)
  const extra = clamp(Math.atan(1.94) - Math.atan(span), 0, 1.05)
  const yaw = Math.PI + (left ? .365 + extra : -.340 - extra)
  const pitch = -.385 - (left ? .310 : .200) * ramp(s.h, .34, 4.77) - .34 * ramp(s.h, 5.43, 8.7)
  pose.look += (yaw - pose.look) * blend
  // A narrow lens otherwise crops the back of the shelf at the toolbar.
  const shelfPitch = pitch * Math.min(1, fov / 90)
  pose.tilt += (shelfPitch - pose.tilt) * blend
  return pose
}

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
    const row = alongside(s)
    if (!row || Math.abs(row.heading) < Math.cos(10 * DEG)) return
    // Look across the nearer gate. Prefer the operator's right on the
    // centreline. Narrow screens need a little more of the console side
    // to keep both the raised gate and a case in the frame.
    const side = row.offset < -.01 ? -1 : 1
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
    if (view.current?.picker) {
      const {look, tilt, eye} = pickerPose(view, direction, manual)
      this.turnTo(view, direction, manual, look, tilt, eye)
      if (!this.motion) view.trackPicker(direction, manual)
    } else if (!rear) {
      const {look, tilt, eye} = travelPose(view.current, view.cabFov)
      this.turnTo(view, direction, manual, look, tilt, eye)
    } else {
      this.turnTo(view, direction, manual, Math.PI, rearPitch(view.cabFov), rearEye())
    }
  }
  turnTo(view, direction, manual, yaw, pitch, target) {
    this.manualGlance = false
    if (view.current?.picker) view.pickerTrack = null
    // In truck coordinates a positive yaw turns left. For a half-turn
    // go over the left shoulder and come back the same way. From a
    // side glance use the short arc even after several manual rotations.
    const raw = yaw - view.look
    let arc = Math.atan2(Math.sin(raw), Math.cos(raw))
    // The slight inward aim of the 5500 would otherwise reverse the
    // shoulder used for a turn between its two travel views.
    if (view.current?.picker && Math.abs(raw) === pickerTravel(view.current.h).look) arc = raw
    else if (Math.abs(Math.abs(arc) - Math.PI) < 1e-8) arc = direction < 0 ? Math.PI : -Math.PI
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
    // The lift can move substantially over the course of a shoulder
    // turn. Follow the moving destination without restarting the arc.
    const pickerTurn = view.current?.picker && m.direction !== 0
    if (pickerTurn) {
      const pose = pickerPose(view, m.direction, m.manual)
      m.arc += pose.look - m.yaw
      m.yaw = pose.look
      m.pitch = pose.tilt
      m.target = pose.eye
    }
    m.elapsed += Math.max(0, dt)
    if (m.elapsed >= m.duration) {
      view.look = m.yaw
      view.tilt = m.pitch
      view.eye.copy(m.target)
      view.zoom = 1
      if (pickerTurn) view.trackPicker(m.direction, m.manual)
      this.motion = null
    } else {
      const t = m.elapsed / m.duration
      const centre = ease(Math.min(1, t * 1.45))
      const turn = ease(t)
      view.look = m.look + m.arc * turn
      view.tilt = m.tilt + (m.pitch - m.tilt) * turn
      view.eye.lerpVectors(m.eye, m.target, pickerTurn ? turn : centre)
      if (pickerTurn) {
        // Shift weight away from the console halfway through the step.
        const step = 4 * turn * (1-turn) * Math.min(1, Math.abs(m.arc) / (Math.PI/2))
        view.eye.z -= .035 * step
        view.eye.y -= .012 * step
      }
      view.zoom = m.zoom + (1 - m.zoom) * centre
    }
    view.dirty = true
    return true
  }
}
