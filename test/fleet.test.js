import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { settleStart } from '../src/circuit.js'
import { depot, door, levels, aisleCentres, TPS, rackRows } from '../src/spec.js'
import { bayWorld, bayYaw } from '../src/bayLayout.js'
import { up } from '../src/inertia.js'
import { fixedNear, inPocket } from '../src/geometry.js'
import { van } from '../src/shipment.js'
import { wake } from '../src/stock.js'
import { snapshot, restore } from '../src/snapshot.js'
import { branch, point } from '../src/forecast.js'

test('Dock clearances, shelf count and far end collision geometry', () => {
  assert.equal(depot.docks.length,12)
  assert.equal(depot.docks[1],van.centre)
  assert.equal(depot.solid.filter(b=>b.kind==='door').length,12)
  assert.ok(door.width>van.opening && door.width-van.opening<.06)
  assert.ok(door.height>van.ceiling && door.height-van.ceiling<.06)
  assert.equal(aisleCentres.length,15)
  assert.equal(depot.shelves.length,15*2*18*(levels.length-1))
  assert.ok(fixedNear({},73.9,rackRows.at(-1),1,1).some(b=>b.kind==='frame' && b.o.x>73.9))
  assert.ok(!fixedNear({},45,aisleCentres.at(-1),.4,.4).some(b=>b.kind==='frame'))
})

test('Custom start still has five distinct meters and retains each parked pack and load', () => {
  const first=new Sim({spawn:'open',truck:'7500',mass:1100,charge:91,health:96})
  settleStart(first)
  const fleet=new Fleet(first)
  for(const key of ['charge','health']) assert.equal(new Set(fleet.units.map(u=>Math.round(u.sim.pack[key]))).size,5)
  const charge=first.pack.charge, load=first.load
  assert.equal(load.mass,1100)
  for(const unit of fleet.units.slice(1)){
    assert.equal(fleet.park(),true)
    for(let i=0;i<10;i++)fleet.idle()
    const s=fleet.board(unit)
    assert.ok(!s.load)
    assert.equal(s.stock,first.stock)
    for(let i=0;i<20;i++)s.step({brake:true})
    assert.equal(new Set(s.parked.map(b=>b.parked)).size,4)
    assert.ok(!s.parked.some(b=>b.parked===unit.id))
  }
  assert.ok(fleet.park())
  assert.equal(fleet.board(fleet.units[0]),first)
  assert.equal(first.pack.charge,charge)
  assert.equal(first.load,load)
})

test('Rear impact moves a parked reach truck and both settle against the charger guards', () => {
  // Replay the original strike and the same time under power against the guards.
  const s=new Sim({truck:'4250',spawn:'open',mass:0,acceleration:'hard'})
  Object.assign(s.o,bayWorld(3.25,10))
  s.q.setFromAxisAngle(up,bayYaw)
  s.com=s.world(s.mass.c)
  settleStart(s)
  const fleet=new Fleet(s)
  const other=fleet.units[1].sim, at=other.o.clone()
  for(let i=0;i<TPS;i++)s.step({drive:-.43})
  assert.equal(fleet.park(),false)
  let contacted=false
  for(let i=0;i<3*TPS;i++){
    s.step({drive:-.43})
    if(s.contact==='Parked truck contact')contacted=true
  }
  // The parked blades now flex on contact with the slab. Give the
  // wheel springs and blade reactions time to reach equilibrium.
  for(let i=0;i<TPS/2;i++)fleet.step({drive:-.43})
  assert.ok(contacted && s.groundSpeed<.02)
  assert.ok(Math.abs(other.flex.right.tip)>.004)
  assert.ok(other.o.x>at.x+.05 && other.o.x<at.x+.35)
  assert.ok(other.o.x-s.o.x>1.25 && other.o.x-s.o.x<1.55)
  assert.ok(s.parkBodies[0].v.length()<.02)
})

test('Stepping off with forks in a floor pallet does not eject it', () => {
  const s=new Sim({spawn:'pick',mass:900,testInsertion:.7})
  settleStart(s)
  const fleet=new Fleet(s), box=s.stock.at(-1), start=box.o.clone()
  assert.ok(inPocket(s,box.p).insertion>.6)
  assert.ok(fleet.park())
  wake(s,box)
  for(let i=0;i<TPS;i++)fleet.idle()
  assert.ok(box.o.distanceTo(start)<.0005)
})

test('After a cab change the worker sees the same parked trucks and moving trailer as the live predictor', () => {
  for (const spawn of ['open','trailer']) {
    const first=new Sim({spawn,truck:'4250'})
    settleStart(first)
    const fleet=new Fleet(first)
    assert.ok(fleet.park())
    const s=fleet.board(fleet.units[1])
    const local=branch(s), worker=restore(structuredClone(snapshot(s)))
    assert.equal(worker.parked.length,s.parked.length)
    assert.equal(worker.fixed.length,s.fixed.length)
    if(spawn==='trailer')assert.ok(worker.fixed.at(-1).sprung)
    for(let i=0;i<60;i++){
      const input={drive:-.45}
      local.step(input)
      worker.step(input)
      assert.deepEqual(point(worker),point(local))
    }
  }
})
