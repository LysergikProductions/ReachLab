import { stackPatch, solveStack, prepareStacks, releaseStacks } from './stackContact.js'
import { wakeParked, moveGuide } from './parkedBody.js'
import { bladeSpeed } from './bladeContact.js'
import { halfDepth } from './palletDims.js'
import { drumFeet, rollRow, solveRoll } from './drum.js'
import { stepTank } from './liquid.js'
// Pallets at rest cost one bounds check. On first contact they join the
// fixed-step solve, including pallets already touching the one being pushed.
import { seatGoal, slide } from './hoist.js'
import { Vector3 as V, Matrix3, Quaternion } from 'three'
import { DT, G, clamp, palletPocket } from './spec.js'
import { up, right, forward, rotateTensor } from './inertia.js'
import { bedAt, bedShare, floorTerrain, floorVelocity } from './dockSurface.js'
import { van } from './shipment.js'
import { poseStock, broad, manifold, overlap, stockShapes, fixedNear, floorPoints } from './geometry.js'

const pad = 0.0025
const zero = new V()
const cross = (a, b) => new V().crossVectors(a, b)

const pitchRate = d => d.slopeV / (1 + d.slope * d.slope)

// Sleeping cargo has no contact rows, so move it as part of the sprung bed.
// Rotate about the sill, including the offset between pallet base, collision
// box and centre of mass. Do not allocate rigid bodies for untouched freight.
export function syncBedCargo(s, previousBed, d = s.dockBed) {
  if (!d) return
  const y = previousBed?.y ?? 0
  const turn = Math.atan(d.slope) - Math.atan(previousBed?.slope ?? 0)
  if (!turn && y === d.y) return
  const sn = Math.sin(turn), cs = Math.cos(turn)
  const rotation = new Quaternion(0, 0, Math.sin(turn / 2), Math.cos(turn / 2))
  for (const b of previousBed?.items ?? s.stock) {
    if (b.o.x > van.mouth || s.awake.has(b) || bedShare(s, b.o.x, b.o.z, d) !== 1) continue
    // A body which just went to sleep was already integrated this tick.
    if (b.body && b.body.prepared === s.clock) continue
    const p = b.p, x = p.x - van.mouth, h = p.y - y
    p.x = van.mouth + cs * x - sn * h
    p.y = d.y + sn * x + cs * h
    if (turn) {
      b.q.premultiply(rotation).normalize()
      b.e[0].copy(right).applyQuaternion(b.q)
      b.e[1].copy(up).applyQuaternion(b.q)
      b.e[2].set(0, 0, 1).applyQuaternion(b.q)
      p.yaw = Math.atan2(b.e[2].x, b.e[2].z)
      b.a = b.radius(right)
      b.b = b.radius(up)
      b.c = b.radius(forward)
    }
    b.o.set(p.x, p.y, p.z).addScaledVector(b.e[1], b.l[1])
    if (b.body) b.body.com.copy(b.body.c).applyQuaternion(b.q).add(p)
    b.parts = null
    b.motion++
    s.motion++
  }
}

