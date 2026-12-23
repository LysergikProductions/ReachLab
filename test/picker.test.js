import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { pickerSpeed, pickerSwitch, collectCase, orderStatus, orderLines } from '../src/picker.js'
import { pickerStress } from '../src/pickerStress.js'
import { Fleet } from '../src/fleet.js'
import { Walker } from '../src/walking.js'
import { homeEye, placeInCab } from '../src/cab.js'
import { pickerTruck as P, TPS, setPhysicsRate } from '../src/spec.js'
import { face, forkRot } from '../src/inertia.js'
import { Vector3 as V } from 'three'

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,a+' differs from '+b)
function run(sim,t,u={}){for(let j=0;j<Math.round(t*TPS);j++)sim.step(u)}
test('5500 has its own controls, plate, battery, contact triangle and rising camera',()=>{
  setPhysicsRate(120)
  const s=new Sim({truck:'5500',charge:100, mass:0,height:.083,tilt:3,extension:.4,shift:.1,attachment:'sleeves'})
  assert.equal(s.cfg.attachment,'forks')
  assert.equal(s.pack.ah,775)
  near(s.pack.ocv,38.2*2/3,.01)
  assert.equal(s.spec.cap,1361)
  assert.equal(s.wheels.filter(w=>w.powered).length,1)
  assert.equal(s.wheels[3].powered,true)
  run(s,.5,{extend:1,side:1,tilt:1})
  assert.equal(s.reach+s.shift+s.tilt,0)
  assert.equal(s.wheels[2].normal,0)
  for(const i of [0,1,3])assert.ok(s.wheels[i].normal>1000)
  const h=s.h, c=s.mass.c.y, eye=placeInCab(homeEye(),s)
  run(s,23,{lift:1})
  run(s,.8)
  near(s.h,P.lift,.01)
  near(placeInCab(homeEye(),s).y-eye.y,s.h-h,.04)
  assert.ok(s.mass.c.y>c+1)
  assert.equal(pickerSwitch(s,'tether'),'Lower the platform before disconnecting')
  const fixed=new V(0,1.704,.148).applyQuaternion(forkRot(s)).add(face(s))
  near(placeInCab(homeEye(),s).distanceTo(fixed),0)
  assert.ok(s.pack.charge<100 && s.pack.usedWh>0)
  for(const [height,v] of [[.083,10.4/3.6],[1.524,10.4/3.6],[3.81,(10.4/3.6+.44704)/2],[6.096,.44704],[9.296,.44704]]){
    s.h=height
    near(pickerSpeed(s),v)
  }
})
test('Both motion inhibits, the stroke of each gate and the centred steering tyre',()=>{
  const s=new Sim({truck:'5500',mass:0,height:.12})
  run(s,.25)
  const start=s.o.clone(),h=s.h
  assert.match(pickerSwitch(s,'gate'),/inhibited/)
  run(s,.18,{drive:1,lift:1})
  assert.ok(s.gateFraction>0&&s.gateFraction<1)
  run(s,1,{drive:1,lift:1})
  near(s.h,h,.001)
  near(start.distanceTo(s.o),0,.01)
  assert.equal(s.gateFraction,1)
  pickerSwitch(s,'gate')
  pickerSwitch(s,'tether')
  run(s,1,{drive:1,lift:1})
  near(s.h,h,.001)
  near(start.distanceTo(s.o),0,.01)
  pickerSwitch(s,'tether')
  run(s,1,{drive:.4,steer:.7})
  assert.ok(s.groundSpeed>.1)
  assert.match(pickerSwitch(s,'gate'),/Stop/)
  assert.equal(s.gateOpen,false)
  assert.ok(Math.abs(s.wheels[3].steer)>.02)
})
test('5500 stress colours use the actual blade gauge, load arm and independent resultants',()=>{
  const field=(f,a)=>pickerStress({flex:{left:{force:f,at:a},right:{force:0,at:0}}})
  const empty=field(0,0),full=field(5000,.6)
  near(full.root-empty.root,3000)
  near(full.upper[0]-empty.upper[0],6*3000/(P.forkWidth*P.blade**2)/1e6)
  near(full.upper.at(-1),0)
  assert.ok(full.upperTwist>full.lowerTwist)
  assert.deepEqual(full.lower,empty.lower)
})
for(const hz of [60,120,240]){
  test('Grip, pick up 850 kg, land, drag, release, withdraw at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const s=new Sim({truck:'5500',spawn:'pick',mass:850,height:.083})
    run(s,.5)
    assert.equal(s.palletGripped,false)
    for(let i=0;i<4*TPS&&!s.palletGripped;i++)s.step({drive:.18})
    run(s,.6,{brake:true})
    assert.equal(s.palletGripped,true)
    run(s,1,{lift:1})
    run(s,.6)
    assert.equal(s.load?.mass,850)
    assert.ok(s.palletGripped && s.releaseTravel===0)
    run(s,1.8,{lift:-1})
    run(s,.8)
    assert.equal(!!s.load,false)
    assert.equal(s.palletGripped,true)
    const p=s.stock.find(b=>b.p.uid===s.gripUID).p
    const z=s.o.z, start=p.z, height=p.y, capacity=s.gripN
    run(s,1.6,{drive:-1})
    assert.ok(s.o.z-z>.25 && s.palletGripped)
    near(s.o.z-z,p.z-start,.005)
    near(p.y,height,.001)
    assert.ok(s.dragN>2400 && s.dragN<capacity)
    near(s.gripN,capacity,.2)
    run(s,.9,{brake:true})
    s.releaseHeld=true
    run(s,.2)
    assert.ok(!s.palletGripped && s.releaseTravel===1)
    const left=p.z, truck=s.o.z
    run(s,2.5,{drive:-.24})
    assert.ok(s.o.z-truck>1.25&&!s.palletGripped)
    near(p.z,left,.004)
  })
  test('Drive the six-line A order, land and change trucks at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const s=new Sim({spawn:'order'})
    const fleet=new Fleet(s)
    const first=fleet.active
    run(fleet,.1)
    const m0=s.load.mass+s.stock.filter(b=>b.p.source!=null).reduce((a,b)=>a+b.p.mass,0)
    assert.equal(m0,515)
    assert.equal(s.palletGripped,true)
    collectCase(s)
    assert.deepEqual(s.load.cases,[])
    let mass=29,x=0,z=0
    for(const [i,l] of orderLines.entries()){
      const status=()=>orderStatus(s)
      if(status().travel>.32){
        for(let j=0;j<15*TPS&&status().travel>.05;j++)fleet.step({drive:Math.min(.35,status().travel*.5)})
        run(fleet,.5,{brake:true})
      }
      for(let j=0;j<22*TPS&&Math.abs(status().lift)>.05;j++)fleet.step({lift:Math.sign(status().lift)})
      run(fleet,.5)
      assert.equal(fleet.park(),false)
      pickerSwitch(s,'gate')
      assert.equal(status().ready,false)
      run(fleet,.4)
      assert.ok(status().ready,status().msg)
      for(let j=0;j<2;j++){
        assert.ok(collectCase(s).includes(l.sku))
        mass+=l.kg
        const item=s.load.cases.at(-1)
        assert.equal(item.source,i)
        x+=l.kg*item.x
        z+=l.kg*item.z
        near(s.load.lateral,x/mass)
        near(s.load.depth,.6-z/mass)
        assert.equal(s.load.mass,mass)
        assert.equal(s.stock.find(b=>b.p.uid===l.uid)?.p.mass,29+(3-j)*l.kg)
        assert.equal(status().count,2*i+j+1)
      }
      collectCase(s)
      assert.equal(s.load.mass,mass)
      pickerSwitch(s,'gate')
      run(fleet,.5)
    }
    run(fleet,3,{lift:-1})
    run(fleet,.8)
    assert.equal(orderStatus(s).done,true)
    const stored=()=>s.stock.find(b=>b.p.uid==='order-5500')?.p
    assert.equal(stored()?.mass,185)
    const w=new Walker()
    assert.ok(w.exit(s,first.id))
    assert.ok(fleet.park())
    assert.equal(w.nearest(fleet.units)?.id,first.id)
    assert.ok(fleet.board(fleet.units[1]))
    run(fleet,.2)
    assert.ok(fleet.park())
    assert.ok(fleet.board(first))
    run(fleet,.2)
    assert.equal(s.tethered,true)
    assert.equal(s.gateOpen,false)
    assert.equal(orderStatus(s).done,true)
    assert.deepEqual(stored().cases.map(c=>c.source),[0,0,1,1,2,2,3,3,4,4,5,5])
    assert.equal(s.stock.filter(b=>b.p.source!=null).reduce((a,b)=>a+b.p.mass,185),m0)
  })
}

