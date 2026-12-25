// 7500 reach head. Dimensions below are in mm, with +F towards the tips.
// Geometry is built once. The 726 mm links, pins, trunnions and tracks
// follow the unloaded geometry of the CarriageLab 02.1 reconstruction.
// No finite-element iteration, per-frame scaling of the arms or
// side-shifting of the scissors. The stability/contact solver owns the heel.
import * as T from 'three'
import { activeStress, stressColour } from './strain.js'
import { box, cyl, mesh, group } from './art.js'
import { DEG, truck } from './spec.js'
import { mastLens, cameraGuard } from './reachCamera.js'
import { tiltPivot } from './inertia.js'
import { bakeTrim } from './trim.js'

const ink = 0x1a2129, paint = 0x313942, slate = 0x46505a, edge = 0x65707c
const steel = 0x83919b, bright = 0xc8d6df, gold = 0xc29b4e, black = 0x10151a
const blue = 0x1765ad, red = 0xb0192c, amber = 0xffb745
const sides = [-1, 1]
export const linkLength = Math.hypot(544, 481)

// Horizontal separation changes sign 33 mm into the 577 mm travel.
// Swapping the fixed and guided pins here would reverse the drive lug.
export function linkage(reachM, tiltDeg, p = {}) {
  const d = p.span = reachM * 1000 - 33
  const h = p.drop = Math.sqrt(linkLength * linkLength - d * d)
  p.angle = Math.atan2(d, h)
  p.lugF = 0.531 * d - 99 * h / linkLength
  p.lugY = -0.531 * h - 99 * d / linkLength
  const a = tiltDeg * DEG
  p.eyeF = 122 - 11 * Math.cos(a) + 476 * Math.sin(a)
  p.eyeY = -171 - 11 * Math.sin(a) - 476 * Math.cos(a)
  return p
}

const mm = 0.001
// Coordinate order in the construction helpers is lateral, elevation, forward.
// The part origin is at either its pin or the fork heel.
function block(g, colour, x, y, f, width, height, depth) {
  return box(g, colour, x * mm, y * mm, -f * mm, width * mm, height * mm, depth * mm)
}
// Spend the close-up geometry on the ram and the hose wrap. Small pipes
// and fasteners share lighter profiles, with the same radii and axes.
const pipe = new T.CylinderGeometry(1, 1, 1, 8)
const stud = new T.CylinderGeometry(1, 1, 1, 12)
function bearing(g, colour, x, y, f, r, length, axis = 'x') {
  const part = cyl(g, colour, x * mm, y * mm, -f * mm, r * mm, length * mm, axis)
  if (r <= 16) part.geometry = r <= 9 ? pipe : stud
  return part
}
function fastener(g, x, y, f, r, depth, colour = bright) {
  const geo = new T.CylinderGeometry(r * mm, r * mm, depth * mm, 6)
  geo.rotateZ(Math.PI / 2)
  mesh(g, geo, colour, x * mm, y * mm, -f * mm)
}
function plate(g, colour, x, width, points) {
  const path = new T.Shape(points.map(([f, y]) => new T.Vector2(f * mm, y * mm)))
  const chamfer = points.length>22
  const geo = new T.ExtrudeGeometry(path, { depth: (width-(chamfer?2:0))*mm,
    bevelEnabled:chamfer, bevelSegments:1, bevelSize:.0008, bevelThickness:.001 })
  if(chamfer) geo.translate(0,0,.001)
  geo.translate(0, 0, -width * mm / 2)
  geo.rotateY(Math.PI / 2)
  mesh(g, geo, colour, x * mm, 0, 0)
}
function arch(y, r, sign) {
  return Array.from({length: 11}, (_, i) => [
    sign * r * Math.cos(i * Math.PI / 10),
    y + sign * r * Math.sin(i * Math.PI / 10),
  ])
}

