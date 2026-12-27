import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, PerspectiveCamera, Vector3 as V } from 'three'
import { face, forkRot, onDockMast } from '../src/inertia.js'
import { CabTurn, travelPose, pickerPose, forwardPitch, rearPitch, rearEye, pickerTipPitch } from '../src/cabTurn.js'
import { homeEye, placeInCab } from '../src/cab.js'
import { cabDefaults } from '../src/cabProfiles.js'
import { Sim } from '../src/physics.js'
import { View } from '../src/view.js'
import { Walker } from '../src/walking.js'
import { DT, DEG, aisleCentres, rackRuns, levels } from '../src/spec.js'

function cab() {
  return Object.assign(Object.create(View.prototype), {
    mode: 'Cab', cam: new PerspectiveCamera(42, 16/9, .026, 95),
    w: 1366, h: 768, depot: { trailers: [], frameTrailers() {} }, eye: homeEye(),
    zoom: 1, look: 0, tilt: forwardPitch, cabFov: 85, cabTurn: new CabTurn(), autoLook: true,
  })
}
function travel(v, speed, ticks = 12) {
  for (let i = 0; i < ticks; ++i) v.cabTurn.observe(speed)
}
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a+' != '+b)
const near = (a, b) => close(a.distanceTo(b), 0)

test('A reversal follows the left arc, holds the rear in neutral and returns along the same arc', () => {
  const v = cab(), c = v.cabTurn
  travel(v, -1)
  c.advance(v, .29)
  close(v.look, Math.PI / 2)
  c.advance(v, .3)
  assert.equal(v.look, Math.PI)
  travel(v, 0, 1200)
  assert.equal(c.advance(v, 5), false)
  assert.equal(v.look, Math.PI)
  travel(v, 1)
  c.advance(v, .29)
  close(v.look, Math.PI / 2)
  c.advance(v, .3)
  assert.equal(v.look, 0)
  assert.equal(v.tilt, forwardPitch)
})
test('A stopped truck, creep in the deadband and brief reversals leave a rack sight line alone', () => {
  const v = cab(), c = v.cabTurn
  v.tilt = 1.4
  for (const speed of [-.024, 0, .014, -.005, -2.999 / 3.6]) travel(v, speed, 120)
  for (let n = 0; n < 8; ++n) {
    travel(v, -1, 11)
    travel(v, 0, 1)
  }
  assert.equal(c.advance(v, 1), false)
  assert.equal(v.tilt, 1.4)
  travel(v, -3 / 3.6)
  assert.equal(c.advance(v, 1), true)
  assert.equal(v.tilt, rearPitch(v.cabFov))
})
test('A direction change during a turn starts from the current pose without a jump', () => {
  const v = cab(), c = v.cabTurn
  c.configure(1.5, 3, 0)
  v.eye.x += .08
  v.zoom = .64
  travel(v, -1)
  c.advance(v, .16)
  const pose = [v.look, v.tilt, v.zoom, ...v.eye.toArray()]
  travel(v, 1)
  c.advance(v, 0)
  assert.deepEqual([v.look, v.tilt, v.zoom, ...v.eye.toArray()], pose)
  c.advance(v, 1)
  assert.equal(v.look, 0)
  near(v.eye, homeEye())
})
test('Dragging interrupts the turn until the next reversal, other views are independent', () => {
  const v = cab(), c = v.cabTurn
  travel(v, -1)
  c.advance(v, .2)
  v.dragBy(5, -12)
  const pose = [v.look, v.tilt]
  travel(v, -1, 240)
  assert.equal(c.advance(v, 1), false)
  v.mode = 'Forks'
  travel(v, 1)
  assert.equal(c.advance(v, 1), false)
  assert.deepEqual([v.look, v.tilt], pose)
  v.mode = 'Cab'
  c.advance(v, 1)
  assert.equal(v.look, 0)
  assert.equal(v.tilt, forwardPitch)
})
test('End can line up before moving, retarget mid-turn, and reset drops old transitions', () => {
  const v = cab(), c = v.cabTurn
  c.flip(v)
  c.advance(v, 1)
  assert.equal(v.look, Math.PI)
  travel(v, -1)
  assert.equal(c.advance(v, DT), false)
  c.flip(v)
  c.advance(v, .11)
  c.flip(v)
  c.advance(v, .7)
  assert.equal(v.look, Math.PI)
  c.flip(v)
  c.reset()
  assert.equal(c.advance(v, .7), false)
  assert.equal(c.direction, 1)
})
for (const truck of ['7500', '4250']) {
  test(truck + ' · the rear ray stays perpendicular to the fixed axle and square to the chassis', () => {
    const v = cab(), c = v.cabTurn, s = new Sim({truck, spawn:'open'})
    s.q.setFromEuler(new Euler(.12, -.87, .17, 'YXZ'))
    s.steer = 1.01
    v.look = -6 * Math.PI - 2.4
    v.tilt = 1.1
    v.eye.add(new V(.14, -.09, -.11))
    v.zoom = .6
    c.reset(-1)
    c.advance(v, .06)
    assert.ok(v.look < -6 * Math.PI - 2.4)
    c.advance(v, .8)
    v.camera(s)
    const ray = v.cam.getWorldDirection(new V())
    const pitch = rearPitch(v.cabFov)
    near(ray, new V(0,Math.sin(pitch),Math.cos(pitch)).applyQuaternion(s.q))
    close(ray.dot(new V(1,0,0).applyQuaternion(s.q)), 0)
    near(new V(1,0,0).applyQuaternion(v.cam.quaternion), new V(-1,0,0).applyQuaternion(s.q))
    near(v.cam.position, s.world(placeInCab(rearEye(), s)))
    assert.deepEqual([v.look, v.tilt, v.zoom, v.cam.fov], [Math.PI, pitch, 1, 85])
  })
  test(truck + ' · plugging reverses tread before ground travel, camera follows only travel', () => {
    const v = cab(), c = v.cabTurn
    const s = new Sim({truck, spawn:'open', charge:75, mass:0, mu:.15})
    function run(ticks, drive) {
      for (let i = 0; i < ticks; ++i) {
        s.step({drive})
        c.observe(s.speed)
        c.advance(v, DT)
      }
    }
    run(350, .6)
    run(97, -.3)
    assert.ok(s.speed > .2 && s.pack.plugSlip && s.wheels.some(w => w.powered && w.tread < 0))
    assert.equal(v.look, 0)
    run(1000, -.58)
    assert.ok(s.speed <= -3 / 3.6)
    assert.equal(v.look, Math.PI)
  })
}

