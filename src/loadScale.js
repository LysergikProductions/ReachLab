// The carriage scale is a force measurement. The stability diagram instead
// needs each supported mass and its own position. Neither adds forces to the
// solver. The truck already received its impulse at every contact.
import { DT, G, truck as T, clamp } from './spec.js'
import { face, forkRot, up, right, forward } from './inertia.js'


export function resetScale(s) {
  s.netKg = s.load?.mass || 0
  s.netN = s.netKg * G
  s.loadVY = 0
  s.backrestKg = 0
  s.gripShare = 1
  s.gripHeadN = s.gripStroke = s.gripPressure = s.gripExternal = 0
  s.gripTakeup = false
  s.borne = s.arm = null
  s.supportedKg = 0
  s.stackKg = 0
  s.stackBox = null
}

// A column can be split or rest partly on the floor. Count only pallets
// actually transmitting weight to the carriage, regardless of their lot.
export function chepStack(s) {
  if (s?.pickup?.box?.p.kind !== 'chep' || !(s.borne?.length > 1)) return null
  const pallets = s.borne.filter(part => part.box.p.kind === 'chep' && part.lift > 1e-6)
  return pallets.length > 1 ? pallets : null
}

// Signed impulse on side A, including both tangents. The truck is side A
// for a truck/stock pair. Stock/stock rows contain no truck reaction.
export function vertical(c) {
  if (c.pair) return c.normal.n.y * c.normal.p + c.t.n.y * c.t.p + c.u.n.y * c.u.p
  return c.normal.axis.y * c.normal.lambda +
    c.sideways.axis.y * c.sideways.lambda + c.longitudinal.axis.y * c.longitudinal.lambda
}
function onCarriage(c) {
  return ((c.parked || c.fragment) && !c.under && (c.kind==='fork'||c.kind==='carriage')) ||
    c.kind === 'load' || c.kind === 'support' ||
    (c.stock && c.bearingFace && !c.under && (c.kind === 'fork' || c.kind === 'carriage'))
}

// Resolve support paths only if there is cargo outside the ordinary single
// deck contact. Collapse each contact patch before assigning its direction.
// Each body passes the same fractions on to whatever rests on top of it.
function supportPaths(s, contacts) {
  const nodes = new Map()
  for (const box of s.awake) nodes.set(box.body, {
    box, lift: 0, frame: 0, fixed: 0, edges: null, links: null, share: 0, vehicle: 0,
  })
  for (const c of contacts) {
    if (!c.pair || !c.normal.p) continue
    const j = vertical(c)
    const a = nodes.get(c.normal.a), b = nodes.get(c.normal.b)
    // Cart against steel or truck. Cargo resting on a cart is counted as externally supported.
    if (!a && !c.stock) continue
    if (c.stock) {
      if (c.kind === 'load' && s.jaws && j < 0) {
        // A stack rides through the lower drum. Its support can still
        // terminate at the floor even though the bottom drum is gripped.
        b.lift -= j * s.gripShare
        b.fixed -= j * (1 - s.gripShare)
      } else if (onCarriage(c)) b.lift -= j
      else if (c.kind !== 'fork' && c.kind !== 'carriage') b.frame -= j
    } else if (!b) {
      a.fixed += Math.max(0, j)
    } else {
      const edges = a.edges ??= new Map()
      edges.set(b, (edges.get(b) || 0) + j)
    }
  }
  for (const a of nodes.values()) if (a.edges) for (const [b, j] of a.edges) {
    if (!j) continue
    const from = j > 0 ? b : a, to = j > 0 ? a : b
    to.links ??= []
    to.links.push({ from, j: Math.abs(j) })
  }
  for (const a of nodes.values()) {
    a.lift = Math.max(0, a.lift)
    a.frame = Math.max(0, a.frame)
    a.total = a.lift + a.frame + a.fixed
    if (a.links) for (const edge of a.links) a.total += edge.j
  }
  // Usually one pass in bottom-to-top order. Bound iterations for cycles
  // of opposing friction between objects wedged against each other.
  for (let i = 0; i < nodes.size + 2; i++) {
    let changed = false
    for (const a of nodes.values()) {
      if (a.total < 1e-7) continue
      let lift = a.lift, vehicle = lift + a.frame
      if (a.links) for (const { from, j } of a.links) {
        lift += j * from.share
        vehicle += j * from.vehicle
      }
      const p = clamp(lift / a.total, 0, 1), v = clamp(vehicle / a.total, 0, 1)
      if (Math.abs(p - a.share) + Math.abs(v - a.vehicle) > 1e-9) changed = true
      a.share = p
      a.vehicle = v
    }
    if (!changed) break
  }
  const list = []
  for (const { box, share, vehicle } of nodes.values()) {
    if (vehicle > 0) list.push({ box, m: box.p.mass * vehicle, lift: box.p.mass * share })
  }
  return list
}