export function wake(s, b, releaseAccel = null) {
  if (!b.body) {
    const { mass: m, depth = 0.6, lateral = 0, cargoY = 0.6 } = b.p
    const c = new V(lateral, palletPocket + cargoY, halfDepth(b.p) - depth)
    const com = c
      .clone()
      .applyQuaternion(b.q)
      .add(new V(b.p.x, b.p.y, b.p.z))
    const x = (b.p.inertiaW || 0.98) ** 2,
      y = (b.p.inertiaH || 1.05) ** 2,
      z = (b.p.inertiaD || 1.2) ** 2
    const inertia = new Matrix3().set(
      ((y + z) * m) / 12,
      0,
      0,
      0,
      ((x + z) * m) / 12,
      0,
      0,
      0,
      ((x + y) * m) / 12,
    )
    b.body = {
      im: 1 / m,
      c,
      com,
      v: new V(),
      omega: new V(),
      L: new V(),
      localInv: inertia.invert(),
      quiet: 0,
    }
  }
  const a = b.body
  if (!s.awake.has(b)) {
    const d = bedAt(s, b.o.z)
    if (d && !releaseAccel && bedShare(s, b.o.x, b.o.z, d) === 1) {
      // The first fork contact must see the velocity the box had while
      // asleep, including the tangential motion of its elevated centre.
      const w = pitchRate(d)
      a.v.set(-w * (a.com.y - d.y), d.vy + w * (a.com.x - van.mouth), 0)
      a.L.set(0, 0, w).applyMatrix3(rotateTensor(a.localInv, b.q).invert())
      // Inheriting the deck velocity is not a one-tick acceleration.
      a.lastV ??= new V()
      a.filteredAccel ??= new V()
      a.lastV.copy(a.v)
      a.filteredAccel.set(0, 0, 0)
      a.lastShellV?.copy(a.v)
    }
    a.quiet = 0
    s.awake.add(b)
  }
  if (a.prepared !== s.clock) {
    a.prepared = s.clock
    a.inv = rotateTensor(a.localInv, b.q)
    a.omega.copy(a.L).applyMatrix3(a.inv)
    // Advance the liquid exactly once, before building any rows. a.v always
    // carries total momentum. At a fixed point on the shell, velocity is
    // vCOM + omega x r - R dc/dt, where c is the local gross centroid.
    // Keep the old c and geometry until integration, including on transfer.
    if (s.cfg.liquidMotion && b.p.kind === 'ibc' && b.p.fill > 0 && b.p.fill < 100) {
      a.shellAccel ??= releaseAccel?.clone() || new V()
      a.lastShellV ??= a.v.clone()
      const net = a.shellAccel.clone()
      net.y += G
      net.applyQuaternion(b.q.clone().invert())
      const p = b.p
      stepTank(p, net.x, net.y, net.z)
      a.drift ??= new V()
      a.drift
        .set(p.lateral, palletPocket + p.cargoY, 0.6 - p.depth)
        .sub(a.c)
        .applyQuaternion(b.q)
        .multiplyScalar(-1 / DT)
    }
    a.v.y -= G * DT
  }
  return a
}
// The contact Jacobian has a positive side and an equal and opposite
// side. Angular impulses about the two mass centres use the same point.
function row(a, b, ra, rb, n, dv, target) {
  const ta = cross(ra, n),
    ja = ta.clone().applyMatrix3(a.inv)
  const tb = b ? cross(rb, n) : null,
    jb = b ? tb.clone().applyMatrix3(b.inv) : null
  const k = 1 / (a.im + ta.dot(ja) + (b ? b.im + tb.dot(jb) : 0))
  // Also covers a tote on a rack, on partially inserted blades, or pushing
  // another tote. This bias is independent of normal penetration correction.
  const shell = (a.drift?.dot(n) ?? 0) - (b?.drift?.dot(n) ?? 0)
  return { a, b, n, ta, ja, tb, jb, k, shell, goal: target - dv.dot(n), p: 0, guide: null, gh: 0 }
}
function change(c, r) {
  const { n } = r
  const v = c.av.dot(n) + c.aw.dot(r.ta) - (c.bv ? c.bv.dot(n) + c.bw.dot(r.tb) : 0)
  const slip=(r.passiveA?r.pa*r.passiveA.speed:0)+(r.passiveB?r.pb*r.passiveB.speed:0)
  return (r.goal - v - r.shell - slip - (r.soft?r.soft*r.p:0) - (r.bending ? bladeSpeed(r) : 0) - (r.guide ? r.gh * r.guide.speed : 0)) * r.k
}
function apply(c, r, p) {
  const { n } = r
  const d = p - r.p
  if (!d) return
  if (r.guide) slide(r, d)
  if (r.passiveA) moveGuide(r.passiveA, r.pa*d)
  if (r.passiveB) moveGuide(r.passiveB, r.pb*d)
  r.p = p
  c.av.addScaledVector(n, d * c.ai)
  c.aw.addScaledVector(r.ja, d)
  c.al.addScaledVector(r.ta, d)
  if (c.bv) {
    c.bv.addScaledVector(n, -d * c.bi)
    c.bw.addScaledVector(r.jb, -d)
    c.bl.addScaledVector(r.tb, -d)
  }
}
export function patch(a, b, hit, mu, dv = zero, lateral = null) {
  const { point, n, depth } = hit
  const ra = point.clone().sub(a.com),
    rb = b ? point.clone().sub(b.com) : null
  const dir = lateral || cross(n, Math.abs(n.y) > 0.85 ? right : up).normalize()
  const sep = depth <= 0 ? depth / DT : clamp(((depth - 0.00025) * 0.18) / DT, 0, 0.55)
  return {
    pair: true, point,
    // Keep direct references to the live velocities and momentum during
    // this tick. Truck, pallet and liquid bodies have different layouts.
    // All three constraints share these references for up to 45 passes.
    av: a.v, aw: a.omega, al: a.L, ai: a.im,
    bv: b?.v, bw: b?.omega, bl: b?.L, bi: b?.im ?? 0,
    mu,
    // Predeclare optional fields to keep a stable shape as contacts
    // acquire their floor, beam, drum and audio data before iteration.
    stack: null, seed: null, slot: null, beam: null, coeff: null, roll: null,
    stock: null, kind: null, side: null, relative: null, under: false,
    cargoX: null, cargoZ: null,
    runnerLimit: 0, gripSeat: false, armPoint: null, closing: 0, bearingFace: false,
    extended: null, node: null, f: 0, at: 0, cos: 0,
    normal: row(a, b, ra, rb, n, dv, sep),
    t: row(a, b, ra, rb, dir, dv, 0),
    u: row(a, b, ra, rb, cross(n, dir), dv, 0),
  }
}
export { prepareStacks }
export function finishStacks(contacts) {
  return releaseStacks(contacts, apply)
}

