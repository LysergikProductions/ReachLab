import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { seedCrack } from '../src/plastic.js'
import { DT, TPS } from '../src/spec.js'
import { truckBoxes, inPocket } from '../src/geometry.js'
import { bladeRows, finishBlades } from '../src/bladeContact.js'
import { bladeEnd, tipLocal, drop, compliance, E } from '../src/flex.js'
import { stable, tryStick } from '../src/bearing.js'
import { massProps, face, forkRot } from '../src/inertia.js'
import { parkBody, refreshForks, installBodies } from '../src/parkedBody.js'

// Install the post-separation state to isolate contact and support from
// crack growth and collisions with fragments already lying in the world.
function stub(blade, at) {
  const cut = seedCrack(blade, 1, 'top', at)
  cut.broken = cut.released = true
  cut.crack = 1
  return cut.at
}
const near = (a,b,tol=1e-9) => assert.ok(Math.abs(a-b) < tol, a+' vs '+b)
const end = a => a.o.clone().addScaledVector(a.e[1],a.l[1]).addScaledVector(a.e[2],-a.l[2])
const pos = (s,v) => v.applyQuaternion(s.q.clone().multiply(forkRot(s))).add(s.world(face(s)))

for (const [truck, attachment, at] of [
  ['4250','forks',0], ['7500','forks',.83], ['4250','extensions',1.33],
]) {
  test(truck+' '+attachment+' · a broken blade ends at the same material station when driven and parked', () => {
    const s = new Sim({truck,attachment,spawn:'open',mass:0,height:1.1,tilt:2})
    const passive = parkBody({sim:s,id:'test'})
    const world = {}
    installBodies(world,[passive],[])
    const before = truckBoxes(s)
    const cut = stub(s.flex.left,at)
    s.flex.pose(null)
    const after = truckBoxes(s)
    assert.equal(after.length,before.length)
    const chords = after.filter(a=>a.forkSide === -1)
    assert.ok(chords.every(a=>a.forkAt < cut && a.l[2] > 0))
    near(chords.reduce((sum,c)=>sum + 2*c.l[2],0),cut)
    near(bladeEnd(s.flex.right),s.flex.length)
    near(bladeEnd(s.flex.left),cut)
    const tip = pos(s,tipLocal(s,-1))
    near(end(chords.at(-1)).distanceTo(tip),0)
    refreshForks(passive)
    installBodies(world,[passive],[])
    const parked = passive.boxes.filter(a=>a.passiveSide === -1)
    assert.equal(parked.length,chords.length)
    for(let i=0;i<parked.length;i++){
      near(parked[i].o.distanceTo(chords[i].o),0)
      for(let j=0;j<3;j++)near(parked[i].l[j],chords[i].l[j])
    }
    near(end(parked.at(-1)).distanceTo(tip),0)
  })
}

test('A weakened ligament increases support and direct contact compliance by the same hinge rotation', () => {
  const s = new Sim({truck:'7500',spawn:'open',mass:0,height:.7,tilt:0})
  s.step({})
  const b = s.flex.right, L = s.flex.length, F = 1000, h = s.spec.blade, w = s.spec.forkWidth
  const f = seedCrack(b,6,'top',.2)
  const extra = (L/96) * 12/(E*w) * (1/(h-.006)**3 - 1/h**3)
  const expected = F * (compliance(L,L) + extra*(L-f.at)**2)
  b.force=F
  b.at=L
  near(drop(b,L),expected)
  near(drop(b,.10),F*compliance(.10,L))
  b.force=0
  const point = pos(s,new V(s.spec.forkOffset,0,-L))
  const n = new V(0,-1,0).applyQuaternion(s.q.clone().multiply(forkRot(s)))
  for(let i=0;i<Math.round(.5*TPS);i++){
    const c = s.impact(point,n,0,new V())
    c.kind='fork'
    c.side=1
    const system=bladeRows(s,[c])
    c.normal.lambda=F*DT
    finishBlades(s,system)
  }
  near(b.tip,expected,2e-8)
  assert.ok(!f.broken)
  near(s.flex.left.tip,0)
})

test('Losing one side of a seated pallet lets it roll and transfers force onto the surviving blade', () => {
  const s = new Sim({truck:'4250',spawn:'open',mass:800,height:1.2,depth:.51,tilt:0})
  s.load.dz=.12
  s.flex.settle(s.load,s.tilt)
  const carriedForce = s.flex.right.force
  stub(s.flex.left,.02)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  assert.equal(stable(s,s.load),false)
  let max=0
  for(let i=0;i<Math.round(.35*TPS);i++){
    s.step({})
    assert.equal(s.load,null)
    assert.equal(s.flex.left.force,0)
    max=Math.max(max,s.flex.right.force)
  }
  assert.ok(max>1.4*carriedForce)
  assert.ok(s.focusBox.e[1].x<-.1)
  assert.equal(s.holdTime,0)
})

test('A stub under the deck may carry weight but cannot trigger an intact two-blade pickup', () => {
  const s = new Sim({truck:'4250',spawn:'open',mass:500,height:.8,tilt:0})
  stub(s.flex.left,.7)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  for(let i=0;i<Math.round(.35*TPS);i++) s.step({})
  assert.ok(s.flex.left.force>1000 && s.flex.right.force>1000)
  assert.equal(s.load,null)
  assert.equal(inPocket(s,s.focusBox.p).ok,false)
  s.holdTime=1
  tryStick(s)
  assert.equal(s.load,null)
})
