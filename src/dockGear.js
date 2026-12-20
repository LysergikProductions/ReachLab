// 4250-C40TT undercarriage. Dimensions below in millimetres. Tyre envelopes,
// contact centres, steer and individual wheel rotations come from the solver.
// 4150/4250 spec sheet and 1193673 parts book §§3–4 establish the twin vertical
// AC drives, electric disc brakes, eight wheel bolts, hydraulic steering motor,
// chain anchors and independently journalled wheels. The casing contours,
// gearing, chain pitch, bearings and fasteners are reconstructed estimates.
import * as T from 'three'
import { box, cyl, group, mesh, pi, roundBox } from './art.js'
import { bakeTrim } from './trim.js'

const both = [-1, 1], tau = 2 * pi
const black = 0x10151b, iron = 0x30353b, steel = 0x6f7780, zinc = 0xb9bcc0
const paint = 0x22262c, shade = 0x191e24, brass = 0xac8756, orange = 0xeb9631
const metal = 'metal'
function named(parent, label, x = 0, y = 0, z = 0) {
  const g = group(parent, x, y, z)
  g.name = label
  return g
}
function finish(g) {
  bakeTrim(g)
  // Intermediate construction frames stay empty after static batching.
  for (const child of g.children.slice()) if (child.isGroup) g.remove(child)
  return g
}
function turn(g, color, section, axis = 'x', segments = 44, style = metal) {
  const geo = new T.LatheGeometry(section.map(p => new T.Vector2(...p)), segments)
  if (axis === 'x') geo.rotateZ(-pi / 2)
  return mesh(g, geo, color, 0, 0, 0, style)
}
function blank(g, c, x, y, z, radius, length, axis = 'y', n = 32) {
  const geo = new T.CylinderGeometry(radius, radius, length, n)
  if (axis === 'x') geo.rotateZ(pi / 2)
  if (axis === 'z') geo.rotateX(pi / 2)
  return mesh(g, geo, c, x, y, z, metal)
}
function bolt(g, x, y, z, r, direction = 1, axis = 'y') {
  const at = (d, radius, length, c, n) =>
    blank(g, c, x + (axis === 'x' ? d : 0) * direction, y + (axis === 'y' ? d : 0) * direction,
      z + (axis === 'z' ? d : 0) * direction, radius * r, length * r, axis, n)
  at(.11*r, 1.22, .24, steel, 16)
  at(.53*r, 1, .61, zinc, 6)
  at(.86*r, .43, .065, iron, 6)
}
function tube(g, c, points, r, n = 12) {
  const line = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)))
  return mesh(g, new T.TubeGeometry(line, n, r, 8, false), c, 0, 0, 0)
}
function pattern(g, shade, path, x, depth, bevel = 1) {
  // Side elevation drawn as z, y.
  const p = new T.ExtrudeGeometry(path, {depth: depth - 2 * bevel,
    bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 9})
  p.rotateY(-pi / 2)
  return mesh(g, p, shade, x + depth / 2 - bevel, 0, 0, metal)
}
function ring(g, c, ri, ro, y, h) {
  const a = y - h/2, b = y + h/2, d = Math.min(1, h / 4)
  turn(g, c, [[ri,a+d],[ri+d,a],[ro-d,a],[ro,a+d],[ro,b-d],
    [ro-d,b],[ri+d,b],[ri,b-d],[ri,a+d]], 'y', 80)
}

