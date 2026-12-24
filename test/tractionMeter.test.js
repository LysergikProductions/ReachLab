import test from 'node:test'
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {csv, runSample} from '../src/telemetry.js'
import {reachMotorAmps,reachPhaseAmps} from '../src/tractionMeter.js'
import {cruiseAt, traces} from '../qa/traction-trace.mjs'

test('7500 motor-current estimate, rolling error and control state are independent of pack current in CSV',()=>{
  for (const truck of ['7500','4250','5500']) {
    const s = new Sim({spawn:'open',mass:0,truck,mu:.25})
    const u = {drive:1}
    for(let i=0;i<90;i++)s.step(u)
    const [keys,values] = csv([runSample(s,u)]).trimEnd().split('\r\n').map(row=>row.split(','))
    assert.equal(keys.length,values.length)
    const val = key=>values[keys.indexOf(key)]
    if (truck === '7500') {
      const w = s.wheels[3]
      assert.equal(val('traction_state'),w.tractionState)
      assert.equal(+val('traction_limit_pct'),+(100*w.tractionScale).toFixed(6))
      assert.equal(+val('motor_est_A'),+reachPhaseAmps(w).toFixed(6))
      assert.equal(+val('motor_iq_est_A'),+reachMotorAmps(w.driveForce).toFixed(6))
      assert.equal(+val('encoder_error_mps'),+w.encoderError.toFixed(6))
      assert.equal(+val('pack_A'),+s.pack.amps.toFixed(6))
      assert.notEqual(val('pack_A'),val('motor_est_A'))
    } else assert.ok(values.slice(-7).every(value=>value===''))
  }
})

test('A sharp current drop occurs without slip on dry concrete, and wet slip precedes a current drop',()=>{
  const {dry,wet}=traces()
  const at=(run,t)=>run.find(x=>x.s>=t)
  const first=wet.find(x=>x.slip_mps>.12)
  assert.ok(first && first.motor_est_A > 0.95 * at(dry,first.s).motor_est_A)
  assert.ok(dry.every(x=>Math.abs(x.slip_mps)<.07 && x.state==='normal'))
  assert.ok(at(dry,2).motor_est_A < .4*at(dry,.3).motor_est_A)
  assert.ok(at(dry,2).pack_V > at(dry,.6).pack_V)
  const spinning=at(wet,.25), cruise=cruiseAt(spinning.wheel_rpm)
  assert.ok(Math.abs(spinning.wheel_rpm-cruise.wheel_rpm)<.05)
  assert.ok(spinning.slip_mps>1 && Math.abs(cruise.slip_mps)<.07)
  assert.ok(spinning.motor_est_A>2*cruise.motor_est_A && spinning.motor_iq_est_A>3*cruise.motor_iq_est_A)
  assert.ok(wet.some(x=>x.state==='reduce') && wet.some(x=>x.state==='recover'))
  assert.ok(wet.at(-1).limit_pct===100 && Math.abs(wet.at(-1).slip_mps)<.07)
})
