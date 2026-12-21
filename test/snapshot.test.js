import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Predictor, branch, point, stepsAhead, summarize } from '../src/forecast.js'
import { snapshot, restore } from '../src/snapshot.js'
import { runSample } from '../src/telemetry.js'

function run(s, n, input = {}) {
  for (let i = 0; i < n; i++) s.step(input)
  return s
}
function check(s, input) {
  // Use the same structured cloning algorithm as a worker boundary.
  const before = structuredClone(snapshot(s))
  const a = branch(s), b = restore(structuredClone(snapshot(s)))
  assert.ok(b instanceof Sim)
  assert.deepEqual([...b.awake].map(box => b.stock.indexOf(box)), [...a.awake].map(box => a.stock.indexOf(box)))
  for (const box of b.awake) {
    assert.ok(b.stock.includes(box))
    assert.equal(s.stock.includes(box), false)
  }
  if (b.pickup?.box) assert.ok(b.stock.includes(b.pickup.box))
  if (b.stackBox) assert.ok(b.stock.includes(b.stackBox))
  for (const part of b.borne || []) assert.ok(b.stock.includes(part.box))
  for (let i = 1; i <= stepsAhead; i++) {
    a.step(input)
    b.step(input)
    assert.deepEqual(point(b), point(a))
    if (i % 12 === 0) assert.deepEqual(runSample(b, input), runSample(a, input))
  }
  for (const box of b.awake) {
    const ref = a.stock[b.stock.indexOf(box)]
    assert.deepEqual(box.o, ref.o)
    assert.deepEqual(box.q, ref.q)
    assert.deepEqual(box.body, ref.body)
  }
  assert.deepEqual(structuredClone(snapshot(s)), before)
}

test('Worker packet retains full-precision flexible fork contact, payload and damped liquid', () => {
  const s = new Sim({spawn:'pick', testInsertion:0.15, testSide:'left', mass:2041})
  run(s, 112, {lift:1, fine:true})
  assert.equal(s.pickup.state, 'shared')
  assert.ok(s.flex.left.profile)
  check(s, {lift:-1, fine:true})
  const tote = new Sim({spawn:'pick', kind:'ibc', testInsertion:0.35, fill:50})
  run(tote, 100, {lift:1})
  assert.ok(tote.stock.at(-1).body.shellAccel)
  check(tote, {drive:-0.07, brake:true})
})

test('Worker packet preserves contact ordering for simultaneous pallet and drum contacts', () => {
  const push = new Sim({spawn:'push', height:0.22})
  run(push, 1008, {drive:1, fine:true})
  assert.equal(push.awake.size, 2)
  push.awake = new Set([...push.awake].reverse())
  check(push, {drive:1, fine:true})
  const stack = run(new Sim({spawn:'drum', drumStack:true}), 12)
  stack.step({grip:true})
  run(stack, 105)
  assert.ok(stack.load && stack.stackBox)
  check(stack, {lift:1})
  const drum = new Sim({spawn:'drum', drumSide:true})
  check(drum, {drive:1, fine:true})
})

test('Worker packet restores trailer fixtures and the exact wet-tread pickup in the right lane', () => {
  const s = new Sim({spawn:'trailer', lane:'right', palletKg:40})
  run(s, 2430, {drive:1, fine:true})
  run(s, 165, {brake:true})
  run(s, 40, {lift:1})
  assert.ok(s.wheels.some(w => w.wet > 0))
  assert.equal(s.stock.find(b => b.p.lot === 2).p.mass, 1244)
  const copy = restore(structuredClone(snapshot(s)))
  assert.notEqual(copy.fixed, s.fixed)
  assert.notEqual(copy.fixed.at(-1), s.fixed.at(-1))
  assert.deepEqual(copy.fixed, s.fixed)
  assert.deepEqual(copy.dockBed, s.dockBed)
  assert.notEqual(copy.dockBed, s.dockBed)
  check(s, {lift:1})
})

test('Unchanged rack pockets compress independently of inventory order, customized stock stays exact', () => {
  const s = new Sim({spawn:'rack', attachment:'extensions'})
  s.stock.reverse()
  const door = s.stock.findIndex(b=>b.p.uid.startsWith('dock-'))
  assert.equal(door,48+24*15)
  s.stock.splice(door+2, 1)
  s.stock[door+1].p.mass += 70
  s.stock[0].p.mass += 3
  const data = snapshot(s)
  // The inclined over-door pallet needs a full pose. Unmodified aisle
  // stock still compresses to its slot ID even after the list is reversed.
  assert.equal(typeof data.stock[0], 'object')
  assert.ok(data.stock.slice(1,door).every(item=>typeof item === 'number'))
  assert.equal(typeof data.stock[door], 'object')
  assert.equal(typeof data.stock[door+1], 'object')
  assert.ok(data.stock.slice(door+2).every(item=>typeof item === 'number'))
  const b = restore(structuredClone(data))
  assert.deepEqual(s.stock.map(box => box.p), b.stock.map(box => box.p))
  check(s, {lift:-1, extend:1})
})

test('Short mouse pulses reuse matching ticks and a delayed result preserves the exact half-second horizon', () => {
  const s = new Sim({spawn:'pick', testInsertion:0.24, mass:1800})
  const preview = new Predictor(stepsAhead + 32)
  const pulse = left => left > 0 ? {lift:1, liftTicks:left} : {}
  preview.read(s, pulse(17))
  const first = preview.future
  for (const t of [4, 8, 12, 16, 20, 24]) {
    for (let i = t - 4; i < t; i++) s.step(pulse(17 - i))
    const expected = new Predictor().read(s, pulse(17 - t))
    assert.deepEqual(summarize(preview.queue.slice(4, 4 + stepsAhead)), expected)
    preview.read(s, pulse(17 - t))
    assert.equal(first, preview.future)
    assert.deepEqual(summarize(preview.queue.slice(0, stepsAhead)), expected)
  }
  s.step({lift:-1})
  preview.read(s, {lift:-1, liftTicks:7})
  assert.notEqual(first, preview.future)
})
