import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { face } from '../src/inertia.js'
import { DT, physicsRates, setPhysicsRate, truck as T } from '../src/spec.js'
import { pumpVoice, hydraulicSound } from '../src/sound.js'
import { snapshot, restore } from '../src/snapshot.js'

const near = (a,b,tol) => assert.ok(Math.abs(a - b) <= tol, a + ' vs ' + b + ' ± ' + tol)
const run = (s, sec, input = {}) => {
  for (let i = 0; i < Math.round(sec / DT); ++i) s.step(input)
}
const testAtAllRates = (title, check) => test(title, () => {
  try {
    for (const hz of physicsRates) {
      setPhysicsRate(hz)
      check(hz)
    }
  } finally {
    setPhysicsRate(240)
  }
})

testAtAllRates('Minimum lift clicks meter distinct strokes and a held command continues after release', () => {
  const s = new Sim({mass:0, height:0.34})
  run(s, 1 / 15, {lift:1})
  const released = s.h
  run(s, 0.1)
  const first = s.h - 0.34
  near(first, 0.0018, 0.0001)
  assert.ok(s.h > released && s.liftFlow === 0)
  // Less time for pressure to settle between clicks.
  run(s, 1 / 15, {lift:1})
  run(s, 0.1)
  assert.ok(s.h - 0.34 - first > first)
  run(s, 0.7)
  run(s, 0.55, {lift:1})
  const top = s.h
  let i = 0
  while (s.liftFlow && i < 1 / DT) { s.step(); ++i }
  near(i * DT, 0.32, 0.02)
  assert.ok(s.h > top + 0.1 && s.liftFlow === 0)
  run(s, 0.1, {lift:1, brake:true})
  assert.equal(s.spool,0)
  assert.equal(s.priming,0)
})

testAtAllRates('A loaded transfer changes pump pitch while preserving separate flow and pulse rates', () => {
  for (const mass of [0,1650]) {
    const s = new Sim({mass, height:1.28, charge:40})
    let duration = 0, before = 0, after = 0
    const maxima = []
    let last = 0, rising = true
    for (let i=0; i < Math.round(5 / DT); ++i) {
      s.step({lift:1})
      const v = pumpVoice(s, mass, hydraulicSound(s).flow)
      if (s.transferring) {
        duration += DT
        near(s.h,T.free,1e-10)
        assert.equal(s.act.h,0)
        assert.ok(s.stageFlow > 0)
      }
      if (s.h > 1.55 && s.h < 1.88) {
        near(v.hz,463,6)
        before = s.liftFlow
      }
      if (s.h > 2.4) {
        near(v.hz,mass ? 400 : 463,6)
        after = s.liftFlow
        if (v.level < last && rising) maxima.push(s.clock)
        rising = v.level > last
        last = v.level
      }
    }
    assert.ok(before > 0.4)
    near(before,after,1e-10)
    assert.equal(s.mastHits,1)
    assert.ok(duration >= 0.14 && duration <= 0.18)
    if (mass) {
      assert.ok(maxima.length >= 3)
      near(maxima[2] - maxima[1],0.47,DT)
    }
  }
})

testAtAllRates('Sway moves real mast and face coordinates, decays, survives restore and scales with mast length', () => {
  function brakePeak(s) {
    run(s,2,{drive:1})
    let peak = 0
    for (let i=0; i < Math.round(0.5 / DT); ++i) {
      s.step({brake:true})
      peak = Math.max(peak,Math.abs(s.mastDZ))
      if (!s.dock) {
        near(face(s).z,s.mastDZ - T.head,1e-10)
        near(s.mass.parts.find(p=>p.name==='Inner mast').pos.z, s.mastDZ - 0.932, 1e-10)
      }
    }
    return peak
  }
  const s = new Sim({height:T.lift,mass:1100})
  const peak = brakePeak(s)
  near(peak,0.039,0.002)
  const copy = restore(structuredClone(snapshot(s)))
  run(copy,0.5,{brake:true})
  run(s,0.5,{brake:true})
  assert.equal(copy.mastDZ,s.mastDZ)
  assert.equal(copy.line.margin,s.line.margin)
  run(s,4,{brake:true})
  assert.ok(Math.abs(s.mastDZ) < 0.001)
  assert.ok(!s.tip && s.load?.mass === 1100)
  assert.ok(brakePeak(new Sim({height:T.lift,mass:0})) < peak * 0.62)
  assert.ok(brakePeak(new Sim({height:5,mass:1100})) < peak * 0.33)
  assert.equal(brakePeak(new Sim({height:0.34,mass:1100})),0)
  const dockPeak = brakePeak(new Sim({truck:'4250',height:4.3,mass:1100}))
  assert.ok(dockPeak > .0005 && dockPeak < peak)
})
