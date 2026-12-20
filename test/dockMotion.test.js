import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Box3, Vector3 as V} from 'three'
import {dockTruck as D, truck as T, setPhysicsRate, physicsRates} from '../src/spec.js'
import {Sim} from '../src/physics.js'
import {truckBoxes} from '../src/geometry.js'
import {face, forkRot, dockPivot, carriageVelocity, dockStages} from '../src/inertia.js'
import {dockTilt, baseEye, mastEye} from '../src/dockTilt.js'
import {dockMast} from '../src/dockMast.js'
import {mastExtension} from '../src/mast.js'
import {dockCompliance, compliance, dockEI, EI} from '../src/flex.js'
import {forkGeometry} from '../src/forkmesh.js'

const near=(a,b=0,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

test('4250 tilt cylinders follow both clevis pins and keep the piston between the ports',()=>{
  const base=new Group(), pivot=new Group(), rails=new Group()
  base.add(pivot)
  pivot.position.copy(dockPivot)
  pivot.add(rails)
  rails.position.copy(dockPivot).negate()
  const link=dockTilt(base,rails)
  const s=new Sim({truck:'4250',height:D.lift,mass:1100})
  for(const sway of [-.012,0,.012]) {
    s.mastDX=sway
    s.mastDZ=-sway
    let last=Infinity
    for(let i=0;i<=320;i++){
      s.tilt=D.tiltDown+(D.tiltUp-D.tiltDown)*i/320
      pivot.quaternion.copy(forkRot(s))
      link.update(pivot.quaternion)
      base.updateMatrixWorld(true)
      for(const [j,{ram,shaft}] of link.pair.entries()) {
        const side=2*j-1
        near(ram.getWorldPosition(new V()).distanceTo(baseEye(side)))
        near(shaft.getWorldPosition(new V()).distanceTo(rails.localToWorld(mastEye(side))))
        const length=shaft.position.y
        assert.ok(length-.280>.097 && length-.250<.294)
        assert.ok(length-.070>.371)
        near(shaft.scale.y,1)
        near(ram.scale.y,1)
      }
      const [a,b]=link.pair.map(({shaft})=>shaft.position.y)
      if(!sway)near(a,b)
      assert.ok(a<last)
      last=a
    }
  }
})

test('4250 heel contact velocity matches directly differentiated lift, lateral shift, tilt and sway',()=>{
  const s=new Sim({truck:'4250',mass:1100})
  const rate={h:.32,shift:-.031,tilt:1.6,mastDX:.017,mastDZ:-.042}
  Object.assign(s.act,rate)
  Object.assign(s,{mastDX:.014,mastDZ:-.011,mastVX:rate.mastDX,mastVZ:rate.mastDZ,shift:.07,tilt:3.1})
  for(const h of [1.45,2.51,4.74]){
    s.h=h
    const at=dt=>{
      const x={...s}
      for(const name in rate)x[name]+=rate[name]*dt
      return face(x)
    }
    const d=1e-5, measured=at(d).sub(at(-d)).multiplyScalar(.5/d)
    near(carriageVelocity(s).distanceTo(measured))
  }
})

test('4250 published free clearance and assumed flow handoff remain separate in both directions',()=>{
  near(D.free+D.extended-D.lift,D.collapsed)
  near(mastExtension({h:D.free,spec:D}),0)
  near(mastExtension({h:D.lift,spec:D}),D.railTravel)
  try {
    for(const rate of physicsRates){
      setPhysicsRate(rate)
      const s=new Sim({truck:'4250',height:.81,mass:0})
      let count=0
      for(const lift of [1,-1]){
        for(let i=0;i<rate*1.95;i++){
          s.step({lift})
          if(s.mastHits!==count){
            near(s.h,D.handoff)
            assert.equal(s.mastDir,lift)
            count++
          }
          if(s.h<D.handoff-1e-7)near(mastExtension(s))
        }
        assert.equal(count,lift===1?1:2)
        assert.equal(s.h>D.handoff,lift===1)
      }
    }
  } finally {setPhysicsRate(240)}
})

test('4250 mast stage envelopes contain the fixed steel of the corresponding mesh',()=>{
  const root=new Group(), s={h:D.minLift,spec:D}
  const mast=dockMast(root,s)
  mast.update(s,0)
  root.updateMatrixWorld(true)
  for(const [i,unit] of [mast.outer,mast.mid,mast.top].entries()){
    const b=new Box3()
    unit.traverse(p=>{if(p.isMesh&&!p.isInstancedMesh)b.expandByObject(p,true)})
    const {width,base,z,depth}=dockStages[i]
    const hull=new Box3(new V(-width/2,base,z-depth/2),new V(width/2,D.collapsed,z+depth/2))
    assert.ok(hull.expandByScalar(1e-6).containsBox(b),unit.name)
  }
})

test('4250 blade gauge governs the rendered section, contact patches and bending stiffness',()=>{
  const ratio=(.0381/.044)**3
  near(dockEI/EI,ratio)
  near(compliance(1,.6)/dockCompliance(1,.6),ratio)
  for(const [truck,spec] of [['4250',D],['7500',T]]){
    const s=new Sim({truck,mass:0,height:.34})
    const geo=forkGeometry(false,s.dock)
    const p=geo.getAttribute('position')
    let low=Infinity,high=-Infinity
    for(let i=0;i<p.count;i++)if(p.getZ(i)<-.2&&p.getZ(i)>-.4) {
      low=Math.min(low,p.getY(i))
      high=Math.max(high,p.getY(i))
    }
    near(high-low,spec.blade,1e-7)
    const contacts=truckBoxes(s).filter(b=>b.kind==='fork'&&b.forkAt<.5)
    assert.ok(contacts.length>=4)
    for(const b of contacts)near(2*b.l[1],spec.blade)
  }
})