export function solvePair(c) {
  if (c.stack?.active) return
  const { normal, t, u } = c
  if (c.runnerLimit) {
    // Pair of sprung shoes. Project accumulated impulses once per pass,
    // so neither the solver budget nor the time step multiplies the grip.
    const limit = c.runnerLimit
    // During entry the rounded fronts can push but cannot pull.
    if (limit < 0) apply(c, t, clamp(t.p + change(c, t), 0, -limit))
    else {
      apply(c, t, clamp(t.p + change(c, t), -limit, limit))
      apply(c, u, clamp(u.p + change(c, u), -limit, limit))
    }
    return
  }
  if (c.seed) {
    // Apply all four guesses together, after measuring incoming speed.
    // They only initialize the iteration. Every impulse can return to zero.
    const prev = normal.a.gripCache
    for (const hit of c.seed) {
      apply(hit, hit.normal, prev[hit.slot])
      apply(hit, hit.t, prev[hit.slot + 1])
      apply(hit, hit.u, prev[hit.slot + 2])
      hit.seed = null
    }
  }
  // Cross-compliance couples every contact on one blade. All contact
  // impulses still act on both rigid bodies, with equal/opposite signs.
  let delta = change(c, normal)
  if (c.beam) {
    let v = 0
    for (let i = 0; i < c.beam.length; i++) v += c.coeff[i] * c.beam[i].normal.p
    delta -= normal.k * v
  }
  apply(c, normal, Math.max(0, normal.p + delta))
  // If the friction circle has collapsed to zero and the old impulse is
  // already zero, projection would leave both bodies and the guide untouched.
  // A previous impulse must still be undone, also for a rolling drum.
  if (c.stack) solveStack(c)
  if (normal.p === 0 && t.p === 0 && u.p === 0 && !c.roll) return
  const lim = c.mu * normal.p
  // Project both tangents on the friction circle, without preferring one
  // sliding direction. The contacts beneath a pallet also resist yaw.
  const p = t.p + change(c, t),
    q = c.freeRoll ? clamp(u.p + change(c, u), -normal.p*c.freeRoll, normal.p*c.freeRoll) : u.p + change(c, u)
  const sq = p * p + q * q
  const scale = sq > lim * lim ? lim / Math.sqrt(sq) : 1
  apply(c, t, p * scale)
  apply(c, u, q * scale)
  if (c.roll) solveRoll(c)
}