function arms(g, inner) {
  const L = linkLength, x = inner ? 177 : 214
  const outline = [
    ...arch(0, 36, 1), [-48, -0.23 * L], [-56, -0.46 * L], [-56, -0.54 * L], [-48, -0.77 * L],
    ...arch(-L, 36, -1), [48, -0.77 * L], [56, -0.54 * L], [56, -0.46 * L], [48, -0.23 * L],
  ]
  for (const k of sides) {
    plate(g, inner ? paint : slate, k * (x + 9.525), 19.05, outline)
    bearing(g, edge, k * (x + 21), -L / 2, 0, 36, 4)
    bearing(g, steel, k * (x + 20.6), 0, 0, 25, 3)
    if (inner) {
      bearing(g, steel, k * 194, 0, 0, 11.1, 36)
      bearing(g, edge, k * 204, 0, 0, 19, 4)
      bearing(g, edge, k * 170, -L, 0, 19, 20)
      bearing(g, steel, k * 163, -L, 0, 12, 74)
      fastener(g, k * 199, -L, 0, 9, 4)
      // Centre tube drive lug. Its pin rotates with the inner pair.
      plate(g, edge, k * 34, 20, [
        [15,-L/2+24], [-95,-0.531*L+29], [-119,-0.531*L+19],
        [-127,-0.531*L], [-113,-0.531*L-25], [-94,-0.531*L-29], [6,-L/2-27],
      ])
    } else {
      bearing(g, edge, k * 272, -L, 0, 19, 73)
      bearing(g, steel, k * 276, -L, 0, 12, 126)
      bearing(g, steel, k * 208, -L / 2, 0, 15, 62)
      bearing(g, steel, k * 241.5, -L / 2, 0, 27, 5)
      bearing(g, ink, k * 245, -L / 2, 0, 18, 2)
      fastener(g, k * 248, -L / 2, 0, 9, 4)
    }
  }
  if (inner) {
    bearing(g, paint, 0, -L/2, 0, 39, 354)
    // Two protected service lines along each inboard plate. Their route
    // is illustrative. Keep clear of the moving ram and torsion tube.
    for (const k of sides) {
      for (const f of [-11, 11]) {
        bearing(g, black, k * 167, -198, f, 5.8, 310, 'y')
        for (const y of [-55,-310]) bearing(g, steel, k * 167, y, f, 7.1, 24, 'y')
      }
      for (const y of [-98,-241]) block(g, edge, k * 164, y, 0, 24, 9, 38)
    }
  }
}

