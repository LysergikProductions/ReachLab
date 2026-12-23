// Release at indicated 6.0 km/h on the open floor, then sample both the
// built-in coast meter and the first 0.0 km/h ground speed indication.
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {TPS,setPhysicsRate} from '../src/spec.js'
import {stoppedSpeed} from '../src/coast.js'

function trial(sign,mode,mass=0) {
  const s=new Sim({truck:'7500',mass,spawn:'open',coast:mode==='free'?'long':mode})
  const drive=sign*(mass?6.017/12.1:6.012/12.9)
  for(let i=0;i<Math.round(2.5*TPS);i++)s.step({drive})
  assert.equal((s.groundSpeed*3.6).toFixed(1),'6.0')
  if(mode==='free'){
    // Diagnostic comparison only. Keep the wheel solver, rolling
    // resistance and final hold. Omit motor drag during neutral travel.
    const rows=s.wheelRows
    s.wheelRows=function(i,...args){
      const r=rows.call(this,i,...args)
      const w=this.wheels[i]
      if(w.powered && Math.abs(w.rolling)>stoppedSpeed)w.maxP=0
      return r
    }
  }
  const start=s.clock
  do s.step()
  while(s.groundSpeed*3.6>=.05 && s.clock-start<18)
  const r=s.coastMeter.run, zero=s.clock-start
  assert.ok(!r.active && !r.partial && s.groundSpeed*3.6<.05)
  console.log(TPS,sign===1?'forks':'truck',mass,mode,
    ...[r.speed*3.6,r.elapsed,zero,r.distance].map(x=>x.toFixed(3)))
  return zero
}
console.log('TPS direction load_kg profile release_kmh meter_s zero_display_s distance_m')
for(const hz of [60,120,240]){
  setPhysicsRate(hz)
  for(const sign of [1,-1]){
    const short=trial(sign,'short'),medium=trial(sign,'medium')
    const long=trial(sign,'long'),free=trial(sign,'free')
    assert.ok(short>1.9 && short<2.2)
    assert.ok(medium>=5.6 && medium<=6.1)
    assert.ok(long>medium && long/free>.85 && long/free<.97)
    if(hz===240)for(const mass of [1100,2041])trial(sign,'medium',mass)
  }
}
