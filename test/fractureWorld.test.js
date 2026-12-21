import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V } from 'three'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { settleStart } from '../src/circuit.js'
import { seedCrack,updatePlastic } from '../src/plastic.js'
import { tipComparison,demoDepthMM } from '../src/fracturePreset.js'
import { TPS,physicsRates,setPhysicsRate } from '../src/spec.js'
import { fragmentHulls } from '../src/fragment.js'
import { separateBlades } from '../src/separation.js'
import { branch } from '../src/forecast.js'
import { restore,snapshot } from '../src/snapshot.js'
import { massProps,rotateTensor } from '../src/inertia.js'

const original=TPS
test.afterEach(()=>setPhysicsRate(original))
const up={lift:1,fine:true}
const cracked=()=>new Sim({...tipComparison,crackMM:demoDepthMM})
function run(s,seconds,input={}){
  for(let i=0;i<Math.round(seconds*TPS);i++)s.step(input)
}
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
for(const hz of physicsRates){
  test(hz+' TPS · a real tip lift splits the flawed blade, the fragment falls, stock and truck mass balance',()=>{
    setPhysicsRate(hz)
    const s=cracked()
    settleStart(s)
    const fleet=new Fleet(s)
    const m=s.mass.mass, left=s.flex.left
    const d=s.flex.right.plastic.fracture
    close(d.depthMM,demoDepthMM)
    assert.equal(d.cause,'pre-existing')
    const start=s.stock.length
    run(fleet,.5,up)
    assert.equal(d.broken,false)
    assert.equal(s.fragments.length,0)
    assert.ok(d.intensity>25 && d.intensity<d.critical)
    run(fleet,.5,up)
    assert.equal(d.broken,true)
    assert.equal(s.fragments.length,1)
    const f=s.fragments[0]
    assert.equal(f.side,1)
    assert.ok(f.brokeAt>.85&&f.brokeAt<1.0)
    assert.ok(f.o.y>.10)
    assert.ok(f.mass>25 && f.mass<26)
    close(m,s.mass.mass+f.mass)
    assert.ok(!left.plastic?.fracture?.broken)
    run(fleet,1.22)
    assert.equal(s.stock.length,start)
    assert.ok(f.o.y<.05)
    assert.ok(f.sleep)
    assert.ok(Math.min(...fragmentHulls(f).map(b=>b.o.y-b.b))>-.001)
    assert.equal(s.fragments.length,1)
    assert.equal(s.events.filter(e=>e.msg.includes('fork broke')).length,1)
    assert.ok(s.recover())
    assert.ok(s.flex.right.plastic.fracture.broken)
    assert.equal(s.fragments[0],f)
    close(m,s.mass.mass+f.mass)
    const next=new Sim(tipComparison)
    run(next,1.3,up)
    assert.equal(next.fragments.length,0)
    assert.ok(!next.flex.right.plastic?.fracture?.broken)
  })
}
test('An uncracked blade can tear off from a large overload, with no demonstration flag',()=>{
  const s=new Sim({truck:'4250',spawn:'open',height:1.25,tilt:0,mass:0})
  const b=s.flex.left
  const load=[{u:1.067,x:0,y:-35000,z:0,dx:0,dy:0}]
  for(let i=0;i<120;i++)updatePlastic(b,load,1/240)
  assert.equal(b.plastic.fracture.cause,'overload')
  assert.ok(b.plastic.fracture.broken)
  s.step({})
  assert.equal(s.fragments.length,1)
  assert.equal(s.fragments[0].side,-1)
  assert.ok(s.fragments[0].blade.plastic.tipY>.001)
})
test('Cab changes, forecasts, worker transfer and restart keep independent fracture state',()=>{
  const s=cracked()
  settleStart(s)
  const fleet=new Fleet(s), start=fleet.active
  run(fleet,.68,up)
  const before=s.flex.right.plastic.fracture.history.slice()
  for(const copy of [branch(s),restore(structuredClone(snapshot(s)))]){
    run(copy,.40,up)
    assert.equal(copy.fragments.length,1)
    assert.deepEqual(s.flex.right.plastic.fracture.history,before)
    assert.equal(s.fragments.length,0)
  }
  run(fleet,.34,up)
  const f=s.fragments[0]
  assert.ok(f)
  const pose=f.o.clone()
  for(const copy of [branch(s),restore(structuredClone(snapshot(s)))]){
    const g=copy.fragments[0]
    assert.notEqual(g,f)
    assert.equal(g.com,g.o)
    assert.notEqual(g.blade.plastic.fracture.history,f.blade.plastic.fracture.history)
    run(copy,.10)
    assert.ok(g.o.y<pose.y)
    assert.ok(f.o.equals(pose))
  }
  run(fleet,1.5)
  assert.ok(fleet.park())
  fleet.idle()
  assert.ok(fleet.board(fleet.units[1]))
  assert.equal(fleet.world.fragments[0],f)
  assert.ok(!fleet.world.flex.right.plastic?.fracture?.broken)
  assert.ok(fleet.park())
  const live=fleet.board(start)
  assert.equal(live,s)
  assert.equal(s.fragments.length,1)
  assert.ok(s.flex.right.plastic.fracture.broken)
  assert.equal(cracked().fragments.length,0)
})
test('A parked break releases a retained pallet and removes its parked hull once',()=>{
  const s=new Sim({truck:'4250',spawn:'open',height:.95,tilt:0,mass:900})
  settleStart(s)
  const fleet=new Fleet(s)
  assert.ok(fleet.park())
  const b=fleet.units[0].body
  const start=s.stock.length,m=b.mass
  assert.equal(b.cargo.p.mass,900)
  seedCrack(b.flex.right,15)
  b.awake=true
  // Test passive load release near a critical pre-existing flaw.
  for(let i=0;i<160 && !s.fragments.length;i++)fleet.idle()
  assert.equal(s.fragments.length,1)
  assert.equal(b.cargo,null)
  assert.equal(s.load,null)
  assert.ok(!b.kinds.includes('load'))
  assert.equal(s.stock.length,start+1)
  close(b.mass+900+s.fragments[0].mass,m)
  for(let i=0;i<30;i++)fleet.idle()
  assert.equal(s.fragments.length,1)
  assert.ok(s.stock.at(-1).body.com.toArray().every(Number.isFinite))
})
test('Simultaneous fracture on a moving chassis conserves mass, linear and angular momentum',()=>{
  const s=new Sim({truck:'7500',spawn:'open',height:1.6,tilt:0,mass:0,attachment:'extensions'})
  s.v.set(.8,-.15,.2)
  s.omega.set(.04,.32,-.06)
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  s.L.copy(s.omega).applyMatrix3(rotateTensor(s.mass.I,s.q))
  s.act.h=.32
  const linear=s.v.clone().multiplyScalar(s.mass.mass)
  const angular=s.L.clone().add(new V().crossVectors(s.com,linear))
  const m=s.mass.mass
  for(const [blade,u] of [[s.flex.left,.25],[s.flex.right,1.22]]){
    const d=seedCrack(blade,1,'top',u)
    d.broken=true
    d.crack=1
  }
  separateBlades(s)
  assert.equal(s.fragments.length,2)
  const P=s.v.clone().multiplyScalar(s.mass.mass)
  const L=s.L.clone().add(new V().crossVectors(s.com,P))
  let total=s.mass.mass
  for(const f of s.fragments){
    P.addScaledVector(f.v,f.mass)
    L.add(f.L).addScaledVector(f.o.clone().cross(f.v),f.mass)
    total+=f.mass
  }
  close(total,m)
  close(P.distanceTo(linear),0)
  close(L.distanceTo(angular),0)
  assert.equal(s.fragments[1].core,0)
})
