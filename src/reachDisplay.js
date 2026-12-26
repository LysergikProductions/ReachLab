// 7500 accessory rail and shared 7500 / 4250 display. The outer silhouette,
// tile layout and rail mounting follow the 7500 Universal Stance photographs.
// Dimensions, bracket details and the simulated readouts are reconstructed.
import * as T from 'three'
import { group, mesh, roundBox, cyl, decal, texture, V } from './art.js'
import { bakeTrim } from './trim.js'
import { G, DEG, dockTruck } from './spec.js'

const black = 0x171b1e, paint = 0x282d31, steel = 0x5c6569, zinc = 0x989e9e
const lit = (map, transparent = false) => new T.MeshBasicMaterial({
  map, toneMapped: false, fog: false, transparent, depthWrite: !transparent,
})
function bolt(g, x, y, z, r = .005) {
  cyl(g, black, x, y, z, r * 1.5, .002, 'z')
  cyl(g, zinc, x, y, z + .0012, r, .0025, 'z', 'metal')
  const head = new T.CylinderGeometry(r * .55, r * .55, .0007, 6)
  mesh(g, head, paint, x, y, z + .0025).rotation.x = Math.PI / 2
}

function carrier(parent) {
  const g = group(parent)
  g.name = 'Display • cross rails, mounting foot and harness'
  // Two independent horizontal members terminate at the fixed cheeks on
  // the outer mast. The upper one has a slotted channel for accessories.
  for (const side of [-1, 1]) {
    const x = .397 * side
    roundBox(g, paint, x, 2.063, -.645, .044, .207, .069, .005)
    roundBox(g, black, x, 2.099, -.611, .058, .066, .052, .005)
    roundBox(g, black, x, 1.970, -.609, .051, .036, .055, .004)
    for (const y of [2.118, 2.080]) bolt(g, x, y, -.585)
    bolt(g, x, 1.970, -.5815)
  }
  roundBox(g, paint, 0, 2.098, -.615, .744, .059, .042, .003)
  for (const y of [2.101, 2.116])
    roundBox(g, steel, 0, y, -.5925, .743, .012, .004, .001, 'metal')
  roundBox(g, black, 0, 2.1085, -.594, .743, .0028, .001, .00035)
  roundBox(g, black, 0, 1.970, -.604, .754, .016, .027, .002)

  // The foot clamps to the lower member. Two ears carry a transverse
  // trunnion behind the bottom edge of the instrument.
  roundBox(g, paint, -.215, 1.982, -.570, .128, .010, .105, .002)
  roundBox(g, black, -.215, 1.966, -.586, .116, .028, .009, .002)
  for (const x of [-.259, -.171]) {
    bolt(g, x, 1.967, -.5815, .0042)
    roundBox(g, black, x, 1.998, -.551, .009, .032, .037, .004)
    cyl(g, steel, x, 2.009, -.550, .012, .011, 'x', 'metal')
  }
  cyl(g, black, -.215, 2.009, -.550, .008, .110, 'x')
  roundBox(g, paint, -.215, 2.026, -.550, .072, .046, .024, .008)
  // A service loop drops from the case, turns around the foot, then
  // runs along the top edge of the rail to the left upright.
  const lead = new T.CatmullRomCurve3([
    new V(-.284, 2.041, -.527), new V(-.291, 2.011, -.542),
    new V(-.305, 1.990, -.573), new V(-.325, 1.983, -.598),
    new V(-.373, 1.983, -.601), new V(-.389, 2.004, -.612),
  ])
  mesh(g, new T.TubeGeometry(lead, 26, .0047, 10), black, 0, 0, 0)
  for (const x of [-.353, -.334])
    roundBox(g, paint, x, 1.979, -.599, .005, .020, .021, .003)
  bakeTrim(g)
}

// A convex crown, shallow bow along the lower lip, and slightly flared
// sides. Use an actual aperture in the rolled front bezel so the glass
// is recessed. Dimensions in mm until the final geometry conversion.
function moulding(parent, colour, inset, back, front, radius, opening = false) {
  const a = 107 - inset, b = 58 - inset
  const path = new T.Shape()
  path.moveTo(-a + 12, b)
  path.quadraticCurveTo(0, b + 8, a - 12, b)
  path.quadraticCurveTo(a - 3, b, a - 2, b - 10)
  path.quadraticCurveTo(a + 5, 0, a - 2, -b + 12)
  path.quadraticCurveTo(a - 3, -b + 3, a - 12, -b + 1)
  path.quadraticCurveTo(0, -b - 11, -a + 12, -b + 1)
  path.quadraticCurveTo(-a + 3, -b + 3, -a + 2, -b + 12)
  path.quadraticCurveTo(-a - 5, 0, -a + 2, b - 10)
  path.quadraticCurveTo(-a + 3, b, -a + 12, b)
  path.closePath()
  if (opening) {
    const hole = new T.Path()
    hole.moveTo(-87, -44)
    hole.lineTo(87, -44)
    hole.quadraticCurveTo(92, -44, 92, -39)
    hole.lineTo(92, 46)
    hole.quadraticCurveTo(92, 51, 87, 51)
    hole.lineTo(-87, 51)
    hole.quadraticCurveTo(-92, 51, -92, 46)
    hole.lineTo(-92, -39)
    hole.quadraticCurveTo(-92, -44, -87, -44)
    hole.closePath()
    path.holes.push(hole)
  }
  const geo = new T.ExtrudeGeometry(path, {
    depth: front - back - 2 * radius, curveSegments: 7,
    bevelSize: radius, bevelThickness: radius, bevelSegments: 4,
  })
  geo.scale(.001, .001, .001)
  return mesh(parent, geo, colour, 0, 0, (back + radius) * .001)
}

