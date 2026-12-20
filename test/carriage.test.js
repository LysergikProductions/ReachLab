import test from 'node:test'
import assert from 'node:assert/strict'
import { DT, G } from '../src/spec.js'
import { branch } from '../src/forecast.js'
import { resetScale, stepScale } from '../src/loadScale.js'
import { sample, csv } from '../src/telemetry.js'
import { rig, run } from './carriage-scene.js'

const close = (a, b, tol = 0.5) => assert.ok(Math.abs(a - b) < tol, a + ' vs ' + b)

// At rest the sum of vertical impulses over 200 ms must recover the
// weight even when individual raw contact samples oscillate. Sample a
// private copy so all position and release checks stay on the same tick.
function staticLoad(s) {
  const copy = branch(s)
  let net = 0, back = 0
  for (let i = 0; i < 48; i++) {
    net += copy.netKg
    back += copy.backrestKg
    copy.step()
  }
  return { net:net/48, back:back/48 }
}

test('Separate clamp, arms and backrest loads have one tared reading, three centres and two beam reactions', () => {
  const { s, rail, back } = rig()
  assert.equal(s.load.mass, 285)
  assert.equal(s.borne.length, 2)
  close(s.h, 1.66, 0.01)
  close(s.tilt, 4, 0.001)
  close(s.reach, 0.577, 0.001)
  const held = staticLoad(s)
  close(held.net, 615)
  close(held.back, 112)
  close(s.supportedKg, 330)
  close(held.net - held.back, 503)
  close(s.totalNormal / G - 4170, 615, 1)
  close(s.displayMass.mass, 4785)
  close((s.flex.left.force + s.flex.right.force) / G, 503, 3)
  assert.ok(s.flex.left.at < 1 && s.flex.right.at < 1)
  const expected = s.com.clone().multiplyScalar(s.mass.mass)
    .addScaledVector(rail.body.com, 218).addScaledVector(back.body.com, 112).divideScalar(4785)
  close(s.displayCom.distanceTo(expected), 0, 1e-8)
  const lines = csv([sample(s, {})]).trim().split('\r\n').map(l => l.split(','))
  close(+lines[1][lines[0].indexOf('net_load_kg')], s.netN / G, 1e-6)
  const before = s.netKg
  const f = branch(s)
  for (const item of f.borne) assert.ok(f.stock.includes(item.box) && !s.stock.includes(item.box))
  const r = f.stock.find(b => b.p.id === 1401)
  r.body.v.x += 4
  run(f, 330)
  close(f.netKg, 397, 2)
  close(f.backrestKg, 112, 2)
  close(f.displayMass.mass, 4567)
  assert.equal(s.netKg, before)
  assert.equal(s.borne.length, 2)
  s.step({ grip: true })
  run(s, 240)
  assert.equal(s.load, null)
  const after = staticLoad(s)
  close(after.net, 330)
  close(after.back, 112)
  close(s.displayMass.mass, 4500)
  close((s.flex.left.force + s.flex.right.force) / G, 218, 3)
})

test('Mast friction bears part of the upper drum outside the carriage but inside the truck CoG', () => {
  const { s } = rig(true)
  close(s.totalNormal / G - 4170, 615, 1.5)
  close(s.displayMass.mass, 4785)
  assert.ok(s.netKg < 614 && s.netKg > 590, s.netKg)
  close(s.netKg - s.backrestKg, 503, 1.5)
  close(s.supportedKg + s.load.mass, s.netKg, 2)
})

// Exactly balanced contact rows with an upper tier, a shelf, and support
// through more than one part of the truck. No reliance on collision tolerances.
test('A shared stack propagates fractions upwards and transmits its weight exactly once', () => {
  const a = { p: { mass: 200 }, body: {} }, b = { p: { mass: 100 }, body: {} }
  const s = { awake: new Set([b, a]), load: { mass: 350 } }
  resetScale(s)
  const row = (x, y, kg, kind, stock) => {
    const n = {y: Math.sign(kg)}
    const nil = {n, p: 0}
    return {pair:true, kind, stock, normal:{a:x,b:y,n,p:Math.abs(kg)*DT*G},t:nil,u:nil}
  }
  const contacts = [
    row(s, a.body, -100, 'load', a),
    row(s, a.body, -50, 'carriage', a),
    row(a.body, null, 150),
    row(a.body, b.body, -100),
  ]
  for (let i = 0; i < 280; i++) stepScale(s, contacts)
  close(s.netKg, 500)
  close(s.backrestKg, 50)
  close(s.supportedKg, 150)
  close(s.borne.find(p => p.box === a).m, 100)
  close(s.borne.find(p => p.box === b).m, 50)
  contacts[3] = row(b.body, a.body, 100)
  stepScale(s, contacts.reverse())
  close(s.supportedKg, 150)
})
