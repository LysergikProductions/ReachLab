import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { face, forkRot } from '../src/inertia.js'
import { inPocket, manifold, obb, overlap, palletBox, truckBoxes } from '../src/geometry.js'
import { settleStart } from '../src/circuit.js'
import { parkBody, installBodies, packBodies, unpackBodies } from '../src/parkedBody.js'
import { TPS, setPhysicsRate } from '../src/spec.js'

const near=(x,y,e=1e-7)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y)

test('5500 • the guide mouths follow the rolled lips, including on a parked truck',()=>{
  const s=new Sim({truck:'5500',spawn:'open'})
  s.q.setFromAxisAngle(new Vector3(0,1,0),.79)
  const rot=forkRot(s), q=s.q.clone().multiply(rot)
  const guides=boxes=>boxes.filter(b=>b.guideSide)
  const active=guides(truckBoxes(s))
  installBodies(s,[parkBody({id:'P-03',sim:s})],[])
  const [copy]=unpackBodies(structuredClone(packBodies(s)))
  installBodies({},[copy],[])
  const parked=guides(copy.boxes)
  assert.equal(active.length,2)
  assert.equal(parked.length,2)
  for(const guide of [...active,...parked]){
    const side=guide.guideSide
    const runner=(x,z)=>{
      const pos=face(s).add(new Vector3(side*x,-.022,-z-.6).applyQuaternion(rot))
      return obb(s.world(pos),q,.094,.1,1.2,'wood')
    }
    // The outer corner of this stringer is at 89 mm. At the old
    // rectangular tip it still has about 39 mm of forward clearance.
    const touch=.042+.047+.246-.102+Math.SQRT2*.0048
    for(const z of [.278,touch+.0003])assert.equal(overlap(guide,runner(.042,z)),null)
    const wood=runner(.042,touch-.0005)
    const hit=overlap(guide,wood)
    near(hit.n.dot(guide.e[0]),side*Math.SQRT1_2)
    near(hit.n.dot(guide.e[2]),Math.SQRT1_2)
    near(hit.depth,.0005*Math.SQRT1_2)
    near(overlap(wood,guide).n.dot(hit.n),-1)
    assert.ok(manifold(guide,wood,hit).length)
    assert.equal(overlap(guide,runner(0,0)),null)
    // The straight wall guides along the throat, and the flat toe
    // still stops wood that misses the tapered entrance.
    near(overlap(guide,runner(.0236,.216)).n.dot(guide.e[0]),side)
    near(overlap(guide,runner(.100,.278)).n.dot(guide.e[2]),1)
  }
})

for(const hz of [60,120,240])test('5500 • both guides feed an offset bare pallet at '+hz+' Hz',t=>{
  const original=TPS
  t.after(()=>setPhysicsRate(original))
  setPhysicsRate(hz)
  for(const offset of [-.042,.042])for(const pedal of [false,true]){
    const s=new Sim({truck:'5500',spawn:'pick',kind:'cartons',runnerWidth:.094,mass:29})
    const old=s.stock.pop().p
    const b=palletBox({...old,x:old.x+offset,yaw:0}), p=b.p
    s.stock.push(b)
    settleStart(s)
    const run=(seconds,input={drive:1,fine:true})=>{
      for(let i=0;i<Math.round(seconds*hz);i++)s.step(input)
    }
    s.releaseHeld=pedal
    run(1.725)
    near(p.z,old.z,.0001)
    run(.070)
    run(.395)
    const r=inPocket(s,p)
    assert.ok(Math.abs(r.dx)<Math.abs(offset) && r.dz<.16)
    if(!pedal)assert.ok(s.entryN>0)
    run(.51)
    s.releaseHeld=true
    run(.4,{brake:true})
    if(!pedal){
      run(.4)
      run(.6,{brake:true})
    }
    assert.ok(!s.palletGripped)
    s.releaseHeld=false
    run(.3,{brake:true})
    assert.ok(s.palletGripped && s.gripN>0)
    assert.equal(s.gripUID,p.uid??p.id)
    near(inPocket(s,p).dz,0,.015)
  }
})
