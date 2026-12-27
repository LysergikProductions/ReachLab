import { lensOnMast, mastLens } from './reachCamera.js'
import { reachConsole } from './reachCab.js'
import { createReachDisplay, createDockDisplay, displayOff, previewWindow } from './reachDisplay.js'
import { mastExtension } from './mast.js'
import { dockConsole } from './dockCab.js'
import * as T from 'three'
import { V, group, rod, box, cyl, mesh, roundBox, texture, decal, connect } from './art.js'
import { bakeTrim } from './trim.js'
import { operatorConsole, updateConsole } from './operator.js'
import { face, forkRot } from './inertia.js'
import { truck as spec } from './spec.js'
const black = 0x1c2127,
  rubber = 0x14181d,
  steel = 0x555e67,
  edge = 0x353d45
const lit = (map, transparent = false) =>
  new T.MeshBasicMaterial({ map, fog: false, transparent, toneMapped: false, depthWrite: !transparent })
// The 4250 operator stands against the right side pad facing across
// the truck. Move only the eye box. Fixed hardware is in chassis space.
const dockOffset = new V(.198, -.104, -.203)
export function placeInCab(point, s) {
  if(s.picker){
    point.sub(homeEye())
    point.set(point.x,1.704+point.y,Math.max(.086,Math.min(.363,.148+point.z)))
    return point.applyQuaternion(forkRot(s)).add(face(s))
  }
  if (s.cfg.truck === '4250') point.add(dockOffset)
  return point
}
// A shallow crowned cantilever. The narrow faces of the roof blades
// look down toward the centre of the operator compartment.
export function beam(g, x, width, depth, rake, outer, start = -0.728, length = 1.052, crown = 2.372) {
  if (length === 1.052 || length === 1.022) {
    // Bevelled, cambered guard steel. Add longitudinal sections so the
    // upper and lower flange catch a smooth highlight along the crown.
    const n=28, vertices=[], triangles=[]
    const section=[], w=width/2, h=depth/2, bevel=outer?.005:.0025
    for(const [j,[a,b]] of [[1,-1],[1,1],[-1,1],[-1,-1]].entries()){
      for(let i=0;i<=4;i++){
        const t=(j-1+i/4)*Math.PI/2
        section.push([a*(w-bevel)+bevel*Math.cos(t),b*(h-bevel)+bevel*Math.sin(t)])
      }
    }
    const m=section.length
    for(let i=0;i<=n;i++){
      const z=start+length*i/n, y=crown-.046*(i*2/n-1)**2-h
      for(const [a,b] of section)vertices.push(x+a+rake*b,y+b,z)
      if(i)for(let j=0;j<m;j++){
        const a=(i-1)*m+j,b=(i-1)*m+(j+1)%m
        triangles.push(a,b,a+m,b,b+m,a+m)
      }
    }
    for(let j=1;j<m-1;j++)triangles.push(0,j+1,j,n*m,n*m+j,n*m+j+1)
    const geo=new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(vertices,3))
    geo.setIndex(triangles);geo.computeVertexNormals()
    mesh(g,geo,new T.MeshStandardMaterial({color:outer?0x24272c:0x373b40,roughness:.42,metalness:.23}),0,0,0)
    return
  }
  const section = [],
    triangles = []
  for (let i = 0; i <= 8; i++) {
    const u = i / 8,
      z = start + u * length,
      top = crown - 0.046 * (u * 2 - 1) ** 2
    const centre = top - depth * 0.5
    for (const [dx, dy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ])
      section.push(x + (width * dx) / 2 + (rake * dy * depth) / 2, centre + (depth * dy) / 2, z)
    if (!i) continue
    for (let j = 0; j < 4; j++) {
      const a = 4 * (i - 1) + j,
        b = 4 * (i - 1) + ((j + 1) % 4)
      triangles.push(a, b, a + 4, b, b + 4, a + 4)
    }
  }
  triangles.push(0, 2, 1, 0, 3, 2, 32, 33, 34, 32, 34, 35)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(section, 3))
  geo.setIndex(triangles)
  const shape = geo.toNonIndexed()
  shape.computeVertexNormals()
  const piece = new T.Mesh(
    shape,
    new T.MeshStandardMaterial({ color: outer ? black : edge, roughness: 0.64, metalness: 0.26 }),
  )
  piece.castShadow = piece.receiveShadow = true
  g.add(piece)
}
export function placard() {
  return lit(
    texture(192, 620, (c, w, h) => {
      c.fillStyle = '#14181e'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#e65135'
      c.fillRect(4, 6, 184, 52)
      c.fillStyle = '#171c20'
      c.font = '900 27px Arial'
      c.fillText('▲ WARNING', 10, 41, 170)
      c.lineWidth = 3
      c.lineJoin = c.lineCap = 'round'
      const line = (...pts) => {
        c.beginPath()
        c.moveTo(pts[0], pts[1])
        for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1])
        c.stroke()
      }
      const person = () => {
        c.beginPath()
        c.arc(0, -11, 6, 0, Math.PI * 2)
        c.stroke()
        line(-9, 8, -8, 0, 0, -2, 8, 0, 9, 8)
        line(-4, 1, -4, 16)
        line(4, 1, 4, 16)
      }
      for (const [i, lines] of [
        ['Authorized', 'operators', 'only'],
        ['Read the', 'operator', 'manual'],
        ['Observe', 'capacity', 'plate'],
        ['Keep clear', 'of mast'],
        ['Check', 'overhead', 'clearance'],
        ['Stay inside', 'compartment'],
      ].entries()) {
        const y = 106 + i * 89
        c.fillStyle = '#eef0ec'
        c.font = 'bold 20px Arial'
        lines.forEach((t, j) => c.fillText(t, 69, y + 7 + (j - (lines.length - 1) / 2) * 22, 115))
        c.save()
        c.translate(34, y)
        c.strokeStyle = '#ffbc55'
        if (i === 0 || i === 5) {
          person()
          if (i === 0) {
            c.beginPath()
            c.arc(0, 0, 23, 0, Math.PI * 2)
            c.stroke()
          } else line(-20, -14, -20, 21, 20, 21, 20, -14)
        } else if (i === 1) {
          line(0, 15, -20, 10, -20, -15, 0, -10, 20, -15, 20, 10, 0, 15, 0, -10)
        } else if (i === 2) {
          c.strokeRect(-21, -16, 42, 32)
          c.fillStyle = '#ffbc55'
          c.font = 'bold 21px Arial'
          c.fillText('kg', -12, 6)
        } else if (i === 3) {
          line(-20, -21, -20, 21, -12, 21, -12, -21, -20, -21)
          line(-6, -9, 4, 0, -6, 9)
          line(20, -9, 10, 0, 20, 9)
        } else {
          line(-20, -21, 20, -21)
          line(0, -13, 0, 14)
          line(-8, -5, 0, -13, 8, -5)
          line(-8, 6, 0, 14, 8, 6)
          line(-20, 21, 20, 21)
        }
        c.restore()
        c.fillStyle = '#586269'
        c.fillRect(10, y + 43, 172, 2)
      }
      c.fillStyle = '#e84a38'
      c.fillRect(8, 604, 176, 6)
    }),
  )
}
export function operatorGuard(parent) {
  const g = group(parent)
  for (const side of [-1, 1]) {
    beam(g, 0.481 * side, 0.082, 0.112, 0, true)
    for (let j = 0; j < 3; j++) {
      // Aim the thin edge towards the nominal eye box and keep a slot
      // over the centreline. Dimensions are visual estimates.
      const x = side * (0.097 + 0.135 * j)
      beam(g, x, 0.016, 0.042, (x - homeEye().x) / 0.423, false)
    }
    // Mast-mounted cheek plates, steel pivots and the two work lamps.
    roundBox(g, black, 0.404 * side, 2.255, -0.745, 0.052, 0.212, 0.348, 0.016)
    box(g, edge, 0.42 * side, 2.21, -0.677, 0.078, 0.077, 0.17)
    for (const y of [2.195, 2.297]) {
      cyl(g, steel, 0.435 * side, y, -0.796, 0.018, 0.01, 'x', 'metal')
      cyl(g, 0xadb0ae, 0.405 * side, y, -0.569, 0.009, 0.01, 'z', 'metal')
    }
    roundBox(g, black, 0.437 * side, 2.192, -0.697, 0.078, 0.062, 0.084, 0.013)
    box(g, 0xfff6dc, 0.437 * side, 2.192, -0.741, 0.058, 0.043, 0.006)
    // Side clamps retain the transparent guard in the operator footage.
    for (const y of [1.171, 1.586]) {
      roundBox(g, black, 0.399 * side, y, -0.635, 0.075, 0.053, 0.101, 0.008)
      cyl(g, steel, 0.398 * side, y, -0.581, 0.009, 0.014, 'z', 'metal')
    }
  }
  roundBox(g, black, 0, 2.296, -0.701, 1.001, 0.065, 0.056, 0.009)
  roundBox(g, black, 0, 2.281, 0.312, 1.042, 0.092, 0.051, 0.012)
  const pane=new T.MeshStandardMaterial({color:0xadc6cb,opacity:.052,transparent:true,
    roughness:.23,metalness:.03,depthWrite:false})
  const glass=box(g,pane,0,1.446,-.606,.790,.588,.007)
  glass.name='Clear mast screen'
  glass.castShadow=glass.receiveShadow=false
  for(const k of [-1,1]){
    roundBox(g,black,k*.395,1.449,-.605,.014,.601,.018,.005)
    roundBox(g,black,k*.333,1.432,-.594,.111,.432,.016,.007)
  }
  decal(g,placard(),-.333,1.432,-.585,.104,.357)
  const notices=texture(362,1232,(c,w,h)=>{
    c.fillStyle='#25292e';c.fillRect(0,0,w,h)
    c.fillStyle='#e9eaea';c.font='bold 42px Arial'
    c.fillText('REACHWORKS',19,66,321)
    c.fillStyle='#db472b';c.fillRect(16,95,330,12)
    const labels=[['TRAVEL','Move the handle','to drive. Release','to coast.'],['STEERING','Turn the disc','with A and D.'],
      ['LIFT','Use the thumb','roller to raise','and lower.'],['REACH','Use the two red','finger switches.'],
      ['TILT / SHIFT','Use the rocker','in four directions.'],['SIMULATOR','Press H for the','control guide.']]
    for(const [i,[label,...lines]] of labels.entries()){
      const y=i*177+170
      c.font='bold 30px Arial';c.fillStyle='#f4f2ea';c.fillText(label,24,y,310)
      c.font='27px Arial';c.fillStyle='#d6dbdb'
      for(const [k,text] of lines.entries())c.fillText(text,25,y+37+k*31,302)
      c.fillStyle='#74777a';c.fillRect(24,y+135,304,2)
    }
  })
  decal(g,lit(notices),.333,1.432,-.585,.104,.357)
  for(const x of [-.37,.37]) for(const y of [1.246,1.625])
    cyl(g,steel,x,y,-.583,.004,.005,'z','metal')
  roundBox(g,edge,0,1.736,-.605,.802,.009,.011,.004)
  roundBox(g, edge, 0, 1.098, -0.5, 1.057, 0.146, 0.362, 0.052)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) box(g, rubber, side * (0.31 + 0.026 * j), 1.172, -0.467, 0.013, 0.004, 0.142)
    roundBox(g, black, 0.468 * side, 1.109, -0.35, 0.089, 0.096, 0.295, 0.028)
  }
  // Double handrails finish at the mast instead of continuing to the roof.
  for (const side of [-1, 1]) {
    const rail=new T.CurvePath()
    const v=(y,z)=>new V(side*.493,y,z)
    rail.add(new T.LineCurve3(v(.744,-.602),v(1.247,-.602)))
    rail.add(new T.QuadraticBezierCurve3(v(1.247,-.602),v(1.298,-.602),v(1.298,-.653)))
    rail.add(new T.LineCurve3(v(1.298,-.653),v(1.298,-.752)))
    mesh(g,new T.TubeGeometry(rail,44,.0155,14),black,0,0,0)
    rod(g,black,[side*.494,1.298,-.752],[side*.396,1.298,-.752],.032,true)
    cyl(g,rubber,side*.493,1.174,-.602,.022,.031)
    cyl(g,steel,side*.413,1.298,-.752,.024,.016,'x','metal')
    // Cable and retaining clips run behind the cantilever shoulder.
    const path=new T.CatmullRomCurve3([v(2.298,-.652),v(2.266,-.63),v(2.249,-.580),v(2.256,-.497),v(2.264,-.454)])
    mesh(g,new T.TubeGeometry(path,18,.006,8),rubber,0,0,0)
    for(const z of [-.605,-.478])roundBox(g,steel,side*.493,2.261,z,.026,.022,.012,.003,'metal')
  }
  bakeTrim(g)
}
export function mastDetail(g, j) {
  // The chain pin faces sit flush in the plate. Omit the barrel and
  // buried back face of each pin before merging the chain into the rail.
  const disc = j === 2 ? new T.CircleGeometry(0.005, 8) : null
  const pin = j === 2 ? new T.MeshStandardMaterial({color: 0x90928b, metalness: 0.49, roughness: 0.39}) : null
  for (const side of [-1, 1]) {
    if (j === 0) {
      for (let n = 0; n < (side < 0 ? 4 : 2); n++) {
        const x = side * (0.322 + n * 0.016)
        cyl(g, rubber, x, 1.655, -0.680, 0.0076, 3.119)
        for (const h of [0.58, 1.67, 2.685]) cyl(g, steel, x, h, -0.680, 0.0092, 0.036, 'y', 'metal')
      }
      for (const y of [0.292, 0.791, 1.296, 1.794, 2.605, 3.046]) {
        box(g, edge, side * 0.344, y, -0.665, 0.082, 0.026, 0.018)
        cyl(g, 0xb6bab6, side * 0.344, y, -0.653, 0.0065, 0.009, 'z', 'metal')
      }
      cyl(g, steel, side * 0.307, 2.79, -0.745, 0.025, 0.057, 'y', 'metal')
      cyl(g, black, side * 0.307, 2.826, -0.745, 0.023, 0.021)
    }
    if (j === 2) {
      // Alternating cheeks and pins on a continuous lift chain.
      const x = side * 0.212
      box(g, black, x, 1.683, -0.776, 0.023, 3.1, 0.017)
      for (let n = 0; n < 96; n++) {
        const y = 0.145 + n * 0.032
        box(g, n % 2 ? 0x454b50 : 0x5f676d, x, y, -0.763, 0.02, 0.029, 0.01)
        const face = new T.Mesh(disc, pin)
        face.position.set(x, y + 0.006, -0.757)
        face.castShadow = face.receiveShadow = true
        g.add(face)
      }
      for (const y of [3.195, 0.137]) {
        cyl(g, steel, x, y, -0.745, 0.051, 0.033, 'x', 'metal')
        cyl(g, black, x, y, -0.745, 0.055, 0.02, 'x')
        cyl(g, 0xadb0ad, side * 0.193, y, -0.745, 0.016, 0.02, 'x', 'metal')
      }
    }
  }
}
// Match the load readout, including loose pallets still supported by the blades.
export const emptyForks = s => !s.load && !s.pickup?.box
export const forkLens = Object.freeze({ fov: 52, near: .021, far: 100 })
const lensHeight = 0.098, lensForward = 0.013
const sideLens = (s) => (s.load ? 0.538 + (s.load.dx || 0) : 0)
export function monitorCamera(s, cam, followForkTilt = false) {
  cam.quaternion.copy(s.q)
  const rotation = followForkTilt && forkRot(s)
  if (rotation) cam.quaternion.multiply(rotation)
  if (s.dock) {
    const offset = new V(sideLens(s), lensHeight, -lensForward)
    if (rotation) offset.applyQuaternion(rotation)
    cam.position.copy(s.world(face(s).add(offset)))
  } else {
    // Optional electronic tilt changes aim around the fixed optical centre.
    // Nothing on the moving head, including a newly seated load, moves it.
    cam.position.copy(s.world(lensOnMast(s)))
  }
  cam.updateMatrixWorld()
}

