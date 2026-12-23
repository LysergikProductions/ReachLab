import { isBlockPallet, halfDepth, insertionHalf, entrySkew, pocketTolerance, bearerDrop } from './palletDims.js'
// An independent pallet is supported by compressive patches on the two
// moving, elastic steel surfaces. No prescribed height, yaw or carrying
// force. Floor, rack, leg, runner and other pallet rows remain in the solve.
import { Vector3 as V } from 'three'
import { truck as T, G, DT, DEG, palletPocket, clamp } from './spec.js'
import { sleeve } from './sleeves.js'
import { compliance, dockCompliance, dockSleeveCompliance, sleeveCompliance, drop, supportDrop, contactAt, tangent, pitch, beamPitch, spans, bladeEnd, brokenPair, plasticDrop, crackHinge } from './flex.js'
import { face, mastOmega, forkRot, up, right, forward, loadRot, loadBase, massProps, carriageVelocity } from './inertia.js'
import { broad, manifold, palletBox, poseStock, stockShapes } from './geometry.js'
import { vertical } from './loadScale.js'
import { patch, wake } from './stock.js'

const L = T.forkLength,
  B = T.forkOffset
const cross = (a, b) => new V().crossVectors(a, b)
// Compliance matrix of the tapered cantilever. Linear load scattering and
// displacement interpolation are transposes, so the matrix stays symmetric.
const green = Array.from({ length: spans + 1 }, (_, i) =>
  Float64Array.from({ length: spans + 1 }, (_, j) => compliance(pitch * i, pitch * j)),
)
const longPitch = sleeve.length / spans
const longGreen = Array.from({ length: spans + 1 }, (_, i) =>
  Float64Array.from({ length: spans + 1 }, (_, j) => sleeveCompliance(longPitch * i, longPitch * j)),
)
const dockGreen = Array.from({length:spans+1},(_,i)=>
  Float64Array.from({length:spans+1},(_,j)=>dockCompliance(pitch*i,pitch*j)))
const dockLongGreen = Array.from({length:spans+1},(_,i)=>
  Float64Array.from({length:spans+1},(_,j)=>dockSleeveCompliance(longPitch*i,longPitch*j)))
