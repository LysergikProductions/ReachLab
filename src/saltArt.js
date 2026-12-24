// One geometry per stack. Alternating 3 + 2 courses expose different bag
// ends, with a separate thin exterior film and a numbered shipping label.
// Cargo meshes stay direct children of the node for Depot's instance pool.
import * as T from 'three'
import { FreightLabel } from './freightLabel.js'
import { mesh, rng, texture } from './art.js'
import { blockX, blockZ, sole, bearerThickness } from './palletDims.js'
import { palletSpec } from './shipment.js'
import { palletPocket } from './spec.js'

const size = 1024,
  deck = palletSpec.height,
  layer = palletSpec.bagsHigh / 12
const lid = [8, 8, 1008, 610],
  flank = [8, 636, 1008, 150],
  end = [8, 800, 600, 147]
const stamp = [630, 792, 384, 152]
const navy = '#133f71',
  marine = '#0d63ad',
  aqua = '#0fa4be',
  white = '#fafbf4'

function atlas(c, w, h) {
  c.fillStyle = white
  c.fillRect(0, 0, w, h)
  const print = (str, x, y, font, color, max = w) => {
    c.fillStyle = color
    c.font = 'bold ' + font + 'px Arial'
    c.fillText(str, x, y, max)
  }
  // A bilingual bag face, two visible sewn edges, and a dual-tone wave.
  for (const x of [32, 975]) {
    c.fillStyle = '#ced7d8'
    c.fillRect(x, 10, 13, 605)
    c.fillStyle = '#acbabe'
    for (let i = 20; i < 605; i += 15) c.fillRect(x + 4, i, 4, 8)
  }
  for (const [color, offset] of [
    [aqua, 0],
    [marine, 39],
    [navy, 100],
  ]) {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(45, 438 + offset)
    c.bezierCurveTo(482, 548 + offset, 535, 248 + offset, 975, 367 + offset)
    c.lineTo(975, 617)
    c.lineTo(45, 617)
    c.fill()
  }
  print('SEL FIN', 90, 204, 165, navy)
  print('FINE SALT', 90, 344, 125, marine)
  print('NaCl', 775, 149, 62, aqua)
  print('20 kg', 679, 562, 90, white)
  print('SEL • SALT', 89, 581, 27, white)
  for (const [x, y, width, height] of [flank, end]) {
    const shade = c.createLinearGradient(0, y, 0, y + height)
    for (const [pos, tone] of [
      [0, '#b2c1ca'],
      [0.2, '#e9eeee'],
      [0.63, '#f9f9f3'],
      [1, '#93a2ad'],
    ])
      shade.addColorStop(pos, tone)
    c.fillStyle = shade
    c.fillRect(x, y, width, height)
    c.fillStyle = marine
    c.fillRect(x + 23, y, 63, height)
    c.fillStyle = aqua
    c.fillRect(x + 96, y, 17, height)
    const long = width > 700
    if (long) {
      print('SEL FIN', x + 160, y + 98, 68, navy)
      print('FINE SALT', x + 455, y + 98, 68, marine)
      print('20 kg', x + 814, y + 98, 52, navy)
    } else {
      print('20 kg', x + 148, y + 102, 82, navy)
      print('NaCl', x + 442, y + 94, 43, marine)
    }
  }
  c.fillStyle = '#144a92'
  c.fillRect(...stamp)
  print('CHEP', 649, 911, 119, '#e7eaf0', 345)
  const random = rng(628)
  for (let i = 0; i < 4; ++i) {
    c.fillStyle = ['#1257a9', '#134582', '#1868c7', '#164d9c'][i]
    c.fillRect(256 * i, 957, 256, 67)
    for (let n = 0; n < 75; ++n) {
      c.fillStyle = n % 2 ? '#06254b32' : '#b6d9f327'
      c.fillRect(256 * i + 209 * random(), 957 + 65 * random(), 47 * random(), 2 * random())
    }
  }
}

