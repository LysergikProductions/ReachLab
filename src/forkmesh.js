// Continuous forged profile. A section is swept down the shank, through
// concentric heel radii and along the blade. Stations follow elastic
// deflection and any permanent change in the unloaded blade profile.
import { sleeve, sleeveWidth, sleeveHeight } from './sleeves.js'
import { runnerWidth } from './palletDims.js'
import * as T from 'three'
import { truck as spec, dockTruck, palletPocket } from './spec.js'
import { heel, shankHeight, spans, taper, width, thickness, radius, drop, beamPitch, sideBend, shortening } from './flex.js'
import { ForkSteel } from './forkSteel.js'
import { showFracture } from './fractureSurface.js'
const L = spec.forkLength
function profiles(extended = false, gauge=spec.blade) {
  const rows = []
  function section(u, y, du, dy, w, h, station = 0) {
    const a = w * 0.5,
      b = Math.min(0.0028, h * 0.19)
    const outline = [
      [-a + b, 0],
      [a - b, 0],
      [a, b],
      [a, h - b],
      [a - b, h],
      [-a + b, h],
      [-a, h - b],
      [-a, b],
    ]
    // The squared direction cosine blends shank and blade estimates over
    // the heel radius. It is one on the upright and zero on the blade.
    rows.push({ station, upright:du*du, height:y, points: outline.map(([x, t]) => [x, y + t * dy, -u - t * du]) })
  }
  section(0, shankHeight, -1, 0, spec.forkWidth - 0.005, spec.blade)
  section(0, 0.501, -1, 0, spec.forkWidth, spec.blade)
  // Sample the straight shank at the same heights as the stress plot.
  // The heel radius below supplies the last station before the blade.
  if (!extended) for (let i=spans-1; i*shankHeight/spans>heel; --i)
    section(0, i*shankHeight/spans, -1, 0, spec.forkWidth, spec.blade)
  for (let i = 0; i <= 10; i++) {
    const a = (i * Math.PI) / 20,
      c = Math.cos(a),
      s = Math.sin(a)
    section(heel * (1 - c), heel * (1 - s), -c, -s, spec.forkWidth, spec.blade+(gauge-spec.blade)*s*s, i === 10 ? heel : 0)
  }
  if (extended) {
    // The closed heel collar seats around the straight part of each blade.
    // Changes in station spacing bound paint bands and metal wear strips.
    const shell = (u, w = sleeveWidth(u), h = sleeveHeight(u)) => section(u, 0, 0, -1, w, h, u)
    shell(0.027, spec.forkWidth, gauge)
    shell(0.029)
    shell(0.039)
    shell(0.04)
    shell(0.079)
    shell(0.08)
    shell(0.081)
    shell(0.082)
    for (let j = 1; j <= 26; ++j) shell(0.082 + ((sleeve.taper - 0.082) * j) / 26)
    for (const u of [1.27, 1.29, 1.291, 1.316, 1.317, 1.353, 1.354, 1.379, 1.38, 1.415, 1.459, 1.461])
      shell(u)
    for (let j = 0; j <= 8; j++)
      shell(sleeve.length - sleeve.radius + sleeve.radius * Math.sin((j * Math.PI) / 16))
    return rows
  }
  const straight = []
  for (let i = 1; i <= 18; i++) straight.push(heel + ((taper - heel) * i) / 18)
  for (let i = 1; i <= 11; i++) straight.push(taper + ((L - taper - radius) * i) / 11)
  // Rounded plan corners lead into a thin straight nose.
  for (let j = 1; j <= 8; j++) straight.push(L - radius + radius * Math.sin((j * Math.PI) / 16))
  for (const u of straight) section(u, 0, 0, -1, width(u), thickness(u,gauge), u)
  return rows
}
const plain = profiles(),
  extendedProfile = profiles(true),
  dockPlain = profiles(false,dockTruck.blade),
  dockExtended = profiles(true,dockTruck.blade)
