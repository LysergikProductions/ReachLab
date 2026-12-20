import * as T from 'three'
import { TrailerArt } from './trailerArt.js'
import { DockPlates, dockTiles } from './dockPlates.js'
import { floorTerrain } from './dockSurface.js'
import { drawFreight, updateStockTank, tankMesh } from './freightArt.js'
export { updateTankArt } from './freightArt.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { pi, group, box, cyl, rod, texture, sign, decal, radial, batch, releaseBatch, rng } from './art.js'
import { ground, drain, depot, rackRows, bayWidth, levels } from './spec.js'
const steel = 0x58697a,
  gray = 0x82909a,
  orange = 0xf6771f,
  yellow = 0xffbd21,
  navy = 0x1c4775,
  black = 0x242d36
let barcode, shade
function stickers() {
  if (barcode) return
  const rand = rng()
  barcode = new T.MeshStandardMaterial({
    map: texture(256, 160, (g, w, h) => {
      g.fillStyle = '#fffdf4'
      g.fillRect(0, 0, w, h)
      g.fillStyle = '#172231'
      g.font = 'bold 25px Arial'
      g.fillText('LOT   /   07.61', 14, 35)
      for (let x = 15; x < 242; x += 4 + rand() * 4) g.fillRect(x, 52, 1 + rand() * 5, 64)
      g.font = '18px monospace'
      g.fillText('1283  2930  0106', 16, 140)
    }),
  })
  shade = radial()
}
export function cargo(o, p, hero = false, detail = false) {
  stickers()
  const g = group(o, p.x || 0, p.y || 0, p.z || 0)
  g.rotation.y = p.yaw || 0
  drawFreight(g, p, hero, detail, barcode)
  if (!hero || o.name === 'stock') {
    const span = p.kind === 'drum' ? 0.92 : 1.68
    decal(g, shade, 0, 0.004, 0, span, span, 0, -pi / 2)
  }
  return g
}

