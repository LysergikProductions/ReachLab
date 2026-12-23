// Exercise the keyboard travel sequence using live contact and tyre rows.
// Run with node qa/picker-drag.mjs from the source root.
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {setPhysicsRate,TPS} from '../src/spec.js'

for(const rate of [60,120,240]){
  setPhysicsRate(rate)
  const s=new Sim({truck:'5500',spawn:'pick',mass:29,kind:'cartons'})
  const p=s.stock.at(-1).p,z=p.z
  const mm=x=>Math.round(1000*x)
  function run(seconds,u={}){
    for(let j=0;j<Math.round(seconds*TPS);j++)s.step(u)
  }
  function show(phase){
    console.log(rate+' TPS',phase,'pallet travel',mm(z-p.z)+' mm','gap',mm(s.jawLeft+s.jawRight)+' mm',
      'pedal',Math.round(100*s.releaseTravel)+'%',s.palletGripped?'gripping':'free','axial force',Math.round(s.dragN)+' N')
  }
  run(.65)
  run(2.7,{drive:1,fine:true})
  show('pushing')
  assert.ok(z-p.z>.3 && !s.palletGripped && s.dragN<0)
  run(.8,{brake:true})
  show('stopped')
  const pushed=p.z
  s.releaseHeld=true
  run(.23)
  run(.45,{drive:1,fine:true})
  run(.8,{brake:true})
  show('entered')
  assert.ok(Math.abs(p.z-pushed)<.001 && s.clampZ<.025 && !s.palletGripped)
  s.releaseHeld=false
  run(.35)
  show('seated')
  assert.ok(s.palletGripped && s.releaseTravel===0)
  run(1.5,{drive:-1,fine:true})
  show('dragging')
  assert.ok(p.z-pushed>.5 && s.palletGripped && s.dragN>0)
  run(.95,{brake:true})
  const stop=p.z
  s.releaseHeld=true
  run(.26)
  run(2.9,{drive:-1,fine:true})
  show('withdrawn')
  assert.ok(Math.abs(p.z-stop)<.001 && !s.palletGripped && s.releaseTravel===1)
  s.releaseHeld=false
  run(.45)
  show('reset')
  assert.equal(mm(s.jawLeft+s.jawRight),24)
}
