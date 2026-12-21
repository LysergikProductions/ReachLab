import assert from 'node:assert/strict'
import test from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { compactor } from '../src/compactor.js'
import { obb, overlap, palletBox, truckBoxes } from '../src/geometry.js'
import { Sim } from '../src/physics.js'
import { saltFreight } from '../src/shipment.js'
import { TPS } from '../src/spec.js'
import { wake } from '../src/stock.js'
import { trailerWorld } from '../src/trailerWorld.js'
import { Walker } from '../src/walking.js'

const {centre:z,face}=compactor
const station=fixed=>fixed.filter(b=>b.kind==='compactor')

test('Dock 12 replaces the shutter with a fixed hopper clear of the overhead rack',()=>{
  const world=trailerWorld(), gate=station(world)
  assert.equal(z,75)
  assert.ok(!world.some(b=>b.kind==='door' && b.o.z===z))
  for(const b of gate){
    assert.ok(!b.sprung)
    for(const other of world)if(other!==b)
      assert.ok(!(overlap(b,other)?.depth>1e-6),b.part+' overlaps '+other.kind)
  }
  // A horizontal probe can enter the open throat, but stops at the back wall.
  function probe(x,y,offset=0){
    const tine=obb(new Vector3(face+x,y,z+offset),new Quaternion(),1.07,.04,.1,'blade')
    return gate.find(b=>overlap(tine,b))?.part
  }
  assert.equal(probe(-.55,1.2),undefined)
  assert.equal(probe(-.91,1.2),'press')
  assert.equal(probe(0,.95),'sill')
  assert.equal(probe(0,2.2),'hood')
  for(const side of [-1,1]){
    assert.equal(probe(-.55,1.2,side*.85),'tower')
    assert.equal(probe(.11,1.05,side*1.56),'rail')
  }
})

test('Compactor stops the operator and truck, and supports live cargo inside the lip',()=>{
  const s=new Sim({truck:'4250',spawn:'dock',mass:0,height:.092,snow:false})
  s.o.x=-12.5
  s.o.z=z
  s.com.copy(s.world(s.mass.c))
  const walker=new Walker()
  walker.x=-14
  walker.z=z
  walker.yaw=Math.PI/2
  walker.step(s,new Set(['KeyW']),3)
  assert.ok(walker.x>face+.22 && walker.x<face+.33)

  const x=face-.735
  const load={...saltFreight(s.cfg)[0],x,y:1.02,z,uid:'compactor-test'}
  delete load.lot
  const cargo=palletBox(load)
  s.stock.push(cargo)
  wake(s,cargo)
  const gate=station(s.fixed)
  let peak=0
  for(let i=0;i<2*TPS;i++){
    s.step({drive:.34})
    if(s.contact)for(const h of truckBoxes(s))for(const c of gate)
      peak=Math.max(peak,overlap(h,c)?.depth||0)
  }
  assert.equal(s.contact,'Compactor contact')
  assert.ok(Math.abs(s.speed)<.01)
  assert.ok(peak<.003)
  assert.ok(s.stock.includes(cargo))
  assert.ok(Math.abs(cargo.p.y-.57)<.002)
  assert.ok(Math.abs(cargo.o.x-x)<.002)
})
