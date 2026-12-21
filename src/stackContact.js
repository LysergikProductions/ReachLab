// On two nearly parallel pallet decks the resultant pressure acts within
// their shared footprint. Model it with a normal and two bounded moments.
// Retain a separate friction cone, yaw resistance and momentum per layer.
import { Vector3 as V, Matrix3 } from 'three'
import { DT, clamp } from './spec.js'

function spin(a, b, n, goal = 0) {
  const ja = n.clone().applyMatrix3(a.inv), jb = n.clone().applyMatrix3(b.inv)
  return { n, ja, jb, k: 1 / (ja.dot(n) + jb.dot(n)), p: 0, goal }
}
function spinImpulse(c, r, p) {
  const delta = p - r.p
  if (!delta) return
  r.p = p
  c.aw.addScaledVector(r.ja, delta)
  c.al.addScaledVector(r.n, delta)
  c.bw.addScaledVector(r.jb, -delta)
  c.bl.addScaledVector(r.n, -delta)
}
function moment(c, r, limit) {
  const e = r.goal - c.aw.dot(r.n) + c.bw.dot(r.n)
  spinImpulse(c, r, clamp(r.p + e * r.k, -limit, limit))
}

export function stackPatch(upper, lower, makePatch) {
  const n = lower.e[1], top = upper.e[1], t = lower.e[0], z = lower.e[2]
  // Use the ordinary clipped manifold for tips, edges, corners or
  // appreciably skewed decks. Dimensions and tolerances are in metres.
  if (n.y < .65 || n.dot(top) < .99998 || Math.abs(t.dot(upper.e[0])) < .9995) return null
  const d = upper.o.clone().sub(lower.o)
  const depth = upper.l[1] + lower.l[1] - n.dot(d)
  if (depth < -.0015 || depth > .012) return null
  const hx = lower.l[0] - .5 * Math.abs(d.dot(t)), hz = lower.l[2] - .5 * Math.abs(d.dot(z))
  if (hx < .28 || hz < .32) return null
  const a = upper.body, b = lower.body
  const point = upper.o.clone().lerp(lower.o, .5)
  const c = makePatch(a, b, { point, n, depth }, .36, undefined, t)
  const angular = new V().crossVectors(top, n).multiplyScalar(.21 / DT)
  c.stack = {
    hx, hz, active: false, open: false,
    pitch: spin(a, b, t, angular.dot(t)),
    roll: spin(a, b, z, angular.dot(z)),
    yaw: spin(a, b, n),
  }
  return c
}

export function solveStack(c) {
  const r = c.stack, p = c.normal.p
  moment(c, r.pitch, r.hz * p)
  moment(c, r.roll, r.hx * p)
  moment(c, r.yaw, Math.min(r.hx, r.hz) * c.mu * p)
}

// Sequential contact sweeps propagate a lift too slowly through fourteen
// interfaces. Solve the static-friction trial simultaneously for adjoining
// faces. This reduction lasts only for the trial, without changing any
// pallet transform, identity or integrated mass.
function column(rows) {
  const com = new V(), parts = []
  let mass = 0
  for (let i = 0; i <= rows.length; i++) {
    const c = rows[i], a = c ? c.normal.a : rows[i - 1].normal.b
    const m = 1 / a.im
    mass += m
    com.addScaledVector(a.com, m)
    parts.push({ a, m, I: a.inv.clone().invert(), r: new V(), bias: new V(), c })
    if (c) c.stack.active = true
  }
  com.divideScalar(mass)
  // Parallel-axis theorem about the actual mass centre, including any
  // placement scatter. Preserve each interface's penetration correction.
  const I = new Matrix3().multiplyScalar(0), bias = new V()
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i], { a, m, c } = p
    const { x, y, z } = p.r.subVectors(a.com, com)
    if (c) {
      bias.addScaledVector(c.normal.n, c.normal.goal)
      p.offset = com.clone().sub(c.point)
      p.next = new Float64Array(6)
    }
    p.bias.copy(bias)
    const shift = new Matrix3().set(
      y*y + z*z, -x*y, -x*z,
      -x*y, x*x + z*z, -y*z,
      -x*z, -y*z, x*x + y*y,
    ).multiplyScalar(m)
    for (let k = 0; k < 9; k++) I.elements[k] += p.I.elements[k] + shift.elements[k]
  }
  const v = new V(), L = new V(), inv = I.invert()
  for (const { a, m, r, bias } of parts) {
    const momentum = a.v.clone().sub(bias).multiplyScalar(m)
    v.add(momentum)
    L.add(a.L).add(new V().crossVectors(r, momentum))
  }
  return { parts, com, im: 1/mass, inv, v: v.multiplyScalar(1/mass), omega: L.clone().applyMatrix3(inv), L }
}

