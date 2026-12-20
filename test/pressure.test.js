import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim, levelTilt } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { loadBase, massGroups } from '../src/inertia.js'
import { G, payloadKg } from '../src/spec.js'
import { sample, csv } from '../src/telemetry.js'

function near(x, y, tol = 0.1) {
  assert.ok(Math.abs(x - y) <= tol, x + ' vs ' + y)
}
function move(s, n, cmd = {}) {
  for (let i = 0; i < n; ++i) {
    s.step(cmd)
    assert.ok(s.netN >= 0 && Number.isFinite(s.netN))
    near(s.netN, s.netKg * G, 1e-8)
  }
}
function drum(opts = {}) {
  const s = new Sim({spawn:'drum', mass:218, ...opts})
  move(s, 90)
  s.step({grip:true})
  move(s, 240)
  return s
}
test('Clamping on a seated drum transmits no weight. Partial pressure holds and drains with jaws shut', () => {
  const s = drum()
  const tare = 4170
  assert.equal(s.jaws.mode, 'held')
  assert.equal(s.load.mass, 218)
  near(s.netN, 0, 0.5)
  near(s.totalNormal / G, tare)
  near(s.gripExternal/G, 218)
  near(payloadKg(s), 0)
  near(s.flex.left.tip, 0, 1e-6)
  assert.ok(massGroups(s.displayMass).every(g => Number.isFinite(g.pos.y)))
  let prev = 0
  for (let j = 0; j < 5; j++) {
    move(s, 13, {lift:1, fine:true})
    assert.ok(s.netKg > prev + 12)
    prev = s.netKg
  }
  move(s, 160)
  const held = s.netKg
  assert.ok(held > 100 && held < 115)
  near(held + s.gripExternal/G, 218)
  near(held, s.totalNormal/G - tare)
  near(held, s.displayMass.mass - tare)
  near(held, payloadKg(s))
  near(s.world(loadBase(s)).y, 0, 0.0001)
  near(s.flex.left.tip*1000, 1.53, 0.06)
  near(s.gripPressure*0.0025, s.netN, 2)
  const [fields, row] = csv([sample(s, {})]).trim().split('\r\n').map(t => t.split(','))
  for (const [key, value] of Object.entries({
    net_load_N:s.netN, net_load_kg:s.netKg, gripped_external_N:s.gripExternal,
    grip_take_up_mm:s.gripStroke*1000, grip_excess_pressure_Pa:s.gripPressure,
  })) near(+row[fields.indexOf(key)], value, 1e-6)
  const f = branch(s)
  move(f, 130, {lift:1})
  move(f, 240)
  near(f.netKg, 218)
  assert.equal(s.netKg, held)
  move(s, 240)
  near(s.netKg, held)
  move(s, 170, {lift:-1, fine:true})
  move(s, 210)
  assert.equal(s.jaws.mode, 'held')
  near(s.gripPressure, 0)
  near(s.netN, 0, 0.5)
  near(s.totalNormal/G, tare)
})
test('A lift cycle weighs vertical acceleration, settles, then transfers the drum back to the floor', () => {
  const s = drum()
  move(s, 80, {lift:1})
  near(s.netKg, 218 * (1 + 2 / G), 2)
  near(s.gripExternal, 0)
  move(s, 65, {lift:1})
  move(s, 55)
  assert.ok(s.netKg < 200 && s.netKg > 140)
  assert.equal(s.load.mass, 218)
  move(s, 185)
  near(s.netN, 218 * G, 0.1)
  near(s.totalNormal / G - 4170, 218)
  move(s, 240, {lift:-1})
  assert.ok(s.netKg < 200 && s.netKg > 10 && s.gripExternal > 100)
  move(s, 220, {lift:-1})
  move(s, 120, {tilt:-1, lift:-1})
  assert.equal(s.jaws.mode, 'held')
  near(s.netN, 0, 0.5)
  near(s.gripExternal / G, 218)
  near(s.totalNormal/G, 4170)
  near(s.world(loadBase(s)).y, 0, 0.0001)
})
test('The lower drum transmits the same fraction of the upper drum into the support diagram', () => {
  const s = drum({mass:285, drumStack:true, drumTopMass:350})
  move(s, 65, {lift:1, fine:true})
  move(s, 200)
  assert.ok(s.gripShare > 0.12 && s.gripShare < 0.21)
  near(s.netKg + s.gripExternal/G, 635, 1)
  near(s.netKg, s.gripShare * 635, 1)
  near(s.netKg, payloadKg(s), 1)
  near(s.netKg, s.totalNormal/G - 4170, 1)
  near(s.netKg, s.displayMass.mass - 4170, 1)
})
test('Backtilt alone loads one tip and levelling unloads it at constant carriage height', () => {
  for (const side of ['left','right']) {
    const s = new Sim({spawn:'pick', mass:2041, testSide:side, testInsertion:0.12, extension:0.577})
    const tare = s.mass.mass
    move(s, 40)
    near(s.netN, 0)
    move(s, 80, {tilt:1})
    move(s, 360)
    assert.equal(s.pickup.state, 'shared')
    // At this angle, backtilt about the high cap also lifts the heel by
    // about 3 mm. More of the pallet now bears on the tip.
    assert.ok(s.netKg > 935 && s.netKg < 1025)
    near(s.netKg, s.totalNormal/G - tare, 0.2)
    near(s.netKg, s.displayMass.mass - tare, 0.2)
    near(s.netKg, (1 - s.pickup.floorShare)*2041, 0.2)
    near(s.h, 0.12, 1e-9)
    near(s.flex[side].tip * 1000, 21.6, 1)
    near(s.flex[side === 'left' ? 'right' : 'left'].force, 0)
    for(let i = 0; i < 330; i++) s.step({tilt:levelTilt(s)})
    move(s, 180)
    near(s.netN, 0)
    near(s.totalNormal/G, tare)
  }
})
test('Apparent weight follows the opening valve and release with fixed gross mass', () => {
  const s = new Sim({spawn:'open', height:0.45, mass:1100})
  move(s, 80)
  near(s.netKg, 1100)
  move(s, 1, {lift:1})
  assert.ok(s.netKg > 1100 && s.netKg < 1101)
  move(s, 8, {lift:1})
  assert.ok(s.netKg > 1150)
  move(s, 56, {lift:1})
  near(s.netN, 1100*(G + 2), 40)
  move(s, 35, {lift:1})
  // Sample during final valve closure, before the stop and rebound.
  move(s, 55)
  near(s.hAccel, -2, 1e-6)
  near(s.netN, 1100*(G - 2), 40)
  move(s, 180)
  near(s.netKg, 1100)
  assert.equal(s.load.mass, 1100)
})

test('A small backtilt compresses the seated grip even with no lift flow', () => {
  const s = drum()
  move(s, 50, {tilt:1, fine:true})
  move(s, 240)
  assert.ok(s.netKg > 90 && s.netKg < 150)
  near(s.gripExternal / G + s.netKg, 218)
  near(s.totalNormal / G - 4170, s.netKg)
  assert.ok(s.gripPressure > 0 && s.flex.left.tip > 0.001)
  near(s.liftFlow, 0, 1e-9)
  move(s, 360, {lift:-1})
  near(s.netN, 0, 1)
  near(s.totalNormal/G, 4170)
})
