import test from 'node:test'
import assert from 'node:assert/strict'
import { DT, TPS, physicsRates, setPhysicsRate } from '../src/spec.js'
import { Sim } from '../src/physics.js'
import { runCircuit } from '../src/circuit.js'
import { stepsAhead, spare, Predictor } from '../src/forecast.js'
import { makeTask } from '../src/forecastTask.js'
import { snapshot } from '../src/snapshot.js'
import { LoadDisplay } from '../src/loadDisplay.js'
import { advanceFixed } from '../src/frameClock.js'
import { runSample, csv } from '../src/telemetry.js'
import { Lever } from '../src/travel.js'
function all(f){
  try {for(const hz of [240,60,120,240]){setPhysicsRate(hz);f(hz)}}
  finally{setPhysicsRate(240)}
}
test('Rates switch only among the three exact fixed periods. A slow display can still keep up.',()=>{
  assert.throws(()=>setPhysicsRate(75))
  all(hz=>{
    assert.equal(DT,1/hz)
    let ticks=0,bank=0
    for(let i=0;i<4;i++)bank=advanceFixed(bank+.25,()=>{++ticks},()=>0)
    assert.equal(ticks,hz)
    assert.ok(bank<1e-10)
    let n=0,t=0
    const debt=advanceFixed(.4,()=>{n++; t+=5},()=>t)
    assert.equal(n,8)
    assert.ok(Math.abs(debt+n*DT-.4)<1e-10)
  })
})
test('Half-second forecasts agree with the real truck and restored worker at every rate',()=>{
  all(hz=>{
    assert.equal(stepsAhead,hz/2)
    assert.equal(spare,hz/5)
    const s=new Sim({height:1.985,extension:.3})
    const u={lift:1,side:.3,drive:.2}
    const p=new Predictor().read(s,u)
    const future=makeTask()({state:structuredClone(snapshot(s)),advance:0,input:u})
    assert.equal(p.path.length,20)
    assert.equal(future.length,stepsAhead+spare)
    for(let i=0;i<hz/2;i++)s.step(u)
    assert.equal(p.line.margin,s.line.margin)
    assert.equal(future[stepsAhead-1].height,s.h)
    assert.equal(future[stepsAhead-1].z,s.o.z)
    assert.equal(future[stepsAhead-1].line.margin,s.line.margin)
    assert.equal(s.mastHits,1)
  })
})
test('Real-time windows, readouts, mouse clicks and exported calibration use the selected rate',()=>{
  all(hz=>{
    const s=new Sim({height:4,mass:1100}),l=new Lever(),d=new LoadDisplay()
    d.configure(Math.round(hz*5/12),false)
    d.reset(s)
    const publish=d.publish.bind(d)
    let refresh=0,click=0
    d.publish=(s)=>{++refresh;publish(s)}
    l.press(1);l.release(1)
    const data=[]
    for(let i=1;i<=hz;i++){
      const lift=l.lift(0,0)
      click+=lift
      s.step({lift})
      d.tick(s)
      if(!(i%(TPS/20)))data.push(runSample(s,{lift}))
    }
    assert.equal(refresh,24)
    assert.equal(click,hz/15)
    const [header,...lines]=csv(data).trim().split('\r\n').map(x=>x.split(','))
    assert.equal(lines.length,20)
    assert.equal(Number(lines.at(-1)[0]),1)
    assert.equal(Number(lines.at(-1)[header.indexOf('physics_tps')]),hz)
    assert.ok(lines.every(row=>row.length===header.length&&row.every(c=>c!=='NaN')))
  })
})
test('All three rates pick up the same 1,100 kg pallet, reach full extension, change stages twice and hold it',()=>{
  try{
    const results=physicsRates.map(hz=>{
      let reach=0,entry=0,height=0
      const r=runCircuit(hz,(s,i)=>{
        if(i===2.5*hz)entry=s.o.z
        reach=Math.max(s.reach,reach)
        height=Math.max(s.h,height)
        assert.ok(Number.isFinite(s.o.x+s.o.z+s.h+s.speed+s.netKg))
      })
      assert.equal(r.ticks,12*hz)
      assert.equal(r.state.support,'carried')
      assert.equal(r.state.mass,1100)
      assert.equal(r.state.stageChanges,2)
      assert.equal(r.state.tip,false)
      assert.equal(reach,.577)
      assert.ok(height>2.5)
      return {...r.state,entry}
    })
    for(const r of results){
      const b=results.at(-1)
      assert.ok(Math.abs(r.entry-b.entry)<.002)
      assert.ok(Math.hypot(r.x-b.x,r.z-b.z)<.02)
      assert.ok(Math.abs(r.lift-b.lift)<.008)
    }
  }finally{setPhysicsRate(240)}
})
