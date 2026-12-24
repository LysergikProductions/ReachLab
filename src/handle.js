import { strokeScale } from './fineControl.js'
// ReachLab Joystick 01, in the same metre frame as the vehicle.
// The GLB origin is the travel pin. Fixed geometry was concatenated under
// the nearest articulated node. LOD 0 preserves all 219,380 triangles.
// Per-axis position rounding is below 1.5 micrometres.
import * as T from 'three'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { inflateSync } from 'three/addons/libs/fflate.module.js'
import { handleMaterials, handleParts, handlePacked } from './handleData.js'
import { group, mesh, cyl, texture, decal } from './art.js'
import { bakeTrim } from './trim.js'
import { clamp, DEG } from './spec.js'

let rig
function decodeHandle() {
  if (rig) return rig
  const src = atob(handlePacked)
  const packed = new Uint8Array(src.length)
  for (let i = 0; i < src.length; ++i) packed[i] = src.charCodeAt(i)
  const data = inflateSync(packed)
  let offset = 0
  // Byte planes of component deltas. Indices are 16 or 24 bits.
  function unfold(result, channels, width) {
    const count = result.length / channels
    const mask = width === 3 ? 0xffffff : 0xffff
    for (let j = 0; j < channels; ++j) {
      let v = 0
      for (let i = 0; i < count; ++i) {
        let delta = data[offset + i] | (data[offset + count + i] << 8)
        if (width === 3) delta |= data[offset + 2 * count + i] << 16
        result[i * channels + j] = v = (v + delta) & mask
      }
      offset += count * width
    }
    return result
  }
  const materials = handleMaterials.map(([rgb, metalness, roughness]) =>
    new T.MeshStandardMaterial({color: new T.Color(...rgb), metalness, roughness}))
  rig = handleParts.map(([name, xyz, q, n, origin, step, levels]) => {
    const coords = unfold(new Float32Array(n * 3), 3, 2)
    for (let i = 0; i < coords.length; ++i)
      coords[i] = origin[i % 3] + step[i % 3] * coords[i]
    const pos = new T.BufferAttribute(coords, 3)
    const norm = new T.BufferAttribute(unfold(new Int16Array(n * 3), 3, 2), 3, true)
    const geometry = levels.map(groups => {
      const count = groups.reduce((total, item) => total + item[1], 0)
      const index = n < 65536 ? unfold(new Uint16Array(count), 1, 2) : unfold(new Uint32Array(count), 1, 3)
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', pos)
      geo.setAttribute('normal', norm)
      geo.setIndex(new T.BufferAttribute(index, 1))
      let first = 0
      for (const [id, size] of groups) {
        geo.addGroup(first, size, id)
        first += size
      }
      geo.computeBoundingSphere()
      return geo
    })
    return {name, xyz, q, geometry, materials}
  })
  return rig
}

function installControls(root) {
  const controls = []
  const lod = new T.LOD()
  lod.name = 'Travel pin assembly'
  root.add(lod)
  for (const [level, threshold] of [0, 0.69, 1.85].entries()) {
    const tier = new T.Group()
    tier.name = ['Detail', 'Cab', 'Distance'][level]
    lod.addLevel(tier, threshold, .045)
    tier.visible = level === 1
    const parts = []
    for (const [index, {name, xyz, q, geometry, materials}] of decodeHandle().entries()) {
      const frame = group(index < 2 ? tier : parts[1], ...xyz)
      frame.name = name + ' • seat'
      frame.quaternion.fromArray(q)
      const joint = group(frame)
      joint.name = name
      const surface = new T.Mesh(geometry[level], materials)
      surface.name = name + ' • moulding'
      surface.castShadow = surface.receiveShadow = true
      joint.add(surface)
      parts.push(joint)
    }
    controls.push(parts)
  }
  return { controls, lod }
}