// On the order picker the fork bars run under the deck. No vertical hooks.
const barProfile=dockPlain.slice(dockPlain.findIndex(row=>row.station>0))
barProfile.unshift({station:0,points:barProfile[0].points.map(([x,y])=>[x,y,0])})
const rowsFor=(extended,dock,picker=false)=>picker?barProfile:dock ? (extended?dockExtended:dockPlain) : (extended?extendedProfile:plain)
// Follow the same top-face datum as the collision chords. For contact
// and residual bends rotate both cross-section axes, keeping the actual
// thickness perpendicular to the tangent even after a large overload.
function sectionPose(out, blade, u) {
  out.y = -drop(blade, u)
  out.x = out.z = out.sin = out.nx = out.nz = 0
  out.cos = out.ny = 1
  if (!u || (!blade.contactX && !blade.plastic?.Y)) return
  const half = beamPitch(blade) * .5
  const a = Math.max(0, u - half), b = Math.min(blade.extended ? sleeve.length : L, u + half)
  const dx = sideBend(blade, b) - sideBend(blade, a)
  const dy = drop(blade, a) - drop(blade, b)
  const dz = b - a - (shortening(blade, b) - shortening(blade, a))
  out.x = sideBend(blade, u)
  out.z = shortening(blade, u)
  const plan = dx ? Math.hypot(dx, dz) : dz
  if (plan) {
    out.sin = dx / plan
    out.cos = dz / plan
  }
  const length = Math.hypot(plan, dy)
  if (length) {
    out.nx = -out.sin * dy / length
    out.ny = plan / length
    out.nz = out.cos * dy / length
  }
}
// Intersect each of the eight longitudinal edges with the same material
// station. In the curved heel the inside and outside edges cross that
// station in different rings. Interpolate after bending so the two halves
// share their actual cut line, including the taper and edge chamfers.
function cutSection(rows, poses, u) {
  const first=rows.findIndex(row=>row.points[0][2]<0)
  const point = (i,j) => {
    const t=poses[i], [x,y,z]=rows[i].points[j]
    return new T.Vector3(x*t.cos+y*t.nx+t.x, y*t.ny+t.y, z+t.z+x*t.sin+y*t.nz)
  }
  return rows[0].points.map((_,j)=>{
    let i=first // skip the vertical shank
    while(i<rows.length-1 && -rows[i].points[j][2]<u) ++i
    const a=-rows[i-1].points[j][2], b=-rows[i].points[j][2]
    return point(i-1,j).lerp(point(i,j), b===a?0:Math.max(0,Math.min(1,(u-a)/(b-a))))
  })
}
const breakAt = b => b.plastic?.fracture?.broken ? b.plastic.fracture.at : null

