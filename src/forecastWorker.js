import { makeTask } from './forecastTask.js'
import { setPhysicsRate, TPS } from './spec.js'
import { runCircuit, summary, cycles } from './circuit.js'
let solve
self.onmessage = ({data}) => {
  // Benchmarks always run in a separate, disposable worker.
  if (data.measure) {
    const runs=[]
    for (const hz of [120,240,60,240,60,120]) {
      self.postMessage({warm:hz})
      runCircuit(hz)
    }
    for(const order of cycles) for(const hz of order) {
      runs.push(runCircuit(hz))
      self.postMessage({count:runs.length,hz,total:cycles.length*3})
    }
    self.postMessage({summary:summary(runs),runs})
    return
  }
  if (!solve || data.hz !== TPS) {
    setPhysicsRate(data.hz)
    solve = makeTask()
  }
  self.postMessage(solve(data))
}
