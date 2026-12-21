import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { freight } from '../src/freight.js'
import { palletBox } from '../src/geometry.js'
import { face, forkRot, loadBase, loadRot } from '../src/inertia.js'
import { tipLocal } from '../src/flex.js'
import { View } from '../src/view.js'
import { palletPocket } from '../src/spec.js'
import { cargoPose, nearestStock, pickCargo, LoadMarker } from '../src/loadMarker.js'

const unit = (uid, x, y, z, yaw = 0) =>
  palletBox({
    uid,
    kind: 'cartons',
    mass: 500 + 100 * uid,
    x,
    y,
    z,
    yaw,
    cargoY: 0.63,
    depth: 0.74,
    lateral: 0.09,
  })
const close = (a, b) => assert.ok(a.distanceTo(b) < 1e-10, a.toArray() + ' / ' + b.toArray())

test('Sleeve guides reach both long tips and the gripper view fits an entire drum at desktop sizes', () => {
  const previous = globalThis.document
  const bare = { getBoundingClientRect: () => ({ width: 0 }) }
  globalThis.document = {
    querySelector: () => ({ getBoundingClientRect: () => ({ width: 278 }) }),
    getElementById: () => bare,
  }
  try {
    const s = new Sim({ attachment: 'extensions' })
    const drum = new Sim({ attachment: 'clamp', mass: 218 })
    drum.step({ grip: true })
    for (let i = 0; i < 90; i++) drum.step()
    assert.equal(drum.load.kind, 'drum')
    for (const [w, h] of [
      [1366, 768],
      [1680, 1050],
      [1920, 1080],
    ]) {
      const v = Object.assign(Object.create(View.prototype), {
        mode: 'Blades',
        cam: new PerspectiveCamera(42, w / h, 0.026, 95),
        w,
        h,
        depot: { trailers: [], frameTrailers() {} },
      })
      v.reset()
      const visible = (pt) => {
        const [x, y] = v.project(pt)
        assert.ok(x > 20 && x < w - 298 && y > 160 && y < h - 60, [w, h, x, y].join(', '))
      }
      v.camera(s)
      for (const side of [-1, 1]) {
        const tip = tipLocal(s, side)
        assert.equal(tip.z, -1.5)
        visible(s.world(tip.applyQuaternion(forkRot(s)).add(face(s))))
      }
      v.camera(drum)
      for (let i = 0; i < 16; i++)
        for (const y of [0, 0.88]) {
          const a = (i * Math.PI) / 8
          const rim = new V(0.29 * Math.sin(a), y, 0.29 * Math.cos(a))
          visible(drum.world(rim.applyQuaternion(loadRot(drum)).add(loadBase(drum))))
        }
    }
  } finally {
    if (previous) globalThis.document = previous
    else delete globalThis.document
  }
})

test('Load marker includes the base and contents, and projects vertically onto the tilted pallet', () => {
  const s = new Sim({
    height: 2.7,
    extension: 0.35,
    shift: -0.05,
    tilt: 2,
    cargoY: 0.51,
    depth: 0.79,
    lateral: 0.12,
  })
  s.q.setFromAxisAngle(new V(0, 1, 0), 0.67)
  const m = cargoPose(s, null)
  close(
    m.centre,
    new V(0.12, palletPocket + 0.51, -0.19)
      .applyQuaternion(loadRot(s))
      .add(loadBase(s))
      .applyQuaternion(s.q)
      .add(s.o),
  )
  assert.ok(Math.abs(m.normal.dot(m.foot.clone().sub(m.base))) < 1e-10)
  assert.equal(m.centre.x, m.foot.x)
  assert.equal(m.centre.z, m.foot.z)
  assert.ok(m.centre.distanceTo(s.world(s.mass.c)) > 0.4)
})

test('A loose load uses its own pose, including yaw and any independent motion', () => {
  const b = unit(1, -1, 2, 5, Math.PI / 2)
  close(cargoPose(null, b).centre, new V(-1.14, 2.63 + palletPocket, 4.91))
  b.body = { com: new V(-1.2, 2.7, 5.03) }
  close(cargoPose(null, b).centre, b.body.com)
  b.q.setFromAxisAngle(new V(1, 0, 0), Math.PI / 2)
  assert.equal(cargoPose(null, b).foot, null)
})

test('Only a loose drum on its side shows axial rpm, excluding sliding and tumbling', () => {
  const drum = palletBox(freight('drum', 10, { x: 0, y: 0, z: 0 }))
  const omega = new V(0, 8, 0)
  drum.body = { com: drum.o.clone(), omega, v: new V(10, 0, 0) }
  assert.equal(cargoPose(null, drum).rpm, null)
  drum.q.setFromAxisAngle(new V(0, 0, 1), Math.PI / 2)
  assert.ok(cargoPose(null, drum).rpm < 1e-10)
  for (const sign of [-1, 1]) {
    omega.x = sign * 2 * Math.PI
    assert.ok(Math.abs(cargoPose(null, drum).rpm - 60) < 1e-10)
  }
  drum.body = null
  assert.equal(cargoPose(null, drum).rpm, 0)
})

test('Automatic focus prefers the aligned bay, then the load actually supported by the blades', () => {
  const s = new Sim({ height: 0.095, mass: 0 })
  const { x, z } = s.o
  const near = unit(2, x + 1.4, 0, z - 2.4),
    target = unit(3, x, 0, z - 3.0)
  s.stock = [unit(1, x, 1.72, z - 2.7), near, target]
  assert.equal(nearestStock(s), target)
  s.pickup = { box: near }
  assert.equal(nearestStock(s), near)
})

test('Click inspection chooses the first visible load and clears on a miss or new run', () => {
  const s = new Sim({ mass: 0 })
  const { x, z } = s.o
  const front = unit(1, x + 1.6, 0, z - 3, 0.42),
    rear = unit(2, x - 0.1, 0, z - 3)
  s.stock = [rear, front]
  const cam = new PerspectiveCamera(60, 1.5, 0.026, 95)
  cam.position.set(x + 6, 0.6, z - 3)
  cam.lookAt(front.o)
  cam.updateMatrixWorld()
  assert.equal(pickCargo(s, cam, { x: 0, y: 0 }), front.p)
  assert.equal(pickCargo(s, cam, { x: 0, y: 0.8 }), null)
  const previous = globalThis.document
  globalThis.document = { querySelectorAll: () => [] }
  try {
    const labels = []
    const g = new Proxy({ fillText: (t) => labels.push(t) }, { get: (obj, k) => obj[k] ?? (() => {}) })
    const v = { current: s, cam, w: 960, h: 640, g, showCargoCog: true, project: () => [800, 510] }
    const marker = new LoadMarker()
    marker.draw(v, s)
    assert.ok(labels.includes('700 kg'))
    marker.pick(v, 480, 320)
    marker.draw(v, s)
    assert.equal(marker.pin, 1)
    assert.ok(labels.includes('600 kg'))
    marker.pick(v, 480, 70)
    assert.equal(marker.pin, null)
    marker.pick(v, 480, 320)
    marker.draw(v, new Sim())
    assert.equal(marker.pin, null)
  } finally {
    if (previous) globalThis.document = previous
    else delete globalThis.document
  }
})
