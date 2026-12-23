import test from 'node:test'
import assert from 'node:assert/strict'
import { Quaternion } from 'three'
import { Fleet } from '../src/fleet.js'
import { Sim } from '../src/physics.js'
import { settleStart } from '../src/circuit.js'
import { massProps, up } from '../src/inertia.js'
import { G, TPS, setPhysicsRate, stalls, pickerTruck as P } from '../src/spec.js'
import {
  parkBody, installBodies, packBodies, unpackBodies, passiveGuide, advanceBody, moveGuide,
} from '../src/parkedBody.js'

const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

function checkStages(b,extension){
  const rails=b.boxes.filter(a=>a.component==='mast')
  assert.equal(rails.length,3)
  const axis=b.axis.clone().applyQuaternion(b.q)
  for(const [i,a] of rails.entries()){
    near(a.o.clone().sub(rails[0].o).dot(axis),extension*i/2)
    near(+a.head,extension?i/2:0)
  }
}

test('A 4250 lifts P-03 through the stage stop, supports both rails and sets it down',t=>{
  const original=TPS
  t.after(()=>setPhysicsRate(original))
  setPhysicsRate(60)
  // Start nose-to-nose with the very ends of the two pairs of forks
  // overlapping. Only the live truck receives commands from here on.
  const s=new Sim({truck:'4250',spawn:'open',height:.055,tilt:-.8,mass:0})
  s.o.set(stalls[1].x-4.88,s.o.y,stalls[1].z)
  s.q.premultiply(new Quaternion().setFromAxisAngle(up,-Math.PI/2))
  s.com=s.world(s.mass.c)
  settleStart(s)
  const fleet=new Fleet(s),target=fleet.units[2],p=target.sim,b=target.body
  assert.equal(target.id,'P-03')
  const head=P.carriage+P.forks
  for(let i=0;i<1560;i++){
    fleet.step({lift:i<740?1:i<840?0:-1,tilt:i>190&&i<530?1:i>1200&&i<1500?-1:0})
    const extension=Math.max(0,p.h-P.handoff)
    near(p.h-p.slack,P.minLift)
    checkStages(b,extension)
    if(i===300||i===1200){
      assert.ok(p.h>2&&p.h<P.handoff)
      near(s.parkedLiftN,head*G,150)
    }
    if(i===800){
      assert.ok(s.h>4.77&&p.h>4.7&&p.h<5)
      assert.equal(fleet.canBoard(target),false)
      near(s.parkedLiftN,(head+248+310/2)*G,150)
      const props=massProps({...p,cfg:{...p.cfg,operator:0}})
      near(p.com.distanceTo(p.world(props.c)),0,.0001)
      for(const [k,x] of props.inv.elements.entries())near(b.localInv.elements[k],x,1e-8)
      assert.ok(!s.tip&&!p.tip)
    }
  }
  near(p.h,P.minLift)
  near(s.parkedLiftN,0)
  assert.equal(fleet.canBoard(target),true)
})

test('A forecast preserves the picker rail stop and leaves powered travel in place',()=>{
  const s=new Sim({truck:'5500',spawn:'open',height:P.lift-.001,mass:0})
  const b=parkBody({id:'P-03',sim:s})
  installBodies(s,[b],[])
  const g=passiveGuide(b)
  moveGuide(g,1000)
  advanceBody(b,g)
  near(b.initialH+b.slide,P.lift)
  checkStages(b,P.railTravel)
  const [copy]=unpackBodies(structuredClone(packBodies(s)))
  installBodies({},[copy],[])
  checkStages(copy,P.railTravel)
  const down=passiveGuide(copy)
  moveGuide(down,-1000)
  advanceBody(copy,down)
  near(copy.slide,0)
  for(const [i,a] of copy.boxes.filter(a=>a.component==='mast').entries()){
    near(a.o.clone().sub(copy.o).applyQuaternion(copy.q.clone().invert()).y,
      1.973+(P.railTravel-.001)*i/2)
    near(+a.head,0)
  }
  near(b.initialH+b.slide,P.lift)
})

test('Engaging the rails cannot create kinetic energy in a freely moving picker head',()=>{
  const s=new Sim({truck:'5500',spawn:'open',height:P.handoff-.001,mass:0})
  const b=parkBody({id:'P-03',sim:s})
  installBodies(s,[b],[])
  const g=passiveGuide(b)
  moveGuide(g,b.reduced*.5)
  const before=.5*b.reduced*g.speed**2
  advanceBody(b,g)
  assert.ok(b.initialH+b.slide>P.handoff)
  assert.ok(b.speed>0&&.5*b.reduced*b.speed**2<before)
  near(b.L.length(),0)
  near(b.v.length(),0)
})
