import test from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { truck as T, DT, DEG, G } from '../src/spec.js'
import { massGroups, face, forkRot } from '../src/inertia.js'
import { drive, spinSpeed, finishWheel } from '../src/wheels.js'
import { csv, sample } from '../src/telemetry.js'
import { homeEye, lean, forkCamera } from '../src/cab.js'

const near = (a, b, tol = 1e-7) => assert.ok(Math.abs(a - b) < tol, a + ' differs from ' + b)
function run(s, t, u = {}) {
  for (let i = 0; i < Math.round(t / DT); i++) s.step(u)
  return s
}
test('two carriage readings conserve total mass and transfer the correct vertical moment', () => {
  const [a, b] = [363, 399].map(
    (carriage) => new Sim({ carriage, mass: 1900, height: 5, extension: 0.48, tilt: 2.4, shift: -0.08 }),
  )
  near(a.mass.mass, 6002)
  near(b.mass.mass, 6002)
  const groups = massGroups(a.mass)
  const find = (n) => groups.find((g) => g.name === n)
  near(find('Drive unit').m, 80)
  near(find('Drive unit').pos.x, -T.rear)
  near(find('Forks').m, 95.25)
  near(find('Carriage').m, 363)
  const delta = find('Carriage')
    .pos.clone()
    .sub(find('Chassis').pos)
    .multiplyScalar(36 / 6002)
  near(b.mass.c.clone().sub(a.mass.c).distanceTo(delta), 0)
  const sum = groups.slice(0, -1).reduce((v, g) => v.addScaledVector(g.pos, g.m), new Vector3())
  near(sum.divideScalar(a.mass.mass).distanceTo(a.mass.c), 0)
})
test('left drive tyre compliance changes without changing grip or chassis mass', () => {
  const [a, b] = [85, 90].map((durometer) => run(new Sim({ durometer }), 1))
  const w = a.wheels[drive],
    d = b.wheels[drive]
  assert.ok(w.x < 0 && w.radius === 0.1715 && a.wheels[2].x > 0)
  near(a.cfg.mu, b.cfg.mu)
  near(w.tyreK, ((26500 / 0.0034) * 0.152) / 0.114)
  near(d.tyreK / w.tyreK, 3.4 / 2)
  assert.ok(d.tyreMM < w.tyreMM && d.k > w.k)
  for (const s of [a, b]) {
    near(s.totalNormal, s.mass.mass * G, 1)
    near(s.support.distanceTo(s.plumb), 0, 0.0005)
  }
})
test('drive traction saturates, then the wheel almost locks before ground motion stops', () => {
  // Catch the initial spin before the reach controller restores grip.
  const s = run(new Sim({ mu: 0.15, acceleration: 'hard' }), .8, { drive: 1 }),
    w = s.wheels[drive]
  assert.ok(s.groundSpeed * 3.6 < 1.5 && w.tread * 3.6 > 11.5 && w.longSlip > 2.6)
  near(w.rpm, (w.tread * 60) / (0.343 * Math.PI))
  near(s.groundSpeed, Math.hypot(s.bodyV.x, s.bodyV.z))
  assert.ok(s.wheels[0].tread < 0.4 && Math.abs(s.wheels[0].longSlip) < 0.01)
  run(s, 0.1, { brake: true })
  assert.ok(Math.abs(w.tread) < 0.003 && s.groundSpeed > 0.12 && w.longSlip < -0.1)
})
test('free-rolling groups spin independently and turn at different rates in a tight turn', () => {
  const s = run(new Sim(), 2.5, { drive: 1, fine: true, steer: 0.6 })
  const w = s.wheels[drive]
  assert.ok(Math.abs(w.tread - s.groundSpeed) > 0.04)
  assert.ok(s.wheels[0].rpm > 2 * s.wheels[1].rpm)
  for (const tyre of s.wheels) {
    assert.ok(Math.abs(tyre.longSlip) < 0.004)
    if (tyre !== w) near(tyre.driveForce, 0)
  }
})
test('unloaded passive wheel keeps angular velocity, has no reported slip and no traction', () => {
  const w = new Sim().wheels[0]
  w.tread = -1.5
  finishWheel(w, 0, 0)
  near(w.tread, -1.5)
  near(w.spin, (-1.5 * DT) / w.radius)
  assert.equal(w.longSlip, null)
  near(w.normal, 0)
  near(spinSpeed(w, 0, 0, 1e6), 0)
})
test('steady drive effort balances the sum of the rolling resistances', () => {
  for (const rollingMM of [0, 1.19]) {
    const s = new Sim({ rollingMM })
    const u = { drive: 1 }
    do {
      s.step(u)
    } while (s.clock < 10 && s.speed < s.limit - 0.01)
    run(s, 0.4, u) // Let the governor settle before measuring rolling drag.
    near(s.speed, s.limit, 0.01)
    const expected = s.wheels.reduce((f, w) => f + (w.normal * rollingMM * 0.001) / w.radius, 0)
    near(s.wheels[drive].driveForce, expected, 3)
  }
})
test('manual steering holds, a centring tap finishes, and auto-centre works mid-run', () => {
  const s = run(new Sim({ assist: false }), 0.4, { steer: 1 })
  const angle = s.steer
  assert.ok(angle > 0.4)
  run(s, 0.7)
  near(s.steer, angle)
  s.step({ center: true })
  assert.ok(s.steer > 0)
  run(s, 0.35)
  near(s.steer, 0)
  run(s, 0.44, { steer: -1 })
  s.cfg.assist = true
  run(s, 0.35)
  near(s.steer, 0)
})
test('turning and reverse wheel speeds are signed, CSV reports all four groups', () => {
  const s = run(new Sim(), 1, { drive: -1 })
  const [hdr, values] = csv([sample(s, { drive: -1 })])
    .trim()
    .split(/\r?\n/)
    .map((row) => row.split(','))
  assert.equal(hdr.length, values.length)
  const val = (k) => Number(values[hdr.indexOf(k)])
  assert.ok(val('ground_kmh') > 0 && val('longitudinal_kmh') < 0)
  for (const key of ['FL', 'FR', 'idler_RR', 'drive_RL']) {
    assert.ok(val(key + '_rpm') < 0)
    near(val(key + '_slip_kmh'), val(key + '_tread_kmh') - val(key + '_local_kmh'), 0.000003)
  }
  near(val('drive_RL_N'), s.wheels[drive].normal, 1e-5)
})
test('head movement shifts in the image plane and stays inside the operator area', () => {
  const eye = homeEye(),
    original = eye.clone()
  lean(eye, 0.11, 0.06, Math.PI / 2, 0)
  near(eye.x - original.x, 0.11)
  near(eye.z - original.z, 0.06)
  near(eye.y - original.y, 0)
  lean(eye, 3, -6, 0, 0)
  assert.ok(eye.x < 0.24 && eye.y > 1.63)
})
test('full-screen fork camera follows the fork frame and reference plane through full lift, shift and tilt', () => {
  for (const mass of [0, 1100]) {
    let previous = null
    const cam = new PerspectiveCamera(52, 16 / 9, 0.021, 100)
    for (const [height, extension, shift, tilt] of [
      [0.34, 0, 0, 0],
      [4, 0.4, -0.07, -3],
      [7.645, 0.577, 0.102, 4],
    ]) {
      const s = new Sim({ height, extension, shift, tilt, mass })
      forkCamera(s, cam)
      const pt = s.world(face(s).add(new Vector3(0, 0, -T.forkLength).applyQuaternion(forkRot(s))))
      const y = pt.project(cam).y
      assert.ok(Math.abs(y) < 0.4)
      if (previous !== null) near(y, previous)
      previous = y
    }
  }
})
test('the spinner passes multiple turns at lock and the first reverse increment moves the drive wheel', () => {
  for (const sign of [-1, 1]) {
    const s = run(new Sim({ assist: false }), 1.05, { steer: sign })
    const wheel = s.wheels[drive].steer,
      start = s.discAngle
    near(s.steer, sign * T.steerLimit)
    run(s, 5, { steer: sign })
    assert.ok(Math.abs(s.discAngle - start) > Math.PI * 4)
    near(s.wheels[drive].steer, wheel)
    assert.equal(s.lockCount, 1)
    s.step({ steer: -sign })
    assert.ok(sign * (wheel - s.wheels[drive].steer) > 0)
    near(s.steer, sign * (T.steerLimit - 1.6 * DT))
    run(s, 0.1, { steer: sign })
    assert.equal(s.lockCount, 2)
  }
})
test('ordered mouse encoder deltas preserve a reversal even inside one solver step', () => {
  const s = new Sim({ assist: false })
  const throughLock = T.steerLimit * T.tillerRatio + 1
  s.step({ encoder: [...Array(10).fill(throughLock / 10), -0.03] })
  near(s.discAngle, throughLock - 0.03)
  near(s.steer, T.steerLimit - 0.03 / T.tillerRatio)
  assert.equal(s.lockCount, 1)
  const angle = s.steer
  run(s, 0.1)
  near(s.steer, angle)
})
import { mouseDemand } from '../src/travel.js'
test('mouse travel is neutral at centre, progressive and symmetric, and brakes clear the command', () => {
  for (let i = 0; i <= 100; i++) {
    const x = i / 100
    near(mouseDemand(x), -mouseDemand(-x))
    assert.ok(mouseDemand(x) <= mouseDemand(x + 0.01))
  }
  near(mouseDemand(0.035), 0)
  near(mouseDemand(2), 1)
  assert.ok(mouseDemand(0.5) > 0.26 && mouseDemand(0.5) < 0.35)
  const s = run(new Sim(), 2, { drive: mouseDemand(0.5) })
  near(s.groundSpeed, mouseDemand(0.5) * s.limit, 0.016)
  s.step({ brake: 1 })
  near(s.handle, 0)
})
