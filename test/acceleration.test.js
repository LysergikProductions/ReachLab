import test from 'node:test'
import assert from 'node:assert/strict'
import {measureLaunch} from '../qa/acceleration.mjs'
import {Sim} from '../src/physics.js'
import {settleStart} from '../src/circuit.js'
import {physicsRates, TPS} from '../src/spec.js'
import {branch} from '../src/forecast.js'
import {restore, snapshot} from '../src/snapshot.js'

function near(actual,expected,tolerance) {
  assert.ok(Math.abs(actual-expected) < tolerance, actual+' vs '+expected)
}

for (const hz of physicsRates) for (const drive of [1,-1]) {
  test('7500 • loaded acceleration agrees with the published curve at '+hz+' TPS, direction '+drive,()=>{
    const r = measureLaunch('7500',1134,drive,undefined,hz)
    assert.equal(r.profile,'medium')
    // Read off the green curve, allowing for line width and grid resolution.
    const observed = [3.38,6.12,8.05,9.49,10.62,11.1]
    observed.forEach((value,i)=>near(r.at[i],value,.26))
    assert.ok(r.sideG<.002 && r.peakG<.11)
    near(r.limit,12.1,.001)
  })
  test('4250 • 10 m from rest matches the stand-up proxy at '+hz+' TPS, direction '+drive,()=>{
    for (const mass of [0,1814]) {
      const r = measureLaunch('4250',mass,drive,undefined,hz)
      near(r.tenMetres,mass?6.1:6,.055)
      assert.ok(r.to10 < r.tenMetres && r.toLimit > r.tenMetres && r.sideG<.002)
      near(r.limit,12.875,.01)
    }
  })
}

for (const truck of ['7500','4250']) {
  test(truck+' • lower acceleration works throughout the run and preserves top speed',()=>{
    const [soft,mid,hard] = ['soft',undefined,'hard'].map(p=>measureLaunch(truck,0,1,p))
    for (const key of ['to10','tenMetres','toLimit']) assert.ok(soft[key]>mid[key] && mid[key]>hard[key])
    assert.ok(soft.peakG<mid.peakG && mid.peakG<hard.peakG)
    assert.equal(soft.limit,hard.limit)
    assert.equal(mid.limit,hard.limit)
    near(mid.meanG, truck==='7500'?.078:.056,.002)
    near(hard.to10, truck==='7500'?1.74:1.89,.025)
    assert.equal(new Sim({truck,acceleration:'invalid'}).cfg.acceleration,'medium')
  })
  test(truck+' • Shift cannot speed up a launch, and the forecast keeps the ramp',()=>{
    const s = new Sim({truck, mass:0, height:.17})
    settleStart(s)
    const fine = branch(s)
    for(let i=0;i<TPS/2;i++){
      s.step({drive:1})
      fine.step({drive:1,fine:true})
      assert.ok(fine.groundSpeed<=s.groundSpeed+.001 && fine.tractionRef<=.55)
    }
    const copy = restore(structuredClone(snapshot(s)))
    for (let i=0;i<TPS/2;i++) {
      s.step({drive:1})
      copy.step({drive:1})
    }
    assert.equal(s.tractionRef,copy.tractionRef)
    assert.equal(s.groundSpeed,copy.groundSpeed)
    s.step({})
    assert.equal(s.tractionRef,null)
  })
}

test('5500 • travel acceleration setting has no effect on the order picker',()=>{
  const load = acceleration=>new Sim({truck:'5500',height:.17,mass:0,acceleration})
  const a=load('soft'), b=load('hard')
  for(let i=0;i<2*TPS;i++){
    a.step({drive:1})
    b.step({drive:1})
    assert.equal(a.speed,b.speed)
  }
  assert.ok(a.speed>0)
})