function column(c, j) {
  const row = c.dock ? (c.extended ? dockLongGreen[j] : dockGreen[j]) :
    c.extended ? longGreen[j] : green[j]
  const base = row[c.node] * (1 - c.f) + row[c.node + 1] * c.f
  if (!c.hinge) return base
  // Rank-one positive correction to the same symmetric Green matrix.
  return base + c.hingeForce * Math.max(0,j * (c.extended ? longPitch : pitch) - c.hinge.at)
}
// Parallel dashpot time constant for contact-driven bending. Backward Euler
// gives (dNext-d)/dt = (C*Fnext-d)/(tau+dt). Simultaneous calculation avoids
// feeding the last tick's rigid impact back as this tick's fork velocity.
const tau = 0.012
function couple(rows) {
  const rate = 1 / (tau + DT)
  for (const c of rows) {
    const i = c.node
    c.beam = rows
    c.coeff = rows.map(
      (o) => (rate / DT) * c.cos * o.cos * (column(o, i) * (1 - c.f) + column(o, i + 1) * c.f),
    )
    c.normal.k = 1 / (1 / c.normal.k + c.coeff[rows.indexOf(c)])
  }
}
function integrateBlade(blade, rows) {
  const rate = 1 / (tau + DT)
  let F = 0,
    M = 0
  for (const r of rows) {
    const f = (r.normal.p * r.cos) / DT
    F += f
    M += f * r.at
  }
  if (!F && !blade.profile && !blade.force) return
  if (!blade.profile) {
    const prev = new Float64Array(spans + 1)
    for (let j = 1; j <= spans; j++) prev[j] = supportDrop(blade, j * beamPitch(blade))
    blade.profile = prev
  }
  const d = blade.profile
  for (let j = 1; j <= spans; j++) {
    let target = 0
    for (const r of rows) if (r.normal.p > 0) target += (column(r, j) * r.normal.p * r.cos) / DT
    d[j] += (target - d[j]) * DT * rate
  }
  blade.force = F
  blade.rate = 0
  if (F > 0) blade.at = M / F
  // Only the elastic bearing profile decays. A released blade can still
  // retain curvature or be in direct contact with another surface.
  if (!F && d[spans] < 1e-8) blade.profile = null
  const end = bladeEnd(blade)
  blade.tip = drop(blade, end)
  blade.angle = -Math.atan(tangent(blade, end))
}
// Retain both edges, the highest point and extrema along the overlap.
// Redundant corners of adjacent chords need no duplicate impulse rows.
function candidates(s, b, boxes, base, z, vertical, sign, blade) {
  const rate = 1 / (tau + DT)
  const parts = stockShapes({ kind: 'fork' }, b)
  const n = b.e[1].clone().negate()
  const cos = -n.dot(vertical)
  if (cos < 0.48) return []
  const list = []
  // Include the short sweep to the predicted point and the blade's elastic
  // return. The distance term in each unilateral row prevents air support.
  const end = bladeEnd(blade)
  const pad = Math.max(0.004, -s.act.h * DT + 0.0015) + Math.abs(blade.tip - plasticDrop(blade, end)) * rate * DT
  // Traverse both the top and the discrete lower bearers. A side entry
  // therefore follows the actual boards from partial pickup to set-down.
  for (let i = 0; i === 0 || parts[i]?.bearer; i++) {
    const top = parts[i]
    for (const a of boxes) {
      if (a.forkSide !== sign || !broad(a, top, pad)) continue
      const dx = a.o.clone().sub(top.o).dot(n) - top.l[1]
      if (dx - a.radius(n) > pad || dx + a.radius(n) < -0.012) continue
      for (const h of manifold(a, top, { n }, pad)) {
        if (!h.point || h.depth > 0.014) continue
        const point = h.point.clone().addScaledVector(n, -h.depth / 2)
        const disp = point.clone().sub(base)
        const at = clamp(disp.dot(z), 0, end)
        if (list.some((o) => Math.abs(o.at - at) < 0.0008 && o.point.distanceToSquared(point) < 1e-6)) continue
        list.push({ point, at, n, cos, depth: h.depth })
      }
    }
  }
  if (list.length <= 5) return list
  const keep = []
  const select = (score) => {
    let max = -Infinity,
      choice
    for (const v of list) {
      const value = score(v)
      if (value > max) {
        max = value
        choice = v
      }
    }
    if (!keep.includes(choice)) keep.push(choice)
  }
  select((v) => v.depth)
  select((v) => v.at)
  select((v) => -v.at)
  const x = cross(z, vertical)
  for (const dir of [-1, 1]) select((v) => v.depth + dir * v.point.dot(x) * 0.15)
  select((v) => v.depth - 0.01 * Math.abs(v.at - blade.at))
  return keep
}

