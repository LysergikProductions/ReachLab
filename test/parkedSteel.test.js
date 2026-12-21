import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3 as V} from 'three'
import {Sim} from '../src/physics.js'
import {Fleet} from '../src/fleet.js'
import {patch} from '../src/stock.js'
import {passiveGuide} from '../src/parkedBody.js'
import {bindParked,advanceParked} from '../src/parkedDynamics.js'
import {bladeRows,bladeSpeed} from '../src/bladeContact.js'
import {face,forkRot} from '../src/inertia.js'
import {branch} from '../src/forecast.js'
import {snapshot,restore} from '../src/snapshot.js'
import {DT,TPS} from '../src/spec.js'

test('A prescribed contact can permanently bend a parked blade, independently of the forecast',()=>{
  const u=new Sim({truck:'4250',mass:0,spawn:'open',height:.6,tilt:0})
  const fleet=new Fleet(u),unit=fleet.active
  assert.ok(fleet.park())
  const s=fleet.board(fleet.units[1]),b=unit.body
  const fork=b.boxes.filter(f=>f.passiveSide===1).at(-1)
  const before=fork.o.clone()
  const predictions=[branch(s),restore(structuredClone(snapshot(s)))]
  // A load-controlled bench with the truck frame held stationary.
  // The positive face pushes UP on the actuator and DOWN on the tine.
  const q=u.q.clone().multiply(forkRot(u))
  const point=new V(u.spec.forkOffset,0,-1.025).applyQuaternion(q).add(u.world(face(u)))
  const n=new V(0,1,0).applyQuaternion(q)
  for(let j=0;j<TPS;j++){
    const rows=[]
    if(j<TPS/2){
      const c=patch(s,b,{point,n,depth:0},.3)
      c.forkB=fork.passiveSide
      c.headB=true
      c.normal.p=30000*DT
      rows.push(c)
    }
    const groups=new Map([[b,{guide:passiveGuide(b),tyres:[]}]])
    bindParked(groups,rows)
    advanceParked(s,groups,rows)
  }
  const p=u.flex.right.plastic
  assert.ok(p.tipY>.030 && p.tipY<.038)
  assert.equal(u.flex.left.tip,0)
  assert.equal(u.flex.right.tip,p.tipY)
  assert.ok(before.y-fork.o.y>.03)
  for(const other of predictions){
    const predicted=other.parkBodies.find(a=>a.id===unit.id)
    assert.deepEqual(predicted.boxes.filter(f=>f.passiveSide===1).at(-1).o,before)
    assert.equal(predicted.flex.right.tip,0)
    assert.notDeepEqual(predicted.shape,b.shape)
  }
  assert.ok(fleet.park())
  assert.equal(fleet.board(unit).flex.right.plastic.tipY,p.tipY)
})

test('When fork tips touch, both sides contribute positive compliance to one contact',()=>{
  const s=new Sim({truck:'4250',mass:0,spawn:'open',height:.4,tilt:0})
  const f=new Fleet(s),b=f.units[4].body
  s.step({})
  const point=new V(s.spec.forkOffset,0,-1.04).applyQuaternion(s.q.clone().multiply(forkRot(s))).add(s.world(face(s)))
  const n=new V(0,1,0)
  // Coincident carriages for a local pair-constraint fixture.
  b.o.copy(s.o);b.q.copy(s.q);b.com.copy(s.com)
  b.forkBase=face(s);b.forkRot=forkRot(s);b.flex=s.flex.clone()
  const c=patch(s,b,{point,n,depth:0},.3)
  c.forkB=c.side=1
  c.kind='fork'
  c.headB=true
  c.normal.p=1
  bindParked(new Map([[b,{guide:passiveGuide(b)}]]),[c])
  const first=bladeSpeed(c.normal)
  assert.ok(first>0)
  bladeRows(s,[c])
  assert.ok(Math.abs(bladeSpeed(c.normal)-2*first)<1e-9)
})
