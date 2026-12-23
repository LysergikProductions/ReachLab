import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, PerspectiveCamera, Vector3 as V } from 'three'
import { face, forkRot } from '../src/inertia.js'
import { CabTurn, forwardPitch, rearPitch, rearEye, pickerTipPitch } from '../src/cabTurn.js'
import { homeEye, placeInCab } from '../src/cab.js'
import { Sim } from '../src/physics.js'
import { View } from '../src/view.js'
import { DT, DEG, aisleCentres, rackRuns } from '../src/spec.js'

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
    near(v.eye, homeEye())
    assert.equal(v.tilt, forwardPitch)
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

test('5500 resets and tractor-first returns use the same right shoulder sight line at all heights', () => {
  const v = cab(), s = v.current = new Sim({spawn:'order'})
  v.cabTurn = new CabTurn('5500')
  const expected = homeEye().add(new V(-.09, 0, 0))
  const check = () => {
    near(v.eye, expected)
    close(v.look, Math.PI)
    close(v.tilt, -.16)
    close(v.zoom, 1)
    for (const height of [.083, 3, 9.296]) {
      s.h = height
      v.camera(s)
      // The instrument panel origin is 163 mm in from the 724 mm
      // console frame. The monitor and steering lights stay in view.
      const panel = new V(0, 1.333, .724 - .163).applyQuaternion(forkRot(s)).add(face(s))
      const p = s.world(panel).project(v.cam)
      assert.ok(p.x < -.08 && p.x > -.2 && p.y < -.6 && p.y > -.76 && Math.abs(p.z) < 1)
      // Project the operator's right axis. Positive screen X and
      // identical Y distinguish sideways movement from camera roll.
      const right = s.world(panel.add(new V(-.08, 0, 0).applyQuaternion(forkRot(s)))).project(v.cam)
      assert.ok(right.x > p.x)
      close(right.y, p.y)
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
    close(v.look,sign===1?0:Math.PI)
    for(let i=0;i<16;++i)c.observe(-sign,s)
    assert.equal(c.advance(v,1),false)
    for(let i=0;i<250;++i)c.observe(-sign,s)
    assert.ok(c.advance(v,1))
    close(v.look,sign===1?Math.PI:0)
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
  close(v.look, Math.PI)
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
