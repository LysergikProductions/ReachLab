import { guideWidth, guideCentre, guideDepth, guideSections } from './pickerGuide.js'
import {addPushFixtures} from './pushSpec.js'
import {addOverheadFixtures, overheadBottom} from './overhead.js'
import {pipeContact} from './pipeContact.js'
import { cameraGuard, mastLens, lensOnMast } from './reachCamera.js'
import { heelRise } from './pivot.js'
import { floorHeight, joint, bedAt } from './dockSurface.js'
import { van } from './shipment.js'
import { isBlockPallet, halfDepth, halfWidth, insertionHalf, entrySkew, maxEntrySkew, sideEntry, pocketTolerance, sole, bearerThickness, blockX, blockZ, runnerWidth } from './palletDims.js'
import { drumSideHit, drumPairHit } from './drum.js'
import { addClampHulls } from './clamp.js'
import { sleeve, sleeveWidth, sleeveHeight } from './sleeves.js'
import { mastExtension } from './mast.js'
import { Vector3 as V, Quaternion, Matrix4 } from 'three'
import { truck as T, dockTruck as D, clamp, depot, drain, palletPocket } from './spec.js'
import { up, right, forward, face, loadBase, loadRot, forkRot, dockPivot, dockStages, onDockMast } from './inertia.js'
import { onPickerMast } from './inertia.js'
import { drop, thickness, width, taper, radius, sideBend, shortening, bladeEnd, brokenPair } from './flex.js'
// Piecewise chord envelopes. Concentrate stations in the thin taper and
// corners of the rounded toe. Each box follows the local upper surface.
const stations = [
  0,
  0.22,
  0.44,
  taper,
  ...[1, 2, 3, 4, 5].map((j) => taper + j * 0.068),
  T.forkLength - radius,
  T.forkLength - 0.008,
  T.forkLength,
]
const sleeveStations = [
  0,
  0.22,
  0.44,
  0.66,
  0.88,
  1.067,
  sleeve.taper,
  1.29,
  1.35,
  1.41,
  1.475,
  1.492,
  sleeve.length,
]
const sleevePieces = sleeveStations.slice(1).map((end, i) => {
  const start = sleeveStations[i],
    u = (start + end) * 0.5
  return { start, end, u, h: sleeveHeight(u), w: sleeveWidth(u) }
})
const bladePieces = stations.slice(1).map((end, i) => {
  const start = stations[i],
    u = (start + end) * 0.5
  return { start, end, u, h: thickness(u), w: width(u) }
})
const dockPieces = bladePieces.map(p=>({...p,h:thickness(p.u,D.blade)}))
// Lowest point of the unloaded chord envelope on a level truck.
// For nose-down tilt it can lie at the start of the taper.
export function emptyClearance(angle, attachment) {
  const rise = Math.sin(angle),
    c = Math.cos(angle)
  return Math.max(
    ...(attachment === 'extensions' ? sleevePieces : bladePieces).map(
      ({ start, end, h }) => h * c - Math.min(start * rise, end * rise),
    ),
  ) - heelRise(angle)
}
const basis = [right, up, new V(0, 0, 1)]
const dotAbs = (a, b) => Math.abs(a.dot(b))
const q0 = new Quaternion()
// Keep the projection method shared. Each box owns its axes and dimensions.
const boxMethods = {
  radius(n) {
    const {l,e} = this
    return l[0] * dotAbs(n, e[0]) + l[1] * dotAbs(n, e[1]) + l[2] * dotAbs(n, e[2])
  },
}
export function obb(o, q, w, h, d, kind) {
  const i = right.clone().applyQuaternion(q)
  const j = up.clone().applyQuaternion(q)
  const k = new V(0,0,1).applyQuaternion(q)
  const x = w / 2, y = h / 2, z = d / 2
  return {
    __proto__: boxMethods, o, e: [i,j,k], l: [x,y,z], kind,
    a: x * Math.abs(i.x) + y * Math.abs(j.x) + z * Math.abs(k.x),
    b: x * Math.abs(i.y) + y * Math.abs(j.y) + z * Math.abs(k.y),
    c: x * Math.abs(i.z) + y * Math.abs(j.z) + z * Math.abs(k.z),
  }
}
// Intersect an oriented physics hull without traversing the render meshes.
// A non-unit direction returns the ray parameter in units of that vector.
const rayOffset = new V()
export function hullHit(ray, b) {
  const d = rayOffset.subVectors(ray.origin,b.o)
  let a = 0,
    z = Infinity
  for (let i = 0; i < 3; i++) {
    const x = d.dot(b.e[i]),
      v = ray.direction.dot(b.e[i]),
      size = b.l[i]
    if (Math.abs(v) < 1e-10) {
      if (Math.abs(x) > size) return Infinity
      continue
    }
    const t = (-size - x) / v,
      u = (size - x) / v
    a = Math.max(a, Math.min(t, u))
    z = Math.min(z, Math.max(t, u))
    if (a > z) return Infinity
  }
  return a
}

