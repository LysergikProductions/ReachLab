// Generate a standalone, interactive evidence sheet from this checkout.
import {readFileSync, writeFileSync} from 'node:fs'
import {Sim} from '../src/physics.js'
import {settleStart} from '../src/circuit.js'
import {reachPhaseAmps} from '../src/tractionMeter.js'
import {traces,cruiseAt} from './traction-trace.mjs'
import {setPhysicsRate} from '../src/spec.js'
import assert from 'node:assert/strict'

const series=traces()
const matched=cruiseAt(series.wet.find(x=>x.s===.25).wheel_rpm)
const fields=['s','ground_kmh','drive_kmh','wheel_rpm','motor_est_A','pack_A','pack_V','limit_pct','slip_mps','state','encoder_error_mps']
const rounds=x=>typeof x==='number'?+x.toFixed(4):x
// Same low-speed engineering reference in both directions. The driver
// holds 4.8 km/h by lever here. This is not an OEM service-mode run.
function lowSpeed(sign) {
  setPhysicsRate(240)
  const s=new Sim({truck:'7500',spawn:'open',height:.17,mass:0,charge:80,snow:false,acceleration:'hard'})
  settleStart(s)
  const w=s.wheels[3], idle=reachPhaseAmps(w)
  const v=4.8/3.6
  let u=sign*v/s.limit
  for(let i=0;i<840;i++){
    if(i>500)u+=(sign*v-s.speed)/180
    s.step({drive:u})
  }
  const cruise=reachPhaseAmps(w), speed=sign*s.speed*3.6
  let peak=0
  for(let i=0;i<480 && sign*s.speed>0;i++){
    s.step({drive:-sign})
    peak=Math.max(peak,reachPhaseAmps(w))
  }
  assert.ok(Math.abs(speed-4.8)<.01 && cruise>77 && cruise<83 && peak<=275)
  return {speed,idle,cruise,peak}
}
const calibration=[lowSpeed(1),lowSpeed(-1)]
const payload={fields,matched,calibration,plug:{}}
for(const [surface,run] of Object.entries(series))
  payload[surface]=run.filter((x,i)=>i%2===0).map(x=>fields.map(k=>rounds(x[k])))
// Summarize at physics rate. Include the interpolated final point even
// when the crossing lands between two scheduled graph samples.
for(const [name,sign] of [['forks',1],['power',-1]]) {
  const group=payload.plug[name]={}
  for(const [surface,run] of Object.entries(traces({plug:true,sign}))) {
    const start=run.find(r=>r.s===0), stop=run.at(-1)
    assert.ok(start.ground_kmh>12.8 && Math.abs(start.ground_kmh-run[0].ground_kmh)<.01)
    assert.equal(stop.ground_kmh,0)
    const reverse=run.filter(r=>r.reverse_spin)
    const spin=reverse.length/240
    const stats={start:start.ground_kmh,stop:stop.s,distance:stop.distance_m,spin,
      spinOnset:reverse[0]?.s,rolling:reverse[0]?.ground_kmh,
      lowest:Math.min(...run.map(r=>r.drive_kmh)),peakPack:Math.max(...run.map(r=>r.pack_A))}
    console.log(name,surface,stats)
    const rows=run.filter((r,i)=>i%2===0||r===stop).map(r=>fields.map(k=>rounds(r[k])))
    group[surface]={stats,rows}
  }
}
const out=process.argv[2]||'ReachLab-3.0.3-Traction.html'
writeFileSync(out,readFileSync(new URL('./traction-report.html',import.meta.url),'utf8')
  .replace('/*READINGS*/',()=>JSON.stringify(payload)))
console.log('Matching dry cruise',matched,'Low-speed reference',calibration)
for(const [name,run] of Object.entries(series)){
  const log=run.filter((x,i)=>i===0||x.state!==run[i-1].state||[.1,.25,.75,1.5].includes(x.s))
  console.table(log.map(r=>Object.fromEntries(fields.slice(0,10).map(k=>[k,rounds(r[k])]))))
}
