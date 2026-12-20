// The 7500 manual names three release settings but provides no curves.
// These are estimated tangential force limits (N) at the drive tread.
// Short retains the 1.3.1 force limits during and after handle return.
export const coastForces = Object.freeze({ short: 4300, medium: 3000, long: 1850 })
export const stoppedSpeed = 0.025
export const validCoast = (value) => Object.hasOwn(coastForces, value)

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
