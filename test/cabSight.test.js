import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { CabSight, naturalEye } from '../src/cabSight.js'
import { cabDefaults } from '../src/cabProfiles.js'
import { travelPose } from '../src/cabTurn.js'

function fixture(truck, height) {
  const s = new Sim({truck, height, spawn:'open', mass:0})
  const sight = new CabSight(() => null)
  const view = {mode:'Cab', autoSight:true, ...travelPose(s,77),
    cabFov:77, zoom:1, cabTurn:{}, truck:{g:new Group()}}
  function advance(dt=1/60, frames=1) {
    for (let i=0; i<frames; i++) {
      sight.tick(view,s,dt,false)
      sight.apply(view,s)
    }
  }
  return {s,sight,view,advance}
}

for (const truck of ['4250','7500']) {
  test(truck+' · rearward travel grows with height and returns to the aisle on descent', () => {
    const {s,sight,view,advance}=fixture(truck,.17)
    advance()
    assert.equal(sight.active,false)
    const {eye:home, look, tilt}=travelPose(s,view.cabFov)
    assert.deepEqual(view.eye,home)
    let z=home.z
    for (let i=1;i<=10;++i) {
      s.h=2+(s.spec.lift-2)*i/10
      assert.ok(naturalEye(s).z>z)
      z=naturalEye(s).z
    }
    advance(1/60,180)
    assert.equal(sight.kind,'tips')
    assert.ok(Math.abs(view.eye.z - .204) < 1e-6 && view.eye.z > home.z)
    assert.ok(view.tilt>.5)
    s.h=.5
    advance(1/60,180)
    assert.equal(sight.active,false)
    assert.deepEqual(view.eye,home)
    assert.equal(view.tilt,tilt)
    assert.equal(view.look,look)
  })
  test(truck+' · a manual look persists until actual lift motion, and disabling Follow leaves the eye alone', () => {
    const {s,sight,view,advance}=fixture(truck,3)
    advance()
    sight.release()
    view.look=.4
    const manual=view.eye.clone()
    s.liftFlow=.5
    sight.operatorLift(s,1,s.h)
    advance(1/60,50)
    assert.ok(sight.manual)
    assert.equal(view.look,.4)
    assert.deepEqual(view.eye,manual)
    const old=s.h
    s.h+=.01
    sight.operatorLift(s,1,old)
    advance()
    assert.equal(sight.manual,false)
    assert.ok(view.eye.distanceTo(manual)<.001)
    advance(1/60,90)
    assert.ok(view.eye.distanceTo(manual)>.03)
    view.autoSight=false
    const held=view.eye.clone()
    s.h=s.spec.lift
    advance(1/60,90)
    assert.deepEqual(view.eye,held)
    assert.equal(sight.active,false)
  })
}

test('Alternate sightlines, a missed frame and changes of render rate do not snap the camera', () => {
  const results=[]
  for (const hz of [30,60,120]) {
    const {sight,s,view,advance}=fixture('4250',4)
    let sign=1
    sight.scan=()=>{
      const goal=naturalEye(s).add(new Vector3(.06*sign,.07*sign,-.024))
      sight.last={visible:6,eye:goal.toArray()}
    }
    let speed=new Vector3(), rate=0
    for (let i=0; i<hz*3; ++i) {
      if (i%(hz/6)===0) sign*=-1
      const before=view.eye.clone(), tilt=view.tilt
      advance(1/hz)
      const next=view.eye.clone().sub(before).multiplyScalar(hz)
      const pitch=(view.tilt-tilt)*hz
      assert.ok(next.length() < .30)
      assert.ok(next.distanceTo(speed)*hz<1.1)
      assert.ok(Math.abs(pitch-rate)*hz<3.2)
      assert.ok(Math.abs(pitch)<.961)
      speed=next
      rate=pitch
    }
    results.push(view.eye.clone())
    const prev=view.eye.clone()
    advance(.7)
    assert.ok(view.eye.distanceTo(prev)<.02)
  }
  for (const eye of results) assert.ok(eye.distanceTo(results[0])<.003)
})

test('7500 · tracking the pallet and pulling the forks out keep the driver right of the travel stance', () => {
  const s = new Sim({truck:'7500', spawn:'open', height:3.12, mass:29, tilt:4, shift:-.037})
  const {cabFov} = cabDefaults('7500')
  const home = travelPose(s,cabFov)
  const sight = new CabSight(() => null)
  const view = {mode:'Cab', autoSight:true, ...home, eye:home.eye.clone(),
    cabFov, zoom:1, cabTurn:{}, truck:{g:new Group()}}
  const advance = () => {
    sight.tick(view,s,1/60,false)
    sight.apply(view,s)
  }
  for (let i=0; i<240; ++i) {
    advance()
    assert.ok(view.eye.x >= home.eye.x)
  }
  assert.equal(sight.kind,'pallet')
  assert.ok(view.tilt > .4 && view.tilt < .6)
  assert.ok(view.eye.x > home.eye.x + .01)
  const right = view.eye.x
  s.load = null
  for (let i=0; i<240; ++i) {
    advance()
    assert.ok(Math.abs(view.eye.x - right) < .005)
  }
  assert.equal(sight.kind,'tips')
  s.h=.19
  for (let i=0; i<240; ++i) advance()
  assert.deepEqual(view.eye,home.eye)
  assert.equal(view.look,home.look)
  assert.equal(view.tilt,home.tilt)
})
