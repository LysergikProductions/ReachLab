import { halfDepth } from './palletDims.js'
import { Raycaster, Vector3 as V } from 'three'
import { palletPocket, clamp } from './spec.js'
import { up, face, forkRot, loadCentre, loadRot, loadBase } from './inertia.js'
import { fixed, truckBoxes } from './geometry.js'
import { cargoName } from './freight.js'
import { chepStack } from './loadScale.js'
import { CAPACITY } from './liquid.js'

const gold = '#ffcb78'
const kg = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 1 })
const uid = (p) => p.uid ?? p

// A pin always inspects the individual item. Automatic focus on a lifted
// column instead tracks its supported centre as pallets move or come off.
export function cargoPose(s, b, pinned = false) {
  const p = b ? b.p : s.load
  const q = b ? b.q : s.q.clone().multiply(loadRot(s))
  const base = b ? new V(p.x, p.y, p.z) : s.world(loadBase(s))
  const centre = !b
    ? s.world(loadCentre(s, p))
    : b.body
      ? b.body.com.clone()
      : new V(p.lateral, p.cargoY + palletPocket, halfDepth(p) - p.depth).applyQuaternion(q).add(base)
  const normal = up.clone().applyQuaternion(q)
  const stack = !pinned && b && s?.pickup?.box === b ? chepStack(s) : null
  let mass = p.mass
  if (stack) {
    mass = 0
    centre.set(0, 0, 0)
    for (const { box, lift } of stack) {
      centre.addScaledVector(box.body.com, lift)
      mass += lift
    }
    centre.divideScalar(mass)
  }
  // Intersect world vertical with this load's own base plane. A fallen
  // pallet's plane can be near vertical, where this cue loses its meaning.
  const height = centre.clone().sub(base).dot(normal)
  const foot = normal.y > 0.5 && height > 0 ? centre.clone().addScaledVector(up, -height / normal.y) : null
  // A drum on its side can slide or tumble as well as roll. Measure only
  // rotation around its own axle, independent of ground speed and heading.
  const rpm = b && p.kind === 'drum' && Math.abs(normal.y) < 0.5
    ? Math.abs(b.body?.omega.dot(normal) ?? 0) * 30 / Math.PI
    : null
  return { p, centre, base, foot, height, normal, rpm, mass, count: stack?.length ?? 1 }
}

// Score nearby bases in the fork frame. The fork contact solver gets first
// choice. Hysteresis avoids switching back and forth between adjacent bays.
export function nearestStock(s, previous) {
  if (s.pickup?.box || s.near || s.focusBox) return s.pickup?.box || s.near || s.focusBox
  const origin = s.world(face(s))
  const inv = s.q.clone().multiply(forkRot(s)).invert()
  const v = new V()
  let best = null,
    score = Infinity
  for (const b of s.stock) {
    if (b.o.distanceToSquared(origin) > 36) continue
    const p = b.p
    v.set(p.x, p.y, p.z)
      .addScaledVector(b.e[1], p.kind === 'drum' ? 0.62 : palletPocket)
      .sub(origin)
      .applyQuaternion(inv)
    if (v.z > -0.15 || v.z < -4.9 || Math.abs(v.x) > 2.4 || Math.abs(v.y) > 1.0) continue
    const d = (v.z + halfDepth(p)) ** 2 + 2.8 * v.x ** 2 + 6 * v.y ** 2 - (uid(p) === previous ? 0.32 : 0)
    if (d < score) {
      best = b
      score = d
    }
  }
  return best
}

