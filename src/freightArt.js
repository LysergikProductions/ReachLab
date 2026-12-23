// Cargo is batched as direct children of one pallet node. Labels share a
// digit atlas. The tank's local fill plane is carried by its instance colour.
// These material subclasses survive batch() cloning on the truck and in stock.
import { orderLines } from './picker.js'
import { runnerWidth } from './palletDims.js'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { box, cyl, decal, mesh, pi, texture } from './art.js'
import { TANK_FLOOR, TANK_HEIGHT } from './liquid.js'
import { saltStack } from './saltArt.js'
import { emptyChep } from './chepArt.js'

const black = 0x202931,
  steel = 0xaab6bf,
  oak = 0xc69b62
const signGeo = new T.PlaneGeometry()
let atlas
function digits() {
  return (atlas ??= texture(1024, 128, (c, w, h) => {
    c.fillStyle = '#fffdf1'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#1b2834'
    c.font = 'bold 109px Arial'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    for (const [i, d] of [...'0123456789kg'].entries()) c.fillText(d, ((i + 0.5) * w) / 12, 67, w / 12 - 8)
  }))
}
// A different texture for each mass would turn every rack label into a draw.
// One 4-digit field, left-padded with blank cells, plus the kg suffix.
class MassPlate extends T.MeshStandardMaterial {
  onBeforeCompile(shader) {
    shader.uniforms.digits = { value: digits() }
    shader.vertexShader =
      'varying vec2 vTicket;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vTicket=uv;`,
      )
    shader.fragmentShader =
      'uniform sampler2D digits; varying vec2 vTicket;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      float m=floor(diffuseColor.r * 4096.0 + .5);
      vec2 xy=vec2(vTicket.x*6.65 - .22,(vTicket.y-.45)*1.32 + .5);
      bool gap=xy.x>4. && xy.x<4.24;
      if(xy.x>=4.24) xy.x-=.24;
      float n=floor(xy.x);
      float pow10=pow(10.,max(0.,3.-n));
      float symbol=n<4. ? mod(floor(m/pow10),10.) : 6.+n;
      vec2 glyphUV=vec2((symbol+.04+.92*fract(xy.x))/12.,xy.y);
      vec2 field=xy*vec2(.92/12.,1.);
      vec3 ink=textureGrad(digits,glyphUV,dFdx(field),dFdy(field)).rgb;
      bool printGlyph=!gap && xy.y>0. && xy.y<1. && n>=0. && n<6. && (n>=3. || m>=pow10);
      diffuseColor.rgb=printGlyph ? ink : vec3(1.,.982,.880);
      if (vTicket.y>.865) diffuseColor.rgb=vec3(.02,.11,.155);
      if (vTicket.y>.865 && vTicket.x<.23) diffuseColor.rgb=vec3(.98,.48,.018);`,
      )
  }
}
const weights = new Map()
function weight(g, p, x, y, z, w, angle = 0) {
  const m = Math.round(p.mass)
  if (!(m > 0 && m <= 9999)) return
  if (!weights.has(m)) {
    const paper = new MassPlate({ roughness: 0.77 })
    paper.color.setRGB(m / 4096, 1, 1)
    weights.set(m, paper)
  }
  const label = mesh(g, signGeo, weights.get(m), x, y, z)
  label.scale.set(w, w * 0.31, 1)
  label.rotation.y = angle
  label.castShadow = false
}

// A closed, opaque polyethylene tank. Tint the wet part of the wall in
// object space, avoiding sorting problems with multiple transparent cages.
// The same inclined, volume-corrected plane is used by the slosh solver.
class TankSkin extends T.MeshStandardMaterial {
  onBeforeCompile(shader) {
    shader.vertexShader =
      'varying vec3 vWall;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vWall=position;`,
      )
    shader.fragmentShader =
      'varying vec3 vWall;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `
      #include <color_fragment>
      vec3 plane=diffuseColor.rgb;
      float h=clamp(plane.x+dot(plane.yz-vec2(1.),vWall.xz),${TANK_FLOOR.toFixed(6)},${(TANK_FLOOR + TANK_HEIGHT).toFixed(6)});
      float dy=vWall.y-h;
      float aa=max(.0015,fwidth(dy)*.65);
      float wet=1.-smoothstep(-aa,aa,dy);
      vec3 tint=mix(vec3(.35,.61,.73),vec3(.48,.74,.82),vWall.y);
      float edge=1.-smoothstep(.002,.005+aa,abs(dy));
      diffuseColor.rgb=mix(vec3(.882,.897,.9),tint,wet)*(1.-.32*edge);`,
      )
  }
}
const bottle = new RoundedBoxGeometry(0.927, 0.936, 1.104, 1, 0.066)
bottle.translate(0, TANK_FLOOR + TANK_HEIGHT / 2, 0)
const channel = new T.Color()
const carried = new WeakMap()
function encode(p, c) {
  const h = p.surfaceY ?? TANK_FLOOR + (TANK_HEIGHT * (p.fill ?? 100)) / 100
  return c.setRGB(h, 1 + (p.slopeX || 0), 1 + (p.slopeZ || 0))
}
export function updateTankArt(parent, p) {
  const surface = carried.get(parent)
  if (surface) encode(p, surface.color)
}
export function updateStockTank(node, p, item) {
  if (item.tank) {
    const { batch, i } = item.tank
    batch.setColorAt(i, encode(p, channel))
    batch.instanceColor.needsUpdate = true
  } else updateTankArt(node, p)
}
export const tankMesh = (m) => m.geometry === bottle

// Octagonal perimeter bars share one mitered mesh, including the corner
// pieces. Reuse both the cage and the cold-rolled rim profile across stock.
function hoop() {
  const points = [],
    indices = []
  for (const [dx, dz] of [
    [1, 0.94],
    [0.93, 1],
    [-0.93, 1],
    [-1, 0.94],
    [-1, -0.94],
    [-0.93, -1],
    [0.93, -1],
    [1, -0.94],
  ]) {
    const i = points.length / 3
    for (const [r, h] of [
      [1, -1],
      [1, 1],
      [0.968, 1],
      [0.968, -1],
    ])
      points.push(dx * 0.499 * r, h * 0.009, dz * 0.599 * r)
    for (let j = 0; j < 4; j++) {
      const a = i + j,
        b = i + ((j + 1) % 4)
      indices.push(a, b, (a + 4) % 32, b, (b + 4) % 32, (a + 4) % 32)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}
const cage = hoop()
function tote(g, p, hero, barcode) {
  let surface = carried.get(g.parent)
  if (!surface || g.parent.name === 'stock') {
    surface = new TankSkin({ roughness: 0.48 })
    carried.set(g.parent.name === 'stock' ? g : g.parent, surface)
  }
  encode(p, surface.color)
  mesh(g, bottle, surface, 0, 0, 0)
  for (const y of [0.168, 0.36, 0.545, 0.731, 0.916, 1.124]) mesh(g, cage, steel, 0, y, 0, 'metal')
  for (const side of [-1, 1]) {
    for (let i = -3; i <= 3; i++) box(g, steel, 0.48 * side, 0.644, 0.173 * i, 0.014, 0.958, 0.014, 'metal')
    for (let i = -2; i <= 2; i++) box(g, steel, 0.188 * i, 0.644, 0.58 * side, 0.014, 0.958, 0.014, 'metal')
    for (const x of [-0.462, 0.462]) box(g, steel, x, 0.644, 0.575 * side, 0.016, 0.96, 0.016, 'metal')
    box(g, steel, 0, 1.125, 0.256 * side, 0.965, 0.017, 0.034, 'metal')
    box(g, steel, 0.49 * side, 0.781, -0.031, 0.015, 0.222, 0.405, 'metal')
    weight(g, p, 0.499 * side, 0.809, -0.03, 0.345, (side * pi) / 2)
    box(g, steel, 0, 0.731, 0.59 * side, 0.604, 0.37, 0.016, 'metal')
    decal(g, barcode, -0.153 * side, 0.818, 0.599 * side, 0.221, 0.14, side > 0 ? 0 : pi)
    weight(g, p, 0.141 * side, 0.818, 0.599 * side, 0.292, side > 0 ? 0 : pi)
    box(g, black, 0.152 * side, 0.609, 0.599 * side, 0.237, 0.042, 0.0015)
    box(g, 0xfac234, 0.226 * side, 0.609, 0.6 * side, 0.069, 0.031, 0.0015)
  }
  cyl(g, black, 0, 1.116, 0, 0.113, 0.031)
  cyl(g, 0xca3f2b, 0, 1.144, 0, 0.102, 0.032)
  box(g, 0xe45942, 0, 1.158, 0, 0.162, 0.004, 0.019)
  // The test unit is loaded with the outlet facing away from the mast.
  // Keep its orientation when transferring between stock and forks.
  const outlet = p.id === 1000 ? -1 : 1
  if (hero) {
    for (let j = 0; j < 10; j++)
      box(
        g,
        0x83939d,
        -0.254 * outlet,
        0.225 + j * 0.088,
        0.554 * outlet,
        j % 2 ? 0.055 : 0.115,
        0.005,
        0.005,
      )
  }
  // Recessed discharge, lever and yellow cap on the short side.
  box(g, black, 0, 0.252, 0.55 * outlet, 0.155, 0.169, 0.033)
  cyl(g, black, 0, 0.239, 0.562 * outlet, 0.068, 0.062, 'z')
  cyl(g, 0xffbd27, 0, 0.239, 0.587 * outlet, 0.047, 0.024, 'z')
  box(g, 0x505b64, 0.029, 0.321, 0.57 * outlet, 0.121, 0.018, 0.032, 'metal')
}
const drumProfile = [
  [0, 0],
  [0.29, 0],
  [0.29, 0.017],
  [0.279, 0.026],
  [0.279, 0.241],
  [0.29, 0.253],
  [0.29, 0.267],
  [0.279, 0.279],
  [0.279, 0.6],
  [0.29, 0.607],
  [0.29, 0.633],
  [0.279, 0.64],
  [0.279, 0.85],
  [0.286, 0.861],
  [0.286, 0.875],
  [0.265, 0.875],
  [0.265, 0.861],
  [0, 0.861],
]
const drumBody = new T.LatheGeometry(drumProfile.map((v) => new T.Vector2(...v)), 16)
// The compliant lining fills the recess between hoops when the gripper
// closes on the wall. Find the highest point under the full pad height.
export function liningDepth(p) {
  const height = p.gripHeight ?? 0.6,
    low = height - 0.0145,
    high = height + 0.0545
  let r = 0.279
  for (let i = 1; i < drumProfile.length; i++) {
    const [a, y] = drumProfile[i - 1],
      [b, end] = drumProfile[i]
    if (end < low || y > high || y === end) continue
    const t = ((a > b ? Math.max(low, y) : Math.min(high, end)) - y) / (end - y)
    r = Math.max(r, a + t * (b - a))
  }
  return (0.29 - r) * ((p.diameter ?? 0.58) / 0.58)
}
// A simpler rib profile for the racked pairs keeps their triangle count
// close to a stack of boxes while retaining the same silhouette and mass.
const stockDrum = new T.LatheGeometry(
  [
    [0, 0],
    [0.288, 0],
    [0.279, 0.224],
    [0.29, 0.26],
    [0.279, 0.284],
    [0.279, 0.597],
    [0.29, 0.62],
    [0.279, 0.646],
    [0.289, 0.875],
    [0, 0.875],
  ].map((v) => new T.Vector2(...v)),
  12,
)
function barrel(g, p, y, z, c, hero, barcode, single = false) {
  const body = mesh(g, hero || single ? drumBody : stockDrum, c, 0, y, z, 'metal')
  body.rotation.y = hero || single ? 0 : pi / 12
  const rim = single ? 0x9ca9b8 : steel
  if (hero || single) {
    cyl(g, rim, 0, y + 0.864, z, 0.29, 0.023, 'y', 'metal')
    cyl(g, single ? 0xe2e4ed : c, 0, y + 0.875, z, 0.266, 0.003)

    cyl(g, black, 0.176, y + 0.877, z, 0.033, 0.004)
    cyl(g, 0xb8bec6, 0.176, y + 0.879, z, 0.028, 0.002, 'y', 'metal')
    cyl(g, steel, -0.188, y + 0.878, z, 0.016, 0.004, 'y', 'metal')
  }
  // Small flat-backed receiving tag at the near side of the curved shell.
  if (hero || single)
    for (const side of [-1, 1]) {
      box(g, 0xe3e5dc, side * 0.269, y + 0.439, z, 0.021, 0.206, 0.253)
      if (single) weight(g, p, side * 0.2805, y + 0.478, z, 0.23, (side * pi) / 2)
      decal(
        g,
        barcode,
        side * 0.2805,
        y + (single ? 0.393 : 0.44),
        z,
        0.154,
        single ? 0.082 : 0.105,
        (side * pi) / 2,
      )
    }
}
function drums(g, p, hero, barcode) {
  const color = [0x155c86, 0x913937, 0x158575, 0x255887][p.id % 4] || 0x155c86
  for (const end of [-1, 1]) {
    barrel(g, p, 0.15, 0.299 * end, color, hero, barcode)
    // End stops, chocks and two bands retain the pair as a single unit.
    for (const x of [-0.326, 0.326]) box(g, 0x966535, x, 0.198, 0.299 * end, 0.079, 0.096, 0.543)
    box(g, oak, 0, 0.192, 0.567 * end, 0.918, 0.084, 0.062)
    box(g, 0xf7dc82, 0, 0.415, 0.582 * end, 0.465, 0.133, 0.027)
    weight(g, p, 0, 0.415, 0.597 * end, 0.348, end > 0 ? 0 : pi)
    for (const side of [-1, 1]) {
      const band = box(g, 0x23313c, 0.361 * side, 0.59, 0.299 * end, 0.009, 0.916, 0.034)
      band.rotation.z = side * 0.188
    }
    box(g, 0x23313c, 0, 1.035, 0.299 * end, 0.56, 0.009, 0.034)
  }
}
function crate(g, p, hero, barcode) {
  const timber = [0xc3986b, 0xb68b53, 0xb9986e, 0xd9b883][p.id % 4] ?? oak
  const join = 0xe5c08a
  box(g, timber, 0, 0.54, 0, 0.918, 0.773, 1.118)
  for (const side of [-1, 1]) {
    for (const end of [-1, 1]) box(g, join, 0.447 * side, 0.541, 0.547 * end, 0.088, 0.79, 0.088)
    for (const y of [0.198, 0.89]) {
      box(g, join, 0.478 * side, y, 0, 0.04, 0.092, 1.169)
      box(g, join, 0, y, 0.58 * side, 0.94, 0.092, 0.04)
    }
    if (hero) for (const x of [-0.31, 0.31]) box(g, 0x8a6741, x, 0.545, 0.56 * side, 0.008, 0.628, 0.003)
    if (hero) for (const z of [-0.31, 0, 0.31]) box(g, 0x956a41, 0.46 * side, 0.545, z, 0.003, 0.626, 0.008)
    box(g, join, 0, 0.542, 0.58 * side, 0.945, 0.089, 0.034).rotation.z = 0.65 * side
    box(g, join, 0.478 * side, 0.542, 0, 0.033, 0.089, 1.116).rotation.x = 0.54 * side
    weight(g, p, 0.143 * side, 0.372, 0.564 * side, 0.286, side > 0 ? 0 : pi)
    decal(g, barcode, -0.171 * side, 0.728, 0.564 * side, 0.22, 0.139, side > 0 ? 0 : pi)
    weight(g, p, 0.464 * side, 0.359, -0.157 * side, 0.356, (side * pi) / 2)
    box(g, 0x79583c, 0.267 * side, 0.928, 0, 0.011, 0.002, 1.11)
    box(g, 0x354052, 0.336 * side, 0.54, 0, 0.024, 0.798, 1.202)
    if (hero)
      for (const z of [-0.489, 0.489])
        for (const y of [0.2, 0.89]) box(g, 0x737775, 0.499 * side, y, z, 0.002, 0.014, 0.014)
  }
}
function cartons(g, p, hero, detail, barcode) {
  const id = p.id ?? 0
  const base = hero
    ? 0xd4a16a
    : [0xbc8956, 0xe5c59f, 0xb88e62, 0xdcb277, 0xcca77e, 0x997455, 0xaeaa9f][id % 7]
  const belt = hero ? 0x21414b : [0x465653, 0xf2ede1, 0x27384b, 0x353638, 0x19736c][id % 5]
  const seam = 0x916944
  const rows = hero ? 3 : 2 + (id % 3),
    count = hero ? 2 : 2 + (id % 2)
  const h = 1.05 / rows,
    w = 0.978 / count
  if (hero || detail) {
    box(g, seam, 0, 0.672, 0, 0.958, 1.035, 1.134)
    for (let k = 0; k < rows; k++)
      for (let i = 0; i < count; i++)
        for (const end of [-1, 1]) {
          const x = (i - (count - 1) / 2) * w,
            y = 0.15 + (k + 0.5) * h
          box(g, (k * count + i + id) % 5 ? base : 0xd7b48b, x, y, end * 0.291, w - 0.005, h - 0.006, 0.576)
          if (hero && k === rows - 1) box(g, 0xb58a57, x, 1.198, end * 0.291, 0.037, 0.003, 0.569)
        }
  } else {
    box(g, base, 0, 0.675, 0, 0.978, 1.05, 1.158)
    for (let j = 1; j < rows; j++) box(g, seam, 0, 0.15 + j * h, 0, 0.981, 0.008, 1.163)
    for (let j = 1; j < count; j++) box(g, seam, j * w - 0.489, 0.674, 0, 0.006, 1.047, 1.16)
  }
  for (const side of [-1, 1]) {
    box(g, belt, 0.313 * side, 0.68, 0, 0.024, 1.058, 1.17)
    if (hero || detail) box(g, belt, 0, 0.68, 0.307 * side, 0.985, 1.058, 0.023)
    weight(g, p, 0, 0.728, 0.586 * side, 0.368, side > 0 ? 0 : pi)
    decal(g, barcode, -0.112 * side, 0.946, 0.586 * side, 0.202, 0.131, side > 0 ? 0 : pi)
    if (hero || detail) {
      decal(g, barcode, 0.495 * side, 0.364, -0.115, 0.223, 0.143, (side * pi) / 2)
      weight(g, p, 0.495 * side, 0.825, 0, 0.365, (side * pi) / 2)
    }
  }
}
export function drawFreight(g, p, hero, detail, barcode) {
  if (p.kind === 'salt') return saltStack(g, p)
  if (p.kind === 'chep') return emptyChep(g, p)
  if (p.kind === 'drum') {
    // The reference mesh is 580 mm over its hoops. Keep the 880 mm
    // height and the same node transform on the truck and in stock.
    const scale = (p.diameter ?? 0.58) / 0.58
    g.scale.set(scale, 1, scale)
    barrel(g, p, 0, 0, 0x21222b, true, barcode, true)
    weight(g, p, 0, 0.408, 0.281, 0.217)
    return
  }
  const ibc = p.kind === 'ibc'
  for (const x of [-0.445, 0, 0.445]) {
    // The steel teeth contact the upright timber above the sole board.
    // Give that timber the same faces as the collision shape and jaws.
    const centre = x === 0 && !ibc ? runnerWidth(p) : 0
    box(g, ibc ? black : 0xae7c44, x, centre ? .0725 : .073, 0,
      centre || .094, centre ? .109 : .108, centre ? 1.2 : 1.185)
    box(g, ibc ? 0x384048 : oak, x, 0.009, 0, centre || .11, 0.018, 1.2)
  }
  if (ibc) box(g, black, 0, 0.1385, 0, 1, 0.023, 1.2)
  else if (hero || detail)
    for (let i = 0; i < 8; i++) box(g, i % 2 ? oak : 0xd1a467, 0, 0.1385, (i - 3.5) * 0.153, 1, 0.023, 0.129)
  else box(g, oak, 0, 0.1385, 0, 1, 0.023, 1.2)
  if(p.cases||p.source!=null){
    const indices=p.cases??(p.picked?[]:[p.source])
    for(const i of indices){
      const line=orderLines[i],x=p.cases?line.slotX:0,z=p.cases?line.slotZ:.391
      const w=.444,d=.360
      box(g,0xb27d48,x,.3,z,w,.299,d)
      box(g,0xd6a266,x,.449,z,w-.003,.004,d-.002)
      box(g,line.colour,x,.300,z,w+.001,.085,d+.001)
      box(g,0xe9c78a,x,.452,z,.039,.002,d)
      box(g,0xe9c78a,x,.419,z+d/2,.039,.064,.001)
      box(g,0xe9c78a,x,.419,z-d/2,.039,.064,.001)
      const tag=caseLabel(i)
      decal(g,tag,x,.304,z+.181,.321,.123)
      decal(g,tag,x,.304,z-.181,.321,.123,pi)
      decal(g,tag,x,.454,z,.29,.111,0,-pi/2)
    }
    return
  }
  if (ibc) tote(g, p, hero, barcode)
  else if (p.kind === 'drums') drums(g, p, hero, barcode)
  else if (p.kind === 'crate') crate(g, p, hero, barcode)
  else cartons(g, p, hero, detail, barcode)
}

const caseLabels=[]
function caseLabel(i){
  const line=orderLines[i]
  return caseLabels[i]??=new T.MeshStandardMaterial({map:texture(512,196,(c)=>{
    c.fillStyle='#fbf7e9';c.fillRect(0,0,512,196)
    c.fillStyle='#'+line.colour.toString(16).padStart(6,'0')
    c.fillRect(0,0,18,196)
    c.fillStyle='#172733';c.font='900 65px Arial'
    c.fillText(line.bin,36,73)
    c.font='bold 39px Arial';c.fillText(line.sku.toUpperCase(),37,122)
    c.font='bold 35px Arial';c.fillText(line.kg+' kg',379,69)
    for(let j=0;j<92;j++)c.fillRect(39+j*4.7,139,1+(j*7+i*19)%3,37)
  })})
}
