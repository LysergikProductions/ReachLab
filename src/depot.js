import {pushFrame} from './pushFrame.js'
import {PushArt} from './pushArt.js'
import * as T from 'three'
import { trailers } from './trailerArt.js'
import { createCompactor } from './compactorArt.js'
import { DockPlates, dockTiles } from './dockPlates.js'
import { floorTerrain } from './dockSurface.js'
import { drawFreight, updateStockTank, tankMesh } from './freightArt.js'
import { CaseArt } from './caseArt.js'
export { updateTankArt } from './freightArt.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { pi, group, box, cyl, texture, decal, radial, batch, releaseBatch, rng } from './art.js'
import { floorTexture, steelwork, racking } from './warehouseArt.js'
import { wireInlays } from './guideArt.js'
import { ground, drain, warehouse } from './spec.js'
const gray=0x82909a
const { west, east, north, south }=warehouse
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
function stockShade(matrix, b, s) {
  const { x, y, z } = b.o, axis = b.e[1], n = floorNormal
  const floor = floorTerrain(s, x, z, n)
  const cosine = Math.abs(axis.dot(n))
  // A stack has one contact shadow on the floor. A higher pallet never
  // casts a floating disc onto the side of the pallet below it.
  if (b.p.kind === 'chep') {
    if (cosine < .995 || (y - floor) * n.y > b.l[1] + .04) return matrix.makeTranslation(0, -1000, 0)
    const size = 1.7
    return matrix.set(
      size, 0, n.x, x,
      -size*n.x/n.y, size*n.z/n.y, n.y, floor+.004,
      0, -size, n.z, z,
      0, 0, 0, 1,
    )
  }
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
export class Depot {
  constructor(scene, low = false) {
    this.low = low
    this.scene = scene
    this.stockRoot = group(scene)
    this.stockRoot.name = 'stock'
    this.clip = new T.Matrix4()
    this.frustum = new T.Frustum()
    this.rackBounds = new T.Box3()
    this.racks = group(scene)
    this.wall = group(scene)
    this.trailers = trailers(scene, steelwork(this.wall))
    this.compactor = createCompactor(scene)
    this.rackSections = racking(this.racks)
    for (const r of this.rackSections) this.rackBounds.union(r.bounds)
    // Cut the dock pits out of the slab so lowered ramps remain visible.
    // Only the conical drain needs a fine 0.10 m grid.
    function tile(x1, x2, z1, z2, n = 1) {
      const g = new T.PlaneGeometry(x2 - x1, z2 - z1, n, n)
      g.rotateX(-pi / 2)
      g.translate((x1 + x2) / 2, 0, (z1 + z2) / 2)
      const a = g.attributes.position
      for (let i = 0; i < a.count; i++) g.attributes.uv.setXY(i, (a.getX(i) - west) / (east - west), (south - a.getZ(i)) / (south - north))
      return g
    }
    const floor = mergeGeometries([
      ...dockTiles(tile),
      tile(12, east, north, south),
      tile(4, 12, north, 1),
      tile(4, 12, 9, south),
      tile(4, 12, 1, 9, 80),
    ])
    this.floor = new T.Mesh(
      floor,
      new T.MeshStandardMaterial({ map: floorTexture(low), roughness: 0.88, metalness: 0.04 }),
    )
    this.floor.receiveShadow = true
    this.floor.add(wireInlays())
    scene.add(this.floor)
    this.docks = new DockPlates(scene)
    this.pushFrame=pushFrame(scene)
    this.pushArt=new PushArt(scene)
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
    this.caseDecks = []
    this.transfer = new T.Matrix4()
    // Keep each trailer manifest in its own cullable batch. Moving a
    // pallet off the truck or a shelf expands that batch's live bounds.
    const sections=new Map()
    const sectionFor=p=>{
      let key='floor'
      if(p.lot) key='salt'
      else if(p.mixedLot) key='mixed'
      // A moving stack or a loose pallet expands only its own two rows.
      else if(p.chepLot) key='chep-'+Math.floor((p.chepLot-1)/4)
      else if(p.uid?.startsWith('bay-')) key='rack-'+Number(p.x>45)+'-'+Math.floor((p.z+13)/30)
      if(!sections.has(key)){
        const root=group(this.stockRoot)
        root.name='stock'
        sections.set(key,{root,items:[],bounds:new T.Box3(),dirty:true})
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
      if (node.cases) this.caseDecks.push(item)
      section.items.push(item)
      groups.set(node, item)
    }
    for (const b of s.stock) add(b.p, b)
    if (s.load) add(s.load, null)
    this.sections=Array.from(sections.values())
    for(const {root} of this.sections) batch(root, true, (m, batch, i) => {
      const item = groups.get(m.parent)
      const part = { batch, i, local: m.matrix.clone() }
      item.parts.push(part)
      if (item.kind === 'chep' && m.material !== shade)
        batch.setColorAt(i,item.node.userData.tint)
      if ((item.kind === 'drum' || item.kind === 'chep') && m.material === shade) {
        item.shadow = part
        item.version = -1
      }
      if (tankMesh(m)) item.tank = { batch, i }
      // Each material in this group shares its live, conservatively padded bounds.
      batch.boundingSphere ??= new T.Sphere()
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
    for(const root of [this.racks,this.wall,this.floor,this.compactor,...this.trailers.map(t=>t.root)]) root.traverse(m=>{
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
    this.pushArt.visibility(cam)
    // Restore all sections for the independent cab monitor pass. On the
    // main pass, also retain nearby casters outside the viewing cone for
    // the local directional shadow map centred at the eye or truck.
    const eye=cam?.position || this.sim?.o
    const f=cam && this.frustum.setFromProjectionMatrix(
      this.clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse))
    const relevant=b=>!f || f.intersectsBox(b) || (!this.low &&
      (b.distanceToPoint(eye)<21 || b.distanceToPoint(this.sim.o)<21))
    this.racks.visible=relevant(this.rackBounds)
    for(const {bounds,root,detail} of this.rackSections) {
      root.visible=this.racks.visible && relevant(bounds)
      detail.visible=!eye || bounds.distanceToPoint(eye)<(this.low ? 13 : 25)
    }
    for(const {bounds,root} of this.sections)
      root.visible=!bounds.isEmpty() && relevant(bounds)
  }
  rebindStock(s) {
    // Rack IDs repeat. Keep existing bodies by identity, then match only
    // the replaced bodies by appearance, even after several unseen transfers.
    // A parked machine can retain its load. Its hidden slot remains
    // available for that machine or for the next placement on the floor.
    if (s.stock.length + Number(!!s.load) > this.items.length) return false
    const unbound = new Set(s.stock)
    const spare = []
    const matches = (item, p) =>
      item.id === p.id && item.uid === p.uid && item.kind === p.kind &&
      // Order decks retain their timber and ID across changes of mass.
      (item.node.cases ? !!p.cases : !p.cases && item.mass === p.mass)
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
    return !s.load || spare.some(item=>matches(item,s.load))
  }
  frameTrailers(mode, eye, target) {
    this.wall.visible = mode !== 'Overhead'
    for (const trailer of this.trailers) trailer.frame(mode, eye, target)
  }
  update(s, hidden = null) {
    for (const trailer of this.trailers) trailer.update(s)
    this.pushArt.update(s)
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
      if (this.sim?.stock !== s.stock || !this.rebindStock(s)) this.buildStock(s)
      else this.sim = s
      this.rev = s.revision
    }
    // Sliding a carton need not move its pallet, wake any other stock,
    // or change inventory. Read just the case decks on every drawn frame.
    for (const item of this.caseDecks) item.node.cases.update(item.b?.p.cases)
    if (s.spills?.length && !this.spills) this.spills = new CaseArt(this.scene)
    this.spills?.update(s.spills)
    if (changed || this.motion !== s.motion || this.hidden !== hidden) {
      this.motion = s.motion
      this.hidden = hidden
      const layers = hidden instanceof Set ? hidden : null
      for (const item of this.items) {
        const { b, node, parts } = item
        const visible = !!b && b !== hidden && !layers?.has(b)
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
            ? stockShade(this.transfer, b, s)
            : this.transfer.multiplyMatrices(node.matrix, part.local)
          part.batch.setMatrixAt(part.i, transform)
          part.batch.instanceMatrix.needsUpdate = true
        }
      }
      for(const section of this.sections) {
        if(!section.dirty && !changed)continue
        section.dirty=false
        const bounds=section.bounds.makeEmpty()
        for(const item of section.items) if(item.b && item.node.visible)bounds.expandByPoint(item.b.o)
        if(!bounds.isEmpty()) bounds.expandByScalar(2.5)
        for (const child of section.root.children)
          if (child.isInstancedMesh) bounds.getBoundingSphere(child.boundingSphere)
      }
    }
  }
}
