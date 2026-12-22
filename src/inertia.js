import { fragmentMass } from './fragmentMass.js'
import { pinHeight, pinSetback } from './pivot.js'
import { halfDepth } from './palletDims.js'
import { gripperMass } from './freight.js'
import { sleeve } from './sleeves.js'
import { mastExtension } from './mast.js'
import { Vector3 as V, Matrix3, Quaternion } from 'three'
import { drop, sideBend, shortening, tangent, section as reachSection, dockSection, pocketBase } from './flex.js'
import { truck as T, DEG } from './spec.js'
export const up = new V(0, 1, 0),
  right = new V(1, 0, 0),
  forward = new V(0, 0, -1)
// For the 4250, represent the first bending mode as a small rotation
// about the trunnion centre. This keeps the carriage, rail bearings, load
// and cameras in the same frame. No shape change of the individual rails.
const lateralAxis = new V(0,0,1)
const arm = s => Math.max(.8, s.h + (s.picker ? .37 : -.24))
export function forkRot(s) {
  const a = s.tilt * DEG
  if ((!s.dock && !s.picker) || !(s.mastDX || s.mastDZ)) return new Quaternion().setFromAxisAngle(right,a)
  const h=arm(s)
  return new Quaternion().setFromAxisAngle(right,a+Math.atan2(s.mastDZ,h))
    .multiply(new Quaternion().setFromAxisAngle(lateralAxis,-Math.atan2(s.mastDX,h)))
}
// Derivative of the same rotation in chassis coordinates. Include the
// changing lever arm as the carriage slides during a residual oscillation.
export function mastOmega(s) {
  let pitch=s.act.tilt*DEG
  if((s.dock || s.picker) && (s.mastVX || s.mastVZ || s.mastDX || s.mastDZ)){
    const h=arm(s), a=s.tilt*DEG+Math.atan2(s.mastDZ,h), dh=h>.8?s.act.h:0
    pitch += (h*s.mastVZ-s.mastDZ*dh)/(h*h+s.mastDZ**2)
    const roll = (s.mastDX*dh-h*s.mastVX)/(h*h+s.mastDX**2)
    return new V(pitch,-roll*Math.sin(a),roll*Math.cos(a))
  }
  return pitch ? new V(pitch,0,0) : null
}
// The 4250 tilts the entire slide about a low trunnion. All mast dimensions
// are given in the upright chassis frame. h is travel along the slide.
export const pickerPivot = new V(0, 0, -.850)
export const onPickerMast=(v,q)=>v.sub(pickerPivot).applyQuaternion(q).add(pickerPivot)
export const dockPivot = new V(0, 0.24, -1.47)
// Outward-rounded extents of the three steel frames, including ties,
// roller brackets and fixed lines. The heel and backrest travel separately.
export const dockStages = [
  { name: 'Outer mast', kg: 300, factor: 0, z: -1.428, width: .680, depth: .188, base: .057 },
  { name: 'Middle mast', kg: 220, factor: 0.5, z: -1.451, width: .624, depth: .172, base: .063 },
  { name: 'Inner mast', kg: 180, factor: 1, z: -1.475, width: .510, depth: .202, base: .068 },
]
const railMass = dockStages.reduce((total, stage) => total + stage.kg, 0)
export const onDockMast = (s, point, q = forkRot(s)) =>
  point.sub(dockPivot).applyQuaternion(q).add(dockPivot)
// The reach head travels with the mast and reach cylinder. Only the
// hook bars, load backrest and forks follow the transverse slide. Both
// pin centres are fixed in the reach head, independent of that slide.
export const tiltPivot = (s) => s.picker ? pickerPivot.clone() : s.cfg?.truck === '4250' ? dockPivot.clone() :
  new V(s.mastDX || 0, s.h + pinHeight, -T.head - s.reach + pinSetback + (s.mastDZ || 0))