// Lowest projection of the actual flexed fork surfaces along gravity.
// The cab follows only when both fork undersides clear the driver's eye.
export function forkMinimum(flex, axis) {
  const rows = rowsFor(flex.extended,flex.dock,flex.picker)
  const side = (flex.offset??spec.forkOffset) * axis.x
  let lowest = Infinity
  if (flex.left.contactX || flex.right.contactX || flex.left.plastic?.Y || flex.right.plastic?.Y ||
      breakAt(flex.left)!==null || breakAt(flex.right)!==null) {
    const pose = {}
    for (const blade of [flex.left, flex.right]) {
      const offset = blade === flex.left ? -side : side
      const cut = breakAt(blade)
      const poses=cut===null ? null : []
      for (const { station, points } of rows) {
        const t=poses ? {} : pose
        sectionPose(t, blade, station)
        if(poses)poses.push(t)
        const move = offset + axis.x * t.x + axis.y * t.y + axis.z * t.z
        const across = axis.x * t.cos + axis.z * t.sin
        const normal = axis.x * t.nx + axis.y * t.ny + axis.z * t.nz
        for (const p of points) if (cut===null || -p[2]<=cut)
          lowest = Math.min(lowest, move + across * p[0] + normal * p[1] + axis.z * p[2])
      }
      if(poses)for(const p of cutSection(rows,poses,cut)) lowest=Math.min(lowest,offset+p.dot(axis))
    }
    return lowest
  }
  for (const { station, points } of rows) {
    const shift = Math.min(-side - axis.y * drop(flex.left, station),
      side - axis.y * drop(flex.right, station))
    for (let k = 0; k < points.length; ++k) {
      const p = points[k]
      lowest = Math.min(lowest, shift + axis.x * p[0] + axis.y * p[1] + axis.z * p[2])
    }
  }
  return lowest
}
function finish(u, side, steel) {
  // Painted flanks and wear-polished top edges distinguish long sleeves.
  if (u <= 0.028 || u >= 1.46) return steel
  if (u < 0.04 || (u > 0.079 && u < 0.082) || (u > 1.29 && u < 1.317) || (u > 1.353 && u < 1.38))
    return 0x252e35
  if (side === 0) return 0xf0b347
  if (side === 4) return 0x7b5923
  return side % 2 ? 0xf4d185 : 0xe19420
}
export function forkGeometry(extended = false, dock = false, detached = false,picker=false) {
  const rows = rowsFor(extended,dock,picker)
  const geo = new T.BufferGeometry(),
    coords = [],
    colours = [],
    wear = [],
    indices = [],
    station = [],
    corner = []
  // Flat strips at the edge breaks and smooth transitions in the length
  // direction keep the radius readable in the fork camera.
  // Bake the production finish once, from the undeformed geometry. A
  // later truck swap must never capture a stress map as the base paint.
  const red = !dock && !picker && !detached ? new T.Color(0xbb192d) : null
  const vertex = (i, j, hex, bare, face) => {
    const row = rows[i], [x, y, z] = row.points[j % 8]
    coords.push(x, y, z)
    const c = new T.Color(hex)
    const paint = red && z >= -0.0211 ? Math.min(1, (z + 0.022) / 0.018) : 0
    if (paint) c.lerp(red, 0.93 * paint)
    // Rest coordinates stay on the same steel through bending and fracture.
    // Use the strip's face for both vertices at a duplicated edge.
    const side = face === 2 || face === 6
    const across = side ? y + (z - y) * (row.upright ?? 0) : x
    const polish = face === 0 ? .8 : side ? .28 : face === 4 ? .14 : 1
    wear.push(across / .145, (row.station - (row.height ?? 0)) / 1.12, bare ? 1 - paint : 0, polish)
    colours.push(c.r, c.g, c.b)
    station.push(i)
    corner.push(j % 8)
  }
  for (let j = 0; j < 8; j++) {
    for (let i = 0; i < rows.length; i++) {
      const d = rows[i].station
      const steel = j === 0 ? (d > 0 ? 0x82919c : 0x596570) : j === 4 ? 0x38424c : j % 2 ? 0xaebbc1 : 0x48535d
      const tone = picker ? (j===0 ? (d>.68?0x958580:0xd9313b) :
        j===4 ? 0x792026 : j%2 ? 0xda5557 : 0xc3162f) : extended ? finish(d, j, steel) : steel
      const a = station.length
      const bare = picker ? j === 0 && d > .68 : tone === steel
      vertex(i, j, tone, bare, j)
      vertex(i, j + 1, tone, bare, j)
      if (i) indices.push(a - 2, a - 1, a + 1, a - 2, a + 1, a)
    }
  }
  for (const end of [0, rows.length - 1]) {
    if (detached && !end) continue
    const a = station.length
    for (let i = 0; i < 8; i++) vertex(end, i, end ? 0x9eacb5 : 0x556370, true, -1)
    for (let j = 1; j < 7; j++) indices.push(a, a + j + (end ? 0 : 1), a + j + (end ? 1 : 0))
  }
  geo.setIndex(indices)
  geo.setAttribute('color', new T.Float32BufferAttribute(colours, 3))
  geo.setAttribute('forkWear', new T.Float32BufferAttribute(wear, 4))
  const pos = new T.Float32BufferAttribute(coords, 3).setUsage(T.DynamicDrawUsage)
  geo.setAttribute('position', pos)
  geo.computeVertexNormals()
  geo.computeBoundingSphere()
  geo.boundingSphere.radius += 0.22
  if(!extended && !detached){
    const attr=geo.attributes.color, normal=attr.array.slice()
    // Compute a colour once per ring, including the end caps and bevels.
    const rings=rows.map(row=>{
      const y=picker?0:row.height*spans/shankHeight
      const j=Math.min(spans-1,Math.floor(y))
      return {tint:new T.Color(), blade:row.station<=heel?0:Math.round(spans*row.station/L),
        weight:picker?0:row.upright, j, fraction:y-j}
    })
    let prior, priorShank
    geo.userData.paint=(values,colour,shank)=>{
      if(prior===values && priorShank===shank)return
      prior=values
      priorShank=shank
      if(!values)attr.array.set(normal)
      else {
        for(const {tint,blade,weight,j,fraction} of rings){
          let mpa=values[blade]
          if(weight && shank){
            const vertical=shank[j]+fraction*(shank[j+1]-shank[j])
            mpa+=weight*(vertical-mpa)
          }
          tint.setHex(weight===1 && !shank ? 0x596570 : colour(mpa))
        }
        for(let i=0;i<station.length;i++){
          const {tint}=rings[station[i]]
          attr.setXYZ(i,tint.r,tint.g,tint.b)
        }
      }
      attr.needsUpdate=true
    }
  }
  const poses = rows.map(() => ({}))
  geo.userData.section = u => cutSection(rows, poses, u)
  let lastSet, lastVersion, lastCut, lastCrack, F = 0,
    at = 0.6
  geo.userData.bend = (b) => {
    const dynamic = b.profile || b.contactX
    // Reusing the geometry across cabs must invalidate the old rest
    // profile, even when both blades are unloaded or have the same set ID.
    const set = b.plastic?.Y
    const version = b.plastic?.version
    const cut = breakAt(b)
    const crack = b.plastic?.fracture?.crack
    const restChanged = lastSet !== set || lastVersion !== version || lastCut !== cut || lastCrack !== crack
    lastCrack = crack
    lastCut = cut
    if (!restChanged && !dynamic && F === b.force && at === b.at && F !== null) return
    lastSet = set
    lastVersion = version
    F = dynamic ? null : b.force
    at = b.at
    for (let i = 0; i < rows.length; i++) sectionPose(poses[i], b, rows[i].station)
    const rim = cut!==null ? cutSection(rows,poses,cut) : null
    // A fresh fracture surface replaces the original flat end cap.
    geo.setDrawRange(0,indices.length-(rim && !detached ? 18 : 0))
    // Always start from the forged geometry. An elastic return must
    // clear the old X/Z offsets even if vertical loading is unchanged.
    for (let k = 0; k < station.length; k++) {
      // Collapse the discarded rings onto the actual cut. Keeping the
      // topology fixed allows this GPU buffer to be reused after a swap.
      if (rim && (detached ? -coords[3*k+2]<=cut : -coords[3*k+2]>=cut)) {
        const p=rim[corner[k]]
        pos.setXYZ(k,p.x,p.y,p.z)
        continue
      }
      const t = poses[station[k]], x = coords[3*k], y = coords[3*k+1]
      pos.setXYZ(k, x*t.cos+y*t.nx+t.x, y*t.ny+t.y, coords[3*k+2]+t.z+x*t.sin+y*t.nz)
    }
    pos.needsUpdate = true
    if (restChanged) {
      geo.computeBoundingSphere()
      geo.boundingSphere.radius += 0.22
    }
    geo.computeVertexNormals()
  }
  return geo
}
export function forkMeshes(parent) {
  const surface = new ForkSteel()
  const stress = new T.MeshStandardMaterial({ vertexColors: true, metalness: 0.32, roughness: 0.48 })
  const tines = [-1, 1].map((side) => {
    const m = new T.Mesh(forkGeometry(), surface)
    m.position.x = side * spec.forkOffset
    m.castShadow = m.receiveShadow = true
    parent.add(m)
    return { mesh: m, original: m.geometry, sleeve: null }
  })
  return (f,field,colour) => {
    for (let i = 0; i < tines.length; ++i) {
      const t = tines[i]
      t.mesh.position.x=(i===0?-1:1)*(f.offset??spec.forkOffset)
      const key = f.picker?'bar':f.dock ? (f.extended ? 'dockSleeve' : 'dock') : (f.extended ? 'sleeve' : 'original')
      const active = t[key] ??= forkGeometry(f.extended,f.dock,false,f.picker)
      t.mesh.geometry = active
      const blade = i === 0 ? f.left : f.right
      active.userData.bend(blade)
      const keySide=i===0?'upper':'lower'
      t.mesh.material = field?.[keySide] && active.userData.paint ? stress : surface
      active.userData.paint?.(field?.[keySide],colour,field?.shanks?.[keySide])
      showFracture(t.mesh, blade)
    }
  }
}