test('Cooldown discards short corrections without scheduling a turn after stopping', () => {
  const v = cab(), c = v.cabTurn
  travel(v, -1)
  c.advance(v, .9)
  assert.equal(c.remaining, 192)
  travel(v, 1, 192)
  travel(v, 0, 250)
  assert.equal(c.advance(v, 1), false)
  assert.equal(v.look, Math.PI)
  travel(v, 1.5 / 3.6)
  c.advance(v, 1)
  assert.equal(v.look, 0)
})
test('The user can set both the speed and cooldown, and a sustained reversal is recognised', () => {
  const v = cab(), c = v.cabTurn
  c.configure(1.1, 1.5, .3)
  travel(v, -1.49 / 3.6, 480)
  assert.equal(c.advance(v, .5), false)
  travel(v, -1.5 / 3.6)
  c.advance(v, .2)
  assert.equal(c.remaining, 72)
  travel(v, .5, 72 + 11)
  assert.equal(c.direction, -1)
  travel(v, .5, 1)
  c.advance(v, .5)
  assert.equal(v.look, 0)
})
test('A standard rear turn shows both cab sides while keeping the far aisle in frame', () => {
  for (const truck of ['7500','4250']) {
    const v = cab(), s = new Sim({ truck, spawn:'open' })
    v.cabFov = 77
    v.cabTurn.flip(v)
    v.cabTurn.advance(v, 1)
    v.camera(s)
    for (const p of [new V(.29,1.425,.105), new V(-.418,1.07,.30)]) {
      const ndc = s.world(placeInCab(p,s)).project(v.cam)
      assert.ok(Math.abs(ndc.x) < 1 && ndc.y < -.25 && ndc.y > -.94, JSON.stringify(ndc))
    }
    const far = s.world(new V(0,1.68,15)).project(v.cam)
    assert.ok(far.y > 0 && far.y < .8)
    assert.equal(v.zoom, 1)
    v.cabTurn.flip(v)
    v.cabTurn.advance(v, 1)
    const pose = travelPose(s, v.cabFov)
    near(v.eye, pose.eye)
    close(v.look, pose.look)
    close(v.tilt, pose.tilt)
  }
})

