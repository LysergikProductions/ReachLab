import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { DT, TPS, G, depot, setPhysicsRate } from '../src/spec.js'
import { face, forkRot, dockPivot, massProps } from '../src/inertia.js'
import { seedCrack } from '../src/plastic.js'
import { FRONT_X } from '../src/pushSpec.js'
import { bladeRows, finishBlades } from '../src/bladeContact.js'
import { captureContact } from '../src/bladeReadout.js'
import { barSample, resultant } from '../src/barLoad.js'
import { stressField } from '../src/strainField.js'
import { dockStress, tiltHold } from '../src/dockStress.js'
import { LoadDisplay } from '../src/loadDisplay.js'
import { settleStart } from '../src/circuit.js'

const close=(v,w,e=1e-6)=>assert.ok(Math.abs(v-w)<e,v+' vs '+w)

test('4250 • lifting a fractured left blade into Dock 07 loads the bars without inventing cargo',t=>{
  const original=TPS
  t.after(()=>setPhysicsRate(original))
  setPhysicsRate(240)
  const s=new Sim({truck:'4250',spawn:'dock',height:2.95,tilt:5,mass:0,snow:false})
  for(const [blade,at] of [[s.flex.left,1.05],[s.flex.right,.00556]]){
    const cut=seedCrack(blade,1,'top',at)
    cut.broken=cut.released=true
    cut.crack=1
  }
  s.flex.pose(null)
  s.o.x+=FRONT_X+.969-s.world(face(s)).x
  s.o.z=depot.docks[6]
  s.mass=massProps(s)
  s.com=s.world(s.mass.c)
  settleStart(s)
  const g=new LoadDisplay()
  g.reset(s)
  const step=(ticks,input={})=>{
    for(let i=0;i<ticks;i++){ s.step(input); g.tick(s) }
    g.publish(s)
  }
  // Independently integrate the world-space contact moment to check the
  // tilted frame and the lever on the deformed piece that is still attached.
  const solve=s.solveContacts
  let heelMoment,tiltMoment
  s.solveContacts=function(contacts,...rest){
    const result=solve.call(this,contacts,...rest)
    const heel=s.world(face(s)), pivot=s.world(dockPivot)
    const moment=new Vector3(), aboutPivot=new Vector3()
    for(const c of contacts){
      if(c.kind!=='fork'||c.side!==-1||c.pair)continue
      const f=new Vector3()
      for(const row of [c.normal,c.sideways,c.longitudinal])f.addScaledVector(row.axis,row.lambda/DT)
      const pt=s.com.clone().add(c.normal.r)
      moment.add(pt.clone().sub(heel).cross(f))
      aboutPivot.add(pt.sub(pivot).cross(f))
    }
    heelMoment=moment.applyQuaternion(s.q.clone().multiply(forkRot(s)).invert()).x
    tiltMoment=-aboutPivot.applyQuaternion(s.q.clone().invert()).x
    return result
  }
  step(288,{lift:1})
  step(205)
  const left=s.flex.left, contact=captureContact(null,s).left
  assert.equal(s.wheels.filter(w=>!w.normal).length,2)
  assert.equal(g.netN,0)
  assert.equal(g.flex.left.force,0)
  close(contact.kN,30.57,.10)
  close(resultant(barSample(g,s).flex.left),contact.kN*1000)
  assert.equal(resultant(barSample(g,s).flex.right),0)
  close(left.contactMx,heelMoment)
  assert.ok(heelMoment < -28000)
  const field=dockStress(g,s)
  assert.ok(field.upperPeak>300 && field.lowerPeak>300)
  const tare={...s,flex:{left:{...left,contactFx:0,contactFy:0,contactFz:0,contactMx:0},right:s.flex.right}}
  close(field.load.torque-tiltHold(g,tare).torque,tiltMoment,2)
  step(60,{lift:-1})
  assert.ok(resultant(left)>0 && resultant(left)<contact.kN*1000)
  assert.ok(dockStress(g,s).upperPeak<field.upperPeak)
  step(168,{lift:-1})
  step(144)
  assert.equal(resultant(left),0)
  assert.equal(left.contactMx,0)
  assert.equal(g.netN,0)
  const clear=dockStress(g,s)
  assert.ok(clear.upperPeak<20 && clear.lowerPeak<15)
  assert.ok(clear.upperPeak<dockStress(g).upperPeak)
})

for(const truck of ['7500','4250']){
  const field=q=>truck==='4250'?dockStress(q):stressField(q)
  const pose=(a={},b={})=>({shift:0,tilt:0,h:1,
    flex:{left:{force:0,at:.5,...a},right:{force:0,at:.5,...b}}})
  test(truck+' • signed force, axial offset and heel torque transfer independently to the bars',()=>{
    const s=new Sim({truck,mass:0,height:1,tilt:3})
    s.step()
    const rot=s.q.clone().multiply(forkRot(s))
    const force=(y,z,u,h)=>{
      const dir=new Vector3(0,y,z)
      const pt=new Vector3(-s.spec.forkOffset,h,-u).applyQuaternion(rot).add(s.world(face(s)))
      const c=s.impact(pt,dir.clone().normalize().applyQuaternion(rot),0,new Vector3())
      c.kind='fork'
      c.side=-1
      c.normal.lambda=dir.length()*DT
      return c
    }
    // Zero resultant and nonzero bending couple, including a horizontal
    // push on the underside. Using F multiplied by one station fails here.
    const rows=[force(-2000,0,.9,0),force(2000,0,.3,0),force(0,1000,.4,-.04),force(0,-1000,.4,0)]
    finishBlades(s,bladeRows(s,rows))
    close(resultant(s.flex.left),0)
    close(s.flex.left.contactMx,-1240)
    const sample=pose(s.flex.left),tare=field(pose())
    close((field(sample).load.modes[4]-tare.load.modes[4])*4000,1240)
    assert.ok(field(sample).upperPeak>tare.upperPeak)
    const balanced=pose({force:8000,at:.5,contactFy:8000,contactMx:4000})
    assert.equal(resultant(balanced.flex.left),0)
    field(balanced).load.modes.forEach((value,i)=>close(value,tare.load.modes[i],1e-12))
    const a=field(pose({contactFz:2400})),b=field(pose({},{contactFz:2400}))
    close((a.load.modes[3]-tare.load.modes[3])*1000,-2400)
    assert.deepEqual(a.upper,b.upper.reverse())
    assert.deepEqual(a.lower,b.lower.reverse())
    const cargo=pose({force:100*G,at:.7})
    const withRack=pose({...cargo.flex.left,contactFy:-2000,contactMx:-1200})
    close((field(withRack).load.modes[2]-field(cargo).load.modes[2])*8000,2000)
  })
}
