import test from 'node:test'
import assert from 'node:assert/strict'
import { G, DT, palletPocket, clamp } from '../src/spec.js'
import {
  TARE,
  CAPACITY,
  TANK_FLOOR as F,
  TANK_HEIGHT as H,
  TANK_WIDTH as W,
  TANK_DEPTH as D,
  initTank,
  stepTank,
} from '../src/liquid.js'

const close = (v, expected, tolerance = 1e-10) =>
  assert.ok(Math.abs(v - expected) <= tolerance, v + ' vs ' + expected)

test('IBC gross mass, rest centroid and inertia depend on water quantity and include one tare', () => {
  const empty = initTank({ id: 17, x: -2 }, -1)
  const half = initTank({ fill: 50 })
  const full = initTank({}, 110)
  assert.equal(empty.id, 17)
  assert.equal(empty.x, -2)
  assert.deepEqual([empty.mass, half.mass, full.mass], [60, 560, 1060])
  close(W * D * H * 1000, CAPACITY)
  for (const p of [empty, half, full]) {
    const h = (H * p.fill) / 100
    const kg = p.mass - TARE
    const y = (27 * 0.075 + 33 * (F + H / 2) + kg * (F + h / 2)) / p.mass
    close(p.cargoY + palletPocket, y)
    close(p.surfaceY, F + h)
    const y2 =
      (27 * (0.15 ** 2 / 3) + 33 * (F ** 2 + F * H + H ** 2 / 3) + kg * (F ** 2 + F * h + h ** 2 / 3)) /
      p.mass
    close(p.inertiaH ** 2 / 12, y2 - y ** 2)
    assert.ok(p.inertiaW > 0 && p.inertiaD > p.inertiaW)
  }
  assert.ok(half.inertiaH < full.inertiaH)
  for (const p of [empty, full]) {
    const original = { ...p }
    for (let i = 0; i < 180; i++) stepTank(p, G, G, -G)
    assert.deepEqual(p, original)
  }
})

test('Steady acceleration inclines the surface opposite travel acceleration and raises the water centre', () => {
  const p = initTank({}, 50)
  const h = H / 2
  for (let i = 0; i < 30 / DT; i++) stepTank(p, 0.16 * G, 0.8 * G, -0.08 * G)
  close(p.slopeX, -0.2, 1e-7)
  close(p.slopeZ, 0.1, 1e-7)
  const fraction = 500 / 560
  close(p.lateral, (fraction * -0.2 * W ** 2) / (12 * h), 1e-7)
  close(0.6 - p.depth, (fraction * 0.1 * D ** 2) / (12 * h), 1e-7)
  close(p.cargoY - p.levelCargoY, (fraction * ((0.2 * W) ** 2 + (0.1 * D) ** 2)) / (24 * h), 1e-7)
})

test('A pulse rings down with the rectangular first-mode period and isolated forecast state', () => {
  for (const [field, span] of [
    ['slopeX', W],
    ['slopeZ', D],
  ]) {
    const p = initTank({}, 45)
    const expectedOmega = Math.sqrt(G * (Math.PI / span) * Math.tanh((Math.PI * H * 0.45) / span))
    const period = (2 * Math.PI) / (expectedOmega * Math.sqrt(1 - 0.14 ** 2))
    for (let i = 0; i < 24; i++) stepTank(p, -G / 5, G, -G / 5)
    const copy = { ...p },
      branch = { ...p }
    const crossings = []
    let previous = branch[field]
    for (let i = 1; i < 12 / DT; ++i) {
      stepTank(branch, 0, G, 0)
      if (previous > 0 && branch[field] <= 0) crossings.push(i * DT)
      previous = branch[field]
    }
    assert.deepEqual(p, copy)
    assert.ok(crossings.length > 3)
    close(crossings[1] - crossings[0], period, 0.009)
    assert.ok(Math.abs(branch[field]) < 0.0001)
  }
})

test('Independent quadrature checks liquid volume and centre when corners uncover or hit the lid', () => {
  const n = 240
  for (const [fill, a, b] of [
    [20, 0.4, 0.3],
    [8, 0.3, -0.3],
    [90, 0.4, 0.4],
    [1, -0.4, -0.4],
    [99.9, 0.5, 0],
    [2, 0.1, 0.7],
    [30, 0.72, 0.1],
    [45, 0.48, 0.38],
    [10, 0, -0.6],
  ]) {
    const p = initTank({}, fill)
    p.slopeX = a
    p.slopeZ = b
    stepTank(p, 0, 0, 0)
    let mass = 0,
      mx = 0,
      my = 0,
      mz = 0
    for (let i = 0; i < n; ++i) {
      const x = W * ((i + 0.5) / n - 0.5)
      for (let j = 0; j < n; ++j) {
        const z = D * ((j + 0.5) / n - 0.5)
        const h = clamp(p.surfaceY - F + x * p.slopeX + z * p.slopeZ, 0, H)
        const kg = (1000 * W * D * h) / (n * n)
        mass += kg
        mx += x * kg
        my += (F + h / 2) * kg
        mz += z * kg
      }
    }
    close(mass + TARE, p.mass, 0.003)
    close(mx / p.mass, p.lateral, 0.00002)
    close(mz / p.mass, 0.6 - p.depth, 0.00002)
    close((my + 27 * 0.075 + 33 * (F + H / 2)) / p.mass, p.cargoY + palletPocket, 0.00002)
  }
})

test('Repeated shocks, free fall and inversion keep the liquid state bounded with constant gross mass', () => {
  for (const f of [0.01, 1, 15, 50, 99, 99.99]) {
    const p = initTank({}, f)
    const mass = p.mass
    for (let i = 0; i < 1200; ++i) {
      const g = i < 400 ? G : i < 650 ? 0 : i < 750 ? -G : G * 3
      stepTank(p, Math.cos(i / 35) * 10 * G, g, Math.sin(i / 30) * 8 * G)
      assert.equal(p.mass, mass)
      assert.ok(Math.abs(p.slopeX) * W + Math.abs(p.slopeZ) * D <= H + 1e-10)
      assert.ok(Math.abs(p.sloshX) < W * 0.5 && Math.abs(p.sloshZ) < D * 0.5)
      assert.ok(p.cargoY >= p.levelCargoY - 1e-10 && p.cargoY + palletPocket < F + H)
    }
    initTank(p, f)
    assert.ok(!p.slopeX && !p.slopeZ && !p.rateX && !p.rateZ)
  }
})