test('Starting forward, switch at 3.0 km/h in reverse and at 1.5 km/h on the return', () => {
  const v = cab(), c = v.cabTurn
  for (const [kmh, before, after] of [[-3, 0, Math.PI], [1.5, Math.PI, 0]]) {
    const below = (kmh - Math.sign(kmh) * .001) / 3.6
    travel(v, below, 600)
    assert.equal(c.advance(v, 1), false)
    assert.equal(v.look, before)
    travel(v, kmh / 3.6, 11)
    assert.equal(c.advance(v, 1), false)
    travel(v, kmh / 3.6, 1)
    assert.equal(c.advance(v, 1), true)
    assert.equal(v.look, after)
  }
})
test('Enabling in motion uses the same signed thresholds as live travel', () => {
  const c = new CabTurn()
  for (const [kmh, target] of [[-3,-1],[-2.999,0],[-2,0],[0,0],[1.499,0],[1.5,1],[3,1]]) {
    c.reset(kmh / 3.6)
    assert.equal(c.pending, target)
  }
  c.reset(0, -1)
  for(let i=0; i<12; i++) c.observe(1.5 / 3.6)
  assert.equal(c.pending, 1)
})
test('Turning manually when below the reverse threshold still allows an automatic forward turn', () => {
  const v = cab(), c = v.cabTurn
  v.current = {speed: -2.9 / 3.6}
  travel(v, v.current.speed, 300)
  assert.equal(c.advance(v, 1), false)
  c.flip(v)
  c.advance(v, 1)
  travel(v, v.current.speed, 300)
  travel(v, 0, 120)
  travel(v, 1.499 / 3.6, 300)
  c.advance(v, 1)
  assert.equal(v.look, Math.PI)
  travel(v, 1.5 / 3.6)
  c.advance(v, 1)
  assert.equal(v.look, 0)
})
test('An End glance at speed is held until the current travel leg ends', () => {
  const v = cab(), c = v.cabTurn
  v.current = {speed: 1.5}
  c.flip(v)
  travel(v, 1.5, 480)
  c.advance(v, 1)
  assert.equal(v.look, Math.PI)
  travel(v, 0, 1)
  travel(v, 1.5 / 3.6)
  c.advance(v, 1)
  assert.equal(v.look, 0)
})
test('Changing one threshold does not change the other', () => {
  const c = new CabTurn()
  c.configure(2.2, 3, .8)
  assert.equal(c.directionAt(1.5/3.6), 0)
  assert.equal(c.directionAt(-3/3.6), -1)
  c.configure(2.2, 4.5, .8)
  assert.equal(c.directionAt(-3/3.6), 0)
  assert.equal(c.directionAt(2.2/3.6), 1)
  assert.equal(c.directionAt(-4.5/3.6), -1)
})

test('5500 resets and tractor-first returns use the right shoulder view at the current lift', () => {
  const v = cab(), s = v.current = new Sim({truck:'5500',spawn:'open',mass:0,height:.17})
  v.cabTurn = new CabTurn('5500')
  const check = () => {
    const pose = travelPose(s)
    near(v.eye, pose.eye)
    close(v.look, pose.look)
    close(v.tilt, pose.tilt)
    close(v.zoom, 1)
    for (const height of [.083, .34, 3, 4.77, 9.296]) {
      s.h = height
      v.camera(s)
      const target = travelPose(s)
      near(v.eye, target.eye)
      close(v.look, target.look)
      close(v.tilt, target.tilt)
      // The instrument panel origin is 163 mm in from the 724 mm
      // console frame. The monitor and steering lights stay in view.
      const panel = new V(0, 1.333, .724 - .163).applyQuaternion(forkRot(s)).add(face(s))
      const p = s.world(panel).project(v.cam)
      assert.ok(p.x < 0 && p.x > -.2 && p.y < .4 && p.y > -.65 && Math.abs(p.z) < 1)
      const right = s.world(panel.add(new V(-.08, 0, 0).applyQuaternion(forkRot(s)))).project(v.cam)
      assert.ok(right.x > p.x)
      assert.ok(Math.abs(right.y-p.y) < .025)
    }
  }
  const previous = globalThis.document
  try {
    globalThis.document = {getElementById: () => ({})}
    v.sight = {weight:0, reset(){}}
    v.autoSight = true
    v.reset()
    check()
    v.pickerGlance('rack')
    near(v.eye, homeEye())
    close(v.look, Math.PI/2)
    v.zoom = 1.5
    v.resetEye()
    check()
    for (const sign of [1, -1]) {
      for (let i = 0; i < 240; ++i) v.cabTurn.observe(sign, s)
      assert.ok(v.cabTurn.advance(v, 1))
      if (sign > 0) near(v.eye, homeEye())
      else check()
    }
    v.pickerGlance('console')
    near(v.eye, homeEye())
    close(v.tilt, -.66)
    v.eye.x += .05
    v.pickerGlance('opposite')
    close(v.eye.x, homeEye().x + .05)
  } finally {
    if (previous === undefined) delete globalThis.document
    else globalThis.document = previous
  }
})

test('5500 eases down to the elevated reference framing and retraces it on descent', () => {
  const v = cab(), s = v.current = new Sim({truck:'5500',spawn:'open',mass:0,height:.17})
  v.w = 2048
  v.h = 1052
  v.cabFov = 90
  v.resetPickerEye()
  const pose = () => [v.look, v.tilt, ...v.eye.toArray()]
  const low = pose()
  close(v.tilt, -.385)
  near(v.eye, homeEye().add(new V(-.105, .1, .018)))
  const samples = []
  for (let i = 0; i <= 100; i++) {
    s.h = .34 + (4.77 - .34) * i / 100
    const prior = v.tilt
    v.camera(s)
    samples.push([s.h, pose()])
    if (!i) assert.deepEqual(pose(), low)
    else assert.ok(prior > v.tilt && prior - v.tilt < .01)
    if (i === 1 || i === 100) assert.ok(prior - v.tilt < .0002)
  }
  const high = pose()
  close(v.tilt, -1.01)
  s.h = 9.296
  v.camera(s)
  assert.deepEqual(pose(), high)
  const check = (point, x, y) => {
    const p = s.world(point.applyQuaternion(forkRot(s)).add(face(s))).project(v.cam)
    assert.ok(Math.abs((1+p.x)*v.w/2-x)<20 && Math.abs((1-p.y)*v.h/2-y)<20)
  }
  // Near floor mat corners and the disconnect on the angled dashboard.
  check(new V(.469,.114,.724-.701),782,897)
  check(new V(-.469,.114,.724-.701),1186,952)
  const knob = new V(.304,-.005,.044).applyAxisAngle(new V(1,0,0), -Math.atan(.63))
  check(new V(-knob.x,1.333+knob.y,.724-.163-knob.z),1300,410)
  for (const [height, target] of samples.reverse()) {
    s.h = height
    v.camera(s)
    assert.deepEqual(pose(), target)
  }
})

