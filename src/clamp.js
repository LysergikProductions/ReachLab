import { floorHeight } from './dockSurface.js'
import { gripStart } from './pressure.js'
// A powered gripper has its own stroke even with nothing between the shoes.
// Positions and stops are in the fork frame. The renderer reads these exact
// coordinates. A command reverses an unfinished stroke as well as a full one.
import { Vector3 as V } from 'three'
import { face, forkRot, massProps, loadBase } from './inertia.js'
import { DT, clamp, G } from './spec.js'
import { drumReach } from './freight.js'

const open = 0.44,
  stop = 0.185,
  padY = 0.02
const jawSpeed = 0.77
const mm = (v) => Math.round(Math.abs(v) * 1000) + ' mm'
const approach = (x, target, d = jawSpeed * DT) => (Math.abs(x - target) <= d ? target : x + Math.sign(target - x) * d)

export function initialJaws(closed = false) {
  if (closed) return { left: -stop, right: stop, z: -drumReach, mode: 'closed', sequence: 0 }
  return { left: -open, right: open, z: -drumReach, mode: 'open', sequence: 0 }
}
export function addClampHulls(s, out, wq, box) {
  const f = face(s),
    q = forkRot(s),
    j = s.jaws
  function housing(x, y, z, w, h, d) {
    box(new V(x, y, z).applyQuaternion(q).add(f), w, h, d, 'carriage', wq)
    out.at(-1).clampPart = true
  }
  housing(0, 0.004, -1.044, 0.854, 0.11, 0.118)
  const back = -1.095,
    front = j.z - 0.16
  for (const side of [-1, 1]) {
    housing(side * 0.271, -0.022, -0.591, 0.134, 0.07, 0.99)
    const x = side < 0 ? j.left : j.right
    housing(x + side * 0.023, padY, (back + front) / 2, 0.046, 0.072, back - front)
  }
}
function seat(s, b, local) {
  const p = b.p,
    rot = s.q.clone().multiply(forkRot(s)).invert()
  const rear = b.e[2].clone().applyQuaternion(rot)
  const old = s.com,
    m = s.mass.mass
  const a = b.body
  const spin = new V()
  const load = {
    ...p,
    dx: local.x,
    dz: -local.z - drumReach,
    gripHeight: -local.y,
    gripRotation: rot.clone().multiply(b.q).toArray(),
    az: Math.atan2(rear.x, rear.z),
  }
  s.load = load
  gripStart(s)
  s.loadVY = a?.v.y || 0
  s.flex.settle(null)
  s.arm = { head: -p.mass * G }
  s.flex.pose(load)
  s.mass = massProps(s)
  s.com = s.world(s.mass.c)
  // Inelastic capture conserves the two bodies' linear and angular
  // momenta about their new combined centre. A sleeping drum is at rest.
  s.L.add(spin.subVectors(old, s.com).cross(s.v).multiplyScalar(m))
  s.v.multiplyScalar(m)
  if (a) {
    s.L.add(a.L).add(spin.subVectors(a.com, s.com).cross(a.v).multiplyScalar(p.mass))
    s.v.addScaledVector(a.v, p.mass)
  }
  s.v.divideScalar(s.mass.mass)
  s.lastV.copy(s.v)
  s.lastDeckVelocity = null
  s.awake.delete(b)
  s.stock.splice(s.stock.indexOf(b), 1)
  s.focusBox = null
  s.revision++
  s.holdTime = 0
  s.note('Gripped drum · ' + p.mass + ' kg')
}

