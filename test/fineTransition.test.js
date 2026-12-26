import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { strokeScale } from '../src/fineControl.js'
import { branch } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { TPS, setPhysicsRate } from '../src/spec.js'
import { driveIndex } from '../src/wheels.js'

const normal = Object.freeze({ drive: .5, lift: .4 })
const fine = Object.freeze({ ...normal, fine: true })
const make = (truck = '7500') => new Sim({ truck, spawn: 'open', mass: 0, height: .25 })
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b)
function hold(s, input, ticks) {
  for (let i = 0; i < ticks; i++) s.step(input)
}

test('Held travel and lift follow the Shift transition at partial lever positions', () => {
  for (const truck of ['7500', '4250', '5500']) {
    const s = make(truck)
    s.cfg.acceleration = 'hard' // Isolate the lever blend from the travel ramp.
    hold(s, normal, TPS / 4) // Let the travel handle reach the requested position.
    for (const input of [fine, normal]) {
      for (let i = 1; i <= Math.ceil(.36 * TPS); i++) {
        s.step(input)
        const amount = s.travelFine
        near(s.liftFine, amount)
        near(s.wheels[driveIndex(s)].target, input.drive * (s.limit + (.55 - s.limit) * amount))
        near(s.liftDemand, input.lift * (1 - .77 * amount))
        if (i === TPS / 6) {
          const progress = input.fine ? amount : 1 - amount
          assert.ok(progress > .97 && progress < .99)
        }
      }
      assert.equal(s.travelFine, input.fine ? 1 : 0)
    }
  }
})

test('Rapid Shift taps stay smooth and agree at matching times across physics rates', t => {
  const original = TPS
  t.after(() => setPhysicsRate(original))
  const reference = []
  for (const hz of [60, 120, 240]) {
    setPhysicsRate(hz)
    const s = make()
    s.step(normal)
    const stride = hz / 60
    for (let frame = 0; frame < 30; frame++) {
      const input = Math.floor(frame / 3) % 2 ? normal : fine // Switch every 50 ms.
      for (let i = 0; i < stride; i++) {
        const prev = s.travelFine
        s.step(input)
        assert.ok(s.travelFine > 0 && s.travelFine < 1)
        assert.ok(Math.abs(s.travelFine - prev) < 13 / hz) // Peak step slope is 34/e.
        near(s.liftFine, s.travelFine)
      }
      if (hz === 60) reference.push(s.travelFine)
      else near(s.travelFine, reference[frame])
    }
  }
})

test('Reversing keeps the blend, while releasing and restarting lift selects its own scale', () => {
  const s = make()
  hold(s, normal, TPS / 4)
  hold(s, fine, TPS / 20)
  const before = s.travelFine
  s.step(Object.freeze({ drive: -.5, lift: -.4, fine: true }))
  assert.ok(s.travelFine > before && s.travelFine < 1)
  near(s.liftFine, s.travelFine)
  assert.equal(s.wheels[driveIndex(s)].brakeMode, 'plug')
  assert.equal(s.liftDemand, 0)

  s.step({ fine: true })
  assert.equal(s.liftFine, null)
  assert.equal(s.wheels[driveIndex(s)].target, 0)
  s.step({ fine: true, lift: .4 })
  assert.equal(s.liftFine, 1)
  assert.ok(s.handle > 0 && s.travelFine > before && s.travelFine < 1)
  hold(s, {}, TPS / 4)
  assert.equal(s.travelFine, null)
})

test('Releasing Shift and travel together returns the lever steadily to neutral without powering', () => {
  for (const drive of [-1, 1]) {
    const s = make()
    const stroke = () => Math.abs(s.handle) * strokeScale(s.travelFine ?? 0)
    hold(s, { drive, fine: true }, TPS / 2)
    near(stroke(), .5)
    for (let i = 0; s.handle && i < TPS / 2; i++) {
      const before = stroke()
      s.step()
      assert.ok(stroke() < before)
      assert.equal(s.wheels[driveIndex(s)].target, 0)
    }
    assert.equal(stroke(), 0)
    assert.equal(s.travelFine, null)
  }
})

test('A fresh command starts at the selected scale and interlocks cancel in-flight transitions', () => {
  for (const cut of [{ brake: true }, { powerLoss: true }]) {
    const s = make()
    s.cfg.acceleration = "hard" // Check the initial lever scale before any travel ramp.
    s.step({ fine: true })
    assert.deepEqual([s.travelFine, s.liftFine], [null, null])
    s.step(fine)
    assert.deepEqual([s.travelFine, s.liftFine], [1, 1])
    near(s.wheels[driveIndex(s)].target, s.handle * .55)
    near(s.liftDemand, fine.lift * .23)
    hold(s, normal, TPS / 20)
    assert.ok(s.travelFine > 0 && s.travelFine < 1)
    s.step(Object.freeze({ ...normal, ...cut }))
    assert.deepEqual([s.travelFine, s.liftFine], [null, null])
    assert.equal(s.liftDemand, 0)
    assert.equal(s.wheels[driveIndex(s)].target, 0)
  }
})

test('Forecast and worker copies resume both transitions mid-stroke', () => {
  const live = make()
  hold(live, { drive: .5 }, TPS / 4)
  hold(live, fine, TPS / 20)
  hold(live, normal, TPS / 20)
  assert.notEqual(live.travelFine, live.liftFine)
  const copies = [branch(live), restore(structuredClone(snapshot(live)))]
  for (const u of [fine, normal]) {
    for (const s of [live, ...copies]) hold(s, u, TPS / 20)
    for (const copy of copies) {
      assert.equal(copy.travelFine, live.travelFine)
      assert.equal(copy.liftFine, live.liftFine)
      assert.equal(copy.h, live.h)
      assert.equal(copy.speed, live.speed)
    }
  }
})