test('5500 lift follows a moving turn target but respects manual aim, glances and disabled head turns', () => {
  const v = cab(), s = v.current = new Sim({truck:'5500',spawn:'open',mass:0,height:.17})
  const c = v.cabTurn
  v.resetPickerEye()
  v.setCabFov(77)
  c.begin(v, 1)
  c.advance(v, 1)
  const pose = () => [v.look, v.tilt, ...v.eye.toArray()]
  const tips = pose()
  s.h = 2
  v.camera(s)
  assert.deepEqual(pose(), tips)
  c.begin(v, -1)
  c.advance(v, .24)
  assert.ok(v.look > 0 && v.look < Math.PI)
  s.h = 2.24
  c.advance(v, .5)
  const target = travelPose(s)
  near(v.eye, target.eye)
  close(v.tilt, target.tilt)
  close(v.look, target.look)
  for (const action of [
    () => v.dragBy(4, 6),
    () => {v.eye.z -= .02},
    () => v.pickerGlance('console'),
    () => v.pickerGlance('rack'),
    () => {v.autoLook = false},
  ]) {
    v.resetPickerEye()
    action()
    const manual = pose()
    s.h += .42
    v.camera(s)
    assert.deepEqual(pose(), manual)
    close(v.cabFov, 77)
  }
})

function rackCab(side, heading = 1) {
  const s = new Sim({truck:'5500',spawn:'open',mass:0,height:5.43})
  const v = Object.assign(cab(), {current:s, cabFov:90, cabTurn:new CabTurn('5500'), w:2048, h:1052})
  // Place the platform centre at the middle of an empty bay in aisle E.
  s.q.setFromAxisAngle(new V(0,1,0), -heading * Math.PI/2)
  const centre = s.world(placeInCab(homeEye(), s))
  s.o.x += 20.3 - centre.x
  s.o.z += aisleCentres[4] - side * heading * .936 - centre.z
  s.com.copy(s.world(s.mass.c))
  v.resetPickerEye()
  v.camera(s)
  return v
}

test('5500 frames the shelf depth and the reference controls from either side of aisle E with gates closed', () => {
  for (const side of [-1,1]) for (const heading of [-1,1]) {
    const v = rackCab(side, heading), s = v.current
    assert.ok(!s.gateOpen)
    const left = side < 0
    const control = (local, x, y) => {
      const knob = local.applyAxisAngle(new V(1,0,0), -Math.atan(.63))
      const point = new V(-knob.x, 1.333+knob.y, .724-.163-knob.z)
      const p = s.world(point.applyQuaternion(forkRot(s)).add(face(s))).project(v.cam)
      assert.ok(Math.abs((1+p.x)*v.w/2-x)<10 && Math.abs((1-p.y)*v.h/2-y)<10)
    }
    control(new V(.304,-.005,.044), left ? 1431 : 1096, left ? 638 : 585)
    control(new V(.053,-.010,.0118), left ? 1130 : 850, left ? 563 : 641)
    // A strip of top deck, all the way from near beam to far beam.
    for (const [w,h,fov] of [[2048,1052,90],[1366,768,77],[1366,768,40],[390,844,90]]) {
      v.w = w
      v.h = h
      v.setCabFov(fov)
      v.camera(s)
      for (const dz of [-.55,0,.55]) {
        const p = new V(20.3 - heading * .74, levels.at(-1), aisleCentres[4]-side*heading*(2.35+dz)).project(v.cam)
        assert.ok(Math.abs(p.x)<.87 && Math.abs(p.y)<.75 && Math.abs(p.z)<1, [side,w,fov,p.toArray()].join(' '))
      }
    }
  }
})