// Separate rolling pairs let the brass mark follow vertical travel.
function rollers(g, x) {
  for (const k of sides) {
    bearing(g, steel, k * x, 0, 0, 35, 27)
    bearing(g, ink, k * (x + 14), 0, 0, 26, 2)
    bearing(g, gold, k * (x + 15.5), 0, 22.5, 3, 1)
    bearing(g, edge, k * (x + 16), 0, 0, 14, 3)
  }
}
function guides(g, front) {
  const x = front ? 144 : 322.5, w = front ? 40 : 39
  const start = front ? -749 : -777, length = front ? 285.75 : 327.15
  for (const side of sides) {
    for (const k of sides) {
      block(g, ink, x * side, start + length / 2, k * 46.6, w, length + 32, 15)
      block(g, gold, x * side, start + length / 2, k * 37.1, w, length, 4)
    }
    if (front) {
      block(g, edge, 115 * side, -599, 5, 18, 374, 122)
      block(g, paint, 113 * side, -442, 75, 22, 652, 35)
    } else {
      block(g, paint, 352 * side, -372, -3, 20, 834, 126)
      for (const y of [-648, -450, -116, 9]) {
        bearing(g, ink, side * 364, y, -18, 16, 4)
        fastener(g, side * 369, y, -18, 8, 6)
      }
    }
  }
}
// Recessed lens and skid plate on the rear lifting frame. The front pin
// lies 774 mm above the level heel. The rear pin sits 227 mm behind it.
function mastCamera(g) {
  const x = mastLens.x / mm, y = mastLens.y / mm - 774, f = 227 - mastLens.z / mm
  const front = f + cameraGuard.recess / mm, w = cameraGuard.width / mm
  const depth = cameraGuard.depth / mm, h = cameraGuard.height / mm
  block(g, paint, x, y - h/2 + 2, front - depth/2, w, 4, depth)
  block(g, ink, x, y + 2, front - depth + 3, w, h - 4, 6)
  block(g, black, x, y, f - 19, 38, 26, 23)
  for (const k of sides) {
    block(g, paint, x + k * (w/4 + 10), y + 2, front - 6, w/2 - 20, h - 4, 12)
    block(g, slate, x + k * 78, y + 2, front - 21, 30, h - 4, 18)
    bearing(g, steel, x + k * 53, y, front, 4.5, 2, 'z')
    bearing(g, gold, x + k * 32, y - h/2, front - 14, 3, 1, 'y')
  }
  bearing(g, edge, x, y, f - 6, 12, 5, 'z')
  bearing(g, black, x, y, f - 2.5, 10, 3, 'z')
  bearing(g, 0x284d66, x, y, f - .5, 7, 1, 'z').name = 'Mast camera glass'
  bearing(g, 0x9cd2ee, x - 2, y + 3, f + .2, 1.3, .4, 'z')
}
function fixed(g) {
  mastCamera(g)
  guides(g, false)
  // The anchor is recessed between the mast rails.
  for (const k of sides) {
    // The visible bearing shoes join upper and lower rear ties down
    // each inner mast rail. Internal chain attachment and shims are omitted.
    block(g, ink, k * 246, -389, -113, 34, 753, 22)
    for (const y of [-86, -384, -681]) {
      block(g, edge, k * 246, y, -129, 36, 69, 14)
      block(g, ink, k * 246, y, -99, 24, 48, 9)
    }
    block(g, paint, k * 208, -15, -94, 286, 72, 34)
    block(g, ink, k * 68, -15, -141, 16, 72, 94)
    block(g, paint, k * 151, 0, -52, 34, 72, 104)
    bearing(g, paint, k * 151, 0, 0, 36, 34)
    bearing(g, bright, k * 173, 0, 0, 23, 8)
    block(g, ink, k * 349, -15, -96, 25, 72, 62)
    block(g, slate, k * 49, -20, -165, 22, 60, 69)
    bearing(g, slate, k * 49, -20, -185, 30, 22)
    fastener(g, k * 64, -20, -185, 11, 8)
    // These pads face the rear of the travelling sill when retracted.
    block(g, ink, k * 78, -771, -122, 32, 38, 12)
    block(g, slate, k * 214, -771, -122, 240, 45, 12)
    block(g, paint, k * 333, -771, -94, 34, 45, 78)
  }
  bearing(g, steel, 0, -20, -185, 12, 128)
}
// The short service loop stays on the travelling head. The illustrated
// route goes from the hard line to the upper port above the tilt trunnion.
// Each turn shares its edges with a dark seam and a narrow yellow stripe.
function tiltFeed(g) {
  const path = new T.CatmullRomCurve3([
    [-86,-535,56], [-85,-535,30], [-64,-525,-14],
    [-25,-533,-43], [-12,-561,-48], [-12,-586,-48],
  ].map(([x,y,f]) => new T.Vector3(x * mm,y * mm,-f * mm)))
  const turns = 12, sides = 8
  const { normals, binormals } = path.computeFrenetFrames(turns, false)
  const centres = path.getSpacedPoints(turns)
  const point = (t, a, radius) => {
    const i = Math.min(turns - 1, Math.floor(t)), u = t - i
    const mix = values => values[i].clone().lerp(values[i+1], u)
    return mix(centres).addScaledVector(mix(normals), -radius * mm * Math.cos(a))
      .addScaledVector(mix(binormals), radius * mm * Math.sin(a))
  }
  function strip(colour, start, end, r0, r1) {
    const points = [], index = []
    for (let i = -1; i < turns; i++) for (let j = 0; j <= sides; j++) {
      const v = j / sides, angle = v * 2 * Math.PI, k = points.length
      const along = offset => T.MathUtils.clamp(i + v + offset, 0, turns)
      points.push(point(along(start),angle,r0), point(along(end),angle,r1))
      if (j < sides) index.push(k,k+1,k+2, k+1,k+3,k+2)
    }
    const geo = new T.BufferGeometry().setFromPoints(points).setIndex(index)
    geo.computeVertexNormals()
    mesh(g, geo, colour, 0, 0, 0)
  }
  strip(0xb3a938, 0, .09, 8.7, 9)
  strip(0x242729, .09, .79, 9, 8.2)
  strip(black, .79, 1, 8.2, 8.7)
  bearing(g, steel, -86, -535, 58, 10.5, 20, 'z')
  bearing(g, steel, -12, -590, -48, 10, 15, 'y')
  bearing(g, gold, -12, -600, -48, 10, 5, 'y')
}
function travelling(g) {
  guides(g, true)
  tiltFeed(g)
  block(g, ink, 0, -130, 95, 508, 82, 14)
  // The transverse tie sits above the optical path between the shoes.
  block(g, edge, 0, -728, 7, 244, 16, 118)
  for (const k of sides) {
    bearing(g, black, 86*k, -430, 66, 6, 516, 'y')
    for (const y of [-184,-673]) bearing(g, steel, 86*k, y, 66, 8, 23, 'y')
    for (const y of [-250,-442,-571]) block(g, slate, 94*k, y, 67, 32, 10, 19)
  }
  for (const k of sides) {
    plate(g, paint, k * 249.5, 19, [
      [0,33],[37,33],[143,-136],[143,-185],[97,-198],[-29,-22],[-33,0],[-25,24],
    ])
    bearing(g, steel, k * 236, 0, 0, 11, 48)
    bearing(g, ink, k * 263, 0, 0, 24, 7)
    fastener(g, k * 269, 0, 0, 9, 5)
    bearing(g, edge, k * 264, -171, 122, 18, 62)
    bearing(g, bright, k * 298, -171, 122, 25, 6)
    fastener(g, k * 303, -171, 122, 7, 5, edge)
    block(g, black, k * 78, -775, -64.5, 32, 30, 27)
    block(g, ink, k * 86, -726, -14, 62, 89, 118)
    plate(g, paint, k * 64.5, 27, [
      [-82,-690], [-82,-645], [-75,-625], [-60,-613], [-40,-611], [36,-611],
      [56,-626], [59,-660], [42,-699],
    ])
    bearing(g, steel, k * 60, -647, -48, 15, 42)
    fastener(g, k * 83, -647, -48, 11, 5)
  }
}

