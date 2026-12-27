import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Raycaster, PerspectiveCamera, Euler, Vector3 as V } from 'three'
import { View } from '../src/view.js'
import { Sim } from '../src/physics.js'
import { face, forkRot } from '../src/inertia.js'
import { neutralGuideY, levelMark, monitorCamera, forkCamera } from '../src/cab.js'
import { truckBoxes } from '../src/geometry.js'
import { reachAssembly } from '../src/reachAssembly.js'
import { cameraGuard } from '../src/reachCamera.js'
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
        if (tilt === 0 && !mass) close(y, neutralGuideY(cam, T.forkLength, s))
        if (tilt > 0) assert.ok(y > neutralGuideY(cam, T.forkLength, s))
        if (tilt < 0) assert.ok(y < neutralGuideY(cam, T.forkLength, s))
      })
      last = guides
    }
  }
})

test('7500 monitor rises with the mast carriage and stays back through reach and side shift', () => {
  const cam = lens()
  for (const mass of [0, 2041]) {
    const s = new Sim({truck:'7500', mass, height:.35, tilt:2})
    s.q.setFromEuler(new Euler(-.14, 2.1, .035, 'YXZ'))
    monitorCamera(s, cam)
    const start = s.local(cam.position)
    for (const h of [.35, T.free, T.lift]) for (const reach of [0,.3,T.reach])
      for (const shift of [-T.side,0,T.side]) for (const tilt of [-3,0,4]) {
        Object.assign(s, {h, reach, shift, tilt})
        monitorCamera(s, cam)
        const position = s.local(cam.position)
        close(position.y - start.y, h - .35)
        close(position.x, start.x)
        close(position.z, start.z)
        assert.ok(cam.quaternion.equals(s.q))
        if (!tilt) {
          const tip = s.world(face(s).add(new V(T.forkOffset, 0, -T.forkLength)))
          close(tip.project(cam).y, neutralGuideY(cam, T.forkLength, s))
        }
      }
  }
})

test('7500 pickup leaves both cab feeds at the mast and moves the loaded Forks view outboard', () => {
  const s = new Sim({truck:'7500', mass:1100, height:1.4, extension:T.reach, shift:T.side})
  const cam = lens(), full = lens(), pallet = s.load
  for (const follow of [true,false]) {
    s.load = null
    monitorCamera(s, cam, follow)
    const before = cam.matrixWorld.clone()
    forkCamera(s, full)
    const empty = full.position.clone()
    s.load = pallet
    monitorCamera(s, cam, follow)
    assert.ok(cam.matrixWorld.equals(before))
    forkCamera(s, full)
    assert.ok(full.position.distanceTo(empty) > .5)
    close(s.local(full.position).sub(face(s)).x, .538 + (pallet.dx || 0))
  }
})

test('4250 monitor still travels with the slide and looks around a load', () => {
  for (const mass of [0,1100]) for (const follow of [false,true]) {
    const s = new Sim({truck:'4250', height:.35, mass})
    const cam = lens()
    for (const shift of [-T.side,T.side]) for (const tilt of [-3,0,5]) {
      Object.assign(s, {shift, tilt})
      monitorCamera(s, cam, follow)
      const offset = new V(mass ? .538 + (s.load.dx || 0) : 0, .098, -.013)
      if (follow) offset.applyQuaternion(forkRot(s))
      close(s.local(cam.position).sub(face(s)).distanceTo(offset),0)
      close(neutralGuideY(cam, s.flex.length, s), -.098*cam.projectionMatrix.elements[5]/(s.flex.length-.013))
    }
  }
})