export function supports(s, things, boxes, rel, contacts) {
  const rate = 1 / (tau + DT)
  if (s.load || s.flex.clamp || (!s.flex.left.profile && !s.flex.right.profile && !things.some((b) => b.p)))
    return null
  const base = s.world(face(s)),
    q = s.q.clone().multiply(forkRot(s)),
    z = forward.clone().applyQuaternion(q)
  const vertical = up.clone().applyQuaternion(q)
  const move = carriageVelocity(s).applyQuaternion(s.q)
  const tilt = (mastOmega(s) || new V()).applyQuaternion(s.q)
  const beams = [[], []]
  for (const b of things) {
    if (
      !b.p ||
      b.p.kind === 'drum' ||
      Math.abs(b.o.y - base.y) > b.b + 0.35 ||
      b.o.distanceToSquared(base) > 5.8
    )
      continue
    for (let i = 0; i < 2; i++) {
      const blade = i === 0 ? s.flex.left : s.flex.right
      for (const h of candidates(s, b, boxes, base, z, vertical, i ? 1 : -1, blade)) {
        const other = wake(s, b)
        const r = h.point.clone().sub(base)
        const act = move.clone().add(cross(tilt, r))
        const dv = rel.clone().add(act)
        const c = patch(s, other, h, s.cfg.forkMu, dv)
        // Geometry already includes this tick's actuator displacement.
        // Remove that sweep from the position error before applying velocity.
        const old = h.depth + dv.dot(h.n) * DT
        const bias = old < 0 ? old / DT : Math.min(0.6, (old * 0.25) / DT)
        // The deformed rest profile is already in the hull. Only recoverable
        // bend contributes a spring return velocity in the contact solve.
        const elastic = supportDrop(blade, h.at) - contactAt(blade, 'contactY', h.at)
        c.normal.goal = bias - dv.dot(h.n) + h.cos * rate * elastic
        const index = h.at / beamPitch(blade)
        c.extended = s.flex.extended
        c.dock = s.flex.dock
        c.node = Math.min(spans - 1, Math.floor(index))
        c.f = index - c.node
        const hinge = crackHinge(blade)
        if (hinge) {
          const ds = beamPitch(blade)
          c.hinge = hinge
          c.hingeForce = hinge.y * ((1-c.f) * Math.max(0,c.node*ds-hinge.at)
            + c.f * Math.max(0,(c.node+1)*ds-hinge.at))
        }
        c.at = h.at
        c.cos = h.cos
        c.stock = b
        c.kind = 'support'
        c.relative = dv
        c.side = i
        beams[i].push(c)
        contacts.push(c)
      }
    }
  }
  for (const rows of beams) couple(rows)
  return beams
}

