import { Vector3 as V } from "three"
// Standing operator, metres and radians in the same world as the trucks.
// The model never owns a second camera or consumes browser input directly.
import { clamp, rackRuns, warehouse } from './spec.js'
import { cabinetCentre } from './bayLayout.js'
import { fixedNear, truckBoxes } from './geometry.js'
import { floorHeight } from './dockSurface.js'

const radius = 0.22, height = 1.72, eye = 1.59
const walk = 1.45, brisk = 2.25
const pitchLimit = 1.48

// Use the horizontal footprint of an oriented hull, projected conservatively
// for tilted cargo and masts. A round footprint allows sliding past corners.
// Test the complete standing height, including forks close to the floor.
function contact(b, x, z, floor, normal) {
  const dx = x - b.o.x, dz = z - b.o.z
  if (Math.abs(dx) >= b.a + radius || Math.abs(dz) >= b.c + radius ||
      b.o.y - b.b >= floor + height || b.o.y + b.b <= floor) return 0
  const axis = Math.abs(b.e[0].y) < 0.7 ? b.e[0] : b.e[2]
  const len = Math.hypot(axis.x, axis.z), c = axis.x / len, s = axis.z / len
  const u = c * dx + s * dz, v = c * dz - s * dx
  let a = 0, d = 0
  for (let k = 0; k < 3; k++) {
    const e = b.e[k]
    a += b.l[k] * Math.abs(c * e.x + s * e.z)
    d += b.l[k] * Math.abs(c * e.z - s * e.x)
  }
  let nu = u - clamp(u, -a, a), nv = v - clamp(v, -d, d)
  const gap = Math.hypot(nu, nv)
  if (gap >= radius) return 0
  if (!normal) return radius - gap
  let depth = radius - gap
  if (gap > 1e-9) {
    nu /= gap
    nv /= gap
  } else if (a - Math.abs(u) < d - Math.abs(v)) {
    nu = Math.sign(u) || 1
    depth += a - Math.abs(u)
  } else {
    nv = Math.sign(v) || 1
    depth += d - Math.abs(v)
  }
  normal.x = c * nu - s * nv
  normal.z = c * nv + s * nu
  return depth
}

function nearby(s, x, z, reach) {
  const boxes = []
  const r = reach + radius
  for (const list of [fixedNear(s, x, z, r, r, floorHeight(s,x,z) + height + r), s.stock])
    for (const b of list)
      if (Math.abs(x - b.o.x) <= b.a + r && Math.abs(z - b.o.z) <= b.c + r)
        boxes.push(b)
  for(const cart of s.push||[])if (Math.abs(x-cart.o.x)<r+.86 && Math.abs(z-cart.o.z)<r+.86)
    for(const b of cart.boxes)boxes.push(b)
  return boxes
}

function clear(s, boxes, x, z, endX, endZ, ignore) {
  const dx = endX - x, dz = endZ - z
  const count = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.045))
  for (let i = 0; i <= count; i++) {
    const u = x + dx * i / count, v = z + dz * i / count
    const y = floorHeight(s, u, v)
    for (const b of boxes) {
      if (ignore != null && b.parked === ignore) continue
      if (contact(b, u, v, y) > 1e-6) return false
    }
  }
  return true
}

// The 4250's rear step is offset towards the operator's right. Both open
// towards local +Z. Aisle and trailer starts may be at any world heading.
function threshold(s,side=1) {
  if(s.picker){
    const yaw=s.yaw()+side*Math.PI/2
    const a=s.world(new V(side*.713,0,-1.387))
    return {x:a.x,z:a.z,yaw,c:Math.cos(yaw),t:Math.sin(yaw)}
  }
  const yaw = s.yaw(), x = s.dock ? 0.18 : 0, z = s.spec.rearEdge
  const c = Math.cos(yaw), t = Math.sin(yaw)
  return { x: s.o.x + c * x + t * z, z: s.o.z + c * z - t * x, yaw, c, t }
}

function landing(s, id,side=1) {
  const door = threshold(s,side)
  const boxes = nearby(s, door.x, door.z, 2.4)
  // Also support probing before the truck has been added to the parked list.
  id ??= boxes.find(b => b.parked != null &&
    contact(b, s.o.x, s.o.z, s.o.y) >= radius)?.parked
  if (id == null || !boxes.some(b => b.parked === id)) {
    id ??= Symbol()
    for (const b of truckBoxes(s)) {
      b.parked = id
      boxes.push(b)
    }
  }
  // Prefer a full step back. In a tight charging bay there is still room
  // for a short step followed by a turn and a walk along the charger rack.
  for (const back of [0.62, 0.42, 0.28, 0.24]) {
    for (const side of [0, 0.24, -0.24, 0.47, -0.47]) {
      const x = door.x + door.c * side + door.t * back
      const z = door.z + door.c * back - door.t * side
      if (!clear(s, boxes, door.x, door.z, x, z, id)) continue
      const away = door.yaw + Math.PI
      // On the receiving floor prefer the same destination as the walking
      // compass, provided there is space to take the first step towards it.
      const bays = Math.atan2(x - cabinetCentre.x, z - cabinetCentre.z)
      const directions = [away, away + Math.PI / 2, away - Math.PI / 2,
        away + Math.PI / 4, away - Math.PI / 4]
      if (x > warehouse.west+1 && x < rackRuns[0][0] && z > -7 && z < cabinetCentre.z+15) directions.unshift(bays)
      for (const yaw of directions) {
        if (clear(s, boxes, x, z, x - Math.sin(yaw) * 0.68, z - Math.cos(yaw) * 0.68))
          return { x, z, yaw }
      }
    }
  }
  return null
}