// A rolled steel press band surrounds the dished wheel. Relief holes go
// through the web, leaving the hub and axle behind them visible on approach.
function tractionHub(g, half, band) {
  const a = half - 2
  turn(g, paint, [[129,-a+3],[132,-a],[band-1,-a],[band,-a+1],[band,a-1],
    [band-1,a],[132,a],[129,a-3],[129,-a+3]], 'x', 64)
  turn(g, iron, [[116,17],[127,9],[129,9],[129,82],[127,80],[125,67],
    [123,61],[118,57],[116,55],[116,17]], 'x', 56)
  turn(g, paint, [[102,-40],[119,-66],[128,-78],[129,-78],[129,12],[116,19],
    [101,19],[101,-39],[102,-40]], 'x', 56)
  const web = new T.Shape()
  web.absarc(0, 0, 117, 0, tau)
  for (const sign of both) {
    const hole = new T.Path()
    hole.absarc(sign * 87, 0, 15.5, 0, tau, true)
    web.holes.push(hole)
  }
  pattern(g, shade, web, 36, 34, 1.3)
  turn(g, black, [[0,-31],[87,-31],[100,-18],[100,17],[94,19],[0,19]])
  turn(g, paint, [[0,53],[59,53],[55,57],[45,58],[25,58],[23,60],[0,60]])
  turn(g, iron, [[0,60],[22,60],[21,63],[19,64],[0,64]])
  blank(g, steel, 65, 0, 0, 10, 2, 'x', 6)
  blank(g, black, 66.4, 0, 0, 6, 1, 'x', 6)
  for (let i = 0; i < 8; i++) {
    const angle = (i + .5) * pi / 4, y = 87 * Math.cos(angle), z = 87 * Math.sin(angle)
    blank(g, black, 54, y, z, 16.5, 2, 'x', 20)
    blank(g, steel, 56, y, z, 14.4, 2.2, 'x', 18)
    blank(g, zinc, 63.2, y, z, 12.6, 12.4, 'x', 6)
    blank(g, steel, 71.3, y, z, 7.5, 4.2, 'x', 14)
    blank(g, zinc, 73.7, y, z, 6.3, 1, 'x', 14)
  }
  // A narrow band of bare steel remains visible at the rolled lip.
  turn(g, steel, [[140,a+.1],[138,a+.1]], 'x', 64)
}
function steerHub(g, half, band) {
  // Cup pockets face opposite ends of the independently rolling rear hubs.
  const h = half - 1.5
  turn(g, iron, [[26,-h+5],[31,-h],[41,-h],[48,-h+8],[72,-h+8],
    [75,-h],[band,-h],[band,h],[76,h],[72,h-8],[48,h-8],[42,h],
    [32,h],[26,h-6],[26,-h+5]], 'x', 52)
  for (const i of both) {
    const b = group(g)
    b.scale.x = i
    turn(b, steel, [[22,h-16],[26,h-16],[26,h-7],[32,h-2],[32,h],[22,h],[22,h-16]])
    turn(b, black, [[22,h],[33,h],[33,h+1.2],[22,h+1.2],[22,h]])
    turn(b, zinc, [[80,h+.1],[78,h+.1]], 'x', 52)
  }
}
function wheel(parent, w, i) {
  const drive = i < 2, side = Math.sign(w.axleX)
  const r = 1000 * w.radius, a = 500 * w.width
  const label = (side < 0 ? 'Left' : 'Right') + (drive ? ' drive' : ' steer')
  const roll = named(parent, label + ' • wheel rotation', w.axleX * 1000, r, drive ? 1000 * w.z : 0)
  const g = group(roll)
  g.scale.x = side
  const band = drive ? 142.875 : 82.55
  if (drive) tractionHub(g, a, band)
  else steerHub(g, a, band)
  // Two marks on the rim and sidewall form a slip witness.
  box(g, orange, a - 1, band - 4, 0, drive ? 2.1 : 1.1, 6, 3)
  box(g, 0xeee2c8, a - .31, band + 6.9, 0, .6, 2.1, 3)
  finish(roll)
  const dry = new T.Color(drive ? 0x777979 : 0x33363a)
  const wet = dry.clone().multiplyScalar(.29)
  const rubber = new T.MeshStandardMaterial({color: dry, roughness: .89})
  const d = drive ? 13 : 8
  const edge = [[band,-a+2],[band+2,-a],[band+5,-a],[band+6,-a+.6],[band+8,-a+.6],
    [band+9,-a],[r-d-5,-a],[r-d-4,-a+.7],[r-d-3,-a+.7],[r-d-2,-a],
    [r-d,-a],[r-.54*d,-a+.09*d],[r-.22*d,-a+.33*d],[r-1,-a+.65*d],
    [r,-a+d]]
  // Smooth industrial cushion tread with two mould rings on each *sidewall*.
  const profile = [...edge, ...edge.slice().reverse().map(([r, x]) => [r, -x]), edge[0]]
  const tyre = turn(roll, rubber, profile, 'x', drive ? 72 : 56)
  tyre.name = label + ' • press-on tyre'
  return {roll, rubber, tyre, dry, wet}
}

