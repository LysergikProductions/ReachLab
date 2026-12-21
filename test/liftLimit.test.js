import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix3, Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { guideRows, metered, settleGuide } from '../src/hoist.js'
import { patch } from '../src/stock.js'
import { DT, G, TPS, hoistRate, move, payloadKg, setPhysicsRate, specFor } from '../src/spec.js'

const originalRate = TPS
test.afterEach(() => setPhysicsRate(originalRate))

// A vertical test rig removes wheel compliance and lever arms. Both bodies
// can translate, and the parked test mass can leave the floor. It shares a
// single real carriage guide through one or two frictionless contact rows.
function rig(truck, cargo, kg, blades) {
  const s = new Sim({ spawn:'open', truck, mass:cargo, height:.22, tilt:0, extension:0 })
  const vertical = (y = 0) => new Vector3(0, y, 0)
  s.q.identity()
  s.im = 1 / s.mass.mass
  s.inv = new Matrix3().multiplyScalar(0)
  const b = { im:1/kg, inv:s.inv, com:s.com.clone(), v:vertical(), omega:vertical(), L:vertical() }
  const floor = (a, vy = 0) => patch(a, null, { point:a.com, n:vertical(1), depth:0 }, 0, vertical(vy))
  const fraction = (s.cfg.carriage + s.spec.forks + cargo) / s.mass.mass
  let rise = 0
  function run(seconds, target) {
    for (let i = 0; i < seconds * TPS; i++) {
      const before = s.act.h
      s.act.h = s.liftFlow = metered(s, move(s.liftFlow, target, 2*DT))
      s.h += s.act.h * DT
      s.v.y -= G * DT
      b.v.y -= G * DT
      // The truck velocity is for the whole mass centre. The chassis
      // recoils when the carriage moves relative to it, as in Sim.step.
      const recoil = -fraction * s.act.h
      const contacts = [floor(s, recoil)]
      if (rise < 1e-8) contacts.push(floor(b))
      for (let j = 0; j < blades; j++) {
        const c = patch(s, b, { point:s.com, n:vertical(-1), depth:0 }, 0, vertical(s.act.h + recoil))
        c.parked = 'D-05'
        c.kind = 'fork'
        c.side = j ? 1 : -1
        contacts.push(c)
      }
      const guide = guideRows(s, contacts, before)
      s.solveContacts(contacts, 80)
      settleGuide(s, guide, contacts)
      rise += b.v.y * DT
    }
    return rise
  }
  return { s, run }
}

for (const rate of [60, 120, 240]) {
  test('One hydraulic limit shared by both blades, including existing payload at ' + rate + ' TPS', () => {
    setPhysicsRate(rate)
    for (const truck of ['7500', '4250']) for (const cargo of [0, 1000]) for (const blades of [1, 2]) {
      const { s, run } = rig(truck, cargo, 4000, blades)
      const start = s.h
      assert.equal(payloadKg(s), cargo)
      assert.ok(Math.abs(run(1, .52)) < 1e-6)
      assert.ok(Math.abs(s.h - start) < 1e-6)
      assert.ok(Math.abs(s.parkedLiftN/G - (s.spec.cap - cargo)) < .1)
      assert.ok(s.liftRelief)
      assert.ok(s.liftFlow < 1e-6)
      assert.ok(s.act.h >= 0)
      guideRows(s, [], s.act.h)
      assert.equal(s.parkedLiftN, 0)
      assert.equal(s.liftRelief, false)
    }
  })

  test('Near capacity, the available chain tension sets acceleration at ' + rate + ' TPS', () => {
    setPhysicsRate(rate)
    for (const truck of ['7500', '4250']) {
      const kg = specFor({truck}).cap - 1000 - 50
      const { s, run } = rig(truck, 1000, kg, 2)
      const acceleration = 50 * G / (s.cfg.carriage + s.spec.forks + 1000 + kg)
      run(.5, .52)
      assert.ok(s.liftRelief)
      assert.ok(Math.abs(s.act.h - .5 * acceleration) < 1e-5)
      assert.ok(Math.abs(s.parkedLiftN - kg * (G + acceleration)) < 1)
    }
  })

  test('A partial load rises at the loaded rate, holds in neutral and lowers at ' + rate + ' TPS', () => {
    setPhysicsRate(rate)
    for (const truck of ['7500', '4250']) {
      const { s, run } = rig(truck, 1000, 500, 2)
      const start = s.h
      const lifted = run(1.5, hoistRate(s, 1000, false))
      assert.ok(lifted > .3)
      assert.ok(Math.abs(s.h - start - lifted) < 1e-6)
      assert.ok(Math.abs(s.act.h - hoistRate(s, 1500, false)) < .001)
      assert.ok(Math.abs(s.parkedLiftN/G - 500) < .1)
      assert.equal(s.liftRelief, false)
      const held = run(.5, 0)
      assert.ok(Math.abs(run(.5, 0) - held) < 1e-6)
      assert.equal(s.liftFlow, 0)
      assert.ok(Math.abs(s.parkedLiftN/G - 500) < .1)
      assert.ok(run(.5, -.2) < held - .08)
      assert.equal(s.liftRelief, false)
    }
  })
}