// A straight, level, unloaded tip with the current reach and tool.
// The reference never follows tilt, load motion or blade deflection.
const neutralDepth = (length, s) => s?.dock ? length - lensForward : length + (s?.reach || 0) + mastLens.z
export const neutralGuideY = (cam, length = spec.forkLength, s) =>
  -cam.projectionMatrix.elements[5] * (s?.dock ? lensHeight : mastLens.y) / neutralDepth(length, s)

// Each guide has a tick 153 texels from the centre edge of a 512-wide
// strip. Keep those ticks on the centred tip positions as the forks
// recede from the mast. The integrated screen scales from 16:9 below.
const tick = 153
function guideSpan(cam, length = spec.forkLength, s) {
  if (s?.dock) return .0995
  const focalX = cam.projectionMatrix.elements[5] / (16 / 9)
  return .0995 * focalX * spec.forkOffset / neutralDepth(length, s) * (512 / tick)
}

// Match the 0.0° precision of the tilt instrument even with bent tips.
export const levelMark = (s) => Math.abs(s.tilt) < 0.05

// View 4 uses the live optical pose even when the LCD is hidden or between
// refreshes. Drag offsets are relative to the neutral aim in either mode.
export function forkCamera(s, cam, tilt = 0, look = 0, followForkTilt = false) {
  if (emptyForks(s)) {
    monitorCamera(s, cam, followForkTilt)
    if (!tilt && !look) return
  } else {
    // Preserve the assisted view during contact and beside a seated load.
    const offset = s.load ? new V(sideLens(s), .109, -.11) : new V(0, lensHeight, -lensForward)
    const rotation = forkRot(s)
    cam.position.copy(s.world(offset.applyQuaternion(rotation).add(face(s))))
    cam.quaternion.copy(s.q).multiply(rotation)
    tilt -= .055
  }
  cam.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(tilt, look, 0, 'YXZ')))
  cam.updateMatrixWorld()
}
export const homeEye = () => new V(-0.035, 1.912, 0.136)
export function lean(eye, dx, dy, tilt, look) {
  const delta = new V(dx, dy, 0).applyEuler(new T.Euler(tilt, look, 0, 'YXZ'))
  eye.add(delta).clamp(new V(-0.255, 1.635, -0.172), new V(0.233, 2.092, 0.206))
  return eye
}