function driveHousing(g) {
  // Shared trunnion/axle casting. The forward pad abuts the two mast ears.
  roundBox(g, iron, 315, 240, -1309, 84, 148, 88, 7, metal)
  const cover = new T.Shape()
  cover.moveTo(-1350,157)
  cover.lineTo(-1350,247)
  cover.quadraticCurveTo(-1347,306,-1292,321)
  cover.lineTo(-1165,339)
  cover.bezierCurveTo(-1080,336,-1077,298,-1077,239)
  cover.lineTo(-1077,204)
  cover.quadraticCurveTo(-1080,143,-1141,124)
  cover.lineTo(-1245,106)
  cover.bezierCurveTo(-1294,98,-1347,113,-1350,157)
  pattern(g, iron, cover, 219, 165, 3)
  pattern(g, black, cover, 135, 3, .8)
  pattern(g, paint, cover, 128, 11, 1.6)
  for (const [z,y] of [[-1328,166],[-1325,259],[-1286,301],[-1218,312],[-1130,309],
    [-1096,269],[-1096,188],[-1150,145],[-1238,128],[-1291,133]]) bolt(g,122,y,z,8,-1,'x')
  for (const [y,z,r] of [[207,-1262,58],[229,-1157,44]]) {
    blank(g, iron, 117, y, z, r, 11, 'x')
    blank(g, steel, 110, y, z, r - 6, 4, 'x')
    blank(g, paint, 106, y, z, r - 10, 5, 'x')
    blank(g, zinc, 102, y, z, 12, 5, 'x', 6)
    blank(g, black, 99, y, z, 6, 2, 'x', 6)
  }
  // Stub passes through the inboard shoulder, leaving the rotor independent.
  const hub = group(g, 0, 206.375, -1349)
  turn(hub, paint, [[0,357],[63,357],[64,364],[64,382],[60,391],[56,394],[0,394]])
  turn(hub, steel, [[0,394],[52,394],[52,399],[47,403],[0,403]])
  turn(hub, shade, [[0,403],[44,403],[44,410],[39,412],[0,412]])
  blank(hub, iron, 416, 0, 0, 32, 12, 'x')
  // Oil drain boss and underside bolt-on retainer.
  roundBox(g, paint, 217, 107, -1256, 142, 17, 92, 7, metal)
  for (const x of [164,269]) for (const z of [-1286,-1225]) bolt(g,x,98,z,8,-1)
  blank(g, steel, 216, 95, -1256, 20, 7)
  blank(g, zinc, 216, 87, -1256, 14, 9, 'y', 6)
  blank(g, black, 216, 82, -1256, 7, 2, 'y', 6)
  // The six-bolt foot joins the fixed housing to the transverse frame.
  roundBox(g, shade, 216, 211, -1081, 208, 167, 20, 8, metal)
  for (const x of [126,306]) for (const y of [149,210,270]) bolt(g,x,y,-1091,9,-1,'z')
}
function motor(g) {
  // Vertical AC traction motor with circumferential ventilation slots,
  // lower coupling flange, external terminals and spring-applied brake.
  const m = group(g, 206, 0, -1165)
  turn(m, paint, [[0,301],[84,301],[92,313],[93,327],[92,335],[90,339],
    [90,355],[87,358],[81,358],[81,380],[77,384],[77,540],[81,548],
    [81,560],[75,567],[70,570],[0,570]], 'y', 44)
  for (const [y, r, h, c] of [[342,92,3,steel],[350,93,8,iron],[377,84,6,iron],
    [386,79,3,steel],[534,79,3,steel],[547,84,6,iron],[568,73,5,steel]]) blank(m,c,0,y,0,r,h)
  for (let j=0;j<28;j++) {
    const p = group(m)
    p.rotation.y = j*tau/28
    box(p, iron, 0, 460, 78.6, 5, 141, 6.7, metal)
    box(p, black, 0, 365, 81, 10, 12, 2)
    box(p, black, 0, 556, 81, 10, 8, 2)
    if (j % 7 === 0) {
      cyl(p, steel, 0, 458, 86, 4, 206, 'y', metal)
      bolt(p, 0, 353, 86, 6)
      blank(p, paint, 0, 554, 85, 8, 12)
      bolt(p, 0, 560, 85, 6)
    }
  }
  // The brake rotor is a separate group below. Its friction surfaces run
  // between the adaptor plate and armature inside three spacer columns.
  blank(m, iron, 0, 578, 0, 73, 15)
  blank(m, steel, 0, 588, 0, 65, 5)
  blank(m, steel, 0, 603, 0, 65, 5)
  blank(m, shade, 0, 628, 0, 71, 45)
  blank(m, iron, 0, 654, 0, 68, 8)
  blank(m, paint, 0, 664, 0, 33, 12)
  blank(m, zinc, 0, 671, 0, 16, 4)
  blank(m, iron, 0, 675, 0, 12, 6, 'y', 6)
  for (let j = 0; j < 6; j++) {
    const p = group(m)
    p.rotation.y = j * pi / 3
    blank(p, black, 0, 658, 47, 10, 3)
    if (!(j % 2)) {
      blank(p, steel, 0, 596, 66, 4, 24)
      bolt(p, 0, 659.5, 47, 6)
    } else blank(p, steel, 0, 660, 47, 6, 2)
  }
  const plugs = group(m)
  plugs.rotation.y = -pi / 2
  roundBox(plugs, black, 0, 519, 79, 69, 62, 20, 6)
  for (const j of [-1,0,1]) {
    const x = j * 20
    blank(plugs, brass, x, 535, 91, 6, 6, 'z', 6)
    tube(plugs, j ? black : 0x803029, [[x,535,91],[x,502,92],[x,447,91],[x,393,91],[x,373,78]], 4.1)
  }
  for (const y of [433,477]) roundBox(plugs, steel, 0, y, 94, 54, 6, 5, 2, metal)
}
function frontGear(front) {
  return both.map(side => {
    const unit = named(front, (side < 0 ? 'Left' : 'Right') + ' AC traction unit')
    const frame = group(unit)
    frame.scale.x = side
    driveHousing(frame)
    motor(frame)
    finish(unit)
    const disc = named(unit, 'Friction disc and motor shaft', side * 206, 0, -1165)
    blank(disc, steel, 0, 595.5, 0, 58, 8, 'y', 44)
    blank(disc, black, 0, 595.5, 0, 59, 3, 'y', 44)
    box(disc, brass, 0, 595.5, 58.5, 4, 4, 2, metal)
    return finish(disc)
  })
}