test('5500 steps towards the same physical rack while turning, then looks straight along the forks', () => {
  for (const side of [-1,1]) for (const heading of [-1,1]) {
    const v = rackCab(side, heading), c = v.cabTurn, s = v.current
    const start = v.eye.clone(), startLook = v.look
    for (let i=0; i<15; ++i) c.observe(.7,s)
    c.advance(v,0)
    near(v.eye,start)
    assert.equal(Math.sign(c.motion.arc),-side)
    const duration = c.motion.duration
    c.advance(v,duration / 2)
    const mid = v.eye.clone()
    assert.ok(mid.z < start.z && mid.y < start.y)
    c.advance(v,duration / 2)
    close(mid.x, (start.x + v.eye.x)/2)
    close(v.look,0)
    close(v.tilt,pickerTipPitch(v.cabFov,v.h))
    v.camera(s)
    const centre = s.world(placeInCab(homeEye(),s))
    const shift = (centre.z-v.cam.position.z)*heading*side
    assert.ok(shift >= .20 && shift <= .25)
    close(v.cam.getWorldDirection(new V()).z,0)
    for (const sign of [-1,1]) {
      const tip = s.world(new V(sign*.279,-.01,-1.067).applyQuaternion(forkRot(s)).add(face(s))).project(v.cam)
      assert.ok(Math.abs(tip.x)<.3 && tip.y<-.28 && tip.y>-.59 && Math.abs(tip.z)<1)
    }
    c.begin(v,-1)
    c.advance(v,1)
    near(v.eye,start)
    close(v.look,startLook)
  }
})

test('5500 eases into and out of both rack runs at constant lift and centres in reverse in the cross aisle', () => {
  const v = rackCab(-1), s = v.current
  const at = x => {
    s.o.x += x - s.world(placeInCab(homeEye(),s)).x
    v.camera(s)
  }
  for (const direction of [-1,1]) {
    v.cabTurn.begin(v,direction)
    v.cabTurn.advance(v,1)
    for (const [start,end] of rackRuns) for (const [edge,sign] of [[start,1],[end,-1]]) {
      at(edge-sign)
      const open = direction > 0 ? homeEye() : travelPose(s).eye
      near(v.eye,open)
      for (let i=0; i<=70; ++i) {
        const eye = v.eye.clone(), look = v.look, tilt = v.tilt
        at(edge+sign*i*.02)
        assert.ok(v.eye.distanceTo(eye)<.006 && Math.abs(v.look-look)<.006 && Math.abs(v.tilt-tilt)<.008)
      }
      if (direction>0) assert.ok(v.eye.x > homeEye().x + .20)
      else close(v.look,Math.PI+.365)
    }
  }
  v.setCabFov(77)
  at(45)
  near(v.eye,homeEye())
  close(v.tilt,pickerTipPitch(77,v.h))
  at(26.1)
  assert.ok(v.eye.x>homeEye().x+.20)
  s.o.z = aisleCentres[4]
  v.camera(s)
  near(v.eye,homeEye())
  s.q.identity()
  s.o.z = aisleCentres[4] + 1.556 + .936
  v.camera(s)
  near(v.eye,homeEye())
})

test('5500 rechecks the row mid-turn, respects manual aim and leaves automatic turns optional', () => {
  const v = rackCab(1), c = v.cabTurn, s = v.current
  c.begin(v,1)
  c.advance(v,.18)
  s.o.x += 24.7
  c.advance(v,.5)
  near(v.eye,homeEye())
  close(v.look,0)
  s.o.x -= 24.7
  v.camera(s)
  assert.ok(v.eye.x < homeEye().x-.20)
  v.dragBy(8,-5)
  const fixed = [v.look,v.tilt,...v.eye.toArray()]
  s.o.x += 24.7
  v.camera(s)
  assert.deepEqual([v.look,v.tilt,...v.eye.toArray()],fixed)
  v.autoLook = false
  v.resetPickerEye()
  s.o.x -= 24.7
  v.camera(s)
  close(v.look,travelPose(s).look)
  v.autoLook = true
  v.camera(s)
  close(v.look,Math.PI-.34)
  v.pickerGlance('console')
  v.camera(s)
  near(v.eye,homeEye())
  close(v.look,Math.PI)
})

test('5500 uses a smaller step if a narrow portrait lens would crop the far fork tip', () => {
  for (const side of [-1,1]) {
    const v = rackCab(side), s = v.current
    v.w = 390
    v.h = 844
    v.cabTurn.begin(v,1)
    v.cabTurn.advance(v,1)
    const shift = () => (homeEye().x - v.eye.x)*side
    const full = shift()
    for (const fov of [40,55,90]) {
      v.setCabFov(fov)
      v.camera(s)
      assert.ok(shift()>0 && (fov===90 ? shift()===full : shift()<full))
      for (const sign of [-1,1]) {
        const tip = s.world(new V(sign*.279,-.01,-1.067).applyQuaternion(forkRot(s)).add(face(s))).project(v.cam)
        assert.ok(Math.abs(tip.x)<.95 && Math.abs(tip.y)<.6)
      }
    }
  }
})

