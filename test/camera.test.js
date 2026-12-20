import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Euler, Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { face, forkRot } from '../src/inertia.js'
import { neutralGuideY, levelMark, monitorCamera, forkCamera } from '../src/cab.js'
import { truck as T } from '../src/spec.js'

const lens = () => new PerspectiveCamera(52, 16 / 9, 0.021, 100)
function close(a, b) {
  assert.ok(Math.abs(a - b) < 1e-8, a + ' differs from ' + b)
}

test('Cab monitor defaults to a carriage-level lens with no tilt-induced rotation or translation', () => {
  for (const mass of [0, 1100]) {
    const s = new Sim({ mass, height: 2.6, shift: 0.062, extension: 0.42 })
    s.q.setFromEuler(new Euler(0.034, 0.67, -0.055, 'YXZ'))
    const cam = lens()
    monitorCamera(s, cam)
    const baseline = cam.matrixWorld.clone()
    const rack = s.world(face(s).add(new V(0.1, 0, -2.5)))
    const fixedPoint = rack.clone().project(cam)
    let last = [-Infinity, -Infinity]
    for (const tilt of [T.tiltDown, 0, T.tiltUp]) {
      s.tilt = tilt
      monitorCamera(s, cam)
      assert.ok(cam.matrixWorld.equals(baseline))
      assert.ok(cam.quaternion.equals(s.q))
      close(cam.getWorldDirection(new V()).distanceTo(new V(0, 0, -1).applyQuaternion(s.q)), 0)
      close(rack.clone().project(cam).distanceTo(fixedPoint), 0)
      const guides = [-1, 1].map((side) => {
        const blade = side > 0 ? s.flex.right : s.flex.left
        const point = new V(side * T.forkOffset, -blade.tip, -T.forkLength)
        return s.world(point.applyQuaternion(forkRot(s)).add(face(s))).project(cam).y
      })
      guides.forEach((y, i) => {
        assert.ok(y > last[i] && Math.abs(y) < 0.9)
        if (tilt === 0 && !mass) close(y, neutralGuideY(cam))
        if (tilt > 0) assert.ok(y > neutralGuideY(cam))
        if (tilt < 0) assert.ok(y < neutralGuideY(cam))
      })
      last = guides
    }
  }
})

test('Cab monitor translates with carriage height, side shift and reach on an inclined truck', () => {
  for (const mass of [0, 2041]) {
    const s = new Sim({ mass, height: 0.35, tilt: 2 })
    s.q.setFromEuler(new Euler(-0.14, 2.1, 0.035, 'YXZ'))
    const cam = lens()
    monitorCamera(s, cam)
    const origin = s.local(cam.position).sub(face(s))
    for (const [h, reach, shift] of [
      [T.free, 0.3, -T.side],
      [T.lift, T.reach, T.side],
    ]) {
      Object.assign(s, { h, reach, shift })
      monitorCamera(s, cam)
      close(s.local(cam.position).sub(face(s)).distanceTo(origin), 0)
      assert.ok(cam.quaternion.equals(s.q))
    }
  }
})

test('Optional tilt follows the blades and leaves the full-screen Forks camera independent', () => {
  const monitor = lens(),
    full = lens()
  for (const mass of [0, 1100]) {
    const s = new Sim({ mass, height: 2.8, extension: T.reach, shift: T.side, lateral: 0.17 })
    for (const tilt of [T.tiltUp, T.tiltDown, 0]) {
      s.tilt = tilt
      forkCamera(s, full)
      const previous = full.matrixWorld.clone()
      monitorCamera(s, monitor, true)
      assert.ok(monitor.quaternion.equals(s.q.clone().multiply(forkRot(s))))
      monitorCamera(s, monitor, false)
      assert.ok(monitor.quaternion.equals(s.q))
      assert.ok(!monitor.matrixWorld.equals(previous))
      assert.ok(full.matrixWorld.equals(previous))
    }
  }
})

test('Guides are fixed at straight zero through loading, changes in tilt and independent blade sag', () => {
  const cam = lens()
  const fixed = neutralGuideY(cam)
  for (const mass of [0, 2041]) {
    const s = new Sim({ height: 2, mass, lateral: 0.15, shift: 0.045 })
    for (const follow of [false, true]) {
      for (const tilt of [0, 3.2, -1.2]) {
        s.tilt = tilt
        monitorCamera(s, cam, follow)
        close(neutralGuideY(cam), fixed)
        assert.equal(levelMark(s), tilt === 0)
        if (!tilt) {
          for (const side of [-1, 1]) {
            const point = new V(side * T.forkOffset, 0, -T.forkLength).add(face(s))
            close(s.world(point).project(cam).y, fixed)
            point.y -= (side === 1 ? s.flex.right : s.flex.left).tip
            if (mass) assert.ok(s.world(point).project(cam).y < fixed)
          }
        }
      }
    }
  }
  for (const sign of [-1, 1]) {
    assert.equal(levelMark({tilt: sign * 0.049}), true)
    assert.equal(levelMark({tilt: sign * 0.051}), false)
  }
})
