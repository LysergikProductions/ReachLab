// Flat open floor, Medium, 6.0 km/h. Start every trial from the same
// moving truck. Report time to the low-speed threshold,
// before the dashboard rounds to 0.0 or the truck reverses.
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { TPS, setPhysicsRate } from '../src/spec.js'
import { stoppedSpeed } from '../src/coast.js'

function run(truck,sign,mass) {
  const s = new Sim({truck,spawn:'open',mass,coast:'medium'})
  s.step()
  const cruise = {drive:sign * 6.012 / (3.6 * s.limit)}
  for(let i=0;i<2.5*TPS;i++) s.step(cruise)
  assert.equal((s.groundSpeed*3.6).toFixed(1),'6.0')
  const cut = branch(s)
  const lower = {drive:sign / s.limit}
  let through = 0, maxDiff = 0
  const stops = [0,.1,.25,.5,1].map(fraction=>{
    const trial = branch(s)
    const input = {drive:-sign*fraction}
    let ticks = 0
    while (sign * trial.speed > stoppedSpeed) {
      trial.step(input)
      assert.ok(++ticks < 12*TPS && !trial.contact && !trial.tip)
      if (!fraction) {
        cut.step(lower)
        if (trial.groundSpeed*3.6 > 3.8)
          maxDiff = Math.max(maxDiff,Math.abs(cut.groundSpeed - trial.groundSpeed)*3.6)
        if (!through && cut.groundSpeed*3.6 <= 3.65) through = ticks/TPS
      }
    }
    return ticks/TPS
  })
  assert.ok(stops.every((v,i)=>!i || v < stops[i-1]))
  assert.ok(through>0 && maxDiff<.01 && Math.abs(cut.groundSpeed*3.6-3.6)<.04)
  console.log(TPS,truck,sign===1?'forks':'truck',mass, ...[s.groundSpeed*3.6,
    maxDiff, through,cut.groundSpeed*3.6,...stops].map(v=>v.toFixed(3)))
}
console.log('TPS model direction kg initial_kmh max_coast_error_above_3.8_kmh roll_to_3.65_s held_kmh neutral_s plug10_s plug25_s plug50_s plug100_s')
for(const hz of [60,120,240]){
  setPhysicsRate(hz)
  for(const truck of ['7500','4250','5500']) for(const sign of [1,-1]){
    run(truck,sign,0)
    if(hz===240 && truck!=='5500') run(truck,sign,1100)
  }
}
