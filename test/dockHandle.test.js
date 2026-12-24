import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Box3, Vector3 as V, Quaternion } from 'three'
import { dockHandle } from '../src/dockHandle.js'
import { makeHandle } from '../src/handle.js'
import { DEG } from '../src/spec.js'

const near=(n,expected,tol=1e-6)=>assert.ok(Math.abs(n-expected)<tol,n+' vs '+expected)
function bothHandles() {
  const previous=globalThis.document, root=new Group()
  globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})}
  try {
    const reach=makeHandle(root)
    const dock=dockHandle(root)
    return {root,reach,dock,lod:root.children[0].getObjectByName('Travel pin assembly')}
  }finally{
    if(previous)globalThis.document=previous
    else delete globalThis.document
  }
}

test('4250 • all three detail levels reuse the 7500 grip and switch mouldings, with separate joints',()=>{
  const {dock,lod}=bothHandles()
  const levels=dock.root.getObjectByName('Travel pin assembly').levels
  assert.equal(levels.length,3)
  for(const [i,{object,distance}] of levels.entries()){
    const reach=lod.levels[i]
    near(reach.distance,distance)
    let triangles=0
    for(const joint of dock.levels[i]){
      const original=reach.object.getObjectByName(joint.name)
      assert.ok(original && original!==joint)
      near(joint.parent.position.distanceTo(original.parent.position),0)
      near(joint.parent.quaternion.angleTo(original.parent.quaternion),0)
      const a=joint.children[0],b=original.children[0]
      assert.ok(a.geometry===b.geometry && a.material===b.material)
      triangles+=a.geometry.index.count/3
      if(joint.name==='Extend'||joint.name==='Retract'){
        const c=a.material[a.geometry.groups[0].materialIndex].color
        assert.ok(c.r>.5 && c.g<.02 && c.b<.02)
      }
    }
    assert.equal(triangles,[219380,39625,12799][i])
    assert.ok(object.getObjectByName('Extend') && object.getObjectByName('Retract'))
  }
})

test('4250 • the mounting flange seats on the angled saddle and the bearing stays fixed through travel',()=>{
  const root=new Group(), h=dockHandle(root)
  root.updateMatrixWorld(true)
  const box=node=>new Box3().setFromObject(node,true)
  const fixed=box(h.mount), seat=box(h.seat)
  near(seat.min.y,-.0067)
  assert.ok(seat.min.x<fixed.min.x && seat.max.x>fixed.max.x)
  assert.ok(seat.min.z<fixed.min.z && seat.max.z>fixed.max.z)
  near(h.travel.getWorldPosition(new V()).distanceTo(new V(-.008,.052,.053)),0)
  let lastZ=Infinity
  for(let i=-20;i<=20;i++){
    const a=i/20
    h.update({operatorInput:{joystick:a,lift:-a,tilt:a,side:-a}},a>0)
    root.updateMatrixWorld(true)
    assert.ok(fixed.equals(box(h.mount)) && seat.equals(box(h.seat)))
    const b=box(h.travel)
    assert.ok(b.min.y>.016 && b.max.y<.251 && b.min.x>-.047 && b.max.x<.036)
    assert.ok(b.min.z>-.102 && b.max.z<.118)
    const z=h.hat.getWorldPosition(new V()).z
    assert.ok(z<lastZ)
    lastZ=z
    near(h.travel.rotation.x,-20*DEG*a)
    near(h.lift.rotation.z,25*DEG*a)
    near(h.hat.quaternion.angleTo(new Quaternion()),11*DEG*Math.min(1,Math.SQRT2*Math.abs(a)))
    near(h.horn.position.y,a>0?-.003:0)
  }
})

test('4250 • E and Q press and release the same red plungers as on the 7500 while reach stays zero',()=>{
  const {dock,lod,reach}=bothHandles()
  for(const demand of [0,1,0,-1,0,.6,-.4,0]){
    const operatorInput=Object.freeze({extend:demand,joystick:-demand,lift:demand,tilt:-demand,side:demand})
    const s=Object.freeze({cfg:{truck:'4250'},act:Object.freeze({reach:0}),operatorInput})
    dock.update(s,demand>0)
    reach({...s,cfg:{truck:'7500'}},demand>0)
    for(const [i,joints] of dock.levels.entries()){
      near(joints[4].position.y,-.0026*Math.max(0,demand))
      near(joints[5].position.y,-.0026*Math.max(0,-demand))
      for(const joint of joints){
        const original=lod.levels[i].object.getObjectByName(joint.name)
        near(joint.position.distanceTo(original.position),0)
        near(joint.quaternion.angleTo(original.quaternion),0)
      }
    }
    near(s.act.reach,0)
  }
})

test('4250 • replay can drive the grip with actual lift, tilt, sideshift and travel velocities',()=>{
  const h=dockHandle(new Group())
  h.update({handle:-1,liftFlow:-.28,act:{tilt:-1.9}})
  near(h.travel.rotation.x,20*DEG)
  near(h.lift.rotation.z,12.5*DEG)
  near(h.hat.rotation.x,-5.5*DEG)
  near(h.hat.rotation.z,0)
  near(h.horn.position.y,0)
  h.update({act:{shift:.105}})
  near(h.hat.rotation.z,-11*DEG)
  h.update({})
  for(const part of [h.travel,h.lift,h.hat])near(part.quaternion.angleTo(new Quaternion()),0)
})

test('7500 and 4250 • Fine halves joystick and thumb stroke without changing buttons or raw inputs',()=>{
  const {reach,dock}=bothHandles()
  for(const [truck,grip,update] of [['7500',reach.grip,reach],['4250',dock,dock.update]]) {
    for(const x of [-1,-.4,0,.4,1]) for(const fine of [false,true,false]) {
      for(const joystick of [x,null]) {
        const operatorInput=Object.freeze({fine,joystick,lift:-x,extend:x,tilt:x})
        update(Object.freeze({cfg:{truck},handle:x,operatorInput}),true)
        for(const [,lever,roller,hat,out,back,horn] of grip.levels) {
          near(lever.rotation.x,-(fine?10:20)*DEG*x)
          near(roller.rotation.z,(fine?12.5:25)*DEG*x)
          near(hat.rotation.x,11*DEG*x)
          near(out.position.y,-.0026*Math.max(x,0))
          near(back.position.y,-.0026*Math.max(-x,0))
          near(horn.position.y,-.003)
        }
      }
    }
  }
})