// Open-ended roller chain. The two adjusters take up ten virtual pitches
// centred on the back of the steering plate. The remaining 116 links run
// around the hydraulic motor. Use the chord radius at each wrap and solve
// for a motor centre that keeps both anchor pins seated at every angle.
const pitch = 9.525, equivalent = 112, teeth = 20, steps = 126, gap = 5, chainY = 229
const R = pitch / (2 * Math.sin(pi / equivalent)), r = pitch / (2 * Math.sin(pi / teeth))
const driveSpan = pitch * equivalent / tau, motorSpan = pitch * teeth / tau
function chainLayout() {
  let lo = 225, hi = 269
  for (let j = 0; j < 54; j++) {
    const d = (lo + hi) / 2, theta = Math.acos((r - R) / d)
    const delta = Math.sqrt(d*d - (R-r)**2)
    const len = driveSpan * theta + delta + motorSpan * (pi - theta)
    if (len < steps * pitch / 2) lo = d
    else hi = d
  }
  const theta = Math.acos((r - R) / hi)
  return {d: hi, theta, A: theta * driveSpan, L: Math.sqrt(hi**2 - (R-r)**2)}
}
const route = chainLayout()
function roller(p, i, angle) {
  const {d, theta, A, L} = route
  let u = i * pitch + angle * driveSpan
  // The ends stay on the steering plate at full lock. They can cross the
  // rear centre line, so mirror on the motor instead of wrapping at zero.
  const side = u > steps * pitch / 2 ? -1 : 1
  if (side < 0) u = steps * pitch - u
  if (u <= A) {
    const t = u / driveSpan
    p.set(side * R * Math.sin(t), chainY, R * Math.cos(t))
  } else if (u <= A + L) {
    const sn = Math.sin(theta), c = Math.cos(theta)
    p.set(side * (R * sn + (u - A) * c), chainY, R * c - (u - A) * sn)
  } else {
    const t = theta + (u - A - L) / motorSpan
    p.set(side * r * Math.sin(t), chainY, r * Math.cos(t) - d)
  }
  return p
}

