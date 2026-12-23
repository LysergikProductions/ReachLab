import * as T from 'three'
import { batch, box, cyl, group, rng, texture } from './art.js'
import { depot, clamp, warehouse } from './spec.js'
import { van, vans } from './shipment.js'
import { joint, floorHeight, deckProfile, bedShare, bedAt } from './dockSurface.js'

const { hinge, end, toe, halfWidth, sideGap, hingeGap, lipGap, closedEnd, closedGap } = joint
const frame = 0.062, cut = hinge + hingeGap / 2, edge = halfWidth + sideGap / 2
const lipU = 70 / 896
const openBays = vans.map(model=>model.centre)

// Preserve the global concrete UVs. The steel curb sits inside the cutout,
// so neither the ramp nor the lip ever has a concrete plane underneath.
export function dockTiles(tile) {
  const tiles = [tile(cut + frame, 4, warehouse.north, warehouse.south)]
  let start = warehouse.north
  for (const z of depot.docks) {
    tiles.push(tile(van.mouth, cut + frame, start, z - edge - frame))
    start = z + edge + frame
  }
  tiles.push(tile(van.mouth, cut + frame, start, warehouse.south))
  return tiles
}

function pits(scene) {
  const g = group(scene), mid = (van.mouth + cut) / 2, length = cut - van.mouth
  const fittings = group(scene)
  // Concrete apron face, recessed at each open bay. Rubber bumpers are
  // bolted to this wall, so they never pitch with the trailer.
  box(g, 0x646e75, van.mouth + 0.15, -1.16, (warehouse.north + warehouse.south) / 2, 0.30, 0.94, warehouse.south - warehouse.north)
  const face = (a, b) => box(g, 0x717b82, van.mouth + 0.15, -0.346, (a + b) / 2, 0.30, 0.689, b - a)
  let start = warehouse.north
  for (const centre of openBays) {
    face(start, centre - edge - frame)
    start = centre + edge + frame
  }
  face(start, warehouse.south)
  for (const centre of openBays) for (const side of [-1, 1]) {
    const z = centre + side * 1.563
    box(g, 0x35404a, van.mouth - 0.023, -0.249, z, 0.046, 0.51, 0.36)
    for (let i = -4; i <= 4; i++)
      box(g, i % 2 ? 0x232a31 : 0x191e26, van.mouth - 0.102, -0.241, z + i * 0.032, 0.125, 0.469, 0.031)
  }
  for (const z of depot.docks) {
    box(g, 0x0f1720, mid, -0.72, z, length, 0.06, edge * 2)
    // Only the closed bays have a fixed sill behind the front slot.
    if (!openBays.includes(z)) {
      const back = closedEnd - closedGap / 2
      box(g, 0x56636c, (back + van.mouth) / 2, -0.09, z, back - van.mouth, 0.18, edge * 2)
    }
    box(g, 0x28333d, cut + frame / 2, -0.368, z, frame, 0.704, edge * 2)
    box(g, 0x73828c, cut + frame / 2, -0.009, z, frame, 0.019, edge * 2)
    box(g, 0x121a21, hinge, -0.076, z, 0.08, 0.07, edge * 2)
    for (let i = -5; i <= 5; i++) {
      const zz = z + i * 0.229
      cyl(fittings, 0x303b42, hinge, -0.025, zz, 0.016, 0.198, 'z')
      cyl(fittings, 0x3a4853, cut + frame / 2, 0.0004, zz, 0.012, 0.003)
    }
    for (const side of [-1, 1]) {
      const rail = z + side * (edge + frame / 2)
      box(g, 0x26323d, mid, -0.368, rail, length, 0.704, frame)
      box(g, 0x667680, mid + frame / 2, -0.009, rail, length + frame, 0.019, frame)
      box(g, 0x9eabb2, mid, -0.003, rail - side * 0.025, length, 0.008, 0.009)
      for (let x = cut - 0.12; x > van.mouth; x -= 0.44)
        cyl(fittings, 0x36434b, x, 0.0004, rail, 0.012, 0.003)
    }
  }
  batch(g, false)
  return batch(fittings, false)
}

