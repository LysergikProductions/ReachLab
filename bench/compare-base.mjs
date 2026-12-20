// Optional. Supply a clean, dependency-installed 2.3.0 source folder.
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {cpus} from 'node:os'
import {Sim} from '../src/physics.js'
import {circuitConfig,settleStart,finishCircuit,cueAt,median,circuitSeconds} from '../src/circuit.js'
import {setPhysicsRate} from '../src/spec.js'
const {Sim:Base}=await import(pathToFileURL(resolve(process.argv[2],'src/physics.js')).href)
setPhysicsRate(240)
const sequence=Array.from({length:circuitSeconds*240},(_,n)=>cueAt(n,240)[2])
function run(Model){
  const sim=new Model(circuitConfig())
  settleStart(sim)
  const t=performance.now()
  for(let i=0;i<sequence.length;i++)sim.step(sequence[i])
  const ms=performance.now()-t
  return {ms,msPerSecond:ms/circuitSeconds,state:finishCircuit(sim)}
}
for(let i=0;i<3;i++){run(Base);run(Sim)}
const old=[],current=[]
for(let i=0;i<8;i++){
  if(i%2)current.push(run(Sim))
  old.push(run(Base))
  if(!(i%2))current.push(run(Sim))
}
const meanTime=a=>median(a.map(r=>r.msPerSecond))
console.log(JSON.stringify({cpu:cpus()[0].model,node:process.version,hz:240,
  baseMedian:meanTime(old),newMedian:meanTime(current),base:old,new:current},null,2))