function bezel() {
  return lit(
    texture(960, 86, (c, w, h) => {
      c.fillStyle = '#13191f'
      c.fillRect(0, 0, w, h)
      c.font = 'italic 900 60px Arial'
      c.fillStyle = '#f84032'
      
      c.fillStyle = '#e2e9ed'
      c.font = 'bold 56px Arial'
      c.fillText('REACHWORKS', 20, 65,458)
      c.fillStyle = '#95a5b1'
      c.font = 'bold 42px Arial'
      c.textAlign = 'right'
      c.fillText('FORK CAM', 874, 60)
      c.fillStyle = '#60f8aa'
      c.beginPath()
      c.arc(918, 44, 13, 0, Math.PI * 2)
      c.fill()
    }),
  )
}
// The rail animation and the camera use the same changeover, including
// the hydraulic take-up interval at constant fork height, in both directions.
export function integratedMode(s, limit = 3, enlarged = false) {
  if (displayOff(s)) return 'off'
  if (mastExtension(s) > 1e-9) return 'forced'
  if (Math.abs(s.groundSpeed) >= limit / 3.6) return 'data'
  return enlarged ? 'full' : 'preview'
}

export class CabMonitor {
  constructor(view) {
    this.view = view
    this.size = 1
    const truck = view.truck.g
    this.rig = group(truck)
    // Articulated arm takes the display off the inner edge of the left upright.
    this.main = group(this.rig)
    roundBox(this.rig, black, -0.381, 2.043, -0.64, 0.066, 0.103, 0.122, 0.012)
    cyl(this.rig, steel, -0.381, 2.043, -0.579, 0.015, 0.018, 'z', 'metal')
    this.arm = rod(this.rig, black, [-0.38, 2.043, -0.605], [-0.28, 2.04, -0.525], 0.03, true)
    const g = this.main
    this.case = roundBox(g, 0x171c20, 0, 0, -0.006, 0.226, 0.154, 0.036, 0.013)
    roundBox(g, 0x465057, 0, 0, 0.0105, 0.22, 0.148, 0.009, 0.004)
    roundBox(g, 0x0e141b, 0, 0, 0.015, 0.216, 0.144, 0.007, 0.003)
    decal(g, bezel(), 0, 0.0612, 0.0189, 0.197, 0.0174)
    for (const x of [-0.103, 0.103])
      for (const y of [-0.067, 0.067]) {
        cyl(g, steel, x, y, 0.0185, 0.0028, 0.001, 'z', 'metal')
        box(g, rubber, x, y, 0.0193, 0.003, 0.00058, 0.0002)
      }
    bakeTrim(g, false, this.case)
    const cam = (this.cam = new T.PerspectiveCamera(forkLens.fov, 16 / 9, forkLens.near, forkLens.far))
    this.target = new T.WebGLRenderTarget(640, 360, {
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      depthBuffer: true,
    })
    this.target.addEventListener('dispose', () => this.cancelFeed())
    this.target.texture.colorSpace = T.SRGBColorSpace
    this.screen = decal(g, lit(this.target.texture), 0, -0.0043, 0.019, 0.199, 0.11194)
    this.screenClip = new T.Matrix4()
    this.screenFrustum = new T.Frustum()
    this.screen.geometry.computeBoundingBox()
    this.screenBounds = this.screen.geometry.boundingBox.clone().expandByScalar(0.001)
    const guideY = -0.0043 + 0.05597 * neutralGuideY(cam)
    this.guides = []
    const span = guideSpan(cam)
    for (const side of [-1, 1]) {
      const guide = lit(
        texture(512, 32, (c) => {
          const x = side < 0 ? 512 - tick : tick
          for (const [colour, weight] of [
            ['#091e17de', 10],
            ['#70ff58', 5],
          ]) {
            c.strokeStyle = colour
            c.lineWidth = weight
            c.beginPath()
            c.moveTo(side < 0 ? 35 : 61, 16)
            c.lineTo(side < 0 ? 451 : 477, 16)
            c.moveTo(x, 3)
            c.lineTo(x, 29)
            c.stroke()
          }
        }),
        true,
      )
      this.guides.push(decal(g, guide, side * span / 2, guideY, 0.01925, span, 0.00622))
    }
    // The stationary lines mark nominal tip height. This separate zero
    // flag tells mechanical level apart from elastic sag or a tilting lens.
    const zero = lit(
      texture(128, 80, (c) => {
        c.fillStyle = '#091e17ed'
        c.fillRect(0, 0, 128, 80)
        c.textAlign = 'center'
        c.font = 'bold 70px Arial'
        c.fillStyle = '#87ff70'
        c.fillText('0°', 64, 65)
      }),
      true,
    )
    this.zero = decal(g, zero, 0, guideY, 0.01926, 0.018, 0.01125)
    this.zero.visible = false
    this.rig.traverse((m) => {
      m.castShadow = false
      m.receiveShadow = false
    })
    this.rig.visible = false
    this.ray = new T.Raycaster()
    this.mode = 'separate'
    this.enlarged = false
    const glass = view.truck.deck?.display?.screen
    if (glass) {
      // Use one render target for both mounts. Child positions are fractions
      // of the physical glass, so the image follows all cab and eye movement.
      const inset = this.inset = decal(glass, this.screen.material, 0, 0, .00024, 1, 1)
      inset.name = 'Live fork camera'
      this.marks = [...this.guides, this.zero].map(m =>
        decal(inset, m.material, 0, 0, m === this.zero ? .00016 : .00014, 1, 1))
      inset.traverse(m => { m.castShadow = m.receiveShadow = false })
      inset.visible = false
    }
    this.state()
  }
  // Cab sightline calculations use this size. The left instrument case
  // stays fixed even if the separate monitor was enlarged or switched off.
  get size() {
    if (this.mode === 'absent') return 0
    return this.mode === 'separate' ? this.separateSize : 1
  }
  set size(value) {
    this.separateSize = value
  }
  state() {
    const b = document.getElementById('monitor')
    const on = this.mode === 'separate' ? !!this.size : ['preview', 'full', 'forced'].includes(this.mode)
    const captions = {
      absent: 'No fork camera on the 5500',
      preview: 'Enlarge fork camera (K)',
      full: 'Return to fork preview (K)',
      forced: 'Fork camera stays full screen while the inner mast is raised',
      data: 'Fork camera hidden at travel speed',
      off: 'Instrument display off',
      separate: 'Fork monitor · ' + ['hidden', 'normal', 'large'][this.size] + ' (K to cycle)',
    }
    b.classList.toggle('on', on)
    b.setAttribute('aria-pressed', String(on))
    b.setAttribute('aria-disabled', String(!this.interactive()))
    b.setAttribute('data-mode', this.mode)
    b.setAttribute('aria-label', b.title = captions[this.mode])
  }
  interactive() {
    return this.mode === 'separate' || this.mode === 'preview' || this.mode === 'full'
  }
  canOperate() {
    const v = this.view
    if (v.current?.picker || this.mode === 'absent') return false
    return v.mode === 'Cab' || (this.mode !== 'separate' && v.mode === 'Orbit' && v.detail === (this.sim?.dock ? 9 : 7))
  }
  preferencesChanged() {
    this.enlarged = false
    if (this.view.separateForkMonitor && !this.separateSize) this.size = 1
    this.view.dirty = true
  }
  cycle(click = false) {
    if (!this.interactive()) return
    if (this.mode === 'separate') {
      this.size = click ? (this.size === 1 ? 2 : 1) : (this.size + 1) % 3
      this.state()
    } else this.enlarged = !this.enlarged
    this.view.dirty = true
  }
  hit(x, y) {
    if (!this.canOperate() || !this.interactive()) return false
    const integrated = this.mode !== 'separate'
    if (integrated ? !this.inset.visible : !this.rig.visible) return false
    this.ray.setFromCamera({ x: (2 * x) / this.view.w - 1, y: 1 - (2 * y) / this.view.h }, this.view.cam)
    if (integrated) return this.ray.intersectObject(this.inset, false).length > 0
    return this.ray.intersectObjects([this.case, this.screen], false).length > 0
  }
  place(s) {
    const { mode, truck, separateForkMonitor, forkPreviewLimit } = this.view
    if (this.sim !== s) {
      this.sim = s
      this.enlarged = false
      this.cancelFeed()
      this.feedTruck = null
      // This receiver belongs to the two tilting trucks. Keep its size
      // and saved preferences when the operator boards the order picker.
      if (s.picker) {
        this.rig.visible = false
        this.rig.removeFromParent()
        if (this.inset) {
          this.inset.visible = false
          this.inset.removeFromParent()
          truck.deck.preview = truck.deck.videoFillsScreen = false
        }
        this.mode = 'absent'
        this.state()
      } else if (!this.rig.parent) truck.g.add(this.rig)
    }
    if (s.picker) return
    const dock = s.cfg.truck === '4250'
    const display = dock ? truck.deck?.dockDisplay : truck.deck?.display
    const integrated = !!(this.inset && display && !separateForkMonitor)
    // The active display owns the video plane and its guide marks. Moving
    // this single plane avoids a second pass or an image on the inactive cab.
    if (integrated && this.inset.parent !== display.screen) display.screen.add(this.inset)
    const next = integrated ? integratedMode(s, forkPreviewLimit, this.enlarged) : 'separate'
    if (next !== 'full') this.enlarged = false
    if (next !== this.mode) {
      this.mode = next
      this.cancelFeed()
      this.feedTruck = null
      this.state()
    }
    if (this.inset) {
      const preview = next === 'preview'
      truck.deck.preview = preview
      truck.deck.videoFillsScreen = next === 'full' || next === 'forced'
      this.inset.visible = preview || truck.deck.videoFillsScreen
      if (this.inset.visible) {
        const { width, height } = display.lcd.image
        const { x, y, w, h } = previewWindow
        this.inset.position.x = preview ? (x + w / 2) / width - .5 : 0
        this.inset.position.y = preview ? .5 - (y + h / 2) / height : 0
        this.inset.scale.set(preview ? w / width : 1, preview ? h / height : 1, 1)
      }
    }
    // Park the optional camera monitor outside component inspections.
    const orbit = mode === 'Orbit' && !(this.view.detail >= 0)
    this.rig.visible = !integrated && (mode === 'Cab' || orbit) && !!this.size
    if (!this.rig.visible) return
    const large = this.size === 2
    if (s.cfg.truck === '4250') {
      // The guard is cantilevered. Suspend the second monitor from the
      // right roof rail where it clears the steering overlay and the dash.
      this.rig.position.set(.459+.381, 2.082-2.043, -.717+.640)
      const point=new V(...(large ? [.299,1.837,-.535] : [.378,1.852,-.707]))
      this.main.position.copy(point.sub(this.rig.position))
      this.main.rotation.set(.07, large ? -.286 : -.325, 0, 'YXZ')
      connect(this.arm,new V(-.38,2.043,-.611),this.main.position)
      return
    }
    // The 7500 instrument carrier occupies the left mounting point.
    // Reuse the adjustable camera arm on the opposite upright.
    this.rig.position.set(.762,-.03,.002)
    const point=new V(...(large ? [.188,1.93,-.29] : [.258,2.016,-.490]))
    this.main.position.copy(point.sub(this.rig.position))
    this.main.rotation.set(large ? .045 : .14,large ? -.49 : -.40,0,'YXZ')
    connect(this.arm, new V(-0.38, 2.043, -0.611), this.main.position)
  }
  cancelFeed() {
    if (this.feedTimer != null) clearTimeout(this.feedTimer)
    this.feedTimer = null
  }
  // Request just one last frame if the operator stops between LCD updates.
  // The main camera and physics continue at their normal cadence.
  deferFeed(s, hz, now = performance.now()) {
    const remaining = 1000 / hz - (now - this.lastHDFeed)
    if (this.feedTruck !== s.cfg.truck || !(remaining > 0)) return false
    if (this.feedTimer == null) {
      this.feedTimer = setTimeout(() => {
        this.feedTimer = null
        if (this.view.hd && !this.view.walker && this.sim === s) {
          this.lastHDFeed = -Infinity
          this.view.dirty = true
        }
      }, Math.ceil(remaining))
    }
    return true
  }
  draw(s, placed = false) {
    if (!placed) this.place(s)
    const { ren, low, hd, scene, lighting } = this.view
    const embedded = this.inset?.visible
    if (!embedded && !this.rig.visible) return this.cancelFeed()
    const glass = embedded ? this.inset : this.screen
    // Test the glass in its own coordinates with this frame's truck and eye.
    // Keep the housing visible and refresh even for a sliver of the feed.
    const eye = this.view.cam
    // Cache the most recent frame for the distant screen in Orbit.
    // Switching trucks must first refresh the glass with the new fork camera.
    const lightKey = hd ? [
      this.view.workLights, lighting?.nearest,
      ...(lighting?.beams || []).map(b => b.intensity),
      ...(lighting?.states || []).map(l => l.on ? l.angle : 'off'),
    ].join('|') : null
    const changed = lightKey !== this.feedLightKey
    if (this.view.mode === 'Orbit' && this.view.detail < 0 && this.feedTruck === s.cfg.truck && !changed) return this.cancelFeed()
    glass.updateWorldMatrix(true, false)
    this.screenClip
      .multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse)
      .multiply(glass.matrixWorld)
    this.screenFrustum.setFromProjectionMatrix(this.screenClip)
    if (!this.screenFrustum.intersectsBox(this.screenBounds)) return this.cancelFeed()
    const compact = low && this.view.touch
    const hz = !hd ? 0 : this.mode === 'preview' ? 24 : this.mode === 'separate' && this.size === 1 ? 30 : 0
    if (hz && !changed && this.deferFeed(s, hz)) return
    this.cancelFeed()
    this.lastHDFeed = hz ? performance.now() : -Infinity
    if (compact) {
      // The miniature LCD is a second full warehouse render. Refresh its
      // preview at 20 Hz, without slowing the main camera or the solver.
      // A final redraw is due even if motion comes to rest during a skip.
      const now = performance.now()
      if (this.mode === 'preview' && this.feedTruck === s.cfg.truck && now - this.lastFeed < 50) {
        this.view.dirty = true
        return
      }
      this.lastFeed = now
    }
    // Keep the vertical lens calibration fixed. The wider integrated glass
    // reveals more of the aisle horizontally without stretching the blades.
    const wide = embedded && this.mode !== 'preview'
    const aspect = wide ? glass.parent.scale.x / glass.parent.scale.y : 16 / 9
    // Keep the original 640-pixel feed at Native, including the inset.
    const w = compact && this.mode === 'preview' ? 224 : low ? 352 :
      this.view.hdPixels === 'native' ? 640 : hz === 24 ? 352 : hz === 30 ? 480 : 640
    const h = Math.round(w / aspect)
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h)
    if (this.cam.aspect !== aspect) {
      this.cam.aspect = aspect
      this.cam.updateProjectionMatrix()
    }
    monitorCamera(s, this.cam, this.view.followForkTilt)
    if (compact || hd) this.view.depot.visibility(this.cam)
    // Reproject for changes of reach, truck or attachment, including
    // switches between trucks with the same installed blade length.
    const y = -0.0043 + 0.05597 * neutralGuideY(this.cam, s.flex.length, s)
    const span = guideSpan(this.cam, s.flex.length, s)
    for (let i=0; i<2; i++) {
      const line = this.guides[i]
      line.position.x = i ? span / 2 : -span / 2
      line.position.y = y
      line.scale.x = span
    }
    this.zero.position.y = y
    this.zero.visible = !!this.view.showForkZero && levelMark(s)
    if (embedded) {
      const scaleX = (16 / 9) / (aspect * this.screen.scale.x)
      const scaleY = 1 / this.screen.scale.y
      this.marks.forEach((mark, i) => {
        const source = this.guides[i] || this.zero
        mark.visible = source.visible
        mark.position.x = source.position.x * scaleX
        mark.position.y = (source.position.y - this.screen.position.y) * scaleY
        mark.scale.set(source.scale.x * scaleX, source.scale.y * scaleY, 1)
      })
    }
    // Hide the active receiver during its own pass, including its reticle.
    const receiver = embedded ? this.inset : this.rig
    const refresh = ren.shadowMap.autoUpdate
    const prior = ren.getRenderTarget?.() ?? null
    // Inspect moves the sun and narrows its shadow camera after the LCD
    // pass. Its close-up map and the warehouse map cannot be reused across
    // those two views. Only invalidate on actual feed draws, never on skips.
    const inspectFeed = hd && this.view.mode === 'Orbit' && this.view.detail >= 0
    receiver.visible = false
    ren.shadowMap.autoUpdate = false
    try {
      if (inspectFeed) ren.shadowMap.needsUpdate = true
      ren.setRenderTarget(this.target)
      ren.render(scene, this.cam)
      this.feedLightKey = lightKey
      this.feedTruck = s.cfg.truck
    } finally {
      ren.setRenderTarget(prior)
      ren.shadowMap.autoUpdate = refresh
      if (inspectFeed) ren.shadowMap.needsUpdate = true
      receiver.visible = true
    }
  }
}