// Intersect each drum axis with the actual pad plane. Aiming above a bottom
// drum's old rib mark must not select the drum sitting above it.
function alignment(s, things) {
  const mount = s.world(face(s)),
    rot = s.q.clone().multiply(forkRot(s)),
    inv = rot.clone().invert()
  const frame = [new V(1, 0, 0), new V(0, 1, 0), new V(0, 0, 1)].map((a) => a.applyQuaternion(rot))
  let score = Infinity,
    best = null
  const obstructions = []
  for (const b of things) {
    const o = b.o.clone().sub(mount).applyQuaternion(inv)
    if (b.p?.kind === 'drum' && Math.abs(o.z + drumReach) < 1.1 && Math.abs(o.x) < 1.1) {
      const base = new V(b.p.x, b.p.y, b.p.z).sub(mount).applyQuaternion(inv)
      const axis = b.e[1].clone().applyQuaternion(inv)
      const r = b.l[0],
        height = 2 * b.l[1]
      const h = (padY - base.y) / Math.max(0.1, axis.y)
      const x = base.x + axis.x * h,
        z = base.z + axis.z * h
      const edge = 0.043 + r * Math.hypot(axis.x, axis.z)
      const vertical = h - clamp(h, edge, height - edge)
      const dz = z + drumReach
      const clear =
        Math.abs(x) + r <= open + 0.001 && Math.abs(x) <= 0.108 && Math.abs(dz) <= 0.105 && z + r <= -1.1
      const aligned = clear && vertical === 0 && axis.y > 0.994 && r > stop && r <= 0.32
      const cost = (aligned ? 0 : 2) + Math.hypot(x, dz, vertical)
      if (cost < score) {
        score = cost
        best = { b, base, x, z, r, h, vertical, aligned, axis }
      }
    }
    // Sweep the inner faces inward against other cargo or the racking.
    // Conservative box projections are used for foreign obstructions.
    if (s.jaws.mode !== 'closing') continue
    if (Math.abs(o.y - padY) > b.radius(frame[1]) + 0.036) continue
    const d = b.radius(frame[2]),
      w = b.radius(frame[0])
    if (o.z - d > -1.095 || o.z + d < -drumReach - 0.27 || Math.abs(o.x) > open + w + 0.046) continue
    obstructions.push({ b, lo: o.x - w, hi: o.x + w, front: o.z + d })
  }
  return { best, obstructions }
}
function guide(t) {
  if (!t) return 'Enter to close jaws'
  const { x, z, vertical, axis, aligned, b } = t
  if (aligned) return 'Jaws aligned · ' + b.p.mass + ' kg · Ø ' + mm(t.r * 2)
  if (Math.abs(b.e[1].y) < 0.5) return 'Drum on its side'
  if (axis.y <= 0.994) return 'Level jaws with drum'
  if (Math.abs(x) > 0.108 || Math.abs(x) + t.r > open + 0.001)
    return 'Shift ' + (x > 0 ? 'right' : 'left') + ' · ' + mm(x)
  const dz = z + drumReach
  if (Math.abs(dz) > 0.105 || z + t.r > -1.1) return (dz > 0 ? 'Retract' : 'Reach forward') + ' · ' + mm(dz)
  if (vertical) return (vertical > 0 ? 'Lower' : 'Raise') + ' · ' + mm(vertical)
  return 'Outside jaw range'
}

function closing(s, things, best, obstructions) {
  const j = s.jaws
  // Opposed slides close independently around an off-centre drum. The
  // short floating pad travel follows the centre within the shoe depth.
  const t = best?.aligned ? best : null
  let l = t ? t.x - t.r : -stop,
    r = t ? t.x + t.r : stop,
    z = t ? t.z : -drumReach,
    blocked = false
  for (const o of obstructions) {
    if (o.b === t?.b || o.front < z - 0.16) continue
    if (o.hi < j.left - 0.046 || o.lo > j.right + 0.046) continue
    // Stop each shoe on the first obstruction. A one-sided contact
    // never captures a load, even when two different objects touch.
    if (o.lo < l && o.hi >= j.left - 0.001) {
      l = Math.max(j.left, o.lo - 0.0003)
      blocked = true
    }
    if (o.hi > r && o.lo <= j.right + 0.001) {
      r = Math.min(j.right, o.hi + 0.0003)
      blocked = true
    }
  }
  // A drum entering from the side late in a stroke cannot be magnetically
  // pulled through an already closed pad.
  if (t && (j.left > l + 0.002 || j.right < r - 0.002)) {
    j.mode = 'blocked'
    return
  }
  j.z = approach(j.z, z)
  j.left = approach(j.left, l)
  j.right = approach(j.right, r)
  if (j.left !== l || j.right !== r || j.z !== z) return
  const moving =
    t && (s.groundSpeed > 0.5 || (t.b.body && (t.b.body.v.length() > 0.55 || t.b.body.omega.length() > 1.0)))
  if (blocked || moving) j.mode = 'blocked'
  else if (!t) j.mode = 'closed'
  else {
    j.mode = 'held'
    seat(s, t.b, t.base)
    things.splice(things.indexOf(t.b), 1)
    s.near = null
  }
}