// Pictograms on the wall behind the travel pin, redrawn for this console.
export function handleLegend(fixed = false) {
  const map = texture(512,512,c => {
    const ink = '#eeeae3'
    c.fillStyle = '#262832'
    c.fillRect(0,0,512,512)
    c.lineJoin = c.lineCap = 'round'
    c.lineWidth = 4
    c.strokeStyle = '#555b64'
    c.strokeRect(3,3,506,506)
    const line = (...v) => {
      c.beginPath()
      c.moveTo(v[0],v[1])
      for (let i=2; i<v.length; i+=2) c.lineTo(v[i],v[i+1])
      c.stroke()
    }
    const arrow = (x,y,angle,len=27) => {
      c.save()
      c.translate(x,y)
      c.rotate(angle)
      line(-len/2,0,len/2,0)
      line(len/2-9,-7,len/2,0,len/2-9,7)
      c.restore()
    }
    c.strokeStyle = ink
    c.lineWidth = 6
    c.beginPath()
    c.moveTo(185,384)
    c.bezierCurveTo(188,316,296,343,276,242)
    c.lineTo(267,184)
    c.lineTo(217,134)
    c.bezierCurveTo(191,101,245,58,292,75)
    c.bezierCurveTo(334,77,364,122,335,187)
    c.bezierCurveTo(326,282,369,403,288,431)
    c.lineTo(210,430)
    c.closePath()
    c.stroke()
    line(217,134,281,111,325,173)
    line(273,179,301,144)
    c.beginPath()
    c.arc(181,383,44,0,2*Math.PI)
    c.stroke()
    c.strokeStyle = '#d3695d'
    c.lineWidth=3
    line(94,91,266,94)
    line(321,139,430,139)
    if (!fixed) {
      line(276,224,426,224)
      line(280,301,426,301)
    }
    line(327,352,426,378)
    line(181,339,93,293)
    line(183,427,125,463)
    c.strokeStyle = ink
    c.lineWidth=5
    const icon = (x,y,direction,type=0) => {
      c.save()
      c.translate(x,y)
      c.strokeRect(-28,-28,56,56)
      if (type === 3) {
        line(-16,-6,-7,-6,6,-15,6,15,-7,6,-16,6,-16,-6)
        line(15,-8,18,0,15,8)
      } else {
        line(-19,15,16,15,16,-18)
        if (type===1) line(-15,8,9,3)
        if (type===2) line(-15,3,9,8)
        arrow(-6,-8,direction,23)
      }
      c.restore()
    }
    icon(55,53,-1.57,1)
    icon(55,133,1.57,2)
    icon(183,53,Math.PI)
    icon(183,133,0)
    icon(455,139,-Math.PI/2)
    if (!fixed) {
      icon(455,224,Math.PI)
      icon(455,301,0)
    }
    icon(455,378,0,3)
    icon(65,293,Math.PI)
    icon(96,463,0)
    arrow(112,91,Math.PI,29)
    arrow(144,91,0,29)
    arrow(372,143,-1.2,39)
    arrow(365,197,1.85,39)
    arrow(132,324,-2.68,48)
    arrow(235,443,.67,48)
    c.font = 'bold 15px Arial'
    c.fillStyle = '#afb1b6'
    c.fillText(fixed ? 'REACHWORKS   •   4250' : 'REACHWORKS   •   01',fixed ? 311 : 323,488)
  })
  return new T.MeshStandardMaterial({map,roughness:.61})
}

