import { Sim } from '../src/physics.js'
import { DEG, setPhysicsRate } from '../src/spec.js'
const results=[]
for(const hz of [60,120,240]){
 setPhysicsRate(hz)
 for (const drive of [1,-1]) for(const angle of [0,7.99,8,8.01,21,24.99,25,25.01,35,39.99,40,40.01,65,85,87]) {
 // Reach the straight-line cap before the end of the open test area.
 const s=new Sim({truck:'4250',height:.17,spawn:'open',mass:0,assist:false,acceleration:'hard'})
 s.steer=angle*DEG
 for(let i=0;i<hz*1.6;i++) s.step({})
 for(let i=0;i<hz*3.6;i++) s.step({drive})
 const km=v=>(v*3.6).toFixed(3)
 results.push([hz,drive,angle,km(s.limit),km(s.groundSpeed),km(s.speed),km(s.wheels[0].tread),km(s.wheels[1].tread),s.tip?'tip':'ok'])
 }
}
console.log('Hz dir angle-deg cap ground longitudinal FL-tread FR-tread state')
for(const row of results)console.log(row.join(' '))