// Only on a click. Slab intersections with the physics hulls avoid a
// triangle raycast across the entire instanced warehouse.
function hit(ray, b) {
  const d = ray.origin.clone().sub(b.o)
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

export function pickCargo(s, cam, ndc) {
  const raycaster = new Raycaster()
  raycaster.setFromCamera(ndc, cam)
  let front = cam.far,
    selected = null
  function check(b, p) {
    const t = hit(raycaster.ray, b)
    if (t < front) {
      front = t
      selected = p
    }
  }
  for (const b of s.fixed || fixed) check(b, null)
  for (const b of truckBoxes(s)) check(b, b.kind === 'load' ? s.load : null)
  for (const b of s.stock) check(b, b.p)
  return selected
}

const rect = (left, top, w, h) => ({ left, top, right: left + w, bottom: top + h })
const overlaps = (a, b) =>
  a.left < b.right + 5 && a.right > b.left - 5 && a.top < b.bottom + 5 && a.bottom > b.top - 5
const headings = [
  [1, -1],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [0, -1],
  [0, 1],
  [1, 0],
  [-1, 0],
]

// Prefer a short leader pointing away from the combined CoG. Test all
// directions against the visible HUD and keep both markers unobstructed.
function labelBox(view, dot, width, height, blocked, sign, gap = 43) {
  const [x, y] = dot
  for (const [h, v] of headings) {
    const left = Math.round(clamp(x + sign * h * (width / 2 + gap) - width / 2, 8, view.w - width - 8))
    const top = Math.round(
      clamp(y + v * (height / 2 + (h ? 0.77 : 1.55) * gap) - height / 2, 8, view.h - height - 8),
    )
    const box = rect(left, top, width, height)
    if (!blocked.some((b) => overlaps(b, box))) return box
  }
  return null
}

function line(g) {
  g.strokeStyle = '#24190cba'
  g.lineWidth = 3
  g.stroke()
  g.strokeStyle = gold
  g.lineWidth = 1.4
  g.stroke()
}

function card(g, box, dot, { p, height, rpm, mass, count }, pinned) {
  const { left, top, right, bottom } = box
  const edge = clamp(dot[0], left, right)
  const y = clamp(dot[1], top + 10, bottom - 10)
  g.beginPath()
  g.moveTo(...dot)
  g.lineTo(edge + Math.sign(dot[0] - edge) * 10, y)
  g.lineTo(edge, y)
  line(g)
  g.beginPath()
  g.roundRect(left + 0.5, top + 0.5, right - left - 1, bottom - top - 1, 7)
  g.fillStyle = '#131b23f5'
  g.fill()
  g.strokeStyle = '#ffcb7880'
  g.lineWidth = 1
  g.stroke()
  g.fillStyle = gold
  g.textAlign = 'left'
  g.font = '700 12px Inter,Arial'
  if (pinned) {
    g.beginPath()
    g.moveTo(left + 11, top + 10)
    g.lineTo(left + 18, top + 10)
    g.lineTo(left + 18, top + 20)
    g.lineTo(left + 14.5, top + 17)
    g.lineTo(left + 11, top + 20)
    g.fill()
  }
  g.fillText(count > 1 ? 'Stack CoG' : 'Item CoG', left + (pinned ? 24 : 11), top + 19)
  g.fillStyle = '#ffffff'
  g.textAlign = 'right'
  g.font = '500 12px Plex,monospace'
  g.fillText(kg.format(mass) + ' kg', right - 11, top + 19)
  g.fillStyle = '#d4dce6'
  g.textAlign = 'left'
  g.font = '500 11px Inter,Arial'
  const water = p.kind === 'ibc'
  g.fillText(
    count > 1 ? count + ' CHEP pallets' :
      water ? 'IBC · ' + kg.format((CAPACITY * p.fill) / 100) + ' L' : p.kind==='salt' ? 'Salt · '+String(p.lot).padStart(2,'0') : cargoName(p),
    left + 11,
    bottom - 10,
  )
  g.textAlign = 'right'
  const offset = Math.round(Math.hypot(p.lateral, halfDepth(p) - p.depth) * 1000)
  const detail = water ? offset + ' mm shift' : rpm != null ? rpm.toFixed(1) + ' rpm' : 'h ' + height.toFixed(2) + ' m'
  g.fillText(detail, right - 11, bottom - 10)
}

function drawTarget(view, dot, pose) {
  const g = view.g,
    [x, y] = dot
  const foot = pose.foot && view.project(pose.foot)
  if (foot && Math.hypot(foot[0] - x, foot[1] - y) > 11) {
    g.beginPath()
    g.moveTo(x, y)
    g.lineTo(...foot)
    g.setLineDash([4, 4])
    line(g)
    g.setLineDash([])
    g.beginPath()
    g.ellipse(...foot, 7, 3.5, 0, 0, 2 * Math.PI)
    g.fillStyle = '#ffbd5888'
    g.fill()
    line(g)
  }
  g.translate(x, y)
  g.beginPath()
  g.arc(0, 0, 8, 0, 2 * Math.PI)
  g.fillStyle = '#211909f2'
  g.fill()
  for (let i = 0; i < 4; i++) {
    g.moveTo(0, -6)
    g.lineTo(0, -12.5)
    g.rotate(Math.PI / 2)
  }
  line(g)
  g.beginPath()
  g.arc(0, 0, 3.3, 0, 2 * Math.PI)
  g.fillStyle = '#ffdb9e'
  g.fill()
}

export class LoadMarker {
  constructor() {
    this.pin = null
    this.panels = Array.from(
      document.querySelectorAll(
        'header,footer,#cameras,#balance,#payload,#advisory,#drive,#inspector,#hint,#toast,#runNotice,#restart,#stick',
      ),
    )
  }
  pick(view, x, y) {
    const p = pickCargo(view.current, view.cam, { x: (2 * x) / view.w - 1, y: 1 - (2 * y) / view.h })
    this.pin = p && this.pin !== uid(p) ? uid(p) : null
    view.dirty = true
  }
  draw(view, s, truck, component) {
    if (this.sim !== s || !view.showCargoCog) {
      this.sim = s
      this.pin = this.previous = null
    }
    if (!view.showCargoCog) return
    let b = null
    if (this.pin !== null && (!s.load || uid(s.load) !== this.pin)) {
      b = s.stock.find((item) => uid(item.p) === this.pin)
      if (!b) this.pin = null
    }
    if (!b && !s.load) b = nearestStock(s, this.previous)
    if (!b && !s.load) return
    const pose = cargoPose(s, b, this.pin !== null)
    if (this.pin === null) this.previous = uid(pose.p)
    const dot = view.project(pose.centre)
    if (!dot || dot[0] < 0 || dot[0] > view.w || dot[1] < 0 || dot[1] > view.h) return
    const [x, y] = dot
    const avoid = []
    for (const panel of this.panels) {
      if (panel.hidden) continue
      const r = panel.getBoundingClientRect()
      if (!r.width || !r.height) continue
      if (x > r.left && x < r.right && y > r.top && y < r.bottom) return
      avoid.push(r)
    }
    if (component) avoid.push(component)
    avoid.push(rect(x - 12, y - 12, 24, 24))
    if (truck) avoid.push(rect(truck[0] - 12, truck[1] - 12, 24, 24))
    // Leave space for cage, labels and valve. A small dead band prevents
    // waves in a centred overhead tote from flipping the label every cycle.
    const dx = x - (truck ? truck[0] : view.w / 2)
    if (!this.side || Math.abs(dx) > 20) this.side = dx < 0 ? -1 : 1
    const sign = this.side
    const scale =
      (view.h * view.cam.projectionMatrix.elements[5]) / (2 * view.cam.position.distanceTo(pose.centre))
    const gap = clamp(scale * (pose.p.kind === 'drum' ? 0.38 : 0.78), 43, 158)
    const cardBox = labelBox(view, dot, 168, 47, avoid, sign, gap)
    if (cardBox) avoid.push(cardBox)
    const g = view.g
    g.save()
    if (cardBox) card(g, cardBox, dot, pose, this.pin !== null)
    drawTarget(view, dot, pose)
    g.restore()
    // Move the teal label only when its usual seat crowds the payload.
    if (truck) return labelBox(view, truck, 53, 22, avoid, -sign)
  }
}
