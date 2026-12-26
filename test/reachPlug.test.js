import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { branch } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { sampleTraction, limitTraction } from '../src/reachTraction.js'
import { reachPhaseAmps } from '../src/tractionMeter.js'
import { physicsRates, setPhysicsRate, TPS } from '../src/spec.js'
import { drive } from '../src/wheels.js'
import { openRunway } from '../qa/traction-trace.mjs'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))

function cruise(sign, mass) {
  const s = openRunway({ truck:'7500', mass, height:mass ? .17 : .34, charge:75, snow:false })
  settleStart(s)
  // Start the plug at cruising speed for both tare and rated payloads.
  for (let i = 0; i < 12 * TPS && sign * s.speed < s.limit - .01; ++i) s.step({drive:sign})
  for (let i = 0; i < TPS / 5; ++i) s.step({drive:sign})
  assert.ok(!s.contact && !s.tip)
  assert.ok(s.speed * sign * 3.6 > 12 && s.limit - s.speed * sign < .01)
  return s
}

for (const hz of physicsRates) {
  test(`7500 · full dry reversals stay rolling through zero at ${hz} TPS, empty and rated`, () => {
    setPhysicsRate(hz)
    for (const sign of [1,-1]) for (const mass of [0,2041]) {
      const s = cruise(sign, mass)
      const w = s.wheels[drive]
      const opposite = {drive:-sign}
      s.step(opposite)
      assert.equal(w.brakeMode, 'plug')
      assert.ok(w.driveForce * sign < 0 && s.pack.amps < 0)
      let peak = Math.abs(w.longSlip)
      for (let i = 1; i < 4 * TPS && s.speed * sign > -.5; ++i) {
        s.step(opposite)
        peak = Math.max(peak, Math.abs(w.longSlip))
        assert.equal(w.tractionState, 'normal')
      }
      assert.ok(peak < .04, `sign ${sign}, ${mass} kg: ${peak} m/s of longitudinal slip`)
      assert.ok(!s.pack.plugHadSlip && w.brakeHits === 0)
      assert.ok(!s.contact && !s.tip)
      assert.ok(w.brakeMode === 'drive' && s.speed * sign <= -.5 && w.tread * sign < 0)
    }
  })
}

test('7500 · disabling height limits retains dry traction through rated power-unit-first acceleration and reversal', () => {
  setPhysicsRate(240)
  const s = new Sim({truck:'7500', spawn:'open', mass:2041, height:.59, limits:false, snow:false})
  settleStart(s)
  const w = s.wheels[drive]
  // Reverse while still accelerating and transferring weight.
  for (const direction of [-1,1]) {
    for (let i = 0; i < 4 * TPS && s.speed * direction < 1.7; ++i) {
      s.step({drive:direction})
      assert.ok(Math.abs(w.longSlip) < .07)
      assert.equal(w.tractionState, 'normal')
    }
    assert.ok(s.speed * direction >= 1.7)
  }
})

test('7500 · wet tread or a rapid turn during an otherwise straight plug can still break grip', () => {
  setPhysicsRate(120)
  for (const sign of [1,-1]) {
    const start = cruise(sign, 0)
    for (const mode of ['wet','turn']) {
      const s = branch(start)
      if (mode === 'wet') for (const tyre of s.wheels) tyre.wet = 1
      const w = s.wheels[drive]
      const sweep = Math.round(.36 * TPS)
      const turn = [s.cfg.tillerRatio * s.spec.steerLimit / sweep]
      let spinTicks = 0
      for (let i = 0; i < TPS; ++i) {
        const elapsed = i - TPS / 8
        const encoder = mode === 'turn' && elapsed >= 0 && elapsed < sweep ? turn : []
        s.step({drive:-sign, encoder})
        if (w.brakeMode === 'plug' && w.rolling * sign > .1 && w.tread * sign < -.1) ++spinTicks
      }
      assert.ok(spinTicks > .1 * TPS && s.pack.plugHadSlip, `${mode}, sign ${sign}`)
      assert.ok(!s.contact && !s.tip)
    }
  }
})

test('7500 · wet plug spins, progressively cuts motor current, regrips and restores torque once', () => {
  for (const hz of physicsRates) {
    setPhysicsRate(hz)
    const s = cruise(1, 0)
    for (const tyre of s.wheels) tyre.wet = 1
    const w = s.wheels[drive]
    const states = []
    let spin = 0, cut = 0, first = 0, last = 0
    for (let i = 0; i < 12 * TPS; ++i) {
      s.step({drive:-1})
      if (states.at(-1) !== w.tractionState) states.push(w.tractionState)
      if (w.tractionState === 'spin') {
        assert.equal(w.tractionScale, 1)
        if (s.pack.plugSlip) ++spin
      }
      if (w.tractionState === 'reduce') {
        const amps = reachPhaseAmps(w)
        if (!cut) first = amps
        ++cut
        last = amps
      }
      if (w.tractionState === 'recover') assert.ok(Math.abs(w.longSlip) < .07)
      if (i >= 6 * TPS && s.speed < -3.5) break
    }
    assert.deepEqual(states, ['normal','spin','reduce','recover','normal'])
    assert.ok(spin > .12 * TPS && cut > .35 * TPS)
    assert.ok(first > 200 && last < .7 * first)
    assert.ok(w.tractionScale === 1 && s.speed < -3.5)
  }
})