// Keep the original upper 4250 monitor's pivot and sightline. The bracket
// follows the inclined guard and the short arm meets the back of the case.
function dockInstruments(root) {
  const group4250 = group(root)
  group4250.name = '4250 • left pillar instrument mount'
  const y = 1.765, z = -.792 + (y - 1.154) * .385 / .971
  const shoe = group(group4250, -.449, y, z)
  shoe.rotation.x = Math.atan(.385 / .971)
  roundBox(shoe,black,.002,0,.029,.106,.099,.027,.006)
  roundBox(shoe,steel,.031,0,.049,.040,.081,.014,.004)
  for (const sign of [-1,1]) cyl(shoe,edge,.031,.029*sign,.058,.005,.005,'z')
  const anchor = new V(-.408,y,z+.050)
  const point = new V(-.223,1.792,-.562)
  const body = group(group4250, ...point.toArray())
  body.rotation.set(-.024,.664,0,'YXZ')
  const end = new V(0,0,-.044).applyEuler(body.rotation).add(point)
  rod(group4250,black,anchor.toArray(),end.toArray(),.024,true)
  for (const p of [anchor,end]) {
    cyl(group4250,steel,p.x,p.y,p.z,.018,.043,'y','metal')
    cyl(group4250,black,p.x,p.y+.023,p.z,.010,.004)
  }
  roundBox(body,black,0,0,-.031,.077,.064,.013,.005)
  const instrument = createDockDisplay(body)
  group4250.visible = false
  return {group4250,instrument}
}

