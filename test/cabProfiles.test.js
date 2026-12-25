import test from 'node:test'
import assert from 'node:assert/strict'
import { CabProfiles, cabDefaults } from '../src/cabProfiles.js'
import { CabTurn } from '../src/cabTurn.js'
import { setPhysicsRate, TPS } from '../src/spec.js'

const trucks = ['5500', '7500', '4250']
const kph = x => x / 3.6

for (const truck of trucks) {
  const fov = truck === '7500' ? 98 : 90
  test(truck + ' • fresh cab and lens reset both use ' + fov + '°', () => {
    assert.equal(cabDefaults(truck).cabFov, fov)
    assert.equal(new CabProfiles().get(truck).cabFov, fov)
  })
  const picker = truck === '5500'
  const forward = picker ? -.3 : 1.5
  const reverse = picker ? 1.5 : -3
  test(truck + ' • direction changes at each signed boundary only after the 50 ms dwell', () => {
    const previous = TPS
    try {
      for (const hz of [60,120,240]) {
        setPhysicsRate(hz)
        const c = new CabTurn(truck), s = { picker, limit: 3 }
        for (const speed of [forward, reverse]) {
          const direction = Math.sign(speed)
          const below = kph(speed - direction * .001)
          c.reset(0, -direction, s)
          assert.equal(c.directionAt(below, s), 0)
          assert.equal(c.directionAt(kph(speed), s), direction)
          assert.equal(c.directionAt(kph(speed + direction * .001), s), direction)
          const observe = (kmh, ticks) => {
            for (let i = 0; i < ticks; i++) c.observe(kph(kmh), s)
          }
          observe(speed, hz / 20 - 1)
          c.observe(below, s)
          observe(speed, hz / 20 - 1)
          assert.equal(c.pending, 0)
          observe(speed, 1)
          assert.equal(c.pending, direction)
          assert.equal(c.remaining, Math.round(.8 * hz))
          observe(-4 * direction, Math.round(.8 * hz))
          assert.equal(c.direction, direction)
          observe(-4 * direction, hz / 20)
          assert.equal(c.direction, -direction)
        }
      }
    } finally { setPhysicsRate(previous) }
  })
}

test('5500 • low tractor speed stays at 0.3 km/h and fork turn remains reachable at height', () => {
  const c = new CabTurn('5500'), s = {picker:true, limit:kph(1.609)}
  assert.equal(c.directionAt(kph(-.299), s, true), 0)
  assert.equal(c.directionAt(kph(-.3), s, true), -1)
  assert.equal(c.directionAt(.8 * s.limit - .001, s), 0)
  assert.equal(c.directionAt(.8 * s.limit, s), 1)
  s.limit = kph(10.4)
  assert.equal(c.directionAt(kph(1.499), s, true), 0)
  assert.equal(c.directionAt(kph(1.5), s, true), 1)
})

test('Cab preferences retain independent values without storage access', t => {
  Object.defineProperty(globalThis, 'localStorage', {configurable:true, get() { throw Error('unavailable') }})
  t.after(() => { delete globalThis.localStorage })
  const p = new CabProfiles()
  for (const truck of trucks) assert.deepEqual(p.get(truck), cabDefaults(truck))
  p.save('5500', 'cabFov', 92)
  p.save('7500', 'turnCooldown', 0)
  p.save('4250', 'turnForwardSpeed', 2.2)
  assert.deepEqual(p.get('5500'), {...cabDefaults('5500'), cabFov:92})
  assert.deepEqual(p.get('7500'), {...cabDefaults('7500'), turnCooldown:0})
  assert.deepEqual(p.get('4250'), {...cabDefaults('4250'), turnForwardSpeed:2.2})
})

test('Saved settings are validated independently, including a zero cooldown', t => {
  const store = new Map()
  globalThis.localStorage = {getItem: k => store.get(k) ?? null, setItem: (k,v) => store.set(k,v)}
  t.after(() => { delete globalThis.localStorage })
  const p = new CabProfiles()
  p.save('5500', 'cabFov', 120)
  p.save('5500', 'turnForwardSpeed', 0)
  p.save('5500', 'turnCooldown', 0)
  p.save('4250', 'autoLook', true)
  p.save('7500', 'turnReverseSpeed', 'NaN')
  const loaded = new CabProfiles()
  assert.deepEqual(loaded.get('5500'), {...cabDefaults('5500'), turnCooldown:0})
  assert.deepEqual(loaded.get('7500'), cabDefaults('7500'))
  assert.deepEqual(loaded.get('4250'), {...cabDefaults('4250'), autoLook:true})
})
