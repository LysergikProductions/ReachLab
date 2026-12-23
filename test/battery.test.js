import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { packPreview } from '../src/battery.js'
import { DT } from '../src/spec.js'
import { branch } from '../src/forecast.js'
import { csv, sample } from '../src/telemetry.js'

function run(s, ticks = 120, u = {}) {
  for (let j = 0; j < ticks; j++) s.step(u)
}
function close(x, y, tol = 1e-7) {
  assert.ok(Math.abs(x - y) < tol, x + ' != ' + y)
}

test('New and rested is the default. Charge determines open-circuit voltage, health affects capacity and sag', () => {
  const s = new Sim()
  assert.equal(s.pack.charge, 100)
  assert.equal(s.pack.health, 100)
  assert.equal(s.pack.ah, 875)
  close(s.pack.volts, 38.2)
  const fresh = packPreview(50, 100),
    worn = packPreview(50, 60)
  close(fresh.ocv, 36.31)
  close(worn.ocv, fresh.ocv)
  close(worn.ah, 525)
  assert.ok(worn.loaded < fresh.loaded)
  assert.equal(new Sim({ charge: 110, health: 5 }).pack.health, 40)
})
test('The same lift draws current, recovers at rest and is power limited on a worn depleted pack', () => {
  const a = new Sim({ mass: 2041, height: 0.25 }),
    b = new Sim({ mass: 2041, height: 0.25, charge: 20, health: 45 })
  for (const s of [a, b]) {
    run(s, 120)
    const resting = s.pack.volts
    run(s, 720, { lift: 1 })
    const v = s.pack.volts
    assert.ok(v < resting - 1)
    assert.ok(s.pack.drop > 1 && s.pack.amps > 175)
    assert.equal(s.pack.limited, s === b)
    run(s, 150)
    const recovered = s.pack.volts
    run(s, 320)
    assert.ok(v < recovered && s.pack.volts > recovered && s.pack.volts < resting)
    assert.ok(s.pack.usedWh > 3)
    assert.ok(s.pack.charge < s.cfg.charge && s.pack.charge > s.cfg.charge - 1)
  }
  assert.ok(a.h > b.h + 0.4)
  assert.ok(a.pack.minimum > 35)
  close(b.pack.minimum, 28.8)
})
test('Lowering uses gravity. A disengaged battery draws no current and re-enabling power preserves charge', () => {
  const s = new Sim({ charge: 72, health: 84, height: 1.62 })
  run(s, 90, { lift: -1 })
  close(s.pack.hydraulics, 0)
  assert.ok(s.pack.amps < 8)
  const soc = s.pack.charge
  run(s, 80, { powerLoss: true, drive: 1, lift: 1 })
  assert.equal(s.pack.amps, 0)
  close(s.pack.charge, soc)
  run(s, 45)
  assert.ok(s.pack.charge < soc)
})
test('Coulomb counting follows actual current. Regeneration returns energy. A locked drive never regenerates', () => {
  for (const locked of [true, false]) {
    const s = new Sim({ charge: 70, deadman: 'immediate', mass: 0, coast: 'short' })
    run(s, 295, { drive: 1 })
    const p = s.pack,
      start = p.charge
    const prev = p.usedWh
    s.step({ brake: locked })
    close(start - p.charge, ((p.amps < 0 ? 0.9 : 1) * p.amps * DT) / (36 * p.ah))
    close(p.usedWh - prev, (p.watts * DT) / 3600)
    close(p.watts, p.volts * p.amps)
    if (locked) assert.ok(p.amps > 0 && p.amps < 10)
    else assert.ok(p.amps < 0 && p.volts > p.ocv && p.charge > start)
  }
})
test('Medium recovers charge at travel speed, while Long returns less power than the auxiliaries draw', () => {
  for (const coast of ['medium', 'long']) {
    const s = new Sim({ charge: 70, mass: 0, coast })
    run(s, 295, { drive: 1 })
    const p = s.pack, start = p.charge, polarization = p.polarization
    s.step()
    assert.ok(p.motorWatts < 0)
    close(p.volts, p.ocv - polarization - p.amps * p.r)
    if (coast === 'medium') assert.ok(p.amps < 0 && p.charge > start)
    else assert.ok(p.amps > 0 && p.watts < p.aux && p.charge < start)
  }
})
test('A battery in a prediction evolves independently, and physical recovery does not replace the battery', () => {
  const a = new Sim({ charge: 38, health: 64 })
  run(a, 60)
  const b = branch(a)
  assert.notEqual(a.pack, b.pack)
  run(b, 100, { lift: 1 })
  assert.ok(a.pack.charge > b.pack.charge)
  run(a, 100, { lift: 1 })
  assert.deepEqual(a.pack, b.pack)
  const before = a.pack.charge
  assert.equal(a.recover(), true)
  close(a.pack.charge, before)
  const c = new Sim(a.cfg)
  close(c.pack.charge, 38)
  close(c.pack.health, 64)
})
test('At zero remaining charge drive and lift are disabled. The discharge cannot go negative', () => {
  const s = new Sim({ charge: 0.000001, health: 55 })
  run(s, 55, { drive: 1, lift: 1 })
  const h = s.h
  run(s, 50, { drive: 1, lift: 1 })
  close(s.h, h)
  assert.ok(s.pack.depleted && s.powerLoss)
  close(s.pack.charge, 0)
  assert.equal(s.pack.amps, 0)
  assert.equal(s.wheels[3].brakeMode, 'locked')
})
test('CSV appends battery, tared load, and gripper telemetry after the legacy fields', () => {
  const s = new Sim({ mass: 650, charge: 70, health: 85 })
  run(s, 60)
  const [head, row] = csv([sample(s, {})])
    .trim()
    .split('\r\n')
    .map((line) => line.split(','))
  assert.equal(head[151], 'power_loss')
  assert.equal(head[152], 'net_load_kg')
  assert.equal(row.length, head.length)
  close(+row[152], s.netKg, 1e-6)
  close(+row[152], 650, 0.001)
  close(+row[head.indexOf('net_load_N')], s.netN, 1e-6)
  close(+row[head.indexOf('health_pct')], 85)
  close(+row[head.indexOf('pack_V')], s.pack.volts, 1e-5)
})