function solveColumn({ parts, v, omega }, apply) {
  const impulse = new V(), angular = new V(), torque = new V(), delta = new V(), spin = new V()
  let worst = 1, release = null
  // Work from the top down. Each interface need only supply the change
  // in momentum of the pallets above, measured about the contact point.
  for (const { a, m, r, bias, c, next, I, offset } of parts) {
    if (!c) break
    const s = c.stack
    delta.crossVectors(omega, r).add(v).add(bias).sub(a.v).multiplyScalar(m)
    impulse.add(delta)
    angular.add(torque.crossVectors(r, delta)).add(spin.copy(omega).applyMatrix3(I).sub(a.L))
    torque.crossVectors(offset, impulse).add(angular)
    const n = next[0] = c.normal.p + impulse.dot(c.normal.n)
    const t = next[1] = c.t.p + impulse.dot(c.t.n)
    const u = next[2] = c.u.p + impulse.dot(c.u.n)
    const pitch = next[3] = s.pitch.p + torque.dot(s.pitch.n)
    const roll = next[4] = s.roll.p + torque.dot(s.roll.n)
    const yaw = next[5] = s.yaw.p + torque.dot(s.yaw.n)
    // Excess shear, pressure beyond the available footprint, torsion or
    // tensile force invalidates static contact. Ignore round-off in free fall.
    const ratio = Math.max(
      Math.hypot(t, u) / c.mu, Math.abs(pitch) / s.hz, Math.abs(roll) / s.hx,
      Math.abs(yaw) / (c.mu * Math.min(s.hx, s.hz)), -n,
    ) / Math.max(1e-7, n)
    if (ratio > worst) {
      worst = ratio
      release = c
    }
  }
  // Project every trial onto its unilateral limits, including while
  // seeding a fresh solve for a slipping or separating interface.
  for (const { c, next } of parts) {
    if (!c) break
    const s = c.stack
    const pressure = Math.max(0, next[0])
    const slip = Math.hypot(next[1], next[2]), limit = pressure * c.mu
    const scale = slip > limit ? limit / slip : 1
    const roll = pressure * s.hx, pitch = pressure * s.hz, yaw = limit * Math.min(s.hx, s.hz)
    apply(c, c.normal, pressure)
    apply(c, c.t, next[1] * scale)
    apply(c, c.u, next[2] * scale)
    spinImpulse(c, s.pitch, clamp(next[3], -pitch, pitch))
    spinImpulse(c, s.roll, clamp(next[4], -roll, roll))
    spinImpulse(c, s.yaw, clamp(next[5], -yaw, yaw))
  }
  return release
}

// Use the trial effective mass at each external contact. Store the original
// Jacobians so the reaction can be returned to the precise pallet it hit.
function bind(c, side, part, bindings) {
  const { col, a } = part
  const offset = c.point.clone().sub(col.com)
  c[side+'v'] = col.v
  c[side+'w'] = col.omega
  c[side+'l'] = col.L
  c[side+'i'] = col.im
  if (c.slot != null) c.supportMass = 1 / col.im
  if (c.stack) {
    for (const r of [c.stack.pitch, c.stack.roll, c.stack.yaw]) {
      const j = r['j'+side]
      bindings.push({ c, r, a, side, j, k: r.k, old: r.p })
      const jac = r.n.clone().applyMatrix3(col.inv)
      r.k = 1 / (1/r.k + r.n.dot(jac) - r.n.dot(j))
      r['j'+side] = jac
    }
  }
  for (const r of [c.normal, c.t, c.u]) {
    const t = r['t'+side], j = r['j'+side]
    bindings.push({ c, r, a, side, t, j, k: r.k, goal: r.goal, old: r.p })
    const torque = new V().crossVectors(offset, r.n)
    const jac = torque.clone().applyMatrix3(col.inv)
    // Keep the opposite body's response and the blade's cross-compliance.
    // Floor tangents may have been averaged, so recompute those directly.
    const extra = (!c.normal.b && r !== c.normal) ? 0 : 1/r.k - a.im - t.dot(j)
    r.k = 1 / (col.im + torque.dot(jac) + extra)
    r['t'+side] = torque
    r['j'+side] = jac
    r.goal -= (side === 'a' ? 1 : -1) * part.bias.dot(r.n)
  }
}

export function prepareStacks(contacts) {
  // One retry at a failed interface. If more constraints fail, revert
  // to the ordinary per-layer iteration with the projected impulses.
  if (contacts.stackRetry >= 2) return
  const lower = new Map(), upper = new Map(), columns = [], parts = new Map(), bindings = []
  for (const c of contacts.stackRows) {
    if (c.stack.open || lower.has(c.normal.a) || upper.has(c.normal.b)) continue
    lower.set(c.normal.a, c)
    upper.set(c.normal.b, c)
  }
  for (const head of lower.values()) {
    if (upper.has(head.normal.a)) continue
    const chain = []
    for (let c = head; c; c = lower.get(c.normal.b)) chain.push(c)
    if (chain.length < 2) continue
    const col = column(chain)
    for (const p of col.parts) {
      p.col = col
      parts.set(p.a, p)
    }
    columns.push(col)
  }
  if (!columns.length) return
  for (const c of contacts) {
    if (!c.pair || c.stack?.active) continue
    const a = parts.get(c.normal.a), b = parts.get(c.normal.b)
    if (a) bind(c, 'a', a, bindings)
    if (b) bind(c, 'b', b, bindings)
  }
  contacts.stackTrial = { columns, bindings }
}

export function releaseStacks(contacts, apply) {
  const trial = contacts.stackTrial
  if (!trial) return false
  const { columns, bindings } = trial
  contacts.stackTrial = null
  // Reverse order matters when a contact couples two different stacks.
  for (let i = bindings.length - 1; i >= 0; i--) {
    const { c, r, a, side, t, j, k, goal, old } = bindings[i]
    c[side+'v'] = a.v
    c[side+'w'] = a.omega
    c[side+'l'] = a.L
    c[side+'i'] = a.im
    r['j'+side] = j
    r.k = k
    const f = (side === 'a' ? 1 : -1) * (r.p - old)
    if (t) {
      r['t'+side] = t
      r.goal = goal
      a.v.addScaledVector(r.n, a.im*f)
    }
    a.L.addScaledVector(t || r.n, f)
    a.omega.addScaledVector(j, f)
  }
  let repeat = false
  for (const col of columns) {
    const release = solveColumn(col, apply)
    for (const p of col.parts) if (p.c) p.c.stack.active = false
    if (release) {
      release.stack.open = true
      repeat = true
    }
  }
  if (repeat) contacts.stackRetry = (contacts.stackRetry || 0) + 1
  return repeat
}