// Share one baked checker deck. The first strip is the short hinged lip.
function steelDeck(g, w, h) {
  const random = rng(426), pixels = g.createImageData(w, h)
  for (let j = 0; j < h; j++) {
    const row = 106 + random() * 4 + 8 * Math.cos(j * 0.028)
    for (let i = 0; i < w; i++) {
      const k = (j * w + i) * 4, value = row + 15 * random()
      pixels.data[k] = value
      pixels.data[k + 1] = value + 10
      pixels.data[k + 2] = value + 17
      pixels.data[k + 3] = 255
    }
  }
  g.putImageData(pixels, 0, 0)
  // Raised, alternating diagonal ribs and their edges.
  for (const offset of [1, -1]) {
    g.beginPath()
    for (let j = 0; j <= h; j += 11) {
      for (let i = 0; i <= w; i += 11) {
        const rise = (i + j) % 22 === 0 ? 3 : -3
        g.moveTo(i - 3, j - rise + offset)
        g.lineTo(i + 3, j + rise + offset)
      }
    }
    g.strokeStyle = offset === 1 ? '#303942a0' : '#cfdae27d'
    g.lineWidth = 2
    g.stroke()
  }
  for (const y of [0, h - 29]) {
    g.fillStyle = '#252c33'
    g.fillRect(0, y, w, 29)
    g.fillStyle = '#eeb436'
    for (let i = 0; i < w; i += 52) {
      g.beginPath()
      const dir = y ? -21 : 21
      g.moveTo(i, y + 4)
      g.lineTo(i + 27, y + 4)
      g.lineTo(i + 27 + dir, y + 25)
      g.lineTo(i + dir, y + 25)
      g.fill()
    }
  }
  // Polished bevel where the lip rubs the trailer sill.
  const bevel = g.createLinearGradient(0, 0, 13, 0)
  bevel.addColorStop(0, '#e1e6e9')
  bevel.addColorStop(0.64, '#8a98a0')
  bevel.addColorStop(1, '#55636c')
  g.fillStyle = bevel
  g.fillRect(0, 0, 13, h)
  for (const x of [64, 70, w - 25]) {
    const n = x === 64 ? 6 : 25
    g.fillStyle = '#16242f'
    g.fillRect(x, 0, n, h)
    for (let y = 6; y < h - 14; y += 56) {
      g.fillStyle = '#475766'
      g.fillRect(x + 3, y, n - 6, 48)
      g.fillStyle = '#99a7b0'
      g.fillRect(x + 3, y, 3, 48)
      if (n === 6) continue
      g.fillStyle = '#293440'
      g.beginPath()
      g.arc(x + 13, y + 22, 6, 0, 2 * Math.PI)
      g.fill()
      g.fillStyle = '#9fadba'
      g.fillRect(x + 10, y + 18, 6, 6)
    }
  }
}

