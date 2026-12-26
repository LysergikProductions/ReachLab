// Run with node qa/steering-sweep.mjs. Keep the drive input constant so
// the simulator, including the steering rate governor, sets ground speed.
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { keySteeringRate } from '../src/steeringRate.js'
import { DEG, DT, TPS, setPhysicsRate } from '../src/spec.js'

function sweep(truck, mass, drive, sign) {
  const sim = new Sim({truck, mass, spawn:'open', assist:false, snow:false, height:.31})
  const input = {drive, steer:-sign, keySteer:true}
  for (let i=0; i<3*TPS; i++) sim.step(input)
  assert.equal(sim.steer, -sign*sim.spec.steerLimit)
  input.steer = sign
  let entry, exit, speed, lastDegree, centre, firstDegree, recovery, half, leaving
  for (let i=0; i<7*TPS; i++) {
    const before = sign*sim.steer/DEG
    const rate = keySteeringRate(sim)/DEG
    sim.step(input)
    const after = sign*sim.steer/DEG
    assert.ok(!sim.tip && (after>before || (sim.picker && before===0 && after===0)))
    const timeAt = angle => (i + (angle-before)/(after-before))*DT
    if (before < -5 && after >= -5) entry = timeAt(-5)
    if (before < -1 && after >= -1) lastDegree = timeAt(-1)
    if (before < 0 && after >= 0) {
      centre = timeAt(0)
      if (!sim.picker) leaving=centre
      speed = sim.groundSpeed*3.6
    }
    if (before < 1 && after >= 1) firstDegree = timeAt(1)
    if (sim.picker && before===0 && after>0) leaving=i*DT
    // Estimate the time from the first straight tick to each rate threshold.
    if (before >= 0 && (after-before)/DT >= .5*rate) half ??= (i+.5)*DT
    if (before >= 0 && (after-before)/DT >= .99*rate) recovery ??= (i+.5)*DT
    if (before < 5 && after >= 5) exit = timeAt(5)
    if (sign*sim.steer === sim.spec.steerLimit) {
      assert.ok(speed>0 && exit>entry && recovery>firstDegree && centre>lastDegree && half>leaving)
      if (sim.picker) assert.ok(leaving>centre)
      else assert.equal(leaving,centre)
      return {truck, kg:mass, drive, sign, centreKmh:speed.toFixed(2),
        in1Ms:Math.round(1000*(centre-lastDegree)), out1Ms:Math.round(1000*(firstDegree-centre)),
        straightMs:Math.round(1000*(leaving-centre)), to50Ms:Math.round(1000*(half-centre)),
        to99Ms:Math.round(1000*(recovery-centre)),
        through10DegMs:Math.round(1000*(exit-entry)), lockToLockS:((i+1)*DT).toFixed(3)}
    }
  }
  assert.fail('Did not reach opposite lock')
}

setPhysicsRate(240)
const results = []
for (const [model, kg] of [['7500',0],['7500',1361],['5500',0]]) {
  for (const drive of [-.4,.4]) for (const sign of [-1,1])
    results.push(sweep(model, kg, drive, sign))
}
console.table(results)