function chainLinks(parent) {
  // Two draw calls for all the moving plates, pins and rollers. The final
  // pin is in the clevis. The link meshes themselves never change length.
  const count = steps - 2 * gap
  const sets = [false, true].map(outer => {
    const proto = new T.Group()
    const plate = new T.Shape()
    plate.moveTo(0, -3.9)
    plate.lineTo(pitch/2, -3.15)
    plate.lineTo(pitch, -3.9)
    plate.absarc(pitch, 0, 3.9, -pi/2, pi/2)
    plate.lineTo(pitch/2, 3.15)
    plate.lineTo(0, 3.9)
    plate.absarc(0, 0, 3.9, pi/2, 1.5*pi)
    const geo = new T.ExtrudeGeometry(plate, {depth: 1.16, bevelEnabled: false, curveSegments: 3})
    geo.rotateX(pi/2)
    for (const side of both) mesh(proto, geo, outer ? 0x777e85 : 0x42494e,
      0, side * (outer ? 4.79 : 3.42) + .58, 0, metal)
    blank(proto, shade, 0, 0, 0, 3.02, 5.56, 'y', 10)
    blank(proto, zinc, 0, 0, 0, 1.7, 11.8, 'y', 8)
    const src = finish(proto).children[0]
    const links = new T.InstancedMesh(src.geometry, src.material, count / 2)
    links.instanceMatrix.setUsage(T.DynamicDrawUsage)
    links.boundingSphere = new T.Sphere(new T.Vector3(0, chainY, -50), 241)
    links.castShadow = links.receiveShadow = true
    links.name = outer ? 'Outer steering links' : 'Inner steering links'
    parent.add(links)
    return links
  })
  const a = new T.Vector3(), b = new T.Vector3(), M = new T.Matrix4()
  return angle => {
    roller(a, gap, angle)
    for (let i = 0; i < count; ++i) {
      roller(b, gap + i + 1, angle)
      M.makeRotationY(Math.atan2(a.z - b.z, b.x - a.x)).setPosition(a)
      sets[i % 2].setMatrixAt(i >> 1, M)
      a.copy(b)
    }
    for (const m of sets) m.instanceMatrix.needsUpdate = true
  }
}

function tensioner(g, hand) {
  const a = group(g)
  a.rotation.y = hand * gap * tau / equivalent
  const pin = group(a, 0, chainY, R)
  pin.scale.x = -hand
  // Each threaded end is tangent to the chain where it joins the clevis.
  for (const side of both) {
    const y = side * (hand > 0 ? 4.8 : 3.42)
    blank(pin, steel, 0, y, 0, 4.2, 1.2, 'y', 12)
    box(pin, steel, 4.8, y, 0, 9.6, 1.2, 7.6, metal)
  }
  if (hand < 0) {
    blank(pin, shade, 0, 0, 0, 3, 5.56, 'y', 10)
    blank(pin, zinc, 0, 0, 0, 1.7, 11.8, 'y', 8)
  }
  blank(pin, steel, 11.5, 0, 0, 5.7, 6, 'x')
  blank(pin, zinc, 28.5, 0, 0, 3.5, 29, 'x')
  roundBox(pin, iron, 25.5, .1, -4, 10, 15, 18, 1.2, metal)
  for (const x of [18, 33.2]) blank(pin, brass, x, 0, 0, 6.5, 5, 'x', 6)
  for (let j = 0; j < 5; ++j) blank(pin, steel, 37 + j * 1.2, 0, 0, 3.8, .62, 'x')
}

