import test from 'node:test'
import assert from 'node:assert/strict'
import { ReachButtons } from '../src/reachButtons.js'
import { Sim } from '../src/physics.js'
import { hydraulicSound } from '../src/sound.js'
import { setPhysicsRate, TPS } from '../src/spec.js'

test('4250 • a tap between frames, a paused hold and a USB switch press use only the visual input', () => {
  const keys = new Set(), switches = new ReachButtons(keys)
  const command = Object.freeze({ lift: .25, extend: 0 })
  const s = { dock: true, operatorInput: command }
  assert.equal(switches.press(s, 'ArrowUp'), false)
  for (const [code, direction] of [['KeyE', 1], ['KeyQ', -1]]) {
    assert.equal(switches.press(s, code), true)
    keys.delete(code)
    switches.display(s)
    assert.deepEqual(s.operatorInput, { lift: .25, extend: direction })
    switches.display(s)
    assert.deepEqual(s.operatorInput, command)
    switches.press(s, code)
    for (let i=0; i<3; i++) {
      switches.display(s)
      assert.equal(s.operatorInput.extend, direction)
      assert.equal(switches.command(s), 0)
    }
    keys.delete(code)
    switches.display(s)
    assert.equal(s.operatorInput.extend, 0)
    switches.display(s, {extend: direction})
    assert.equal(s.operatorInput.extend, direction)
    assert.equal(switches.command(s, {extend: direction}), 0)
    switches.press(s, code)
    keys.clear()
    switches.reset()
    switches.display(s)
    assert.deepEqual(s.operatorInput, command)
  }
})

test('4250 • both red switches leave motion, hydraulic sound and battery draw unchanged during a loaded cycle', () => {
  const initial = TPS
  try {
    for (const hz of [60, 120, 240]) {
      setPhysicsRate(hz)
      const make = () => new Sim({ truck:'4250', mass:1100, spawn:'open', height:.45 })
      const s = make(), baseline = make(), keys = new Set(), switches = new ReachButtons(keys)
      for (const [code, input] of [['KeyE', {}], ['KeyQ', {}], ['KeyE', {lift:1,side:1}], ['KeyQ', {drive:.4,tilt:1}]]) {
        switches.press(s,code)
        for (let n=0; n<hz/10; n++) {
          const request = { ...input, extend:switches.command(s) }
          s.step(request)
          baseline.step(input)
          s.operatorInput = request
          switches.display(s)
          assert.equal(s.operatorInput.extend,code==='KeyE'?1:-1)
          assert.equal(request.extend,0)
          assert.equal(s.reach,0)
          assert.deepEqual(s.act,baseline.act)
          assert.deepEqual(hydraulicSound(s),hydraulicSound(baseline))
          assert.deepEqual(s.pack,baseline.pack)
          assert.deepEqual(s.o,baseline.o)
          assert.deepEqual(s.q,baseline.q)
        }
        keys.delete(code)
      }
    }
  } finally { setPhysicsRate(initial) }
})

test('7500 • E still extends, Q retracts, USB takes priority and opposite keys cancel', () => {
  const s=new Sim({truck:'7500',mass:0,height:.5})
  const keys=new Set(), switches=new ReachButtons(keys)
  for (const [code,direction] of [['KeyE',1],['KeyQ',-1]]) {
    assert.equal(switches.press(s,code),false)
    keys.add(code)
    const request={extend:switches.command(s)}
    assert.equal(request.extend,direction)
    assert.equal(switches.command(s,{extend:-direction}),-direction)
    for(let n=0;n<TPS*.35;n++)s.step(request)
    s.operatorInput=request
    switches.display(s)
    assert.equal(s.operatorInput,request)
    assert.equal(Math.sign(s.act.reach),direction)
    keys.clear()
  }
  keys.add('KeyQ')
  keys.add('KeyE')
  assert.equal(switches.command(s),0)
})