// The auxiliary handgrip lies across a recessed pocket behind the primary
// travel pivot. The rolled outer edge follows the right caster housing.
// Sketch stations in mm, inferred from the overhead workplace footage.
function rearHandgrip(base) {
  const mount=group(base)
  mount.name='Rear grip • pocket, curved bridge and red edge'
  const radius=.284, ca=Math.cos(radius), sa=Math.sin(radius)
  const axis=(x,z)=>[342+x*ca+z*sa,246+z*ca-x*sa]
  const outline=new T.Shape()
  outline.moveTo(218,151)
  outline.quadraticCurveTo(240,144,291,156)
  outline.quadraticCurveTo(326,169,393,156)
  outline.lineTo(453,156)
  outline.lineTo(457,259)
  outline.bezierCurveTo(453,304,432,319,389,319)
  outline.lineTo(293,319)
  outline.bezierCurveTo(227,319,210,287,209,235)
  outline.quadraticCurveTo(206,171,218,151)
  outline.closePath()
  // Match each radial station to the mould outline and the diagonal well.
  const N=160
  const poly=outline.getPoints(50)
  const stations=Array.from({length:N},(_,i)=>{
    const a=2*Math.PI*i/N, dx=Math.cos(a), dz=Math.sin(a)
    const x=dx*ca-dz*sa, z=dx*sa+dz*ca
    let reach=1e6
    for(let j=1;j<poly.length;j++) {
      const p=poly[j-1], q=poly[j], vx=q.x-p.x, vz=q.y-p.y
      const det=dx*vz-dz*vx
      const t=((p.x-342)*vz-(p.y-246)*vx)/det
      const u=((p.x-342)*dz-(p.y-246)*dx)/det
      if(t>0 && u>=0 && u<=1)reach=Math.min(reach,t)
    }
    // Straight sides and two round ends on the inset trough.
    const r=43, k=41
    const well=Math.abs(x*r)<=Math.abs(z*k)?r/Math.abs(z):
      k*Math.abs(x)+Math.sqrt(r*r-k*k*z*z)
    return [dx,dz,reach,well]
  })
  const span=[],index=[]
  // First shape the outer wall, then roll over the bridge and down
  // into a genuine cavity with a shallow floor above the housing cap.
  for(const [u,change,y,dome] of [
    [0,-15,1161,0],[0,-7,1168,0],[0,-2,1183,0],[0,0,1202,0],
    [0,0,1228,.6],[0,-1,1239,.82],[0,-4,1247,.92],[0,-9,1252,.97],
    [.23,0,1256,1],[.43,0,1257,1],[.66,0,1256,.92],
    [1,6,1252,.60],[1,2,1249,.44],[1,0,1245,.33],
    [1,-1,1239,.19],[1,-3,1220,.05],[1,-5,1211,0],[1,-9,1205,0],[1,-15,1202,0],
    [1,-20,1201,0]
  ]) {
    const n=span.length/3
    for(let i=0;i<N;i++) {
      const [a,b,outer,well]=stations[i]
      const t=outer*(1-u)+well*u+change
      const x=342+a*t, z=246+b*t
      const crown=24*Math.exp(-((x-249)**2/1940+(z-210)**2/4800))
        +58*Math.exp(-((x-244)**2/1250+(z-278)**2/2940))
        -16*Math.exp(-((x-264)**2/2290+(z-330)**2/1230))
      span.push(x*.001,(y+dome*crown)*.001,z*.001)
      if(n){
        const p=n+i,q=n+(i+1)%N
        index.push(p-N,p,q-N, q-N,p,q)
      }
    }
  }
  const end=span.length/3
  span.push(.342,1.161,.246,.342,1.201,.246)
  for(let i=0;i<N;i++){
    const j=(i+1)%N
    index.push(end,i,j, end+1,end-N+j,end-N+i)
  }
  const shape=new T.BufferGeometry()
  shape.setAttribute('position',new T.Float32BufferAttribute(span,3))
  shape.setIndex(index)
  shape.computeVertexNormals()
  mesh(mount,shape,0x363c44,0,0,0)
  // A thin painted return on the outboard side turns in at the aft corner.
  const path=new T.CurvePath()
  const point=(x,z)=>new T.Vector3(.001*x,1.199,.001*z)
  const ends=[point(518,-106),point(518,275),point(469,324),point(294,324),point(227,301)]
  path.add(new T.LineCurve3(ends[0],ends[1]))
  path.add(new T.CubicBezierCurve3(ends[1],point(518,302),point(496,324),ends[2]))
  path.add(new T.LineCurve3(ends[2],ends[3]))
  path.add(new T.CubicBezierCurve3(ends[3],point(265,324),point(243,318),ends[4]))
  const wall=[],tris=[]
  const rim=[[-35,-19],[-3,-19],[-.5,-18],[0,-16],[0,-4],[-.6,-1],[-3,0],[-35,0]]
  for(let i=0;i<=120;i++){
    const v=path.getPoint(i/120),d=path.getTangent(i/120)
    for(const [offset,height] of rim){
      wall.push(v.x+offset*d.z*.001,v.y+height*.001,v.z-offset*d.x*.001)
    }
    if(i)for(let k=0;k<8;k++){
      const a=i*8+k,b=i*8+(k+1)%8
      tris.push(a-8,b-8,a,a,b-8,b)
    }
  }
  for(let i=1;i<7;i++)tris.push(0,i+1,i,960,960+i,961+i)
  const iron=new T.BufferGeometry()
  iron.setAttribute('position',new T.Float32BufferAttribute(wall,3))
  iron.setIndex(tris)
  iron.computeVertexNormals()
  mesh(mount,iron,0xc5102b,0,0,0)
  bakeTrim(mount)
  // Independent turned sleeves, tapered shoulders and rubber end collars.
  const handle=group(base,.342,1.259,.246)
  handle.name='7500 • secondary handgrip'
  handle.rotation.y=radius
  const part=(name,c,profile)=>{
    const points=profile.map(([x,r])=>new T.Vector2(r*.001,x*.001))
    const lathe=new T.LatheGeometry(points,48)
    lathe.rotateZ(-Math.PI/2)
    mesh(handle,lathe,c,0,0,0).name=name
  }
  const finish=new T.MeshStandardMaterial({color:0x121418,roughness:.22,metalness:.21})
  part('Rounded black handgrip',finish,[[-95,0],[-95,19],[-81,21],[-72,21],[-69,21.5],
    [-65,22.7],[-62,23],[-57,22.4],[-50,20.6],[-36,19.8],[-11,19.3],[25,19.3],[44,19.9],
    [56,21],[63,22.8],[67,23.1],[73,22.5],[81,21.4],[97,21.4],[97,0]])
  for(const side of [-1,1]){
    const ring=(name,c,profile)=>part(name,c,(side===1?profile:profile.slice().reverse()).map(([x,r])=>[side*x,r]))
    ring('Rubber collar',0x101116,[[71,21.6],[72,23.6],[75,24.2],[81,24.2],[83,22],[83,21]])
    ring('Housing ferrule',0x24272d,[[81,22],[82,25.5],[84,27],[94,27],[94,20]])
    ring('Sleeve seam',0x41444a,[[69,22],[69.4,23.1],[70.5,23.1],[71,22]])
  }
  // The inner right cheek carries a small unlit direction diagram.
  const map=texture(272,112,c=>{
    c.fillStyle='#191d23'
    c.fillRect(0,0,272,112)
    c.lineWidth=4
    c.strokeStyle='#c2c5c3'
    c.beginPath()
    c.moveTo(74,78);c.lineTo(74,40);c.quadraticCurveTo(74,25,91,25)
    c.lineTo(181,25);c.quadraticCurveTo(198,25,198,40);c.lineTo(198,78)
    c.moveTo(84,77);c.lineTo(188,77)
    c.stroke()
    for(const s of [-1,1]){
      c.beginPath()
      c.moveTo(136+s*75,56);c.lineTo(136+s*114,56)
      c.moveTo(136+s*97,41);c.lineTo(136+s*114,56);c.lineTo(136+s*97,71)
      c.stroke()
    }
    c.fillStyle='#c2c5c3'
    c.fillRect(116,36,40,29)
  })
  decal(mount,new T.MeshStandardMaterial({map,roughness:.55}),.4292,1.310,.207,.075,.031,-Math.PI/2)
}

