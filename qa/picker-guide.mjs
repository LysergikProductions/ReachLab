// Run with node qa/picker-guide.mjs. Use the ordinary floor pallet and
// drive input. Once a trial starts, only the operator controls can move it.
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { setPhysicsRate } from '../src/spec.js'
import { palletBox, inPocket } from '../src/geometry.js'

let passed=0
function pickup(hz, offset, width, mass, pedal, speed, yaw){
  setPhysicsRate(hz)
  const s=new Sim({truck:'5500',kind:'cartons',spawn:'pick',mass,height:.083,runnerWidth:width/1000})
  const p=s.stock.pop().p
  p.x+=offset/1000
  p.yaw+=yaw*Math.PI/180
  const start=p.z
  s.stock.push(palletBox(p))
  s.releaseHeld=pedal
  for(let i=0;i<hz*.5;i++)s.step()
  for(let i=0;i<hz*7;i++){
    s.step({drive:speed})
    if(s.palletGripped || inPocket(s,p).dz<.035 || start-p.z>.32)break
  }
  for(let i=0;i<hz*.45;i++)s.step({brake:true})
  s.releaseHeld=false
  for(let i=0;i<hz*.42;i++)s.step()
  assert.ok(s.palletGripped && s.gripN>0 && s.gripUID===(p.uid??p.id),
    JSON.stringify({hz,offset,width,mass,pedal,speed,yaw,position:inPocket(s,p)}))
  passed++
}

for(const hz of [60,120,240]){
  for(const width of [94,110])for(const offset of [30,40,50,60]){
    pickup(hz,offset,width,29,true,.12,0)
    pickup(hz,offset,width,850,false,.12,0)
  }
  for(const offset of [-44,-36,36,44])for(const yaw of [-.75,0,.75]){
    for(const speed of [.10,.18])pickup(hz,offset,94,29,true,speed,yaw)
  }
  console.log(hz+' Hz complete, '+passed+' pickups verified so far')
}
