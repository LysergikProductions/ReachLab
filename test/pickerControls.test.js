import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { DT, TPS, setPhysicsRate } from '../src/spec.js'
import { Lever, mouseDemand, travelInput } from '../src/travel.js'
import { SteeringKeys } from '../src/steeringKeys.js'
import { profile, readUSB } from '../src/usb.js'
import { orderStatus, pickerSwitch } from '../src/picker.js'
import { ReachButtons } from '../src/reachButtons.js'

setPhysicsRate(120)
const keyboard = (s, direction) => travelInput(s, direction, {on:false})
const W = 1, S = -1

// Solver drive is positive toward the forks on all three trucks.
for (const [truck, forward] of [['5500', -1], ['7500', 1], ['4250', 1]]) {
  const make = () => new Sim({truck, spawn:'open', mass:0, height:.17})

  test(truck + ' • keyboard, mouse and calibrated USB agree on travel and neutral', () => {
    const s = make(), mouse = new Lever()
    const pad = {index:0, id:'Handle', axes:[0,0], buttons:[]}
    const calibration = {...profile(pad), marks:[[1,0,-1], [-1,0,1]]}
    mouse.on = true
    mouse.tare(100)
    for (const direction of [W, S, 0]) {
      const drive = direction * forward || 0
      assert.deepEqual(keyboard(s, direction), {drive, joystick:null})

      // A half throw gives full visual travel to that position, with a
      // smaller progressive speed request. Mouse overrides the keyboard.
      mouse.move(100 - 50 * direction, 100)
      mouse.command = mouseDemand(mouse.pos)
      assert.deepEqual(travelInput(s, direction === W ? S : W, mouse), {
        drive:drive * mouseDemand(.5), joystick:drive * .5,
      })

      // Calibrated forward is raw -1. USB wins even at neutral.
      pad.axes[0] = -direction
      const usb = readUSB([pad], calibration)
      assert.ok(usb)
      const conflict = direction === W ? S : W
      assert.deepEqual(travelInput(s, conflict, {on:true, pos:conflict, command:conflict}, usb),
        {drive, joystick:drive})
    }
  })

  test(truck + ' • W drives the correct end first and A/D turn left/right', () => {
    for (const steer of [-1, 1]) {
      const s = make(), keys = new SteeringKeys()
      const origin = s.o.clone(), inverse = s.q.clone().invert(), yaw = s.yaw()
      keys.change(.6, steer, false)
      for (let i=0; i<1.2*TPS; i++) s.step(keys.sample(keyboard(s, W), i*DT, DT))
      const displacement = s.o.clone().sub(origin).applyQuaternion(inverse)
      assert.ok(-displacement.z * forward > .3)
      assert.ok(s.speed * forward > .2)
      assert.ok(s.discAngle * steer > 0)
      assert.ok((s.yaw() - yaw) * steer < -.03)
    }
  })
}

function run(s, seconds, input) {
  for (let i=0; i<seconds*TPS; i++) s.step(input)
}

test('5500 • rack prompts guide the driver back from either side of the stop', () => {
  for (const [away, prompt] of [[W, /^S\s+·\s+Forks first/], [S, /^W\s+·\s+Truck first/]]) {
    const s = new Sim({spawn:'order'})
    run(s, 1, keyboard(s, away))
    run(s, .5, {brake:true})
    const status = orderStatus(s)
    assert.match(status.msg, prompt)
    run(s, .8, keyboard(s, -away))
    assert.ok(Math.abs(orderStatus(s).travel) < Math.abs(status.travel))
  }
})

test('5500 • release prompts W and driving truck first withdraws the forks', () => {
  const s = new Sim({spawn:'order'})
  run(s, 2, {lift:-1})
  run(s, .75, {})
  assert.match(pickerSwitch(s, 'release'), /W to withdraw/)
  const origin = s.o.clone(), inverse = s.q.clone().invert()
  run(s, 2, keyboard(s, W))
  assert.ok(s.o.clone().sub(origin).applyQuaternion(inverse).z > 1.25)
  assert.equal(s.palletLocked, false)
})

test('5500 • gate and collect pulses animate the shared switches without reach commands', () => {
  const keys = new Set(), switches = new ReachButtons(keys)
  const request = Object.freeze({drive:-.4, extend:0})
  const s = {picker:true, operatorInput:request, clock:0}
  for (const [code, axis] of [['KeyQ', -1], ['KeyE', 1]]) {
    assert.equal(switches.press(s, code, false), true)
    assert.equal(switches.command(s), 0)
    switches.pulse(s, axis)
    keys.clear()
    for (let i=0; i<2; i++) {
      s.clock += .04
      switches.display(s)
      assert.deepEqual(s.operatorInput, {...request, extend:axis})
    }
    // The last tap can be consumed on the first draw after expiry.
    s.clock += .1
    switches.display(s)
    s.clock += .02
    switches.display(s)
    assert.deepEqual(s.operatorInput, request)
    const usb = {extend:axis}
    assert.equal(switches.command(s, usb), 0)
    switches.display(s, usb)
    assert.equal(s.operatorInput.extend, axis)
    switches.display(s)
    assert.deepEqual(s.operatorInput, request)
  }
})