function consoleMoulding(root) {
  const base = group(root,-.34,-1.241,-.067)
  base.name = 'Console • fixed cheek and armrest'
  const roundBox = (g,c,x,y,z,w,h,d,r) =>
    mesh(g, new RoundedBoxGeometry(w,h,d,r > .015 ? 4 : 2,r),c,x,y,z)
  function mould(shape, x, depth, radius, colour) {
    const body = new T.ExtrudeGeometry(shape,{depth, bevelThickness:radius, bevelSize:radius,
      bevelSegments:6, curveSegments:14})
    body.rotateY(-Math.PI/2)
    // Match the smoothing utility's positional tolerance in millimetres.
    body.scale(1000,1000,1000)
    toCreasedNormals(body, .76)
    body.scale(.001,.001,.001)
    mesh(base, body, colour, x,0,0)
  }
  const shell = 0x383f48, rubber = 0x161a1f, gap = 0x10151a, dark = 0x262b32
  // The bottom of the swinging shell sweeps down to 1.206 m at the
  // reverse stop. The fixed well floor finishes at 1.198 m.
  roundBox(base, shell,.347,1.140,.058,.300,.110,.374,.04)
  roundBox(base, gap,.343,1.191,.067,.186,.014,.221,.007)
  const wing = new T.Shape()
  wing.moveTo(-.073,1.157)
  wing.lineTo(-.073,1.186)
  wing.bezierCurveTo(-.073,1.233,-.036,1.245,.020,1.245)
  wing.bezierCurveTo(.122,1.245,.154,1.229,.154,1.187)
  wing.lineTo(.154,1.157)
  wing.closePath()
  mould(wing,.251,.022,.025,shell)
  roundBox(base, dark,.271,1.226,.067,.015,.088,.125,.007)
  roundBox(base, dark,.421,1.196,.067,.023,.027,.162,.008)
  // Interior face x=.4296 m backs the GLB's outboard bearing bracket.
  const shape = new T.Shape()
  shape.moveTo(-.113,1.164)
  shape.lineTo(-.113,1.278)
  shape.bezierCurveTo(-.113,1.384,-.088,1.427,-.036,1.427)
  shape.bezierCurveTo(.088,1.427,.124,1.407,.168,1.364)
  shape.bezierCurveTo(.228,1.322,.284,1.348,.287,1.258)
  shape.quadraticCurveTo(.287,1.218,.287,1.164)
  shape.closePath()
  mould(shape,.4956,.054,.012,dark)
  decal(base,handleLegend(),.4293,1.346,.006,.120,.118,-Math.PI/2)
  // Outer access panel follows the sweep of the bolster.
  const insert = new T.Shape()
  insert.moveTo(-.084,1.190)
  insert.lineTo(-.084,1.292)
  insert.quadraticCurveTo(-.084,1.368,-.025,1.368)
  insert.bezierCurveTo(.070,1.368,.113,1.35,.134,1.307)
  insert.quadraticCurveTo(.166,1.241,.216,1.19)
  insert.closePath()
  mould(insert,.5098,.009,.004,0x343b42)
  for (const z of [-.060,.131]) {
    cyl(base, gap,.5137,1.213,z,.007,.001,'x')
    cyl(base, 0x64696e,.5143,1.213,z,.0048,.001,'x','metal')
    cyl(base, rubber,.5149,1.213,z,.002,.0006,'x')
  }
  roundBox(base, 0xbb1824,.5141,1.212,.034,.0016,.004,.132,.0008)
  bakeTrim(base)
  base.children.forEach(o => {o.name = o.material?.map ? 'Control guide' : 'Console moulding'})
  rearHandgrip(base)
}

