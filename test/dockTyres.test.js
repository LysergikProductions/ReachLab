import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, LinearMipmapLinearFilter, RepeatWrapping, Vector3 } from 'three'
import { dockGear } from '../src/dockGear.js'
import { dockTyre, parkedTyres } from '../src/dockTyres.js'
import { buildWheels, swivel } from '../src/wheels.js'
import { def, dockTruck } from '../src/spec.js'

function state() {
  const cfg = {...def, truck:'4250'}
  return {cfg, wheels:buildWheels(cfg), spec:dockTruck, steer:0}
}

test('4250 staggered shoulders leave an unbroken rib and share filtered maps',()=>{
  const parent = new Group()
  const bands = state().wheels.map(w=>dockTyre(parent,w))
  const {map,normalMap} = bands[0].rubber
  for (const t of [map,normalMap]) {
    assert.equal(t.wrapS,RepeatWrapping)
    assert.equal(t.generateMipmaps,true)
    assert.equal(t.minFilter,LinearMipmapLinearFilter)
  }
  for (const {rubber,tyre} of bands) {
    assert.equal(rubber.map,map)
    assert.equal(rubber.normalMap,normalMap)
    const uv = tyre.geometry.attributes.uv
    const wraps = uv.getX(uv.count-1)-uv.getX(0)
    assert.ok(wraps>0 && Number.isInteger(wraps))
  }
  const {data,width,height} = map.image
  // Look at the two edges of each pitch. The trough on one side
  // faces the top of a land on the other, with rubber in the middle.
  const sample = (x,y)=>data[(Math.floor(y*height)*width+Math.floor(x*width))*4]
  for (let i=0; i<4; ++i) {
    const u = i/4
    assert.ok(sample(u,.2)<sample(u,.8)/2)
    assert.ok(sample(u+.125,.8)<sample(u+.125,.2)/2)
    assert.ok(sample(u,.5)>sample(u,.2)*2)
  }
})

test('4250 parking keeps all four tread phases, contact positions and wet tints in one draw',()=>{
  const s = state(), parent = new Group()
  const {wheels, update} = dockGear(parent,s)
  for (const sign of [-1,1]) {
    s.steer = sign*s.spec.steerLimit
    swivel(s)
    for (const [i,w] of s.wheels.entries()) {
      w.spin = sign*(i+.48)
      w.wet = i/3
    }
    update(s)
    parent.updateMatrixWorld(true)
    const bay = new Group()
    const parked = parkedTyres(bay,s)
    assert.equal(bay.children.length,1)
    assert.equal(parked.material.map,wheels[0].rubber.map)
    assert.equal(parked.material.normalMap,wheels[0].rubber.normalMap)
    const {position,uv,color} = parked.geometry.attributes
    for (const [i,w] of s.wheels.entries()) {
      const {tyre,rubber} = wheels[i]
      const live = tyre.geometry.attributes
      // Same UV on the rolling face marks the same point on the truck
      // even though the parked tyre uses a much simpler cross-section.
      const v = .5-(1-2*(w.powered ? .013 : .008)/w.width)/3
      const marker = (uv,j)=>uv.getX(j)===0 && Math.abs(uv.getY(j)-v)<1e-6
      const p = new Vector3(), q = new Vector3()
      let found = false
      for (let j=0; j<live.uv.count; ++j) if (marker(live.uv,j)) {
        p.fromBufferAttribute(live.position,j).applyMatrix4(tyre.matrixWorld)
        for (let k=0; k<uv.count; ++k) if (marker(uv,k)) {
          q.fromBufferAttribute(position,k)
          if (p.distanceTo(q)>1e-6) continue
          assert.ok(Math.abs(color.getX(k)-rubber.color.r)<1e-6)
          found = true
        }
      }
      assert.ok(found,'missing tyre '+i)
    }
  }
})