export const face = (s, q = forkRot(s)) => {
  if (s.picker) return onPickerMast(new V(0,s.h,-s.spec.head),q)
  if (s.cfg?.truck === '4250') return onDockMast(s, new V(s.shift, s.h, -s.spec.head), q)
  // Preserve exact upright coordinates. Use the same pivot for the
  // broad-phase hull, deck compliance, mass tensor and both cameras.
  if (!s.tilt) return new V(s.shift + (s.mastDX || 0), s.h, -T.head - s.reach + (s.mastDZ || 0))
  return new V(s.shift, -pinHeight, -pinSetback).applyQuaternion(q).add(tiltPivot(s))
}
// Truck-relative heel velocity. At any other point the relative velocity
// includes another omega x (point - heel), even for side contacts.
export function carriageVelocity(s) {
  const a = s.act, dock = s.cfg.truck === '4250'
  const v = (dock||s.picker) ? new V(a.shift, a.h, 0).applyQuaternion(forkRot(s)) :
    new V(a.shift + (s.mastVX || 0), a.h, -a.reach + (s.mastVZ || 0))
  const omega = mastOmega(s)
  if (omega) v.add(omega.cross(face(s).sub(tiltPivot(s))))
  return v
}
export const loadRot = (s) => forkRot(s).multiply(s.flex.deck)
export const loadBase = (s) => pocketBase(s.flex).applyQuaternion(forkRot(s)).add(face(s))
export const loadCentre = (s, p) =>
  new V(p.lateral, p.cargoY, halfDepth(p) - p.depth)
    .applyQuaternion(s.flex.deck)
    .add(s.flex.origin)
    .applyQuaternion(forkRot(s))
    .add(face(s))
