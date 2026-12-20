import test from 'node:test'
import assert from 'node:assert/strict'
import { PerformanceWindow, wirePerformance } from '../src/performanceMeter.js'

test('FPS counts new draws independently of completed live ticks', () => {
  const window = new PerformanceWindow()
  assert.deepEqual(window.sample(100, 18, 72, 1), { fps: null, tps: null, target: 240 })
  assert.equal(window.sample(200, 24, 96, 1), null)
  assert.deepEqual(window.sample(1100, 78, 312, 1), { fps: 60, tps: 240, target: 240 })
  assert.deepEqual(window.sample(2100, 78, 552, 1), { fps: 0, tps: 240, target: 240 })
})

test('the real duration of a stall counts even when the physics bank is capped', () => {
  const window = new PerformanceWindow()
  for (let i = 0; i <= 4; i++) window.sample(i * 250, i * 15, i * 60, 1)
  assert.deepEqual(window.sample(2500, 61, 270, 1), { fps: 1, tps: 20, target: 240 })
  assert.deepEqual(window.sample(3500, 121, 510, 1), { fps: 60, tps: 240, target: 240 })
})

test('slow motion and a fresh run replace the previous measurement window', () => {
  const window = new PerformanceWindow()
  let ms = 0, frames = 0, ticks = 0
  for (const [speed, target] of [[1, 240], [0.5, 120], [0.25, 60], [0.1, 24]]) {
    assert.deepEqual(window.sample(ms, frames, ticks, speed), { fps: null, tps: null, target })
    const reading = window.sample(ms += 500, frames += 30, ticks += target / 2, speed)
    assert.deepEqual(reading, { fps: 60, tps: target, target })
  }
  assert.deepEqual(window.sample(ms + 16, frames + 1, 0, 0.1), { fps: null, tps: null, target: 24 })
})

test('opt-in display clears stale readings on pause, manual stepping and resets', () => {
  const panel = { classList: { toggle(key, on) { panel[key] = on } } }
  const toggle = {}
  const fields = { showPerformance: toggle, performanceMeter: panel, fpsValue: {}, tpsValue: {}, tpsTarget: {} }
  const sample = wirePerformance(id => fields[id])
  const read = () => [fields.fpsValue.textContent, fields.tpsValue.textContent, fields.tpsTarget.textContent, panel.behind]
  assert.equal(panel.hidden, true)
  sample(0, 0, 0, 1, true)
  toggle.checked = true
  toggle.onchange()
  sample(2000, 50, 100, 1, true)
  assert.deepEqual(read(), ['—', '—', '240', false])
  sample(3000, 90, 260, 1, true)
  assert.deepEqual(read(), ['40', '160', '240', true])
  sample(3010, 91, 262, 1, false)
  sample(3500, 92, 270, 1, false)
  assert.deepEqual(read(), ['—', '—', '240', false])
  sample(9000, 93, 270, 1, true)
  sample(9500, 123, 390, 1, true)
  assert.deepEqual(read(), ['60', '240', '240', false])
  sample(14000, 125, 420, 1, true, true)
  assert.deepEqual(read(), ['—', '—', '240', false])
  toggle.checked = false
  toggle.onchange()
  assert.equal(panel.hidden, true)
})