export const fixed = depot.solid.map((b) => obb(new V(b.x, b.y, b.z), q0, b.w, b.h, b.d, b.kind))
addPushFixtures(obb, fixed)
addOverheadFixtures(obb, fixed)
// Cache ordered conservative candidates for each 2 m square. The whole
// square and the query's full half-extent fit inside the search rectangle.
// Allow for the small horizontal sweep of pitched trailer walls and roof.
const fixtureGrids = new WeakMap()
export function fixedNear(s, x, z, halfX, halfZ, top = Infinity) {
  const list = s.fixed || fixed
  const radius = Math.ceil(Math.max(halfX, halfZ))
  if (radius > 6 || Math.abs(x) > 120 || Math.abs(z) > 120) return list
  const ix = Math.floor(x / 2), iz = Math.floor(z / 2)
  // A roof spanning the building mustn't force a hull solve on clear floor.
  // Cache the two height bands independently, in the same fixture order.
  const low = top < overheadBottom
  const key = ((radius * 128 + ix + 64) * 128 + iz + 64) * 2 + Number(low)
  let grid = fixtureGrids.get(list)
  if (!grid) fixtureGrids.set(list, grid = new Map())
  let subset = grid.get(key)
  if (!subset) {
    const r = radius + 1.000001, cx = ix * 2 + 1, cz = iz * 2 + 1
    subset = list.filter(b => !b.parked && !(low && b.overhead) &&
      Math.abs(b.o.x - cx) <= r + b.a + (b.sprung ? 0.18 : 0) && Math.abs(b.o.z - cz) <= r + b.c)
    grid.set(key, subset)
  }
  // The cell cache contains only fixed scenery. Test moving parked hulls
  // against their current bounds, preserving the fleet's solver order.
  if(!s.parkBodies)return subset
  let moving
  for(const b of s.parkBodies){
    if(b.minX>x+halfX||b.maxX<x-halfX||b.minZ>z+halfZ||b.maxZ<z-halfZ)continue
    for(const a of b.boxes)if(Math.abs(a.o.x-x)<=halfX+a.a&&Math.abs(a.o.z-z)<=halfZ+a.c)
      (moving??=[]).push(a)
  }
  return moving?moving.concat(subset):subset
}
// Stock hulls are updated in place. The centre of the enclosure is distinct
// from the base origin used for rendering and from the actual centre of mass.
const heightOf = (p) => p.height || (p.kind === 'drum' ? 0.88 : 1.21)
export function palletBox(p) {
  const q = new Quaternion().setFromAxisAngle(up, p.yaw)
  const h = heightOf(p),
    drum = p.kind === 'drum'
  const box = obb(
    new V(p.x, p.y + h / 2, p.z),
    q,
    drum ? p.diameter || 0.58 : 2 * halfWidth(p),
    h,
    drum ? p.diameter || 0.58 : 2 * halfDepth(p),
    'stock',
  )
  Object.assign(box, { p, q, motion: 0, body: null, parts: null })
  return box
}
export function poseStock(b) {
  const { q, p, body } = b
  for (let i = 0; i < 3; i++) b.e[i].copy(basis[i]).applyQuaternion(q)
  const origin = body.com.clone().sub(body.c.clone().applyQuaternion(q))
  p.x = origin.x
  p.y = origin.y
  p.z = origin.z
  p.yaw = Math.atan2(b.e[2].x, b.e[2].z)
  b.o.copy(origin).addScaledVector(b.e[1], b.l[1])
  b.a = b.radius(right)
  b.b = b.radius(up)
  b.c = b.radius(forward)
  b.parts = null
  if (p.kind === 'drum') {
    // A drum which has rolled onto the warehouse floor should stay
    // round through a rebound. Forget that state once it stands up.
    const y = Math.abs(b.e[1].y)
    body.floorRoll = y < 0.5 && (body.floorRoll ||
      b.o.y <= b.l[1] * y + b.l[0] * Math.sqrt(1 - y * y) + floorProbe)
  }
  b.motion++
}
// A blade tests the same deck and runners on entry, under load, while
// steering and on withdrawal. The pickup tolerance never changes geometry.
export function stockShapes(a, b) {
  if (a.clampPart && b.p?.kind === 'drum' && !sideDrum(b)) {
    // A circular shell has no preferred yaw. Use its tight rectangular
    // envelope along the jaws to avoid catching phantom corners when
    // approaching at 45 degrees. Preserve the drum's actual tip and roll.
    const z = a.e[2]
    const az = Math.atan2(z.dot(b.e[0]), z.dot(b.e[2]))
    const rotation = b.q.clone().multiply(new Quaternion().setFromAxisAngle(up, az))
    return [obb(b.o, rotation, 2 * b.l[0], 2 * b.l[1], 2 * b.l[2], 'stock')]
  }
  if (!b.p || (a.kind !== 'fork' && a.kind !== 'leg' && !a.pocketPart) || b.p.kind === 'drum') return [b]
  if (b.parts) return b.parts
  // The wide top is always element zero, used by the elastic support
  // solver. Four-way block pallets have two open channels on either axis.
  if (isBlockPallet(b.p)) {
    const local = (x, y, z, w, h, d) => obb(
      b.o.clone().addScaledVector(b.e[0], x).addScaledVector(b.e[1], y - b.l[1]).addScaledVector(b.e[2], z),
      b.q, w, h, d, 'wood')
    const [width, height, depth] = b.l
    const shapes = [local(0, height + palletPocket / 2, 0, 2 * width, 2 * height - palletPocket, 2 * depth)]
    const underside = palletPocket - bearerThickness
    const columns = [blockX / 2 - width, 0, width - blockX / 2]
    for (const x of columns) {
      const bearer = local(x, underside + bearerThickness / 2, 0, blockX, bearerThickness, depth * 2)
      bearer.bearer = true
      shapes.push(bearer)
    }
    for (const x of columns) {
      shapes.push(local(x, sole / 2, 0, blockX, sole, depth * 2))
      for (const z of [blockZ / 2 - depth, 0, depth - blockZ / 2])
        shapes.push(local(x, (sole + underside) / 2, z, blockX, underside - sole, blockZ))
    }
    return (b.parts = shapes)
  }
  const local = (x, y, w, h) =>
    obb(
      b.o
        .clone()
        .addScaledVector(b.e[0], x)
        .addScaledVector(b.e[1], y - b.l[1]),
      b.q,
      w,
      h,
      1.2,
      'wood',
    )
  return (b.parts = [
    local(0, b.l[1] + palletPocket * 0.5, 1, 2 * b.l[1] - palletPocket),
    ...[-0.445, 0, 0.445].map((x) => local(x, palletPocket / 2, x ? .11 : runnerWidth(b.p) || .11, palletPocket)),
  ])
}
export function broad(a, b, pad = 0) {
  return (
    Math.abs(a.o.x - b.o.x) < a.a + b.a + pad &&
    Math.abs(a.o.z - b.o.z) < a.c + b.c + pad &&
    Math.abs(a.o.y - b.o.y) < a.b + b.b + pad
  )
}
export function intrudes(a, b) {
  if (!broad(a, b)) return 0
  let d = 0
  for (const part of stockShapes(a, b)) d = Math.max(d, overlap(a, part)?.depth || 0)
  return d
}
const floorProbe = 0.012
// A conservative upper bound for the van, ramp and raised lip. An
// enclosure wholly inside the trailer only needs to test its local grade.
export function floorCeiling(b,s) {
  if (!s || b.o.x-b.a > joint.hinge) return floorProbe
  const d = bedAt(s,b.o.z,b.c)
  if (!d) return floorProbe
  if (b.o.x+b.a < joint.toe && b.o.x-b.a > van.mouth-van.length && Math.abs(b.o.z-(d.centre??van.centre))+b.c < joint.halfWidth)
    return floorProbe+d.y+(b.o.x-van.mouth)*d.slope+Math.abs(d.slope)*b.a
  return floorProbe+Math.max(0,d.y,d.frontY)+0.013
}
// Require 1 µm extra clearance for roundoff and
// defer to the full test whenever an assembly is sideways or inverted.
export function hullsClearOfFloor(s) {
  if (s.flex.clamp || (s.dockBed && s.o.x < -8)) return false
  // Direct contact or a permanent bend can lift the tip while leaving
  // the middle lower. In either case test the actual chords below.
  if (s.flex.left.contactY || s.flex.right.contactY || s.flex.left.plastic?.Y || s.flex.right.plastic?.Y) return false
  const minY = floorProbe + 1e-6
  // World up in chassis coordinates projects local positions onto world Y.
  const n = up.clone().applyQuaternion(s.q.clone().invert())
  const dock = s.cfg.truck === '4250'
  // At low lift the mast camera skid can sit below the chassis.
  const base = dock || s.picker ? .04 : Math.min(.04, s.h + mastLens.y - cameraGuard.height / 2)
  // All chassis-fixed shapes fit within 0.68 m laterally and 1.73 m
  // longitudinally. Check tilting rails separately in their own frame.
  if (!(n.y > 0 && s.o.y + n.y * base - (s.picker?.712:.68) * Math.abs(n.x) - 1.73 * Math.abs(n.z) > minY)) return false
  const rot = forkRot(s)
  const heel = s.o.y + n.dot(face(s, rot))
  const pivot = dock ? s.o.y + n.dot(dockPivot) : 0
  n.applyQuaternion(rot.invert())
  if (dock && pivot + n.y * (0.05 - dockPivot.y) - 0.34 * Math.abs(n.x) - 0.136 * Math.abs(n.z) <= minY)
    return false
  // The carriage extends 8 mm below the heel. The blade top drops
  // monotonically to the tip. Allow a full thickness vertically and
  // longitudinally for each sloped chord's underside.
  const length = s.flex.length,
    thickness = s.flex.extended ? sleeve.thickness : (dock ? D.blade : T.blade)
  const sag = Math.max(drop(s.flex.left, length), drop(s.flex.right, length))
  const down = Math.max(0.008, thickness + sag)
  const along = Math.max(n.z * (length + thickness), -n.z * (s.picker?.724:.116))
  if (!(n.y > 0 && heel - n.y * down - (s.picker?.506:dock ? 0.45 : 0.438) * Math.abs(n.x) - along > minY)) return false
  if (!s.load) return true
  // The deck anchor lies one pocket height above the pallet base.
  const anchor = heel + n.dot(s.flex.origin)
  n.applyQuaternion(s.flex.deck.clone().invert())
  return n.y > 0 && anchor - n.y * palletPocket - halfWidth(s.load) * Math.abs(n.x) - halfDepth(s.load) * Math.abs(n.z) > minY
}
// The pallet can stand on a baseleg only where there is a runner.
// An expanded hull wakes the loose-body solver before that contact.
// This check applies no force, only the individual runner patches do.
const legY = 0.084, legZ = -1.207, legW = 0.14, legH = 0.088, legD = 1.03
const legs = [-1,1].map(sign => obb(new V(sign * T.front, legY, legZ), q0, legW, legH, legD, 'leg'))
export function legOverlap(s, pad = 0) {
  if (s.dock || s.picker || !s.load || s.load.kind === 'drum' || s.h > 0.65) return 0
  const p = s.load
  if (!isBlockPallet(p) && !p.az && !s.flex.crossSlope &&
      Math.abs(s.shift + (p.dx || 0)) + halfWidth(p) + pad <= T.front - legW / 2) return 0
  const q = loadRot(s), h = heightOf(p)
  const hull = obb(loadBase(s).add(new V(0, h / 2, 0).applyQuaternion(q)), q,
    2 * halfWidth(p), h, 2 * halfDepth(p), 'load')
  if (!legs.some(leg => overlap(leg, hull, pad))) return 0
  return Math.max(0, legY + legH / 2 + pad - hull.o.y + hull.b)
}
// A parked truck caches its hull indices. Clip at the fracture station,
// then bisect the longest surviving spans until the original number is
// restored. The taper and sleeve transitions remain in their true places,
// and there are no invisible or degenerate contact boxes past the cut.
const clipped = new WeakMap()
function attachedChords(parts, blade, dock) {
  const cut = blade.plastic?.fracture
  if (!cut?.broken) return parts
  const saved = clipped.get(cut)
  if (saved && saved.at === cut.at) return saved.chords
  const ends = [0]
  for (const p of parts) if (p.end < cut.at) ends.push(p.end)
  ends.push(cut.at)
  while (ends.length <= parts.length) {
    let longest = 1
    for (let j = 2; j < ends.length; j++)
      if (ends[j] - ends[j-1] > ends[longest] - ends[longest-1]) longest = j
    ends.splice(longest, 0, (ends[longest-1] + ends[longest]) / 2)
  }
  const chords = ends.slice(1).map((end, i) => {
    const start = ends[i], u = (start + end) / 2
    const h = blade.extended ? sleeveHeight(u) : thickness(u, dock ? D.blade : T.blade)
    const w = blade.extended ? sleeveWidth(u) : width(u)
    return { start, end, u, h, w }
  })
  clipped.set(cut, { at:cut.at, chords })
  return chords
}

