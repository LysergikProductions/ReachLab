// Loose single drums. Local Y is the cylinder axis. The visible shell
// rotates with b.q while the ground support line depends only on the axis.
import { Vector3 as V } from 'three'
import { clamp, drain, terrain } from './spec.js'
import { floorTerrain, joint } from './dockSurface.js'
import { van } from './shipment.js'
import { up } from './inertia.js'

// Effective offset of the floor reaction under a loaded hoop, in m.
// An estimate for this simulation, independent of the truck's tyre setting.
export const rollingArm = 0.0025

// Resolve a bounded resisting moment in the same iteration as the contact
// friction. At low speed the impulse can cancel spin without reversing it.
// A receding contact cannot brake a flying drum.
export function rollRow(a, axis, radius, mu, floorSpin = 0) {
  const jac = axis.clone().applyMatrix3(a.inv)
  return { axis, jac, k: 1 / axis.dot(jac), limit: Math.min(rollingArm, mu * radius), p: 0, floorSpin }
}
export function solveRoll({normal, roll}) {
  const body = normal.a
  const max = roll.limit * normal.p
  const next = clamp(roll.p - (body.omega.dot(roll.axis) - roll.floorSpin) * roll.k, -max, max)
  const d = next - roll.p
  if (d) {
    body.L.addScaledVector(roll.axis, d)
    body.omega.addScaledVector(roll.jac, d)
    roll.p = next
  }
}

// Point on one circular rim with the lowest projection onto the local
// normal. Both ends can carry load independently. A tilted drum can land
// on one edge, rock on the base, or cross over into rolling on both rims.
function rimPoint(c, axis, radius, n) {
  const radial = axis.clone().multiplyScalar(n.dot(axis)).sub(n).normalize()
  return radial.multiplyScalar(radius).add(c)
}
function onGrade(c, axis, radius, slope) {
  let point = rimPoint(c, axis, radius, up)
  const n = new V()
  // The grade direction changes over the diameter of a drum. Re-evaluate
  // at its actual point of contact, including on the grate.
  for (let i = 0; i < 4; i++) {
    terrain(point.x, point.z, slope, n)
    const next = rimPoint(c, axis, radius, n)
    if (next.distanceToSquared(point) < 1e-14) break
    if (n.y === 1) {
      // The two planes meet at the lip. The extremum can lie on this
      // edge when neither plane's tangent point lies on that plane.
      const lip = Math.hypot(point.x - drain.x, point.z - drain.z) >= drain.r
      if (lip) {
        let lo = next, hi = point
        for (let step = 0; step < 12; step++) {
          const mid = lo.clone().lerp(hi, 0.5).sub(c).setLength(radius).add(c)
          if (Math.hypot(mid.x - drain.x, mid.z - drain.z) >= drain.r) hi = mid
          else lo = mid
        }
        return hi
      }
      break
    }
    point = next
  }
  return point
}

export function drumFeet(b, slope, s) {
  const axis = b.e[1], radius = b.l[0], half = b.l[1]
  const axial = Math.abs(axis.y)
  const down = Math.sqrt(Math.max(0, 1 - axial * axial))
  const dock = s?.dockBed && b.o.x < joint.hinge + half + radius &&
    Math.abs(b.o.z - van.centre) < joint.halfWidth + half + radius
  if (!dock && b.o.y - (axial * half + down * radius) > 0.003) return []
  const graded = slope > 0 && Math.hypot(b.o.x - drain.x, b.o.z - drain.z) < drain.r + half + radius
  const points = []
  for (const sign of [-1, 1]) {
    const centre = b.o.clone().addScaledVector(axis, sign * half)
    if (!dock && centre.y - down * radius > 0.003) continue
    if (down < (graded || dock ? 0.16 : 0.02)) {
      // A near-flat end cap needs a footprint to react to tipping moments.
      // Anchor the polygon to world directions to keep spin phase irrelevant.
      const x = new V(1,0,0).addScaledVector(axis,-axis.x).normalize().multiplyScalar(radius)
      const y = new V().crossVectors(axis, x)
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4
        points.push(centre.clone().addScaledVector(x, Math.cos(angle)).addScaledVector(y, Math.sin(angle)))
      }
    } else if (dock) {
      const n = new V()
      floorTerrain(s, centre.x, centre.z, n)
      points.push(rimPoint(centre, axis, radius, n))
    } else points.push(graded ? onGrade(centre, axis, radius, slope) : rimPoint(centre, axis, radius, up))
  }
  return points
}

