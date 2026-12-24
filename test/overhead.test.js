import test from 'node:test'
import assert from 'node:assert/strict'
import {Sim} from '../src/physics.js'
import {guidePaths} from '../src/guidePaths.js'
import {toggleGuidance} from '../src/wireGuidance.js'
import {setPhysicsRate, TPS, pickerTruck} from '../src/spec.js'
import {nearby, truckBoxes, overlap} from '../src/geometry.js'
import {branch} from '../src/forecast.js'
import {snapshot, restore} from '../src/snapshot.js'

// Move the whole test truck to the member of interest on the warehouse
// floor. All of the usual steelwork, inventory and wheel dynamics remain.
function picker(x,z,height,yaw=0,mass=0) {
  const s = new Sim({truck:'5500',spawn:'open',mass,height,charge:100})
  s.o.x=x
  s.o.z=z
  s.q.setFromAxisAngle({x:0,y:1,z:0},yaw)
  s.com.copy(s.world(s.mass.c))
  return s
}

function run(s,seconds,u) {
  for(let i=0; i<Math.round(TPS*seconds); i++) s.step(u)
}

function penetration(s,fixtures) {
  let worst=0
  for(const a of truckBoxes(s,true)) for(const b of fixtures)
    worst=Math.max(worst,overlap(a,b)?.depth||0)
  return worst
}

for(const hz of [60,120,240]) {
  test('5500 stops only under the actual member and can lower at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    for (const [tag,x,z,y,mass] of [
      ['Pipe',-1,8,10.522,0],['Pipe',-1,8,10.522,1100],
      ['Rafter',2.4,9.35,10.9785,0],['Ceiling light',6,9.35,10.7435,0],
    ]) {
      const limit=y-2.159
      const s=picker(x,z,limit-.10,0,mass)
      const fixtures=nearby(s).filter(b=>b.overhead)
      let stop=false, worst=0
      for(let i=0;i<1.5*TPS;i++){
        s.step({lift:1})
        stop ||= s.contact === tag+' · hydraulic stop'
        worst=Math.max(worst,penetration(s,fixtures))
      }
      assert.ok(stop && !s.tip && Math.abs(s.h-limit)<.008,tag+' at '+s.h)
      assert.ok(worst<.002,tag+' penetrated by '+worst)
      const held=s.h
      run(s,.5,{lift:1})
      assert.ok(Math.abs(held-s.h)<.002)
      run(s,.7,{lift:-1})
      assert.ok(s.h<held-.15 && !s.contact && !s.tip)
    }
  })

  test('Aisle A wire approach at full lift stops against pipe, reverses and passes below at '+hz+' TPS',()=>{
    setPhysicsRate(hz)
    const s=picker(22.95,guidePaths[0].z,9.25,-Math.PI/2)
    toggleGuidance(s)
    run(s,1,{})
    assert.equal(s.guidance.mode,'locked')
    const pipe=nearby(s).find(b=>b.pipeRadius && b.o.x===25)
    assert.ok(pipe)
    let worst=0
    for(let i=0;i<3*TPS;i++){
      s.step({drive:1})
      worst=Math.max(worst,penetration(s,[pipe]))
      if(s.contact==='Pipe contact')break
    }
    assert.equal(s.contact,'Pipe contact')
    const at=s.o.x
    assert.ok(at>23.1 && at<23.4 && worst<.003)
    run(s,3,{drive:-1})
    assert.ok(s.o.x<at-.3 && !s.tip)
    run(s,3.5,{lift:-1})
    assert.ok(s.h<8.3)
    run(s,9,{drive:1})
    assert.ok(s.o.x>25 && !s.tip && !s.contact)
  })
}

test('A raised 5500 meets a cross-aisle truss when driving, with free travel 120 mm lower than its underside',()=>{
  setPhysicsRate(120)
  for (const [h,tag] of [[9.25,'Rafter contact'],[8.70,'']]){
    const s=picker(2.4,10.3,h)
    const rafters=nearby(s).filter(b=>b.kind==='rafter')
    let contact='',worst=0
    for(let i=0;i<3*TPS;i++){
      s.step({drive:1})
      if (s.contact) contact=s.contact
      worst=Math.max(worst,penetration(s,rafters))
    }
    assert.equal(contact,tag)
    assert.ok(worst<.003 && !s.tip)
    if(!tag)assert.ok(s.o.z<9.5)
  }
})

test('High setups fit under the first obstruction, full stroke stays available on open floor',()=>{
  setPhysicsRate(120)
  for(const [spawn,limit] of [['aisle',8.363],['turn',8.8195],['open',pickerTruck.lift]]){
    const s=new Sim({truck:'5500',spawn,height:pickerTruck.lift,mass:0})
    assert.ok(s.h<=limit && s.h>limit-.015)
    assert.equal(penetration(s,nearby(s).filter(b=>b.overhead)),0)
    assert.equal(s.events.some(e=>e.msg.includes('overhead clearance')),spawn!=='open')
    if(spawn==='open') assert.equal(s.h,pickerTruck.lift)
  }
  for(const truck of ['4250','7500','5500']){
    const s=new Sim({truck,spawn:'open',height:.34})
    assert.equal(nearby(s).some(b=>b.overhead),false)
  }
})

test('Worker and live prediction retain the same high lift stop as the active truck',()=>{
  setPhysicsRate(120)
  const s=picker(-1,8,8.30)
  const local=branch(s),worker=restore(structuredClone(snapshot(s)))
  for(let i=0;i<TPS;i++){
    for(const sim of [s,local,worker]) sim.step({lift:1})
    assert.equal(worker.h,s.h)
    assert.equal(local.h,s.h)
    assert.equal(worker.contact,s.contact)
  }
  assert.ok(s.h>8.35 && s.h<8.37)
})