export function truckStock(s, a, b, dv, contacts, padding = 0, hinge = null, nose = 0) {
  let hit = false
  for (const part of stockShapes(a, b)) {
    const h = overlap(a, part, padding)
    const top = s.jaws && a.kind === 'load' && b.p?.kind === 'drum' && h?.n.y < -0.6
    const runner = a.kind === 'leg' && h?.n.y < -0.6
    const closing = h && ((a.kind === 'load' && !s.jaws && padding && Math.abs(h.n.y) < 0.35) ||
      (nose && h.n.dot(a.e[2]) > .75))
    if (!h || (h.depth <= 0 && h.n.y <= 0.6 && !top && !runner && !closing)) continue
    if (
      a.kind === 'fork' &&
      !s.load &&
      s.cfg.attachment !== 'clamp' &&
      (part === b.parts?.[0] || part.bearer) &&
      h.n.dot(b.e[1]) < -0.58 &&
      a.e[1].dot(b.e[1]) > 0.48
    )
      continue
    if (h.depth > 0) hit = true
    const other = wake(s, b)
    // Sliding steel in a wooden pocket should be free to withdraw when
    // the normal impulse vanishes, including at an oblique angle.
    const mu = a.kind === 'fork' ? 0.18 : a.kind === 'load' ? 0.36 : 0.29
    for (const q of manifold(a, part, h, h.n.y > 0.6 || top || runner || closing ? padding : 0)) {
      const velocity = hinge ? dv.clone().add(cross(hinge, q.point.clone().sub(a.o))) : dv
      const c = patch(s, other, q, mu, velocity)
      c.stock = b
      c.kind = a.kind
      c.relative = velocity
      if (runner) c.side = a.legSide
      if (s.jaws && a.kind === 'load' && q.n.y > 0.6) {
        c.gripSeat = true
        c.normal.goal = seatGoal(q.depth, velocity.dot(q.n))
      }
      if (s.jaws && (a.clampPart || a.kind === 'fork')) c.armPoint = q.point
      if (!s.tip && (a.kind === 'fork' || a.kind === 'carriage') && q.n.y > 0.6) {
        c.under = true
        c.normal.goal = seatGoal(q.depth, velocity.dot(q.n))
      }
      contacts.push(c)
    }
  }
  return hit
}
// A fixed contact row uses the velocity of side A minus side B. The
// moving trailer is side B here. Its pitch contributes a horizontal
// velocity as well as vertical one, particularly high on the sidewall.
function fixturePatch(s, a, hit, mu, fixture = null) {
  const { x, y, z } = hit.point
  // The outer skin of the sidewall can lie beyond the plate footprint.
  const supportZ = fixture?.bedCentre ?? z
  const d = bedAt(s, supportZ)
  if (!d) return patch(a, null, hit, mu)
  const share = fixture ? 1 : bedShare(s, x, z, d)
  if (!share) return patch(a, null, hit, mu)
  const w = pitchRate(d)
  const dv = share === 1
    ? new V(fixture?.kind === 'header' ? 0 : w * (y - d.y), -d.vy - w * (x - van.mouth), 0)
    : new V(0, -floorVelocity(s, x, z), 0)
  const c = patch(a, null, hit, mu, dv)
  // Read the signed, solved impulse at this point when loading the
  // suspension. A partially lifted pallet need not exert its full weight.
  c.cargoX = x
  c.cargoZ = supportZ
  return c
}
function floorPatch(s, a, point, n, depth) {
  const c = fixturePatch(s, a, { point, n, depth }, s.cfg.palletMu)
  const { t, u } = c
  // Project a single isotropic tangential step. Unequal gains can turn
  // the saturated reaction away from the direction opposing actual slip.
  t.k = u.k = 2 / (1 / t.k + 1 / u.k)
  // Use the previous contact velocity along the floor, including rotation.
  // Discount the free-fall increment applied at the beginning of this tick.
  // Impending internal motion affects the force required to stick, not the
  // slip history used to select static versus kinetic friction.
  const slip = Math.hypot(slipAt(a, t), slipAt(a, u))
  c.mu *= 1 - 0.2 * clamp((slip - 0.006) / 0.034, 0, 1)
  return c
}
function slipAt(a, r) {
  const prior = a.lastShellV || a.lastV
  const v = prior ? prior.dot(r.n) : a.v.dot(r.n) + G * DT * r.n.y
  return v + a.omega.dot(r.ta) - r.goal
}
export function stockContacts(s, contacts) {
  // Iteration over the live set allows an impulse to propagate along a
  // touching row on the same tick. A pair must only be entered once.
  const seen = new Set()
  for (const b of s.awake) {
    seen.add(b)
    const a = wake(s, b)
    const first = contacts.length
    const drum = b.p.kind === 'drum'
    if (b.p.kind === 'chep') a.isStack = true
    let flat = !drum && b.e[1].y > 0.99999
    // At 60 TPS a descending corner can cross a 2.5 mm skin in a
    // single tick. Include both translational and angular closing speed.
    // A negative gap target allows all motion up to the actual surface.
    const swept = drum ? pad : Math.max(pad, DT * (
      -a.v.y + Math.abs(a.omega.x) * (b.c + Math.abs(a.com.z - b.o.z)) +
      Math.abs(a.omega.z) * (b.a + Math.abs(a.com.x - b.o.x))))
    for (const pt of drum ? drumFeet(b, s.cfg.slope, s) : floorPoints(b, s, swept)) {
      const n = new V()
      const depth = (floorTerrain(s, pt.x, pt.z, n) - pt.y) * n.y
      if (depth < -swept) continue
      const c = floorPatch(s, a, pt, n, depth)
      if (drum && Math.abs(n.dot(b.e[1])) < 0.2) {
        const bed = bedAt(s, pt.z)
        const spin = bedShare(s, pt.x, pt.z, bed) === 1 ? b.e[1].z * pitchRate(bed) : 0
        c.roll = rollRow(a, b.e[1], b.l[0], c.mu, spin)
      }
      flat &&= (n.y === 1 || (c.cargoX != null && n.dot(b.e[1]) > 0.999999)) &&
        Math.abs(depth) < 0.0006 && c.mu === s.cfg.palletMu
      contacts.push(c)
    }
    // Reuse a resting footprint only on the same four flat corners, in
    // stable floorPoints order. Discard this guess at lift-off or slip.
    if (flat && contacts.length === first + 4) {
      const group = a.gripCache ? contacts.slice(first) : null
      for (let j = 0; j < 4; j++) {
        const c = contacts[first + j]
        c.slot = 3 * j
        c.seed = group
      }
    } else a.gripCache = null
    // A pitching pallet can cross a thin stop or rail in one time step.
    // Bound the displacement of the furthest corner, not just its centre.
    const reach = b.o.x < -12 && b.o.y+b.b>3
      ? Math.max(pad, DT*(a.v.length()+a.omega.length()*(Math.hypot(...b.l)+b.o.distanceTo(a.com))))
      : pad
    for (const f of fixedNear(s, b.o.x, b.o.z, b.a + reach, b.c + reach, b.o.y + b.b + reach)) {
      const skin=f.pushFrame ? reach : pad
      if (!broad(b, f, skin)) continue
      // Parking with the blades inside open pallet pockets must not
      // suddenly turn those openings into solid wood.
      for (const part of (f.parked ? stockShapes(f,b) : [b])) {
        const hit = overlap(part, f, skin)
        if (!hit) continue
        for (const q of manifold(part, f, hit, skin)) {
          const c=f.sprung ? fixturePatch(s, a, q, 0.3, f)
            : patch(a, f.parked?wakeParked(s,f):null, q, f.kind === 'shelf' ? 0.34 : 0.3)
          if(f.parked){c.headB=f.head; c.forkB=f.passiveSide}
          contacts.push(c)
        }
      }
    }
    for (const other of s.stock) {
      if (!broad(b, other, pad) || seen.has(other)) continue
      const hit = overlap(b, other, pad)
      if (!hit) continue
      const peer = wake(s, other)
      if (b.p.kind === 'chep' && other.p.kind === 'chep') {
        const row = b.o.y > other.o.y ? stackPatch(b, other, patch) : stackPatch(other, b, patch)
        if (row) {
          (contacts.stackRows ??= []).push(row)
          contacts.push(row)
          continue
        }
      }
      for (const q of manifold(b, other, hit, pad)) contacts.push(patch(a, peer, q, 0.36))
    }
  }
}
function quietOnFloor(s, b, w) {
  const a = b.body, d = bedAt(s, b.o.z)
  if (d && s.cfg.suspension !== false) {
    // A skid bridging the hinge or resting on the articulated plate must
    // keep its own constraints. Neither rigid surface owns its motion.
    const share = bedShare(s, b.o.x, b.o.z, d)
    if (share > 0 && share < 1) return false
    if (share !== bedShare(s, b.o.x + b.a, b.o.z, d) ||
        share !== bedShare(s, b.o.x - b.a, b.o.z, d)) return false
    if (share === 1) {
      const r = pitchRate(d)
      const vx = a.v.x + r * (a.com.y - d.y)
      const vy = a.v.y - d.vy - r * (a.com.x - van.mouth)
      return vx * vx + vy * vy + a.v.z ** 2 < 1e-7 &&
        a.omega.x ** 2 + a.omega.y ** 2 + (a.omega.z - r) ** 2 < 0.0006 ** 2
    }
  }
  return a.v.lengthSq() < 1e-7 && w < 0.0006
}
export function advanceStock(s, contacts) {
  const blend = 1 - Math.exp(-DT / 0.085)
  s.pushN = 0
  s.pushSpeed = 0
  s.pushMass = 0
  let greatest = 0, pushed = null
  for (const c of contacts) {
    if (c.slot != null) {
      const body = c.normal.a
      // A new contact footprint starts with zero impulses.
      const cache = (body.gripCache ??= new Float64Array(12))
      const n = Math.min(c.normal.p, c.supportMass ? G * DT * c.supportMass : (G * DT) / body.im)
      const ratio = c.normal.p ? n / c.normal.p : 0
      cache[c.slot] = n
      cache[c.slot + 1] = c.t.p * ratio
      cache[c.slot + 2] = c.u.p * ratio
    }
    if (!c.stock || c.beam) continue
    const { n, p } = c.normal
    const horizontal = (p * Math.hypot(n.x, n.z)) / DT
    s.pushN += horizontal
    if (horizontal > greatest) {
      greatest = horizontal
      pushed = c.stock
      const body = c.stock.body
      const v = body.drift ? body.v.clone().add(body.drift) : body.v
      s.pushMass = c.stock.p.mass
      s.pushSpeed = Math.hypot(v.x, v.z)
    }
  }
  if (s.pushN > 35 && !s.tip) {
    s.pushAt = s.clock
    let label = s.pushSpeed > 0.025 ? 'Sliding' : 'Pallet contact'
    if (pushed?.p.kind === 'drum') {
      const a = pushed.body
      if (s.pushSpeed <= 0.025) label = 'Drum contact'
      else if (Math.abs(a.omega.dot(pushed.e[1])) * pushed.l[0] > 0.025) {
        // Classify from velocity at a loaded hoop, not from COM speed.
        let slip = 0, load = 0
        for (const { roll, normal, t, u } of contacts) {
          if (!roll || normal.a !== a || !normal.p) continue
          slip += normal.p * Math.hypot(a.v.dot(t.n) + a.omega.dot(t.ta) - t.goal,
            a.v.dot(u.n) + a.omega.dot(u.ta) - u.goal)
          load += normal.p
        }
        if (load) label = slip < 0.025 * load ? 'Rolling' : 'Rolling + sliding'
      }
    }
    if (s.pushLabel !== label || s.lastPushMass !== s.pushMass) {
      s.pushLabel = label
      s.lastPushMass = s.pushMass
      s.pushText = label + ' · ' + s.pushMass.toLocaleString('en-CA') + ' kg'
    }
  }
  let quietPallets
  for (const b of s.awake) {
    const a = b.body
    if (!a.lastV) {
      a.lastV = new V()
      a.filteredAccel = new V()
    }
    a.filteredAccel.lerp(a.v.clone().sub(a.lastV).divideScalar(DT), blend)
    a.lastV.copy(a.v)
    const w = a.omega.length()
    a.com.addScaledVector(a.v, DT)
    if (w > 1e-12)
      b.q.premultiply(new Quaternion().setFromAxisAngle(a.omega.clone().divideScalar(w), w * DT)).normalize()
    if (a.drift) {
      // Wave forcing uses shell acceleration. Feeding back the acceleration
      // of the gross centre here would excite the water on a stationary base.
      const shell = a.v.clone().add(a.drift)
      a.shellAccel.lerp(a.lastShellV.sub(shell).multiplyScalar(-1 / DT), blend)
      a.lastShellV.copy(shell)
      a.c.set(b.p.lateral, palletPocket + b.p.cargoY, 0.6 - b.p.depth)
    }
    poseStock(b)
    s.motion++
    // Require continuous stillness, not just an instant of zero wave speed
    // at the crest. A tilted resting tote can have a non-zero static slope.
    const quietWater =
      !a.drift ||
      (a.drift.lengthSq() < 1e-7 &&
        Math.max(Math.abs(b.p.rateX), Math.abs(b.p.rateZ)) < 0.001 &&
        a.shellAccel.lengthSq() < 1e-5)
    a.quiet = quietWater && quietOnFloor(s, b, w) ? a.quiet + 1 : 0
    if (a.quiet * DT > 75 / 240 && !b.supported) {
      if (a.drift) {
        a.drift.set(0, 0, 0)
        a.lastShellV.set(0, 0, 0)
        a.shellAccel.set(0, 0, 0)
      }
      if (a.isStack) (quietPallets ??= new Map()).set(a, b)
      else sleep(s, b)
    }
  }
  if (!quietPallets) return
  // Do not put one layer to sleep a tick before the others. It would
  // immediately wake on contact and restart its settling timer forever.
  let changed
  do {
    changed = false
    for (const c of contacts) {
      if (!c.pair) continue
      const { a, b } = c.normal
      if (!a.isStack || !b?.isStack) continue
      if (quietPallets.has(a) !== quietPallets.has(b)) {
        quietPallets.delete(a)
        quietPallets.delete(b)
        changed = true
      }
    }
  } while (changed && quietPallets.size)
  for (const b of quietPallets.values()) sleep(s, b)
}
function sleep(s, b) {
  const a = b.body
  a.gripCache = null
  a.v.set(0, 0, 0)
  a.omega.set(0, 0, 0)
  a.L.set(0, 0, 0)
  s.awake.delete(b)
}