// All three controls use the same mesh, material groups, local joint
// frames and switch strokes. Only the mounting hardware and input response
// of the truck differ. Joint transforms are independent across vehicles.
export function installGrip(root) {
  const {controls: levels, lod} = installControls(root)
  const [mount,travel,lift,hat,extend,retract,horn] = levels[0]
  const axis = new T.Vector3()
  function update(s, pressed = false) {
    const u = s.operatorInput
    // Sample the same fixed-step response as the motor and hydraulic
    // commands. Unsimulated previews can still supply just a Fine flag.
    const travelStroke = strokeScale(s.travelFine ?? +!!u?.fine)
    const liftStroke = strokeScale(s.liftFine ?? +!!u?.fine)
    const demand = clamp(u?.joystick ?? s.handle ?? u?.drive ?? 0,-1,1)
    const up = clamp(u ? u.lift || 0 : (s.liftFlow || 0) / .56,-1,1)
    const reach = clamp(u ? u.extend || 0 : (s.act?.reach || 0) / .25,-1,1)
    const side = clamp(u ? u.side || 0 : (s.act?.shift || 0) / .105,-1,1)
    const tilt = clamp(u ? u.tilt || 0 : (s.act?.tilt || 0) / 3.8,-1,1)
    const amount = Math.hypot(tilt,side)
    axis.set(tilt,0,-side).normalize()
    for (const [, lever, roller, rocker, out, back, signal] of levels) {
      lever.rotation.x = -20 * DEG * demand * travelStroke
      roller.rotation.z = -25 * DEG * up * liftStroke
      rocker.quaternion.setFromAxisAngle(axis, 11 * DEG * Math.min(1, amount))
      out.position.y = -.0026 * Math.max(reach,0)
      back.position.y = -.0026 * Math.max(-reach,0)
      signal.position.y = pressed ? -.003 : 0
    }
  }
  // At phone resolution, reserve the full 219k-triangle mesh for the
  // inspector or an extreme close-up. All three rigs share switch travel.
  function compact(on) {
    lod.levels[1].distance = on ? .24 : .69
    lod.levels[2].distance = on ? .5 : 1.85
  }
  return {root,levels,mount,travel,lift,hat,extend,retract,horn,update,compact}
}

export function makeHandle(parent) {
  const root = group(parent,.34,1.241,.067)
  root.name = 'Reachworks • single-axis control'
  consoleMoulding(root)
  const grip = installGrip(root)
  const show = (s, horn) => {
    root.visible = s.cfg.truck !== '4250'
    if (root.visible) grip.update(s, horn)
  }
  return Object.assign(show,{grip})
}

/*! fflate, as distributed in three/addons/libs/fflate.module.js
MIT License

Copyright (c) 2023 Arjun Barrett

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.*/
