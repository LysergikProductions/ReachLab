import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { assess, Predictor, stepsAhead } from '../src/forecast.js'
import { inPocket } from '../src/geometry.js'
import { dockTruck, truck, G } from '../src/spec.js'
import { inputsAt } from '../src/testdrive.js'

const dock = (config = {}) => new Sim({ truck: '4250', mass: 0, ...config })
function run(s, ticks, input = {}) {
  for (let i = 0; i < ticks; i++) s.step(input)
  return s
}
function close(x, y, tolerance = 1e-7) {
  assert.ok(Math.abs(x - y) < tolerance, 'Expected ' + y + ' ± ' + tolerance + ', received ' + x)
}

test('Dockstocker and reach truck keep independent chassis, fork travel and pack settings', () => {
  const a = new Sim({ mass: 0 }), b = dock({ extension: truck.reach })
  assert.equal(b.spec.name, '4250-C40TT')
  assert.deepEqual(b.wheels.map(w => w.powered), [true, true, false, false])
  assert.deepEqual(a.wheels.map(w => w.powered), [false, false, false, true])
  assert.deepEqual(b.wheels.map(w => w.radius), [0.206375, 0.206375, 0.127, 0.127])
  assert.equal(b.reach, 0)
  for (let i = 0; i < 120; i++) {
    a.step({ extend: 1 })
    b.step({ extend: 1 })
  }
  assert.ok(a.reach > 0.08 && b.reach === 0 && b.act.reach === 0)
  assert.equal(b.pack.hydraulics, 0)
  assert.equal(a.pack.ah, 875)
  assert.equal(b.pack.ah, 1240)
  close(dock({ health: 65 }).pack.ah, 1240 * 0.65)
  close(b.mass.mass, dockTruck.mass + b.cfg.battery + b.cfg.operator)
  close(b.totalNormal / (G * b.mass.mass), 1, 0.001)
  close(b.support.distanceTo(b.plumb), 0, 0.001)
  assert.equal(b.lifted, 0)
})

test('Both front motors draw power and both front brakes lock independently of the rear steer tyres', () => {
  for (const direction of [-1, 1]) {
    const s = dock({ charge: 70, deadman: 'immediate' })
    while (s.clock < 3 && s.speed * direction < 0.8) s.step({ drive: direction })
    const [l, r, rr, rl] = s.wheels
    assert.ok(s.speed * direction > 0.75)
    assert.ok(l.driveForce * direction > 500 && r.driveForce * direction > 500)
    close(rr.driveForce, 0)
    close(rl.driveForce, 0)
    const shaft = l.driveForce * l.tread + r.driveForce * r.tread
    assert.ok(s.pack.watts > shaft && s.pack.watts < 1.7 * shaft)
    assert.ok(s.pack.usedWh > 0 && s.pack.volts < s.pack.ocv)
    s.step({ brake: true })
    for (const w of [l, r]) {
      assert.equal(w.brakeMode, 'locked')
      assert.equal(w.rpm, 0)
      assert.equal(w.driveForce, 0)
      assert.ok(w.brakeTorque * direction < 0)
    }
    assert.ok(rr.tread * direction > 0 && rl.tread * direction > 0)
    assert.ok(s.pack.amps > 0 && s.pack.amps < 10)
    run(s, 240, { brake: true })
    assert.ok(s.groundSpeed < 0.01)
  }
})

test('Rear steering sets the sign of the turn and the two front tread speeds follow the turn radius', () => {
  for (const direction of [-1, 1]) {
    const s = run(dock(), 360, { drive: 1, steer: 0.44 * direction, fine: true })
    const [l, r, rr, rl] = s.wheels
    assert.equal(l.steer, 0)
    assert.equal(r.steer, 0)
    assert.ok(rr.steer * direction > 0.5 && rl.steer * direction > 0.5)
    assert.ok(s.yaw() * direction < -0.1 && s.omega.y * direction < -0.1)
    assert.ok((l.tread - r.tread) * direction > 0.1)
    close(l.tread - r.tread, -(r.x - l.x) * s.omega.y, 0.02)
    assert.equal(s.lifted, 0)
  }
})

test('At full steering lock, the inside motor can reverse while the outside motor drives forward', () => {
  const s = run(dock({ assist: false }), 260, { steer: 1 })
  run(s, 360, { drive: 1, fine: true })
  const [outer, inner] = s.wheels
  assert.ok(outer.tread > 0.1 && inner.tread < -0.1)
  assert.ok(outer.driveForce > 0 && inner.driveForce < 0)
  assert.ok(Math.abs(s.speed) < 0.1 && s.groundSpeed > 0.45)
  assert.ok(s.yaw() < -0.25 && s.firstLift === null)
})

