import test from 'node:test'
import assert from 'node:assert/strict'
import { Lever, mouseDemand } from '../src/travel.js'
import { Sim } from '../src/physics.js'
import { DT } from '../src/spec.js'

test('travel is measured from the activation height and survives overshoot in either direction', () => {
  const l = new Lever()
  l.tare(390)
  for (const [y, fraction] of [
    [390, 0],
    [290, 0.5],
    [120, 1],
    [290, 0.5],
    [390, 0],
    [440, -0.25],
    [670, -1],
    [440, -0.25],
    [390, 0],
  ]) {
    l.move(y, 200)
    assert.equal(l.pos, fraction)
    assert.equal(l.base, 390)
    assert.equal(l.lift(false, false), 0)
  }
  l.tare(425)
  l.move(405, 80)
  assert.equal(l.pos, 0.25)
  assert.equal(l.base, 425)
})

test('the first reported height is neutral if no position was available on activation', () => {
  const l = new Lever()
  l.move(322, 200)
  assert.equal(l.pos, 0)
  l.move(222, 200)
  assert.equal(l.pos, 0.5)
  l.tare(null)
  l.move(155, 200)
  assert.equal(mouseDemand(l.pos), 0)
})

test('brake repositions neutral and moving the camera preserves the current command', () => {
  const l = new Lever()
  l.tare(270)
  l.move(150, 200)
  l.move(490, 200, true)
  l.move(410, 200, true)
  assert.equal(l.pos, 0)
  l.move(460, 200)
  assert.equal(l.pos, -0.25)
  l.press(4)
  l.move(260, 200, false, true)
  assert.equal(l.pos, -0.25)
  assert.equal(l.lift(false, false), 0)
  l.release(4)
  l.move(210, 200)
  assert.equal(l.pos, 0)
})

test('the two buttons and arrow keys combine without doubling or latching a lift command', () => {
  const l = new Lever()
  assert.equal(l.lift(true, false), 1)
  assert.equal(l.lift(false, true), -1)
  for (const [button, direction] of [
    [1, 1],
    [2, -1],
  ]) {
    l.press(button)
    for (let n = 0; n < 100; n++) assert.equal(l.lift(false, false), direction)
    assert.equal(l.lift(direction === 1, direction === -1), direction)
    assert.equal(l.lift(direction !== 1, direction !== -1), 0)
    l.release(button)
    assert.equal(l.lift(false, false), 0)
  }
  l.press(1)
  l.press(2)
  assert.equal(l.lift(false, false), 0)
  l.release(1)
  assert.equal(l.lift(false, false), -1)
  l.release(2)
  assert.equal(l.lift(false, false), 0)
})

test('travel changes during a held lift and cancelling clears held buttons and pending clicks', () => {
  const l = new Lever()
  l.tare(350)
  l.press(1)
  l.move(250, 200)
  assert.ok(mouseDemand(l.pos) > 0)
  assert.equal(l.lift(false, false), 1)
  l.cancelButtons()
  assert.equal(l.lift(false, false), 0)
  l.press(2)
  l.release(2)
  l.cancelButtons()
  assert.equal(l.lift(false, false), 0)
  assert.equal(l.lift(false, true), -1)
})

test('quick clicks between frames nudge the forks through the normal hydraulic ramp', () => {
  const s = new Sim()
  const l = new Lever()
  for (const [button, sign] of [
    [1, 1],
    [2, -1],
  ]) {
    const initial = s.h
    l.press(button)
    l.release(button)
    for (let n = 0; n < Math.round(0.4 / DT); n++) s.step({ lift: l.lift(false, false) })
    const change = (s.h - initial) * sign
    // The raise valve takes up pressure before motion. Return flow opens directly.
    const target = sign > 0 ? 0.0018 : 0.00889
    assert.ok(Math.abs(change-target) < 0.0001, 'fork change ' + change + ' m')
    assert.equal(l.lift(false, false), 0)
    assert.ok(Math.abs(s.act.h) < 1e-10)
  }
})
