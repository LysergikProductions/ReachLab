// Dry, level starts. Run "node qa/acceleration.mjs" to print the comparison.
// Keep the truck physics live. No speed writes, artificial loads or braking.
import {pathToFileURL} from 'node:url'
import {settleStart} from '../src/circuit.js'
import {G, setPhysicsRate, TPS} from '../src/spec.js'
import {openRunway} from './traction-trace.mjs'

export function measureLaunch(truck, mass, drive, acceleration, hz=240, trace) {
  const previous = TPS
  try {
    setPhysicsRate(hz)
    const options = {truck, mass, height:.17, snow:false, charge:100, assist:false}
    if (acceleration) options.acceleration = acceleration
    const s = openRunway(options)
    settleStart(s)
    const z = s.o.z, initial = s.groundSpeed
    const run = {truck, mass, drive, profile:s.cfg.acceleration, hz, at:[], peakG:0, sideG:0}
    if (trace) trace.push([0,0,0,0])
    for (let i=1; i<=12*hz; i++) {
      s.step({drive})
      if (s.contact || s.tip || s.impacts) throw Error('Obstructed lane')
      const t = i/hz, speed = s.groundSpeed*3.6
      if (!(i%hz)) run.at.push(speed)
      run.peakG = Math.max(run.peakG, Math.abs(s.accBody.z)/G)
      run.sideG = Math.max(run.sideG, Math.abs(s.accBody.x)/G)
      if (!run.to10 && speed >= 10) {
        run.to10 = t
        run.meanG = (s.groundSpeed - initial)/t/G
      }
      if (!run.tenMetres && drive*(z-s.o.z) >= 10) run.tenMetres = t
      if (!run.toLimit && speed >= s.limit*3.6-.025) run.toLimit = t
      if (trace && (!(i%(hz/20)) || (run.tenMetres && run.toLimit))) {
        trace.push([t, speed, drive*(z-s.o.z), -drive*s.accBody.z/G].map(v=>+v.toFixed(5)))
      }
      if (run.tenMetres && run.toLimit) {
        run.limit = s.limit*3.6
        return run
      }
    }
    throw Error('Failed to reach 10 m and cruise by 12 seconds')
  } finally { setPhysicsRate(previous) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const truck of ['7500','4250'])
    for (const mass of truck === '7500' ? [0,1134,2041] : [0,1814])
      for (const drive of [1,-1])
        for (const profile of ['hard', undefined, 'soft'])
          console.log(JSON.stringify(measureLaunch(truck,mass,drive,profile),
            (_,v)=>typeof v==='number'?+v.toFixed(5):v))
}