test('One drive tyre on snow and one on concrete produce different slip, film and traction', () => {
  function edge(snow) {
    // Demand enough launch torque to break grip before the rear wheels reach the plate.
    const s = dock({ spawn: 'dock', snow, acceleration: 'hard' })
    // Approach the long side of the middle plate. Only the front right
    // contact patch is on steel, the rear axle is still clear of the lip.
    s.o.set(-12.35, s.o.y, 6.24)
    s.com.copy(s.world(s.mass.c))
    return run(s, 90, { drive: 1 })
  }
  const s = edge(true), dry = edge(false)
  const [l, r, rr, rl] = s.wheels
  assert.ok(r.onSnow && r.wet > 0.1 && r.mu < l.mu)
  for (const w of [l, rr, rl]) assert.ok(!w.onPlate && !w.wet)
  assert.ok(r.longSlip > Math.abs(l.longSlip) + 0.5)
  assert.ok(dry.wheels[1].onPlate && !dry.wheels[1].onSnow)
  assert.ok(s.speed < dry.speed && Math.abs(s.omega.y) > Math.abs(dry.omega.y))
  const start = r.wet
  const predictor = new Predictor()
  const preview = predictor.read(s, { drive: 1 })
  assert.equal(r.wet, start)
  assert.ok(predictor.future.wheels[1].wet > start)
  run(s, stepsAhead, { drive: 1 })
  close(r.wet, predictor.future.wheels[1].wet)
  close(s.line.margin, preview.line.margin)
})

test('Stability projection and prediction use the current wheel footprint and reference capacity', () => {
  const s = run(dock({ mass: 1900, height: 2, lateral: 0.18 }), 120)
  assert.equal(assess(s).over, true)
  assert.equal(assess(new Sim({ mass: 1900 })).over, false)
  // The side edge joins the narrow rear pair to the outside front tyre.
  const sideSlope = (0.451 - 0.07) / 1.349
  function margin(p) {
    return Math.min(1.349 + p.z, -p.z,
      (0.07 - p.z * sideSlope - Math.abs(p.x)) / Math.hypot(1, sideSlope))
  }
  const empty = run(dock(), 60)
  // Nearest side edge when empty, front edge with this heavy pallet.
  assert.ok(margin(empty.line) < 1.349 + empty.line.z)
  close(empty.line.margin, margin(empty.line))
  close(s.line.margin, margin(s.line))
  const command = { drive: 1, steer: 0.4 }
  const p = new Predictor().read(s, command)
  close(p.line.margin, margin(p.line))
  run(s, stepsAhead, command)
  close(s.line.margin, p.line.margin)
})

test('A 4250 can drive under a pallet, carry its weight and return it to the floor without reach', () => {
  const s = dock({ spawn: 'pick', mass: 1100 })
  const count = s.stock.length, tare = s.mass.mass
  const pallet = s.stock.at(-1).p
  while (s.clock < 4 && inPocket(s, pallet).insertion < 0.85) s.step({ drive: 1, fine: true })
  run(s, 180, { brake: true })
  assert.ok(inPocket(s, pallet).insertion > 0.9)
  run(s, 240, { lift: 1 })
  run(s, 240)
  assert.equal(s.pickup?.state, 'carried')
  close(s.displayMass.mass, tare + 1100, 2)
  close(s.netKg, 1100, 2)
  assert.equal(s.reach, 0)
  run(s, 440, { lift: -1 })
  run(s, 120)
  assert.equal(s.load, null)
  assert.equal(s.stock.length, count)
  close(s.netKg, 0, 2)
  assert.equal(s.firstLift, null)
})

test('The same ungoverned turn distinguishes low and raised loads on the 4250', () => {
  function turn(height) {
    const s = dock({ mass: 1100, height, limits: false, spawn: 'turn', acceleration: 'hard' })
    for (let i = 0; i < 1710 && !s.tip; i++) s.step(inputsAt(s.clock))
    return s
  }
  const low = turn(0.34), high = turn(4.7)
  assert.ok(!low.tip && low.peak < 1)
  assert.ok(high.tip && high.firstLift > 5.3 && high.firstLift < high.cutoffAt)
})

test('The 4250 high-lift governor limits acceleration as well as speed with a reference load', () => {
  const s = dock({ mass: 1814, height: 4.7, limits: true })
  run(s, 600, { drive: -1 })
  assert.equal(s.firstLift, null)
  assert.ok(s.peak < 0.5 && s.minMargin > 0)
  close(-s.speed * 3.6, 2.9, 0.05)
})
