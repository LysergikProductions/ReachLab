import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { G, DT } from '../src/spec.js'
import { freight } from '../src/freight.js'
import { stepTank } from '../src/liquid.js'
import { palletBox } from '../src/geometry.js'
import { wake, stockContacts, advanceStock, solvePair } from '../src/stock.js'

// Standalone slab at the centre of the warehouse. Use the live floor
// manifold, coefficient blend, iteration count and sleeping criteria.
function slab({ kind = 'ibc', fill = 50, yaw = 0.33, height = 0, slope = 0, grip = 0.4 } = {}) {
  const p = freight(kind, 2000, { x: 0, y: height, z: 0, yaw, fill })
  if (slope) {
    // Initialize a tilted free surface at a turning point, with zero rate.
    p.slopeZ = slope
    stepTank(p, 0, 0, 0)
  }
  const b = palletBox(p)
  const s = { stock: [b], awake: new Set(), clock: 0, cfg: { slope: 0, palletMu: grip, liquidMotion: true } }
  const a = wake(s, b)
  const step = (ax = 0, az = 0) => {
    if (ax || az) {
      wake(s, b)
      a.v.x += DT * ax
      a.v.z += DT * az
    }
    const c = []
    stockContacts(s, c)
    for (let j = 0; j < 25; j++) for (let k = 0; k < c.length; k++) solvePair(c[j % 2 ? k : c.length - 1 - k])
    advanceStock(s, c)
    s.clock += DT
    return c
  }
  return { s, b, p, a, step }
}
test('Braking and setting down a 500 L tote leaves the skid planted while the water keeps moving', () => {
  const s = new Sim({ spawn: 'mixed', kind: 'ibc', fill: 50, height: 0.45 })
  const id = s.load.uid
  for (let i = 0; i < 144; i++) s.step()
  for (let i = 0; i < 270; i++) s.step({ drive: 1 })
  let base,
    lo = Infinity,
    hi = -Infinity
  for (let i = 0; i < 1300; i++) {
    s.step({ brake: true, lift: i >= 128 ? -1 : 0 })
    if (i <= 400) continue
    const b = s.stock.find((b) => b.p.uid === id)
    assert.ok(b && !s.load && !b.supported)
    const p = b.p
    base ??= { ...p }
    assert.ok(Math.hypot(p.x - base.x, p.y - base.y, p.z - base.z) < 0.00001)
    assert.ok(Math.abs(p.yaw - base.yaw) < 0.00001)
    hi = Math.max(hi, p.sloshZ)
    lo = Math.min(lo, p.sloshZ)
    if (i === 470) {
      const before = JSON.stringify(b.body)
      const other = branch(s)
      const twin = other.stock.find((v) => v.p.uid === id)
      assert.notEqual(twin.body.gripCache, b.body.gripCache)
      for (let k = 0; k < 120; k++) other.step({ brake: true, lift: -1 })
      assert.equal(JSON.stringify(b.body), before)
    }
  }
  assert.ok(hi - lo > 0.035 && lo < 0 && hi > 0)
})
test('Grip reacts to liquid momentum and limits the impulse at each sole contact', () => {
  for (const grip of [0.4, 0.1]) {
    const { p, a, step } = slab({ slope: 0.4, grip })
    let max = 0,
      peak = 0
    for (let i = 0; i < 720; i++) {
      const vx = a.v.x,
        vz = a.v.z,
        rows = step()
      let ix = 0,
        iz = 0
      for (const { normal, t, u, mu } of rows) {
        assert.ok(Math.hypot(t.p, u.p) <= mu * normal.p + 1e-8)
        ix += t.p * t.n.x + u.p * u.n.x
        iz += t.p * t.n.z + u.p * u.n.z
      }
      assert.ok(Math.abs(a.v.x - vx - ix * a.im) < 1e-9)
      assert.ok(Math.abs(a.v.z - vz - iz * a.im) < 1e-9)
      max = Math.max(max, Math.hypot(p.x, p.z))
      peak = Math.max(peak, Math.hypot(ix, iz) / DT)
    }
    assert.ok(peak > 200)
    assert.ok(grip === 0.4 ? max < 0.00001 : max > 0.02, 'base excursion ' + max)
  }
})
test('Free flight preserves horizontal momentum while the shell recoils against the water', () => {
  const { a, p, step } = slab({ height: 2, slope: 0.2 })
  const from = a.com.clone()
  a.v.x = 0.6
  for (let j = 0; j < 80; j++) assert.equal(step().length, 0)
  assert.ok(Math.abs(a.com.x - from.x - 80 * 0.6 * DT) < 1e-10)
  assert.ok(Math.abs(a.com.z - from.z) < 1e-10)
  assert.ok(Math.abs(p.z) > 0.0001)
})
test('Waves decay through turning points before sleep, at several fill levels', () => {
  for (const fill of [10, 50, 90]) {
    const { p, b, s, step } = slab({ fill, slope: 0.15 })
    for (let j = 0; j < 240 * 24 && s.awake.size; j++) {
      step()
      assert.ok(Math.hypot(p.x, p.z) < 0.00001)
    }
    assert.equal(s.awake.has(b), false)
    assert.ok(Math.abs(p.sloshZ) < 0.00035)
  }
})
test('Dry skids stay still below breakaway and slide above it, including on a diagonal', () => {
  for (const ratio of [0.39, 0.41]) {
    const { p, step } = slab({ kind: 'cartons' })
    step()
    for (let j = 0; j < 240; j++) step(ratio * G * Math.SQRT1_2, ratio * G * Math.SQRT1_2)
    const travel = Math.hypot(p.x, p.z)
    assert.ok(ratio < 0.4 ? travel < 0.00015 : travel > 0.2, ratio + ' ' + travel)
  }
})
test('Sliding resistance opposes motion for different pallet orientations and directions', () => {
  for (const yaw of [0, 0.53, Math.PI / 2])
    for (const direction of [0.32, Math.PI / 4, 1.1]) {
      const { a, p, step } = slab({ kind: 'crate', yaw })
      const x = Math.sin(direction),
        z = Math.cos(direction)
      a.v.x = x
      a.v.z = z
      for (let j = 0; j < 180; j++) {
        step()
        if (j === 23) assert.ok(Math.abs(Math.hypot(a.v.x, a.v.z) - (1 - 0.32 * G * 24 * DT)) < 0.0001)
      }
      assert.ok(Math.abs(p.x * z - p.z * x) < 0.00001)
      assert.ok(Math.abs(p.x * x + p.z * z - 0.15724) < 0.0001)
    }
})
