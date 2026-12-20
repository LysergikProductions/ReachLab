import test from 'node:test'
import assert from 'node:assert/strict'
import { depot, DT } from '../src/spec.js'
import { Sim } from '../src/physics.js'
import { plate, roadGrip, advanceWet } from '../src/snow.js'

const s = { cfg: { mu: 0.68, snow: true } }
const wheel = () => ({ normal: 5000, wet: 0, angularSpeed: 0, rolling: 0 })
function run(w, turnsPerSecond, seconds = 1) {
  w.angularSpeed = 2 * Math.PI * turnsPerSecond
  for (let i = 0; i < Math.round(seconds / DT); i++) advanceWet(s, w)
  return w.wet
}

test('only the three flush plate footprints change surface grip', () => {
  const w = wheel(), clear = { cfg: { ...s.cfg, snow: false } }
  for (const z of depot.docks) {
    for (const x of [plate.door, -15, plate.lip]) {
      const snowy = roadGrip(s, w, x, z)
      assert.ok(w.onSnow && w.onPlate && snowy === w.mu && snowy > 0)
      const dry = roadGrip(clear, w, x, z)
      assert.ok(!w.onSnow && w.onPlate && dry > snowy)
      assert.equal(roadGrip(s, w, x, z + plate.halfWidth + 0.001), s.cfg.mu)
      assert.equal(roadGrip(s, w, x, z - plate.halfWidth - 0.001), s.cfg.mu)
      assert.ok(!w.onPlate && !w.onSnow)
    }
    assert.equal(roadGrip(s, w, plate.door - 0.001, z), s.cfg.mu)
    assert.equal(roadGrip(s, w, plate.lip + 0.001, z), s.cfg.mu)
  }
})

test('contact is independent per wheel, including on the same axle and with no normal impulse', () => {
  const [left, right, lifted] = [wheel(), wheel(), wheel()]
  roadGrip(s, left, -14, 6.1)
  roadGrip(s, right, -14, 6.9)
  roadGrip(s, lifted, -14, 5)
  lifted.normal = 0
  assert.equal(run(right, 1), 0)
  assert.equal(run(lifted, 1), 0)
  run(left, 1, 0.05)
  assert.ok(left.wet > 0 && left.wet < 0.5)
  assert.ok(run(left, 1) > 0.9)
  const wetGrip = roadGrip(s, left, -12, 6.1)
  assert.ok(wetGrip > s.cfg.mu * 0.18 && wetGrip < roadGrip(s, right, -12, 6.9))
})

test('drying follows tread cycles in both directions, including spin with no translation', () => {
  const w = wheel()
  roadGrip(s, w, -15, 5)
  run(w, 2, 2)
  const before = w.wet
  const wetGrip = roadGrip(s, w, -12, 5)
  const reverse = { ...w }, locked = { ...w, rolling: 3 }
  assert.equal(run(w, 4), run(reverse, -4))
  assert.ok(w.wet > 0.35 && w.wet < 0.38)
  assert.ok(run(locked, 0) > before - 0.002)
  assert.ok(roadGrip(s, w, -12, 5) > wetGrip)
  assert.equal(run(w, 4, 6), 0)
  assert.equal(roadGrip(s, w, -12, 5), s.cfg.mu)
})

test('clearing a plate leaves moisture on the tread and re-entry replenishes the film', () => {
  const w = wheel()
  roadGrip(s, w, -14, -2)
  const wet = run(w, -1)
  const grip = roadGrip({ cfg: { ...s.cfg, snow: false } }, w, -14, -2)
  assert.equal(w.wet, wet)
  assert.ok(grip > 0.18 * s.cfg.mu && grip < 0.86 * s.cfg.mu)
  const damp = run(w, 3)
  assert.ok(damp > 0 && damp < wet)
  roadGrip(s, w, -14, -2)
  assert.ok(run(w, 2, 4) > wet && w.wet <= 1)
})

for (const truck of ['7500', '4250']) {
  test(truck + ' can wet both axles at Dock 02, reverse onto concrete and regain all grip', () => {
    const sim = new Sim({ truck, spawn: 'dock', mass: 0, snow: true })
    const wheels = sim.wheels
    let frontOnly = false, reverse = false, soaked = false, carriedFilm = false
    for (let tick = 0; tick < 7000; tick++) {
      // Leave stopping distance for the 7500 before its mast reaches
      // the pushback beam. Keep both axles on the plate long enough to wet.
      if (sim.o.x < (sim.dock ? -13.69 : -13.28)) reverse = true
      sim.step({ drive: reverse ? -0.45 : sim.dock ? .25 : .13 })
      if (!reverse && wheels[0].wet > 0.5 && wheels[1].wet > 0.5 &&
          wheels[2].wet === 0 && wheels[3].wet === 0)
        frontOnly = true
      if (wheels.every(w => w.onSnow && w.wet > 0.8 && w.mu < sim.cfg.mu)) soaked = true
      if (reverse && wheels.every(w => !w.onPlate && w.wet > 0.4 && w.mu < sim.cfg.mu))
        carriedFilm = true
      if (carriedFilm && wheels.every(w => w.wet === 0 && w.mu === sim.cfg.mu)) break
    }
    assert.equal(sim.impacts, 0)
    assert.ok(frontOnly && soaked && carriedFilm)
    assert.ok(wheels.every(w => w.wet === 0 && w.mu === sim.cfg.mu))
    assert.ok(!sim.fallen && sim.o.x < 16)
  })
}
