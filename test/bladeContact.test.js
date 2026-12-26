import test from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 as V, Quaternion } from 'three'
import { Sim } from '../src/physics.js'
import { DT, TPS, setPhysicsRate } from '../src/spec.js'
import { face, forkRot } from '../src/inertia.js'
import { obb, palletBox, truckBoxes } from '../src/geometry.js'
import { freight } from '../src/freight.js'
import { bladeRows, finishBlades } from '../src/bladeContact.js'
import { compliance, dockCompliance, sleeveCompliance, dockSleeveCompliance, tipLocal } from '../src/flex.js'
import { forkGeometry } from '../src/forkmesh.js'
import { snapshot, restore } from '../src/snapshot.js'
import { csv, runSample } from '../src/telemetry.js'
import { captureContact } from '../src/bladeReadout.js'

const near=(a,b,tol)=>assert.ok(Math.abs(a-b)<tol, a+' vs '+b+' ± '+tol)
function clear(s,impact=false){
  for(const b of [s.flex.left,s.flex.right]){
    assert.equal(b.contactFx||0,0)
    assert.equal(b.contactFy||0,0)
    assert.equal(b.contactFz||0,0)
    // A brief end-on impact at the thinnest nose can leave a local
    // trace of set. All spring motion must still return to zero.
    if(impact){
      const p=b.plastic
      assert.equal(b.tip,p?.tipY||0)
      assert.ok(Math.hypot(p?.tipY||0,p?.tipX||0,p?.tipZ||0)<1e-7)
    }else assert.equal(b.tip,0)
    assert.ok(!b.contactX && !b.contactY && !b.contactZ)
  }
}
// Repeat a force-controlled experiment in the local fork frame. These
// independent compliance integrals also back the original pallet solver.
function hold(s,axis,force,u=s.flex.length,x=0,y=0){
  const rot=s.q.clone().multiply(forkRot(s))
  const point=new V(x+s.spec.forkOffset,y,-u).applyQuaternion(rot).add(s.world(face(s)))
  for(let i=0;i<.5*TPS;i++){
    const c=s.impact(point,axis.clone().applyQuaternion(rot),0,new V())
    c.kind='fork'
    c.side=1
    const system=bladeRows(s,[c])
    c.normal.lambda=force*DT
    finishBlades(s,system)
  }
}
for(const truck of ['7500','4250']){
  for(const attachment of ['forks','extensions']){
    test(truck+' '+attachment+' · direct tip response agrees with independent tapered-beam compliance',()=>{
      setPhysicsRate(120)
      const s=new Sim({truck,attachment,mass:0,height:.3,tilt:1.5})
      s.step()
      const l=s.flex.length
      const K=s.dock?(s.flex.extended?dockSleeveCompliance:dockCompliance):
        (s.flex.extended?sleeveCompliance:compliance)
      assert.equal(s.flex.extended,attachment==='extensions')
      hold(s,new V(0,-1,0),1000)
      const b=s.flex.right
      near(b.tip,1000*K(l,l),.002*1000*K(l,l))
      near(b.contactFy,-1000,1e-8)
      near(s.flex.left.tip,0,1e-12)
      const full=b.tip
      hold(s,new V(0,-1,0),500)
      near(b.tip,full/2,1e-9)
      hold(s,new V(0,1,0),1000,.45)
      near(b.tip,-1000*K(l,.45),1e-7)
      assert.ok(Math.abs(b.tip)<full*.35)
      finishBlades(s,null)
      assert.ok(b.tip<0 && b.tip>-1000*K(l,.45))
      for(let i=0;i<TPS/2;i++)finishBlades(s,null)
      clear(s)
    })
  }
  test(truck+' · longitudinal force, side eccentricity, collision envelope, mesh and independent replay state',()=>{
    setPhysicsRate(120)
    const s=new Sim({truck,mass:0,height:.3})
    s.step()
    const b=s.flex.right, l=s.flex.length
    hold(s,new V(0,0,1),3000,.42,0,-s.spec.blade/2)
    near(b.tip,0,1e-10)
    near(b.contactX.at(-1),0,1e-10)
    assert.ok(b.contactZ.at(-1)>0)
    hold(s,new V(0,0,1),3000,l,.015,-.003)
    assert.ok(b.tip<0 && b.contactX.at(-1)>0 && b.contactZ.at(-1)>0)
    const pos=tipLocal(s,1)
    const last=truckBoxes(s).filter(a=>a.forkSide===1).at(-1)
    const end=last.o.clone().addScaledVector(last.e[1],last.l[1]).addScaledVector(last.e[2],-last.l[2])
    near(end.distanceTo(pos.clone().applyQuaternion(s.q.clone().multiply(forkRot(s))).add(s.world(face(s)))),0,1e-8)
    const mesh=forkGeometry(false,s.dock)
    const xyz=mesh.attributes.position
    const original=xyz.array.slice()
    const indices=Array.from({length:xyz.count},(_,i)=>i).filter(i=>
      Math.abs(xyz.getZ(i)+l)<1e-6 && Math.abs(xyz.getY(i))<1e-7)
    assert.ok(indices.length>0)
    mesh.userData.bend(b)
    for(const i of indices)near(xyz.getY(i),-b.tip,1e-8)
    const clone=s.flex.clone(), branch=restore(structuredClone(snapshot(s)))
    assert.deepEqual(branch.flex.right.contactX,b.contactX)
    for(let i=0;i<TPS/2;i++)finishBlades(s,null)
    mesh.userData.bend(b)
    assert.deepEqual(xyz.array,original)
    mesh.dispose()
    clear(s)
    assert.ok(branch.flex.right.contactY.at(-1)>0 && clone.right.contactX.at(-1)>0)
  })
  for(const hz of [60,120,240])for(const wood of [false,true]){
    test(truck+' at '+hz+' TPS · '+(wood?'push an 800 kg pallet':'push a stop with one blade')+' and back clear',()=>{
      setPhysicsRate(hz)
      const s=new Sim({spawn:'open',mass:0,truck,height:.175,tilt:0})
      const p=s.world(face(s)), z=p.z-s.flex.length
      let box
      if(wood){
        box=palletBox(freight('cartons',999,{x:p.x,y:0,z:z-.76,mass:800}))
        s.stock.push(box)
      } else {
        const q=new Quaternion().setFromAxisAngle(new V(0,1,0),.15)
        s.fixed=[obb(new V(p.x+s.spec.forkOffset,.25,z-.235),q,.21,.5,.14,'wall')]
      }
      let meter
      for(let i=0;i<2.5*TPS;i++){
        s.step({drive:.25})
        meter=captureContact(meter,s)
        if(!wood)assert.ok(!s.flex.left.contactX)
      }
      const r=s.flex.right
      const sample=runSample(s,{drive:.25})
      const header=csv([sample]).split('\r\n')[0].split(',')
      assert.equal(header.length,sample.length)
      assert.equal(sample[header.indexOf('right_fork_contact_aft_N')],r.contactFz)
      assert.equal(sample[header.indexOf('right_fork_contact_up_mm')],r.contactY.at(-1)*1000)
      assert.equal(sample[header.indexOf('left_fork_contact_right_N')],s.flex.left.contactFx||0)
      assert.ok(meter.right.force[0].value>=meter.right.kN)
      assert.ok(meter.right.tip[0].value>=meter.right.mm)
      if(wood){
        assert.ok(z-.76-box.o.z>1, "Distance moved: "+(z-.76-box.o.z))
        assert.equal(s.load,null)
        for(const b of [s.flex.left,r]){
          assert.ok(b.contactFz>500 && b.contactFz<2500)
          assert.ok(Math.abs(b.contactY.at(-1))>1e-5)
        }
      }else{
        assert.ok(r.contactFz>5000 && r.contactFz<9500)
        assert.ok(r.contactX.at(-1)<-.0003 && r.contactY.at(-1)>.0003)
        assert.equal(meter.left.mm,0)
      }
      for(let i=0;i<2*TPS;i++){
        s.step({drive:-.3})
        meter=captureContact(meter,s)
      }
      clear(s,!wood)
      // The lower reach-truck plug limit changes the time of separation.
      // Give the peak meter its one-second window after clearing the load.
      for (let i=0; i<TPS && (meter.right.force.length || meter.right.tip.length); i++) {
        s.step({drive:-.3})
        meter=captureContact(meter,s)
      }
      assert.equal(meter.right.force.length+meter.right.tip.length,0)
    })
  }
}
