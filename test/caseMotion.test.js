import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {Sim} from '../src/physics.js'
import {setPhysicsRate,TPS,G} from '../src/spec.js'
import {stepCases} from '../src/caseMotion.js'
import {orderLines,orderStatus,caseStock,collectCase,pickerSwitch} from '../src/picker.js'
import {placeCase} from '../src/casePacking.js'
import {weighCases} from '../src/caseMass.js'
import {snapshot,restore} from '../src/snapshot.js'
import {branch} from '../src/forecast.js'
import {massProps,loadRot} from '../src/inertia.js'
function run(s,seconds,input={}){for(let i=0;i<Math.round(TPS*seconds);i++)s.step(input)}
function order(){
  const s=new Sim({spawn:'order'})
  run(s,1.6,{lift:1})
  run(s,.5)
  pickerSwitch(s,'gate')
  run(s,.5)
  return s
}
test('Pickup tolerates a 650 mm miss along the rack and a 420 mm height error, without moving the truck',()=>{
  setPhysicsRate(120)
  const s=order()
  const initial=orderStatus(s)
  s.o.x+=initial.travel+.65
  s.h+=initial.lift+.42
  const start=s.o.clone()
  assert.ok(orderStatus(s).ready,orderStatus(s).msg)
  collectCase(s)
  const old={...s.load.cases[0]}
  assert.equal(s.load.mass,43)
  assert.equal(orderStatus(s).remaining,1)
  collectCase(s)
  assert.deepEqual(s.load.cases[0],old)
  assert.equal(s.load.mass,57)
  assert.equal(orderStatus(s).remaining,2)
  assert.equal(orderStatus(s).ready,false)
  assert.deepEqual(s.o,start)
})

for(const hz of [60,120,240]){
  test('Cartons hold, slide, and lose support at '+hz+' TPS. A missing unit can be replaced.',()=>{
    setPhysicsRate(hz)
    const s=order()
    collectCase(s)
    collectCase(s)
    const stock=()=>s.stock.find(b=>b.p.source===0).p
    const sum=()=>stock().mass+s.load.mass+s.spills.reduce((n,c)=>n+c.kg,0)
    assert.equal(sum(),114)
    const start=structuredClone(s.load.cases)
    const force = f=>s.demand.copy(new V(f*G,0,0).applyQuaternion(s.q.clone().multiply(loadRot(s))))
    force(.44)
    for(let i=0;i<hz/2;i++)stepCases(s)
    for(const [i,c] of s.load.cases.entries()){
      assert.equal(c.x,start[i].x)
      assert.equal(c.z,start[i].z)
    }
    force(.82)
    for(let i=0;i<hz && !s.spills.length;i++)stepCases(s)
    assert.equal(s.spills.length,1)
    assert.ok(s.spills[0].v.length()>.5)
    assert.equal(sum(),114)
    assert.equal(s.load.mass,43)
    assert.equal(orderStatus(s).target.source,0)
    for(const copy of [branch(s),restore(snapshot(s))]){
      assert.ok(copy.spills[0].v.isVector3 && copy.spills[0].q.isQuaternion)
      copy.spills[0].v.y=3
      copy.load.cases[0].x=3
      assert.notEqual(s.spills[0].v.y,3)
      assert.notEqual(s.load.cases[0].x,3)
    }
    s.demand.set(0,0,0)
    run(s,2.5)
    assert.ok(s.spills[0].y<.5,s.spills[0].y)
    const n=s.load.cases.length
    assert.ok(collectCase(s).includes('Cobalt'))
    assert.equal(s.load.cases.length,n+1)
    assert.equal(sum(),114)
  })
}

test('A high shelf order remains stable without reorganising at ordinary driving acceleration',()=>{
  const s=order()
  const boxes=[]
  for(const line of orderLines)for(const c of caseStock(line).slice(0,2))boxes.push(placeCase(boxes,c))
  weighCases(s.load,boxes)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  const positions=structuredClone(boxes)
  s.demand.set(1.4,0,-1.8)
  for(let i=0;i<480;i++)stepCases(s)
  assert.deepEqual(s.load.cases,positions)
  assert.equal(s.spills.length,0)
  assert.equal(s.load.mass,185)
})