// Each machine owns one complete, independently mounted operator station.
export class Deck {
  constructor(parent) {
    const root = this.root = group(parent)
    const base = this.reachDashboard = group(root)
    base.name = '7500 • operator station'
    operatorConsole(this)
    reachConsole(this, base)
    this.display = createReachDisplay(base)
    const {group4250, instrument} = dockInstruments(root)
    this.dockDisplay = instrument
    this.dockMount = group4250
    this.lcd = this.display.lcd
    this.hornButton = document.getElementById('horn')
  }
  update(s, gauges = s) {
    const dock = s.cfg.truck === '4250'
    this.reachDashboard.visible = this.footwell.visible = !dock
    this.ring.visible = this.stop.visible = !dock
    if (!dock) {
      this.stopCap.position.y = (s.operatorInput?.powerLoss || (s.powerLoss && !s.pack.depleted)) ? -.010 : 0
      this.tiller.rotation.y = -s.discAngle
    }
    this.dockMount.visible = dock
    if (!this.videoFillsScreen) {
      const active = dock ? this.dockDisplay : this.display
      active.update(s, gauges, this.preview)
    }
    const horn = this.hornButton?.classList?.contains?.('active')
    updateConsole(this, s, horn)
    if (dock) this.dockControls ??= dockConsole(this)
    this.dockControls?.update(s, horn)
  }
}
