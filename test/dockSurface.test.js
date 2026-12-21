import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {Sim} from '../src/physics.js'
import {ground,drain,DT} from '../src/spec.js'
import {joint,deckProfile,floorHeight,floorVelocity,wheelTerrain,bedShare} from '../src/dockSurface.js'
import {jointSound} from '../src/acoustics.js'
import {branch,point} from '../src/forecast.js'
import {snapshot,restore} from '../src/snapshot.js'
import {roadGrip} from '../src/snow.js'
const near=(x,y,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y)
const sim=(opts={})=>new Sim({spawn:'trailer',...opts})
const n=new Vector3()
const drive=(s,until,u,count=5000)=>{
  for(let i=0;i<count&&!until();i++)s.step(u)
  assert.ok(until(),'timed out at '+s.o.x)
}
const run=(s,count,u={})=>{for(let i=0;i<count;i++)s.step(u)}

test('Loaded datum moves the rear sill, nose, cargo, deck and roof together without changing the drain',()=>{
  for(const sign of [1,-1]) {
    const s=sim({trailerHeight:190*sign}),p=deckProfile(s),y=.16*sign
    near(s.dockBed.y,y)
    near(s.fixed.at(-1).o.y,2.794+.06+y)
    for (const b of s.stock) if(b.p.lot)near(b.p.y,y)
    near(floorHeight(s,-13,5),0)
    near(floorHeight(s,joint.end,5),p.endY)
    near(floorHeight(s,joint.toe,5),y+.006)
    near(floorHeight(s,-19,5),y)
    near(floorHeight(s,-16,-2),0)
    near(floorHeight(s,drain.x,drain.z),ground(drain.x,drain.z,s.cfg.slope))
    near(bedShare(s,(joint.hinge+joint.toe)/2,5),.5)
    s.dockBed.vy=.045
    s.dockBed.slopeV=.0015
    near(floorVelocity(s,(joint.hinge+joint.toe)/2,5),.5*(.045-.22*.0015))
    near(floorVelocity(s,-32,5),.045-14*.0015)
  }
})
test('Tyres bridge the closed Dock 03 hinge, side and end slots by radius. Opposite edges produce opposite gradients',()=>{
  const s=new Sim({spawn:'dock',truck:'4250'})
  for(const r of [.0635,.127,.206375]){
    const sag=d=>Math.sqrt(r*r-d*d)-r
    near(wheelTerrain(s,-13,12,n,r),sag(.018))
    near(wheelTerrain(s,-16,13.3,n,r),sag(.016))
    near(wheelTerrain(s,joint.closedEnd,12,n,r),sag(.014))
    near(wheelTerrain(s,-13,-10,n,r),0)
    wheelTerrain(s,-13.009,12,n,r)
    assert.ok(n.x>0)
    wheelTerrain(s,-12.991,12,n,r)
    assert.ok(n.x<0)
    near(n.length(),1)
    s.cfg.dockJoints=false
    near(wheelTerrain(s,-13,12,n,r),0)
    near(wheelTerrain(s,-16,13.3,n,r),0)
    s.cfg.dockJoints=true
  }
})
test('Finite tread bridges the 6 mm toe without losing the climb or injecting a vertical jump',()=>{
  const s=sim({suspension:false})
  for(const r of [.206375,.127]){
    let previous=0, rise=0
    for(let i=-110;i<=40;i++){
      const h=wheelTerrain(s,joint.toe+i*.001,5,n,r)
      assert.ok(Math.abs(previous-h)<.00015)
      assert.ok(n.y>.98)
      rise+=-n.x/n.y*.001
      previous=h
    }
    near(previous,floorHeight(s,joint.toe+.04,5),1e-6)
    near(rise,previous,.00013)
  }
})
test('Snow follows the deployed lip, leaves the bed dry and can be disabled independently of suspension and slope',()=>{
  const s=sim({trailerHeight:-125,dockJoints:false,suspension:false}), w=s.wheels[0]
  near(floorHeight(s,-15.61,5),-.0625)
  near(floorHeight(s,joint.toe,5),-.125)
  roadGrip(s,w,-18.12,5)
  assert.ok(w.onSnow && w.onPlate)
  roadGrip(s,w,-18.3,5)
  assert.ok(!w.onSnow && !w.onPlate)
  s.cfg.snow=false
  roadGrip(s,w,-18.12,5)
  assert.ok(w.onPlate && !w.onSnow)
  run(s,850,{drive:.5})
  near(s.dockBed.y,-.125)
  near(s.dockBed.frontY,-.125)
  assert.ok(s.dockBed.truckN>1000 && s.wheels.every(w=>!w.wet))
  assert.equal(s.jointHits,0)
})
test('A changing trailer predicts the exact same 120 ticks in isolation and after worker transfer',()=>{
  const s=sim({trailerHeight:125})
  run(s,850,{drive:.38})
  const a=branch(s), b=restore(structuredClone(snapshot(s))), before=point(s)
  assert.ok(s.dockBed.truckN>0)
  assert.notEqual(a.fixed.at(-1),s.fixed.at(-1))
  assert.notEqual(a.dockBed,s.dockBed)
  run(a,120,{drive:.38})
  run(b,120,{drive:.38})
  assert.deepEqual(point(s),before)
  assert.notEqual(a.dockBed.y,s.dockBed.y)
  run(s,120,{drive:.38})
  for(const copy of [a,b]){
    assert.deepEqual(point(copy),point(s))
    assert.deepEqual(copy.dockBed,s.dockBed)
    assert.deepEqual(copy.fixed.at(-1),s.fixed.at(-1))
    assert.deepEqual(copy.stock.at(-1).o,s.stock.at(-1).o)
  }
})
test('A joint knock requires a loaded contact crossing the edge. Paired hits merge',()=>{
  const s=sim()
  for (const w of s.wheels) {
    jointSound(s,w,-12.999,5,12000)
    jointSound(s,w,-13.001,5,12000)
  }
  assert.equal(s.jointHits,1)
  s.clock+=40*DT
  jointSound(s,s.wheels[0],-13.001,5,12000)
  jointSound(s,s.wheels[0],-12.999,5,0)
  assert.equal(s.jointHits,1)
  jointSound(s,s.wheels[0],-13.001,5,12000)
  assert.equal(s.jointHits,2)
})
for(const trailerHeight of [-160,160])for(const snow of [true,false])
test('First row clears the lip both ways at '+trailerHeight+' mm on '+(snow?'snow':'dry steel'),()=>{
  const s=sim({trailerHeight,snow}), d=s.dockBed
  const target=s.stock.find(b=>b.p.lot===1), x=target.o.x
  drive(s,()=>s.o.x<=x+6.5,{drive:.55})
  drive(s,()=>s.o.x<=x+2.5,{drive:.16})
  run(s,160,{brake:true})
  assert.ok(d.y<trailerHeight/1000-.01 && d.truckN>30000)
  assert.ok(s.jointHits>=2)
  assert.equal(s.wheels.some(w=>w.wet>0),snow)
  run(s,120,{lift:1})
  run(s,180)
  assert.ok(s.netKg>1100)
  // A descending plate can put the tilted first lot against the next row.
  // Measure the suspended weight only once clear of its neighbour.
  drive(s,()=>s.o.x>=-9,{drive:-.58})
  run(s,600,{brake:true})
  assert.equal(s.load?.lot,1)
  near(s.netKg,target.p.mass,2)
  assert.ok(d.y>trailerHeight/1000+.003)
  near(d.truckN,0)
  assert.equal(s.tip,false)
  assert.equal(s.recoveries,0)
})
