import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Sim, levelTilt } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { truckBoxes } from '../src/geometry.js'
import { forkGeometry } from '../src/forkmesh.js'
import { face, forkRot } from '../src/inertia.js'
import { TPS, setPhysicsRate } from '../src/spec.js'

// The blades touch near the start of the taper. The thin rounded ends sit
// a little higher. Check both the collision envelopes and rendered steel.
function checkRest(s) {
  assert.equal(s.tilt, s.spec.tiltDown)
  assert.equal(s.tilt, s.picker ? 0 : -3)
  assert.ok(Math.abs(s.h - s.slack - s.spec.minLift) < 1e-8)
  const gap = s.picker ? s.world(face(s)).y - s.spec.blade : 0
  assert.ok(s.picker ? s.underForce===0 : s.underForce > 2000)
  const boxes = truckBoxes(s).filter(b => b.kind === 'fork')
  const q = s.q.clone().multiply(forkRot(s))
  const base = s.world(face(s))
  const geometry = forkGeometry(false, s.dock, false, s.picker)
  // Mark the original nose vertices before axial shortening moves them.
  const pos = geometry.attributes.position
  const tips = Array.from({ length:pos.count }, (_, i) => pos.getZ(i) <= -s.spec.forkLength + 1e-6)
  for (const side of [-1,1]) {
    const bottom = Math.min(...boxes.filter(b => b.forkSide === side).map(b => b.o.y - b.b))
    assert.ok(Math.abs(bottom-gap) < (s.picker ? .001 : .00012), 'Blade contact gap ' + bottom)
    geometry.userData.bend(side < 0 ? s.flex.left : s.flex.right)
    const vertex = new Vector3()
    let low = Infinity, nose = Infinity
    for (let i = 0; i < pos.count; ++i) {
      vertex.fromBufferAttribute(pos, i)
      vertex.x += side * s.spec.forkOffset
      vertex.applyQuaternion(q).add(base)
      low = Math.min(low, vertex.y)
      if (tips[i]) nose = Math.min(nose, vertex.y)
    }
    assert.ok(low >= gap-.0014 && low < gap+.0014, 'Visible blade clearance ' + low)
    assert.ok(nose > low && nose < gap + (s.picker?.038:.017), 'Tapered nose clearance ' + nose)
  }
  geometry.dispose()
}

for (const rate of [60,120,240]) {
  test('All four spares start in their lowest attainable pose and board without a jump at ' + rate + ' TPS', () => {
    setPhysicsRate(rate)
    const first = new Sim({ spawn:'pushback', truck:'7500', mass:1100, height:3.635, tilt:1.6, extension:.577 })
    const fleet = new Fleet(first)
    assert.equal(first.tilt, 1.6)
    assert.equal(first.h, 3.635)
    assert.equal(fleet.units.length, 5)
    for (const unit of fleet.units.slice(1)) {
      const s = unit.sim
      checkRest(s)
      const h = s.h
      assert.ok(fleet.park())
      assert.equal(fleet.board(unit), s)
      s.step()
      // The elastic contact solver settles slightly on its first free tick.
      assert.ok(Math.abs(s.h - h) < .0003)
      checkRest(s)
      assert.equal(s.impacts, 0)
      for (let i=0; i<2*TPS; ++i) s.step({tilt:levelTilt(s)})
      assert.equal(s.tilt, 0)
      assert.equal(s.slack, 0)
      assert.equal(s.underForce, 0)
    }
    assert.ok(fleet.park())
    // Returning on foot does not rewrite an operator's chosen pose.
    assert.equal(fleet.board(fleet.units[1]).tilt, 0)
    assert.ok(fleet.park())
    assert.equal(fleet.board(fleet.units[0]).tilt, 1.6)
  })
}
