import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, PerspectiveCamera, Vector3 } from 'three'
import { CabMonitor, homeEye } from '../src/cab.js'
import { createReachDisplay } from '../src/reachDisplay.js'
import { Sim } from '../src/physics.js'

test('HD LCD culls with the fork lens, refreshes on lighting changes and catches the final frame once', async t => {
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