test('Optional tilt on the monitor leaves the loaded assisted camera independent', () => {
  const monitor = lens(),
    full = lens()
  for (const mass of [29, 1100]) {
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

test('7500 mast lens, guard contact and pallet stop match their separate moving frames', () => {
  const body = new Group(), slide = new Group(), cam = lens()
  const assembly = reachAssembly(body, slide, () => {})
  const lensFace = body.getObjectByName('Mast camera glass')
  assert.ok(lensFace)
  const s = new Sim({truck:'7500', height:1.3, mass:0})
  s.q.setFromEuler(new Euler(.014, .83, -.015, 'YXZ'))
  for (const reach of [0,.033,.1,.25,.4,T.reach]) for (const shift of [-T.side,0,T.side])
    for (const tilt of [-3,0,4]) {
      Object.assign(s, {reach,shift,tilt,mastDX:.018,mastDZ:-.031})
      assembly.update(s)
      slide.position.copy(face(s))
      slide.quaternion.copy(forkRot(s))
      body.updateMatrixWorld()
      slide.updateMatrixWorld()
      monitorCamera(s, cam)
      const optical = lensFace.localToWorld(new V(0,-.5,0))
      close(s.world(optical).distanceTo(cam.position),0)
      const boxes = truckBoxes(s)
      const guard = boxes.find(b => b.pocketPart === 'camera')
      const pad = boxes.find(b => b.pocketPart === 'stop')
      const centre = s.local(guard.o)
      close(centre.distanceTo(optical.clone().add(new V(0,0,guard.l[2]-cameraGuard.recess))),0)
      close(guard.e[2].distanceTo(new V(0,0,1).applyQuaternion(s.q)),0)
      close(s.local(pad.o).distanceTo(slide.localToWorld(new V(.119,.058,.042))),0)
      if (!tilt) {
        // Both nominal tip positions must clear the linkage and guard
        // without masking any steel during the cab camera render pass.
        for (const side of [-1,1]) {
          const line = slide.localToWorld(new V(side*T.forkOffset,0,-T.forkLength)).sub(optical)
          const ray = new Raycaster(optical, line.clone().normalize(), cam.near, line.length())
          assert.equal(ray.intersectObjects([body,slide]).length,0)
        }
      }
    }
})

test('Empty view 4 matches the monitor lens and projection as the mast and carriage move', t => {
  const before = globalThis.document
  t.after(() => { if (before) globalThis.document = before; else delete globalThis.document })
  let panelWidth = 245
  const panel = () => ({ getBoundingClientRect: () => ({width: panelWidth}) })
  globalThis.document = {
    querySelector: panel, body: {classList: {toggle(){}}},
    getElementById: () => ({getBoundingClientRect: () => ({width: 0}), closest: () => ({})}),
  }
  for (const truck of ['7500','4250']) for (const attachment of ['forks','extensions']) {
    const s = new Sim({truck, attachment, mass: 0})
    const v = Object.assign(Object.create(View.prototype), {
      mode: 'Forks', cam: new PerspectiveCamera(), detail: -1, depot: {frameTrailers(){}},
      w: 1280, h: 720, current: s, over: {}, el: {style: {}}, showFov(){},
    })
    v.setMode('Overhead')
    assert.equal(v.over.hidden, false)
    v.setMode('Forks')
    assert.equal(v.over.hidden, true, 'Camera 4 has no on-screen guide overlay')
    const lcd = lens()
    s.q.setFromEuler(new Euler(.022,1.36,-.013,'YXZ'))
    for (const follow of [false, true]) for (const width of [1280, 1720, 900])
      for (const tilt of [-3,0,4]) {
        panelWidth = tilt < 0 ? 0 : 245
        Object.assign(s, {tilt, h: tilt < 0 ? .12 : 3.87, reach: s.dock ? 0 : tilt ? .43 : 0,
          shift: tilt ? .071 : 0, mastDX:.02, mastDZ:-.021})
        v.w = width
        v.followForkTilt = follow
        v.camera(s)
        lcd.aspect = width / v.h
        lcd.updateProjectionMatrix()
        monitorCamera(s, lcd, follow)
        assert.ok(v.cam.matrixWorld.equals(lcd.matrixWorld))
        v.cam.projectionMatrix.elements.forEach((n, i) => close(n, lcd.projectionMatrix.elements[i]))
      }
    v.dragBy(-25, 30)
    v.zoom = .7
    v.camera(s)
    assert.ok(!v.cam.quaternion.equals(lcd.quaternion))
    v.reset()
    v.camera(s)
    assert.ok(v.cam.matrixWorld.equals(lcd.matrixWorld))
    close(v.cam.fov, 52)
    // First contact, a seated load and release can all happen without
    // switching cameras. A nearby pallet after release is not a load.
    s.focusBox = {p:{mass:29}}
    s.pickup = {box:s.focusBox}
    v.camera(s)
    close(v.cam.fov, 72)
    s.pickup = null
    s.load = {dx:.04}
    v.camera(s)
    close(v.cam.near, .026)
    close(v.cam.far, 185)
    close(v.cam.fov, 72)
    const pos = new V(.578,.109,-.11).applyQuaternion(forkRot(s)).add(face(s))
    close(v.cam.position.distanceTo(s.world(pos)),0)
    const expected = s.q.clone().multiply(forkRot(s))
    close(v.cam.getWorldDirection(new V()).distanceTo(
      new V(0,0,-1).applyEuler(new Euler(-.055,0,0)).applyQuaternion(expected)),0)
    s.load = null
    v.camera(s)
    assert.ok(v.cam.matrixWorld.equals(lcd.matrixWorld))
    close(v.cam.fov, 52)
  }
})
