import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix4, Vector3, Box3 } from 'three'
import { dockReeving, dockMast } from '../src/dockMast.js'
import { dockTruck as D } from '../src/spec.js'
import { mastExtension } from '../src/mast.js'
const near=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e, a+' vs '+b)
function *positions(){
  for(let mm=55;mm<=4775;mm+=5)yield {h:mm/1000,spec:D}
  for(let j=0;j<=100;j++)yield {h:D.handoff,spec:D,stageProgress:j*.01}
  for(let slack=0;slack<=.04;slack+=.001)yield {h:D.minLift+slack,spec:D,slack}
}

test('4250 main and free-lift paths conserve chain pitch length through transfer and float',()=>{
  for(const s of positions()){
    const ext=mastExtension(s), p=dockReeving(s,ext)
    near(p.inner,2*p.middle)
    near(p.carriage+p.inner,s.h*1000)
    near(p.free.b,p.carriage+454)
    near(p.stroke*2+55,p.carriage-1000*(s.slack||0))
    for(const {a,b,crown,spec} of [p.main,p.free]) {
      near((crown-a)+(crown-b)+spec.arc,19.05*spec.count)
      assert.ok(crown-Math.max(a,b)>95)
    }
    // Minimum relative engagement of channels. Crown includes no backrest.
    assert.ok(2108-68-p.middle>=350-1e-8)
    assert.ok(p.stroke<=670+1e-8 && p.stroke>=-1e-8)
  }
})

test('4250 stage heights and carriage hose ends are locked to the live solver',()=>{
  const root=new Group()
  const mast=dockMast(root,{spec:D,h:D.lift})
  const lower=new Vector3(), upper=new Vector3(), m=new Matrix4()
  for(const h of [D.lift,2,D.handoff,D.free,.055,.35,D.lift]){
    const s={spec:D,h}, e=mastExtension(s)
    mast.update(s,e)
    near(mast.top.position.y,e)
    near(mast.mid.position.y,e/2)
    near(new Box3().setFromObject(root,true).max.y,D.collapsed+e,1e-6)
    const hoses=root.getObjectByName('Carriage lines')
    for(const i of [1,3]){
      hoses.getMatrixAt(i,m)
      lower.set(0,-.5,0).applyMatrix4(m).applyMatrix4(hoses.matrixWorld)
      upper.set(0,.5,0).applyMatrix4(m).applyMatrix4(hoses.matrixWorld)
      near(lower.y,h+.555,1e-6)
      near(lower.z,-1.568,1e-6)
      near(lower.x,i===1?-.05:.05,1e-6)
      assert.ok(upper.y>lower.y)
    }
  }
})

test('4250 all 404 rigid leaves traverse the four sheaves with seated pins',()=>{
  const root=new Group()
  const mast=dockMast(root,{spec:D,h:D.minLift})
  const m=new Matrix4(), start=new Vector3(), end=new Vector3()
  let worst=0
  for(const s of positions()){
    const e=mastExtension(s)
    mast.update(s,e)
    for(const family of ['Main lift','Free lift']){
      const odd=root.getObjectByName(family+' outer links')
      const even=root.getObjectByName(family+' inner links')
      const count=odd.count
      assert.equal(count,family==='Main lift'?106:96)
      for(const side of [0,1]){
        for(let i=0;i<count;i++){
          const part=i%2?even:odd
          part.getMatrixAt((i>>1)+side*count/2,m)
          near(m.determinant(),1,1e-6)
          start.set(0,-9.525,0).applyMatrix4(m)
          if(i>0) worst=Math.max(worst,start.distanceTo(end))
          end.set(0,9.525,0).applyMatrix4(m)
        }
      }
    }
  }
  assert.ok(worst<.1,'pin offset in mm '+worst)
})
