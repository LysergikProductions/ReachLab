import {cpuUsage,version,platform,arch} from 'node:process'
import {cpus} from 'node:os'
import {runCircuit,summary,cycles,circuitSeconds} from '../src/circuit.js'
const runs=[]
for(const hz of [120,240,60,240,60,120]) runCircuit(hz)
for (const order of cycles) for(const hz of order) runs.push(runCircuit(hz))
const data={version:'2.4.0',test:'Pallet 01',seconds:circuitSeconds,engine:'Node '+version,platform,arch,
 cpu:cpus()[0].model,logical:cpus().length,runs,summary:summary(runs)}
if(process.argv.includes('--json')) console.log(JSON.stringify(data,null,2))
else console.table(data.summary.map(({hz,n,msPerSecond,realtime,state})=>({TPS:hz,trials:n,'ms per sim s':msPerSecond.toFixed(2),'× real time':realtime.toFixed(1),support:state.support,kg:state.mass})))