function cradle(g) {
  // Origin at the bright cap. The two bearing tracks stay centred while
  // the fork bars move across the bronze liners.
  for (const k of sides) {
    plate(g, slate, k * 281, 24, [
      [27,6],[26,-480],[9,-511],[-30,-503],[-40,-387],
      [-30,2],[-21,23],[3,32],[22,23],
    ])
    block(g, gold, k * 201, -146, 59.5, 112, 40, 9)
    block(g, gold, k * 201, -185, 71, 112, 4, 22)
    block(g, steel, k * 112.5, -295, 7, 23, 210, 8)
    block(g, slate, k * 35.5, -468, 3, 21, 51, 36)
    bearing(g, slate, k * 35.5, -476, -11, 26, 21)
    fastener(g, k * 53.5, -476, -11, 9, 5, gold)
  }
  // Exposed end of the keeper beside the polished tilt rod.
  bearing(g, bright, -62, -476, -11, 3, 12)
  block(g, paint, 0, -138, 35.5, 596, 40, 39)
  block(g, paint, 0, -471.5, 35.5, 596, 53, 39)
  block(g, edge, 0, -194.5, 50, 584, 15, 68)
  block(g, steel, 0, -456, 29, 408, 60, 18)
  block(g, gold, 0, -468, 59.5, 532, 44, 9)
  // Opposed rods pass through this centred cylinder.
  bearing(g, ink, 0, -303, 42, 29, 284)
  for (const k of sides) {
    bearing(g, steel, k * 148, -303, 42, 30, 12)
    bearing(g, gold, k * 155, -303, 42, 16, 3)
  }
}

// Barrel and rod are rigid parts. Only the amount exposed changes.
function actuator(parent, name, tilt, body) {
  const barrel = body(parent, name + ' cylinder', g => {
    const back = tilt ? -64 : 34, end = tilt ? 60 : 252, radius = tilt ? 43 : 36
    bearing(g, paint, 0, 0, (back + end) / 2, radius, end - back, 'z')
    bearing(g, ink, 0, 0, back + 6.5, radius + 1, 15, 'z')
    bearing(g, slate, 0, 0, end + 9.5, radius + 2, 19, 'z')
    bearing(g, gold, 0, 0, end + 19.5, radius - 11, 2, 'z')
    if (tilt) {
      // A small clearance lets the port rock under the fixed coupling.
      bearing(g, edge, -12, 38, 0, 11, 12, 'y')
    } else {
      block(g, edge, 0, 0, 22, 44, 36, 32)
      bearing(g, edge, 0, 0, 0, 20, 44)
    }
  })
  const rod = body(parent, name + ' rod', g => {
    bearing(g, bright, 0, 0, tilt ? -84.5 : -146, tilt ? 19.05 : 14.2875, tilt ? 139 : 262, 'z')
    bearing(g, edge, 0, 0, 0, 23, tilt ? 46 : 42)
    bearing(g, bright, 0, 0, 0, 12, tilt ? 96 : 98)
    for (const k of sides) bearing(g, ink, k * (tilt ? 49 : 50), 0, 0, 15, 3)
  })
  const baseF = tilt ? -48 : -185, baseY = tilt ? -647 : -20
  barrel.position.set(0, baseY * mm, -baseF * mm)
  return (f, y) => {
    rod.position.set(0, y * mm, -f * mm)
    rod.rotation.x = barrel.rotation.x = Math.atan2(y - baseY, f - baseF)
  }
}

