// Read-only consumer of the live simulation. A fixed-size circular history
// lets a user change the averaging period, even during pause, without
// touching the physics clock, predictions, or recording.
import { TPS, G, clamp } from './spec.js'

const stride = 9
const capacity = 240 // one second at maximum rate

export class LoadDisplay {
  constructor() {
    this.ring = new Float64Array(capacity * stride)
    this.sum = new Float64Array(stride)
    this.flex = {left:{}, right:{}}
    this.window = 100
    this.everyFrame = false
    this.size = this.write = this.phase = 0
  }

  configure(samples, everyFrame, s) {
    this.window = Number.isInteger(samples) && samples >= 1 && samples <= capacity ? samples : 100
    this.everyFrame = !!everyFrame
    this.sum.fill(0)
    const used = Math.min(this.size, this.window)
    for (let age = used; age > 0; --age) {
      const offset = ((this.write + capacity - age) % capacity) * stride
      for (let j = 0; j < stride; j++) this.sum[j] += this.ring[offset + j]
    }
    if (s) this.publish(s)
  }

  reset(s) {
    this.size = this.write = this.phase = 0
    this.sum.fill(0)
    // Show a valid value before the first live tick. Don't insert it as
    // an extra sample or pad the history with zeros.
    this.publish(s)
  }

  tick(s) {
    const a = this.ring, sum = this.sum, i = this.write * stride
    if (this.size >= this.window) {
      const old = ((this.write + capacity - this.window) % capacity) * stride
      for (let j = 0; j < stride; j++) sum[j] -= a[old + j]
    }
    const { left, right } = s.flex
    a[i] = s.netN
    a[i+1] = s.backrestKg
    a[i+2] = s.load || s.pickup?.box ? 1 - s.bearingShare : 0
    a[i+3] = left.force
    a[i+4] = left.force * left.at
    a[i+5] = left.tip
    a[i+6] = right.force
    a[i+7] = right.force * right.at
    a[i+8] = right.tip
    for (let j = 0; j < stride; j++) sum[j] += a[i + j]
    this.write = (this.write + 1) % capacity
    this.size = Math.min(capacity, this.size + 1)
    this.phase += 24
    const refresh = this.phase >= TPS
    if (refresh) this.phase -= TPS
    if (refresh || this.everyFrame) this.publish(s)
  }

  publish(s) {
    const n = Math.min(this.window, this.size)
    const sum = this.sum
    this.netN = n ? Math.max(0, sum[0] / n) : s.netN
    this.netKg = this.netN / G
    this.backrestKg = n ? Math.max(0, sum[1] / n) : s.backrestKg
    this.bearingShare = n ? clamp(1 - sum[2] / n, 0, 1) : s.bearingShare
    blade(this.flex.left, s.flex.left, sum, 3, n)
    blade(this.flex.right, s.flex.right, sum, 6, n)
    // Positional instruments show the latest position on the same beat.
    // Only the load channels above are averaged.
    this.h = s.h
    this.tilt = s.tilt
    this.reach = s.reach
    this.shift = s.shift
  }
}

function blade(out, raw, sum, i, n) {
  out.force = n ? Math.max(0, sum[i] / n) : raw.force
  // Centre of pressure = sum of moments / sum of forces. Samples with
  // no contact must not pull the dot towards a stale pressure centre.
  out.at = n && out.force > 1 ? sum[i+1] / sum[i] : raw.at
  out.tip = n ? sum[i+2] / n : raw.tip
}
