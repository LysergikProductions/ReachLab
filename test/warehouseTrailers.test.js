import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { Walker } from '../src/walking.js'
import { positions, depot } from '../src/spec.js'
import { laneZ, mixedVan, van, chepVan, vans, receipt, aboard } from '../src/shipment.js'
import { branch, point, agrees } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { floorHeight } from '../src/dockSurface.js'

const roof = (s,model)=>s.fixed.find(b=>b.kind==='trailer roof' && b.bedCentre===model.centre)
const near = (value,expected)=>assert.ok(Math.abs(value-expected)<1e-8, value+' vs '+expected)

test('All start positions share the same loaded trailers, five clear openings, the compactor and six shutters',()=>{
  const closed = depot.docks.filter(z=>z!==depot.docks[11] && !vans.some(v=>v.centre===z))
  assert.equal(closed.length,6)
  for(const spawn of Object.keys(positions)){
    const s=new Sim({spawn, truck:'7500', mass:0, height:.092, trailerHeight:125, lane:'right'})
    assert.deepEqual(s.fixed.filter(b=>b.kind==='door').map(b=>b.o.z),closed,spawn)
    assert.ok(s.fixed.some(b=>b.kind==='compactor'),spawn)
    assert.equal(s.dock,spawn==='trailer',spawn)
    if(s.dock) near(s.o.z,laneZ(true))
    for(const model of vans){
      const count=model===chepVan?360:model===van||model===mixedVan?24:0
      assert.equal(aboard(s,model).count,count)
      if(count)assert.equal(receipt(s,model).inside,count,spawn)
      near(roof(s,model).o.y,model.ceiling+.06+.125)
      near(floorHeight(s,-25,model.centre),.125)
      const boxes=s.stock.filter(b=>b.o.x<model.mouth && Math.abs(b.o.z-model.centre)<1.3)
      assert.equal(boxes.length,count)
      for(const box of boxes)near(box.p.y,.125+((box.p.chepLevel||1)-1)*.141)
    }
    const freight=s.stock.filter(b=>b.p.lot || b.p.mixedLot || b.p.chepId)
    assert.equal(new Set(freight.map(b=>b.p.uid)).size,408)
  }
})

test('All loaded trailers stop a walker at the freight. Unloaded vans admit the walker, adjacent shutters stay solid',()=>{
  const s=new Sim({spawn:'open',trailerHeight:-115, suspension:false})
  function walk(z){
    const w=new Walker()
    w.x=-12
    w.z=z
    w.yaw=Math.PI/2
    w.step(s,new Set(['KeyW']),6)
    return w
  }
  for(const model of [van,mixedVan,chepVan]){
    const w=walk(laneZ(false,model))
    assert.ok(w.x > model.mouth-1 && w.x < -17.8)
  }
  s.stock=s.stock.filter(b=>!(b.p.lot || b.p.mixedLot || b.p.chepId))
  for(const model of vans){
    const w=walk(model.centre)
    assert.ok(w.x < model.mouth-2)
    near(w.floor,-.115)
    w.step(s,new Set(),1)
    w.yaw=0
    w.step(s,new Set(['KeyW']),2)
    assert.ok(Math.abs(w.z-model.centre+model.inside/2-.22)<.001)
  }
  for(const z of depot.docks.filter(z=>!vans.some(v=>v.centre===z)))
    assert.ok(walk(z).x>-17.2)
})

test('Uneven unloading survives forecast and worker transfer with no shared motion or poses',()=>{
  const s=new Sim({spawn:'open',mass:0})
  const fleet=new Fleet(s)
  s.stock.splice(s.stock.findIndex(b=>b.p.mixedLot===1),1)
  for(let i=0;i<30;i++)fleet.step({})
  assert.ok(s.mixedBed.y>0)
  near(s.dockBed.y,0)
  const y=roof(s,mixedVan).o.y
  const a=branch(s), b=restore(structuredClone(snapshot(s)))
  for (const copy of [a,b]){
    assert.notEqual(copy.mixedBed,s.mixedBed)
    assert.notEqual(roof(copy,mixedVan),roof(s,mixedVan))
    for(let i=0;i<24;i++) copy.step({})
    assert.notEqual(roof(copy,mixedVan).o.y,y)
    near(roof(copy,van).o.y,van.ceiling+.06)
    assert.equal(roof(s,mixedVan).o.y,y)
  }
  assert.deepEqual(a.mixedBed,b.mixedBed)
  assert.deepEqual(roof(a,mixedVan),roof(b,mixedVan))
  assert.deepEqual(a.stock.find(f=>f.p.mixedLot===2).o,b.stock.find(f=>f.p.mixedLot===2).o)
  const expected=point(a)
  assert.ok(agrees(expected,b))
  b.mixedBed.vy+=.01
  assert.ok(!agrees(expected,b))
})