function slide(g) {
  // Coordinates in the existing fork frame. The 542 mm fork pitch is
  // intentional, so a 2.3.0 pallet or gripper can still be picked up.
  bearing(g, bright, 0, 300, -96, 9.525, 698)
  block(g, edge, 0, 426, -90, 804, 12, 32)
  block(g, edge, 0, 438, -104.5, 804, 12, 9)
  for (const k of sides) {
    const x = truck.forkOffset * 1000 * k
    // Upper and lower mounting hooks, clips and latch.
    for (const [y, h] of [[513.5, 27], [83.5, 19]])
      block(g, red, x, y, -67.5, 86, h, 47)
    block(g, red, x, 494, -82.5, 86, 12, 17)
    block(g, red, x, 98.5, -82.5, 70, 11, 17)
    block(g, edge, x, 533, -66, 38, 12, 22)
    block(g, steel, x, 545.5, -66, 14, 13, 14)
    fastener(g, x + 45.5 * k, 515, -65, 7, 5)
    // End tie, rod clevis and stop.
    block(g, ink, 354.5 * k, 286.5, -59, 21, 227, 30)
    block(g, ink, 354.5 * k, 410, -49, 21, 20, 10)
    block(g, edge, 344 * k, 300, -90.5, 20, 44, 33)
    bearing(g, ink, k * 356.5, 300, -96, 11, 5)
    fastener(g, k * 361.5, 300, -96, 8, 5)
    // Tuck the foot of the upright inside the inner baseleg face.
    block(g, ink, k * 426, 296.5, -49, 24, 247, 46)
    block(g, ink, k * 426, 460, -35, 24, 80, 18)
    block(g, ink, k * 435, 460, -58, 6, 80, 28)
    block(g, ink, k * 426, 680.5, -49, 24, 361, 46)
    for (const y of [201, 451, 818]) fastener(g, k * 441, y, -49, 10, 6)
    block(g, amber, k * 426, 580, -25, 16, 66, 2)
    block(g, ink, k * 426, 580, -23.6, 8, 45, 1)
  }
  block(g, ink, 0, 876.5, -38.5, 876, 31, 67)
  block(g, slate, 0, 634, -48, 828, 22, 46)
  for (let i = -4; i <= 4; ++i)
    block(g, paint, 84 * i, 753, -50, 14, 216, 30)
  // Only the blue pallet stop rides on the side-shifting fork slide.
  // Split the backing plate at its joint and show the fasteners below it.
  block(g, blue, 119, 58, -61, 174, 70, 26)
  block(g, 0x104680, 119, 58, -47, 174, 70, 2)
  block(g, blue, 119, 58, -39, 174, 70, 14)
  block(g, black, 119, 55, -21, 166, 58, 22)
  for (const x of [45, 119, 193]) {
    bearing(g, steel, x, 23, -57, 5, 5, 'y')
    bearing(g, bright, x, 88, -34, 4, 11, 'z')
  }
}

