import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { createReachDisplay, createDockDisplay } from '../src/reachDisplay.js'
import { dockTruck } from '../src/spec.js'

// Capture the LCD drawing commands without rendering the rest of the cab.
function instrument(create = createReachDisplay) {
  const old = globalThis.document
  let frame, path, display
  const ctx = new Proxy({
    beginPath() { path = [] },
    moveTo(x, y) { path.push([x, y]) },
    lineTo(x, y) { path.push([x, y]) },
    stroke() { if (path.length === 4) frame.outline = path },
    fill() { frame.fill = path; frame.colour = this.fillStyle },
    fillText(str, x, y) { frame?.labels.set(str, [x, y]) },
    fillRect(...rect) { frame?.rects.push(rect) },
  }, { get: (t, k) => t[k] ?? (() => {}) })
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  try { display = create(new Group()) }
  finally { if (old) globalThis.document = old; else delete globalThis.document }
  return (kmh, preview = false, controls = {}) => {
    frame = { labels: new Map(), rects: [] }
    display.update({
      speed: kmh / 3.6, groundSpeed: Math.abs(kmh) / 3.6,
      pack: { charge: 99, volts: 32.3 }, steer: 0, ...controls,
    }, { h: .20, netKg: 3251, tilt: -4 }, preview)
    return frame
  }
}

test('7500 speed triangle fills linearly across its width in both directions', () => {
  const draw = instrument()
  for (const preview of [false, true]) {
    const stopped = draw(0, preview)
    assert.ok(stopped.labels.has('7500'))
    assert.equal(stopped.fill, undefined)
    assert.ok(stopped.labels.has('0.0'))
    const [[x, y], [right, top]] = stopped.outline
    for (const kmh of [3.225, -6.45, 6.46, 6.54, 11.6, -12.9, 14]) {
      const frame = draw(kmh, preview)
      assert.ok(frame.labels.has(Math.abs(kmh).toFixed(1)))
      assert.ok(frame.labels.has(kmh < 0 ? 'R' : 'F'))
      assert.equal(frame.colour, '#f2f4f1')
      const [start, [edge, upper], [end, lower]] = frame.fill
      const fraction = Math.min(1, Math.abs(kmh) / 12.9)
      assert.deepEqual(start, [x, y])
      assert.equal(end, edge)
      assert.equal(lower, y)
      assert.ok(Math.abs((edge - x) / (right - x) - fraction) < 1e-8)
      assert.ok(Math.abs((y - upper) / (y - top) - fraction) < 1e-8)
    }
  }
})

test('4250 speed triangle uses the Dockstocker’s fixed maximum and the Ground reading during tight turns', () => {
  assert.equal(dockTruck.travelMax, 3.57632)
  const draw = instrument(createDockDisplay)
  for (const preview of [false, true]) {
    const stopped = draw(0, preview, { wheels: [{ tread: 2 }, { tread: 1 }] })
    assert.ok(stopped.labels.has('4250'))
    assert.ok(!stopped.labels.has('7500'))
    assert.ok(stopped.labels.has('0.0'))
    assert.equal(stopped.fill, undefined)
    const [[x, y], [right, top]] = stopped.outline
    for (const part of [.25, -.5, .75, -1, 1.1]) {
      const sign = Math.sign(part)
      const kmh = part * dockTruck.travelMax * 3.6
      const frame = draw(kmh, preview, {
        // During a tight turn, tread speeds, chassis longitudinal speed
        // and the live cap can all differ from the speed over ground.
        steer: sign * 1.33, speed: sign * .23, limit: 1.2,
        wheels: [{ tread: .1 }, { tread: -1.1 }],
      })
      assert.ok(frame.labels.has(Math.abs(kmh).toFixed(1)))
      assert.ok(frame.labels.has(part < 0 ? 'R' : 'F'))
      assert.equal(frame.colour, '#f2f4f1')
      const [, [edge, upper]] = frame.fill
      const fraction = Math.min(1, Math.abs(part))
      assert.ok(Math.abs((edge - x) / (right - x) - fraction) < 1e-8)
      assert.ok(Math.abs((y - upper) / (y - top) - fraction) < 1e-8)
    }
  }
})

test('7500 preview reflows live gauges around the camera even when speed is unchanged', () => {
  const draw = instrument()
  const normal = draw(1.2)
  const preview = draw(1.2, true)
  assert.ok(preview.rects.some(([x,y,w,h]) => x === 402 && y === 9 && w === 352 && h === 198))
  for (const [label, [x,y]] of preview.labels)
    assert.ok(x < 394 || y > 212, label + ' would be hidden by video')
  for (const label of ['DRIVE', 'F', '1.2', 'km/h', '0.20 m', '3251 kg', '99%', '32.3 V', '-4.0°', '0°'])
    assert.ok(preview.labels.has(label), label)
  assert.deepEqual(draw(1.2), normal)
})