export function massProps(s, prev = null, dt = 1) {
  const extra = mastExtension(s),
    q = forkRot(s),
    f = face(s, q),
    dock = s.cfg.truck === '4250',
    spec = (dock||s.picker) ? s.spec : T,
    p = s.load
  // The equipment specification gives shipping mass but not individual
  // component centroids. Each cuboid has an estimated radius of gyration.
  const parts = [],
    c = new V()
  let mass = 0
  function part(name, m, x, y, z, w, h, d, angle = 0, rotation = null) {
    const pos = new V(x, y, z)
    parts.push({ name, m, pos, w, h, d, angle, rotation })
    mass += m
    c.addScaledVector(pos, m)
  }
  function onFace(name, m, x, y, z, w, h, d, sag = 0) {
    const v = new V(x, y, z).applyQuaternion(q).add(f)
    part(name, m, v.x, v.y, v.z, w, h, d, s.tilt * DEG + sag,
      (dock||s.picker) ? (sag ? q.clone().multiply(new Quaternion().setFromAxisAngle(right, sag)) : q) : null)
  }
  const carriage = s.cfg.carriage
  if (s.picker) {
    // Distribute the published 3146 kg dry total. Component masses and
    // radii of gyration below are estimates. Driver, controls and canopy
    // share the carriage transform. Only the battery remains low.
    const rails=[410,310,248], legs=184
    part('Chassis', spec.mass-spec.driveUnit-legs-968-carriage-spec.forks,
      0,.51,-.192,1.016,1.12,.91)
    part('Drive unit',spec.driveUnit,0,.245,0,.32,.41,.31)
    for(const x of [-.660,.660])part('Baselegs',legs/2,x,.118,-1.167,.102,.15,1.074)
    rails.forEach((m,i)=>{
      const a=onPickerMast(new V(0,1.97+extra*i/2,-.837-i*.022),q)
      part(['Outer mast','Middle mast','Inner mast'][i],m,a.x,a.y,a.z,.95-.113*i,3.80,.22,0,q)
    })
    onFace('Carriage',carriage*.46,0,.054,.379,.991,.157,.724)
    onFace('Carriage',carriage*.36,0,.940,.656,.946,1.83,.193)
    onFace('Carriage',carriage*.18,0,2.085,.358,.991,.144,.769)
  } else if (dock) {
    // Estimated dry mass budget. The rear castings straddle the standing
    // compartment. Splitting them keeps their contribution to roll inertia.
    const cab = 185, frame = 640
    const ballast = spec.mass - 2 * spec.driveUnit - railMass -
      cab - frame - spec.forks - carriage
    part('Chassis', frame, 0, 0.4, -0.535, 1.03, 0.73, 1.37)
    for (const side of [-1, 1]) {
      part('Counterweight', ballast / 2, side * 0.373, 0.51, -0.043, 0.27, 0.66, 0.46)
      part('Drive unit ' + (side < 0 ? 'L' : 'R'), spec.driveUnit, side * spec.front,
        0.206375, -spec.wheelbase, 0.178, 0.36, 0.36)
    }
    part('Guard & cab', cab, 0, 1.62, -0.395, 0.99, 1.24, 1.02)
    for (const { name, kg, factor, z, width, depth, base } of dockStages) {
      const v = onDockMast(s, new V(0, (spec.collapsed + base) / 2 + extra * factor, z), q)
      part(name, kg, v.x, v.y, v.z, width, spec.collapsed - base, depth, s.tilt * DEG, q)
    }
    // A fixed sliding plate and a side-shifting fork carrier. Both rise
    // together and follow the mast inclination, without a reach mechanism.
    onFace('Carriage', carriage * 0.4, -s.shift, 0.31, 0.107, 0.66, 0.59, 0.06)
    onFace('Carriage', carriage * 0.6, 0, 0.405, 0.045, 0.9, 0.91, 0.09)
  } else {
    // Conserve shipping mass across alternative carriage readings. The
    // motor stays in the residual chassis. Only the final drive is split out.
    const remainder = T.mass - (195 + 165 + 365 + 247 + 198) - T.driveUnit - T.forks - carriage
    part('Chassis', remainder, 0, 0.48, -0.105, 1.05, 1.0, 0.9)
    part('Drive unit', T.driveUnit, -T.rear, 0.24, 0, 0.31, 0.36, 0.33)
    part('Guard & cab', 195, 0, 1.56, -0.235, 1.0, 1.73, 1)
    part('Baselegs', 165, 0, 0.08, -1.229, 1.28, 0.125, 0.95)
    part('Outer mast', 365, 0, 1.526, -0.832, 0.787, 3.15, 0.18)
    const mx = s.mastDX || 0, mz = s.mastDZ || 0
    part('Middle mast', 247, 0.45 * mx, 1.66 + extra * 0.5, -0.881 + 0.45 * mz, 0.7, 3.12, 0.14)
    part('Inner mast', 198, mx, 1.69 + extra, -0.932 + mz, 0.63, 3.12, 0.14)
    // Carriage incl. reach mechanism, excluding forks. Fractions and
    // dimensions are geometric estimates, not published part weights.
    const inner = carriage * 0.38,
      linkage = carriage * 0.34
    part('Carriage', inner, mx, s.h + 0.37, -1.025 + mz, 0.75, 0.77, 0.15)
    part('Carriage', linkage, mx, s.h + 0.376, -1.059 + mz - s.reach * 0.5, 0.56, 0.55, 0.1 + s.reach)
    onFace('Carriage', carriage - inner - linkage, 0, 0.345, 0.065, 0.77, 0.73, 0.115)
  }
  const section=(dock||s.picker)?dockSection:reachSection
  // Pair of 1067 mm class II forks. The tapered blades have a
  // longitudinal centroid behind mid-length. Shanks travel with the face.
  for (const side of [-1, 1]) {
    const x = spec.forkOffset * side,
      tine = spec.forks / 2,
      blade = side < 0 ? s.flex.left : s.flex.right
    const cut=blade.plastic?.fracture
    const lost=cut?.broken?fragmentMass(blade).core:0
    const length=lost?Math.min(section.length,cut.at):section.length
    const at=lost ? section.u*length/section.length : section.u
    onFace(
      'Forks',
      Math.max(0,tine * 0.625 - lost),
      x + sideBend(blade, at),
      section.y - drop(blade, at),
      -at + shortening(blade, at),
      spec.forkWidth,
      spec.blade,
      length,
      -Math.atan(tangent(blade, at)),
    )
    if(s.picker) onFace('Forks',tine*.375,x,-.019,.160,spec.forkWidth,spec.blade,.32)
    else onFace('Forks', tine * 0.375, x, 0.272, T.blade / 2, spec.forkWidth, 0.59, T.blade)
  }
  if (s.cfg.attachment === 'extensions') {
    for (const side of [-1, 1]) {
      const blade = side < 0 ? s.flex.left : s.flex.right
      const cut=blade.plastic?.fracture
      const length=cut?.broken?cut.at:sleeve.length
      const at=cut?.broken ? .701*length/sleeve.length:.701
      onFace(
        'Extensions',
        Math.max(0,sleeve.mass / 2 - (cut?.broken ? fragmentMass(blade).shell : 0)),
        side * spec.forkOffset + sideBend(blade, at),
        -0.026 - drop(blade, at),
        -at + shortening(blade, at),
        sleeve.width,
        sleeve.thickness,
        length,
        -Math.atan(tangent(blade, at)),
      )
    }
  } else if (s.cfg.attachment === 'clamp') {
    onFace('Gripper', gripperMass * 0.55, 0, -0.022, -0.591, 0.676, 0.07, 0.99)
    onFace('Gripper', gripperMass * 0.45, 0, 0.015, -1.27, 0.86, 0.1, 0.56)
  }
  if (s.picker) {
    part('Battery',s.cfg.battery,0,.570,-.521,.924,.784,.358)
    onFace('Operator',s.cfg.operator,0,1.045,.18,.397,1.735,.29)
  } else if (dock) {
    part('Battery', s.cfg.battery, 0, .6005, -.645, .978, .820, .533)
    part('Operator', s.cfg.operator, .205, 1.139, -.071, .30, 1.66, .39)
  } else {
    part('Battery', s.cfg.battery, 0, 0.477, -0.48, 0.98, 0.74, 0.46)
    part('Operator', s.cfg.operator, -0.115, 1.197, 0.017, 0.39, 1.66, 0.3)
  }
  if (p) {
    const lp = loadCentre(s, p)
    part(
      'Pallet',
      p.mass,
      lp.x,
      lp.y,
      lp.z,
      p.inertiaW || 0.98,
      p.inertiaH || 1.05,
      p.inertiaD || 1.2,
      0,
      loadRot(s),
    )
  }
  c.divideScalar(mass)
  let xx = 0,
    yy = 0,
    zz = 0,
    xy = 0,
    yz = 0,
    xz = 0
  const rel = new V()
  for (let i = 0; i < parts.length; i++) {
    const { m, pos, w, h, d, angle, rotation } = parts[i],
      r = pos.clone().sub(c),
      { x, y, z } = r
    const a = Math.cos(angle),
      b = Math.sin(angle)
    const ix = (m * (h * h + d * d)) / 12,
      iy = (m * (w * w + d * d)) / 12,
      iz = (m * (w * w + h * h)) / 12
    xx += m * (y * y + z * z)
    yy += m * (x * x + z * z)
    zz += m * (x * x + y * y)
    xy -= m * x * y
    xz -= m * x * z
    yz -= m * y * z
    if (rotation) {
      // Bending changes both pitch and roll of a supported load.
      const tensor = rotateTensor(new Matrix3().set(ix, 0, 0, 0, iy, 0, 0, 0, iz), rotation)
      const t = tensor.elements
      xx += t[0]
      yy += t[4]
      zz += t[8]
      xy += t[3]
      xz += t[6]
      yz += t[7]
      if (prev) {
        const delta = rotation.clone().multiply(prev.parts[i].rotation.clone().invert())
        rel.addScaledVector(new V(delta.x, delta.y, delta.z).applyMatrix3(tensor), 2 / dt)
      }
    } else {
      xx += ix
      yy += a * a * iy + b * b * iz
      zz += b * b * iy + a * a * iz
      yz += a * b * (iy - iz)
    }
    if (prev) {
      const dp = pos.clone().sub(prev.parts[i].pos)
      rel.addScaledVector(r.cross(dp), m / dt)
      if (!rotation) rel.x += (ix * (angle - prev.parts[i].angle)) / dt
    }
  }
  const I = new Matrix3().set(xx, xy, xz, xy, yy, yz, xz, yz, zz)
  return { c, mass, I, inv: I.clone().invert(), parts, rel }
}
export function rotateTensor(I, q) {
  const { x, y, z, w } = q
  const R = new Matrix3().set(
    1 - 2 * (y * y + z * z),
    2 * (x * y - w * z),
    2 * (x * z + w * y),
    2 * (x * y + w * z),
    1 - 2 * (x * x + z * z),
    2 * (y * z - w * x),
    2 * (x * z - w * y),
    2 * (y * z + w * x),
    1 - 2 * (x * x + y * y),
  )
  return R.clone().multiply(I).multiply(R.transpose())
}

// Aggregate the split fork and carriage parts for the interactive inspector.
// This is a read-only view of the same masses used to integrate the vehicle.
export function massGroups(mass) {
  const groups = new Map()
  for (const { name, m, pos } of mass.parts) {
    if (!groups.has(name)) groups.set(name, { name, m: 0, pos: new V() })
    const entry = groups.get(name)
    entry.pos.addScaledVector(pos, m)
    entry.m += m
  }
  for (const g of groups.values()) g.pos.divideScalar(g.m)
  return [...groups.values(), { name: 'Combined', m: mass.mass, pos: mass.c }]
}
