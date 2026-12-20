import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { CabSight, naturalEye } from '../src/cabSight.js'
import { homeEye } from '../src/cab.js'
import { forwardPitch } from '../src/cabTurn.js'

function fixture(truck, height) {
  const s = new Sim({truck, height, spawn:'open', mass:0})
  const sight = new CabSight(() => null)
  const view = {mode:'Cab', autoSight:true, eye:homeEye(), look:0, tilt:forwardPitch,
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
    const home=homeEye()
    assert.deepEqual(view.eye,home)
    let z=home.z
    for (let i=1;i<=10;++i) {
      s.h=2+(s.spec.lift-2)*i/10
      assert.ok(naturalEye(s).z>z)
      z=naturalEye(s).z
    }
    advance(1/60,180)
    assert.equal(sight.kind,'tips')
    assert.ok(view.eye.z-home.z>.06 && view.eye.z<=.206)
    assert.ok(view.tilt>.5)
    s.h=.5
    advance(1/60,180)
    assert.equal(sight.active,false)
    assert.deepEqual(view.eye,home)
    assert.equal(view.tilt,forwardPitch)
    assert.equal(view.look,0)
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