function housing(g) {
  moulding(g, black, 6, -30, -6, 5)
  moulding(g, 0x454b4e, .8, -10, 1, 3)
  moulding(g, 0x191c1e, 1, .5, 4, 1)
  const polymer = new T.MeshStandardMaterial({ color: 0x81888a, metalness: .13, roughness: .43 })
  moulding(g, polymer, 0, 3.5, 22, 3.1, true)
  roundBox(g, 0x101315, 0, .0035, .011, .189, .098, .018, .004)
  // Fasteners and heat-dissipating ribs on the mast-facing shell.
  for (const x of [-.085, .085]) {
    for (const y of [-.043, .043]) {
      cyl(g, paint, x, y, -.0302, .004, .0016, 'z')
      cyl(g, black, x, y, -.031, .002, .0005, 'z')
    }
  }
  for (let i = -5; i <= 5; i++)
    roundBox(g, paint, i * .0115, .007, -.031, .005, .071, .004, .0016)
  // Flush emblem on the bottom of the moulding, separate from the LCD.
  const brand = texture(352, 58, c => {
    c.font = '900 47px Arial'
    c.textAlign = 'center'
    c.fillStyle = '#ecf0ec'
    c.fillText('REACHWORKS', 176, 47, 342)
  })
  decal(g, lit(brand, true), 0, -.051, .0222, .054, .0089)
  cyl(g, 0x464e50, .1005, 0, .022, .0041, .001, 'z')
  cyl(g, 0xc6ccc5, .1005, 0, .0227, .0025, .0007, 'z')
  bakeTrim(g)
}

