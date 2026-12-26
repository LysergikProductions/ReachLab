// Run with node qa/traction-trace.mjs. Set HZ, KG, DIR or AT to vary
// physics rate, starting payload, travel direction or time to the patch.
// MODE=plug applies full opposite travel after the 5 s run-up.
// Reproduce the 3.0.3 report with the historical Hard acceleration map
// so the patch entry speed and the matched-rpm control remain comparable.
import {Sim} from '../src/physics.js'
import {settleStart} from '../src/circuit.js'
import {branch} from '../src/forecast.js'
import {setPhysicsRate, positions} from '../src/spec.js'
import {reachMotorAmps,reachPhaseAmps} from '../src/tractionMeter.js'
import {pathToFileURL} from 'node:url'

// Leave room in both directions to reach cruise with a rated load and
// complete a full stop before encountering a wall.
export function openRunway(options) {
  const initialZ=positions.open[1]
  try {
    positions.open[1]=25
    return new Sim({...options,spawn:'open'})
  } finally { positions.open[1]=initialZ }
}

export function traces({hz=240, mass=0, sign=1, plug=false, at=plug?5:.9}={}) {
  setPhysicsRate(hz)
  const truck=openRunway({truck:'7500',height:.17,mass,charge:80,snow:false,mu:.68,acceleration:'hard'})
  settleStart(truck)
  const input={drive:sign}
  const command=plug ? {drive:-sign} : input
  const step=(s,cmd)=>{
    s.step(cmd)
    if(plug && (s.contact || s.tip)) throw Error('Obstructed plugging test')
  }
  function reading(s,t) {
    const w=s.wheels[3]
    // True speeds, slip and charge are recorded for the experiment only.
    return {s:t, ground_kmh:sign*s.speed*3.6,drive_kmh:sign*w.tread*3.6,wheel_rpm:sign*w.rpm,
      motor_est_A:reachPhaseAmps(w),motor_iq_est_A:sign*reachMotorAmps(w.driveForce),pack_A:s.pack.amps,pack_V:s.pack.volts,
      limit_pct:w.tractionScale*100,slip_mps:sign*w.longSlip,encoder_error_mps:sign*w.encoderError,
      state:w.tractionState,motor_load_est_N:sign*w.roadForce,drive_force_N:sign*w.driveForce,
      torque_Nm:sign*w.driveForce*w.radius,
      ...(plug ? {distance_m:t>0?Math.hypot(s.o.x-truck.o.x,s.o.z-truck.o.z):0,
        reverse_spin:s.pack.plugSlip} : {})}
  }
  const history=[]
  const onset=Math.round(at*hz)
  for(let i=1;i<=onset;i++) {
    step(truck,input)
    if(i>=onset-.4*hz) history.push(reading(truck,(i-onset)/hz))
  }
  if(plug && !(history.at(-1).ground_kmh>0)) throw Error('Truck did not reach travel speed')
  const result={}
  for(const surface of ['dry','wet','slick']) {
    const s=branch(truck)
    const w=s.wheels[3]
    const rows=result[surface]=history.slice()
    for(let i=0;i<(plug?12:5)*hz;i++) {
      // Wet the drive tread for the first 600 ms. Then let the existing
      // wet-tire model wipe it dry. The slick comparison uses a sustained
      // reduction in concrete grip, followed by a clean exit at 2.5 s.
      if(surface==='wet' && i/hz<.6) w.wet=1
      if(surface==='slick') s.cfg.mu=i/hz<2.5 ? .18 : .68
      step(s,command)
      const next=reading(s,(i+1)/hz)
      if(plug && next.ground_kmh<=0) {
        // End at the first chassis stop even if the tread reversed earlier.
        const prev=rows.at(-1)
        const fraction=prev.ground_kmh/(prev.ground_kmh-next.ground_kmh)
        for(const [key,v] of Object.entries(next))
          if(typeof v==='number') next[key]=prev[key]+fraction*(v-prev[key])
        next.ground_kmh=0
        rows.push(next)
        break
      }
      rows.push(next)
    }
    if(plug && rows.at(-1).ground_kmh!==0) throw Error('No stop on '+surface)
  }
  return result
}

// Match wheel RPM by changing only the run's commanded speed on dry
// concrete. No tire speed or road force is imposed on the wheel solver.
export function cruiseAt(rpm,{hz=240,mass=0,sign=1}={}) {
  setPhysicsRate(hz)
  const s=new Sim({truck:'7500',spawn:'open',height:.17,mass,charge:80,snow:false,mu:.68,acceleration:'hard'})
  settleStart(s)
  const w=s.wheels[3]
  const desired=rpm*Math.PI*w.radius/30
  let demand=Math.min(1,desired/s.limit)
  for(let i=0;i<5*hz;i++){
    if(i>hz*3) demand=Math.min(1,demand+(desired-sign*w.tread)*1.5/hz)
    s.step({drive:sign*demand})
  }
  return {wheel_rpm:sign*w.rpm,motor_est_A:reachPhaseAmps(w),motor_iq_est_A:sign*reachMotorAmps(w.driveForce),
    pack_A:s.pack.amps,pack_V:s.pack.volts,ground_kmh:sign*s.speed*3.6,
    slip_mps:w.longSlip,state:w.tractionState,demand}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const runs=traces({hz:+process.env.HZ||240,mass:+process.env.KG||0,
    sign:+process.env.DIR||1,plug:process.env.MODE==='plug',at:+process.env.AT||undefined})
  console.log(['surface',...Object.keys(runs.dry[0])].join(','))
  for(const [name,run] of Object.entries(runs))
    console.log(run.map(x=>[name,...Object.values(x)].map(y=>typeof y==='number'?+y.toFixed(6):y).join(',')).join('\n'))
}
