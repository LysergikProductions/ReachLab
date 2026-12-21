import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { settleStart } from '../src/circuit.js'
import { cargoPose } from '../src/loadMarker.js'
import { inPocket } from '../src/geometry.js'
import { chepVan, chepManifest, laneZ, aboard, receipt } from '../src/shipment.js'
import { G, TPS, setPhysicsRate } from '../src/spec.js'

const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)
test('Dock 11 has 24 independent 2.115 m stacks of 435 kg within the dry van',()=>{
  const s=new Sim({spawn:'open',palletKg:52,trailerHeight:110})
  const {boxes,total}=aboard(s,chepVan)
  assert.deepEqual(chepManifest(),{pallet:29,count:360,stacks:24,levels:15,total:10440})
  assert.equal(boxes.length,360)
  assert.equal(new Set(boxes.map(b=>b.p.chepId)).size,360)
  assert.equal(total,10440)
  near(s.chepBed.referenceN/G,total)
  const origins=[]
  for(let lot=1;lot<=24;lot++){
    const group=boxes.filter(b=>b.p.chepLot===lot)
    assert.equal(group.length,15)
    const base=group[0].o
    assert.ok(origins.every(o=>Math.abs(o.x-base.x)>1.23 || Math.abs(o.z-base.z)>1.025))
    origins.push(base)
    let my=0
    for(const [i,b] of group.entries()){
      assert.equal(b.p.chepLevel,i+1)
      assert.equal(b.p.mass,29)
      assert.ok(!s.awake.has(b))
      assert.ok(Math.abs(b.o.x-base.x)<=.00401 && Math.abs(b.o.z-base.z)<=.00301)
      near(b.o.y-b.b,.11+i*.141)
      my+=cargoPose(s,b).centre.y*b.p.mass
    }
    near(my/435-.11,1.0575)
    near(group[14].o.y+group[14].b-.11,2.115)
    assert.ok(group[14].o.y+group[14].b<chepVan.ceiling+.11)
  }
})

// Only the initial alignment is preset. Drive in, lift, back across the
// hinged plate, ease off the accelerator, brake, stage and withdraw.
test('Dock 11 transfers the full stack through the forks and records 15 separate receipts',t=>{
  const previous=TPS
  t.after(()=>setPhysicsRate(previous))
  setPhysicsRate(+(process.env.CHEP_TPS||120))
  const s=new Sim({spawn:'trailer',snow:true,deadman:'immediate'})
  s.o.z=laneZ(false,chepVan)
  s.com.copy(s.world(s.mass.c))
  settleStart(s)
  const group=s.stock.filter(b=>b.p.chepLot===1)
  const base=group[0], start=base.o.x
  function run(seconds,controls={},until) {
    for(let i=0;i<Math.round(seconds*TPS);i++){
      if(until?.())return
      s.step(controls)
    }
    if(until)assert.ok(until(),'Timed out waiting for '+until)
  }
  run(12,{drive:.55},()=>s.o.x<start+6.5)
  run(12,{drive:.14,center:true},()=>s.o.x<start+2.65)
  run(1.1,{brake:true})
  assert.ok(inPocket(s,base.p).insertion>.9)
  near(s.chepBed.cargoN/G,10440)
  run(4,{lift:1,fine:true},()=>s.h>.28)
  run(.7)
  const r=receipt(s,chepVan)
  assert.equal(r.inside,345)
  assert.ok(r.state.slice(0,15).every(x=>x==='lifting'))
  assert.equal(aboard(s,chepVan).total,10005)
  near(s.chepBed.cargoN/G,10005)
  near(s.supportedKg,435)
  near(cargoPose(s,base).height,1.0575,.009)
  assert.equal(s.awake.size,15)
  const initial=group.map(b=>b.o.clone())
  const a=branch(s), b=restore(structuredClone(snapshot(s)))
  for(let i=0;i<12;i++){
    a.step({drive:-.17})
    b.step({drive:-.17})
  }
  for(const copy of [a,b]){
    near(copy.supportedKg,435)
    assert.equal(copy.borne.length,15)
    assert.ok(copy.borne.every(({box})=>!group.includes(box) && copy.awake.has(box)))
  }
  assert.deepEqual(a.borne.map(p=>p.box.o),b.borne.map(p=>p.box.o))
  assert.deepEqual(group.map(b=>b.o),initial)
  run(20,{drive:-.17},()=>s.o.x>-9)
  run(.9,{drive:-.08})
  run(.9,{drive:-.03})
  run(.8)
  run(1.5,{brake:true})
  near(s.supportedKg,435)
  assert.equal(s.chepBed.truckN,0)
  assert.ok(group.every(b=>b.e[1].y>.999))
  run(4,{lift:-1,fine:true},()=>s.h<.092)
  run(.8)
  run(5,{drive:-.2},()=>s.o.x>-6.2)
  run(1.2,{brake:true})
  run(1.8)
  const staged=receipt(s,chepVan)
  assert.equal(staged.received,15)
  assert.equal(staged.gross,435)
  assert.equal(staged.inside,345)
  assert.equal(staged.moving,0)
  assert.equal(s.awake.size,0)
  assert.ok(group.every(b=>b.e[1].y>.999))
  near(s.supportedKg,0)
  near(s.chepBed.cargoN/G,10005)
})