test('5500 returning from Overhead resumes a step and preserves a manual glance during travel', () => {
  const v = rackCab(-1), c = v.cabTurn, s = v.current
  const before = globalThis.document
  try {
    globalThis.document = {getElementById: () => ({closest:()=>({})}), body:{classList:{toggle(){}}}}
    Object.assign(v, {over:{}, el:{style:{}}, showFov(){}})
    for (let i=0; i<15; ++i) c.observe(.7,s)
    c.advance(v,.245)
    const where = v.eye.clone()
    v.setMode('Overhead')
    v.setMode('Cab')
    near(v.eye,where)
    assert.ok(c.advance(v,.5))
    close(v.look,0)
    assert.ok(v.eye.x > homeEye().x+.2)
    s.o.x += 24.7
    v.camera(s)
    near(v.eye,homeEye())
    s.speed = .7
    v.dragBy(9,5)
    v.camera(s)
    const glance = v.look
    v.setMode('Overhead')
    v.setMode('Cab')
    c.advance(v,1)
    v.camera(s)
    close(v.look,glance)
  } finally {
    if (before === undefined) delete globalThis.document
    else globalThis.document = before
  }
})

test('5500 End frames the case locations from either sidegate, then returns to the console',()=>{
  const s=new Sim({spawn:'order'})
  for(const look of [-Math.PI/2,Math.PI/2,Math.PI]){
    const v=cab()
    v.current=s
    v.look=look
    v.cabFov=77
    v.cabTurn.flip(v)
    v.cabTurn.advance(v,1)
    v.camera(s)
    close(v.look,0)
    for(const x of [-.232,.232])for(const z of [.22,.6,.98]){
      const p=s.world(new V(x,s.h+.327,-s.spec.head-z)).project(v.cam)
      assert.ok(Math.abs(p.x)<.7 && Math.abs(p.y)<.69 && Math.abs(p.z)<1)
    }
    v.cabTurn.flip(v)
    v.cabTurn.advance(v,1)
    close(v.look,Math.PI)
    close(v.tilt,-.66)
  }
})


test('5500 S auto turn frames both real fork tips at every cab lens and platform height', () => {
  const v=cab(), s=v.current=new Sim({truck:'5500',spawn:'open',mass:0})
  assert.equal(s.picker,true)
  for (const h of [.083,3,9.296]) for(const fov of [40,77,85,105]) for (const height of [600,720,768,900,1080]){
    v.h=height
    v.w=Math.round(height * 16/9)
    s.h=h
    v.cabFov=fov
    v.cabTurn.reset(0,-1)
    v.look=Math.PI
    v.tilt=-.66
    for(let i=0;i<20;i++)v.cabTurn.observe(1,s)
    v.cabTurn.advance(v,.7)
    close(v.look,0)
    close(v.tilt,pickerTipPitch(fov,v.h))
    v.camera(s)
    for(const sign of [-1,1]){
      const tip=s.world(new V(sign*.279,-.01,-1.067).applyQuaternion(forkRot(s)).add(face(s))).project(v.cam)
      const bottom = v.h * (1+tip.y)/2
      assert.ok(Math.abs(tip.x)<.7 && tip.y<-.28 && tip.y>-.59 && Math.abs(tip.z)<1,tip.toArray().join(','))
      assert.ok(bottom > (v.h<=670?160:190),'Tip needs clearance over the instruments')
    }
  }
})

test('5500 uses custom thresholds for each gear, including creep and high lift', () => {
  const c=new CabTurn('5500'), s={picker:true,limit:3}
  c.configure(1.5,3,.8)
  assert.equal(c.directionAt(.6,s),0)
  assert.equal(c.directionAt(-.6,s),-1)
  assert.equal(c.directionAt(.9,s),1)
  assert.equal(c.directionAt(.49,s,true),1)
  s.limit=.44704
  assert.equal(c.directionAt(.4,s),1)
  assert.equal(c.directionAt(-.4,s),-1)
  assert.equal(c.directionAt(.1,s),0)
  assert.equal(c.directionAt(.4,{picker:false},true),0)
})

test('5500 rack glance at rest rearms travel to either side and respects the cooldown',()=>{
  const v=cab(), c=v.cabTurn, s=v.current={picker:true,limit:3,speed:0}
  for(const sign of [1,-1]){
    c.glance(s)
    v.look=Math.PI/2
    for(let i=0;i<16;++i)c.observe(sign,s)
    assert.ok(c.advance(v,1))
    close(v.look,sign===1?0:Math.PI+.03)
    for(let i=0;i<16;++i)c.observe(-sign,s)
    assert.equal(c.advance(v,1),false)
    for(let i=0;i<250;++i)c.observe(-sign,s)
    assert.ok(c.advance(v,1))
    close(v.look,sign===1?Math.PI+.03:0)
  }
})