export function clampHandling(s, things, u, free) {
  const j = s.jaws
  const enabled = !u.brake && !s.powerLoss && !s.tip
  s.unseat = false
  s.canGrip = false
  const request = enabled && u.grip
  if (request || (s.tip && s.load)) {
    j.sequence++
    if (s.load) {
      const at = s.world(loadBase(s)),
        gap = at.y - floorHeight(s, at.x, at.z)
      free(s, things)
      gripStart(s)
      s.stackBox = null
      s.stackKg = 0
      s.carrying = false
      s.pickup = null
      if (!s.tip) s.note(gap < 0.025 ? 'Drum set down' : 'Drum released')
      j.mode = 'opening'
    } else j.mode = j.mode === 'open' || j.mode === 'opening' ? 'closing' : 'opening'
  }
  if (s.tip) return
  if (s.load) {
    const at = s.world(loadBase(s)),
      gap = at.y - floorHeight(s, at.x, at.z)
    s.hint = s.stackBox
      ? 'Clamped ' + s.load.mass + ' kg · Loose above ' + s.stackBox.p.mass + ' kg'
      : gap < 0.025
        ? 'Drum at floor · Enter to release'
        : 'Drum gripped · ' + mm(gap) + ' above floor'
    return
  }
  if (!enabled && (j.mode === 'closing' || j.mode === 'opening')) {
    s.hint = 'Jaws stopped · Control unavailable'
    return
  }
  if (j.mode === 'opening') {
    j.left = approach(j.left, -open)
    j.right = approach(j.right, open)
    j.z = approach(j.z, -drumReach)
    if (j.left === -open && j.right === open && j.z === -drumReach) j.mode = 'open'
  }
  if (j.mode === 'open' || j.mode === 'closing') {
    const { best, obstructions } = alignment(s, things)
    s.near = best?.b || null
    if (j.mode === 'open') {
      s.canGrip = !!best?.aligned
      s.hint = guide(best)
      return
    }
    closing(s, things, best, obstructions)
  }
  s.hint =
    j.mode === 'blocked'
      ? 'No grip · Enter to reopen'
      : j.mode === 'closed'
        ? 'Closed empty · Enter to reopen'
        : j.mode === 'held'
          ? 'Drum gripped'
          : j.mode === 'closing'
            ? 'Closing jaws'
            : 'Opening jaws'
}

// Keep the original single top drum identifier for the gripper hint
// and legacy CSV. Scale, stability and fork loads use all support paths.
export function supportedDrum(s, contacts) {
  s.stackBox = null
  s.stackKg = 0
  if (!s.load) return
  let strongest = 0
  for (const c of contacts) {
    if (c.kind !== 'load' || c.stock?.p.kind !== 'drum' || c.normal.n.y >= -0.6) continue
    const n = -c.normal.n.y * c.normal.p
    if (n > strongest) {
      strongest = n
      s.stackBox = c.stock
    }
  }
  if (s.stackBox) s.stackKg = s.stackBox.p.mass
}