// Inspection-only cutaway of the rigid deck and the three pocket supports.
// Reuse its small set of meshes for every load. The full cartons and pallet
// are still the only rendered load in every other camera.
export function inspectionPallet(parent) {
  const group = new T.Group()
  group.visible = false
  parent.add(group)
  const shell = new T.MeshBasicMaterial({
    color: 0xffbd66,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
  })
  const lines = new T.LineBasicMaterial({
    color: 0xffda9d,
    transparent: true,
    opacity: 0.74,
    depthWrite: false,
  })
  function plank(w, h, x, y) {
    const shape = new T.BoxGeometry(w, h, 1.2)
    const item = new T.Mesh(shape, shell)
    item.position.set(x, y, 0)
    const edge = new T.LineSegments(new T.EdgesGeometry(shape), lines)
    item.add(edge)
    group.add(item)
    return item
  }
  plank(1, 0.15 - palletPocket, 0, (0.15 + palletPocket) / 2)
  plank(.11, palletPocket, -.445, palletPocket / 2)
  const centre = plank(.11, palletPocket, 0, palletPocket / 2)
  plank(.11, palletPocket, .445, palletPocket / 2)
  group.userData.setRunner = p => { centre.scale.x = (runnerWidth(p) || .11) / .11 }
  return group
}
