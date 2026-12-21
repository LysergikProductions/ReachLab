import test from 'node:test'
import assert from 'node:assert/strict'
import { newPack } from '../src/battery.js'
import { station, plugIn, unplug, advanceCharger, chargeAtTime, chargeTime, currentRate } from '../src/charging.js'

function connect(charge, truck = '7500', health = 100) {
  const c = station(null, 0), p = newPack({ charge, truck, health })
  plugIn(c, { sim: { pack: p } })
  return { c, p }
}
function close(actual, expected, tolerance = 1e-8) {
  assert.ok(Math.abs(actual - expected) < tolerance, actual + ' != ' + expected)
}

// At 90% coulombic efficiency, 0.16 C stores 14.4 percentage points
// per hour. The 80–90% taper is linear in SOC, so current decays
// exponentially in time. The last ten points are at 0.045 C.
const bulk = 15000 // 20% to 80%
const taper = 3600 * Math.log(.16 / .045) / (.9 * 1.15)
const finish = 3600 * .1 / (.9 * .045)
const total = bulk + taper + finish

test('ETA and its inverse agree throughout the cycle, including both sides of each transition', () => {
  close(chargeTime(20) / 3600, 7.86141727635)
  close(chargeTime(20) - chargeTime(80), bulk)
  close(chargeTime(80) - chargeTime(90), taper)
  close(chargeTime(90), finish)
  close(chargeTime(100), 0)
  for (let i = 0; i <= 10000; i++) {
    const soc = i / 100
    close(chargeAtTime(chargeTime(soc)), soc)
    if (i) assert.ok(chargeTime(soc) < chargeTime(soc - .01))
  }
  assert.equal(chargeAtTime(-1), 100)
  assert.equal(chargeAtTime(chargeTime(0) + 1), 0)
})

test('A charge from 20% crosses bulk, taper and finish at the predicted times and currents', () => {
  const { c, p } = connect(20)
  close(c.secondsLeft, total)
  advanceCharger(c, bulk)
  close(p.charge, 80)
  close(c.amps, 140)
  close(c.volts, 43.2)
  advanceCharger(c, taper / 2)
  close(c.amps, 875 * Math.sqrt(.16 * .045))
  close(currentRate(85), .1025)
  close(c.volts, 43.2)
  advanceCharger(c, taper / 2)
  close(p.charge, 90)
  close(c.secondsLeft, finish)
  close(c.amps, 39.375)
  advanceCharger(c, finish / 2)
  close(p.charge, 95)
  close(c.amps, 39.375)
  close(c.volts, 44.55)
  advanceCharger(c, finish / 2)
  assert.equal(c.state, 'full')
  close(c.addedAh, 700)
})

test('Current and stored amp-hours scale with usable capacity while elapsed time to a given SOC stays fixed', () => {
  for (const [truck, health, ah] of [['4250', 100, 1240], ['4250', 70, 868], ['7500', 100, 875], ['7500', 60, 525]]) {
    const { c, p } = connect(20, truck, health)
    close(c.amps, .16 * ah)
    advanceCharger(c, bulk + taper + finish / 2)
    close(p.charge, 95)
    close(c.amps, .045 * ah)
    close(c.addedAh, .75 * ah)
    close(c.secondsLeft, finish / 2)
    assert.equal(p.health, health)
  }
})

test('Over a shift, cabinet current integrates to stored charge without counting as traction use', () => {
  const { c, p } = connect(20, '4250')
  let suppliedAh = 0
  // One-second trapezoids. Stop just before the current cuts off at full.
  for (let i = 0; i < Math.floor(total); i++) {
    const amps = c.amps, charge = p.charge
    advanceCharger(c, 1)
    assert.ok(c.amps > 0 && c.amps <= amps)
    assert.ok(p.charge > charge && p.charge < 100)
    assert.equal(p.amps, -c.amps)
    assert.equal(p.watts, -c.amps * c.volts)
    suppliedAh += (amps + c.amps) / 7200
  }
  close(.90 * suppliedAh, c.addedAh, .00001)
  close(c.addedAh, (p.charge - 20) * p.ah / 100)
  assert.equal(p.usedWh, 0)
})

test('Single steps and 60, 120 or 240 TPS agree across both current transitions', () => {
  for (const boundary of [80, 90]) {
    const start = boundary - .03
    const reference = connect(start)
    advanceCharger(reference.c, 60)
    assert.ok(reference.p.charge > boundary)
    for (const hz of [60, 120, 240]) {
      const { c, p } = connect(start)
      for (let i = 0; i < 60 * hz; i++) advanceCharger(c, 1 / hz)
      close(c.secondsLeft, reference.c.secondsLeft)
      close(c.addedAh, reference.c.addedAh)
      close(c.amps, reference.c.amps)
      close(p.charge, reference.p.charge)
    }
  }
})

test('Starting full or overshooting termination leaves zero current until disconnect', () => {
  assert.equal(currentRate(100), 0)
  for (const start of [0, 99.99, 100]) {
    const { c, p } = connect(start)
    if (start < 100) advanceCharger(c, 12 * 3600)
    assert.equal(c.state, 'full')
    assert.equal(c.secondsLeft, 0)
    assert.equal(p.charge, 100)
    assert.equal(c.amps, 0)
    assert.equal(p.amps, 0)
    assert.equal(p.watts, 0)
    close(c.addedAh, (100 - start) * p.ah / 100)
    const full = structuredClone(c)
    advanceCharger(c, 3600)
    assert.deepEqual(c, full)
    unplug(c)
    assert.equal(c.state, 'standby')
    assert.equal(c.amps, 0)
    assert.equal(p.charge, 100)
  }
})