import { runSample, csv } from '../src/telemetry.js'
import { snapshot, restore } from '../src/snapshot.js'
import { advanceCharger } from '../src/charging.js'
import { overlap } from '../src/geometry.js'
test('Worker snapshot preserves order, gate inhibit, centred steering and stock identity',()=>{
  setPhysicsRate(120)
  const s=new Sim({spawn:'order'})
  const fleet=new Fleet(s)
  near(s.mass.parts.reduce((a,b)=>a+b.m,0),P.mass+816+s.cfg.operator+29)
  for(const b of s.stock.filter(b=>b.p.source!=null)){
    assert.ok(!s.stock.some(o=>o!==b&&overlap(o,b)))
    near(b.p.depth,.6-b.p.cases.reduce((a,c)=>a+c.z*c.kg,0)/b.p.mass)
  }
  run(fleet,1.6,{lift:1})
  run(fleet,.55)
  pickerSwitch(s,'gate')
  run(fleet,.12)
  const copy=restore(snapshot(s))
  run(copy,.4,{drive:1,lift:1})
  run(fleet,.4,{drive:1,lift:1})
  near(copy.h,s.h)
  near(copy.o.distanceTo(s.o),0)
  assert.ok(collectCase(copy).includes('Cobalt'))
  assert.equal(copy.load.mass,43)
  assert.equal(s.load.mass,29)
  assert.equal(orderStatus(s).stock.p.mass,85)
  const [cols,row]=csv([runSample(copy,{})]).trim().split('\r\n').map(line=>line.split(','))
  assert.equal(cols.length,row.length)
  for(const k of ['gate_fraction','order_cases','tethered','stringer_gripped'])assert.equal(row[cols.indexOf(k)],'1')
  near(+row[cols.indexOf('platform_m')],copy.h+.114)
})
test('The parked 5500 charges at its own voltage and reconnects on boarding',()=>{
  const f=new Fleet(new Sim({truck:'4250',mass:0}))
  const p=f.units.find(u=>u.sim.picker)
  const c=f.chargers.find(b=>b.unit===p)
  assert.ok(c)
  const start=p.sim.pack.charge
  advanceCharger(c,1200)
  assert.ok(p.sim.pack.charge>start)
  assert.ok(c.volts>23 && c.volts<29)
  assert.ok(f.park() && f.board(p))
  assert.equal(p.sim.chargingBay,null)
  assert.ok(p.sim.tethered&&!p.sim.gateOpen)
})
