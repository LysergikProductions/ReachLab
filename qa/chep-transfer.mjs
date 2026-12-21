// A continuous drive using the same controls as the live simulation.
// The only preset is a 4250 aligned with the first left stack at Dock 11.
import assert from 'node:assert/strict'
import { settleStart } from '../src/circuit.js'
import { Sim } from '../src/physics.js'
import { G, TPS, clamp, setPhysicsRate } from '../src/spec.js'
import { aboard, chepVan, empty7, empty9, laneZ, receipt } from '../src/shipment.js'

setPhysicsRate(60)
const s = new Sim({ spawn: 'trailer', snow: true, deadman: 'immediate' })
s.o.z = laneZ(false, chepVan)
s.com.copy(s.world(s.mass.c))
settleStart(s)
const stack = s.stock.filter(b => b.p.chepLot === 1)
const x = stack[0].o.x
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const west = Math.PI / 2
const offCentre = () => s.o.z - Math.cos(s.yaw()) * s.spec.wheelbase - empty9.centre
const guide = (drive, angle) => ({
  drive, steer: clamp(2 * wrap(s.yaw() - angle) * Math.sign(drive), -.22, .22),
})
const aim = drive => () => guide(drive, west - clamp(.4 * offCentre(), -.26, .26))
function driveFor(seconds, input = {}, until) {
  for (let i = 0; i < Math.round(seconds * TPS); i++) {
    if (until?.()) return
    s.step(typeof input === 'function' ? input() : input)
  }
  if (until) assert.ok(until(), 'Timed out waiting for ' + until)
}
function checkStack(place) {
  assert.equal(s.supportedKg, 435)
  assert.equal(s.borne.length, 15)
  assert.ok(stack.every(b => s.awake.has(b) && b.e[1].y > .99))
  assert.equal(receipt(s, chepVan).inside, 345)
  console.log(place, '·', s.supportedKg, 'kg on forks')
}

driveFor(12, { drive: .55 }, () => s.o.x < x + 6.5)
driveFor(12, { drive: .14, center: true }, () => s.o.x < x + 2.65)
driveFor(1.1, { brake: true })
driveFor(4, { lift: 1, fine: true }, () => s.h > .28)
driveFor(.7)
checkStack('Dock 11')

// Back out in two arcs. Cross the apron in reverse and turn back to
// face the doors, using the front axle as the steering reference.
driveFor(18, { drive: -.22 }, () => s.o.x > -7)
driveFor(14, () => guide(-.28, Math.PI), () => Math.abs(wrap(s.yaw() - Math.PI)) < .018)
driveFor(15, () => guide(-.27, Math.PI), () => offCentre() < 4.25)
driveFor(14, () => guide(-.26, west), () => Math.abs(wrap(s.yaw() - west)) < .014)
driveFor(4, { drive: -.16, center: true }, () => s.o.x > 3)
driveFor(1, { drive: -.05 })
driveFor(.9, { brake: true })
checkStack('Receiving floor')

driveFor(24, aim(.32), () => s.o.x < -11.8)
driveFor(22, aim(.16), () => s.o.x < -22)
driveFor(.8, { drive: .07 })
driveFor(.8, { drive: .03 })
driveFor(1, { brake: true })
checkStack('Dock 09')
assert.equal(aboard(s, empty9).count, 0)
driveFor(4, { lift: -1, fine: true }, () => s.h < .092)
driveFor(1)
driveFor(8, { drive: -.14 }, () => s.o.x > -19)
driveFor(1, { brake: true })

const load = aboard(s, empty9)
assert.equal(load.count, 15)
assert.equal(load.total, 435)
assert.ok(stack.every(b => load.boxes.includes(b) && !s.awake.has(b) && b.e[1].y > .999))
assert.equal(aboard(s, empty7).count, 0)
assert.equal(s.supportedKg, 0)
assert.ok(Math.abs(s.empty9Bed.cargoN / G - 435) < .01)
assert.ok(Math.abs(s.chepBed.cargoN / G - 10005) < .01)
console.log('PASS · 15 original pallets on the outbound deck · 435 kg')