// The gripper is a rigid attachment on two blades. An object on its rails
// loads the steel where it bears. Weight on the backrest bypasses the tines.
function armReactions(s, contacts) {
  const q = s.q.clone().multiply(forkRot(s))
  const vertical = up.clone().applyQuaternion(q)
  const lateral = right.clone().applyQuaternion(q)
  const along = forward.clone().applyQuaternion(q)
  const origin = s.world(face(s))
  const arm = { head: 0, left: 0, right: 0, leftMoment: 0, rightMoment: 0 }
  for (const c of contacts) {
    if (c.kind === 'load' && !c.pair) {
      arm.head -= (c.normal.axis.dot(vertical) * c.normal.lambda +
        c.sideways.axis.dot(vertical) * c.sideways.lambda +
        c.longitudinal.axis.dot(vertical) * c.longitudinal.lambda) / DT
      continue
    }
    if (!c.stock || !c.normal.p || (c.kind !== 'load' && !c.armPoint)) continue
    const force = -(c.normal.n.dot(vertical) * c.normal.p +
      c.t.n.dot(vertical) * c.t.p + c.u.n.dot(vertical) * c.u.p) / DT
    if (c.kind === 'load') {
      arm.head += force
      continue
    }
    if (c.under || !c.bearingFace) continue
    const r = c.armPoint.clone().sub(origin)
    const share = clamp(0.5 + r.dot(lateral) / (2 * (s.spec?.forkOffset??T.forkOffset)), 0, 1)
    const u = clamp(r.dot(along), 0, T.forkLength)
    arm.left += (1 - share) * force
    arm.right += share * force
    arm.leftMoment += (1 - share) * force * u
    arm.rightMoment += share * force * u
  }
  return arm
}

// Velocity of the retained cargo centre, including bending, carrier
// velocity and chassis pitch/roll. Evaluate with the solved guide velocity
// and before advancing the pose. Loose stock already supplies impulses.
function verticalAccel(s, old) {
  if (!s.load || !old) {
    s.loadVY = 0
    return 0
  }
  const m = s.mass
  const off = m.parts.at(-1).pos.clone().sub(m.c)
  const relative = off.clone().sub(old.parts.at(-1).pos).add(old.c)
    .applyQuaternion(s.q).divideScalar(DT)
  off.applyQuaternion(s.q)
  const vy = s.v.y + relative.y + s.omega.z * off.x - s.omega.x * off.z
  const a = (vy - (s.loadVY ?? vy)) / DT
  s.loadVY = vy
  return a
}

export function stepScale(s, contacts, old = null) {
  let impulse = 0, back = 0, graph = false, arms = false, head = 0, outside = 0
  const primary = s.pickup?.box
  // A side brush on a standing drum is not a pickup. Once an item bears
  // on the moving assembly, include its oblique and frictional reactions
  // too, including a side contact against the backrest.
  let bearing = null
  for (const c of contacts) {
    if (!c.stock || !c.normal.p || c.normal.n.y > -0.35) continue
    if (c.kind !== 'support' && (c.kind === 'load' || c.kind === 'fork' || c.kind === 'carriage')) {
      bearing ??= new Set()
      bearing.add(c.stock)
    }
    if (c.stock !== primary || s.awake.size > 1 || c.kind !== 'support') graph = true
  }
  for (const c of contacts) {
    if (c.stock && c.kind !== 'support') c.bearingFace = c.stock === primary || !!bearing?.has(c.stock)
    if (onCarriage(c)) {
      const j = vertical(c)
      impulse += j
      if (c.kind === 'load') {
        head += j
        if (c.gripSeat) outside += Math.max(0, j)
      }
      if (c.kind === 'carriage' && !c.armPoint) back -= j
    }
    if (s.jaws && (c.kind === 'load' || (c.armPoint && c.bearingFace))) arms = true
  }
  const gravityN = (s.load?.mass || 0) * (G + verticalAccel(s, old))
  if (s.load && s.jaws) {
    const force = Math.max(0, gravityN - head / DT)
    s.gripHeadN = force
    s.gripExternal = outside / DT
    s.gripShare = outside > 1e-7 ? force / (force + s.gripExternal) : 1
    s.bearingShare = 1 - s.gripShare
    if (s.pickup) s.pickup.floorShare = s.bearingShare
  }
  s.arm = arms ? armReactions(s, contacts) : null
  s.borne = graph ? supportPaths(s, contacts) : null
  s.supportedKg = s.borne ? s.borne.reduce((sum, part) => sum + part.lift, 0) :
    primary ? s.pickup.mass * (1 - s.bearingShare) : 0
  // Follow solved support paths, never the number of pallets originally
  // assigned to the column. A middle lift may leave part of it behind.
  if (!s.jaws) {
    s.stackKg = 0
    if (primary?.p.kind === 'chep') {
      for (const item of s.borne || []) if (item.box !== primary) s.stackKg += item.lift
      if (s.pickup.reportLift) s.note('Picked up ' + Math.round(s.supportedKg) + ' kg')
    }
  }
  // Tare excludes all steel. Equivalent kg is the current transmitted
  // vertical force divided by standard gravity, never a timer or label.
  s.netN = Math.max(0, gravityN - impulse / DT)
  if (s.netN < 1e-5) s.netN = 0
  s.netKg = s.netN / G
  s.backrestKg = Math.max(0, back / (DT * G))
}
