import test from 'node:test'
import assert from 'node:assert/strict'
import { Euler, PerspectiveCamera, Vector3 as V } from 'three'
import { face, forkRot } from '../src/inertia.js'
import { CabTurn, forwardPitch, rearPitch, rearEye, pickerTipPitch } from '../src/cabTurn.js'
import { homeEye, placeInCab } from '../src/cab.js'
import { Sim } from '../src/physics.js'
import { View } from '../src/view.js'
import { DT } from '../src/spec.js'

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
  for (const h of [.083,3,9.296]) for(const fov of [40,77,105]) for (const height of [600,720,768,900,1080]){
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

test('5500 uses the right thresholds for each gear, including creep and high lift', () => {
  const c=new CabTurn(), s={picker:true,limit:3}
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
