import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { View } from '../src/view.js'
import { truckBoxes } from '../src/geometry.js'
import { cargoPose } from '../src/loadMarker.js'
import { aisleCentres, rackRuns } from '../src/spec.js'

function orbit(t, truck='5500', height=2.75) {
  const previous = globalThis.document
  t.after(() => {globalThis.document = previous})
  const ui = width => ({getBoundingClientRect:()=>({width})})
  globalThis.document = {getElementById:()=>ui(0), querySelector:()=>ui(216)}
  const s = new Sim({truck,spawn:'open',mass:1361,height})
  const v = Object.assign(Object.create(View.prototype), {
    current:s, mode:'Orbit', detail:-1, cam:new PerspectiveCamera(42,16/9,.026,185),
    depot:{trailers:[],frameTrailers(){}}, w:2048, h:1058,
  })
  v.reset()
  return v
}

function inRow(v, side, heading=1, x=54, aisle=3) {
  const s = v.current
  s.q.setFromAxisAngle(new V(0,1,0),-heading*Math.PI/2)
  s.o.x=x
  s.o.z=aisleCentres[aisle]-heading*side*.936
  s.com.copy(s.world(s.mass.c))
  v.camera(s)
}

test('Aisle D at 2.75 m matches the loaded 5500 Orbit reference on both wires and in both directions', t=>{
  const v=orbit(t), s=v.current
  for (const side of [-1,1]) for (const heading of [-1,1]) {
    inRow(v,side,heading)
    const cam=v.cam.position
    const target=s.world(new V(0,(s.h+2.159)*.465,-1.186))
    assert.ok(Math.abs(cam.distanceTo(target)-7.84)<.03)
    assert.ok(Math.abs(cam.y-8.06)<.03)
    assert.ok((cam.x-target.x)*heading>4.6)
    assert.ok((cam.z-target.z)*heading*side>2.4)
    // The supplied frame starts below the 53 px header. Reflect X about
    // the centre of the scene (excluding the instruments) for the far wire.
    const check=(p,x,y)=>{
      const [px,py]=v.project(p)
      assert.ok(Math.abs((px-910)*side-(x-910))<8 && Math.abs(py-53-y)<8, [px,py])
    }
    check(s.com,902,515)
    check(cargoPose(s,null).centre,1019,478)
    check(new V(s.com.x,.012,s.com.z),903,683)
  }
})

test('Orbit clears the racks, pipes and screen edges for all three trucks from low to high lift',t=>{
  for(const [truck,high] of [['5500',8.3],['7500',7.6],['4250',4.75]]) for(const height of [.17,2.75,high]){
    const v=orbit(t,truck,height), s=v.current
    for(const [w,h] of [[2048,1058],[1366,768],[844,390]]) for(const side of [-1,0,1]) {
      v.w=w
      v.h=h
      inRow(v,side,-1,31,14)
      const cam=v.cam.position
      assert.ok(cam.y<=10.301 && Math.abs(cam.z-aisleCentres[14])<=1.501)
      for(const box of truckBoxes(s,true)) for(const i of [-1,1]) for(const j of [-1,1]) for(const k of [-1,1]){
        const p=box.o.clone().addScaledVector(box.e[0],box.l[0]*i)
          .addScaledVector(box.e[1],box.l[1]*j).addScaledVector(box.e[2],box.l[2]*k)
        const [x,y]=v.project(p)
        assert.ok(x>0 && x<w-216 && y>h*.055 && y<h*.95, [truck,height,w,side,box.kind,x,y])
      }
    }
  }
})

test('Default Orbit follows the row through the crossing, yields to manual input and resets in place',t=>{
  const v=orbit(t), s=v.current
  const pose=()=>[v.az,v.elv,v.zoom]
  const home=pose()
  inRow(v,1,1,6)
  assert.deepEqual(pose(),home)
  for (const x of [rackRuns[0][0]-.07,36,42,45,48,67]) {
    inRow(v,1,1,x)
    assert.ok(Math.abs(v.elv-.83)<.001)
  }
  const preset=pose()
  v.dragBy(5,6)
  const manual=pose()
  assert.notDeepEqual(manual,preset)
  inRow(v,-1)
  assert.deepEqual(pose(),manual)
  v.reset()
  inRow(v,1)
  assert.deepEqual(pose(),preset)
  v.releaseOrbit()
  v.zoom*=.8
  const zoomed=pose()
  inRow(v,-1)
  assert.deepEqual(pose(),zoomed)
  v.reset()
  inRow(v,1)
  s.q.identity()
  v.camera(s)
  assert.deepEqual(pose(),home)
  inRow(v,1,1,79)
  assert.deepEqual(pose(),home)
})