test('5500 opening the gates frames the raised bar and case label, then yields to a manual look', () => {
  const v = cab(), c = v.cabTurn, s = v.current = new Sim({spawn:'order'})
  v.resetPickerEye()
  s.gateOpen = true
  s.h = .89
  c.throughGate(v)
  assert.ok(c.advance(v, .16))
  assert.ok(v.look < Math.PI && v.look > 100 * DEG)
  c.advance(v, .5)
  near(v.eye, homeEye())
  v.camera(s)
  const bar = s.world(new V(-.464,1.546,.53).applyQuaternion(forkRot(s)).add(face(s))).project(v.cam)
  const label = new V(17.4,2.02,-12.129).project(v.cam)
  assert.ok(bar.x > -.4 && bar.x < -.3 && bar.y > .2 && bar.y < .3)
  assert.ok(label.x > 0 && label.x < .2 && Math.abs(label.y) < .15)
  v.dragBy(5, -12)
  const pose = [v.look, v.tilt]
  for (let i = 0; i < 20; i++) c.advance(v, .1)
  assert.deepEqual([v.look, v.tilt], pose)
  s.gateOpen = false
  travel(v, -1)
  assert.ok(c.advance(v, .6))
  close(v.look, pickerPose(v, -1).look)
  close(v.tilt, pickerPose(v, -1).tilt)
})

test('5500 chooses the nearer rack from either heading and keeps the gate on narrow screens', () => {
  const v = cab(), c = v.cabTurn, s = v.current = new Sim({spawn:'order'})
  s.gateOpen = true
  for (const [w,h] of [[1366,768],[390,844]]) for (const heading of [-1,1]) for (const side of [-1,1]) {
    v.w=w
    v.h=h
    v.resetPickerEye()
    s.q.setFromAxisAngle(new V(0,1,0), heading * Math.PI/2)
    s.o.x=rackRuns[1][0]+6
    s.o.z=aisleCentres.at(-1)+side*.936
    c.throughGate(v)
    c.advance(v, .6)
    v.camera(s)
    assert.ok(v.cam.getWorldDirection(new V()).z * side > .78)
    const bar = new V(-.464 * heading * side,1.546,.53).applyQuaternion(forkRot(s)).add(face(s))
    const p = s.world(bar).project(v.cam)
    assert.ok(Math.abs(p.x) < .9 && Math.abs(p.y) < .4 && Math.abs(p.z) < 1)
    s.gateOpen = false
    travel(v, 1)
    c.advance(v, .6)
    close(v.look, 0)
    s.gateOpen = true
  }
})

test('5500 gate turn requires a stopped, parallel cab alongside a real rack and can be interrupted', () => {
  const v = cab(), c = v.cabTurn, s = v.current = new Sim({spawn:'order'})
  const skip = () => {
    c.throughGate(v)
    assert.equal(c.advance(v, 1), false)
    assert.equal(c.motion, null)
  }
  skip()
  s.gateOpen=true
  v.mode='Orbit'
  skip()
  v.mode='Cab'
  const o=s.o.clone(), q=s.q.clone()
  for (const x of [2,43.4,77]) { s.o.x=x; skip() }
  s.o.copy(o)
  s.o.z=-16
  skip()
  s.o.copy(o)
  s.q.setFromAxisAngle(new V(0,1,0), -75*DEG)
  skip()
  s.q.copy(q)
  s.groundSpeed=.06
  skip()
  s.groundSpeed=0
  s.omega.y=.08
  skip()
  s.omega.y=0
  s.act.h=.15
  skip()
  s.act.h=0
  c.throughGate(v)
  assert.ok(c.advance(v,.08))
  s.gateOpen=false
  assert.equal(c.advance(v,.5),false)
  s.gateOpen=true
  c.throughGate(v)
  assert.ok(c.advance(v,.1))
  v.pickerGlance('opposite')
  assert.equal(c.advance(v,.6),false)
  close(v.look,-Math.PI/2)
})

test('Walking stays at 87° across trucks and custom lenses without changing the cab on re-entry', () => {
  const v = Object.assign(cab(), {
    walker:new Walker(), monitor:{rig:{}}, fleet:{units:[]},
    depot:{update(){}, frameTrailers(){}, visibility(){}},
    chargers:{update(){}}, parked:{update(){}}, sun:{position:new V(), target:{position:new V()}},
    ren:{render(){}}, g:{clearRect(){}}
  })
  for (const truck of ['7500','5500','4250']) {
    const s = new Sim({truck, spawn:'open'})
    for (const lens of [cabDefaults(truck).cabFov, 40, 77, 105]) {
      v.cabFov = lens
      v.walkFrame(s)
      v.walkFrame(s)
      assert.equal(v.cam.fov, 87)
      v.camera(s)
      assert.equal(v.cam.fov, lens)
    }
  }
})