// Sample the same transverse stations as the reduced bar solver. Switching
// to the unlit palette keeps the legend independent of warehouse lighting.
export function barSurface(parent) {
  const display = new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false })
  const cold = new T.MeshStandardMaterial({ color: paint, metalness: 0.24, roughness: 0.54 })
  const bars = ['upper','lower'].map((key, i) => {
    const geo = new T.BoxGeometry(0.864, 0.080, 0.030, 32)
    const x = geo.attributes.position
    const colours = new T.BufferAttribute(new Float32Array(3 * x.count), 3)
    const station = Uint8Array.from({length: x.count}, (_, n) => Math.round(16 + x.getX(n) / 0.027))
    geo.setAttribute('color', colours.setUsage(T.DynamicDrawUsage))
    const m = mesh(parent, geo, cold, 0, i ? 0.133 : 0.46, 0.059)
    m.name = key + ' hook bar'
    return { key, m, colours, station }
  })
  const c = new T.Color()
  let last = null
  return field => {
    const revision = field ? field.revision : null
    if (revision === last) return
    last = revision
    for (const {key, m, colours, station} of bars) {
      m.material = field ? display : cold
      if (field) {
        const values = field[key]
        for (let n = 0; n < station.length; ++n) {
          c.setHex(stressColour(values[station[n]]))
          colours.setXYZ(n, c.r, c.g, c.b)
        }
        colours.needsUpdate = true
      }
    }
  }
}

// Build one render batch per rigid member. A supplied visitor can inspect
// individual fittings before merging (test/reachAssembly.test.js).
export function reachAssembly(chassis, head, finish = bakeTrim) {
  function body(parent, name, make) {
    const g = group(parent)
    g.name = name
    make(g)
    finish(g)
    return g
  }
  const root = group(chassis)
  root.name = 'Reach carriage'
  body(root, 'Rear carriage', fixed)
  const front = group(root)
  body(front, 'Travelling head', travelling)
  const inner = body(root, 'Inner arms', g => arms(g, true))
  const outer = body(front, 'Outer arms', g => arms(g, false))
  const movingRollers = body(front, 'Front rollers', g => rollers(g, 142.5))
  const rearRollers = body(root, 'Rear rollers', g => rollers(g, 323.5))
  const carrier = body(front, 'Tilt cradle', cradle)
  carrier.position.set(0, -0.171, -0.122)
  const reachRam = actuator(root, 'Reach', false, body)
  const tiltRam = actuator(front, 'Tilt', true, body)
  const guard = body(head, 'Fork slide', slide)
  const colour = barSurface(guard)
  const p = {}
  let prevReach, prevTilt
  function update(s) {
    // Reconstruct the rear datum from the physics-owned high pin. The
    // lateral slide, fork mesh and payload all inherit face(s) from head.
    const pin = tiltPivot(s)
    root.position.set(pin.x, pin.y + 0.171, pin.z + 0.122 + s.reach - 0.033)
    if (s.reach !== prevReach || s.tilt !== prevTilt) {
      linkage(s.reach, s.tilt, p)
      if (s.reach !== prevReach) {
        front.position.z = -p.span * mm
        inner.rotation.x = p.angle
        outer.rotation.x = -p.angle
        rearRollers.position.y = movingRollers.position.y = -p.drop * mm
        movingRollers.rotation.x = (p.drop - linkLength) / 35
        rearRollers.rotation.x = -movingRollers.rotation.x
        reachRam(p.lugF, p.lugY)
      }
      if (s.tilt !== prevTilt) {
        carrier.rotation.x = s.tilt * DEG
        tiltRam(p.eyeF, p.eyeY)
      }
      prevReach = s.reach
      prevTilt = s.tilt
    }
    colour(activeStress(s))
  }
  return { root, guard, update }
}

// Keep the steel wear surface and sleeves. Paint the 7500 heel and shank
// to match the side photographs. Cache both finishes across truck swaps.
export function forkFinish(tines) {
  const original = new WeakMap()
  const red = new T.Color(0xbb192d), c = new T.Color()
  let active, geometry
  return dock => {
    if (active === dock && tines[0].geometry === geometry) return
    active = dock
    geometry = tines[0].geometry
    for (const tine of tines) {
      const geo = tine.geometry
      const {position: pos, color: col} = geo.attributes
      let state = original.get(geo)
      if (!state) {
        const steel = col.array.slice(), painted = steel.slice()
        for (let n = 0; n < pos.count; ++n) {
          const z = pos.getZ(n)
          if (z < -0.0211) continue
          const amount = Math.min(1, (z + 0.022) / 0.018)
          c.fromBufferAttribute(col, n).lerp(red, amount * 0.93).toArray(painted, n * 3)
        }
        state = {steel, painted}
        original.set(geo, state)
      }
      col.array.set(dock ? state.steel : state.painted)
      col.needsUpdate = true
    }
  }
}
