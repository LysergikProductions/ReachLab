// Extra collision detail for approaching *another* machine at floor level.
// The driven truck's chassis hulls omit tread patches (its tyre solver owns
// the floor contacts) and close off openings around the steering gear.
import { Quaternion, Vector3 as V } from 'three'
import { obb, truckBoxes } from './geometry.js'
import { right, up } from './inertia.js'

const sides = [-1, 1]

// The union of n diametric strips is a regular 2n-sided tyre. The flat
// at the road and the fore/aft and side extrema are at the actual tread,
// with at most 5.3 mm excess at a corner. Keep the two load rollers apart.
function tyres(s, out) {
  for (const [i, w] of s.wheels.entries()) {
    if(w.inactive)continue
    const tandem = w.count === 2
    const swivel = s.dock && i >= 2
    const angle = swivel ? s.steer : w.steer
    const turn = new Quaternion().setFromAxisAngle(up, angle)
    const yaw = s.q.clone().multiply(turn)
    const r = w.radius, n = r > .15 ? 8 : r > .08 ? 6 : 4
    const chord = 2 * r * Math.tan(Math.PI / (2 * n))
    for (const dz of tandem ? (s.picker?[-.089,.089]:[-.0665, .0665]) : [0]) {
      // The dockstocker turns the entire common rear axle about its pin.
      // On the reach truck the two rear steering heads turn in place.
      const centre = swivel ? new V(w.axleX, r, 0).applyQuaternion(turn)
        : new V(w.x, r, w.z + dz)
      for (let j = 0; j < n; j++) {
        const rot = new Quaternion().setFromAxisAngle(right, j * Math.PI / n).premultiply(yaw)
        const b = obb(s.world(centre), rot, w.width, 2 * r, chord, 'wheel')
        b.wheelIndex = i
        out.push(b)
      }
    }
  }
}

// Frame stations in mm, as in dockBody and dockGear. Leave the steering
// well open. The two narrow covers and the skid rails under the battery
// are the first surfaces a pair of low forks can bear against.
function dockFrame(box) {
  box(0, 1065, 260, 1115, -1045, 195)
  box(0, 1016, 1115, 1275, -755, -205)
  box(0, 1013, 413, 715, -1335, -1045)
  box(0, 1013, 715, 893, -1209, -1045)
  box(0, 1028, 69, 260, -1055, -335)
  box(0, 834, 65, 69, -912.5, -377.5)
  box(0, 784, 66.5, 69, -1030, -934)
  box(0, 718, 70.5, 260, 187, 195)
  for (const k of sides) {
    box(k * 352, 324, 69, 260, -335, 187)
    box(k * 275, 107, 64, 69, -335.5, 63.5)
    box(k * 325, 72, 60.5, 65, -867, -421)
    // Final drives sit inboard of the two front wheels.
    box(k * 216, 208, 98.5, 413, -1350, -1055)
    box(k * 216, 40, 81, 98.5, -1276, -1236)
  }
}

// Reach truck apron and step, battery crossmember, steering rocker and
// paired baselegs. Preserve the opening between the rear sill and
// concrete and the much smaller clearance under each battery runner.
function reachFrame(box) {
  box(0, 1082, 150, 1019, -686, 323)
  box(0, 654, 156, 285, 323, 338)
  box(0, 265, 139, 150, -93, 233)
  box(0, 1052, 64.5, 150, -679, -501)
  box(0, 993, 55.5, 64.5, -661.5, -516.5)
  for (let i = -2; i <= 2; ++i) box(i * 181, 41, 49.5, 55.5, -653, -525)
  box(0, 430, 87.5, 111, -287, -231)
  box(0, 50, 63, 87.5, -298, -248)
  for (const k of sides) {
    box(k * 536, 23, 65, 150, -553, -209.5)
    // Cast saddle, spar, then the two cheeks flanking the open roller
    // sockets. A solid rectangular leg here would bury the load wheels.
    const leg = (x, w, low, high, front, rear) => box(k * x, w, low, high, front, rear, k)
    leg(481.5, 155, 45, 267, -836, -570)
    leg(593, 137, 40, 128, -942, -798)
    leg(603.5, 140, 40, 128, -1340, -942)
    leg(603.5, 140, 20, 128, -1440, -1340)
    for (const side of sides) leg(603.5 + side * 63, 14, 14, 128, -1684, -1440)
    leg(603.5, 140, 42, 86, -1722, -1684)
  }
}

export function parkedShapes(s) {
  // Reuse live mast, guard, carriage, blade, attachment and freight poses
  // including all material-station metadata for the independent blades.
  if(s.picker){const out=truckBoxes(s); tyres(s,out); return out}
  const out = truckBoxes(s).filter(b => b.kind !== 'body' && b.kind !== 'leg')
  function box(x, width, bottom, top, front, back, side) {
    const pos = new V(x, (bottom + top) / 2, (front + back) / 2).multiplyScalar(.001)
    const b = obb(s.world(pos), s.q, width * .001, (top - bottom) * .001,
      (back - front) * .001, side ? 'leg' : 'body')
    if (side) b.legSide = side
    out.push(b)
  }
  if (s.dock) dockFrame(box)
  else reachFrame(box)
  tyres(s, out)
  return out
}