// Blend old curved wheel grooves into the snowpack with a seeded granular
// edge and clumps. No procedural work or texture uploads during driving.
function snowDeck(g, w, h, steel) {
  g.drawImage(steel, 0, 0)
  const random = rng(508), pixels = g.getImageData(0, 0, w, h), d = pixels.data
  const grid = Float32Array.from({ length: 128 * 96 }, () => random() - 0.5)
  function noise(x, y) {
    const i = Math.floor(x), j = Math.floor(y), k = i + j * 128
    const a = x - i, b = y - j
    return (1 - b) * ((1 - a) * grid[k] + a * grid[k + 1]) +
      b * ((1 - a) * grid[k + 128] + a * grid[k + 129])
  }
  for (let x = 0; x < w; x++) {
    const u = x / w, cross = h / 2 + 10 - 70 * u * u + 9 * Math.sin(5 * u)
    for (let y = 0; y < h; y++) {
      const k = 4 * (y * w + x), grain = random() - 0.5
      const rough = noise(x / 8, y / 8) + grain * 0.54
      const drift = noise(x / 53, y / 53) + rough * 0.48
      const rut = Math.abs(Math.abs(y - cross) - 102 + 3 * drift)
      const packed = clamp((23 - rut + 6 * rough) / 6, 0, 1)
      const border = Math.min(y, h - y) - 31
      const coverage = clamp(Math.min((border + drift * 20) / 5, (w - x - 32 + drift * 85) / 23), 0, 1)
      const density = coverage * clamp(1 + drift * 0.35 - packed * (0.56 + 0.19 * rough), 0.1, 1)
      const light = 224 + 15 * grain + 15 * drift - 11 * packed
      d[k] += (light - 10 - d[k]) * density
      d[k + 1] += (light + 4 - d[k + 1]) * density
      d[k + 2] += (light + 15 - d[k + 2]) * density
    }
  }
  g.putImageData(pixels, 0, 0)
}

// Ring of short ribbon segments. A single transparent draw, no depth writes.
// Render history never enters simulation or the look-ahead predictor.
const capacity = 768
class WetTracks {
  constructor(scene) {
    const geo = new T.BufferGeometry(), indices = [], uv = []
    this.pos = new T.BufferAttribute(new Float32Array(12 * capacity), 3).setUsage(T.DynamicDrawUsage)
    this.color = new T.BufferAttribute(new Uint8Array(16 * capacity).fill(255), 4, true)
      .setUsage(T.DynamicDrawUsage)
    this.time = new Float64Array(capacity)
    this.strength = new Float32Array(capacity)
    this.share = new Float32Array(capacity * 4)
    this.base = new Float32Array(capacity * 4)
    this.centre = new Float32Array(capacity * 4)
    for (let i = 0; i < capacity; i++) {
      const k = i * 4
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
      uv.push(0, 0, 1, 0, 0, 1, 1, 1)
    }
    geo.setAttribute('position', this.pos)
    geo.setAttribute('color', this.color)
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    geo.setIndex(indices)
    const map = texture(64, 64, (g, w, h) => {
      const band = g.createLinearGradient(0, 0, w, 0), random = rng(42)
      for (const [x, alpha] of [[0, 0], [0.09, 1], [0.22, 0.82], [0.5, 0.96], [0.94, 0.85], [1, 0]])
        band.addColorStop(x, 'rgba(255,255,255,' + alpha + ')')
      g.fillStyle = band
      g.fillRect(0, 0, w, h)
      for (let j = 0; j < 130; j++) g.clearRect(random() * w, random() * h, 1, 1.5)
    })
    this.mesh = new T.Mesh(geo, new T.MeshBasicMaterial({
      color: 0x203448, vertexColors: true, map, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1,
    }))
    this.mesh.visible = this.mesh.frustumCulled = false
    scene.add(this.mesh)
    this.point = new T.Vector3()
    this.previous = []
    this.count = this.next = 0
  }
  vertex(s, i, x, z) {
    const y = floorHeight(s, x, z) + 0.004
    this.pos.setXYZ(i, x, y, z)
    const bed = bedAt(s, z)
    const f = this.share[i] = bedShare(s, x, z, bed)
    if (f) {
      this.centre[i] = bed.centre
      this.base[i] = y - f * (bed.y + bed.slope * (Math.min(x, toe) - van.mouth))
    }
  }
  // Reproject only prints on this bed or its ramp. A wheel can cross the
  // side gap mid-ribbon, so ownership is resolved for every vertex.
  move(bed) {
    let moved = false
    for (let i = 0; i < this.count * 4; i++) {
      if (!this.share[i] || this.centre[i] !== bed.centre) continue
      const dx = Math.min(this.pos.getX(i), toe) - van.mouth
      this.pos.setY(i, this.base[i] + this.share[i] * (bed.y + bed.slope * dx))
      moved = true
    }
    if (moved) this.pos.needsUpdate = true
  }
  update(s) {
    const restart = this.stock !== s.stock || s.clock < this.clock
    if (this.wheels !== s.wheels || restart) {
      this.wheels = s.wheels
      this.previous = s.wheels.map(() => new T.Vector3(NaN, 0, 0))
    }
    // A truck swap starts new strips in the same warehouse.
    if (restart) {
      this.stock = s.stock
      this.count = this.next = 0
      this.mesh.visible = false
    }
    this.clock = s.clock
    let changed = false
    for (let i = 0; i < s.wheels.length; i++) {
      const w = s.wheels[i], a = this.previous[i]
      if (w.normal <= 1 || !(w.wet > 0.06)) {
        a.x = NaN
        continue
      }
      const b = this.point.set(w.x, -0.003, w.z).applyQuaternion(s.q).add(s.o)
      const dx = b.x - a.x, dz = b.z - a.z
      const step = Math.hypot(dx, dz)
      if (step < 0.075) continue
      // Start a fresh strip after recovery, a teleport or loss of contact.
      if (step < 0.55) {
        const u = this.next, k = u * 4
        const nx = -dz * w.width * 0.5 / step, nz = dx * w.width * 0.5 / step
        this.vertex(s, k, a.x - nx, a.z - nz)
        this.vertex(s, k + 1, a.x + nx, a.z + nz)
        this.vertex(s, k + 2, b.x - nx, b.z - nz)
        this.vertex(s, k + 3, b.x + nx, b.z + nz)
        this.time[u] = this.clock
        this.strength[u] = w.wet * 0.42
        this.next = (u + 1) % capacity
        this.count = Math.min(capacity, this.count + 1)
        changed = true
      }
      a.copy(b)
    }
    const tick = Math.floor(s.clock * 8)
    if (!this.count || (!changed && this.tick === tick)) return
    this.tick = tick
    let live = false
    for (let i = 0; i < this.count; i++) {
      const alpha = this.strength[i] * Math.max(0, 1 - (s.clock - this.time[i]) / 18)
      if (alpha > 0.003) live = true
      for (let j = 0; j < 4; j++) this.color.setW(i * 4 + j, alpha)
    }
    if (!live) this.count = this.next = 0
    this.mesh.visible = live
    this.mesh.geometry.setDrawRange(0, 6 * this.count)
    if (changed) this.pos.needsUpdate = true
    this.color.needsUpdate = true
  }
}

