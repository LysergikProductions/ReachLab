import { copyPlastic } from './plastic.js'
import { isBlockPallet, halfWidth, halfDepth, insertionHalf, bearerDrop } from './palletDims.js'
// SI. In the fork frame x is right and distance u runs toward the tip (-z).
// The unloaded blade surface defines zero. Deflections are positive down.
// See MODEL.md for sources, free parameters and transfer assumptions.
import { Quaternion, Vector3 as V } from 'three'
import { drumReach } from './freight.js'
import { sleeve, sleeveHeight, sleeveWidth, makeSleeveCompliance } from './sleeves.js'
import { approachAccel, releaseDecel } from './mast.js'
import { heelRise } from './pivot.js'
import { truck as T, dockTruck as D, DEG, DT, G, clamp, palletPocket } from './spec.js'
const L = T.forkLength,
  B = T.forkOffset,
  X = new V(1, 0, 0),
  Z = new V(0, 0, 1)
export const E = 210e9,
  shankHeight = .505,
  taper = L - 0.4,
  toe = 0.01,
  radius = 0.03,
  heel = 0.021
export const thickness = (u, gauge=T.blade) => gauge - (gauge - toe) * clamp((u - taper) / (L - taper), 0, 1)
export const width = (u) => {
  const d = clamp(u - (L - radius), 0, radius)
  return T.forkWidth - 2 * (radius - Math.sqrt(Math.max(0, radius * radius - d * d)))
}
// The C40 and R45 use different blade gauges. Keep separate taper
// integrals, sleeve cores and volume moments in every physics realm.
function calibrateBlade(gauge) {
  const stiffness = (u) => (E * width(u) * thickness(u, gauge) ** 3) / 12
  const EI = stiffness(0)
  const sleeveCompliance = makeSleeveCompliance(E, stiffness)
  // Preintegrate the variable section's flexibility moments from the *start*
  // of the taper. Local distances limit cancellation near the thin nose.
  // The root is prismatic and is evaluated analytically.
  const N = 256,
    du = (L - taper) / N
  const I0 = new Float64Array(N + 1),
    I1 = I0.slice(),
    I2 = I0.slice()
  for (let i = 1; i <= N; i++) {
    const u = (i - 0.5) * du,
      k = du / stiffness(taper + u)
    I0[i] = I0[i - 1] + k
    I1[i] = I1[i - 1] + u * k
    I2[i] = I2[i - 1] + u * u * k
  }
  // Unit force at a. Integrate (a-t)(u-t)/EI(t) or (a-t)/EI(t) from
  // t=0 to min(a,u). The straight free portion preserves the contact slope.
  function compliance(u, a, slope = false) {
    const end = Math.min(u, a)
    const m = Math.min(taper, end)
    const root = (slope ? m * (a - m / 2) : m * (u * a - ((u + a) * m) / 2 + (m * m) / 3)) / EI
    if (end <= taper) return root
    const t = Math.min(L, end) - taper
    const j = Math.min(N, Math.floor(t / du)),
      f = t / du - j,
      n = Math.min(N, j + 1)
    const p = a - taper,
      x = u - taper
    const A = I0[j] + (I0[n] - I0[j]) * f,
      H = I1[j] + (I1[n] - I1[j]) * f
    return root + (slope ? p * A - H : x * p * A - (x + p) * H + I2[j] + (I2[n] - I2[j]) * f)
  }
  // Volume-weighted centre and equivalent length for the tapered blade
  // inertia box. The total measured/comparable pair mass remains unchanged.
  const section = (() => {
    let sum = 0,
      m1 = 0,
      m2 = 0,
      my = 0
    for (let i = 0; i < 160; i++) {
      const u = (L * (i + 0.5)) / 160,
        k = width(u) * thickness(u, gauge)
      sum += k
      m1 += u * k
      m2 += u * u * k
      my -= (k * thickness(u, gauge)) / 2
    }
    return { u: m1 / sum, y: my / sum, length: Math.sqrt(12 * (m2 / sum - (m1 / sum) ** 2)) }
  })()
  return {EI, compliance, sleeveCompliance, section}
}
export const {EI, compliance, sleeveCompliance, section} = calibrateBlade(T.blade)
export const {EI:dockEI, compliance:dockCompliance, sleeveCompliance:dockSleeveCompliance,
  section:dockSection} = calibrateBlade(D.blade)