// Slightly pinched corners and shallow domed shoulders catch highlights
// without modelling granular contents or individual bag collisions.
function buildStack() {
  const pos = [],
    uv = [],
    normal = [],
    indices = []
  const right = new T.Vector3(),
    up = new T.Vector3(),
    v = new T.Vector3()
  function face(points, rect) {
    const base = pos.length / 3
    const [x, y, w, h] = rect
    v.fromArray(points[0])
    right.fromArray(points[1]).sub(v)
    up.fromArray(points[2]).sub(v)
    v.crossVectors(right, up).normalize()
    for (const [px, py, pz, u, t] of points) {
      pos.push(px, py, pz)
      uv.push((x + w * u) / size, 1 - (y + h * t) / size)
      normal.push(v.x, v.y, v.z)
    }
    for (let i = 2; i < points.length; ++i) indices.push(base, base + i - 1, base + i)
  }
  const wood = (i) => (i >= 4 ? [913, 558, 48, 45] : [256 * (i % 4) + 12, 971, 232, 42])
  function timber(x, y, z, w, h, d, shade, printed = false) {
    const a = w / 2,
      b = h / 2,
      c = d / 2
    for (const i of [-1, 1]) {
      const sx = i * a,
        sy = i * b,
        sz = i * c
      face(
        [
          [x - sx, y - b, z + sz, 0, 1],
          [x + sx, y - b, z + sz, 1, 1],
          [x + sx, y + b, z + sz, 1, 0],
          [x - sx, y + b, z + sz, 0, 0],
        ],
        printed && z * i > 0 ? stamp : wood(shade),
      )
      face(
        [
          [x + sx, y - b, z + sz, 0, 1],
          [x + sx, y - b, z - sz, 1, 1],
          [x + sx, y + b, z - sz, 1, 0],
          [x + sx, y + b, z + sz, 0, 0],
        ],
        wood(shade),
      )
      face(
        [
          [x - a, y + sy, z + sz, 0, 1],
          [x + a, y + sy, z + sz, 1, 1],
          [x + a, y + sy, z - sz, 1, 0],
          [x - a, y + sy, z - sz, 0, 0],
        ],
        wood(shade + 1),
      )
    }
  }
  // Nine blocks on three runners. Pocket ceiling matches the contact model.
  const { width, depth } = palletSpec
  const bearer = palletPocket - bearerThickness
  for (const side of [-1, 0, 1]) {
    const x = (side * (width - blockX)) / 2
    timber(x, sole / 2, 0, blockX, sole, depth, 0)
    timber(x, bearer + bearerThickness / 2, 0, blockX, bearerThickness, depth, 1)
    for (const end of [-1, 0, 1]) {
      const z = (end * (depth - blockZ)) / 2
      timber(x, (sole + bearer) / 2, z, blockX, bearer - sole, blockZ, side === 0 ? 1 : 3, side !== 0)
    }
  }
  const board = 0.156
  for (let i = -3; i <= 3; i++) {
    timber(
      0,
      (deck + palletPocket) / 2,
      (i * (depth - board)) / 6,
      width,
      deck - palletPocket,
      board,
      i % 2 ? 2 : 0,
    )
  }
  // This dark inner volume occludes sightlines through the compressed seams.
  const coreX = 0.475,
    coreZ = 0.575
  timber(0, deck + 6 * layer, 0, 2 * coreX, 11.85 * layer, 2 * coreZ, 4)
  const insideCore = ([x, , z]) => Math.abs(x) < coreX && Math.abs(z) < coreZ
  const random = rng(2927)
  function sack(x, y, z, quarter, flip, top, bottom) {
    const hx = 0.298,
      hz = 0.198
    const angle = (quarter * Math.PI) / 2 + flip * Math.PI + 0.013 * (random() - 0.5)
    const co = Math.cos(angle),
      si = Math.sin(angle)
    const ring = (inset, height) => {
      const a = hx - inset,
        b = hz - inset,
        d = 0.026 + inset / 2
      return [
        [-a + d, b],
        [a - d, b],
        [a, b - d],
        [a, -b + d],
        [a - d, -b],
        [-a + d, -b],
        [-a, -b + d],
        [-a, b - d],
      ].map(([u, v]) => [
        x + u * co - v * si,
        y + height,
        z + u * si + v * co,
        0.5 + u / (2 * hx),
        0.5 + v / (2 * hz),
      ])
    }
    const t = 0.015 + random() * 0.006
    const rings = [ring(t, 0), ring(0, 0.021), ring(0.001, 0.061), ring(t, layer)]
    // Horizontal faces inside the stack are hidden.
    if (bottom) face(rings[0].slice().reverse(), lid)
    if (top) face(rings[3], lid)
    const rows = [1, 0.8, 0.2, 0]
    for (let k = 0; k < 8; k++) {
      const next = (k + 1) % 8,
        map = k % 2 ? [12, 648, 12, 110] : k % 4 ? end : flank
      // Build no hidden bag faces within the stack. Retain the top and
      // bottom course seams, as they can be seen looking down or up.
      if (!top && !bottom && insideCore(rings[1][k]) && insideCore(rings[1][next])) continue
      for (let n = 0; n < 3; n++) {
        const lo = rings[n],
          hi = rings[n + 1]
        const p = (v, u, t) => [v[0], v[1], v[2], u, t]
        face(
          [
            p(lo[k], 0, rows[n]),
            p(lo[next], 1, rows[n]),
            p(hi[next], 1, rows[n + 1]),
            p(hi[k], 0, rows[n + 1]),
          ],
          map,
        )
      }
    }
  }
  for (let k = 0; k < 12; k++) {
    const y = deck + layer * k,
      side = k % 2 ? 1 : -1
    for (let i = 0; i < 3; i++) sack(-0.2 * side, y, (i - 1) * 0.4, 0, (k + i) % 2, k === 11, k === 0)
    for (let i = 0; i < 2; i++) sack(0.3 * side, y, (i - 0.5) * 0.6, 1, (k + i + 1) % 2, k === 11, k === 0)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(indices)
  return geo
}

// A single shared ticket sheet for this manifest. The colour channel
// selects one of 24 cells on either an individual mesh or an instance.
const ticket = new T.PlaneGeometry(),
  tickets = new Map()
let sheet, gross
class ShippingTicket extends FreightLabel {
  onBeforeCompile(s) {
    super.onBeforeCompile(s)
    s.uniforms.saltTickets = { value: sheet }
    s.vertexShader =
      'varying vec2 vPaper;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vPaper=uv;')
    s.fragmentShader =
      'uniform sampler2D saltTickets; varying vec2 vPaper;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float idx=floor(diffuseColor.r*32.0+0.5);
      vec2 cell=vec2(mod(idx,4.0),5.0-floor(idx/4.0));
      diffuseColor.rgb=texture2D(saltTickets,(cell+0.015+0.97*vPaper)/vec2(4.0,6.0)).rgb;`,
      )
  }
}
function ticketStock(mass) {
  if (sheet && mass === gross) return
  gross = mass
  sheet ??= texture(1280, 1056, () => {})
  const c = sheet.image.getContext('2d')
  c.fillStyle = '#fcfcf7'
  c.fillRect(0, 0, 1280, 1056)
  const random = rng(482),
    kg = mass.toLocaleString('en-CA', { maximumFractionDigits: 2 })
  for (let i = 0; i < 24; i++) {
    c.save()
    c.translate(320 * (i % 4), 176 * Math.floor(i / 4))
    c.fillStyle = navy
    c.fillRect(7, 5, 306, 39)
    c.fillStyle = '#ffbe46'
    c.fillRect(253, 5, 60, 39)
    c.fillStyle = white
    c.font = 'bold 23px Arial'
    c.fillText('SEL FIN / FINE SALT', 15, 33, 230)
    c.fillStyle = '#152731'
    c.font = 'bold 28px Arial'
    c.fillText(String(i + 1).padStart(2, '0'), 267, 34)
    c.font = 'bold 42px Arial'
    c.fillText(kg + ' kg', 12, 89, 217)
    c.font = 'bold 16px Arial'
    c.fillText('GROSS', 246, 73)
    c.fillText('BRUT', 246, 90)
    c.font = 'bold 18px Arial'
    c.fillText('60 × 20 kg      NET  1,200 kg', 15, 114, 290)
    for (let x = 16; x < 302; x += 3 + random() * 4) c.fillRect(x, 125, 1 + random() * 3, 38)
    c.restore()
  }
  sheet.needsUpdate = true
}
let stack, print, film, shell
export function saltStack(g, p) {
  stack ??= buildStack()
  print ??= new T.MeshStandardMaterial({ map: texture(size, size, atlas), roughness: 0.65 })
  mesh(g, stack, print, 0, 0, 0)
  // Stretch film catches the lights at grazing angles. Only the outer
  // faces draw, and the load beneath writes depth before the film pass.
  shell ??= new T.BoxGeometry(1.007, 0.953, 1.207)
  film ??= new T.MeshStandardMaterial({
    map: texture(256, 256, (c, w, h) => {
      const random = rng(411)
      c.fillStyle = '#ecf4fb39'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 6; i++) {
        c.fillStyle = '#dbeef4a4'
        c.fillRect(0, i * 43, w, 1)
      }
      for (let i = 0; i < 67; i++) {
        c.strokeStyle = '#ffffff4f'
        c.beginPath()
        const y = h * random()
        c.moveTo(0, y)
        c.lineTo(w, y + 12 * (random() - 0.5))
        c.stroke()
      }
    }),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    roughness: 0.28,
  })
  mesh(g, shell, film, 0, deck + 6 * layer, 0).castShadow = false
  ticketStock(p.mass)
  const id = Math.max(0, Math.min(23, (p.lot || 1) - 1))
  if (!tickets.has(id)) {
    const paper = new ShippingTicket({ roughness: 0.72 })
    paper.color.setRGB(id / 32, 1, 1)
    tickets.set(id, paper)
  }
  for (const sign of [-1, 1]) {
    const tag = mesh(g, ticket, tickets.get(id), -sign * 0.146, 0.643, sign * 0.606)
    tag.rotation.y = sign > 0 ? 0 : Math.PI
    tag.scale.set(0.382, 0.21, 1)
    tag.castShadow = false
  }
}
