import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { drive, finishWheel, setDriveBrake } from '../src/wheels.js'
import { DT, TPS } from '../src/spec.js'
import { openRunway } from '../qa/traction-trace.mjs'

function run(s, ticks, input) {
  for (let i = 0; i < ticks; i++) s.step(input)
  return s
}

test('Spring handoff uses the magnitude of drive shaft speed in either direction', () => {
  const s = new Sim({ deadman: 'standard' })
  const w = s.wheels[drive]
  for (const sign of [-1, 1]) {
    w.tread = sign * (0.801 / 3.6)
    setDriveBrake(s, w, { drive: sign })
    setDriveBrake(s, w, { brake: true })
    assert.equal(w.brakeMode, 'autoPlug')
    w.tread = sign * (0.8 / 3.6)
    setDriveBrake(s, w, { brake: true })
    assert.equal(w.brakeMode, 'locked')
    const before = w.tread
    finishWheel(w, 0, 0)
    assert.equal(w.rpm, 0)
    assert.equal(w.driveForce, 0)
    assert.ok(Math.abs(w.brakeTorque * DT + (w.inertia * before) / w.radius) < 1e-9)
  }
})

test('Standard pedal release first retards the spinning drive, then holds without motor torque', () => {
  for (const sign of [-1, 1]) {
    const s = run(new Sim({ deadman: 'standard' }), 240, { drive: sign })
    const w = s.wheels[drive]
    s.step({ brake: true, drive: -sign })
    assert.equal(w.brakeMode, 'autoPlug')
    assert.ok(w.driveForce * sign < 0 && w.tread * sign > 0)
    assert.equal(w.brakeTorque, 0)
    run(s, 360, { brake: true, drive: -sign })
    assert.equal(w.brakeMode, 'locked')
    assert.equal(w.driveForce, 0)
    assert.equal(w.rpm, 0)
    assert.ok(s.groundSpeed < 0.01)
    run(s, 36, { drive: sign })
    assert.equal(w.brakeMode, 'drive')
    assert.equal(w.brakeTorque, 0)
    assert.ok(w.rpm * sign > 0)
    s.step({})
    assert.equal(w.brakeMode, 'coast')
  }
})

test('Automatic plugging stays rolling on dry concrete with a full pallet until spring engagement', () => {
  for (const sign of [-1, 1]) {
    const s = openRunway({ mass: 2041, deadman: 'standard' })
    s.step() // Establish the loaded travel limit.
    for (let i = 0; i < 12 * TPS && sign * s.speed < s.limit - .01; ++i) s.step({ drive: sign })
    const w = s.wheels[drive]
    assert.ok(s.groundSpeed > 3.3)
    let steps = 0
    while (w.brakeMode !== 'locked') {
      assert.ok(++steps < 960)
      s.step({ brake: true })
      assert.ok(!s.contact && !s.tip)
      if (w.brakeMode === 'autoPlug') {
        assert.ok(w.driveForce * sign < 0)
        assert.ok(Math.abs(w.driveForce * w.tread) <= 15000)
        assert.ok(Math.abs(w.longSlip) < 0.04)
      }
    }
    assert.ok(steps > 480 && s.groundSpeed < 0.25)
    assert.equal(w.rpm, 0)
    assert.equal(w.driveForce, 0)
  }
})

test('Immediate lock stops only the drive wheel, leaving the truck free to slide on low grip', () => {
  for (const sign of [-1, 1]) {
    // Reproduce the high-current launch that spins the shaft past 100 rpm.
    const s = run(new Sim({ mu: 0.15, deadman: 'immediate', acceleration: 'hard' }), 240, { drive: sign })
    const w = s.wheels[drive]
    const spin = w.spin
    const hits = w.brakeHits
    const speed = s.groundSpeed
    assert.ok(Math.abs(w.rpm) > 100)
    s.step({ brake: true, drive: sign })
    assert.equal(w.brakeMode, 'locked')
    assert.equal(w.rpm, 0)
    assert.equal(w.driveForce, 0)
    assert.ok(w.brakeTorque * sign < 0)
    assert.ok(s.groundSpeed > 0.95 * speed && s.groundSpeed < speed)
    assert.ok(w.longSlip * sign < -0.1 && s.wheels[0].rpm * sign > 0)
    run(s, 20, { brake: true })
    assert.equal(w.brakeHits, hits + 1)
    assert.equal(w.spin, spin)
    assert.ok(Math.abs(w.brakeTorque) <= s.cfg.mu * w.normal * w.radius + 1e-6)
    s.step({})
    s.step({ brake: true })
    s.step({})
    assert.equal(w.brakeHits, hits + 2)
  }
})

test('Commanded reversal can spin the drive in the new direction while the chassis is still sliding', () => {
  for (const sign of [-1, 1]) {
    const s = run(new Sim({ mu: 0.15, deadman: 'immediate', acceleration: 'hard' }), 240, { drive: sign })
    const w = s.wheels[drive]
    const opposite = { drive: -sign }
    s.step(opposite)
    assert.equal(w.brakeMode, 'plug')
    assert.ok(w.driveForce * sign < 0)
    run(s, 110, opposite)
    assert.equal(w.brakeMode, 'plug')
    assert.equal(w.brakeTorque, 0)
    assert.ok(s.speed * sign > 0 && w.rpm * sign < 0)
    run(s, 130, opposite)
    assert.equal(w.brakeMode, 'drive')
    assert.ok(s.speed * sign < 0)
  }
})
