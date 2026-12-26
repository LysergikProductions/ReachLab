import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { physicsRates, setPhysicsRate, TPS } from '../src/spec.js'
import { joint } from '../src/dockSurface.js'
import { empty7 } from '../src/shipment.js'
import { settleStart, finishCircuit } from '../src/circuit.js'
import { dockReplay } from '../src/dockCircuit.js'

test('Dock 07 cab replay drives into the suspended van and backs clear at every fixed rate', t => {
  const prior=TPS
  t.after(()=>setPhysicsRate(prior))
  const results=[]
  for(const hz of physicsRates){
    setPhysicsRate(hz)
    const s=new Sim(dockReplay.config())
    settleStart(s)
    const fleet=new Fleet(s)
    assert.ok(s.dock && !s.load)
    const start=s.o.x
    let deepest=start, maxReaction=0, reverse=false
    for(let tick=0;tick<hz*dockReplay.seconds;tick++){
      fleet.step(dockReplay.cueAt(tick,hz)[2])
      deepest=Math.min(deepest,s.o.x)
      maxReaction=Math.max(maxReaction,s.empty7Bed.truckN)
      reverse ||= s.speed < -1
      assert.ok(Math.abs(s.o.z-empty7.centre)<.04)
      assert.ok(!s.tip && !s.lifted && !s.impacts)
    }
    assert.ok(start>joint.hinge && deepest<empty7.mouth-4.8)
    assert.ok(maxReaction>40000 && reverse && s.empty7Bed.truckN===0)
    assert.ok(s.o.x>joint.hinge+s.spec.head+s.spec.forkLength && s.groundSpeed<.01)
    const state=finishCircuit(s)
    assert.equal(state.mass,0)
    results.push(state)
  }
  for(const r of results)assert.ok(Math.hypot(r.x-results.at(-1).x,r.z-results.at(-1).z)<.1)
})
