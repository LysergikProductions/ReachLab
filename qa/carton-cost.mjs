// Node CPU timings only. Run outside the test runner to avoid CPU contention.
// Compare identical cargo mass and inertia with and without the carton check.
import {Sim} from '../src/physics.js'
import {DT, TPS, setPhysicsRate} from '../src/spec.js'
import {caseStock,orderLines} from '../src/picker.js'
import {placeCase} from '../src/casePacking.js'
import {weighCases} from '../src/caseMass.js'
import {stepSpills} from '../src/caseSpills.js'
import {massProps} from '../src/inertia.js'
import {Quaternion,Vector3} from 'three'
import assert from 'node:assert/strict'
const boxes=orderLines.flatMap(l=>caseStock(l).slice(0,2))
function pack(){
  const stack=[]
  for(const c of boxes)stack.push(placeCase(stack,c))
  return stack
}
const now=()=>performance.now()
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)]
for(let i=0;i<20;i++)pack()
const costs=[]
for(let i=0;i<30;i++){
  const start=now()
  pack()
  costs.push(now()-start)
}
console.log('Median time to place all 12 boxes in sequence (ms)',median(costs).toFixed(3))
for(const hz of [60,120,240]){
  setPhysicsRate(hz)
  function drive(enabled){
    const s=new Sim({spawn:'order'})
    weighCases(s.load,pack())
    s.flex.settle(s.load)
    s.mass=massProps(s)
    s.com=s.world(s.mass.c)
    if(!enabled)delete s.load.cases
    const u={drive:.5}
    const t=now()
    for(let i=0;i<TPS*5;i++)s.step(u)
    assert.equal(s.spills.length,0)
    assert.equal(s.load.mass,185)
    return (now()-t)/(TPS*5)
  }
  const ref=[],live=[]
  drive(false);drive(true)
  for(let j=0;j<6;j++)for(const on of [j%2,1-j%2])(on?live:ref).push(drive(on))
  const s=new Sim({spawn:'order'})
  const drops=()=>pack().map((c,i)=>({...c,x:9+c.x,y:3.4+c.y,z:-10+c.z,
    q:new Quaternion(),v:new Vector3(.27*(i%3-1),0,.1),omega:new Vector3(.07*i,.03,-.09)}))
  const dropMs=[]
  let slept
  for(let n=0;n<4;n++){
    s.spills=drops()
    let steps=0
    const t=now()
    while(steps<8*TPS && s.spills.some(c=>!c.sleeping)){
      stepSpills(s)
      steps++
    }
    dropMs.push((now()-t)/steps)
    slept=steps*DT
  }
  console.log(hz+' TPS · loaded truck ms/tick · fixed cargo '+median(ref).toFixed(4)+
    ' · 12 cases '+median(live).toFixed(4)+' · separate 12-case drop, active solver only '+
    median(dropMs).toFixed(4)+' · '+(slept>=8?'still moving after 8 s':'asleep at '+slept.toFixed(2)+' s'))
}
