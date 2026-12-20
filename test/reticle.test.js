import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Group, Vector3 } from 'three'
import { CabMonitor, neutralGuideY } from '../src/cab.js'
import { Sim } from '../src/physics.js'

// Exercise the actual monitor scene graph with a small stand-in for the
// texture canvas and the GPU. Three.js runs the camera and frustum math.
test('Cab monitor keeps both guides fixed while the optional 0° cue follows tilt only when enabled', () => {
  const old = globalThis.document
  const discard = () => {}
  const paint = new Proxy({}, { get: () => discard })
  globalThis.document = {
    createElement: () => ({ getContext: () => paint }),
    getElementById: () => ({ classList: { toggle: discard }, setAttribute: discard }),
  }
  try {
    const cam = new PerspectiveCamera(77, 16 / 9, 0.026, 95)
    cam.position.set(-0.035, 1.912, 0.136)
    cam.lookAt(new Vector3(-0.265, 2.028, -0.503))
    cam.updateMatrixWorld()
    let passes = 0
    const view = {
      cam, mode: 'Cab', truck: { g: new Group() },
      ren: { shadowMap: { autoUpdate: true }, setRenderTarget: discard, render: () => passes++ },
    }
    const display = new CabMonitor(view)
    assert.equal(display.zero.visible, false)
    const lines = display.main.children.filter((m) => m.material?.map?.image?.height === 32)
    assert.equal(lines.length, 2)
    const coords = lines.map((m) => m.position.clone())
    assert.ok(coords[0].x < 0 && coords[1].x > 0)
    const s = new Sim({ height: 2.4, mass: 0 })
    const targetY = neutralGuideY(display.cam)
    for (const size of [1, 2]) {
      display.size = size
      for (const follow of [true, false]) {
        view.followForkTilt = follow
        for (const [tilt, show] of [[0, false], [0, true], [-3, true], [4, true], [0, true], [0, false], [4, false], [-3, false]]) {
          view.showForkZero = show
          s.tilt = tilt
          s.flex.left.tip = 0.01
          s.flex.right.tip = 0.025
          display.draw(s)
          assert.equal(display.zero.visible, show && tilt === 0)
          for (const [i, m] of lines.entries()) {
            assert.equal(m.visible, true)
            assert.ok(m.position.equals(coords[i]))
            const screenY = (m.position.y - display.screen.position.y) * 2 / display.screen.scale.y
            assert.ok(Math.abs(screenY - targetY) < 1e-12)
            assert.equal(m.position.y, display.zero.position.y)
          }
        }
      }
    }
    assert.equal(passes, 32)
  } finally {
    if (old) globalThis.document = old
    else delete globalThis.document
  }
})
