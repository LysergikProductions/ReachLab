import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion, Vector3 as V, PerspectiveCamera } from 'three'
import { Sim } from '../src/physics.js'
import { DT, truck, DEG } from '../src/spec.js'
import { hornField, hornMount } from '../src/horn.js'
import { drawTiller } from '../src/tiller.js'
import { sample, csv } from '../src/telemetry.js'

const near = (x, y, eps = 1e-9) => assert.ok(Math.abs(x - y) < eps, x + ' vs ' + y)
test('Rotating the cab disc at 2.75:1 leaves the dot, angle and keyboard travel intact', () => {
  const s = new Sim({ assist: false, tillerRatio: 2.75 })
  assert.equal(s.cfg.tillerRatio, 2.75)
  const old = globalThis.document
  const ellipses = [],
    labels = [],
    angles = []
  const proxy = new Proxy(
    {
      createRadialGradient() {
        return { addColorStop() {} }
      },
      fillText(text) {
        labels.push(text)
      },
      rotate(a) {
        angles.push(a)
      },
      ellipse(...args) {
        ellipses.push(args)
      },
    },
    { get: (t, k) => t[k] ?? (() => {}) },
  )
  globalThis.document = {
    body: { classList: { contains: () => true } },
    getElementById: () => ({ getContext: () => proxy }),
  }
  try {
    s.turnDisc(110 * DEG)
    near(s.steer, 40 * DEG)
    drawTiller(s)
    near(angles[0], 110 * DEG)
    near(ellipses[0][0], Math.sin(40 * DEG) * 102)
    near(ellipses[0][1], -Math.cos(40 * DEG) * 102)
    assert.ok(labels.includes('R 40°'))
  } finally {
    if (old) globalThis.document = old
    else delete globalThis.document
  }
  for (const ratio of [1.78, 2.5, 2.75, 3, 4]) {
    const sim = new Sim({ assist: false, tillerRatio: ratio })
    for (let n = 0; n < 80; n++) sim.steering({ steer: -1 })
    near(sim.steer, -80 * 1.6 * DT)
    near(sim.discAngle, sim.steer * ratio)
    sim.steering({ center: true })
    near(sim.discAngle, sim.steer * ratio)
    sim.steering({ encoder: [6 * Math.PI, -0.03] })
    near(sim.steer, truck.steerLimit - 0.03 / ratio)
    assert.equal(sim.lockCount, 1)
  }
})
test('Ratio does not change the truck response to identical key commands', () => {
  const a = new Sim({ assist: false, tillerRatio: 1.78 })
  const b = new Sim({ assist: false, tillerRatio: 2.75 })
  const columns = csv([sample(a, {})])
    .trim()
    .split('\n')[0]
    .split(',')
  const disc = columns.indexOf('tiller_turns')
  assert.ok(disc > 0)
  for (let i = 0; i < 280; i++) {
    const u = { drive: 1, steer: i < 115 ? 1 : i < 168 ? -1 : 0, center: i === 168, fine: i < 25 }
    a.step(u)
    b.step(u)
    const x = sample(a, u),
      y = sample(b, u)
    near(x[disc] * 2.75, y[disc] * 1.78)
    x[disc] = y[disc]
    assert.deepEqual(x, y)
  }
})
test('A change in head orientation mirrors horn pan. Turning truck and listener together preserves all cues', () => {
  const s = { q: new Quaternion(), o: new V(0, 0, 0) }
  const camera = new PerspectiveCamera()
  camera.position.set(-0.035, 1.912, 0.136)
  const cab = hornField(s, camera)
  assert.ok(cab.pan > 0.2 && cab.pan < 0.5)
  camera.rotateY(Math.PI)
  const rear = hornField(s, camera)
  near(cab.pan, -rear.pan)
  near(cab.distance, rear.distance)
  assert.ok(cab.cutoff > rear.cutoff)
  s.q.setFromAxisAngle(new V(0, 1, 0), 1.42)
  s.o.set(-7, 1, 3)
  camera.quaternion.premultiply(s.q)
  camera.position.applyQuaternion(s.q).add(s.o)
  const turned = hornField(s, camera)
  for (const key of Object.keys(turned)) near(turned[key], rear[key])
})
test('The horn is brighter on axis. Its direct level decreases faster than room reflections', () => {
  const s = { o: new V(), q: new Quaternion() }
  const camera = new PerspectiveCamera()
  const at = (z) => {
    camera.position.copy(hornMount)
    camera.position.z += z
    camera.lookAt(new V().copy(hornMount))
    return hornField(s, camera)
  }
  const front = at(-1.4),
    back = at(1.4),
    far = at(-9)
  assert.ok(front.cutoff > back.cutoff * 2)
  assert.ok(front.direct > back.direct && front.direct > far.direct * 5)
  assert.ok(front.wet / front.direct < far.wet / far.direct)
  near(front.pan, 0)
  assert.ok(Object.values(at(0)).every(Number.isFinite))
})