export class Walker {
  constructor() {
    this.x = this.z = this.yaw = this.pitch = this.floor = 0
    this.vx = this.vz = this.speed = this.gait = this.phase = 0
    this.normal = { x: 0, z: 0 }
  }
  exit(s, id) {
    const p = landing(s, id) || (s.picker && landing(s,id,-1))
    if (!p) return false
    this.world = s
    this.x = p.x
    this.z = p.z
    this.yaw = p.yaw
    this.pitch = -0.07
    this.floor = floorHeight(s, p.x, p.z)
    this.vx = this.vz = this.speed = this.gait = this.phase = 0
    return true
  }
  nearest(units) {
    const s = this.world
    if (!s) return null
    let best = null, distance = 1.4, boxes
    for (const unit of units) for (const side of unit.sim.picker?[1,-1]:[1]) {
      const door = threshold(unit.sim,side)
      const dx = this.x - door.x, dz = this.z - door.z
      const d = Math.hypot(dx, dz)
      // Allow approaching from either rear quarter, never over the forks.
      if (unit.sim.picker && (d>.96 || dx*door.t+dz*door.c<-.1)) continue
      if (d > distance || dx * door.t + dz * door.c < -0.65) continue
      boxes ??= nearby(s, this.x, this.z, 1.5)
      if (!clear(s, boxes, this.x, this.z, door.x, door.z, unit.id)) continue
      distance = d
      best = unit
    }
    return best
  }
  look(dx, dy) {
    this.yaw -= dx * 0.0036
    this.pitch = clamp(this.pitch - dy * 0.0036, -pitchLimit, pitchLimit)
  }
  step(s, keys, dt) {
    if (!(dt > 0 && Number.isFinite(dt))) return
    this.world = s
    const forward = keys.has('KeyW') - keys.has('KeyS')
    const right = keys.has('KeyD') - keys.has('KeyA')
    const turn = keys.has('ArrowLeft') - keys.has('ArrowRight')
    const tilt = keys.has('ArrowUp') - keys.has('ArrowDown')
    const pace = keys.has('ShiftLeft') || keys.has('ShiftRight') ? brisk : walk
    const scale = pace / Math.max(1, Math.hypot(right, forward))
    const boxes = nearby(s, this.x, this.z, brisk * dt + 0.05)
    // The longest substep is 25 mm, well inside the minimum swept radius
    // of a post or a blade even if the render clock misses several frames.
    const count = Math.ceil(dt * 90), h = dt / count
    const blend = -Math.expm1(-(forward || right ? 8 : 13) * h)
    let moved = 0
    for (let i = 0; i < count; i++) {
      this.yaw += turn * 1.95 * h
      this.pitch = clamp(this.pitch + tilt * 1.45 * h, -pitchLimit, pitchLimit)
      const c = Math.cos(this.yaw), t = Math.sin(this.yaw)
      this.vx += ((right * c - forward * t) * scale - this.vx) * blend
      this.vz += ((-forward * c - right * t) * scale - this.vz) * blend
      let x = this.x + this.vx * h, z = this.z + this.vz * h
      const n = this.normal
      for (let pass = 0; pass < 4; pass++) {
        const floor = floorHeight(s, x, z)
        let free = true
        for (const b of boxes) {
          const depth = contact(b, x, z, floor, n)
          if (!depth) continue
          free = false
          x += n.x * (depth + 1e-7)
          z += n.z * (depth + 1e-7)
          // Remove only the inward speed. Keep motion along a wall or load.
          const into = Math.min(0, this.vx * n.x + this.vz * n.z)
          this.vx -= into * n.x
          this.vz -= into * n.z
        }
        if (free) break
      }
      const d = Math.hypot(x - this.x, z - this.z)
      moved += d
      this.x = x
      this.z = z
      this.floor = floorHeight(s, x, z)
      // Distance-driven gait fades out when stopped or pushing a wall.
      const speed = d / h
      this.phase += d * Math.PI / (0.72 + 0.12 * clamp((speed - walk) / (brisk - walk), 0, 1))
      this.gait += (Math.min(speed / walk, 1.22) - this.gait) * -Math.expm1(-14 * h)
    }
    this.speed = moved / dt
  }
  camera(cam) {
    const sway = Math.sin(this.phase) * this.gait * 0.009
    const bounce = Math.sin(2 * this.phase) * this.gait * 0.011
    cam.position.set(this.x + Math.cos(this.yaw) * sway, this.floor + eye + bounce,
      this.z - Math.sin(this.yaw) * sway)
    cam.rotation.set(this.pitch, this.yaw, 0, 'YXZ')
  }
}
