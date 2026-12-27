import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Color, Frustum, Group, Matrix4, PerspectiveCamera, Quaternion, Vector3} from 'three'
import {cargo, Depot} from '../src/depot.js'
import {batch} from '../src/art.js'
import {FreightLabel} from '../src/freightLabel.js'
import {createCompactor} from '../src/compactorArt.js'
import {compactor} from '../src/compactor.js'
import {PushArt} from '../src/pushArt.js'
import {palletBox} from '../src/geometry.js'
import {freight} from '../src/freight.js'
import {caseStock, orderLines} from '../src/picker.js'
import {installGrip} from '../src/handle.js'

function paint(t) {
  const old = globalThis.document
  t.after(() => { globalThis.document = old })
  const noop = () => {}, gradient = () => ({addColorStop:noop})
  const ctx = new Proxy({createRadialGradient:gradient,createLinearGradient:gradient},
    {get:(obj,key) => obj[key] ?? noop})
  globalThis.document = {createElement:() => ({getContext:() => ctx})}
}

function stockDepot(t) {
  paint(t)
  const scene = new Group(), stockRoot = new Group()
  scene.add(stockRoot)
  const empty = {update(){},visibility(){}}
  return Object.assign(Object.create(Depot.prototype), {
    touch:true, low:true, scene, stockRoot, trailers:[], docks:empty, pushArt:empty, slope:0,
    racks:new Group(), rackSections:[], rackBounds:new Box3(), frustum:new Frustum(), clip:new Matrix4(),
  })
}

test('Touch stock preserves pose and hiding, with normal carton meshes and full near detail', t => {
  const depot = stockDepot(t)
  const b = palletBox(freight('cartons',124,{uid:'bay-2',x:0,y:1,z:0,yaw:.6}))
  const src = palletBox(freight('cartons',1900,{x:2,y:1,z:0,source:0,cases:caseStock(orderLines[0])}))
  const s = {cfg:{slope:0},stock:[b,src],motion:0}
  const cam = new PerspectiveCamera(70,1,.02,130)
  const draw = (z, hidden) => {
    cam.position.set(0,1,z)
    cam.updateMatrixWorld()
    depot.update(s, hidden)
    depot.visibility(cam)
  }
  draw(40)
  const item = depot.items[0], {root,far} = item.section
  const {node,section} = depot.caseDecks[0]
  assert.ok(far.visible && !root.visible)
  assert.ok(!section.far && section.root.visible && node.parent && node.cases.byId.size > 0)
  const matrix = new Matrix4(), p = new Vector3(), q = new Quaternion(), size = new Vector3()
  function checkPose() {
    far.getMatrixAt(item.slot, matrix)
    matrix.decompose(p,q,size)
    assert.ok(p.distanceTo(b.o) < 1e-6)
    assert.ok(q.angleTo(b.q) < .001)
    assert.ok(size.distanceTo(new Vector3().fromArray(b.l).multiplyScalar(2)) < 1e-6)
  }
  checkPose()
  draw(4)
  assert.ok(!far.visible && root.visible)
  b.o.x = b.p.x = 2.2
  b.q.setFromAxisAngle(new Vector3(0,0,1), .35)
  b.motion++
  s.motion++
  draw(40)
  checkPose()
  draw(40,b)
  assert.ok(!far.visible && !root.visible)
  draw(40)
  assert.ok(far.visible)
  checkPose()
  depot.low = false
  draw(40)
  assert.ok(!far.visible && root.visible)
})