test('7500 · Hard launch on a slick floor regains rolling contact without repeated spin, then accepts dry grip', () => {
  setPhysicsRate(120)
  const s = new Sim({truck:'7500', spawn:'open', mass:0, mu:.15, acceleration:'hard'})
  settleStart(s)
  const w = s.wheels[drive]
  let peak = 0
  for (let i = 0; i < 4 * TPS; ++i) {
    s.step({drive:1})
    peak = Math.max(peak, Math.abs(w.longSlip))
    if (i >= 2 * TPS) {
      assert.ok(Math.abs(w.longSlip) < .07)
      assert.ok(w.tractionState === 'recover' && w.tractionScale < .4)
    }
  }
  assert.ok(peak > 2)
  s.cfg.mu = .68
  // Recover progressively as the shaft follows acceleration on dry
  // concrete. Full authority returns by the time cruise settles.
  for (let i = 0; i < 3 * TPS; ++i) {
    s.step({drive:1})
    assert.ok(Math.abs(w.longSlip) < .07)
    if (i === TPS) assert.ok(w.tractionScale > .4 && w.tractionScale < 1)
  }
  assert.ok(s.speed > 3.5)
  assert.ok(w.tractionScale === 1 && w.tractionState === 'normal')
})

test('7500 · Medium launch detects sustained encoder disagreement even at low acceleration', () => {
  setPhysicsRate(120)
  for (const sign of [1,-1]) {
    const s = openRunway({truck:'7500', mass:0, mu:.15, acceleration:'medium'})
    settleStart(s)
    const w = s.wheels[drive], states = []
    let peak = 0
    for (let i=0; i<5*TPS; ++i) {
      s.step({drive:sign})
      if (states.at(-1) !== w.tractionState) states.push(w.tractionState)
      peak = Math.max(peak, sign * w.encoderError)
      if (i >= 3*TPS) {
        assert.ok(Math.abs(w.longSlip) < .07)
        assert.ok(w.tractionScale < 1)
      }
    }
    assert.ok(peak > .12)
    assert.deepEqual(states, ['normal','spin','reduce','recover'])
    s.cfg.mu = .68
    // Motor authority may return slightly after the truck reaches cruise.
    for (let i=0; i<5*TPS && (sign * s.speed < 3.5 || w.tractionState !== 'normal'); ++i) {
      s.step({drive:sign})
      assert.ok(Math.abs(w.longSlip) < .07)
      assert.ok(!s.contact && !s.tip)
    }
    assert.ok(sign * s.speed >= 3.5 && w.tractionScale === 1 && w.tractionState === 'normal')
  }
})

test('7500 · snapshots preserve current reduction, brake and lever release cancel it independently', () => {
  setPhysicsRate(120)
  const s = cruise(1, 0)
  for (const tyre of s.wheels) tyre.wet = 1
  for (let i = 0; i < .9 * TPS; ++i) s.step({drive:-1})
  const w = s.wheels[drive]
  assert.ok(w.tractionState === 'reduce' && w.tractionScale < 1)
  for (const [cmd, mode] of [[{}, 'coast'], [{brake:true}, 'autoPlug'], [{powerLoss:true}, 'locked']]) {
    const b = branch(s)
    b.step(cmd)
    assert.equal(b.wheels[drive].brakeMode, mode)
    assert.equal(b.wheels[drive].tractionState, 'normal')
    assert.equal(b.wheels[drive].tractionScale, 1)
  }
  const restored = restore(structuredClone(snapshot(s)))
  for (let i = 0; i < TPS; ++i) {
    s.step({drive:-1})
    restored.step({drive:-1})
  }
  assert.equal(w.tractionState, 'recover')
  assert.deepEqual(restored.wheels[drive], w)
})

test('7500 · motor observer runs on encoder, current and payload readings alone', () => {
  const s = new Sim({truck:'7500', mass:0})
  // Deliberately make every contact and chassis speed source unreadable.
  for (const wheel of s.wheels) {
    for (const key of ['normal','rolling','tread','longSlip','slip','wet','mu']) {
      Object.defineProperty(wheel, key, {get() { throw new Error('Used ' + key) }})
    }
  }
  const w = s.wheels[drive]
  w.brakeMode = 'drive'
  w.driveForce = 6000
  for (let i=1; i<=TPS/4; ++i) {
    w.rpm = (i / TPS) * 9 * 30 / (Math.PI * w.radius)
    sampleTraction({spec:s.spec, wheels:s.wheels, netKg:0}, w)
    w.maxP = 7400 / TPS
    limitTraction(w, 1)
  }
  assert.equal(w.tractionState, 'reduce')
  assert.ok(w.roadForce > 4000 && w.roadForce < 4200)
  assert.ok(w.tractionScale < 1)
})
