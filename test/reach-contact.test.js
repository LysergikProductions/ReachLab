// 7500 hardware observations. SI units, with elevations referenced to
// the top of the level heel. This is a simulation regression fixture.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { contactAt, taper } from '../src/flex.js'
import { Sim } from '../src/physics.js'
import { DT, DEG, G, truck as T, setPhysicsRate, physicsRates } from '../src/spec.js'
import { truckBoxes, intrudes, legOverlap } from '../src/geometry.js'
import { face, tiltPivot, forkRot, carriageVelocity, right } from '../src/inertia.js'

const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) < tolerance, `${a} vs ${b} ± ${tolerance}`)
function run(s, seconds, u = {}) {
  for (let i = 0; i < Math.round(seconds / DT); i++) s.step(u)
}
test('High front pin remains fixed, heel traces an arc, and velocity agrees with the point derivative', () => {
  const s = new Sim({ mass: 0, height: 4.9 })
  const pt = new V(T.forkOffset, -0.044, -T.forkLength)
  Object.assign(s, { mastDX:0.018, mastDZ:-0.031, mastVX:0.12, mastVZ:-0.02 })
  Object.assign(s.act, { h:0.25, tilt:-2, shift:0.07, reach:0.12 })
  const at = t => {
    const q = { ...s, mastDX:s.mastDX+t*s.mastVX, mastDZ:s.mastDZ+t*s.mastVZ }
    for (const k of Object.keys(s.act)) q[k] += t * s.act[k]
    return pt.clone().applyQuaternion(forkRot(q)).add(face(q))
  }
  for (const reach of [0, T.reach / 2, T.reach]) {
    s.reach = reach
    const pin = tiltPivot(s)
    for (const tilt of [T.tiltDown, 0, T.tiltUp]) for (const shift of [-T.side, 0, T.side]) {
      Object.assign(s, { tilt, shift })
      near(tiltPivot(s).distanceTo(pin), 0)
      const heel = face(s), q = forkRot(s)
      near(new V(-shift, 0.603, 0.138).applyQuaternion(q).add(heel).distanceTo(pin), 0)
      near(heel.x, shift + s.mastDX)
      if (tilt < 0) {
        near(heel.z - (-T.head - reach + s.mastDZ), 0.03175, 0.0001)
        near(heel.y - s.h, -0.00640, 0.0001)
      }
      const eps = 1e-5
      const derivative = at(eps).sub(at(-eps)).multiplyScalar(0.5 / eps)
      const v = carriageVelocity(s).addScaledVector(right.clone().cross(pt.clone().applyQuaternion(q)), s.act.tilt * DEG)
      near(v.distanceTo(derivative), 0)
    }
  }
})

test('A custom low start cannot place a tilted runner inside the leg, even at full reach', () => {
  const s = new Sim({ mass:1100, height:0.22, shift:T.side, extension:T.reach, tilt:T.tiltDown })
  assert.ok(s.h > 0.25)
  assert.equal(legOverlap(s), 0)
  const clear = new Sim({ mass:1100, height:0.22, shift:T.side, extension:T.reach })
  near(clear.h, 0.22)
})

for (const hz of physicsRates) {
  test(`${hz} TPS · left and right baselegs take a runner, allow roll and release on retrieval`, () => {
    setPhysicsRate(hz)
    for (const side of [-1, 1]) {
      const s = new Sim({ mass:1100, height:0.38 })
      run(s, 1.2, { side })
      near(s.shift, side * T.side)
      let maxPenetration = 0
      for (let n=0; n<2*hz; n++) {
        s.step({ lift:-1 })
        const b = s.stock.find(t => t.p.id === 1000)
        if (!b) continue
        for (const a of truckBoxes(s)) if (a.kind === 'leg')
          maxPenetration = Math.max(maxPenetration, intrudes(a,b))
      }
      const b = s.stock.find(t => t.p.id === 1000)
      assert.ok(b && s.load === null && !s.firstLift)
      assert.ok(maxPenetration < 0.002, `${maxPenetration * 1000} mm interference`)
      near(s.h, T.minLift, 0.0002)
      near(-side * Math.asin(b.e[1].x) / DEG, 8, 0.5)
      near(s.netKg, 0, 0.1)
      near((side < 0 ? s.legLeftN : s.legRightN) / G, 450, 50)
      near(side > 0 ? s.legLeftN : s.legRightN, 0)
      assert.equal(s.legHitCount, 1)
      assert.ok(s.legImpactSpeed > 0.3 && s.legImpactSpeed < 0.8)
      run(s, 0.3)
      assert.equal(s.legHitCount, 1)
      run(s, 1.2, { lift:1 })
      run(s, 0.8)
      near(s.legLeftN+s.legRightN,0)
      near(s.netKg, 1100, 10)
      assert.equal(s.pickup.state, 'carried')
    }
  })
  test(`${hz} TPS · forward tilt unloads the carriage and keeps all tyres grounded`, () => {
    setPhysicsRate(hz)
    const s = new Sim({ height:T.minLift, mass:0 })
    run(s, 1.5, { tilt:-1 })
    run(s, 0.3)
    // At the start of the taper, elastic lift and chain slack together
    // provide the clearance formerly taken up entirely by the chain.
    for(const blade of [s.flex.left,s.flex.right]) {
      const lift = contactAt(blade,'contactY',taper)
      assert.ok(lift > .0005 && lift < .003)
      near(s.slack + lift, 0.028, 0.002)
    }
    near(s.underForce/G, s.cfg.carriage+T.forks, 3)
    assert.ok(s.wheels.every(w => w.normal > 0) && s.firstLift === null)
    const lowest = Math.min(...truckBoxes(s).filter(a => a.kind === 'fork').map(a => a.o.y - a.b))
    near(lowest, 0, 0.001)
  })
  test(`${hz} TPS · one tip inserted 120 mm carries a partial share, then unloads`, () => {
    setPhysicsRate(hz)
    const s = new Sim({ mass:2041, spawn:'pick', testSide:'left', testInsertion:0.12 })
    run(s, 0.75, { lift:1, fine:true })
    run(s, 1.5)
    assert.equal(s.pickup.state, 'shared')
    near(s.bearingShare, 0.5, 0.05)
    near(s.flex.right.force, 0)
    assert.ok(s.flex.left.tip > 0.018 && s.flex.left.tip < 0.04)
    run(s, 0.9, { lift:-1 })
    run(s, 0.3)
    near(s.netKg, 0)
    near(s.flex.left.tip, 0, 1e-5)
  })
}
