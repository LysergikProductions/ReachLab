import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim, supportDistance } from '../src/physics.js'
import { branch } from '../src/forecast.js'
import { palletBox, fixed, overlap } from '../src/geometry.js'
import { runSample, csv } from '../src/telemetry.js'

function run(s,n,u) {
  for (let i=0;i<n;i++) s.step(u)
}
test('A spinning drive wheel limits pallet push on snow and allows backing out', () => {
  // Keep the 7500 mast clear of the new overhead beam while both
  // pallets transmit traction force to the closed door.
  const s = new Sim({ truck:'7500', spawn:'dock', height:.22, snow:true, extension:.026, acceleration:'hard' })
  s.o.z = 12 // Dock 03 keeps its shutter down.
  s.com.copy(s.world(s.mass.c))
  const b = palletBox({ id:1220,x:-16.594,y:0,z:s.o.z,yaw:Math.PI/2,mass:650,depth:0.6,lateral:0,cargoY:0.6 })
  s.stock.push(b)
  let peakSlip = 0
  for(let i=0;i<1440;++i){
    s.step({drive:1})
    if(s.wheels[3].onSnow && Math.abs(s.speed)<.01) peakSlip=Math.max(peakSlip,s.wheels[3].longSlip)
  }
  const w = s.wheels[3], x = s.o.x
  assert.ok(w.onSnow && peakSlip > 2 && Math.abs(s.speed)<0.01)
  assert.ok(w.tractionState==='recover' && w.tractionScale<.4 && Math.abs(w.longSlip)<.07)
  // At the settled wall contact the pallet receives part of the
  // reduced motor effort. Rolling drag takes the rest.
  assert.ok(w.driveForce > 1000 && w.driveForce < 2000)
  assert.ok(s.pushN > .4*w.driveForce && s.pushN < w.driveForce)
  assert.ok(fixed.every(o=>(overlap(b,o)?.depth || 0)<0.003))
  run(s,960,{drive:-0.2})
  assert.ok(s.o.x>x+0.75 && s.lifted===0)
  assert.ok(Math.abs(b.p.x+16.595)<0.003)
})

test('Swivel assembly rolls both rear tyres about the pin and keeps a convex support hull through lock',()=>{
  for (const steering of [-1,1]) {
    const s = new Sim({truck:'4250',mass:0,assist:false})
    run(s,40,{steer:steering})
    const [rr,rl]=s.wheels.slice(2)
    assert.ok(rr.tread * rl.tread < 0)
    const saved=JSON.stringify(s.corners), b=branch(s)
    run(b,240,{steer:steering})
    assert.equal(saved,JSON.stringify(s.corners))
    assert.equal(b.corners[2],b.corners[3])
    for (const w of b.wheels.slice(2)) {
      assert.equal(w.steer,b.steer)
      assert.ok(Math.abs(Math.hypot(w.x,w.z)-0.07)<1e-10)
      for(let i=0;i<4;i++) assert.ok(supportDistance(w.x,w.z,i,b.corners)>-1e-9)
    }
    assert.ok(Number.isFinite(b.line.margin) && b.line.margin>0.1)
  }
})

test('Live logs preserve the legacy prefix and provide per-contact grip and both motors',()=>{
  for (const truck of ['4250','7500']) {
    const s=new Sim({truck,spawn:'dock',mass:0})
    run(s,960,{drive:1,fine:true})
    const [keys,values]=csv([runSample(s,{drive:1})]).trim().split('\r\n').map(r=>r.split(','))
    assert.equal(keys.length,values.length)
    assert.equal(new Set(keys).size,keys.length)
    assert.equal(keys[169],'truck')
    const row=Object.fromEntries(keys.map((name,i)=>[name,values[i]]))
    assert.equal(row.truck,s.spec.name)
    assert.equal(row.FL_surface,'snow')
    assert.equal(row.RR_surface,'concrete')
    assert.ok(+row.FL_wet_pct>0 && +row.FL_mu<+row.RR_mu)
    assert.equal(row.second_brake_mode,s.dock?'drive':'')
  }
})

test('Identical low-speed brake requests on snowy and cleared plates produce different stops',()=>{
  for(const truck of ['4250','7500']){
    const stop=(snow)=>{
      const s=new Sim({truck,spawn:'dock',mass:0,snow,deadman:'immediate'})
      // The reach has 0.625 m of leveler travel after its drive tyre
      // enters the plate. Stop short of the front beam on both surfaces.
      const target = truck === '7500' ? .6 : 1
      while(s.o.x > -13.115 && s.clock < 12) s.step({drive:.28 * target})
      const v=s.groundSpeed, x=s.o.x, t=s.clock
      assert.ok(Math.abs(v-target)<0.002 && s.wheels.every(w=>w.onPlate))
      while(s.groundSpeed>0.01 && s.clock-t<4) {
        s.step({brake:true})
        for(const w of s.wheels) if(w.powered) assert.equal(w.rpm,0)
        assert.equal(s.contact,'')
      }
      assert.ok(s.groundSpeed<=0.01)
      return x-s.o.x
    }
    const dry=stop(false), snow=stop(true)
    assert.ok(snow>dry*2)
    console.log(truck,'at',truck === '7500' ? .6 : 1,'m/s, immediate brake, empty, metres on clear and snowy plates',dry,snow)
  }
})