// Spin-independent narrow phase for the curved flank of a loose drum.
// A box face parallel to the axis yields a contact line, while an edge or
// a corner can yield a single contact. Return undefined for an end impact
// so the ordinary face manifold can handle a flat cap.
export function drumSideHit(drum, box, pad, flip) {
  const axis = drum.e[1], d = drum.o.clone().sub(box.o)
  const half = drum.l[1], radius = drum.l[0]
  const cap = half + box.radius(axis) - Math.abs(d.dot(axis))
  if (cap <= -pad) return null
  const x = box.e.map(e => e.dot(d)), u = box.e.map(e => e.dot(axis))
  // Minimise distance from the finite axis segment to the box. Each
  // coordinate contributes a quadratic only outside its slab.
  const closest = (t, delta) => {
    let derivative = 0, curvature = 0
    delta.set(0, 0, 0)
    for (let i = 0; i < 3; i++) {
      const at = x[i] + u[i] * t
      const gap = at - clamp(at, -box.l[i], box.l[i])
      if (!gap) continue
      derivative += u[i] * gap
      curvature += u[i] * u[i]
      delta.addScaledVector(box.e[i], gap)
    }
    return curvature > 1e-16 ? derivative / curvature : 0
  }
  const n = new V()
  let lo = -half, hi = half, t = clamp(-d.dot(axis), lo, hi)
  for (let i = 0; i < 12; i++) {
    const step = closest(t, n)
    if (Math.abs(step) < 1e-10) break
    if (step > 0) hi = t
    else lo = t
    const nt = t - step
    t = nt < lo || nt > hi ? (lo + hi) / 2 : nt
  }
  closest(t, n)
  const distance = n.length()
  const depth = radius - distance
  if (depth <= -pad) return null
  if (distance < 1e-7 || cap < depth || Math.abs(n.dot(axis)) > 1e-6 * distance) return
  n.divideScalar(distance)
  // Extreme points of the support line which project to the same
  // closest box feature. They can carry different forces in a turn.
  lo = -half
  hi = half
  for (let i = 0; i < 3; i++) {
    if (Math.abs(u[i]) < 1e-8) continue
    const offset = x[i] - n.dot(box.e[i]) * distance
    const p = (-box.l[i] - offset) / u[i], q = (box.l[i] - offset) / u[i]
    lo = Math.max(lo, Math.min(p, q))
    hi = Math.min(hi, Math.max(p, q))
  }
  const point = drum.o.clone().addScaledVector(n, -radius + depth / 2)
  if (flip) n.negate()
  const at = v => ({ point: point.clone().addScaledVector(axis, v), n, depth })
  const line = hi - lo > 0.001 ? [at(lo), at(hi)] : [at(t)]
  return { ...line[0], line }
}

// A rolling drum meets another curved shell. Use the closest pair of
// points on their axes. Parallel drums can share an entire contact line.
export function drumPairHit(a, b, pad) {
  const u = a.e[1], v = b.e[1], d = a.o.clone().sub(b.o)
  const dot = u.dot(v), det = 1 - dot * dot
  const x = d.dot(u), y = d.dot(v)
  let first, last, delta
  if (det < 1e-10) {
    first = Math.max(-a.l[1], -x - b.l[1])
    last = Math.min(a.l[1], -x + b.l[1])
    if (first >= last) return
    delta = d.addScaledVector(u, -x)
  } else {
    first = last = (dot * y - x) / det
    const t = (y - dot * x) / det
    if (Math.abs(first) > a.l[1] || Math.abs(t) > b.l[1]) return
    delta = d.addScaledVector(u, first).addScaledVector(v, -t)
  }
  const dist = delta.length()
  const depth = a.l[0] + b.l[0] - dist
  if (depth <= -pad) return null
  if (dist < 1e-8 || (det < 1e-10 && last - first < depth)) return
  const n = delta.divideScalar(dist)
  const at = t => ({ n, depth, point: a.o.clone().addScaledVector(u, t).addScaledVector(n, depth / 2 - a.l[0]) })
  const line = last - first > 0.001 ? [at(first), at(last)] : [at((first + last) / 2)]
  return { ...line[0], line }
}
