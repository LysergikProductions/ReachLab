import assert from 'node:assert/strict'
import test from 'node:test'
import { Sim } from '../src/physics.js'
import { TPS,setPhysicsRate,depot } from '../src/spec.js'
import { settleStart } from '../src/circuit.js'
import { Fleet } from '../src/fleet.js'
import { snapshot,restore } from '../src/snapshot.js'
import { lanes,PB,front,normal,FRONT_X } from '../src/pushSpec.js'
import { packPush } from '../src/pushback.js'
import { fixedNear } from '../src/geometry.js'

test('The gap between dock frames 09 and 10 stays clear of overhead sign hardware',()=>{
  const z=(depot.docks[8]+depot.docks[9])/2
  const obstructions=fixedNear({},FRONT_X,z,.15,1).filter(b=>b.pushFrame &&
    Math.abs(b.o.x-FRONT_X)<b.a+.15 && Math.abs(b.o.z-z)<b.c+1)
  assert.deepEqual(obstructions,[])
})

test('12 bays, three levels, three two-deep lanes per level with independent hardware',()=>{
  const s=new Sim({spawn:'pushback',truck:'7500'})
  assert.equal(new Set(lanes.map(l=>l.label)).size,108)
  assert.equal(new Set(s.push).size,108)
  assert.equal(packPush(s).length,0)
  for(const [i,l] of lanes.entries()){
    const c=s.push[i]
    const fixed=fixedNear(s,l.x,l.z,3,1).filter(b=>b.lane===i)
    const own=kind=>c.boxes.filter(b=>b.kind===kind)
    assert.equal(own('roller').length,4)
    assert.equal(own('flange').length,4)
    assert.equal(own('keeper lug').length,2)
    const tracks=fixed.filter(b=>b.track)
    assert.equal(tracks.length,2)
    const level=(box,n)=>box.o.clone().sub(l.o).dot(n)+box.radius(n)
    for(const r of own('roller')) {
      const track=tracks.find(b=>Math.abs(b.o.z-r.o.z)<.004)
      assert.ok(track)
      assert.ok(Math.abs(level(track,normal)-level(r,normal)+2*PB.tread)<1e-9)
    }
    const stops=fixed.filter(b=>b.kind==='pallet stop')
    assert.equal(stops.length,2)
    for(const b of stops)assert.ok(Math.abs(level(b,normal)-PB.rail-.0254)<1e-9)
    const [lip]=own('cart stop')
    assert.ok(Math.abs(level(lip,normal)-PB.deck-PB.stop)<1e-9)
    assert.ok(Math.abs(level(lip,front)+PB.start-PB.half-PB.lip/2)<1e-9)
    for(const tab of own('keeper lug')) {
      const keeper=fixed.find(b=>b.kind==='keeper' && Math.abs(b.o.z-tab.o.z)<.012 && Math.abs(b.o.x-tab.o.x)<.02)
      assert.ok(keeper)
      assert.ok(Math.abs(level(keeper,normal)-keeper.l[1]*2-level(tab,normal)-PB.keeperGap)<1e-9)
    }
  }
})
for (const rate of [60,120,240]) {
  test('An unladen cart can lose two wheels, separate and fall to the slab at '+rate+' TPS',()=>{
    setPhysicsRate(rate)
    const s=new Sim({spawn:'dock',truck:'7500',height:3.387,extension:.577,mass:0,snow:false,tilt:0})
    settleStart(s)
    const i=lanes.findIndex(l=>l.label==='02-1-C'), c=s.push[i]
    let partial=false, falling=false, copy
    const run=(dt,u={},stop=()=>false)=>{
      for(let n=0;n<dt*TPS&&!stop();n++){
        s.step(u)
        if(c.mode==='lifting' && c.rests===2)partial=true
        if(c.mode==='free' && c.body.v.y< -1 && c.o.y>1)falling=true
        if(copy)copy.step(u)
      }
    }
    // Only drive, brake, lift and reach inputs. No direct changes to
    // supports, contact forces, velocity or pose during the incident.
    run(15,{drive:.49},()=>s.o.x< -12.05)
    run(1.5,{brake:true})
    assert.equal(c.broken,0)
    assert.equal(c.rests,4)
    run(.58,{lift:1})
    assert.ok(partial)
    assert.equal(c.broken,3)
    assert.equal(c.mode,'lifting')
    if(rate===120)copy=restore(structuredClone(snapshot(s)))
    run(.75)
    if(copy) {
      assert.deepEqual(packPush(copy),packPush(s))
      copy=null
    }
    run(8,{drive:-.9},()=>s.o.x> -10.6)
    run(2,{brake:true})
    run(2,{extend:-1})
    run(4)
    assert.ok(falling)
    assert.equal(c.mode,'free')
    assert.equal(c.rests,0)
    assert.ok(c.o.x> -14 && c.o.y<.14)
    const bottom=Math.min(...c.boxes.map(b=>b.o.y-b.b))
    assert.ok(Math.abs(bottom)<.012,'Ground clearance '+bottom)
    assert.ok(c.body.v.length()<.002)
    assert.equal(packPush(s).length,1)
    assert.ok(s.push.every(d=>d===c || (d.broken===0 && d.rests===4)))
    const fleet=new Fleet(s)
    assert.ok(fleet.park())
    for(let n=0;n<TPS;n++)fleet.idle()
    const boarded=fleet.board(fleet.units[1])
    assert.equal(boarded.push[i],c)
    assert.equal(c.mode,'free')
    assert.ok(c.o.y<.14)
  })
}