// Resolve the same signed world-vertical impulses as the scale. At
// backtilt, normal force alone misses a component of sliding friction.
function externalShare(contacts, body) {
  let floor = 0, steel = 0
  for (const c of contacts) {
    if (!c.pair || !c.normal.p) continue
    const r = c.normal
    if (c.beam && r.b === body) steel -= vertical(c)
    else if (c.kind === 'leg' && r.b === body) floor += Math.max(0, -vertical(c))
    else if (!c.stock) {
      if (r.a === body) floor += Math.max(0, vertical(c))
      if (r.b === body) floor += Math.max(0, -vertical(c))
    }
  }
  return floor > 0 ? floor / (floor + Math.max(0, steel)) : 0
}
export function carried(s) {
  const l = s.flex.left,
    r = s.flex.right
  s.carrying = true
  if (!s.pickup || s.pickup.box || s.pickup.state !== 'carried')
    s.pickup = { state: 'carried', mass: s.load.mass, floorShare: 0, box: null }
  s.pickup.time = s.clock
  s.pickup.left = l.force
  s.pickup.right = r.force
  s.pickup.xLeft = l.at
  s.pickup.xRight = r.at
  s.bearingShare = 0
}
// Record real reactions, including the portion of support provided by the
// floor, shelf or another body. The truck never receives an extra weight.
export function results(s, beams, contacts) {
  if (s.load) {
    carried(s)
    return
  }
  const prev = s.pickup
  if (prev?.box) prev.box.supported = false
  if (beams) {
    integrateBlade(s.flex.left, beams[0])
    integrateBlade(s.flex.right, beams[1])
  }
  s.bearingShare = 0
  const l = s.flex.left,
    r = s.flex.right
  let dominant = null,
    best = 0
  if (beams)
    for (const rows of beams)
      for (const c of rows)
        if (c.normal.p > best) {
          best = c.normal.p
          dominant = c.stock
        }
  if (!dominant || l.force + r.force < 1) {
    // An empty pallet can transfer its whole weight in less than the
    // 25 ms state debounce. Check for receiving support before calling a
    // fast set-down a drop or leaving the previous lift latched.
    if (s.carrying && prev?.box?.p.kind === 'chep' &&
        (prev.state === 'shared' || (s.act.h < 0 && externalShare(contacts, prev.box.body)))) {
      s.pickup = null
      s.carrying = false
      s.note('Pallet set down')
    } else if (prev?.box && (prev.airborne || (prev.liftedEdge && s.act.h >= 0 && prev.box.e[1].y < 0.998))) {
      s.pickup = { ...prev, state: 'released', time: s.clock, left: 0, right: 0, box: null }
      s.carrying = false
      s.note('Pallet lost support')
    } else if (!prev || prev.state !== 'released' || s.clock - prev.time > 1.8) s.pickup = null
    s.holdTime = 0
    return
  }
  const b = dominant,
    body = b.body
  b.supported = true
  const mass = b.p.mass
  const floorShare = externalShare(contacts, body)
  s.bearingShare = floorShare
  const centre = new V(b.p.x, b.p.y, b.p.z).addScaledVector(b.e[1], palletPocket)
  // Slip means relative motion at the deck rather than movement of a
  // high cargo centre while the pallet pitches around a stationary tip.
  const arm = centre.clone().sub(body.com)
  const v = body.v.clone()
  if (body.drift) v.add(body.drift)
  v.add(cross(body.omega, arm))
    .sub(s.v)
    .sub(cross(s.omega, centre.clone().sub(s.com)))
    .applyQuaternion(s.q.clone().invert())
  v.sub(cross(mastOmega(s) || new V(), s.local(centre).sub(face(s))))
  v.sub(carriageVelocity(s))
  if (s.cfg.truck === '4250') v.applyQuaternion(forkRot(s).invert())
  const slip = Math.hypot(v.x, v.z)
  const was = prev?.box === b
  const shared = floorShare > (was && prev.state === 'shared' ? 0.003 : 0.015)
  const airborne = !shared && (l.force + r.force > mass * G * 0.25 || (was && prev.airborne))
  const liftedEdge = b.e[1].y < 0.998 && ((was && prev.liftedEdge) || l.force + r.force > mass * G * 0.12)
  const moving = slip > 0.045 || body.omega.distanceTo(s.omega) > 0.4
  const moveTime = moving ? (was ? prev.moveTime || 0 : 0) + DT : 0
  const slipping = !shared && moveTime >= 0.025
  const duration = (was && shared === (prev.state === 'shared') ? prev.duration || 0 : 0) + DT
  const state = shared ? 'shared' : slipping ? 'slipping' : 'carried'
  const change = duration >= 0.025 && (!was || !prev.duration || prev.duration < 0.025)
  s.pickup = {
    state,
    time: s.clock,
    box: b,
    mass,
    left: l.force,
    right: r.force,
    xLeft: l.at,
    xRight: r.at,
    floorShare,
    airborne,
    slip,
    moveTime,
    liftedEdge,
    duration,
  }
  if (change && shared && s.carrying) {
    s.note('Pallet set down')
    s.carrying = false
  }
  if (change && !shared && !s.carrying && !s.tip) {
    // The scale resolves the transmitted load through the stack after
    // this contact pass. A single empty pallet's mass would mislabel it.
    if (b.p.kind === 'chep') s.pickup.reportLift = true
    else s.note('Picked up ' + mass + ' kg')
    s.carrying = true
  }
  s.holdTime =
    !shared &&
    // Empty block pallets are light and often stacked. Their neighbours
    // change which contacts carry the load, even when the fork speeds
    // match. Retain the moving body and its support graph on both blades.
    b.p.kind !== 'chep' &&
    !brokenPair(s.flex) &&
    slip < 0.016 &&
    Math.abs(v.y) < 0.038 &&
    body.omega.distanceTo(s.omega) < 0.08 &&
    Math.min(l.force, r.force) > mass * G * 0.04 &&
    s.clock >= s.freeUntil
      ? (was ? s.holdTime : 0) + DT
      : 0
  const rot = s.q.clone().multiply(forkRot(s)).invert()
  const d = b.e[1].clone().applyQuaternion(rot)
  s.flex.slope = -d.z / Math.max(0.1, d.y)
  s.flex.crossSlope = -d.x / Math.max(0.1, d.y)
  s.focusBox = b
  if (!s.tip) s.hint = shared ? 'Pallet sharing support' : slipping ? 'Pallet moving on forks' : ''
}

