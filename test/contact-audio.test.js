import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { palletBox } from '../src/geometry.js'
import { wake } from '../src/stock.js'
import { truck as T } from '../src/spec.js'

function run(s, ticks, u = {}) {
  for (let i = 0; i < ticks; i++) s.step(u)
  return s
}

test('Grounded blades report slip along concrete only while loaded, without duplicating the floor clang', () => {
  const s = new Sim({ mass: 0, height: 0.24, tilt: -3 })
  run(s, 245, { lift: -1 })
  assert.equal(s.floorHits, 1)
  assert.ok(s.bladeNormal > 4400 && s.bladeNormal < 4600)
  assert.ok(s.bladeSlip < 0.001 && Math.abs(s.bladePan) <= 1 && Math.abs(s.floorPan) <= 1)
  run(s, 180, { drive: 1, fine: true })
  assert.ok(s.bladeNormal > 4400 && s.bladeSlip > 0.5)
  assert.ok(Math.abs(s.bladeSlip - s.groundSpeed) < 0.02)
  run(s, 100, { lift: 1 })
  assert.equal(s.bladeNormal + s.bladeSlip + Math.abs(s.bladePan), 0)
  assert.equal(s.hitCount, 0)
  assert.equal(s.floorHits, 1)
})

test('Empty steel landing on the shelf rings once and never sounds like the floor', () => {
  const s = new Sim({ spawn: 'rack', mass: 0, height: 1.95, extension: T.reach })
  run(s, 350, { lift: -1 })
  assert.equal(s.hitCount, 1)
  assert.equal(s.hitKind, 'steel')
  assert.ok(s.hitStrength > 0.2 && s.hitStrength <= 1 && Math.abs(s.hitPan) <= 1)
  assert.ok(s.underForce > 4000)
  assert.equal(s.bladeNormal + s.bladeSlip + s.floorHits, 0)
})

test('One tip engaging the deck makes one directional wood contact even while it bends', () => {
  for (const side of ['left', 'right']) {
    const s = new Sim({ spawn: 'pick', mass: 2041, testInsertion: 0.12, testSide: side })
    run(s, 190, { lift: 1, fine: true })
    assert.equal(s.hitKind, 'wood')
    assert.equal(s.hitCount, 1)
    assert.equal(s.hitPan, side === 'left' ? -1 : 1)
    assert.ok(s.hitStrength > 0 && s.hitStrength < 0.55)
    assert.equal(s.bladeNormal + s.bladeSlip + s.floorHits, 0)
  }
})

test('An independent pallet landing on concrete makes one wood hit, without advancing the live world in preview', () => {
  const s = new Sim({ mass: 0 })
  const p = palletBox({
    id: 2222,
    x: 0,
    y: 1.5,
    z: 3,
    mass: 650,
    depth: 0.6,
    lateral: 0,
    cargoY: 0.6,
    yaw: 0,
  })
  s.stock.push(p)
  wake(s, p)
  const preview = run(branch(s), 320)
  assert.equal(s.hitCount, 0)
  run(s, 320)
  assert.equal(s.hitCount, 1)
  assert.equal(preview.hitStrength, s.hitStrength)
  assert.equal(s.hitKind, 'wood')
  assert.ok(s.hitStrength > 0.85 && s.hitPan > 0)
  assert.equal(s.floorHits, 0)
})

test('Rear chassis hitting a wall produces a body thump after silent travel', () => {
  const s = new Sim({ height: 0.22, mass: 0 })
  s.com.z += 73  // 2 m from the expanded south wall
  s.o.z += 73
  run(s, 270, { drive: -1 })
  assert.equal(s.hitCount, 0)
  for (let i=0; i<360 && !s.hitCount; ++i) s.step({drive:-1})
  assert.equal(s.hitCount, 1)
  assert.equal(s.hitKind, 'body')
  assert.ok(s.hitStrength > 0.7)
  assert.ok(s.recover())
  assert.equal(s.hitCount, 1)
  assert.equal(s.bladeNormal + s.bladeSlip + s.hitStrength, 0)
})
