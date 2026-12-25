import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, PerspectiveCamera, Raycaster, Vector3 } from 'three'
import { Deck, CabMonitor, homeEye, monitorCamera, operatorGuard } from '../src/cab.js'
import { drawTiller } from '../src/tiller.js'
import { box, group, roundBox } from '../src/art.js'
import { bakeTrim } from '../src/trim.js'
import { Sim } from '../src/physics.js'
import { setPhysicsRate, TPS, truck } from '../src/spec.js'

const near = (a,b) => assert.ok(Math.abs(a - b) < 1e-6, a + ' vs ' + b)
const v = (x, y, z) => new Vector3(x, y, z)

function withCab(fn) {
  const old = globalThis.document
  const ui = { button: false, calls: [], labels: [] }
  const c = new Proxy({
    createRadialGradient: () => ({addColorStop() {}}),
    ellipse(x, y) { ui.calls.push({ x, y }) },
    fill() { if (ui.calls.length) ui.calls[ui.calls.length - 1].colour ??= this.fillStyle },
    fillText(t) { ui.labels.push(t) },
  }, { get: (t, k) => t[k] ?? (() => {}) })
  globalThis.document = {
    body: { classList: { contains: () => true } },
    createElement: () => ({ getContext: () => c }),
    getElementById: () => ({ getContext: () => c, setAttribute() {}, classList: { toggle() {}, contains: () => ui.button } }),
  }
  try { fn(ui) }
  finally { if (old) globalThis.document = old; else delete globalThis.document }
}

test('The 7500 handle has one travel pivot and independent hydraulic switches at all three rates', () => withCab(ui => {
  const deck = new Deck(new Group()), initial = TPS
  try {
    for (const hz of [60,120,240]) {
      setPhysicsRate(hz)
      const s = new Sim({ truck:'7500', mass:0, height:truck.lift })
      const input = { lift:1, side:-1, tilt:1, extend:1 }
      s.step(input)
      s.operatorInput = input
      deck.update(s, {netKg:0, h:s.h})
      assert.equal(s.act.h, 0)
      assert.equal(deck.control.travel.rotation.z, 0)
      near(deck.control.travel.rotation.x, 0)
      assert.ok(deck.control.lift.rotation.z < 0)
      assert.ok(deck.control.hat.quaternion.x > 0 && deck.control.hat.quaternion.z > 0)
      assert.ok(deck.control.extend.position.y < 0 && deck.control.retract.position.y === 0)
      assert.equal(deck.control.root.visible, true)
      const initialSwitch = deck.control.horn.position.y
      ui.button = true
      s.operatorInput = { lift:-1, side:1, tilt:-1, extend:-1 }
      s.deadmanTime = 0.1
      s.handle = 1
      deck.update(s, {netKg:0, h:s.h})
      assert.ok(deck.control.travel.rotation.x < 0)
      assert.ok(deck.control.lift.rotation.z > 0)
      assert.ok(deck.control.hat.quaternion.x < 0 && deck.control.hat.quaternion.z < 0)
      assert.ok(deck.control.retract.position.y < 0 && deck.control.extend.position.y === 0)
      assert.ok(deck.control.horn.position.y < initialSwitch)
      assert.ok(deck.pedal.rotation.x < 0)
      ui.button = false
    }
  } finally { setPhysicsRate(initial) }
  const dock = new Sim({ truck:'4250', mass:0 })
  deck.update(dock, {netKg:0, h:dock.h})
  assert.equal(deck.control.root.visible, false)
  assert.ok(ui.labels.includes('7500-R45TT') && ui.labels.includes('km/h'))
  assert.equal(deck.display.root.parent.visible, false)
  assert.ok(deck.dockControls.root.visible)
  deck.root.updateMatrixWorld(true)
  const matTop = new Raycaster(v(.12,.46,.035), v(0,-1,0)).intersectObject(deck.footwell)[0]
  assert.ok(matTop.point.y > 2 * dock.wheels[2].radius)
}))

test('The 7500 roof preserves a clear central sightline at full lift', () => withCab(() => {
  const guard = new Group()
  operatorGuard(guard)
  guard.updateMatrixWorld(true)
  const bounds = new Box3().setFromObject(guard, true)
  near(bounds.max.y, 2.372)
  const origin = homeEye()
  for (const target of [v(0, truck.lift, -truck.head), v(-.25,truck.lift,-truck.head - truck.reach), v(.25,truck.lift,-truck.head)]) {
    const ray = new Raycaster(origin, target.sub(origin).normalize())
    assert.equal(ray.intersectObject(guard).length, 0)
  }
  let draws = 0
  guard.traverseVisible(m => { if (m.isMesh) draws++ })
  assert.ok(draws <= 6)
}))

test('A level monitor follows mast sway but does not arc with fork tilt', () => {
  const s = new Sim({ mass:0, height:6.4, extension:.577, shift:.091 })
  const cam = new PerspectiveCamera()
  monitorCamera(s, cam)
  const initial = s.local(cam.position)
  s.mastDX = .023
  s.mastDZ = -.085
  s.tilt = 4
  monitorCamera(s, cam)
  near(s.local(cam.position).distanceTo(initial.clone().add(v(.023,0,-.085))), 0)
  const fixed = cam.position.clone()
  monitorCamera(s, cam, true)
  near(cam.position.distanceTo(fixed), 0)
  near(cam.getWorldDirection(v(0,0,0)).applyQuaternion(s.q.clone().invert()).y, Math.sin(4 * Math.PI / 180))
})