// A contact shadow follows the floor under a loose drum. Rotating the decal
// with the shell would leave a dark vertical disc around the bottom lid.
const floorNormal = new T.Vector3()
function drumShade(matrix, b, s) {
  const { x, y, z } = b.o, axis = b.e[1], n = floorNormal
  const floor = floorTerrain(s, x, z, n)
  const cosine = Math.abs(axis.dot(n))
  const reach = b.l[1] * cosine + b.l[0] * Math.sqrt(Math.max(0, 1 - cosine * cosine))
  if ((y - floor) * n.y > reach + 0.05) return matrix.makeTranslation(0, -1000, 0)
  // Stretch along the horizontal projection of the drum's axis. Keep
  // both edges tangent to the concrete, including on the drain slope.
  const span = Math.hypot(axis.x, axis.z)
  const dx = span ? axis.x / span : 1, dz = span ? axis.z / span : 0
  const width = 3.16 * b.l[0], length = width + (1.28 - width) * span * span
  return matrix.set(
    dx * length, dz * width, n.x, x,
    -(dx * n.x + dz * n.z) * length / n.y, (dx * n.z - dz * n.x) * width / n.y, n.y, floor + 0.004,
    dz * length, -dx * width, n.z, z,
    0, 0, 0, 1,
  )
}
function floorTexture(low) {
  const scale = low ? 2 : 1
  return texture(3072 / scale, 3584 / scale, (g, w, h) => {
    const rand = rng(765)
    // Fill strips to avoid a second full-sized floor bitmap during loading.
    const strip = 64
    const pixels = g.createImageData(w, strip)
    const across = Float64Array.from({ length: w }, (_, i) => 1.2 * Math.cos(i * scale * 0.037))
    for (let y = 0; y < h; y += strip) {
      for (let j = y; j < y + strip; j++) {
        const along = 1.2 * Math.sin(j * scale * 0.032)
        for (let i = 0; i < w; i++) {
          const k = 4 * (w * (j - y) + i),
            n =
              156 +
              (rand() - 0.5) * 13 +
              along +
              across[i] +
              1.5 * Math.sin(i * scale * 0.003 + j * scale * 0.006)
          pixels.data[k] = n
          pixels.data[k + 1] = n + 4
          pixels.data[k + 2] = n + 6
          pixels.data[k + 3] = 255
        }
      }
      g.putImageData(pixels, 0, y)
    }
    g.scale(w / 36, h / 42)
    g.translate(18, 21)
    const line = (a, b, c, d, col, l = 0.065) => {
      g.strokeStyle = col
      g.lineWidth = l
      g.beginPath()
      g.moveTo(a, b)
      g.lineTo(c, d)
      g.stroke()
    }
    for (let i = 0; i < 4200; i++) {
      const x = rand() * 36 - 18,
        z = rand() * 42 - 21,
        r = 0.06 + rand() ** 4 * 1.5
      const gr = g.createRadialGradient(x, z, 0, x, z, r)
      gr.addColorStop(0, rand() > 0.5 ? '#4e484007' : '#fffaee07')
      gr.addColorStop(1, '#aaaaaa00')
      g.fillStyle = gr
      g.fillRect(x - r, z - r, r * 2, r * 2)
    }
    for (let x = -18; x <= 18; x += 4.5) {
      line(x, -21, x, 21, '#ccd1cd', 0.027)
      line(x - 0.016, -21, x - 0.016, 21, '#626969', 0.013)
    }
    for (let z = -21; z <= 21; z += 4.5) {
      line(-18, z, 18, z, '#c9cfca', 0.027)
      line(-18, z - 0.016, 18, z - 0.016, '#626969', 0.013)
    }
    const amber = '#ffc22d',
      ivory = '#f0f1df'
    for (const z of depot.docks) {
      g.fillStyle = '#424e5736'
      g.fillRect(-17.9, z - 1.98, 6.55, 3.96)
      for (const i of [-1, 1]) line(-18, z + i * 2, -11.25, z + i * 2, amber, 0.1)
      for (let j = 0; j < 13; j++) line(-11.3, z - 1.96 + j * 0.3, -11.65, z - 1.81 + j * 0.3, amber, 0.125)
      g.save()
      g.translate(-12.34, z)
      g.rotate(-pi / 2)
      g.font = 'bold 1.1px Arial'
      g.textAlign = 'center'
      g.fillStyle = '#f8fae685'
      g.fillText('0' + (depot.docks.indexOf(z) + 1), 0, 0.42)
      g.restore()
    }
    for (const z of rackRows) {
      for (let i of [-1, 1]) line(-10.74, z + i * 0.91, 13.55, z + i * 0.91, amber, 0.085)
      line(-10.74, z - 0.93, -10.74, z + 0.93, amber, 0.08)
      line(13.55, z - 0.93, 13.55, z + 0.93, amber, 0.08)
      const grad = g.createLinearGradient(0, z - 1.48, 0, z + 1.48)
      grad.addColorStop(0, '#20282600')
      grad.addColorStop(0.5, '#232129ac')
      grad.addColorStop(1, '#20282600')
      g.fillStyle = grad
      g.fillRect(-10.4, z - 1.48, 23.8, 2.96)
    }
    for (let x of [-9, -5.8, 2.5, 13.5, 16.65]) line(x, -6.42, x, 19.25, amber, 0.092)
    for (let x of [-5.8, 2.5]) line(x, -6.5, x - 0.63, -6.5, amber, 0.12)
    for (let z = -5.8; z <= 18.5; z += 2.55) line(-7.4, z, -7.4, z + 1.2, ivory, 0.09)
    const arrow = (x, z) => {
      g.save()
      g.translate(x, z)
      g.fillStyle = ivory
      g.beginPath()
      for (const [u, v] of [
        [0, -0.68],
        [0.48, -0.05],
        [0.15, -0.05],
        [0.15, 0.61],
        [-0.15, 0.61],
        [-0.15, -0.05],
        [-0.48, -0.05],
      ])
        g.lineTo(u, v)
      g.fill()
      g.restore()
    }
    for (let z of [-3.4, 5.7, 15.3]) {
      arrow(-2.98, z)
      arrow(15.1, z)
    }
    g.fillStyle = '#ffffffaa'
    g.font = 'bold .53px Arial'
    g.fillText('R E C E I V I N G', -5.12, 17.9)
    for (let z of [-5, 2.9, 11.25])
      for (let x of [-4.88, 1.63]) {
        for (let i of [-1, 1]) {
          line(x, z, x + i * 0.28, z, ivory, 0.05)
          line(x, z - 0.28, x, z + 0.28, ivory, 0.05)
        }
      }
    for (let k = 0; k < 75; k++) {
      g.beginPath()
      const x = rand() * 32 - 16,
        z = rand() * 32 - 14,
        r = 0.7 + rand() * 1.2
      g.arc(x, z, r, k * 0.437, k * 0.437 + rand() * 2)
      g.strokeStyle = '#423c3410'
      g.lineWidth = 0.06 + rand() * 0.065
      g.stroke()
    }
    g.beginPath()
    g.arc(drain.x, drain.z, drain.r + 0.12, 0, 2 * pi)
    g.lineWidth = 0.067
    g.setLineDash([0.4, 0.2])
    g.strokeStyle = amber
    g.stroke()
    g.setLineDash([])
    g.font = 'bold .41px Arial'
    g.fillStyle = ivory
    g.textAlign = 'center'
    g.fillText('DRAIN   /   01', drain.x, drain.z + 4.06)
    g.fillStyle = '#fbfcff27'
    for (let k = 0; k < 54000; k++) g.fillRect(rand() * 36 - 18, rand() * 42 - 21, rand() * 0.025, 0.013)
  })
}
function steelwork(o) {
  const g = group(o),
    portal = group(o),
    shutter = group(portal),
    frame = group(portal),
    wall = 0xd7dbd8,
    lower = 0x445564
  for (const i of [-1, 1]) {
    // Keep a removable bay in the west wall. Neither the cladding nor
    // the lower section of the old middle column can cross the opening.
    const span = (parent, from, to) => {
      const mid = (from + to) / 2, depth = to - from
      box(parent, wall, i * 18.13, 6.15, mid, 0.24, 12.3, depth)
      box(parent, lower, i * 18, 1.12, mid, 0.07, 2.24, depth)
      box(parent, orange, i * 17.95, 2.24, mid, 0.055, 0.091, depth)
    }
    if (i > 0) span(g, -21, 21)
    else {
      span(g, -21, 1)
      span(frame, 1, 3.35)
      span(frame, 6.65, 9)
      span(g, 9, 21)
      box(frame, wall, -18.13, 8.13, 5, 0.24, 8.34, 3.3)
    }
    box(g, wall, 0, 6.15, i * 21.13, 36, 12.3, 0.24)
    box(g, lower, 0, 1.12, i * 21, 36, 2.24, 0.07)
    box(g, orange, 0, 2.24, i * 20.95, 36, 0.091, 0.055)
    for (let z = -20; z <= 20; z += 0.42) {
      const bay = i === -1 && z > 1 && z < 9
      const cut = bay && Math.abs(z - 5) < 1.68
      box(bay ? frame : g, 0xc8cdcf, i * 17.991, cut ? 7.72 : 6.87, z, 0.04, cut ? 7.46 : 9.16, 0.041)
    }
    for (let x = -17.7; x <= 17.7; x += 0.42) box(g, 0xc8cdcf, x, 6.87, i * 20.997, 0.05, 9.16, 0.04)
    for (let z = -20; z <= 20; z += 5) {
      const cut = i === -1 && z === 5
      box(cut ? frame : g, gray, i * 17.83, cut ? 8.02 : 5.98, z, 0.31, cut ? 7.88 : 11.96, 0.23)
      box(cut ? frame : g, lower, i * 17.71, cut ? 8.04 : 6, z, 0.073, cut ? 7.92 : 12, 0.29)
      if (!cut) box(g, yellow, i * 17.7, 0.526, z, 0.21, 1.052, 0.34)
      box(g, 0x495866, i * 17.95, 8.65, z + 2.5, 0.1, 1.83, 4.8)
      for (let j = 0; j < 5; j++)
        box(g, 0xe2f7ff, i * 17.87, 8.65, z + 0.62 + j * 0.94, 0.06, 1.65, 0.87, 'lit')
    }
    for (let x = -17; x < 17; x += 5) {
      box(g, steel, x, 6, i * 20.82, 0.23, 12, 0.23)
      box(g, 0x57626d, x + 2.5, 8.6, i * 20.945, 4.7, 1.92, 0.1)
      for (let j = 0; j < 5; j++)
        box(g, 0xecf9ff, x + 0.62 + j * 0.94, 8.6, i * 20.855, 0.85, 1.75, 0.08, 'lit')
    }
    for (const y of [5.54, 5.75, 10.7]) box(g, gray, i * 17.85, y, 0, 0.12, 0.122, 42)
  }
  box(g, 0xbdc6ca, 0, 12.3, 0, 36, 0.1, 42)
  for (let z = -20; z <= 20; z += 4) {
    for (let y of [11.05, 12.06]) box(g, steel, 0, y, z, 36, 0.147, 0.16)
    for (let j = 0; j < 24; j++)
      rod(
        g,
        gray,
        [-18 + j * 1.5, j % 2 ? 11.06 : 12.07, z],
        [-16.5 + j * 1.5, j % 2 ? 12.07 : 11.06, z],
        0.1,
      )
    for (let x of [-14, -7, 0, 7, 14]) {
      box(g, 0x57616c, x, 10.88, z, 2.4, 0.17, 0.63)
      box(g, 0xfffdec, x, 10.77, z, 2.28, 0.07, 0.55, 'lit')
    }
  }
  for (let x = -16; x <= 16; x += 2) box(g, 0x7a8995, x, 12.16, 0, 0.09, 0.14, 42)
  for (let x of [-9, 4, 13]) cyl(g, 0xad3828, x, 10.83, 0, 0.041, 42, 'z')
  for (let i = 0; i < depot.docks.length; i++) {
    const z = depot.docks[i],
      g2 = group(i === 1 ? frame : g, -17.52, 0, z),
      door = i === 1 ? group(shutter, -17.52, 0, z) : g2
    box(door, 0x18232f, -0.05, 1.96, 0, 0.61, 4.02, 3.72)
    for (let j = 0; j < 14; j++) {
      box(door, j === 4 ? 0x7f939f : 0xaab9c4, 0.27, 0.145 + 0.269 * j, 0, 0.066, 0.258, 3.18)
      if (j === 6)
        for (let k of [-1, 0, 1]) {
          box(door, 0x27313c, 0.314, 1.76, k * 0.94, 0.04, 0.254, 0.745)
          box(door, 0x58727e, 0.342, 1.76, k * 0.94, 0.02, 0.192, 0.681)
        }
    }
    box(g2, 0x414d58, 0.18, 4.32, 0, 0.7, 0.31, 3.98)
    decal(g2, sign('DOCK   0' + (i + 1), '#172633', '#fcfcfc', 4.4), 0.55, 4.88, 0, 2.9, 0.66, pi / 2)
    for (let k of [-1, 1]) {
      cyl(g2, yellow, 0.3, 0.53, k * 1.92, 0.112, 1.06)
      for (let h of [0.76, 0.9]) cyl(g2, black, 0.3, h, k * 1.92, 0.114, 0.063)
      box(g2, black, 0.3, 1.57, k * 1.74, 0.09, 3.15, 0.16)
      box(g2, black, 0.37, 2.4, k * 1.74, 0.1, 0.51, 0.21)
      cyl(door, 0xff3a1b, 0.46, 2.52, k * 1.74, 0.065, 0.08, 'x', 'lit')
      cyl(door, 0x26443e, 0.46, 2.29, k * 1.74, 0.065, 0.08, 'x')
    }
  }
  for (const z of [1, 14, -12]) {
    box(g, 0x354352, 17.932, 1.24, z, 0.11, 2.48, 1.37)
    box(g, 0x517489, 17.855, 1.19, z, 0.1, 2.38, 1.23)
    box(g, 0x182933, 17.79, 1.69, z, 0.035, 0.52, 0.64)
    decal(g, sign('EXIT', '#128259', '#ffffff', 2.4), 17.79, 2.82, z, 0.89, 0.38, -pi / 2)
  }
  decal(g, sign('RECEIVING   /   01', null, '#536370', 7), 0, 5, 20.88, 9.3, 1.34, pi)
  decal(g, sign('STORAGE', null, '#536370', 6), 1, 6.65, -20.86, 7.5, 1.25)
  batch(g, false)
  batch(frame, false)
  batch(shutter, false)
  return { portal, shutter }
}
function racking(o) {
  const g = group(o)
  for (const { x, z } of depot.uprights) {
    for (const s of [-1, 1]) {
      box(g, navy, x, 3.69, z + s * 0.54, 0.098, 7.38, 0.103)
      box(g, 0x3869a0, x, 3.68, z + s * 0.599, 0.075, 7.36, 0.02)
      box(g, 0xd48b12, x, 0.216, z + s * 0.559, 0.165, 0.432, 0.184)
      box(g, 0x424d53, x, 0.035, z + s * 0.58, 0.242, 0.07, 0.253)
      for (let h of [1, 3, 5, 7]) box(g, 0x7a8c9a, x, h, z, 0.061, 0.061, 1.02)
    }
    for (let j = 0; j < 7; j++)
      rod(g, 0x708297, [x, j + 0.14, z + ((j % 2) - 0.5)], [x, j + 1.14, z - ((j % 2) - 0.5)], 0.041)
  }
  for (const { x, y, z } of depot.shelves) {
    for (const i of [-1, 1]) {
      box(g, orange, x, y - 0.067, z + i * 0.527, 2.817, 0.137, 0.084)
      box(g, 0xff9c3b, x, y - 0.011, z + i * 0.575, 2.765, 0.022, 0.014)
      box(g, 0xffefcf, x - 0.78, y - 0.066, z + i * 0.577, 0.17, 0.083, 0.011)
    }
    box(g, 0x929da6, x, y - 0.034, z, 2.74, 0.052, 0.97)
  }
  for (let j = 0; j < 3; j++) {
    const z = rackRows[j]
    for (let i of [-1, 1]) {
      const x = i === 1 ? 13.12 : -10.21
      box(g, yellow, x, 0.309, z, 0.132, 0.5, 1.36)
      box(g, black, x, 0.39, z, 0.144, 0.076, 1.365)
      decal(
        g,
        sign('A0' + (j + 1), '#152f4a', '#ffffff', 1.56),
        x + 0.078 * i,
        6.21,
        z,
        1.16,
        0.743,
        (i * pi) / 2,
      )
    }
  }
  for (let i = -3; i <= 4; i++) {
    const x = i * bayWidth
    decal(g, sign('A  /  0' + (i + 4), '#153458', '#ffffff', 3.1), x, 7.23, -7.38, 1.03, 0.33)
  }
  batch(g)
}
export class Depot {
  constructor(scene, low = false) {
    this.low = low
    this.scene = scene
    this.stockRoot = group(scene)
    this.stockRoot.name = 'stock'
    this.clip = new T.Matrix4()
    this.frustum = new T.Frustum()
    this.rackBounds = new T.Box3(new T.Vector3(-11,-.1,-18.3),new T.Vector3(13.8,7.6,-7.1))
    this.racks = group(scene)
    this.wall = group(scene)
    this.gate = steelwork(this.wall)
    racking(this.racks)
    // Cut the dock pits out of the slab so lowered ramps remain visible.
    // Only the conical drain needs a fine 0.10 m grid.
    function tile(x1, x2, z1, z2, n = 1) {
      const g = new T.PlaneGeometry(x2 - x1, z2 - z1, n, n)
      g.rotateX(-pi / 2)
      g.translate((x1 + x2) / 2, 0, (z1 + z2) / 2)
      const a = g.attributes.position
      for (let i = 0; i < a.count; i++) g.attributes.uv.setXY(i, 0.5 + a.getX(i) / 36, 0.5 - a.getZ(i) / 42)
      return g
    }
    const floor = mergeGeometries([
      ...dockTiles(tile),
      tile(12, 18, -21, 21),
      tile(4, 12, -21, 1),
      tile(4, 12, 9, 21),
      tile(4, 12, 1, 9, 80),
    ])
    this.floor = new T.Mesh(
      floor,
      new T.MeshStandardMaterial({ map: floorTexture(low), roughness: 0.88, metalness: 0.04 }),
    )
    this.floor.receiveShadow = true
    scene.add(this.floor)
    this.docks = new DockPlates(scene)
    this.grate = group(scene, drain.x, 0, drain.z)
    cyl(this.grate, 0x394044, 0, 0, 0, 0.354, 0.023)
    for (let i = -6; i <= 6; i++)
      box(this.grate, gray, i * 0.045, 0.014, 0, 0.025, 0.009, 2 * Math.sqrt(0.316 ** 2 - (i * 0.045) ** 2))
    batch(this.grate)
    this.updateLighting()
  }
  buildStock(s) {
    this.sim = s
    releaseBatch(this.stockRoot)
    // Reserve stock slots for every pallet once, including any on the
    // forks at startup. The truck draws its own detailed copy while attached.
    const groups = new Map()
    this.items = []
    this.transfer = new T.Matrix4()
    // Batches for reserve stock should not submit the whole warehouse
    // whenever a single pallet comes into view. Recompute bounds when a
    // body moves, including inventory that has been taken off a shelf.
    const sections=new Map()
    const sectionFor=p=>{
      const key=p.uid?.startsWith('bay-') ? 'rack' : 'floor'
      if(!sections.has(key)){
        const root=group(this.stockRoot)
        root.name='stock'
        sections.set(key,{root,bounds:new T.Box3(),dirty:true})
      }
      return sections.get(key)
    }
    const add = (p, b) => {
      const section=sectionFor(p)
      const node = cargo(section.root, p, p.id >= 1000, p.id % 9 === 0)
      if (b) node.quaternion.copy(b.q)
      const item = {
        id: p.id,
        uid: p.uid,
        kind: p.kind,
        mass: p.mass,
        b,
        node,
        section, version: b?.motion,
        parts: [],
      }
      this.items.push(item)
      groups.set(node, item)
    }
    for (const b of s.stock) add(b.p, b)
    if (s.load) add(s.load, null)
    this.sections=Array.from(sections.values())
    for(const {root} of this.sections) batch(root, true, (m, batch, i) => {
      const item = groups.get(m.parent)
      const part = { batch, i, local: m.matrix.clone() }
      item.parts.push(part)
      if (item.kind === 'drum' && m.material === shade) {
        item.shadow = part
        item.version = -1
      }
      if (tankMesh(m)) item.tank = { batch, i }
      batch.frustumCulled = false
    })
  }
  setGraphics(low) {
    if (this.low === low) return
    const m = this.floor.userData.originalMaterial || this.floor.material
    const previous = m.map
    m.map = floorTexture(low)
    previous.dispose()
    this.low = low
    this.updateLighting()
  }
  updateLighting() {
    // Keep the truck, load and contact geometry unchanged. On the
    // simplified preset use diffuse-only lighting on static scenery.
    const low=this.low
    for(const root of [this.racks,this.wall,this.floor]) root.traverse(m=>{
      if(!m.isMesh)return
      const base=m.userData.originalMaterial || m.material
      if(!base?.isMeshStandardMaterial||base.transparent||base.onBeforeCompile!==T.Material.prototype.onBeforeCompile)return
      if(m===this.floor) {base.map.anisotropy=low?1:4; base.map.needsUpdate=true}
      if(!low){m.material=base;return}
      m.userData.originalMaterial=base
      const fast=m.userData.fastMaterial??=new T.MeshLambertMaterial({
        color:base.color,side:base.side,vertexColors:base.vertexColors,
        polygonOffset:base.polygonOffset,polygonOffsetFactor:base.polygonOffsetFactor})
      fast.map=base.map
      m.material=fast
    })
  }
  visibility(cam) {
    // The cab's monitor has its own frustum. Restore all batches for
    // secondary views and for shadow casters, including off-camera stock.
    if(!cam || !this.low){
      this.racks.visible=true
      for(const section of this.sections) section.root.visible=true
      return
    }
    const f=this.frustum.setFromProjectionMatrix(this.clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    this.racks.visible=f.intersectsBox(this.rackBounds)
    for(const section of this.sections) section.root.visible=!section.bounds.isEmpty()&&f.intersectsBox(section.bounds)
  }
  rebindStock(s) {
    // Rack IDs repeat. Keep existing bodies by identity, then match only
    // the replaced bodies by appearance, even after several unseen transfers.
    if (s.stock.length + Number(!!s.load) !== this.items.length) return false
    const unbound = new Set(s.stock)
    const spare = []
    const matches = (item, p) =>
      item.id === p.id && item.uid === p.uid && item.kind === p.kind && item.mass === p.mass
    for (const item of this.items) {
      if (unbound.delete(item.b)) {
        if (!matches(item, item.b.p)) return false
      } else {
        item.b = null
        spare.push(item)
      }
    }
    for (const b of unbound) {
      const index = spare.findIndex((item) => matches(item, b.p))
      if (index < 0) return false
      const [item] = spare.splice(index, 1)
      item.b = b
      item.version = -1
    }
    return s.load ? spare.length === 1 && matches(spare[0], s.load) : !spare.length
  }
  update(s, hidden = null) {
    const trailer = s.cfg.spawn === 'trailer'
    this.gate.shutter.visible = !trailer
    this.gate.portal.visible = true
    if (trailer) {
      this.trailer ??= new TrailerArt(this.scene)
      this.trailer.update(s)
    }
    if (this.trailer) this.trailer.root.visible = trailer
    this.docks.update(s)
    if (this.slope !== s.cfg.slope) {
      this.slope = s.cfg.slope
      const g = this.floor.geometry,
        a = g.attributes.position
      for (let i = 0; i < a.count; i++) a.setY(i, ground(a.getX(i), a.getZ(i), this.slope))
      a.needsUpdate = true
      g.computeVertexNormals()
      this.grate.position.y = ground(drain.x, drain.z, this.slope)
    }
    const changed = this.sim !== s || s.revision !== this.rev
    if (changed) {
      if (this.sim !== s || !this.rebindStock(s)) this.buildStock(s)
      this.rev = s.revision
    }
    if (changed || this.motion !== s.motion || this.hidden !== hidden) {
      this.motion = s.motion
      this.hidden = hidden
      for (const item of this.items) {
        const { b, node, parts } = item
        const visible = !!b && b !== hidden
        if (node.visible === visible && (!visible || b.motion === item.version)) continue
        // A slot is hidden when carried or replaced by the blade cutaway.
        // Park interior slots beyond the cameras without moving neighbours.
        item.section.dirty = true
        node.visible = visible
        if (visible) {
          if (b.p.kind === 'ibc') updateStockTank(node, b.p, item)
          item.version = b.motion
          node.position.set(b.p.x, b.p.y, b.p.z)
          node.quaternion.copy(b.q)
        } else node.position.set(0, -1000, 0)
        node.updateMatrix()
        const last = item === this.items.at(-1)
        for (const part of parts) {
          // The last pallet occupies a suffix of each material batch, so
          // the reserved load costs no extra draws while on the truck.
          if (last) {
            const mesh = part.batch
            mesh.count = visible ? mesh.instanceMatrix.count : Math.min(mesh.count, part.i)
            mesh.visible = mesh.count > 0
            if (!visible) continue
          }
          const transform = visible && part === item.shadow
            ? drumShade(this.transfer, b, s)
            : this.transfer.multiplyMatrices(node.matrix, part.local)
          part.batch.setMatrixAt(part.i, transform)
          part.batch.instanceMatrix.needsUpdate = true
        }
      }
      for(const section of this.sections) {
        if(!section.dirty && !changed)continue
        section.dirty=false
        const bounds=section.bounds.makeEmpty()
        for(const item of this.items)if(item.section===section && item.b && item.node.visible)bounds.expandByPoint(item.b.o)
        if(!bounds.isEmpty())bounds.expandByScalar(2.5)
      }
    }
  }
}