function checker(from, to) {
  const deck = new T.PlaneGeometry(1, 1)
  deck.rotateX(-Math.PI / 2)
  const uv = deck.attributes.uv
  for (let i = 0; i < uv.count; i++) uv.setX(i, from + uv.getX(i) * (to - from))
  return deck
}

// The lip is thinner at the toe. Its top shares UV space with the main
// plate, keeping the checker pattern and snow grooves continuous.
function lipAssembly(scene, material) {
  const root = group(scene)
  const top = new T.Mesh(checker(0, lipU), material)
  top.receiveShadow = true
  root.add(top)
  const geo = new T.BoxGeometry(), pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++)
    pos.setY(i, pos.getY(i) > 0 ? -0.0003 : pos.getX(i) < 0 ? -0.006 : -0.013)
  geo.computeVertexNormals()
  root.add(new T.Mesh(geo, new T.MeshStandardMaterial({ color: 0x526170 })))
  root.matrixAutoUpdate = false
  return root
}

function lipJoint(scene, centre) {
  const g = group(scene, end, 0, centre)
  box(g, 0x141d23, 0, -0.026, 0, 0.046, 0.022, 2.45)
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.22
    box(g, i % 2 ? 0x4f5c65 : 0x38444e, 0, -0.012, z, 0.026, 0.014, 0.184)
    box(g, 0x7d8990, -0.002, -0.005, z, 0.005, 0.002, 0.184)
  }
  return batch(g, false)
}