test('All three cabs frame the mast and controls at their own default FOV', () => {
  const before = globalThis.document
  try {
    globalThis.document = {getElementById: () => ({})}
    for (const model of ['7500','5500','4250']) {
      const v = cab(), s = v.current = new Sim({truck:model, spawn:'open', height:.17, tilt:model==='4250' ? 5 : 0})
      v.cabFov = cabDefaults(model).cabFov
      v.w = 2048
      v.h = s.picker ? 1055 : s.dock ? 1061 : 1054
      v.cabTurn = new CabTurn(model)
      v.reset()
      const pose = [v.look, v.tilt, ...v.eye.toArray()]
      v.camera(s)
      const check = (p, x, y) => {
        if (s.picker) p.applyQuaternion(forkRot(s)).add(face(s))
        const ndc = s.world(p).project(v.cam)
        assert.ok(Math.abs((1+ndc.x)*v.w/2-x)<10 && Math.abs((1-ndc.y)*v.h/2-y)<10,
          model+' landmark outside the reference frame '+ndc.toArray())
      }
      if (s.dock) {
        near(v.eye,homeEye())
        // Monitor corners, mast crown and lower power disconnect.
        // The reference crop omits the 53 px header.
        const glass = (x,y) => new V(x*.084,.0035+y*.0433125,.0202)
          .applyEuler(new Euler(-.024,.664,0,'YXZ')).add(new V(-.223,1.792,-.562))
        check(glass(-1,1),483,232+53)
        check(glass(1,1),732,241+53)
        check(glass(-1,-1),519,350+53)
        check(glass(1,-1),756,338+53)
        check(onDockMast(s,new V(-.3135,2.101,-1.3395)),800,116+53)
        check(onDockMast(s,new V(.3135,2.101,-1.3395)),1148,110+53)
        const cap = new V(.075,.005,.032).applyAxisAngle(new V(1,0,0),-.908).add(new V(0,.090,-.148))
          .applyAxisAngle(new V(0,1,0),.515).add(new V(.014,1.068,-.381))
        check(cap,928,806+53)
      } else if (s.picker) {
        // Upper left of the capacity plate and centre of the controls.
        check(new V(.4675,1.6155,.724-.115),432,532)
        check(new V(0,1.333,.724-.163),936,803)
      } else {
        // At 95° the glass clears the toolbar and the top of the
        // steering disc is visible above the strip of key bindings.
        check(new V(-.398,1.586,-.574),801,536)
        check(new V(.398,1.586,-.574),1288,577)
        check(new V(-.397,1.970,-.5787),724,290)
        check(new V(.397,1.970,-.5787),1394,305)
        check(new V(.308,1.342,-.426),1210,748)
        check(new V(.260,1.301,-.270),1188,866)
        const glass = (x,y) => new V(x*.084,.0035+y*.0433125,.0202)
          .applyEuler(new Euler(.16,.17,0,'YXZ')).add(new V(-.215,2.08,-.526))
        check(glass(-1,1),704,123)
        check(glass(1,-1),905,232)
        const rim = s.world(new V(-.332,1.225,-.117)).project(v.cam)
        assert.ok(rim.y > -.82 && rim.y < -.65 && rim.x < 0)
      }
      for (const sign of [1,-1]) {
        v.cabTurn.begin(v, s.picker ? sign : -sign)
        v.cabTurn.advance(v, 1)
      }
      assert.deepEqual([v.look, v.tilt, ...v.eye.toArray()], pose)
      v.sight = {weight:0,reset(){}}
      v.autoSight = true
      v.eye.y -= .1
      v.look = .81
      v.tilt = .39
      v.resetEye()
      assert.deepEqual([v.look, v.tilt, ...v.eye.toArray()], pose)
    }
  } finally {
    if (before === undefined) delete globalThis.document
    else globalThis.document = before
  }
})

for (const truck of ['7500', '4250']) test(truck+' · a narrow lens gives the lifting forks more room and preserves manual aim', () => {
  const v = cab()
  v.current = new Sim({truck,spawn:'open'})
  v.cabFov = 90
  Object.assign(v, travelPose(v.current, v.cabFov))
  const start = v.tilt
  v.setCabFov(77)
  assert.ok(start < v.tilt && v.tilt < 0)
  v.setCabFov(90)
  close(v.tilt, start)
  v.tilt = .24
  v.setCabFov(70)
  close(v.tilt, .24)
  v.cabTurn.begin(v,-1)
  v.cabTurn.advance(v,1)
  v.cabTurn.begin(v,1)
  v.setCabFov(90)
  v.cabTurn.advance(v,1)
  close(v.tilt, start)
})

test('4250 · both the rear light pool and fork tips fit in the default overhead view', () => {
  const before=globalThis.document
  const panel={getBoundingClientRect:()=>({width:0})}
  try {
    globalThis.document={querySelector:()=>panel,getElementById:()=>panel}
    const v=cab(), s=new Sim({truck:'4250',spawn:'open'})
    Object.assign(v,{mode:'Overhead',elv:1.566,az:0,detail:-1})
    v.camera(s)
    for (const z of [-3.35,s.spec.rearEdge+3.4+.28]) {
      const p=s.world(new V(0,0,z)).project(v.cam)
      assert.ok(Math.abs(p.y)<.85 && Math.abs(p.x)<.5 && Math.abs(p.z)<1)
    }
  } finally {
    if(before===undefined) delete globalThis.document
    else globalThis.document=before
  }
})