const virgin = blade => blade.dock ?
  (blade.extended ? dockSleeveCompliance : dockCompliance) :
  (blade.extended ? sleeveCompliance : compliance)
// Contact-driven profiles use the same tapered beam as analytical sticking
// contact. Shape functions between nodes also distribute point forces.
export const spans = 32
export const pitch = L / spans
export const beamPitch = (b) => (b.extended ? sleeve.length / spans : pitch)
// Keep the material-grid spacing fixed. Only the attached span participates
// in new contacts. The remaining samples still describe the released piece
// at the instant of separation.
export function bladeEnd(b) {
  const cut = b.plastic?.fracture
  return cut?.broken ? cut.at : b.extended ? sleeve.length : L
}
// A force-weighted mean (sum of moments / sum of forces) can round just
// beyond a tip. Keep end loads on the steel, but reject measurements
// genuinely beyond a fracture. Distances are in metres.
export function bladeStation(at, end) {
  return at >= -1e-9 && at <= end + 1e-9 ? clamp(at, 0, end) : null
}
export const brokenPair = f => !!(f.left.plastic?.fracture?.broken || f.right.plastic?.fracture?.broken)

// Add the excess elastic rotation of a single cracked material cell to
// the intact beam. The remaining ligament carries less area and inertia.
// Approximate a permanently open notch. Bound the compliance correction at
// half depth for conditioning, not the damage or fracture criterion itself.
const notchCache = new WeakMap()
export function crackHinge(b) {
  const cut = b.plastic?.fracture
  if (!cut?.crack || cut.broken) return null
  const cached = notchCache.get(cut)
  const {at, crack, face} = cut
  if (cached && cached.at === at && cached.crack === crack && cached.face === face) return cached
  const w = at < L ? width(at) : 0, h = thickness(at,b.dock ? D.blade : T.blade)
  let A = w*h, lateral = h*w**3, vertical = w*h**3
  if (b.extended) {
    const W = sleeveWidth(at), H = sleeveHeight(at), iw = W-.018, ih = H-.010
    A += W*H-iw*ih
    lateral += H*W**3-ih*iw**3
    vertical += W*H**3-iw*ih**3
  }
  const ds = (b.extended ? sleeve.length : L) / b.plastic.zones.length
  const r = 1 / (1 - Math.min(.5,crack)), side = face === 'left' || face === 'right'
  const k = ds / E
  const hinge = {
    at, crack, face, depth:(b.extended ? sleeveHeight(at) : h)/2,
    axial:k*(r-1)/A, x:12*k*((side ? r**3 : r)-1)/lateral,
    y:12*k*((side ? r : r**3)-1)/vertical,
  }
  notchCache.set(cut, hinge)
  return hinge
}
function influence(b) {
  const green = virgin(b), hinge = crackHinge(b)
  if (!hinge) return green
  return (u,a,slope=false) => green(u,a,slope) + (u <= hinge.at || a <= hinge.at ? 0 :
    hinge.y * (a-hinge.at) * (slope ? 1 : u-hinge.at))
}
// Direct contact is a signed displacement in the fork frame. Payload
// support remains a separate, downward-positive pressure distribution.
export function contactAt(b,field,u){
  const p=b[field]
  if(!p)return 0
  const x=clamp(u/beamPitch(b),0,spans), j=Math.min(spans-1,Math.floor(x))
  return p[j]+(p[j+1]-p[j])*(x-j)
}
function retained(b,key,u){
  const values=b.plastic?.[key]
  if(!values)return 0
  const x=clamp(u/beamPitch(b),0,spans),j=Math.min(spans-1,Math.floor(x))
  return values[j]+(x-j)*(values[j+1]-values[j])
}
export const plasticDrop=(b,u)=>retained(b,'Y',u)
export const sideBend=(b,u)=>contactAt(b,'contactX',u)+retained(b,'X',u)
export const shortening=(b,u)=>contactAt(b,'contactZ',u)+retained(b,'Z',u)
export const drop=(b,u)=>supportDrop(b,u)-contactAt(b,'contactY',u)+plasticDrop(b,u)
function restSlope(b,u){
  const a=b.plastic?.Y
  if(!a)return 0
  const ds=beamPitch(b), j=clamp(Math.floor(u/ds),0,spans-1)
  return (a[j+1]-a[j])/ds
}
export function supportDrop(blade, u) {
  if (blade.armN) return (blade.force - blade.armN) * influence(blade)(u, L) + blade.armN * influence(blade)(u, blade.armAt)
  if (!blade.profile) return blade.force * influence(blade)(u, blade.at)
  const x = clamp(u / beamPitch(blade), 0, spans),
    i = Math.min(spans - 1, Math.floor(x))
  return blade.profile[i] + (blade.profile[i + 1] - blade.profile[i]) * (x - i)
}
export function tangent(blade,u) {
  const base=supportTangent(blade,u)+restSlope(blade,u)
  if(!blade.contactY)return base
  const step=beamPitch(blade)
  const j=clamp(Math.floor(u/step),0,spans-1)
  return base-(blade.contactY[j+1]-blade.contactY[j])/step
}
function supportTangent(blade, u) {
  if (blade.armN) return (blade.force - blade.armN) * influence(blade)(u, L, true) + blade.armN * influence(blade)(u, blade.armAt, true)
  if (!blade.profile) return blade.force * influence(blade)(u, blade.at, true)
  const spacing = beamPitch(blade)
  const i = clamp(Math.floor(u / spacing), 0, spans - 1)
  return (blade.profile[i + 1] - blade.profile[i]) / spacing
}
const blade = () => ({ force: 0, rate: 0, at: 0.6, tip: 0, angle: 0 })
// Exact integration for a damped second-order response to a constant
// target during a single simulation tick.
function coefficients(omega, damping) {
  const d = omega * damping,
    b = Math.sqrt(omega * omega - d * d),
    e = Math.exp(-d * DT)
  const c = e * Math.cos(b * DT),
    s = (e * Math.sin(b * DT)) / b
  return [c + d * s, s, -omega * omega * s, c - d * s]
}
function follow(b, target, [a, c, d, e]) {
  const v = b.rate,
    dx = b.force - target
  b.force = target + a * dx + c * v
  b.rate = d * dx + e * v
  // The load cannot pull up on an unloaded blade.
  if (b.force < 0 || (Math.abs(dx) < 1e-6 && Math.abs(v) < 1e-5)) {
    b.force = b.force < 0 ? 0 : target
    b.rate = 0
  }
}
export class ForkFlex {
  constructor(load, tilt = 0, attachment = load?.attachment, dock = load?.truck === "4250", picker = load?.truck === "5500", finish = {}) {
    this.forkFinish = finish.forkFinish || 'working'
    this.forkSerial = finish.forkSerial || 0
    this.picker = picker
    this.offset=picker?.279:B
    dock ||= picker
    this.dock = dock
    this.extended = attachment === 'extensions'
    this.clamp = attachment === 'clamp'
    this.length = this.extended ? sleeve.length : L
    this.depth = 0.6
    this.deck = new Quaternion()
    this.origin = new V()
    this.slope = 0
    this.crossSlope = 0
    this.settle(load, tilt)
  }
  clone() {
    const f = Object.assign(Object.create(ForkFlex.prototype), this)
    f.left = { ...this.left }
    f.right = { ...this.right }
    if (this.left.profile) f.left.profile = this.left.profile.slice()
    if (this.right.profile) f.right.profile = this.right.profile.slice()
    for(const b of [f.left,f.right])if(b.contactX)
      for(const key of ['contactX','contactY','contactZ','contactDX','contactDY'])b[key]=b[key].slice()
    for(const b of [f.left,f.right])if(b.plastic)b.plastic=copyPlastic(b.plastic)
    f.deck = this.deck.clone()
    f.origin = this.origin.clone()
    return f
  }
  // Static equilibrium at spawn. Free pallets are solved by stock.js.
  settle(p, tilt = 0) {
    // Settling a new load or recovering a truck preserves the steel.
    // Only construction of a new run installs a fresh pair of forks.
    for(const key of ['left','right']){
      const history=this[key]?.plastic
      this[key]=blade()
      // Fragments are snapshots of one blade. Keep the cosmetic identity
      // through a load change, a recovery and a fracture.
      this[key].forkFinish=this.forkFinish
      this[key].forkSerial=this.forkSerial
      this[key].forkSide=key==='left'?-1:1
      if(history)this[key].plastic=history
    }
    if (this.dock) this.left.dock = this.right.dock = true
    if(this.picker)this.left.picker=this.right.picker=true
    if (this.extended) this.left.extended = this.right.extended = true
    if (this.clamp) this.left.isClamp = this.right.isClamp = true
    if (p) {
      const y = tilt * DEG
      this.resolve(p, new V(0, G * Math.cos(y), -G * Math.sin(y)), true)
    } else this.pose(null)
  }
  step(s, liftAccel) {
    const p = s.load
    if (!p && !this.left.force && !this.right.force && !s.arm) return false
    const gravity = s.accel.clone()
    gravity.y += G
    gravity.applyQuaternion(s.q.clone().invert())
    // COM acceleration already includes the moving mass fraction.
    const moving = (p?.mass || 0) + (s.spec||T).forks + s.cfg.carriage + (s.toolKg || 0)
    const bound = s.powerLoss || s.deadmanTime ? 5 :
      Math.abs(s.h - (s.spec?.handoff ?? (s.spec||T).free)) < 0.1 ? approachAccel :
        !s.dock && !s.picker && !s.jaws && s.act.h >= 0.18 && liftAccel < 0 ? releaseDecel : 2
    gravity.y += clamp(liftAccel, -bound, bound) * (1 - moving / s.mass.mass)
    gravity.applyAxisAngle(X, -s.tilt * DEG)
    // For a gripper, the previous solve resolves loads through the head
    // separately from loads on the two arms. Backrest loads bypass both.
    if (this.clamp) {
      for (const b of [this.left, this.right]) {
        b.force -= b.armN || 0
        b.armN = 0
      }
    }
    // While pressure builds the flow command includes oil compression.
    // Use the solved head reaction instead of accelerating the entire drum
    // at that rate. Rail contacts are added separately below.
    const head = this.clamp && p && s.gripTakeup ? s.gripHeadN * Math.cos(s.tilt * DEG) : null
    this.resolve(p, gravity, false, p ? s.arm?.head || 0 : 0, head, (s.spec||T).forks)
    if (this.clamp) {
      const k = 1 - Math.exp(-DT / 0.018)
      for (const side of ['left', 'right']) {
        const b = this[side], load = Math.max(0, s.arm?.[side] || 0)
        const moment = clamp(s.arm?.[side + 'Moment'] || 0, 0, load * L)
        // Filter force and moment together to preserve centre of pressure.
        b.rail = (b.rail || 0) * (1 - k) + k * load
        b.moment = (b.moment || 0) * (1 - k) + k * moment
        if (b.rail < 0.001) b.rail = b.moment = 0
        b.armN = b.rail
        b.armAt = b.armN ? b.moment / b.armN : 0
        b.at = b.force + b.armN > 0 ? (b.force * L + b.moment) / (b.force + b.armN) : L
        b.force += b.armN
        b.tip = drop(b, L)
        b.angle = -Math.atan(tangent(b, L))
      }
    }
    if (p?.settle) {
      const v = p.settle,
        a = Math.max(0, 1 - (s.clock + DT - v.time) / 0.16)
      if (a > 0) {
        const weight = a * a * (3 - 2 * a)
        this.origin.addScaledVector(new V().fromArray(v.delta), weight)
        this.deck.multiply(new Quaternion().slerp(new Quaternion().fromArray(v.rotation), weight))
      } else p.settle = null
    }
    return true
  }
  resolve(p, gravity, staticPose, reaction = 0, head = null, forks = T.forks) {
    const normal = clamp(gravity.y, 0, 1.7 * G)
    const total = head ?? Math.max(0, (p?.mass || 0) * normal + reaction)
    const scale = ((p?.cargoY || 0) + bearerDrop(p)) / Math.max(0.4 * G, normal)
    const az = p?.az || 0,
      cos = Math.cos(az),
      sin = Math.sin(az)
    const offset =
      (p?.dx || 0) + (p?.lateral || 0) * cos + (halfDepth(p) - (p?.depth || 0.6)) * sin - scale * gravity.x
    const share = clamp(0.5 + offset / (2 * (this.offset??B)), 0, 1)
    const min = Math.max(0.025, (p?.dz || 0) + 0.002)
    const limit = this.extended || isBlockPallet(p) ? Math.min(this.length, (p?.dz || 0) + 2 * insertionHalf(p)) : L
    const target =
      this.clamp && p?.kind === 'drum'
        ? L
        : p
          ? clamp(
              insertionHalf(p) + (p.depth - halfDepth(p)) * cos + (p.lateral || 0) * sin + (p.dz || 0) + scale * gravity.z,
              min,
              limit,
            )
          : this.depth
    if (staticPose || (!this.left.force && !this.right.force)) this.depth = target
    else this.depth += (target - this.depth) * (1 - Math.exp(-DT / 0.042))
    if (staticPose) {
      this.left.force = total * (1 - share)
      this.right.force = total * share
    } else {
      // Single vertical mode. The two tines act in parallel at the
      // resultant. The blade contribution approximates modal mass.
      const eff = (p?.mass || 0) + 0.24 * (0.625 * forks + (this.extended ? sleeve.mass : 0))
      const left = influence(this.left), right = influence(this.right)
      const u = this.depth
      const omega = Math.min(196, Math.sqrt(left === right ? 2 / (eff * left(u,u))
        : (1 / left(u,u) + 1 / right(u,u)) / eff))
      const coeff = coefficients(omega, p ? 0.36 : 0.58)
      follow(this.left, total * (1 - share), coeff)
      follow(this.right, total * share, coeff)
    }
    this.pose(p, min)
  }
  pose(p, min = 0.025) {
    const l = this.left,
      r = this.right,
      total = l.force + r.force
    const end = this.length,
      limit = this.extended || isBlockPallet(p) ? Math.min(end, (p?.dz || 0) + 2 * insertionHalf(p)) : end
    const a = this.depth,
      w = total ? r.force / total : 0.5,
      v = 1 - w
    let slope = 0,
      split = 0
    if (total > 1e-7) {
      // A retained rigid deck touches the two concave blades at a common
      // tangent. Shift the two lines of pressure fore/aft to match slopes
      // while preserving their combined longitudinal moment. At an end
      // stop the other (interior) contact fixes the tangent.
      const left = influence(l), right = influence(r)
      const gradient = (b, x) => b.force * (b === l ? left : right)(x, x, true) + restSlope(b,x)
      const residual = (d) => gradient(l, a - w * d) - gradient(r, a + v * d)
      let lo = Math.max(w ? (a - limit) / w : -Infinity, v ? (min - a) / v : -Infinity)
      let hi = Math.min(w ? (a - min) / w : Infinity, v ? (limit - a) / v : Infinity)
      if (residual(lo) <= 0) split = lo
      else if (residual(hi) >= 0) split = hi
      else if (left !== right || l.plastic?.Y || r.plastic?.Y || Math.abs(l.force - r.force) > 1e-9) {
        // For a constant section the slope varies with F a².
        const fl = Math.sqrt(l.force),
          fr = Math.sqrt(r.force)
        split = (a * (fl - fr)) / (w * fl + v * fr)
        if (left !== right || l.plastic?.Y || r.plastic?.Y || a - w * split > taper || a + v * split > taper) {
          for (let j = 0; j < 22; j++) {
            const mid = (lo + hi) / 2
            if (residual(mid) > 0) lo = mid
            else hi = mid
          }
          split = (lo + hi) / 2
        }
      }
      l.at = clamp(a - w * split, min, limit)
      r.at = clamp(a + v * split, min, limit)
      const sl = gradient(l, l.at),
        sr = gradient(r, r.at)
      slope =
        l.at >= limit - 1e-9 || r.at >= limit - 1e-9
          ? Math.max(sl, sr)
          : l.at <= min + 1e-9 || r.at <= min + 1e-9
            ? Math.min(sl, sr)
            : (sl + sr) / 2
    } else l.at = r.at = a
    for (const b of [l, r]) {
      const last = bladeEnd(b)
      b.tip = drop(b, last)
      b.angle = -Math.atan(tangent(b, last))
    }
    const yl = l.at * slope - drop(l, l.at),
      yr = r.at * slope - drop(r, r.at)
    const bank = (yr - yl) / (2 * (this.offset??B))
    const pitch = -Math.atan(slope),
      roll = Math.atan(bank * Math.cos(pitch))
    this.slope = slope
    this.crossSlope = bank
    this.deck.setFromAxisAngle(X, pitch).multiply(new Quaternion().setFromAxisAngle(Z, roll))
    if (p?.az) this.deck.multiply(new Quaternion().setFromAxisAngle(new V(0, 1, 0), p.az))
    const x = p?.dx || 0,
      d = insertionHalf(p) + (p?.dz || 0)
    const wBlade = this.extended ? sleeve.width : T.forkWidth
    this.origin.set(x, (yl + yr) * 0.5 + bank * x - slope * d + (Math.abs(bank) * wBlade) / 2, -d)
    // The local deck datum is 16 mm above a side-entry support face.
    const step = bearerDrop(p)
    if (step) this.origin.add(new V(0, step, 0).applyQuaternion(this.deck))
    if (this.clamp && p?.kind === 'drum') {
      // Preserve the actual captured pose, including a small mismatch in tilt.
      // Keep the reference plane convention used by loadBase/loadCentre.
      if (p.gripRotation) this.deck.fromArray(p.gripRotation)
      else this.deck.setFromAxisAngle(new V(0, 1, 0), p.az || 0)
      this.origin
        .set(0, palletPocket, 0)
        .applyQuaternion(this.deck)
        .add(new V(x, -(p.gripHeight ?? 0.6), -drumReach - (p.dz || 0)))
    }
  }
}
export const tipLocal = (s, side) => {
  const b=side<0?s.flex.left:s.flex.right
  const last=bladeEnd(b)
  return new V(side*(s.flex.offset??B)+sideBend(b,last),-b.tip,-last+shortening(b,last))
}
export const pocketBase = (f) => new V(0, -palletPocket, 0).applyQuaternion(f.deck).add(f.origin)

// Height at which the lowest corner of a directly spawned load just
// touches a level surface. Apply both fork tilt and the loaded deck pose.
export function requiredLift(cfg) {
  const f = new ForkFlex(cfg, cfg.tilt, cfg.attachment),
    q = new Quaternion().setFromAxisAngle(X, cfg.tilt * DEG)
  const anchor = pocketBase(f).applyQuaternion(q)
  const deck = q.clone().multiply(f.deck)
  return (
    (cfg.kind === 'drum' ? (cfg.drumDiameter || 0.58) / 2 : halfWidth(cfg)) *
      Math.abs(X.clone().applyQuaternion(deck).y) +
    (cfg.kind === 'drum' ? (cfg.drumDiameter || 0.58) / 2 : halfDepth(cfg)) *
      Math.abs(Z.clone().applyQuaternion(deck).y) -
    anchor.y - (cfg.truck === '4250' ? 0 : heelRise(cfg.tilt * DEG))
  )
}