function swivelFork(g) {
  // The hollow race straddles the crown. At axle height the 254 mm tyres
  // use nearly all the available radius. Raising the annulus above 220 mm
  // clears their rounded shoulders while keeping the operator deck low.
  ring(g, iron, 160, R - 4.55, 229, 16)
  ring(g, paint, 149, 174, 240, 6)
  ring(g, steel, 148, 165, 244.5, 3)
  // A moving target under the chain passes the centre proximity pickup.
  roundBox(g, steel, 0, 219.5, -168, 25, 3, 15, 1, metal)
  roundBox(g, steel, 0, 212, -174, 25, 13, 3, 1, metal)
  blank(g, steel, 0, 127, 0, 22, 306, 'x')
  blank(g, paint, 0, 127, 0, 31, 12, 'x')
  for (const side of both) {
    const p = group(g)
    p.scale.x = side
    const cheek = new T.Shape()
    cheek.moveTo(-32, 127)
    cheek.bezierCurveTo(-32, 84, 32, 84, 32, 127)
    cheek.lineTo(48, 221)
    cheek.quadraticCurveTo(48, 230, 41, 238)
    cheek.lineTo(-41, 238)
    cheek.quadraticCurveTo(-48, 230, -48, 221)
    cheek.closePath()
    pattern(p, iron, cheek, 144.5, 13, 1.4)
    roundBox(p, paint, 150, 230, 0, 18, 16, 83, 3, metal)
    for (const z of [-27, 27]) {
      roundBox(p, paint, 153, 202, z, 6, 42, 8, 2, metal)
      bolt(p, 158.8, 228, z, 4.1, 1, 'x')
    }
    blank(p, black, 153, 127, 0, 29, 5, 'x')
    blank(p, steel, 156, 127, 0, 25, 3, 'x')
    blank(p, iron, 163, 127, 0, 21, 11, 'x', 6)
    blank(p, steel, 170, 127, 0, 13, 4, 'x', 20)
    blank(p, black, 172.3, 127, 0, 6, 1, 'x', 6)
    blank(p, brass, 154, 165, 0, 6, 5, 'x', 6)
    blank(p, zinc, 159, 165, 0, 3.5, 5, 'x', 10)
    tensioner(g, side)
  }
}
function motorSprocket(g) {
  const s = named(g, 'Hydraulic steering pinion', 0, chainY, -route.d)
  const profile = new T.Shape()
  const step = tau / teeth
  for (let j = 0; j < teeth; j++) {
    for (const [delta, radius] of [[0, r - 3.50],[.18,r-3.18],[.27,r-2.49],[.34,r-1.38],[.39,r+1.96],
      [.61,r+1.96],[.66,r-1.38],[.73,r-2.49],[.82,r-3.18]]) {
      const v = (j+delta) * step, x = radius * Math.sin(v), z = radius * Math.cos(v)
      if (!j && !delta) profile.moveTo(x,z)
      else profile.lineTo(x,z)
    }
  }
  profile.closePath()
  const geo = new T.ExtrudeGeometry(profile, {depth: 4.7, bevelEnabled: false})
  geo.rotateX(pi/2)
  mesh(s, geo, steel, 0, 2.35, 0, metal)
  blank(s, iron, 0, -6, 0, 22, 9)
  blank(s, zinc, 0, 4, 0, 19, 4)
  blank(s, shade, 0, 8, 0, 12, 4, 'y', 6)
  box(s, brass, 0, 6.3, 15, 2, .7, 6, metal)
  return finish(s)
}
function steerMount(g) {
  // Fixed outer hub, mounting rail and hydraulic motor carried in the
  // forward keyhole of the chassis. Keep every screw clear of the chain.
  ring(g, black, 146, 167, 247.5, 3)
  ring(g, steel, 144, 175, 251, 4)
  ring(g, paint, 143, 186, 256.5, 7)
  for (let j = 0; j < 12; j++) {
    if (j === 6) continue
    const angle = j*pi/6
    bolt(g, 180*Math.sin(angle), 253, 180*Math.cos(angle), 4.8, -1)
  }
  const m = group(g, 0, 0, -route.d)
  roundBox(m, iron, 0, 252, 0, 200, 16, 121, 6, metal)
  for (const side of both) {
    // Outboard spacers clear both chain runs on their way to the pinion.
    for (const z of [-33,20]) {
      blank(m, steel, side*85, 224, z, 9.5, 41)
      blank(m, iron, side*85, 223.5, z, 10, 33)
      bolt(m, side*85, 186.5, z, 8,-1)
    }
  }
  blank(m, steel, 0, 212, 0, 13, 18)
  blank(m, black, 0, 203, 0, 26, 9)
  roundBox(m, iron, 0, 195, 0, 196, 17, 94, 8, metal)
  // Frame-mounted proximity sensor aligned with the rotating plate flag.
  roundBox(m, iron, 0, 202, 43, 27, 24, 8, 2, metal)
  blank(m, brass, 0, 212, 49, 7.5, 6, 'z', 6)
  blank(m, steel, 0, 212, 56, 5, 14, 'z')
  blank(m, orange, 0, 212, 63, 4.75, 1, 'z')
  tube(m, black, [[0,212,39],[18,211,36],[49,217,36],[72,213,9],[95,210,-35],
    [93,174,-55],[84,157,-61]], 2.8, 25)
  for (const side of both) for (const z of [-31,31]) bolt(m, side*52,186.5,z,6,-1)
  turn(m, iron, [[0,104],[37,104],[44,109],[44,120],[42,123],[42,181],[46,184],
    [46,187],[0,187]], 'y')
  blank(m, black, 0, 123, 0, 43, 3)
  blank(m, steel, 0, 127, 0, 43, 3)
  blank(m, paint, 0, 181, 0, 44, 9)
  for (let j=0;j<5;j++) {
    const a = tau * j / 5
    bolt(m, 30*Math.cos(a), 104, 30*Math.sin(a), 4, -1)
  }
  for (const side of both) {
    const p = group(m)
    p.scale.x = side
    blank(p, steel, 47, 153, 0, 12, 16, 'x', 6)
    blank(p, brass, 57, 153, 0, 10, 9, 'x', 6)
    blank(p, steel, 66, 153, 0, 9, 11, 'x')
    tube(p, black, [[71,153,0],[86,153,0],[95,144,-18],[94,140,-47],[86,151,-65]], 6)
    blank(p, steel, 76, 153, 0, 8.1, 10, 'x')
    roundBox(p, shade, 85, 152, -64, 33, 33, 11, 3, metal)
    roundBox(p, iron, 85, 172, -48, 27, 42, 24, 2, metal)
    bolt(p, 85, 172, -60, 4.5, -1, 'z')
    blank(p, steel, 85, 152, -58, 9, 4, 'z', 6)
    bolt(p, 85, 152, -69, 6, -1, 'z')
  }
}
export function dockGear(parent, s) {
  const rear = named(parent, 'Twin steer • hydraulic chain drive')
  const front = named(parent, 'Dual AC drives • independent brakes')
  rear.scale.setScalar(.001)
  front.scale.setScalar(.001)
  const discs = frontGear(front)
  const fixed = named(rear, 'Steering motor and fixed race')
  steerMount(fixed)
  finish(fixed)
  const steer = named(rear, 'Steering plate, yoke and common axle')
  swivelFork(steer)
  finish(steer)
  const sprocket = motorSprocket(rear)
  const links = chainLinks(rear)
  const wheels = s.wheels.map((w, i) => wheel(i < 2 ? front : steer, w, i))
  let lastAngle = NaN
  function update(state) {
    if (state.steer !== lastAngle) {
      lastAngle = state.steer
      steer.rotation.y = lastAngle
      sprocket.rotation.y = lastAngle * equivalent / teeth
      links(lastAngle)
    }
    for (let i = 0; i < wheels.length; ++i) {
      const w = state.wheels[i]
      const {roll, rubber, dry, wet} = wheels[i]
      roll.rotation.x = -w.spin
      rubber.color.lerpColors(dry, wet, w.wet)
      rubber.roughness = .89 - .63 * w.wet
      // Estimated helical/bevel reduction, opposite-handed on the two sides.
      if (i < 2) discs[i].rotation.y = w.spin * (i === 0 ? 15 : -15)
    }
  }
  update(s)
  return {rear, front, steer, wheels, update}
}
