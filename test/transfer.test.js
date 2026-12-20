import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, truck as T } from '../src/spec.js'
import { mastExtension } from '../src/mast.js'
import { Predictor } from '../src/forecast.js'
import { drive } from '../src/wheels.js'
import { hydraulicSound } from '../src/sound.js'
import { sample, csv } from '../src/telemetry.js'
import { truckBoxes } from '../src/geometry.js'
const run = (s, ticks, u) => {
  for (let i = 0; i < ticks; i++) s.step(u)
  return s
}
const close = (x, y, e = 1e-8) => assert.ok(Math.abs(x - y) < e, `${x} != ${y}`)

test('Loaded handoff in both directions holds the heel, moves real rails and changes flex and support reactions', () => {
  for (const lift of [-1, 1]) {
    const s = new Sim({ height: lift === 1 ? 1.8 : 2.37, mass: 1100 })
    let count = 0,
      minimum = Infinity,
      maximum = -Infinity,
      minFlex = Infinity,
      maxFlex = 0
    const inner = () => s.mass.parts.find((p) => p.name === 'Inner mast').pos.y
    const hull = () => truckBoxes(s).filter((b) => b.kind === 'mast')[1].o
    for (let i = 0; i < 355; i++) {
      const last = mastExtension(s)
      s.step({ lift })
      assert.ok(Math.abs(s.hAccel) < 4.2)
      assert.equal(s.load?.mass, 1100)
      if (!s.transferring) continue
      count++
      close(s.h, T.free)
      close(s.act.h, 0)
      assert.ok((mastExtension(s) - last) * lift > 0)
      close(inner(), 1.69 + mastExtension(s))
      close(s.local(hull()).y, T.collapsed / 2 + 0.025 + mastExtension(s))
      assert.equal(s.mastHits, 1)
      assert.equal(s.mastDir, lift)
      assert.ok(s.stageFlow * lift > 0)
      if (lift < 0) assert.ok(hydraulicSound(s).flow === 0 && hydraulicSound(s).lower > 0)
      else assert.ok(hydraulicSound(s).flow > 0)
      minimum = Math.min(minimum, s.totalNormal)
      maximum = Math.max(maximum, s.totalNormal)
      minFlex = Math.min(minFlex, s.flex.left.tip)
      maxFlex = Math.max(maxFlex, s.flex.left.tip)
    }
    assert.ok(count * DT > 0.14 && count * DT < 0.18)
    assert.ok(maximum - minimum > 800)
    assert.ok(maxFlex - minFlex > 0.0002)
    assert.equal(s.mastHits, 1)
    assert.ok((s.h - T.free) * lift > 0.09)
    assert.equal(s.floorHits, 0)
    assert.equal(s.firstLift, null)
  }
})
test('A paused or reversed stage retains its stroke, with no clank chatter and no teleport', () => {
  const s = new Sim({ height: T.free - 0.015 })
  run(s, 10, { lift: 1, fine: true })
  assert.equal(s.mastHits, 0)
  for (let i = 0; i < 160 && s.stageProgress < 0.32; i++) s.step({ lift: 1, fine: true })
  run(s, 32)
  const p = s.stageProgress
  assert.ok(p > 0.32 && p < 0.65)
  run(s, 90)
  assert.equal(s.stageProgress, p)
  assert.equal(s.transferring, false)
  assert.equal(s.stageFlow, 0)
  run(s, 110, { lift: -1 })
  assert.ok(s.h < T.free - 0.02 && s.stageProgress === 0)
  assert.equal(s.mastHits, 1)
  run(s, 340, { lift: 1 })
  assert.equal(s.mastHits, 2)
  run(s, 550, { lift: -1 })
  assert.equal(s.mastHits, 3)
  assert.equal(s.mastDir, -1)
  assert.ok(s.recover())
  assert.equal(s.stageProgress, 0)
  assert.equal(mastExtension(s), 0)
  assert.equal(s.mastHits, 3)
})
test('The 120-step prediction crosses the handoff without consuming the live sound event', () => {
  const s = run(new Sim({ height: 1.97 }), 64, { lift: 1 }),
    predictor = new Predictor(),
    u = { lift: 1 }
  const p = predictor.read(s, u)
  assert.equal(s.mastHits, 0)
  assert.equal(predictor.future.mastHits, 1)
  assert.equal(s.events.length, 0)
  run(s, 120, u)
  assert.equal(s.mastHits, 1)
  close(s.line.margin, p.line.margin, 1e-11)
  close(mastExtension(s), mastExtension(predictor.future))
  assert.equal(s.flex.left.tip, predictor.future.flex.left.tip)
})
test('A floor impact rings once for both blades and re-arms only after separation', () => {
  const s = new Sim({ height: 0.34, mass: 0, tilt: -3 })
  const stop = run(s, 225, { lift: -1 })
  assert.equal(stop.floorHits, 1)
  const fast = s.floorStrength
  run(s, 320, { lift: -1 })
  assert.equal(s.floorHits, 1)
  assert.ok(s.underForce > 4000)
  run(s, 75, { lift: 1 })
  run(s, 86)
  run(s, 420, { lift: -1, fine: true })
  assert.equal(s.floorHits, 2)
  assert.ok(s.floorStrength > 0 && fast > s.floorStrength)
})
test('Near-miss, initial rest, shelf and pallet supports cannot play a floor impact', () => {
  const hover = run(new Sim({ height: 0.14, mass: 0 }), 250, { lift: -1 })
  assert.equal(hover.floorHits, 0)
  run(hover, 760, { tilt: -1, fine: true })
  assert.equal(hover.floorHits, 1)
  const rest = run(new Sim({ height: 0.055, mass: 0, tilt: -3 }), 130)
  assert.ok(rest.underForce > 4000)
  assert.equal(rest.floorHits, 0)
  for (const cfg of [
    { spawn: 'rack', height: 1.95, extension: T.reach },
    { spawn: 'pick', testInsertion: 0.12, testSide: 'left' },
  ]) {
    const s = run(new Sim({ ...cfg, mass: 0 }), 260, { lift: -1 })
    assert.equal(s.floorHits, 0)
  }
})
test('Space gates actuator requests and steering assist, with independent exact timeouts, then restores control', () => {
  const s = new Sim({ deadmanDelay: 4, height: 3.4, assist: true })
  assert.equal(s.cfg.deadman, 'standard')
  const inhibited = { drive: 1, brake: true, extend: 1, side: 1, lift: 1 }
  run(s, 40, { ...inhibited, steer: 1 })
  const steering = s.steer
  assert.ok(steering > 0)
  run(s, 680, inhibited)
  assert.equal(s.steer, steering)
  assert.equal(s.deadmanTime, 3)
  assert.equal(s.h, 3.4)
  assert.equal(s.reach + s.shift + s.handle, 0)
  assert.equal(s.wheels[drive].brakeMode, 'locked')
  const more = { ...inhibited, encoder: [1.8], steer: -1, center: true, lift: -1, tilt: 1 }
  run(s, 96, more)
  assert.ok(s.h < 3.34 && s.tilt > 0.3 && s.steer === steering)
  run(s, 144, { brake: true })
  const last = s.h,
    tilt = s.tilt
  run(s, 50, more)
  assert.equal(last, s.h)
  assert.equal(tilt, s.tilt)
  assert.equal(s.steer, steering)
  run(s, 60, { ...more, brake: false, encoder: null, lift: 1 })
  assert.equal(s.deadmanTime, 0)
  assert.ok(s.h > last && s.steer < steering && s.shift > 0 && s.reach > 0)
})
test('Power loss during long coast clamps the shaft independently of the motor and disables actuator requests', () => {
  const s = run(new Sim({ coast: 'long' }), 400, { drive: 0.58 })
  run(s, 60)
  const w = s.wheels[drive]
  assert.ok(s.groundSpeed > 1.4 && w.brakeMode === 'coast' && w.rpm > 0)
  const spin = w.spin
  run(s, 6, { steer: 1, drive: 1, tilt: 1, side: 1, extend: 1, lift: -1, powerLoss: true })
  assert.ok(s.groundSpeed > 1 && w.rpm === 0 && w.spin === spin && w.brakeMode === 'locked')
  assert.equal(w.driveForce, 0)
  assert.equal(s.tilt + s.steer + s.reach + s.shift, 0)
  assert.equal(s.h, 0.34)
  assert.deepEqual(hydraulicSound(s), { flow: 0, lower: 0 })
  run(s, 480, { powerLoss: true })
  assert.ok(s.groundSpeed < 0.01)
  assert.equal(w.brakeHits, 1)
})
test('CSV appends the mechanical fields without moving the legacy values', () => {
  const s = run(new Sim({ height: T.free }), 11, { lift: 1 })
  s.step({ brake: true })
  const [head, row] = csv([sample(s, { brake: true })])
    .trim()
    .split('\r\n')
    .map((line) => line.split(','))
  const cell = (key) => row[head.indexOf(key)]
  assert.equal(head.length, 169)
  assert.equal(head[141], 'tilt_stalled')
  assert.equal(+cell('mast_clanks'), 1)
  close(+cell('mast_extension_m'), mastExtension(s), 1e-6)
  assert.equal(cell('brake_mode'), 'locked')
  assert.equal(cell('deadman_mode'), 'standard')
  close(+cell('deadman_s'), DT, 1e-6)
})
