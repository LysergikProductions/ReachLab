// Drive-tread force limits in N. The 4250 and 5500 retain their
// previous profiles. Partial roll-off shares the neutral return curve.
export const coastForces = Object.freeze({ short: 4300, medium: 3000, long: 1850 })
export const stoppedSpeed = 0.025
export const returnRate = 4.3
export const fineSpeed = 0.55 // m/s
export const validCoast = (value) => Object.hasOwn(coastForces, value)

// Signed lever setpoint in m/s, before launch slew or tyre feedback.
// On the 4250 the lever always spans the straight-line speed range.
// Steering and height can limit that request without rescaling the lever.
export function travelDemand(s, drive, fine) {
  const range = s.dock ? s.spec.travelMax : s.limit
  const normal = Math.min(Math.abs(drive) * range, s.limit)
  if (!fine) return Math.sign(drive) * normal
  // Interpolate the capped requests so a 4250 already at its steering
  // limit does not multiply a partial input by the reduced speed cap.
  const slow = Math.min(Math.abs(drive) * Math.min(fineSpeed, range), s.limit)
  return Math.sign(drive) * (fine === true || fine === 1 ? slow : normal + (slow-normal)*fine)
}

// The old Medium feel is the reference for 7500 Short. Medium is fitted
// to 5.6–6.1 s from 6 km/h on empty forks. Long adds only about a tenth
// of the empty truck’s default rolling resistance as motor drag.
export const reachCoastForces = Object.freeze({
  short: coastForces.medium, medium: 710, long: 50
})

// A pallet pressing back against the extending carriage can briefly move
// the drive contact faster than 0.025 m/s. While already holding at rest,
// give the reach truck the same low-speed margin as handle take-up.
// This never engages during a coast or constrains chassis motion.
export function retainingHold(s, wheel) {
  return !s.dock && !s.picker && wheel.brakeMode === 'neutral' &&
    Math.max(Math.abs(wheel.rolling), Math.abs(wheel.tread)) < 0.12
}

export function coastLimit(s, wheel, returning = Math.abs(s.handle)) {
  const speed = Math.abs(wheel.rolling)
  if (speed <= stoppedSpeed || retainingHold(s, wheel)) return 11500
  const mode = s.cfg.coast
  if (!s.dock && !s.picker) return reachCoastForces[mode]
  if (mode === 'short') {
    if (speed < 0.12) return 11500
    if (returning >= 0.02) return 7400
  }
  return coastForces[mode]
}

// Measure actual horizontal rear-axle path length, including turns. The
// meter observes the solver and never feeds a requested distance back in.
export class CoastMeter {
  constructor() {
    this.driving = false
    this.run = null
  }
  beforeStep(s, u) {
    const powered = !!u.drive && !u.brake && !s.tip
    const neutral = !u.drive && !u.brake && !s.tip
    if (this.run?.active && !neutral) this.interrupt()
    if (this.driving && neutral && s.groundSpeed > stoppedSpeed) {
      this.run = {
        active: true,
        partial: false,
        profile: s.cfg.coast,
        speed: s.groundSpeed,
        distance: 0,
        start: s.clock,
        elapsed: 0,
        x: s.o.x,
        z: s.o.z,
      }
    }
    this.driving = powered
  }
  interrupt() {
    if (!this.run?.active) return
    this.run.partial = true
    this.run.active = false
  }
  afterStep(s) {
    const r = this.run
    if (!r?.active) return
    if (r.profile !== s.cfg.coast) r.profile = 'mixed'
    r.distance += Math.hypot(s.o.x - r.x, s.o.z - r.z)
    r.x = s.o.x
    r.z = s.o.z
    r.elapsed = s.clock - r.start
    if (s.contact || s.tip) this.interrupt()
    else if (s.groundSpeed <= stoppedSpeed) r.active = false
  }
}
