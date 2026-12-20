import { homeEye } from './cab.js'
import { stoppedSpeed } from './coast.js'
import { DT, DEG } from './spec.js'

export const forwardPitch = -0.18
// A repeatable shoulder position within the manual lean envelope. The
// camera looks down just enough to frame the controls at the standard
// field of view. Keep distant objects in sight with a very narrow lens.
export const rearEye = () => homeEye().set(0.023, 1.68, -0.17)
export const rearPitch = fov => -DEG * Math.min(fov * 0.5 - 10, 21 - 0.36 * (fov - 77))

const ease = t => t * t * (3 - 2 * t)

// The direction latch belongs to the view, never to the truck or forecast.
// The wheels can turn the other way during a skid or a tight steering turn.
export class CabTurn {
  constructor() {
    this.configure(1.5, 3.0, 0.8)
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
  directionAt(speed) {
    if (speed >= this.forwardThreshold) return 1
    if (speed <= -this.reverseThreshold) return -1
    return 0
  }
  reset(speed = 0, facing = 1) {
    this.cooldownTicks = Math.round(this.cooldown / DT)
    this.cancel()
    this.pending = this.directionAt(speed)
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
  observe(speed) {
    // Holding still keeps the last sight line. Ignore chatter near rest.
    // A brief correction during the cooldown must never be queued for
    // later. Require fresh evidence after the lockout has expired.
    if (this.manualTravel && speed * this.manualTravel <= stoppedSpeed) this.manualTravel = 0
    if (this.remaining > 0) {
      --this.remaining
      return
    }
    if (this.manualTravel || this.directionAt(speed) !== -this.direction) {
      this.ticks = 0
    } else if (++this.ticks >= Math.round(0.05 / DT)) {
      this.ticks = 0
      this.direction *= -1
      this.remaining = this.cooldownTicks
      this.pending = this.direction
    }
  }
  flip(view) {
    const facing = this.motion?.direction ?? (Math.cos(view.look) >= 0 ? 1 : -1)
    this.pending = 0
    if (view.autoLook) {
      // End can set up a rear view without ever reaching the reverse
      // threshold. Honour an in-motion glance until that travel leg ends.
      this.ticks = 0
      this.direction = -facing
      this.manualTravel = this.directionAt(view.current?.speed) === facing ? facing : 0
    }
    this.begin(view, -facing)
    this.manualGlance = facing > 0
    if (this.manualGlance && view.autoSight) view.sight?.release()
  }
  begin(view, direction) {
    this.manualGlance = false
    const rear = direction < 0
    const yaw = rear ? Math.PI : 0
    // In truck coordinates a positive yaw turns left. For a half-turn
    // go over the left shoulder and come back the same way. From a
    // side glance use the short arc even after several manual rotations.
    const raw = yaw - view.look
    let arc = Math.atan2(Math.sin(raw), Math.cos(raw))
    if (Math.abs(Math.abs(arc) - Math.PI) < 1e-8) arc = rear ? Math.PI : -Math.PI
    const target = rear ? rearEye() : homeEye()
    const pitch = rear ? rearPitch(view.cabFov) : forwardPitch
    // End may have lined up the sight before the truck moved.
    if (view.look === yaw && view.tilt === pitch && view.zoom === 1 && view.eye.equals(target)) {
      this.motion = null
      return
    }
    this.motion = {
      direction, yaw, pitch, target, arc, elapsed: 0,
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
