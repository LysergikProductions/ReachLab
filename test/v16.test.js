import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V, PerspectiveCamera } from 'three'
import { ForkFlex, compliance, drop, tangent, thickness, width, heel, requiredLift, tipLocal } from '../src/flex.js'
import { forkGeometry } from '../src/forkmesh.js'
import { Sim } from '../src/physics.js'
import { truck as T, G, DT, DEG } from '../src/spec.js'
import { loadBase, loadRot, face, forkRot } from '../src/inertia.js'
import { truckBoxes, emptyClearance } from '../src/geometry.js'
import { forkCamera } from '../src/cab.js'
import { Predictor } from '../src/forecast.js'
import { sample, csv } from '../src/telemetry.js'

const L = T.forkLength
const close = (x, y, tol = 1e-9) => assert.ok(Math.abs(x - y) < tol, x + ' vs ' + y + ' ± ' + tol)
const advance = (s, sec, u = {}) => {
  for (let i = 0; i < Math.round(sec / DT); i++) s.step(u)
  return s
}
const props = { mass: 2041, depth: 0.6, cargoY: 0.6, lateral: 0 }
test('The symmetric blade matches a closed-form cantilever and the rigid pallet follows its tangent', () => {
  const s = new Sim(props)
  const F = (2041 * 9.80665) / 2,
    a = 0.6,
    EI = 210e9 * ((0.102 * 0.044 ** 3) / 12)
  const dropAtLoad = (F * a ** 3) / (3 * EI),
    angle = Math.atan((F * a * a) / (2 * EI))
  const tip = (F * a * a * (3 * 1.067 - a)) / (6 * EI)
  for (const blade of [s.flex.left, s.flex.right]) {
    close(blade.force, F)
    close(drop(blade, 0), 0)
    close(tangent(blade, 0), 0)
    close(drop(blade, 0.6), dropAtLoad)
    close(blade.tip, tip)
    close(blade.angle, -angle)
    close(tangent(blade, 0.84), tangent(blade, 0.6))
  }
  const centre = s.mass.parts.at(-1).pos
  close(centre.z, -T.head - a - 0.6 * Math.sin(angle))
  close(centre.y, s.h - dropAtLoad + 0.6 * Math.cos(angle))
  close(s.flex.crossSlope, 0)
  close(1000 * tip, 10.271386, 0.000001)
})
test('Tapered section matches independent numerical integration and knee-to-tip bending increases with leverage', () => {
  let last = 0
  for (const a of [0.2, 0.6, 0.75, 0.95, L]) {
    const n = 20000,
      dx = a / n
    let sum = 0
    for (let j = 0; j < n; j++) {
      const t = (j + 0.5) * dx
      sum += ((a - t) * (L - t) * 12 * dx) / (210e9 * width(t) * thickness(t) ** 3)
    }
    close(compliance(L, a), sum, 2e-12)
    const f = new ForkFlex({ ...props, depth: a })
    assert.ok(f.left.tip > last)
    last = f.left.tip
    close(new ForkFlex({ ...props, depth: a, mass: 1020.5 }).left.tip, last * 0.5)
  }
})
test('Asymmetric contacts preserve force and both moments, mirror, and clip at zero tension', () => {
  for (const lateral of [0.05, 0.17, 0.25, 0.38]) {
    const p = { ...props, lateral, dz: 0.06, dx: 0.004 }
    const f = new ForkFlex(p),
      { left: l, right: r } = f
    const F = props.mass * G
    close(l.force + r.force, F)
    close((r.force - l.force) * T.forkOffset, F * Math.min(lateral + 0.004, T.forkOffset))
    close(l.force * l.at + r.force * r.at, F * 0.66)
    assert.ok(l.force >= 0 && r.tip > l.tip && f.crossSlope < 0)
    const g = new ForkFlex({ ...p, lateral: -lateral, dx: -0.004 })
    close(r.tip, g.left.tip)
    close(l.tip, g.right.tip)
    close(f.crossSlope, -g.crossSlope)
    if (lateral > 0.271) assert.equal(l.force, 0)
    for (const side of [-1, 1]) {
      const b = side === 1 ? r : l
      for (let n = 0; n <= 100; n++) {
        const u = 0.06 + (n * (L - 0.06)) / 100
        const y = f.origin.y + f.crossSlope * (side * T.forkOffset - p.dx) - f.slope * (u - 0.66)
        assert.ok(y >= -drop(b, u) - 1e-8)
      }
    }
  }
  const a = new Sim({ ...props, shift: T.side }),
    b = new Sim({ ...props, shift: 0 })
  close(a.flex.left.tip, b.flex.left.tip)
  assert.ok(new Sim({ ...props, tilt: 3 }).flex.left.tip < b.flex.left.tip)
})
test('Swept shank, heel radius, full section, toe and updated mesh share a true-scale unloaded reference', () => {
  const geo = forkGeometry(),
    v = geo.attributes.position
  const initial = v.array.slice()
  const at = (u) =>
    Array.from({ length: v.count }, (_, i) => new V().fromBufferAttribute(v, i)).filter(
      (p) => Math.abs(-p.z - u) < 1e-6,
    )
  const ext = (row, k) => Math.max(...row.map((p) => p[k])) - Math.min(...row.map((p) => p[k]))
  const root = at(heel),
    tip = at(L)
  close(ext(root, 'y'), 0.044, 1e-7)
  close(ext(root, 'x'), 0.102, 1e-7)
  close(ext(tip, 'y'), 0.01, 1e-7)
  close(ext(tip, 'x'), 0.042, 1e-7)
  const arc = heel * (1 - Math.sqrt(0.5))
  assert.ok(at(arc).some((p) => Math.abs(p.y - arc) < 1e-7))
  const f = new ForkFlex({ ...props, lateral: 0.17, depth: 0.89 })
  for (const blade of [f.left, f.right]) {
    geo.userData.bend(blade)
    close(Math.max(...at(L).map((p) => p.y)), -blade.tip, 1e-7)
    assert.ok(geo.attributes.normal.array.every(Number.isFinite))
    close(Math.max(...at(0).map((p) => p.y)), 0.505, 1e-6)
  }
  geo.userData.bend(new ForkFlex().left)
  assert.deepEqual(v.array, initial)
  geo.dispose()
})
test('Tilted contact chords, pallet hull and both projected blade tips follow the loaded profile', () => {
  const s = new Sim({
    ...props,
    tilt: 2,
    depth: 0.85,
    lateral: 0.19,
    shift: -0.04,
    height: 2.2,
    extension: 0.4,
  })
  const boxes = truckBoxes(s),
    cam = new PerspectiveCamera(60, 1.6, 0.01, 80)
  forkCamera(s, cam)
  const levels = [-1, 1].map((side) =>
    s.world(tipLocal(s, side).applyQuaternion(forkRot(s)).add(face(s))).project(cam).y
  )
  for (const side of [-1, 1]) {
    const pieces = boxes.filter((b) => b.forkSide === side)
    assert.ok(pieces.length >= 10)
    const blade = side < 0 ? s.flex.left : s.flex.right
    const toWorld = s.q.clone().multiply(forkRot(s)),
      root = s.world(face(s))
    const end = root.clone().add(new V(side * 0.271, -blade.tip, -L).applyQuaternion(toWorld))
    close(end.clone().project(cam).y, levels[side < 0 ? 0 : 1])
    for (const b of pieces) {
      close(b.l[1] * 2, thickness(b.forkAt))
      close(b.l[0] * 2, width(b.forkAt))
      const point = b.o.clone().addScaledVector(b.e[1], b.l[1]).addScaledVector(b.e[2], -b.l[2])
      point.sub(root).applyQuaternion(toWorld.clone().invert())
      close(point.y, -drop(blade, -point.z))
    }
    assert.ok(pieces.at(-1).l[1] * 2 < 0.011)
  }
  assert.ok(levels[0] > levels[1])
  const hull = boxes.at(-1),
    base = s.world(loadBase(s))
  close(hull.o.distanceTo(base.add(new V(0, 0.605, 0).applyQuaternion(loadRot(s)).applyQuaternion(s.q))), 0)
  close(hull.o.y - hull.b, s.supportGap(0))
})
test('Direct-load minimum height accounts for deck pitch and roll at the heaviest eccentric setting', () => {
  const p = { ...props, mass: 3200, depth: 1, tilt: -3, lateral: 0.38 }
  const h = requiredLift(p)
  const s = new Sim({ ...p, height: h + 0.012 })
  assert.ok(h > 0.2)
  s.q.identity()
  s.o.y = 0
  close(s.supportGap(0), 0.012)
})
test('Lift acceleration, deceleration and settling change the deflection without editing the load', () => {
  const s = new Sim(props),
    initial = s.flex.left.tip
  advance(s, 0.15, { lift: 1 })
  assert.ok(s.flex.left.tip > initial * 1.1)
  advance(s, 0.1, { lift: 1 })
  advance(s, 0.1)
  assert.ok(s.flex.left.tip < initial * 0.95)
  advance(s, 1.5)
  close(s.flex.left.tip, initial, 0.00003)
  assert.equal(s.load.mass, 2041)
})
test('Fine pickup progressively transfers heavy loads, clears the floor and releases without set', () => {
  for (const depth of [0.6, 0.75]) {
    const s = new Sim({ ...props, spawn: 'pick', depth })
    advance(s, 1.75, { drive: 1, fine: true })
    advance(s, 0.75, { brake: true })
    assert.equal(s.flex.left.tip, 0)
    let min = Infinity,
      partial = 0
    for (let i = 0; i < 384; i++) {
      s.step({ lift: 1, fine: true })
      if (s.pickup?.box) min = Math.min(min, s.pickup.box.o.y - s.pickup.box.b)
      else if (s.load) min = Math.min(min, s.supportGap(0))
      if (s.bearingShare > 0 && s.bearingShare < 1) partial++
    }
    assert.ok(partial > 1 && min >= -0.0005 && min < 0.003)
    assert.ok(s.pickup?.state === 'carried' && s.flex.left.tip > 0.01)
    advance(s, 1.8, { lift: -1 })
    advance(s, 0.4)
    assert.equal(s.load, null)
    assert.equal(s.flex.left.tip, 0)
    assert.equal(s.flex.right.force, 0)
    assert.equal(s.firstLift, null)
  }
})
test('Rack placement relieves the blades, and retrieval restores the flex with the shelf underneath', () => {
  const s = new Sim({ ...props, spawn: 'rack', height: 1.96, extension: T.reach })
  advance(s, 1.4, { lift: -1, fine: true })
  assert.equal(s.flex.left.tip, 0)
  close(s.stock.at(-1).p.y, 1.72, 0.0003)
  advance(s, 3, { extend: -1 })
  advance(s, 3, { extend: 1 })
  let min = Infinity
  for (let i = 0; i < 240; i++) {
    s.step({ lift: 1, fine: true })
    if (s.pickup?.box) min = Math.min(min, s.pickup.box.o.y - s.pickup.box.b - 1.72)
    else if (s.load) min = Math.min(min, s.supportGap(1.72))
  }
  assert.ok(min >= -0.0005 && min < 0.004 && s.flex.left.tip > 0.009)
  assert.equal(s.pickup.mass, 2041)
})
test('Predicting mid-lift owns its flex state and agrees with 120 future ticks', () => {
  const s = advance(new Sim({ ...props, depth: 0.87, lateral: -0.17 }), 0.08, { lift: 1 })
  const before = s.flex.clone(),
    u = { lift: 1, extend: 1 }
  const p = new Predictor()
  p.read(s, u)
  assert.notEqual(p.future.flex.left, s.flex.left)
  assert.notEqual(p.future.flex.deck, s.flex.deck)
  assert.deepEqual(s.flex, before)
  advance(s, 0.5, u)
  assert.deepEqual(s.flex, p.future.flex)
  close(s.mass.c.distanceTo(p.future.mass.c), 0)
})
test('Eight SI flex readings follow the original CSV fields and keep the two tip angles separate', () => {
  const s = new Sim({ ...props, lateral: 0.2 })
  const [fields, row] = csv([sample(s, {})])
    .trim()
    .split('\r\n')
    .map((x) => x.split(','))
  assert.equal(fields.length, 169)
  assert.equal(fields[135], 'test_side')
  assert.equal(fields[118], 'deck_roll_deg')
  assert.equal(fields[110], 'forecast_high_lean_s')
  const read = (k) => Number(row[fields.indexOf(k)])
  for (const k of ['left', 'right']) {
    close(read(k + '_tip_drop_mm'), 1000 * s.flex[k].tip, 1e-6)
    close(read(k + '_fork_load_N'), s.flex[k].force, 1e-6)
    close(read(k + '_tip_deg'), s.flex[k].angle / DEG, 1e-6)
  }
  assert.ok(
    read('right_tip_deg') < read('left_tip_deg') && read('deck_pitch_deg') < 0 && read('deck_roll_deg') > 0,
  )
})
test('Unloaded floor clearance follows the taper, including the limiting point behind the tip', () => {
  for (const tilt of [-3, -1, 0, 3]) {
    const s = new Sim({ mass: 0, tilt, height: 0.1 })
    s.q.identity()
    s.o.y = 0
    const tips = truckBoxes(s).filter((b) => b.kind === 'fork')
    const clearance = emptyClearance(tilt * DEG)
    close(clearance, s.h - Math.min(...tips.map((b) => b.o.y - b.b)))
    // The high trunnion lowers the heel ~6.4 mm at full forward tilt.
    // Check the original underside distance relative to that moving heel.
    const toHeel = clearance + face(s).y - s.h
    if (tilt === -3) assert.ok(toHeel > 0.078 && toHeel < 0.08)
  }
})