// The rigid assembly is a fast static-friction solution only. A free pallet
// always keeps its own body for partial, unbalanced or sliding contact.
function localDemand(s, p) {
  const f = s.flex
  const a = (s.demand || s.accel).clone()
  a.y += G
  a.applyQuaternion(s.q.clone().multiply(forkRot(s)).invert())
  if (!s.lastDeckVelocity) a.y += s.hAccel || 0
  const w = Math.max(0.01, a.y),
    az = p.az || 0
  const y = p.cargoY + bearerDrop(p)
  const x = p.dx + Math.cos(az) * p.lateral + Math.sin(az) * (halfDepth(p) - p.depth) - (a.x * y) / w
  const seated = p.dz < 0.005
  const u =
    p.dz +
    insertionHalf(p) +
    Math.cos(az) * (p.depth - halfDepth(p)) +
    Math.sin(az) * p.lateral +
    ((seated ? Math.max(a.z, 0) : a.z) * y) / w
  // Friction required on the bent surface. The vertical backrest can
  // oppose sliding toward the heel only when the pallet is already there.
  const fx = a.x + a.y * f.crossSlope
  const fz = a.z + a.y * f.slope
  // The teeth resist motion toward the fork tips. They give no extra
  // lateral traction, or resistance against seating farther on the forks.
  const pull=seated?Math.max(0,fz):fz
  const hold=s.picker && s.palletLocked && s.lockUID===p.uid && pull>0
    ? Math.max(0,.84-s.cfg.forkMu)*w : 0
  return { x, u, y: a.y, ratio: Math.hypot(fx, pull-Math.min(hold,Math.max(0,pull))) / w }
}
export function stable(s, p, margin = 0) {
  if (s.flex.clamp) return p.kind === 'drum'
  // The fast two-spring equilibrium assumes intact blades. After a split,
  // keep the pallet dynamic so only its real overlap with the remaining
  // steel can transfer weight, including onto the surviving stub.
  if (p.kind === 'drum' || brokenPair(s.flex)) return false
  const a = localDemand(s, p)
  return (
    a.y > 0 &&
    a.ratio <= s.cfg.forkMu - margin &&
    Math.abs(a.x) <= (s.flex.offset??B) + (s.flex.extended ? sleeve.width : T.forkWidth) / 2 - margin &&
    a.u <= (s.flex.extended || isBlockPallet(p) ? Math.min(s.flex.length, p.dz + 2 * insertionHalf(p)) : L) - margin &&
    a.u >= Math.max(0, p.dz) + margin
  )
}
function newCom(s) {
  s.mass = massProps(s)
  s.com = s.world(s.mass.c)
  s.revision++
}
// Split at the instantaneous contact pose. Preserve total linear and
// angular momentum, including the relative velocity of the carriage.
export function free(s, things) {
  const p = s.load,
    centre = s.com.clone(),
    momentum = s.v.clone().multiplyScalar(s.mass.mass)
  const pos = s.world(loadBase(s)),
    rot = s.q.clone().multiply(loadRot(s))
  const b = palletBox({ ...p, settle: null, dx: 0, dz: 0, az: 0, x: pos.x, y: pos.y, z: pos.z, yaw: 0 })
  b.q.copy(rot)
  const body = wake(s, b, s.demand)
  // wake() prepares gravity for this tick. Set the physical velocity before
  // gravity, then apply it once after transferring the momentum.
  const relative = carriageVelocity(s).applyQuaternion(s.q)
  const spin = (mastOmega(s) || new V()).applyQuaternion(s.q)
  relative.add(cross(spin,body.com.clone().sub(s.world(face(s)))))
  // Transfer the gross velocity, including motion within the container.
  // The shell should have the same velocity as the supporting steel.
  if (body.drift) relative.sub(body.drift)
  const w = s.omega.clone()
  const a = body.com.clone().sub(centre)
  body.v
    .copy(s.v)
    .add(cross(w, a))
    .addScaledVector(relative, 1 - p.mass / s.mass.mass)
  body.omega.copy(w).add(spin)
  body.L.copy(body.omega).applyMatrix3(body.inv.clone().invert())
  poseStock(b)
  s.load = null
  s.stock.push(b)
  things.push(b)
  s.focusBox = b
  newCom(s)
  s.v.copy(momentum).addScaledVector(body.v, -p.mass).divideScalar(s.mass.mass)
  s.L.sub(body.L)
    .sub(cross(a, body.v).multiplyScalar(p.mass))
    .sub(cross(s.com.clone().sub(centre), s.v).multiplyScalar(s.mass.mass))
  if (body.drift) body.lastShellV.copy(body.v).add(body.drift)
  body.lastV = body.v.clone()
  body.filteredAccel = s.accel.clone()
  body.v.y -= G * DT
  s.lastV.copy(s.v)
  s.freeUntil = s.clock + 0.14
  s.holdTime = 0
  s.pickup = { ...s.pickup, box: b, airborne: true, time: s.clock }
  if (s.flex.clamp) {
    delete b.p.gripRotation
    delete b.p.gripHeight
    s.flex.settle(null)
    return
  }
  for (const blade of [s.flex.left, s.flex.right])
    if (!blade.profile) {
      const d = Float64Array.from({ length: spans + 1 }, (_, i) => supportDrop(blade, i * beamPitch(blade)))
      blade.profile = d
    }
}

