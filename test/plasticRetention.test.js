import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { branch } from '../src/forecast.js'
import { restore, snapshot } from '../src/snapshot.js'
import { free, results, tryStick } from '../src/bearing.js'
import { truckBoxes } from '../src/geometry.js'
import { forkGeometry, forkMinimum } from '../src/forkmesh.js'
import { face, forkRot, massProps } from '../src/inertia.js'
import { tipLocal } from '../src/flex.js'
import { updatePlastic } from '../src/plastic.js'

function setBlade(b, x = 0, y = -30000) {
  const loads = [{u:1.025, x, y, z:0, dx:0, dy:0}]
  for (let i=0; i<150; i++) updatePlastic(b, i<30 ? loads : [], 1/240)
  assert.ok(b.plastic?.tipY > .001)
}

test('Permanent set survives F8, truck changes and independent prediction copies', () => {
  const s = new Sim({truck:'4250', spawn:'open', mass:0, height:.55, tilt:0})
  setBlade(s.flex.right,0,-32500)
  s.flex.pose(null)
  const saved = s.flex.right.plastic.Y.slice()
  for (const other of [branch(s), restore(structuredClone(snapshot(s)))]) {
    assert.deepEqual(other.flex.right.plastic.Y,saved)
    other.flex.right.plastic.Y.fill(0)
    assert.deepEqual(s.flex.right.plastic.Y,saved)
  }
  assert.ok(s.recover())
  assert.ok(s.h>.092, 'Recovery must lift the bent nose clear of the floor')
  assert.ok(truckBoxes(s).every(b=>b.kind!=='fork' || b.o.y > b.b))
  const fleet = new Fleet(s), first = fleet.active
  assert.ok(fleet.park())
  assert.ok(fleet.board(fleet.units[4]))
  assert.equal(fleet.world.flex.right.plastic?.tipY || 0,0)
  assert.ok(fleet.park())
  assert.equal(fleet.board(first),s)
  assert.deepEqual(s.flex.right.plastic.Y,saved)
  assert.equal(s.flex.right.tip,saved.at(-1))
  assert.equal(s.flex.left.tip,0)
  assert.equal(new Sim(s.cfg).flex.right.tip,0)
})

test('Pallet capture, release and elastic unloading retain the same permanent profile', () => {
  const s = new Sim({truck:'4250', spawn:'open', mass:600, height:.7, tilt:0})
  for (const b of [s.flex.left,s.flex.right]) setBlade(b)
  s.flex.settle(s.load,s.tilt)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  const saved = s.flex.left.plastic.Y.slice()
  free(s,[])
  assert.ok(!s.load && s.pickup.box)
  s.holdTime=.1
  tryStick(s)
  assert.equal(s.load?.mass,600)
  assert.deepEqual(s.flex.left.plastic.Y,saved)
  assert.ok(s.flex.left.tip>saved.at(-1))
  free(s,[])
  for (let i=0; i<160; i++) results(s,[[],[]],[])
  assert.equal(s.flex.left.profile,null)
  assert.equal(s.flex.left.tip,saved.at(-1))
})

test('The unloaded mesh and contact chords keep the same bent and shortened nose after a cab change', () => {
  const s = new Sim({truck:'4250', spawn:'open', mass:0, height:.6, tilt:0})
  setBlade(s.flex.right,7000)
  s.flex.pose(null)
  const tip = tipLocal(s,1)
  assert.ok(Math.abs(tip.x-s.spec.forkOffset) > 1e-5)
  const box=truckBoxes(s).filter(b=>b.forkSide===1).at(-1)
  const nose=box.o.clone().addScaledVector(box.e[1],box.l[1]).addScaledVector(box.e[2],-box.l[2])
  const world=tip.clone().applyQuaternion(s.q.clone().multiply(forkRot(s))).add(s.world(face(s)))
  assert.ok(nose.distanceTo(world)<1e-8)

  const mesh=forkGeometry(false,true), pos=mesh.attributes.position
  const original=pos.array.slice()
  const indices=Array.from({length:pos.count},(_,i)=>i).filter(i=>
    Math.abs(pos.getZ(i)+s.flex.length)<1e-6 && Math.abs(pos.getY(i))<1e-7)
  assert.ok(indices.length>0)
  mesh.userData.bend(s.flex.right)
  const middle=new Vector3(s.spec.forkOffset,0,0)
  for (const i of indices) middle.addScaledVector(new Vector3().fromBufferAttribute(pos,i),1/indices.length)
  assert.ok(middle.distanceTo(tip)<1e-6)
  const underside = new Vector3(s.spec.forkOffset,0,0)
  const sole=Array.from({length:pos.count},(_,i)=>i).filter(i=>
    Math.abs(original[3*i+2]+s.flex.length)<1e-6 && Math.abs(original[3*i+1]+.010)<1e-7)
  assert.ok(sole.length>0)
  for (const i of sole) underside.addScaledVector(new Vector3().fromBufferAttribute(pos,i),1/sole.length)
  assert.ok(Math.abs(middle.distanceTo(underside)-.010)<1e-6)
  const vertical = new Vector3(0,1,0)
  let min=Infinity
  for (let i=0;i<pos.count;i++) min=Math.min(min,pos.getY(i))
  assert.ok(Math.abs(forkMinimum(s.flex,vertical)-min)<1e-6)
  mesh.userData.bend(s.flex.left)
  assert.deepEqual(pos.array,original)
  mesh.dispose()
})

test('Extreme overload leaves a continuous stub with positive contact chord lengths', () => {
  const s = new Sim({truck:'4250', spawn:'open', mass:0, height:1.8, tilt:0})
  setBlade(s.flex.right,0,-80000)
  assert.ok(s.flex.right.plastic.fracture.broken)
  s.flex.pose(null)
  const chords = truckBoxes(s).filter(b=>b.forkSide===1)
  let tip=s.world(face(s)).add(new Vector3(s.spec.forkOffset,0,0).applyQuaternion(s.q.clone().multiply(forkRot(s))))
  assert.ok(chords.length>1)
  for(const box of chords) {
    assert.ok(box.l[2]>0)
    const surface=box.o.clone().addScaledVector(box.e[1],box.l[1])
    assert.ok(tip.distanceTo(surface.clone().addScaledVector(box.e[2],box.l[2]))<1e-8)
    tip=surface.addScaledVector(box.e[2],-box.l[2])
  }
  assert.ok(tip.distanceTo(tipLocal(s,1).applyQuaternion(s.q.clone().multiply(forkRot(s))).add(s.world(face(s))))<1e-8)
})
