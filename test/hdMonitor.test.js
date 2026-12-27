import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { CabMonitor, homeEye } from '../src/cab.js'
import { createReachDisplay } from '../src/reachDisplay.js'
import { Sim } from '../src/physics.js'

function lcdFixture(t) {
  const noop = () => {}, old = globalThis.document
  const paint = new Proxy({}, {get: () => noop})
  globalThis.document = {
    createElement: () => ({getContext: () => paint}),
    getElementById: () => ({classList: {toggle: noop}, setAttribute: noop}),
  }
  t.after(() => { if (old) globalThis.document = old; else delete globalThis.document })
  const g = new Group(), display = createReachDisplay(g)
  const cam = new PerspectiveCamera(85, 16/9, .026, 95)
  cam.position.copy(homeEye())
  const widths = [], cameras = []
  const view = {
    hd: true, hdPixels: 'auto', mode: 'Cab', cam, truck: {g, deck: {display}}, dirty: false,
    lighting: {states: [{on: true, angle: 0}]},
    depot: {visibility(c) {
      cameras.push(c)
      assert.ok(c.position.clone().applyMatrix4(c.matrixWorldInverse).length() < 1e-6)
    }},
    ren: {shadowMap: {autoUpdate: true}, setRenderTarget: noop, render() { widths.push(m.target.width) }},
  }
  t.mock.method(performance, 'now', () => 100)
  const m = new CabMonitor(view), s = new Sim({truck:'7500',mass:0,height:.17})
  t.after(() => m.cancelFeed())
  function draw() {
    m.place(s)
    cam.lookAt((m.rig.visible ? m.screen : m.inset).getWorldPosition(new Vector3()))
    cam.updateMatrixWorld()
    m.draw(s, true)
  }
  return {view, m, draw, cameras, widths}
}

test('HD LCD culls with the fork lens, refreshes on lighting changes and catches the final frame once', async t => {
  const {view, m, draw, cameras, widths} = lcdFixture(t)
  draw()
  draw()
  assert.deepEqual(widths, [352])
  assert.equal(view.dirty, false)
  const pending = m.feedTimer
  assert.ok(pending)
  view.lighting.states[0].angle = .12
  draw()
  assert.equal(m.feedTimer, null)
  assert.deepEqual(widths, [352,352])
  draw()
  await new Promise(resolve => setTimeout(resolve, 60))
  assert.ok(view.dirty)
  view.dirty = false
  draw()
  assert.equal(m.feedTimer, null)
  m.cycle()
  draw()
  draw()
  view.separateForkMonitor = true
  draw()
  m.cycle()
  draw()
  assert.deepEqual(widths, [352,352,352,640,640,480,640])
  view.hdPixels='native'
  view.separateForkMonitor=false
  view.lighting.states[0].angle=0
  m.enlarged=false
  draw()
  assert.equal(m.mode,'preview')
  assert.equal(widths.length,8)
  assert.equal(widths.at(-1),640)
  assert.equal(cameras.length, widths.length)
  assert.ok(cameras.every(camera => camera === m.cam))
})

test('Only an actual HD LCD pass in Inspect needs a second directional shadow update', t => {
  const {view, m, draw} = lcdFixture(t)
  const shadow = view.ren.shadowMap
  shadow.autoUpdate = false
  const passes = []
  view.ren.render = () => {
    passes.push(shadow.needsUpdate)
    shadow.needsUpdate = false // WebGLShadowMap consumes the pending update.
  }
  shadow.needsUpdate = true
  draw()
  assert.deepEqual(passes, [true])
  assert.equal(shadow.needsUpdate, false, 'Cab shares its map with the LCD')
  view.mode = 'Orbit'
  for (const detail of [0, 7]) {
    view.detail = detail
    m.lastHDFeed = -Infinity
    const before = passes.length
    draw()
    assert.equal(passes.length, before + 1)
    assert.equal(passes.at(-1), true, 'the lens needs the warehouse map')
    assert.equal(shadow.needsUpdate, true, 'the close-up needs its own map')
    shadow.needsUpdate = false
    draw()
    assert.equal(passes.length, before + 1, 'the next LCD frame is deferred')
    assert.equal(shadow.needsUpdate, false)
    assert.equal(shadow.autoUpdate, false)
  }
})

test('The guide lines and optional level cue stay on the integrated and separate screens', t => {
  const {view, m, draw} = lcdFixture(t)
  view.showForkZero = true
  draw()
  assert.ok(m.inset.visible)
  assert.equal(m.marks.length, 3)
  for (const mark of m.marks) {
    assert.equal(mark.parent, m.inset)
    assert.ok(mark.visible)
  }
  view.separateForkMonitor = true
  view.showForkZero = false
  draw()
  assert.ok(!m.inset.visible && m.rig.visible)
  assert.equal(m.guides.length, 2)
  for (const guide of m.guides) {
    assert.equal(guide.parent, m.main)
    assert.ok(guide.visible)
  }
  assert.equal(m.zero.visible, false)
})