test('The yellow heading dot follows steering even when the spinner crosses it', () => withCab(ui => {
  const steer = .704
  drawTiller({ cfg:{assist:true}, steer, discAngle:2.05 })
  assert.equal(ui.calls[0].colour, '#ffda31')
  near(ui.calls[0].x, Math.sin(steer) * 102)
  near(ui.calls[0].y, -Math.cos(steer) * 102)
  assert.equal(ui.calls.at(-1).colour, '#ffda31')
  near(ui.calls.at(-1).x, ui.calls[0].x)
}))

test('Rigid trim baking keeps the same surface, orientation and separate pick target', () => {
  const parent = new Group(), assembly = group(parent, .273, .4, -.815)
  parent.rotation.y = .49
  const block = group(assembly, -.3, .45, .21)
  block.rotation.z = .36
  box(block, 0x10191e, .1, .3, .12, .2, .8, .1)
  box(block, 0xa64521, -.2, .7, 0, -.9, .12, .2)
  const touch = box(assembly, 0xf0ebe0, -.3, .8, .2, .08, .08, .02)
  parent.updateMatrixWorld(true)
  const bbox = new Box3().setFromObject(assembly, true)
  bakeTrim(assembly, true, touch)
  parent.updateMatrixWorld(true)
  const after = new Box3().setFromObject(assembly, true)
  near(after.min.distanceTo(bbox.min), 0)
  near(after.max.distanceTo(bbox.max), 0)
  assert.equal(touch.parent, assembly)
  const cooked = assembly.children.filter(m => m.material?.vertexColors)
  assert.equal(cooked.length, 1)
  const geo = cooked[0].geometry
  for (let i = 0; i < geo.index.count; i+=3) {
    const p = j => new Vector3().fromBufferAttribute(geo.attributes.position, geo.index.getX(i+j))
    const n = new Vector3().fromBufferAttribute(geo.attributes.normal, geo.index.getX(i))
    assert.ok(p(1).sub(p(0)).cross(p(2).sub(p(0))).dot(n) > 0)
  }
})

test('Re-indexed fillets preserve the original vertex positions and normals', () => {
  const g = new Group()
  const first = roundBox(g, 0x565d64, 0, 0, 0, .079, .095, .08, .014).geometry
  roundBox(g, 0x111315, 0, .155, 0, .079, .095, .08, .014)
  bakeTrim(g)
  assert.equal(g.children.length, 1)
  const joint = g.children[0].geometry
  assert.equal(joint.index.count, 2 * first.attributes.position.count)
  assert.ok(joint.attributes.position.count < .3 * joint.index.count)
  for (const key of ['position', 'normal']) {
    const a = new Vector3(), b = new Vector3()
    for (let i = 0; i < first.attributes[key].count; i++) {
      a.fromBufferAttribute(first.attributes[key], i)
      b.fromBufferAttribute(joint.attributes[key], joint.index.getX(i))
      near(a.distanceTo(b), 0)
    }
  }
})

test('7500 • the display sees live gauges, disconnect and restore, separately from the fork monitor',()=>withCab(ui=>{
  const parent=new Group(),deck=new Deck(parent)
  const sim=new Sim({truck:'7500',mass:0})
  const gauges={netKg:1112,h:4.88}
  deck.update(sim,gauges)
  parent.updateMatrixWorld(true)
  const labels=ui.labels.map(String)
  assert.ok(labels.some(x=>x.includes('1112')||x.includes('1,112')))
  assert.ok(labels.some(x=>x.includes('4.88')))
  const {screen,root}=deck.display
  const centre=screen.getWorldPosition(new Vector3())
  assert.ok(centre.x<-.1 && centre.y>2 && centre.z<-.45)
  assert.ok(deck.stop.position.x>.20 && deck.stop.position.z<-.32)
  const from=homeEye()
  for(const x of [-.46,0,.46])for(const y of [-.46,0,.46]){
    const to=screen.localToWorld(v(x,y,0))
    const ray=new Raycaster(from,to.sub(from).normalize())
    assert.equal(ray.intersectObject(root)[0]?.object,screen)
  }
  const start=deck.lcd.version
  sim.operatorInput={powerLoss:true}
  deck.update(sim,gauges)
  near(deck.stopCap.position.y,-.010)
  assert.ok(deck.lcd.version>start)
  const cut=deck.lcd.version
  deck.update(sim,gauges)
  assert.equal(deck.lcd.version,cut)
  sim.operatorInput={}
  deck.update(sim,gauges)
  near(deck.stopCap.position.y,0)
  assert.ok(deck.lcd.version>cut)
  const view={truck:{g:parent},mode:'Cab',detail:-1}
  const mon=new CabMonitor(view)
  for(const n of [1,2]){
    mon.size=n;mon.place(sim);parent.updateMatrixWorld(true)
    const left=new Box3().setFromObject(root.getObjectByName('Instrument housing and recessed glass'),true)
    const right=new Box3().setFromObject(mon.main,true)
    assert.ok(right.min.x>0 && left.max.x<0)
    assert.ok(!left.intersectsBox(right))
  }
  view.mode='Orbit'
  for(let i=0;i<8;i++){
    view.detail=i;mon.place(sim)
    assert.equal(mon.rig.visible,false)
  }
}))
