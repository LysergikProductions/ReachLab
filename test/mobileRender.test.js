import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Frustum, Group, Matrix4, PerspectiveCamera, Quaternion, Vector3} from 'three'
import {Depot} from '../src/depot.js'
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

test('Touch stock preserves pose and hiding, with normal carton meshes and full near detail', t => {
  paint(t)
  const scene = new Group(), stockRoot = new Group()
  scene.add(stockRoot)
  const empty = {update(){},visibility(){}}
  const depot = Object.assign(Object.create(Depot.prototype), {
    touch:true, low:true, scene, stockRoot, trailers:[], docks:empty, pushArt:empty, slope:0,
    racks:new Group(), rackSections:[], rackBounds:new Box3(), frustum:new Frustum(), clip:new Matrix4(),
  })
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
