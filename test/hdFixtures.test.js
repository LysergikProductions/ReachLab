import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 as V } from 'three'
import { workKit, dockKit } from '../src/hdFixtures.js'
import { dockMast } from '../src/dockMast.js'
import { dockPivot } from '../src/inertia.js'
import { DEG, dockTruck as D } from '../src/spec.js'
import { mastExtension } from '../src/mast.js'
import { trailerWorld } from '../src/trailerWorld.js'
import { hullHit } from '../src/geometry.js'
import { vans } from '../src/shipment.js'

const pos = obj => obj.getWorldPosition(new V())
const beam = obj => new Raycaster(pos(obj),obj.getWorldDirection(new V()),0,20)

test('HD 4250 • work lamp axes clear the triplex, nearby rails interrupt part of each beam',()=>{
  const truck=new Group(), pivot=new Group(), rails=new Group()
  const {left,right,root}=workKit(truck)
  truck.add(pivot)
  pivot.position.copy(dockPivot)
  pivot.add(rails)
  rails.position.copy(dockPivot).negate()
  const bounds=new Box3().setFromObject(root,true)
  assert.ok(bounds.max.y<=2.235 && bounds.min.x>=-.494 && bounds.max.x<=.494 && bounds.min.z>=-.877)
  const mast=dockMast(rails,{spec:D,h:D.minLift})
  for(const h of [.092,D.free,2,D.lift]) {
    const state={h,spec:D}
    mast.update(state,mastExtension(state))
    for(const tilt of [D.tiltDown,0,D.tiltUp]){
      pivot.rotation.x=tilt*DEG
      truck.updateMatrixWorld(true)
      for(const light of [left,right]){
        assert.equal(beam(light).intersectObject(truck).length,0)
        const hits=z=>new Raycaster(pos(light),new V(0,.8,z).sub(pos(light)).normalize())
          .intersectObject(pivot).length
        assert.equal(hits(-5),0)
        if(h===.092)assert.ok(hits(-3)>0)
      }
    }
  }
})

test('HD 4250 • rocker faces the operator and stays latched without power',()=>{
  const kit=workKit(new Group())
  const eye=new V(.163,1.808,-.067)
  for(const on of [false,true])for(const powered of [false,true]){
    kit.set(on,powered)
    kit.root.updateMatrixWorld(true)
    const ray=new Raycaster(eye,pos(kit.rocker).sub(eye).normalize())
    assert.equal(ray.intersectObject(kit.root)[0].object,ray.intersectObject(kit.rocker)[0].object)
    assert.equal(kit.rocker.rotation.x<0,on)
    for(const light of [kit.left,kit.right])
      assert.equal(light.children[0].material.emissiveIntensity>0,on&&powered)
  }
})

test('HD dock lamps • centres clear the header at both deck extremes and adjust independently',()=>{
  const kit=dockKit(new Group())
  kit.root.updateMatrixWorld(true)
  assert.deepEqual(kit.lamps.map(l=>l.door),vans.map(v=>v.door))
  for(const y of [-.16,.16]){
    const hulls=trailerWorld(...vans.map(({centre})=>({centre,y,slope:0})))
    for(const {head} of kit.lamps){
      const {ray}=beam(head)
      assert.ok(ray.direction.y<0)
      assert.ok(hulls.every(b=>hullHit(ray,b)>10))
      assert.equal(beam(head).intersectObject(kit.root).length,0)
    }
  }
  for(const {aim,head} of kit.lamps){
    const rest=beam(head).ray.direction.y
    aim(.14)
    for (const other of kit.lamps)if (other.head!==head)assert.equal(beam(other.head).ray.direction.y,rest)
    assert.ok(beam(head).ray.direction.y>rest)
    aim(-.14)
    assert.ok(beam(head).ray.direction.y<rest)
    aim(0)
    assert.equal(beam(head).ray.direction.y,rest)
  }
})