test('Different pallet weights stay batched and only their labels cull at distance', t => {
  const depot = stockDepot(t)
  depot.touch = depot.low = false
  const stock = [310,1250].map((mass,i) => palletBox(freight('cartons',22+i,{mass,x:i*1.5,y:1,z:0})))
  const s = {cfg:{slope:0},stock,motion:0,o:new Vector3()}
  depot.update(s)
  const {labels,root} = depot.sections[0]
  assert.equal(labels.length,2) // one weight batch, one barcode batch
  const mass = labels.find(m => !m.material.map)
  assert.equal(mass.count,4)
  const colour = new Color()
  for (const [i,b] of stock.entries()) {
    mass.getColorAt(2*i,colour)
    assert.equal(colour.r*4096,b.p.mass)
  }
  const camera = new PerspectiveCamera(90,1,.026,185)
  const draw = (distance,expected) => {
    camera.position.set(0,1,distance)
    camera.updateMatrixWorld()
    depot.visibility(camera)
    assert.ok(root.visible)
    assert.ok(labels.every(m => m.visible === expected))
    assert.equal(mass.count,4)
  }
  draw(3,true)
  for (const d of [40,40.0001,39.9999]) draw(d,false)
  depot.visibility(null) // Independent cab monitor
  assert.ok(labels.every(m => m.visible))
  draw(40,false)
  draw(5,true)

  // A carried pallet gets a fresh batch. It needs the same fade and bias.
  const load = new Group()
  cargo(load,stock[0].p,true)
  batch(load)
  const paper = load.children.filter(m => m.material instanceof FreightLabel)
  assert.equal(paper.length,2)
  assert.ok([...labels,...paper].every(({material:m}) =>
    m.transparent && !m.depthWrite && m.polygonOffset && m.polygonOffsetUnits < 0))
})

test('Dock 12 extends only the title fade and still culls distant lettering without hiding the compactor', t => {
  const depot=stockDepot(t)
  depot.sections=[]
  const root=depot.compactor=createCompactor(depot.scene)
  const {labels,labelCentre}=root
  assert.ok(labelCentre.distanceTo(new Vector3(compactor.face+.113,2.456,compactor.centre))<1e-6)
  assert.ok(labels.material instanceof FreightLabel)
  assert.ok(labels.material.polygonOffset && labels.material.polygonOffsetUnits<0 && !labels.material.depthWrite)
  assert.equal(labels.material.defines.USE_LABEL_RANGE_SCALE,1)
  const {labelRangeScale,position}=labels.geometry.attributes
  // Every corner of the title uses the same extended range. The safety
  // decals and hazard stripes retain the shorter freight label range.
  assert.equal(labelRangeScale.count,position.count)
  for(let i=0;i<position.count;i++)
    assert.equal(labelRangeScale.getX(i),Math.abs(position.getY(i))<.15?2.5:1)
  assert.equal(root.labelRange,40)
  const camera=new PerspectiveCamera(90,1,.026,185)
  for(const low of [true,false]){
    depot.low=low
    depot.sim={o:labelCentre}
    for(const distance of [3,40,39.9999,40.0001,22,16,4]){
      camera.position.copy(labelCentre)
      camera.position.x+=distance
      camera.updateMatrixWorld()
      depot.visibility(camera)
      assert.equal(labels.visible,distance<40)
      assert.ok(root.visible && root.children.some(m=>m!==labels && m.visible))
      depot.visibility(null) // The fork camera gets its own distance fade.
      assert.ok(labels.visible)
    }
  }
})

test('A loose cart near the eye restores detailed rolling hardware even far from the docks', () => {
  const push = new PushArt(new Group())
  const camera = new PerspectiveCamera()
  camera.position.set(35,1,0)
  camera.updateMatrixWorld()
  push.visibility(camera,true)
  const coarse = push.carts.geometry.index.count
  assert.ok(coarse < push.fullCarts.index.count / 2)
  const cart = {o:new Vector3(35,1,-.3),q:new Quaternion()}
  push.update({push:[cart]})
  push.visibility(camera,true)
  assert.equal(push.carts.geometry,push.fullCarts)
  assert.ok(push.rollers.count > 0)
  push.update(null)
  push.visibility(camera,true)
  assert.equal(push.carts.geometry.index.count,coarse)
  push.visibility(camera,false)
  assert.equal(push.carts.geometry,push.fullCarts)
})

test('Phone grip uses an existing lighter mesh and restores the close-up rig for inspection', () => {
  const root = new Group(), grip = installGrip(root)
  const camera = new PerspectiveCamera(), lod = root.children.find(x => x.isLOD)
  camera.position.set(0,0,.62)
  camera.updateMatrixWorld()
  lod.update(camera)
  assert.equal(lod.getCurrentLevel(),0)
  grip.compact(true)
  lod.update(camera)
  assert.equal(lod.getCurrentLevel(),2)
  grip.compact(false)
  lod.update(camera)
  assert.equal(lod.getCurrentLevel(),0)
})
