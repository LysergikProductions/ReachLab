import {fragmentHulls} from './fragment.js'
import { floorHeight, bedAt, joint } from './dockSurface.js'
// Explicit operator action, never used to change the outcome of a tip.
// Save sparse ground positions only. A pallet may have moved since a point
// was visited, so every proposed pose must pass a fresh clearance test.
import { Vector3, Quaternion } from 'three'
import { drain, warehouse, cornersFor } from './spec.js'
import { van } from './shipment.js'
import { up, massProps } from './inertia.js'
import { nearby, truckBoxes, broad, overlap } from './geometry.js'

export function remember(s) {
  if (s.tip || s.lifted || s.contact || s.angle > 1 || s.clock < s.trailTime + 0.1) return
  s.trailTime = s.clock
  const { x, z } = s.o,
    yaw = s.yaw(),
    prev = s.trail.at(-1)
  if (prev && Math.hypot(x - prev.x, z - prev.z) < 0.15 && Math.abs(yaw - prev.yaw) < 0.16) return
  s.trail.push({ x, z, yaw })
  if (s.trail.length > 80) s.trail.shift()
}
export function clearPose(s, restPose) {
  const probe = Object.assign(Object.create(s), {
    corners: cornersFor(s.cfg),
    q: new Quaternion(),
    o: new Vector3(),
    mastDX: 0, mastDZ: 0, mastVX: 0, mastVZ: 0,
    slack: 0,
    h: s.cfg.attachment === 'clamp' ? (s.load ? 0.83 : 0.6) : s.load ? 0.34 : 0.092,
    tilt: 0,
    reach: 0,
    shift: 0,
  })
  probe.flex = s.flex.clone()
  probe.flex.settle(s.load)
  // Recovery rights the truck without straightening its blades. Allow a
  // low, permanently bent tip to clear the slab before searching for space.
  if (probe.flex.left.plastic?.Y || probe.flex.right.plastic?.Y) {
    let raise = 0
    for (const b of truckBoxes(probe))
      if (b.kind === 'fork' || b.kind === 'load') raise = Math.max(raise, 0.02 - (b.o.y - b.b))
    probe.h += raise
  }
  probe.mass = massProps(probe)
  const { x, z } = s.o,
    yaw = s.yaw()
  const within = (x,z,border) => {
    if (x > warehouse.east-border || z>warehouse.south-border || z<warehouse.north+border) return false
    if (x >= warehouse.west+border) return true
    const bed = bedAt(s,z)
    return !!bed && x >= van.mouth-van.length+border && Math.abs(z-bed.centre)<van.inside/2-border
  }
  const free = (u, v, a) => {
    if (!within(u,v,0.7)) return false
    probe.q.setFromAxisAngle(up, a)
    probe.o.set(u, 0, v)
    restPose(probe)
    if (s.dockBed) {
      // Recover on a locally fitted support plane, including the approach.
      const front = -probe.corners[0][1], y = floorHeight(s,u,v)
      const h = floorHeight(s,u-front*Math.sin(a),v-front*Math.cos(a))
      probe.o.y += y
      if (front>0 && h!==y)
        probe.q.multiply(new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.atan2(h-y,front)))
    }
    const atBay = u < joint.hinge+3 && bedAt(s,v,1)
    const things = nearby(probe)
    for(const f of s.fragments)things.push(...fragmentHulls(f))
    for (const b of truckBoxes(probe)) {
      if (!within(b.o.x,b.o.z,0.08) || (!atBay && (b.o.x + b.a > warehouse.east - 0.08 || b.o.x - b.a < warehouse.west + 0.08 || b.o.z + b.c > warehouse.south - 0.08 || b.o.z - b.c < warehouse.north + 0.08)))
        return false
      if (Math.hypot(b.o.x - drain.x, b.o.z - drain.z) < drain.r + Math.hypot(b.a, b.c)) return false
      if (b.o.y - b.b < floorHeight(s, b.o.x, b.o.z)) return false
      // Test the whole pallet, including the open pocket, so a recovered
      // truck is always completely outside a stack.
      const gap = atBay ? 0.04 : 0.12
      for (const o of things) if (broad(b, o, gap) && overlap(b, o, gap)) return false
    }
    return true
  }
  for (let i = s.trail.length - 1; i >= 0; i--) {
    const p = s.trail[i]
    const d = Math.hypot(p.x - x, p.z - z)
    if (d >= 0.5 && d < 3.6 && free(p.x, p.z, p.yaw)) return probe
  }
  // If the approach itself is now occupied, try the nearest clear
  // positions along the current heading, then the rest of the aisle.
  for (let i = 2; i <= 16; i++)
    if (free(x + Math.sin(yaw) * i * 0.25, z + Math.cos(yaw) * i * 0.25, yaw)) return probe
  for (let i = 1; i <= 16; i++)
    for (let j = 0; j < 16; j++) {
      const a = yaw + (j * Math.PI) / 8
      if (free(x + Math.sin(a) * i * 0.5, z + Math.cos(a) * i * 0.5, yaw)) return probe
    }
  for (let v = 6; v < 20; v += 2) for (let u = -14; u <= 14; u += 2) if (free(u, v, 0)) return probe
  return null
}