// Compact a settled, balanced pair of contacts into the analytical solution
// only if it agrees with the measured pose, without forcing alignment.
export function tryStick(s) {
  const p = s.pickup,
    b = p?.box
  if (
    !b ||
    b.p.kind === 'drum' ||
    s.flex.clamp ||
    s.load ||
    s.holdTime < 0.05 ||
    s.tip ||
    Math.abs(s.act.tilt) > 0.1
  )
    return
  const local = s.q.clone().multiply(forkRot(s)).invert()
  const e = b.e[2].clone().applyQuaternion(local)
  const az = Math.atan2(e.x, e.z)
  const deck = new V(b.p.x, b.p.y, b.p.z)
    .addScaledVector(b.e[1], palletPocket)
    .sub(s.world(face(s)))
    .applyQuaternion(local)
  const half = insertionHalf(b.p, az)
  const load = { ...b.p, dx: deck.x, dz: -deck.z - half, az }
  const tolerance = pocketTolerance(load, az, s.flex.extended ? sleeve.width : T.forkWidth)
  if (Math.abs(load.dx) + half * entrySkew(load, az) > tolerance || load.dz < -0.013 || !stable(s, load, 0.012))
    return
  // Compaction changes how the pallet is represented, never the steel.
  // Evaluate the candidate on its own copy so rejected fits are harmless.
  const f = s.flex.clone()
  f.settle(load, s.tilt)
  if (f.origin.distanceTo(deck) > 0.0022 || f.deck.angleTo(local.multiply(b.q)) > 0.0045) return
  // Confirm that the compact load will not be pressed into a shelf, the
  // floor, or a neighbouring pallet by the small elastic seating tolerance.
  const before = s.flex
  // Preserve the exact original pose at the switch. Only the sub-millimetre
  // equilibrium error and tiny angular mismatch relax over following ticks.
  const delta = deck.clone().sub(f.origin)
  const dq = f.deck
    .clone()
    .invert()
    .multiply(s.q.clone().multiply(forkRot(s)).invert().multiply(b.q))
  load.settle = { delta: delta.toArray(), rotation: dq.toArray(), time: s.clock + DT }
  f.origin.copy(deck)
  f.deck.multiply(dq)
  s.load = load
  s.flex = f
  const clear = s.supportGap(0)
  if (clear < 0.006 || s.supportObstructed(b)) {
    s.load = null
    s.flex = before
    return
  }
  const a = b.body,
    old = s.com,
    m = s.mass.mass
  s.loadVY = a.v.y
  s.awake.delete(b)
  s.stock.splice(s.stock.indexOf(b), 1)
  newCom(s)
  s.L.add(a.L)
    .add(cross(a.com.clone().sub(s.com), a.v).multiplyScalar(p.mass))
    .add(cross(old.clone().sub(s.com), s.v).multiplyScalar(m))
  s.v.multiplyScalar(m).addScaledVector(a.v, p.mass).divideScalar(s.mass.mass)
  s.lastV.copy(s.v)
  s.lastDeckVelocity = null
  s.holdTime = 0
  s.focusBox = null
  carried(s)
}
