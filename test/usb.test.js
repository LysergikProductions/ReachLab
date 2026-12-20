import test from 'node:test'
import assert from 'node:assert/strict'
import { calibrationIssue, profile, readUSB, scaleAxis } from '../src/usb.js'

const pad = (index, axes = 2, buttons = 8) => ({
  index, id: 'Test pad ' + index, connected: true, axes: Array(axes).fill(0),
  buttons: Array.from({ length: buttons }, () => ({ pressed: false })),
})
const calibrated = p => ({ ...profile(p), marks: [[-1, 0, 1], [1, 0, -1]] })
const address = p => ({ index: p.index, id: profile(p).id })
const pick = (p, c) => calibrationIssue(c, readUSB([p], c))

test('USB handle maps asymmetric, inverted and short-throw axes independently', () => {
  const a = [.5, .2, -.6]
  assert.equal(scaleAxis(.5, a, .04), -1)
  assert.equal(scaleAxis(-.6, a, .04), 1)
  assert.equal(scaleAxis(-1, a, .04), 1)
  assert.equal(scaleAxis(.2, a, .04), 0)
  assert.equal(scaleAxis(.21, a, .04), 0)
  assert.equal(scaleAxis(.18, a, .04), 0)
  assert.ok(Math.abs(scaleAxis(.365, a, .1) + .5) < 1e-10)
  assert.ok(Math.abs(scaleAxis(-.24, a, .1) - .5) < 1e-10)
})

test('USB calibration requires six readings, unique axes/buttons, adequate range and neutral', () => {
  const p = pad(0), c = profile(p)
  assert.match(pick(p, c), /6 positions/)
  c.marks = [[-1, 0, -.3], [1, 0, -1]]
  assert.match(pick(p, c), /end points/)
  c.marks[0] = [-.01, 0, .01]
  assert.match(pick(p, c), /end points/)
  c.marks[0] = [-.5, 0, .5]
  c.axes[1] = 0
  assert.match(pick(p, c), /different axis/)
  c.axes[1] = 1
  c.buttons[7] = 1
  assert.match(pick(p, c), /once/)
  c.buttons[7] = 8
  p.buttons[2].pressed = true
  assert.match(pick(p, c), /Release/)
  p.buttons[2].pressed = false
  p.axes[0] = .4
  assert.match(pick(p, c), /Centre/)
  p.axes[0] = 0
  assert.equal(pick(p, c), '')
})

test('USB button pairs cancel opposed inputs without arming the neutral interlock', () => {
  const p = pad(0), c = calibrated(p)
  for (const b of [0, 2, 5, 6]) p.buttons[b].pressed = true
  let u = readUSB([p], c)
  assert.deepEqual([u.extend, u.tilt, u.side, u.honk, u.brake], [1, 1, 1, true, false])
  for (const b of [1, 3, 4]) p.buttons[b].pressed = true
  p.buttons[6].pressed = false
  u = readUSB([p], c)
  assert.deepEqual([u.extend, u.tilt, u.side, u.honk, u.neutral], [0, 0, 0, false, false])
})

test('USB reads the handle, wheel and independent released-to-brake switch as one input', () => {
  const p = pad(0), w = pad(3, 1, 0), f = pad(5, 0, 1), c = calibrated(p)
  c.wheel = { ...address(w), axis: 0, marks: [-1, 0, 1] }
  c.pedal = { ...address(f), button: 1, hold: true }
  const devices = [p, null, w, f]
  let u = readUSB(devices, c)
  assert.equal(calibrationIssue(c, u), '')
  assert.equal(u.brake, true)
  assert.equal(u.steer, 0)
  f.buttons[0].pressed = true
  w.axes[0] = -1
  p.axes = [1, -1]
  u = readUSB(devices, c)
  assert.deepEqual([u.steer, u.drive, u.lift, u.brake], [-1, 1, 1, false])
  c.pedal.hold = false
  assert.equal(readUSB(devices, c).brake, true)
  c.pedal.hold = true
  assert.equal(readUSB([p, w], c), null)
  assert.equal(readUSB([p, f], c), null)
  w.connected = false
  assert.equal(readUSB(devices, c), null)
  w.connected = true
  w.id = 'different device in the same slot'
  assert.equal(readUSB(devices, c), null)
})

test('USB compatibility with 2.3 calibrations, invalid samples and changed controller layout', () => {
  const p = pad(0), old = calibrated(p)
  delete old.wheel
  delete old.pedal
  old.buttons[7] = 8
  const c = profile(p, old)
  assert.equal(c.buttons[7], 8)
  assert.equal(pick(p, c), '')
  p.axes[0] = NaN
  assert.equal(readUSB([p], c), null)
  p.axes = [0, 0, 0]
  assert.equal(readUSB([p], c), null)
  assert.match(pick(p, profile(p, old)), /positions/)
  p.axes = [0, 0]
  const corrupt = { ...old, dead: .5 }
  assert.match(pick(p, profile(p, corrupt)), /positions/)
})