export class DockPlates {
  constructor(scene) {
    this.fittings = pits(scene)
    this.steel = texture(896, 560, steelDeck)
    this.mat = new T.MeshStandardMaterial({
      map: this.steel, metalness: 0.26, roughness: 0.72,
      polygonOffset: true, polygonOffsetFactor: -1,
    })
    this.plates = new T.InstancedMesh(checker(lipU, 1), this.mat, depot.docks.length)
    const solid = new T.BoxGeometry(1, 0.19, 1).translate(0, -0.096, 0)
    this.skirts = new T.InstancedMesh(solid, new T.MeshStandardMaterial({ color: 0x2c3742 }), depot.docks.length)
    this.skirts.instanceMatrix = this.plates.instanceMatrix
    this.plates.receiveShadow = true
    this.plates.frustumCulled = this.skirts.frustumCulled = false
    scene.add(this.plates, this.skirts)
    this.levelers = openBays.map(centre => ({
      centre, index: depot.docks.indexOf(centre),
      lip: lipAssembly(scene, this.mat), knuckles: lipJoint(scene, centre),
    }))
    this.pose = new T.Matrix4()
    this.scale = new T.Vector3()
    this.marks = new WetTracks(scene)
    this.snow = false
  }
  get fading() {
    return this.marks.mesh.visible
  }
  visibility(cam, compact) {
    // Beyond the apron the hinge knuckles and flush bolt heads project
    // below a pixel. Never suppress the plate, its lip, gaps or curbs.
    this.fittings.visible = !compact || !cam || cam.position.x < hinge + 10
  }
  panel(a, b, ya, yb, z, width) {
    const dx = b - a, dy = yb - ya
    return this.pose.makeRotationZ(Math.atan2(dy, dx))
      .scale(this.scale.set(Math.hypot(dx, dy), 1, width))
      .setPosition((a + b) / 2, (ya + yb) / 2, z)
  }
  position(s) {
    const gaps = s.cfg.dockJoints !== false
    const layout = this.gaps !== gaps
    this.gaps = gaps
    const rear = gaps ? hinge - hingeGap / 2 : hinge
    const width = gaps ? 2 * halfWidth - sideGap : 2 * edge - 0.004
    if (layout) {
      const begin = closedEnd + (gaps ? closedGap / 2 : 0.001)
      for (const [i, z] of depot.docks.entries()) {
        if (!openBays.includes(z)) this.plates.setMatrixAt(i, this.panel(begin, rear, 0, 0, z, width))
      }
    }
    let changed = layout
    for (const leveler of this.levelers) {
      const { centre: z, index, lip, knuckles } = leveler
      const bed = bedAt(s, z)
      if (!layout && bed.y === leveler.y && bed.slope === leveler.slope) continue
      const p = deckProfile(s, bed), gap = gaps ? lipGap / 2 : 0.001
      const begin = end + gap, finish = end - gap
      this.plates.setMatrixAt(index, this.panel(begin, rear, floorHeight(s, begin, z), floorHeight(s, rear, z), z, width))
      lip.matrix.copy(this.panel(toe, finish, p.toeY, floorHeight(s, finish, z), z, 2.44))
      lip.matrixWorldNeedsUpdate = true
      knuckles.visible = gaps
      knuckles.position.y = p.endY
      leveler.y = bed.y
      leveler.slope = bed.slope
      this.marks.move(bed)
      changed = true
    }
    if (changed) this.plates.instanceMatrix.needsUpdate = true
  }
  update(s) {
    this.position(s)
    if (this.snow !== !!s.cfg.snow) {
      this.snow = !!s.cfg.snow
      if (this.snow && !this.powder)
        this.powder = texture(896, 560, (g, w, h) => snowDeck(g, w, h, this.steel.image))
      this.mat.map = this.snow ? this.powder : this.steel
      this.mat.metalness = this.snow ? 0.02 : 0.26
      this.mat.roughness = this.snow ? 0.94 : 0.72
    }
    this.marks.update(s)
  }
}
