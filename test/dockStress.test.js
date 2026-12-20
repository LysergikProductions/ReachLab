import test from 'node:test'
import assert from 'node:assert/strict'
import {G,DEG,dockTruck as t} from '../src/spec.js'
import {Sim} from '../src/physics.js'
import {dockPivot,forkRot} from '../src/inertia.js'
import {ramLength} from '../src/dockTilt.js'
import {dockStress,tiltHold} from '../src/dockStress.js'
import {solveDockBars} from './strain-study/dock-bars.js'
import {stressField} from '../src/strainField.js'

const pose=(kg=1814,shift=0,tilt=0,f=.5,a=.61,b=.61)=>({
  shift,tilt,h:.34,flex:{left:{at:a,force:f*kg*G},right:{at:b,force:(1-f)*kg*G}}
})
const close=(actual,expected,tol=1e-8)=>assert.ok(Math.abs(actual-expected)<tol,`${actual} vs ${expected} ±${tol}`)

test('4250 stress · two unequal 804 mm solids balance loads and reproduce the compact calibration',()=>{
  for(const p of [pose(),pose(1190,.053,-1.5,.61,.51,.88),pose(1814,-.102,5)]) {
    const before=JSON.stringify(p)
    const field=dockStress(p)
    const direct=solveDockBars({ec:210,nu:.3,modes:field.load.modes,shift:p.shift*1000})
    assert.equal(field.spanMM,804)
    for(const [i,name] of ['upper','lower'].entries()){
      const b=direct[i]
      close(b.xyz[2],p.shift*1e3-402)
      close(b.xyz.at(-1),p.shift*1e3+402)
      close(b.xyz.at(-2)-b.xyz[1],i?99:84)
      close(b.xyz.at(-3)-b.xyz[0],28)
      assert.ok(b.balance.relative<1e-8)
      for(const m of b.balance.momentNmm)close(m,0,1e-4)
      for(const f of b.balance.forceN)close(f,0,1e-6)
      close(field[name+'Peak'],b.stressMPa,2)
      close(field[name+'Twist'],(b.twistRangeRad[1]-b.twistRangeRad[0])/DEG,.005)
      for(let j=0;j<33;j++){
        const peak=Math.max(...b.vm.subarray(Math.max(0,j*3-1)*45,(j*3+2)*45))
        close(field[name][j],peak,4)
      }
    }
    // The two shelf reactions support the forks and slide plus cargo.
    const shelf=direct[0].patches.filter(p=>p.name==='Shelf pad')
    const load=p.flex.left.force+p.flex.right.force
    close(shelf.reduce((a,f)=>a+f.forceN[1],0),load+(t.forks+.6*t.carriage)*G*Math.cos(p.tilt*DEG),1e-5)
    const guides=direct.flatMap(b=>b.patches.map(p=>p.name==='Shelf pad'?p.forceN[1]:
      p.forceN[0]*(p.name==='Captive liner'?-1:1)))
    for(let i=0;i<6;i++)close(field.guides[i],guides[i],35)
    assert.equal(JSON.stringify(p),before)
  }
})
test('4250 stress · opposed slides mirror the field and do not alter the 7500 table',()=>{
  const p=pose(1275,.061,3,.19,.87,.43)
  const before=stressField(p)
  const a=dockStress(p), b=dockStress({...p,shift:-p.shift,flex:{left:p.flex.right,right:p.flex.left}})
  for(const name of ['upper','lower'])assert.deepEqual(a[name],b[name].reverse())
  assert.notEqual(a.upperPeak,before.upperPeak)
  assert.deepEqual(stressField(p),before)
  assert.equal(dockStress(pose(1500,.102,0,0)).unseated,true)
  assert.equal(dockStress(pose()).unseated,false)
  assert.ok(dockStress(pose(0)).upperPeak>0)
})
test('4250 pressure · independent length derivatives balance the complete tilted truck assembly',()=>{
  for(const tilt of [-3,0,5])for(const mass of [0,1814]) {
    const s=new Sim({truck:'4250',height:t.lift,tilt,depth:.61,mass})
    const hold=tiltHold(s,s)
    let armSum=0
    for(const side of [-1,1]){
      const length=delta=>ramLength(side,forkRot({...s,tilt:tilt+delta/DEG}))
      const delta=1e-5
      const arm=(length(-delta)-length(delta))/(2*delta)
      close(hold.arms[side<0?0:1],arm)
      armSum+=arm
    }
    const bearing=s.world(dockPivot)
    const axis=dockPivot.clone().set(1,0,0).applyQuaternion(s.q)
    const force=dockPivot.clone().set(0,-G,0)
    const moving=s.mass.parts.filter(p=>/mast|Carriage|Forks|Pallet/.test(p.name))
    assert.equal(moving.length,mass?10:9)
    const torque=moving.reduce((sum,p)=>sum-s.world(p.pos).sub(bearing).cross(force).dot(axis)*p.m,0)
    const retract=torque>0
    assert.equal(hold.chamber,retract?'Rod':'Cap')
    const area=Math.PI*(30**2-(retract?17.5**2:0))
    close(hold.tiltMPa*area*armSum,Math.abs(torque),1e-4)
    if(!mass&&tilt===5)assert.equal(hold.chamber,'Cap')
  }
})
test('4250 pressure · static moment includes only the part of loose stock carried by the mast',()=>{
  const s=new Sim({truck:'4250',height:.25,mass:0})
  const a=tiltHold(s,s)
  const com=s.world(dockPivot).add(dockPivot.clone().set(0,0,-1).applyQuaternion(s.q))
  const box={body:{com}}
  s.borne=[{box,m:900,lift:250}]
  const b=tiltHold(s,s)
  const g= com.clone().set(0,G,0).applyQuaternion(s.q.clone().invert())
  close(b.torque-a.torque,250*g.y)
  s.borne=null
  s.pickup={box}
  s.supportedKg=250
  close(tiltHold(s,s).torque,b.torque)
})