// Share the blade shape between the moving truck and parked ones.
export function forkChords(flex,dock,side,rot,loc,wq,box,out){
  dock = !!flex.dock
  const blade = side < 0 ? flex.left : flex.right
  let x0 = 0, y0 = 0, z0 = 0
  const parts = flex.extended ? sleevePieces : dock ? dockPieces : bladePieces
  const length = bladeEnd(blade)
  for (const { start, end, u, h, w } of attachedChords(parts, blade, dock)) {
    // Follow the material stations of the upper face. An axial
    // reaction shortens the distance to the heel (+Z). Rotate the
    // actual chord, so the top of each box ends at its neighbour.
    const x1 = sideBend(blade, end)
    const y1 = -drop(blade, end)
    const z1 = shortening(blade, end)
    const dx = x1 - x0, dy = y1 - y0, along = end - start - (z1 - z0)
    const plan = dx ? Math.hypot(along, dx) : along
    // Extreme overloading can turn a chord past vertical. Keep its
    // signed pitch and a positive length even at the rotation limit.
    const angle = plan > 1e-10 ? Math.atan(dy / plan) : Math.atan2(dy, plan)
    const spin = new Quaternion().setFromAxisAngle(right, angle)
    if (dx) spin.premultiply(new Quaternion().setFromAxisAngle(up, -Math.atan2(dx, along)))
    const centre = new V(0, -h / 2, 0)
      .applyQuaternion(spin)
      .add(new V(side * (flex.offset??T.forkOffset) + (x0 + x1) * 0.5, (y0 + y1) * 0.5, -u + (z0 + z1) * 0.5))
    box(
      centre.applyQuaternion(rot).add(loc),
      w,
      h,
      plan > 1e-10 ? plan / Math.cos(angle) : Math.hypot(plan, dy),
      'fork',
      wq.clone().multiply(spin),
    )
    const shape = out.at(-1)
    shape.forkSide = side
    shape.forkAt = u
    shape.forkNose = end === length || u > length - .03
    x0 = x1
    y0 = y1
    z0 = z1
  }
}
export function truckBoxes(s, protectOperator = false) {
  const out = [],
    dock = s.cfg.truck === '4250',
    rot = forkRot(s),
    loc = face(s, rot),
    wq = s.q.clone().multiply(rot)
  const box = (pos, w, h, d, kind, q = s.q) => {
    const b = obb(s.world(pos), q, w, h, d, kind)
    out.push(b)
  }
  // Keep hull indices invariant across the transfer for swept checks.
  if(s.picker){
    box(new V(0,.6225,-.245),1.016,1.143,.942,'body')
    for(const sign of [-1,1]){
      box(new V(sign*.660,.1175,-1.182),.102,.133,.904,'leg')
      out.at(-1).legSide=sign
      box(new V(sign*.575,.158,-.66),.247,.214,.287,'body')
    }
    const extra=mastExtension(s)
    for(const j of [0,1,2]){
      const p=onPickerMast(new V(0,1.973+extra*j/2,-.848-j*.015),rot)
      box(p,.950-j*.107,3.826,.264-.032*j,'mast',wq)
      out.at(-1).stage=j/2
    }
  } else if (dock) {
    const t = s.spec, extra = mastExtension(s)
    box(new V(0, 0.59, -0.425), 1.065, 1.05, 1.24, 'body')
    box(new V(0, 1.195, -0.48), 1.016, 0.16, 0.55, 'body')
    box(new V(0, 0.3925, -1.19), 1.013, 0.645, 0.29, 'body')
    box(new V(0, 0.804, -1.127), 1.013, 0.178, 0.164, 'body')
    // Wheel sidewalls can meet a pallet or rack. The tread patch on the
    // ground is solved by the separate tire rows, clear of these boxes.
    for (const side of [-1, 1]) {
      box(new V(side * t.front, 0.23, -t.wheelbase), 0.1778, 0.36, 0.41275, 'body')
    }
    // The guard is supported by the two left posts only.
    const inclined = s.q.clone().multiply(new Quaternion().setFromAxisAngle(right, Math.atan2(.385,.971)))
    box(new V(-.449,1.6395,-.5995),.092,1.045,.068,'guard',inclined)
    box(new V(-.449,1.615,.099),.072,1.042,.066,'guard')
    box(new V(0, 2.165, -.345), .988, .14, 1.057, 'guard')
    for (const { factor, z, width, depth, base } of dockStages) {
      const v = onDockMast(s, new V(0, (t.collapsed + base) / 2 + factor * extra, z), rot)
      box(v, width, t.collapsed - base, depth, 'mast', wq)
      out.at(-1).stage = factor
    }
  } else {
    box(new V(0, 0.536, -0.225), 1.061, 0.966, 1.13, 'body')
    box(new V(0, 2.3, -0.19), 1.05, 0.144, 1.06, 'guard')
    box(new V(0, T.collapsed / 2 + 0.025, -0.84), 0.787, T.collapsed - 0.05, 0.182, 'mast')
    box(new V(s.mastDX || 0, T.collapsed / 2 + 0.025 + mastExtension(s), -0.93 + (s.mastDZ || 0)), 0.648, T.collapsed - 0.05, 0.13, 'mast')
    out.at(-1).stage = 1
  }
  for (let side of [-1, 1]) {
    if (!dock && !s.picker) {
      box(new V(side * T.front, legY, legZ), legW, legH, legD, 'leg')
      out.at(-1).legSide = side
    }
    forkChords(s.flex,dock,side,rot,loc,wq,box,out)
  }
  if(s.picker){
    // The platform, console, both uprights, guard and gate rails form a
    // moving envelope. Keep the pallet entry and centre of the bay open.
    const cab=(x,y,z,w,h,d)=>box(new V(x,y,z).applyQuaternion(rot).add(loc),w,h,d,'carriage',wq)
    cab(0,.037,.365,.991,.154,.724)
    cab(0,.816,.585,.88,1.184,.277)
    cab(0,1.758,.668,.97,.7,.112)
    cab(0,2.1335,.356,.995,.051,.734)
    // Cross-members can enter through the open pallet side when travelling
    // above them. Reserve the occupied space between mat, console and guard
    // for ceiling checks alone. Keep the real gate and pallet openings.
    if (protectOperator) {
      cab(0,1.111,.218,.88,1.994,.456)
      out.at(-1).overheadOnly = true
    }
    for(const side of [-1,1]){
      cab(.452*side,1.628,.674,.085,.960,.092)
      const a=s.gateFraction*Math.PI/2
      const arm=.244,gateRot=wq.clone().multiply(new Quaternion().setFromAxisAngle(right,a))
      box(new V(side*.464,1.069+arm*Math.sin(a),.53-arm*Math.cos(a)).applyQuaternion(rot).add(loc),
        .054,.124,.566,'carriage',gateRot)
      // The two cheeks enter separate pockets flanking the stringer.
      // Leave the deck reactions to the two flexible blades when a
      // seated pallet rocks between contact steps. Preserve the sides.
      cab(side*guideCentre,-.022,-guideDepth/2,guideWidth,.032,guideDepth)
      out.at(-1).pocketPart = 'clamp'
      out.at(-1).guideSide = side
    }
  } else if (dock)
    box(loc.add(new V(0, 0.6055, 0.0605).applyQuaternion(rot)), 0.9, 1.227, 0.111, 'carriage', wq)
  else if (s.flex.clamp)
    box(loc.add(new V(0, 0.442, 0.044).applyQuaternion(rot)), 0.787, 0.9, 0.078, 'carriage', wq)
  else {
    // Shanks, backrest and blue stop share the tilted heel frame.
    const front = (x, y, z, w, h, d, name) => {
      box(new V(x, y, z).applyQuaternion(rot).add(loc), w, h, d, 'carriage', wq)
      out.at(-1).pocketPart = name
    }
    front(0, 0.477, 0.063, 0.876, 0.768, 0.074, 'carrier')
    front(0, 0.8765, 0.0525, 0.876, 0.031, 0.095, 'backrest')
    for (const side of [-1, 1])
      front(side * T.forkOffset, 0.25, 0.022, T.forkWidth, 0.51, 0.044, 'shank')
    front(0.119, 0.058, 0.042, 0.174, 0.07, 0.064, 'stop')
  }
  if (!dock && !s.picker) {
    // Fixed to the lift carriage even when a drum attachment is fitted.
    const guard = lensOnMast(s)
    guard.z += cameraGuard.depth / 2 - cameraGuard.recess
    box(guard, cameraGuard.width, cameraGuard.height, cameraGuard.depth, 'mast')
    out.at(-1).pocketPart = 'camera'
  }
  if (s.cfg.attachment === 'clamp') addClampHulls(s, out, wq, box)
  if (s.load) {
    const q = loadRot(s)
    const h = heightOf(s.load),
      drum = s.load.kind === 'drum'
    box(
      loadBase(s).add(new V(0, h / 2, 0).applyQuaternion(q)),
      drum ? s.load.diameter || 0.58 : 2 * halfWidth(s.load),
      h,
      drum ? s.load.diameter || 0.58 : 2 * halfDepth(s.load),
      'load',
      s.q.clone().multiply(q),
    )
  }
  return out
}
// Separating-axis test. Keep a single representative point on the closest
// feature to resolve wall / frame impacts. Wheel contact is solved separately.
function sideDrum(b) {
  return b.body?.floorRoll === true
}
// For cap contacts keep the enclosure steady about the barrel axis. The
// visual quaternion still carries all of the angular motion.
function capEnvelope(b) {
  const horizontal = new V().crossVectors(b.e[1], up).normalize()
  const q = new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(horizontal, b.e[1], horizontal.clone().cross(b.e[1])))
  return obb(b.o, q, b.l[0] * 2, b.l[1] * 2, b.l[2] * 2, b.kind)
}
// Keep a single bounds box for culling and swept checks. A stringer can
// touch two guide sections at once. Resolve only the deepest manifold so
// that the buried front edge of the straight section cannot catch the wood.
function guideHit(a, b, pad, guide) {
  const side = guide.guideSide, [x,y,z] = guide.e
  const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))
  let hit = null, shape
  for (const part of guideSections) {
    const centre = guide.o.clone().addScaledVector(x, side*part.x).addScaledVector(z, part.z)
    const rot = part.angle ? q.clone().multiply(new Quaternion().setFromAxisAngle(up, side*part.angle)) : q
    const piece = obb(centre, rot, part.w, 2*guide.l[1], part.d, guide.kind)
    const h = a===guide ? overlap(piece,b,pad) : overlap(a,piece,pad)
    if (h && (!hit || h.depth > hit.depth)) {
      hit = h
      shape = piece
    }
  }
  if (hit) hit.line = a===guide ? manifold(shape,b,hit,pad) : manifold(a,shape,hit,pad)
  return hit
}
export function overlap(a, b, pad = 0) {
  if (!broad(a, b, pad)) return null
  if (b.pipeRadius) return pipeContact(a, b, pad)
  if (a.pipeRadius) return pipeContact(b, a, pad, true)
  if (a.guideSide || b.guideSide) return guideHit(a,b,pad,a.guideSide ? a : b)
  const roundA = sideDrum(a), roundB = sideDrum(b)
  if (roundA || roundB) {
    const hitSide = a.p?.kind === 'drum' && b.p?.kind === 'drum'
      ? drumPairHit(a, b, pad)
      : roundA ? drumSideHit(a, b, pad, false) : drumSideHit(b, a, pad, true)
    if (hitSide !== undefined) return hitSide
    const left = roundA ? capEnvelope(a) : a
    const right = roundB ? capEnvelope(b) : b
    const hit = overlap(left, right, pad)
    if (hit) hit.line = manifold(left, right, hit, pad)
    return hit
  }
  const d = a.o.clone().sub(b.o)
  let depth = Infinity,
    n
  const axis = (v) => {
    const l = v.lengthSq()
    if (l < 1e-9) return true
    if (l < 0.999999) v.normalize()
    const dd = d.dot(v),
      p = a.radius(v) + b.radius(v) - Math.abs(dd)
    if (p <= -pad) return false
    if (p < depth - 1e-7) {
      depth = p
      n = v.clone().multiplyScalar(dd < 0 ? -1 : 1)
    }
    return true
  }
  for (let k = 0; k < 3; k++) if (!axis(a.e[k]) || !axis(b.e[k])) return null
  const crossAxis = new V()
  for (const i of a.e) for (const j of b.e) if (!axis(crossAxis.crossVectors(i,j))) return null
  const pt = a.o.clone(),
    near = b.o.clone()
  for (let k = 0; k < 3; k++) {
    const t = a.e[k].dot(n)
    pt.addScaledVector(
      a.e[k],
      Math.abs(t) > 0.03 ? -Math.sign(t) * a.l[k] : clamp(-a.e[k].dot(d), -a.l[k], a.l[k]),
    )
  }
  const diff = pt.clone().sub(b.o)
  for (let k = 0; k < 3; k++) near.addScaledVector(b.e[k], clamp(diff.dot(b.e[k]), -b.l[k], b.l[k]))
  return { point: near.lerp(pt, 0.5), n, depth }
}
// Clip the incident face to the reference rectangle. A single contact at
// the centre of the footprint cannot represent support near a shelf edge,
// or the torque from pushing one corner of a pallet into another.
function dominant(b, n) {
  let i = 0
  for (let k = 1; k < 3; k++) if (dotAbs(b.e[k], n) > dotAbs(b.e[i], n)) i = k
  return i
}
function clip(polygon, centre, axis, half) {
  const out = []
  const distance = (p) => p.dot(axis) - centre.dot(axis) - half
  let a = polygon.at(-1),
    prev = distance(a)
  for (const b of polygon) {
    const next = distance(b)
    if (prev > 0 !== next > 0) out.push(a.clone().lerp(b, prev / (prev - next)))
    if (next <= 0) out.push(b)
    prev = next
    a = b
  }
  return out
}
// An edge/edge SAT axis is perpendicular to one edge of each box.
// Find the pair facing the other box, then solve for their nearest
// points. Projecting one box's centre onto the other can place the
// impulse hundreds of millimetres away from the touching runner end.
function crossedEdges(a, b, hit) {
  const { n } = hit
  const ca = a.o.clone(), cb = b.o.clone()
  let i = 0, j = 0
  for (let k = 1; k < 3; k++) {
    if (dotAbs(a.e[k], n) < dotAbs(a.e[i], n)) i = k
    if (dotAbs(b.e[k], n) < dotAbs(b.e[j], n)) j = k
  }
  const u = a.e[i], v = b.e[j], uv = u.dot(v), det = 1 - uv * uv
  if (det < 1e-9) return hit
  for (let k = 0; k < 3; k++) {
    if (k !== i) ca.addScaledVector(a.e[k], -Math.sign(a.e[k].dot(n)) * a.l[k])
    if (k !== j) cb.addScaledVector(b.e[k], Math.sign(b.e[k].dot(n)) * b.l[k])
  }
  const r = cb.clone().sub(ca), du = u.dot(r), dv = v.dot(r)
  let s = clamp((du - uv * dv) / det, -a.l[i], a.l[i])
  const t = clamp(uv * s - dv, -b.l[j], b.l[j])
  s = clamp(du + uv * t, -a.l[i], a.l[i])
  return { n, depth: hit.depth, point: ca.addScaledVector(u, s).lerp(cb.addScaledVector(v, t), 0.5) }
}
export function manifold(a, b, hit, pad = 0) {
  if (hit.line) return hit.line
  const { n } = hit
  const ia = dominant(a, n),
    ib = dominant(b, n)
  const na = dotAbs(a.e[ia], n),
    nb = dotAbs(b.e[ib], n)
  if (Math.max(na, nb) < 0.999999) return [crossedEdges(a, b, hit)]
  const [ref, i, other, j, out] = nb >= na ? [b, ib, a, ia, n] : [a, ia, b, ib, n.clone().negate()]
  const face = ref.o.clone().addScaledVector(out, ref.l[i])
  const centre = other.o.clone().addScaledVector(other.e[j], other.l[j] * (other.e[j].dot(out) < 0 ? 1 : -1))
  const h = (j + 1) % 3,
    v = (j + 2) % 3
  let poly = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ].map(([u, w]) =>
    centre
      .clone()
      .addScaledVector(other.e[h], other.l[h] * u)
      .addScaledVector(other.e[v], other.l[v] * w),
  )
  for (let k = 0; k < 3; k++)
    if (k !== i) {
      poly = clip(poly, face, ref.e[k], ref.l[k])
      if (!poly.length) return [hit]
      poly = clip(poly, face, ref.e[k].clone().negate(), ref.l[k])
      if (!poly.length) return [hit]
    }
  const hits = []
  for (const p of poly) {
    const depth = face.dot(out) - p.dot(out)
    if (depth < -pad - 1e-7) continue
    const point = p.addScaledVector(out, depth / 2)
    if (!hits.some((h) => h.point.distanceToSquared(point) < 1e-6)) hits.push({ point, n, depth })
  }
  return hits.length ? hits : [hit]
}
export function floorPoints(b,s,sweep=0) {
  const upper = floorCeiling(b,s) + Math.max(0, sweep - floorProbe)
  const points = []
  if (b.o.y - b.b > upper) return points
  for (let i = -1; i <= 1; i+=2)
    for (let j = -1; j <= 1; j+=2)
      for (let k = -1; k <= 1; k+=2) {
        const pt = b.o
          .clone()
          .addScaledVector(b.e[0], i * b.l[0])
          .addScaledVector(b.e[1], j * b.l[1])
          .addScaledVector(b.e[2], k * b.l[2])
        if (pt.y < upper) points.push(pt)
      }
  return points
}
export function nearby(s) {
  const things = [],
    x = s.o.x,
    z = s.o.z,
    // A partially seated pallet can project beyond the sleeve ends.
    // At full lift the 4250's forward mast tilt moves that whole load.
    lean = Math.hypot(s.q.x, s.q.z),
    range = (s.cfg.truck === '4250' && s.load
      ? 4.34 + (s.flex.extended ? 0.44 : 0)
      : 3.75 + (s.flex.extended && s.load ? 0.77 : 0)) + lean * 21,
    // Include the 2.159 m guard, high freight, the full tilt arm and
    // clearance for mast motion and the next lift step at the lowest TPS.
    top = s.o.y + Math.max(s.spec.collapsed, s.h + Math.max(2.16, (s.load?.height || 0) + .45)) + .15 + lean * 9
  for (const b of fixedNear(s,x,z,range,range,top))
    if ((!b.overhead || b.o.y - b.b <= top) &&
        Math.abs(b.o.x - x) < range + b.a && Math.abs(b.o.z - z) < range + b.c) things.push(b)
  if(s.push && (x< -9 || s.pushRevision)){
    for(const c of s.push)if(Math.abs(c.o.x-x)<range+.85 && Math.abs(c.o.z-z)<range+.85)
      for(const b of c.boxes) if(Math.abs(b.o.x-x)<range+b.a && Math.abs(b.o.z-z)<range+b.c)things.push(b)
  }
  for (const b of s.stock)
    if (Math.abs(b.o.x - x) < range + 1 && Math.abs(b.o.z - z) < range + 1) things.push(b)
  return things
}
export function inPocket(s, p) {
  const rel = s
    .local(new V(p.x, p.y, p.z))
    .sub(face(s))
    .applyQuaternion(forkRot(s).invert())
  const az = p.yaw - s.yaw(),
    yaw = entrySkew(p, az),
    half = insertionHalf(p, az),
    dz = -rel.z - half,
    dx = rel.x,
    top = -rel.y
  const tilt = s.q.clone().multiply(forkRot(s))
  const rise = forward.clone().applyQuaternion(tilt).y
  const roll = right.clone().applyQuaternion(tilt).y
  // Height of the highest blade corner within the depth of the deck.
  const length = Math.min(bladeEnd(s.flex.left), bladeEnd(s.flex.right))
  const w = s.flex.extended ? sleeve.width : T.forkWidth
  const crown =
    top +
    Math.max(-half * rise, Math.min(half, length - half - dz) * rise) +
    ((s.spec?.forkOffset??T.forkOffset) + w / 2) * Math.abs(roll)
  const centred = Math.abs(dx) + yaw * half < (isBlockPallet(p)
    ? pocketTolerance(p, az, w)
    : 0.068 - (w - T.forkWidth) / 2)

  return {
    ok:
      p.kind !== 'drum' &&
      !s.flex.clamp &&
      !brokenPair(s.flex) &&
      yaw < maxEntrySkew &&
      centred &&
      top >= (s.flex.extended ? 0.059 : s.flex.dock ? D.blade+.005 : 0.049) + (sideEntry(p, az) ? sole : 0) &&
      top <= 0.148 &&
      Math.abs(s.tilt) < 2.01,
    centred,
    crown,
    top,
    dx,
    dz,
    yaw,
    insertion: clamp(length - dz, 0, Math.min(length, 2 * half)),
  }
}
// A stacked pallet has a different opening every 141 mm. Pick the
// channel intersecting the fork plane at the pallet centre. This controls
// the insertion cue only. Every board retains its own collision surface.
export function chepPocket(s, b) {
  const r = inPocket(s, b.p)
  return r.top >= 0 && r.top < b.p.height ? r : null
}
export function seating(s, b) {
  if (!s.load) return null
  const base = s.world(loadBase(s))
  const rot = s.q.clone().multiply(loadRot(s))
  const allowance =
    halfDepth(s.load) * Math.abs(forward.clone().applyQuaternion(rot).y) +
    halfWidth(s.load) * Math.abs(right.clone().applyQuaternion(rot).y)
  const { x, z } = base
  let y = s.dockBed ? floorHeight(s,x,z) : 0,
    rack = false
  if (Math.abs(s.tilt) > 1.5 || Math.hypot(s.q.x, s.q.z) > 0.026) return null
  for (const t of depot.shelves) {
    if (
      Math.abs(x - t.x) < 0.87 &&
      Math.abs(z - t.z) < 0.19 &&
      Math.abs(Math.sin(s.yaw())) < 0.125 &&
      Math.abs(t.y - base.y) < 0.12 + allowance
    ) {
      y = t.y
      rack = true
      break
    }
  }
  if (Math.hypot(x - drain.x, z - drain.z) < drain.r + 0.8) return null
  if (Math.abs(base.y - y) > 0.085 + allowance) return null
  if (!rack && depot.uprights.some((t) => Math.abs(x - t.x) < 0.57 && Math.abs(z - t.z) < 1.2)) return null
  const yaw = isBlockPallet(s.load) ? s.yaw() + (s.load.az || 0) : s.yaw()
  const pose = { ...s.load, x, y, z, yaw, dx: 0, dz: 0 }
  const seated = palletBox(pose)
  if (s.stock.some((t) => (overlap(seated, t)?.depth || 0) > 0.001)) return null
  return { pose, gap: base.y - y, rack, allowance }
}