const width = 768, height = 396
// Pixel bounds on the real instrument canvas, shared with the 3D camera glass.
export const previewWindow = Object.freeze({ x: 402, y: 9, w: 352, h: 198 })
export const displayOff = s => !!(s.powerLoss || s.operatorInput?.powerLoss || s.pack.depleted)
const white = '#f2f4f1', dim = '#c4c9ca', amber = '#ffc35d', grey = '#81888c'
function draw(c, state, model, fullScaleKmh) {
  const { speed, preview, dir, charge, volts, angle, tilt, kg, lift, limited, pedal } = state
  function rect(x, y, w, h, fill) {
    c.fillStyle = fill
    c.fillRect(x, y, w, h)
  }
  function text(str, x, y, px, colour = white, align = 'left', max = width, weight = 600) {
    c.fillStyle = colour
    c.font = weight + ' ' + px + 'px Arial'
    c.textAlign = align
    c.fillText(str, x, y, max)
  }
  function line(colour, weight, ...points) {
    c.beginPath()
    c.moveTo(points[0], points[1])
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    c.lineJoin = c.lineCap = 'round'
    c.strokeStyle = colour
    c.lineWidth = weight
    c.stroke()
  }
  rect(0, 0, width, height, '#101316')
  if (state.off) return
  // White status ribbon and the narrow red division below it.
  const ribbon = preview ? 388 : width
  const statusX = preview ? 203 : 593
  rect(0, 0, ribbon, 58, '#e5e8e9')
  rect(0, 0, 203, 58, '#51575a')
  rect(0, 58, ribbon, 8, '#b52a36')
  text(model, 19, 41, 34)
  text(dir, 168, 43, 38, white, 'center')
  if (!preview) text('REACHWORKS', 384, 42, 36, '#be1e2a', 'center', 275, 900)
  rect(statusX, 0, ribbon - statusX, 58, pedal || limited ? amber : '#d6dcde')
  text(pedal ? 'PEDAL' : limited ? 'LIMIT' : 'DRIVE', (statusX + ribbon) / 2, 40, 30, '#272c2e', 'center', 158)
  // Actual simulated readings on the left. Preserve gauged lift and
  // averaged load rather than resampling the physical model here.
  text('Lift', 21, 129, 34, dim)
  text(lift + ' m', 368, 132, 50, white, 'right', 237)
  text('Load', 21, 209, 34, dim)
  text(kg + ' kg', 368, 211, 50, white, 'right', 232)
  rect(22, 240, 346, 2, '#50585b')
  const tone = charge <= 10 ? '#bb3134' : charge <= 25 ? '#b17219' : '#278546'
  if (preview) {
    rect(21, 262, 141, 51, tone)
    rect(162, 277, 9, 21, tone)
    text(charge + '%', 92, 300, 36, white, 'center', 125)
  } else text('Battery', 21, 300, 31, dim)
  text(volts + ' V', 368, 300, 37, limited ? amber : white, 'right', 170)
  text('Steering', 21, 363, 31, dim)
  text(angle + '°', 368, 363, 37, white, 'right', 159)
  if (preview) {
    const { x, y, w, h } = previewWindow
    rect(x - 3, y - 3, w + 6, h + 6, grey)
    rect(x, y, w, h, '#101316')
    rect(388, 0, 3, 395, grey)
    rect(390, 215, 378, 3, grey)
    rect(577, 216, 3, 179, grey)
    text('Tilt', 596, 373, 31, dim)
    text(tilt + '°', 748, 373, 37, white, 'right', 96)
  } else {
    rect(388, 67, 3, 328, grey)
    rect(577, 67, 3, 328, grey)
    rect(390, 228, 378, 3, grey)
    rect(635, 93, 78, 12, tone)
    rect(602, 104, 144, 98, tone)
    text(charge + '%', 674, 170, 48, white, 'center', 130)
    text(tilt + '°', 484, 370, 39, white, 'center', 151)
  }
  text(speed.toFixed(1), 484, preview ? 275 : 157, 65, white, 'center', 164)
  text('km/h', 484, preview ? 314 : 200, 32, dim, 'center')
  // Ground speed sets the fill, even during wheel slip. The scale stays
  // fixed to the truck's maximum as steering, load or height change its cap.
  const base = preview ? 374 : 301
  const fraction = Math.min(1, speed / fullScaleKmh)
  if (fraction > 0) {
    const end = 421 + 125 * fraction
    c.beginPath()
    c.moveTo(421, base)
    c.lineTo(end, base - 44 * fraction)
    c.lineTo(end, base)
    c.fillStyle = white
    c.fill()
  }
  line(white, 4, 421, base, 546, base - 44, 546, base, 421, base)
  const wheelY = preview ? 289 : 315
  c.save()
  c.translate(674, wheelY)
  c.strokeStyle = grey
  c.lineWidth = 4
  c.beginPath()
  c.arc(0, 0, 60, -Math.PI, 0)
  c.stroke()
  for (let i = 0; i < 7; i++) {
    line(dim, 4, -59, 0, -50, 0)
    c.rotate(Math.PI / 6)
  }
  c.restore()
  c.save()
  c.translate(674, wheelY)
  c.rotate(angle * DEG)
  rect(-12, -27, 24, 60, white)
  line(white, 6, -17, -26, 0, -45, 17, -26)
  line('#484c4f', 4, 0, -23, 0, 27)
  c.restore()
}

export function createReachDisplay(parent) {
  const root = group(parent)
  carrier(root)
  const body = group(root, -.215, 2.080, -.526)
  body.rotation.set(.16, .17, 0, 'YXZ')
  return instrument(root, body, '7500', 12.9)
}

// The 4250 operator station supplies its own mount and viewing angle.
export function createDockDisplay(parent) {
  const root = group(parent)
  return instrument(root, group(root), '4250', dockTruck.travelMax * 3.6)
}

function instrument(root, body, model, fullScaleKmh) {
  root.name = model + ' • integrated operator display'
  body.name = 'Instrument housing and recessed glass'
  housing(body)
  const lcd = texture(width, height, () => {})
  // Prefilter the small in-cab readouts to preserve the thin white lines at a distance.
  lcd.minFilter = T.LinearMipmapLinearFilter
  const screen = decal(body, lit(lcd), 0, .0035, .0202, .168, .086625)
  screen.name = 'Live lift, load and travel instruments'
  screen.material.userData.instrumentLCD = true
  let last
  function update(s, gauges = s, preview = false) {
    const off = displayOff(s)
    if (off && last === 'off') return
    const state = {
      off, preview, speed: Math.abs(s.groundSpeed) * 3.6,
      dir: Math.abs(s.speed) < .025 ? 'N' : s.speed > 0 ? 'F' : 'R',
      charge: Math.round(s.pack.charge), volts: s.pack.volts.toFixed(1),
      angle: Math.round(s.steer / DEG), tilt: (gauges?.tilt ?? s.tilt).toFixed(1),
      kg: Math.round(gauges?.netKg ?? s.netN / G), lift: (gauges?.h ?? s.h).toFixed(2),
      limited: !!s.pack.limited, pedal: s.deadmanTime > 0,
    }
    const key = off ? 'off' : Object.values(state).join('/')
    if (last === key) return
    last = key
    draw(lcd.image.getContext('2d'), state, model, fullScaleKmh)
    lcd.needsUpdate = true
  }
  return { root, screen, lcd, update }
}
