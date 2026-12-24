// Additional dry-floor checks outside the normal unit suite.
// Use true wheel motion as an independent test oracle only.
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { positions, physicsRates, setPhysicsRate } from '../src/spec.js'
import { settleStart } from '../src/circuit.js'
import { branch } from '../src/forecast.js'

positions.open[1] = 35
const heights = [.17,.25,.34,.49,.59,.8,1.25,2.2,3.325,3.34,3.8,4.2,5.6,6.5,7.645]
const speedPairs = [[0,.34],[1100,.34],[2041,.34],[2041,.17],[2041,6.5]]
for (const mode of ['height','speed']) {
  let count = 0, peakSlip = 0
  const pairs = mode === 'height' ? heights.map(h => [2041,h]) : speedPairs
  const targets = mode === 'height' ? [.45,.85,1.7,2.8,3.3] : [.04,.1,.21,.45,.8]
  for (const hz of physicsRates) {
    setPhysicsRate(hz)
    for (const [mass,height] of pairs) for (const sign of [1,-1]) {
      const s = new Sim({truck:'7500', spawn:'open', mass,height,snow:false,
        ...(mode==='speed' ? {charge:80,coast:'medium'} : {})})
      settleStart(s)
      const pending = targets.filter(x => x < (mode==='height' ? .97 : .95)*s.limit)
      for (let i=1; i<=5*hz; i++) {
        s.step({drive:sign})
        if (i < 5*hz && !(s.speed*sign >= pending[0])) continue
        pending.shift()
        const trial = branch(s), wheel = trial.wheels[3]
        let crossed = 0
        for (let tick = 0; tick < 5*hz; tick++) {
          trial.step({drive:-sign})
          const slip = Math.abs(wheel.longSlip ?? 0)
          assert.ok(!trial.tip && !trial.pack.plugSlip)
          assert.ok(!(wheel.tread*wheel.rolling < 0 &&
            Math.min(Math.abs(wheel.tread),Math.abs(wheel.rolling)) > .025))
          if (trial.pack.plugActive) peakSlip = Math.max(peakSlip,slip)
          if (trial.speed*sign < -.05 && ++crossed >= Math.ceil(.35*hz)) break
        }
        assert.ok(crossed>0,JSON.stringify({mass,height,hz,sign,speed:s.speed}))
        count++
      }
    }
  }
  assert.ok(peakSlip < .07)
  console.log(mode,count,'reversals, peak plug slip',peakSlip.toFixed(4),'m/s')
}
