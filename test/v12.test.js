import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, DEG, truck, G } from '../src/spec.js'
import { right, massProps } from '../src/inertia.js'
import { palletBox, truckBoxes, overlap, intrudes, fixed, nearby } from '../src/geometry.js'
import { wake } from '../src/stock.js'
import { csv, sample } from '../src/telemetry.js'

function run(s, t, u = {}, inspect) {
  for (let i = 0; i < Math.round(t / DT); i++) {
    s.step(u)
    if (inspect) inspect(s)
  }
  return s
}
const close = (a, b, eps) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}, tolerance ${eps}`)
function stock(s, x, y, z, yaw = 0, mass = 650) {
  const b = palletBox({ id: 1220, x, y, z, yaw, mass, depth: 0.6, lateral: 0, cargoY: 0.6 })
  s.stock.push(b)
  return b
}
const push = { spawn: 'push', height: 0.22 }
const slow = { drive: 1, fine: true }
test('a load can push two other pallets and back away without pulling them along', () => {
  const s = new Sim(push),
    [a, b] = s.stock.slice(-2)
  const m = s.mass.mass,
    az = a.p.z,
    bz = b.p.z
  let deepest = 0
  run(s, 4.9, slow, () => {
    deepest = Math.max(deepest, overlap(a, b)?.depth || 0, overlap(truckBoxes(s).at(-1), a)?.depth || 0)
  })
  assert.ok(az - a.p.z > 1 && bz - b.p.z > 0.4)
  assert.ok(deepest < 0.004)
  assert.ok(s.pushN > 2500 && s.pushMass === 650 && s.pushSpeed > 0.4)
  assert.equal(s.mass.mass, m)
  assert.equal(s.load.mass, 1100)
  run(s, 1.25, { brake: true })
  const rest = [a.p.z, b.p.z, s.o.z]
  run(s, 2, { drive: -0.2 })
  close(rest[0], a.p.z, 0.002)
  close(rest[1], b.p.z, 0.002)
  assert.ok(s.o.z - rest[2] > 0.85)
})
test('sliding resistance depends on pallet mass and surface grip, independently of tyre traction', () => {
  const trial = (targetMass, palletMu) => {
    const s = run(new Sim({ ...push, targetMass, palletMu }), 3.3, slow)
    const z = s.stock.at(-2).p.z
    run(s, 1, slow)
    return z - s.stock.at(-2).p.z
  }
  assert.ok(trial(2450, 0.6) < 0.005)
  assert.ok(trial(650, 0.6) > 0.1)
  assert.ok(trial(2450, 0.16) > 0.1)
})
test('a sliding pallet decelerates under Coulomb friction and comes to rest', () => {
  const s = new Sim({ palletMu: 0.35 })
  const b = stock(s, 3, 0, -1)
  wake(s, b).v.z = 1
  run(s, 0.2)
  close(b.body.v.z, 1 - 0.2 * G * 0.35 * 0.8, 0.015)
  run(s, 1)
  close(b.body.v.length(), 0, 0.0005)
  assert.equal(s.awake.size, 0)
})
test('opposite corner strikes turn pallets in opposite directions', () => {
  for (const side of [-1, 1]) {
    const s = new Sim({ height: 0.22 })
    const b = stock(s, s.o.x + side * 0.72, 0, 4.35)
    run(s, 3.7, { drive: 0.16 })
    assert.ok(b.p.yaw * side < -0.15)
    assert.ok((b.p.x - s.o.x) * side > 0.8)
  }
})
test('a raised load clears a floor pallet without phantom contact', () => {
  const s = new Sim({ height: 1.65 })
  const b = stock(s, s.o.x, 0, 4.35)
  run(s, 4, slow)
  assert.equal(b.p.z, 4.35)
  assert.equal(b.body, null)
  assert.equal(s.impacts, 0)
})
test('a pallet pressed against the dry dock stops the truck and releases when reversing', () => {
  const s = new Sim({ spawn: 'dock', height: 0.22, snow: false })
  s.o.z = 12 // Dock 03 keeps its shutter down.
  s.com.copy(s.world(s.mass.c))
  const b = stock(s, -16.594, 0, s.o.z, Math.PI / 2)
  run(s, 6, { drive: 1 })
  assert.ok(Math.abs(s.speed) < 0.01 && s.pushN > 2000)
  assert.ok(fixed.every((o) => (overlap(b, o)?.depth || 0) < 0.003))
  const start = s.o.x
  run(s, 2, { drive: -0.2 })
  assert.ok(s.o.x > start + 0.75 && s.lifted === 0 && s.peak < 1)
  close(b.p.x, -16.595, 0.003)
})
for (const coast of ['short', 'medium', 'long']) {
  test('extension can nudge a pallet with the load and retract freely on ' + coast + ' coast', () => {
    const s = new Sim({ height: 0.22, coast })
    const b = stock(s, s.o.x, 0, 4.88)
    const start = s.o.z
    run(s, 3, { extend: 1 })
    close(s.reach, truck.reach, 0.001)
    assert.ok(b.p.z < 4.53)
    // The truck yields under load, but remains in neutral hold.
    assert.ok(s.o.z > start && s.o.z - start < 0.03)
    const rest = b.p.z
    run(s, 3, { extend: -1 })
    close(s.reach, 0, 0.001)
    close(rest, b.p.z, 0.002)
  })
}
test('a pushed shelf load can lose support, rotate and settle on the concrete', () => {
  const s = new Sim({ height: 1.95 })
  // Aisle A, outer row. Keep the original 3.7 m approach.
  s.o.set(19.62, s.o.y, -9)
  s.com = s.world(s.mass.c)
  const b = stock(s, 19.62, 1.72, -12.7)
  run(s, 4.6, { drive: 0.4 })
  assert.ok(b.p.z < -13.7 && b.e[1].y < 0.15)
  close(b.o.y - b.b, 0, 0.002)
  assert.ok(b.body.v.length() < 0.001)
})
test('fork-pocket geometry stays open when changing steering, lift or tilt mid-insertion', () => {
  const s = new Sim({ spawn: 'pick', operator: 60, assist: false })
  const b = s.stock.at(-1)
  run(s, 1.45, { drive: 0.15 })
  const forks = truckBoxes(s).filter((a) => a.kind === 'fork')
  for (const side of [-1, 1]) {
    const pieces = forks.filter((a) => a.forkSide === side)
    assert.ok(pieces.some((a) => overlap(a, b)?.depth > 0.08))
    for (const a of pieces) assert.equal(intrudes(a, b), 0)
  }
  run(s, 0.48, { lift: 1, steer: -1, drive: 0.15, tilt: 0.15 })
  run(s, 1, { brake: true, center: true })
  run(s, 2.6, { drive: -0.25 })
  assert.ok(s.o.z > 5.1 && !s.tip && s.lifted === 0 && s.peak < 1)
})
test('low bare forks hitting a pallet face can always withdraw on the straight approach', () => {
  for (const h of [0.15, 0.22]) {
    const s = new Sim({ spawn: 'pick', operator: 60, assist: false })
    s.h = h
    s.tilt = 0.3
    // The fixture replaces the pickup preset before time starts. Move
    // the mass centre with it so initialisation adds no lift impulse
    // when the first elastic response updates the blade mass positions.
    s.mass = massProps(s)
    s.com = s.world(s.mass.c)
    run(s, 1.7, slow)
    run(s, 1, { brake: true })
    const z = s.o.z
    run(s, 2, { drive: -0.2 })
    assert.ok(s.o.z - z > 0.9 && !s.lifted && s.peak < 1)
  }
})
test('recovery from a 15.3 degree nose-down wedge preserves time, inventory and current load', () => {
  for (const mass of [0, 1100]) {
    const s = run(new Sim({ ...push, mass, assist: false }), 4.5, slow)
    const t = s.clock,
      p = s.load,
      stock = s.stock.map((b) => ({ ...b.p }))
    s.q.setFromAxisAngle(right, -15.3 * DEG)
    s.o.y = 0.42
    s.com = s.world(s.mass.c)
    s.measure()
    close(s.pitch, -15.3, 0.001)
    assert.ok(s.recover())
    assert.deepEqual(
      s.stock.map((b) => b.p),
      stock,
    )
    assert.equal(s.load, p)
    assert.equal(s.clock, t)
    assert.equal(s.cfg.assist, false)
    assert.equal(s.recoveries, 1)
    assert.equal(s.groundSpeed, 0)
    assert.ok(s.wheels.every((w) => w.normal > 0))
    assert.ok(truckBoxes(s).every((a) => nearby(s).every((b) => !overlap(a, b, 0.1))))
    run(s, 0.75, { brake: true })
    assert.ok(!s.tip && s.lifted === 0 && s.angle < 0.25)
  }
})
test('telemetry identifies pushes, grip and recovery without changing previous column order', () => {
  const s = run(new Sim(push), 3, slow)
  const row = sample(s, slow)
  s.recover()
  const [h, a, b] = csv([row, sample(s, {})])
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(','))
  assert.equal(h.length, a.length)
  assert.equal(h.length, b.length)
  assert.equal(+a[h.indexOf('stock_contact_kg')], 650)
  assert.ok(+a[h.indexOf('stock_horizontal_normal_N')] > 500)
  assert.equal(+b[h.indexOf('truck_recoveries')], 1)
})
test('60 offset approaches with a turn during engagement all back out without recovery', () => {
  // The same inputs in 1.1 left both rear wheels clear of the ground in
  // 12 cases. The z position also catches a level truck trapped by a load.
  for (const dx of [0, 0.03, 0.06, 0.09, 0.113, 0.12, 0.123, 0.125, 0.127, 0.13]) {
    for (const seconds of [0, 0.22, 0.4, 0.75, 1.1, 1.45]) {
      const s = new Sim({ spawn: 'pick', operator: 60, assist: false })
      s.tilt = 0.3
      s.o.x += dx
      s.com = s.world(s.mass.c)
      run(s, seconds, { drive: 0.16 })
      run(s, 0.5, { steer: -1, drive: 0.5, lift: 1 })
      run(s, 1.3)
      const z = s.o.z
      // A 20% plug now takes up to 1.12 s in these approaches. Give
      // each truck the same 2.5 s of withdrawal after it turns around.
      const reverse = { drive: -0.2, center: 1 }
      const start = s.clock
      while (s.speed > .025 && s.clock - start < 1.5) s.step(reverse)
      assert.ok(s.speed <= .025, '20% plug failed to arrest the approach')
      run(s, 2.5, reverse)
      run(s, 1)
      assert.ok(
        !s.tip && s.lifted === 0 && s.peak < 1 && s.o.z > z + 0.6,
        `offset ${dx}, duration ${seconds}, pitch ${s.pitch}, withdrew ${s.o.z - z} m`,
      )
    }
  }
})
