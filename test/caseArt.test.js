import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, BoxGeometry, Group, InstancedMesh, Matrix4, MeshBasicMaterial, PerspectiveCamera, Quaternion, Vector3 as V } from 'three'
import { Depot } from '../src/depot.js'
import { Vehicle } from '../src/truck.js'
import { ParkedArt } from '../src/parked.js'
import { Sim } from '../src/physics.js'
import { caseStock, collectCase, orderLines, orderStatus, pickerSwitch } from '../src/picker.js'
import { rackCaseAt } from '../src/caseTap.js'
import { View } from '../src/view.js'
import { homeEye } from '../src/cab.js'
import { CabTurn } from '../src/cabTurn.js'
import { TPS } from '../src/spec.js'
import { placeCase } from '../src/casePacking.js'
import { weighCases } from '../src/caseMass.js'
import { palletBox } from '../src/geometry.js'
import { loadBase, loadRot } from '../src/inertia.js'

const near = (a,b) => assert.ok(a.distanceTo(b)<1e-6, a.toArray()+' vs '+b.toArray())
function canvas(t) {
  const before = globalThis.document
  t.after(()=>{globalThis.document=before})
  const noop=()=>{}, gradient=()=>({addColorStop:noop})
  globalThis.document={getElementById:noop,createElement:()=>{
    const text=[]
    const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
      fillText:s=>text.push(s),measureText:()=>({width:300})},{get:(o,k)=>o[k]??noop})
    return {text,getContext:()=>ctx}
  }}
}

function stockScene(s) {
  // Exercise the production stock/detail path without building walls or scenery.
  const scene=new Group(), stockRoot=new Group(), empty={update(){}}
  scene.add(stockRoot)
  const depot=Object.assign(Object.create(Depot.prototype),{
    scene,stockRoot,wall:new Group(),trailers:[],pushArt:empty,docks:empty,slope:s.cfg.slope
  })
  depot.update(s)
  return {scene,depot}
}

test('Each order deck retains one stock slot across transfers, in-place slip, drop and pickup',t=>{
  canvas(t)
  const s=new Sim({spawn:'order'})
  const {depot}=stockScene(s)
  const items=depot.items
  assert.equal(items.length,s.stock.length+1)
  const order=items.find(i=>i.uid===s.load.uid), source=items.find(i=>i.uid===orderLines[0].uid)
  const [a,b]=source.b.p.cases, original=source.node.cases.byId.get(b.id)
  assert.equal(source.node.cases.byId.size,4)
  assert.equal(order.node.visible,false)
  const material=original.material
  for(const text of [a.bin,a.sku.toUpperCase(),a.kg+' kg'])
    assert.equal(material.map.image.text.filter(v=>v===text).length,3)
  near(new Box3().setFromObject(original,true).getSize(new V()),new V(b.w,b.h,b.d))
  // A collection replaces both records, including the mass of each.
  const p=source.b.p
  s.stock[s.stock.indexOf(source.b)]=palletBox(weighCases({...p},p.cases.slice(1)))
  s.load=weighCases({...s.load},[placeCase([],a)])
  s.revision++
  depot.update(s)
  assert.ok(depot.items===items)
  assert.ok(source.node.cases.byId.get(b.id)===original)
  assert.ok(!source.node.cases.byId.has(a.id))
  b.x+=.028
  depot.update(s)
  near(original.position,new V().copy(b))
  const landed=palletBox({...s.load,x:5,y:0,z:1,yaw:.33})
  s.stock.push(landed)
  s.load=null
  s.revision++
  depot.update(s)
  assert.ok(depot.items===items && order.node.visible)
  const c=landed.p.cases[0], m=order.node.cases.byId.get(c.id)
  assert.ok(m.material===material)
  const world=new V().copy(c).applyQuaternion(landed.q).add(new V(5,0,1))
  near(m.getWorldPosition(new V()),world)
  depot.update(s,landed)
  assert.equal(order.node.visible,false)
  depot.update(s)
  assert.equal(order.node.visible,true)
  // A different active machine uses the same stock inventory.
  const other={...s,load:s.stock.pop().p}
  depot.update(other)
  assert.ok(depot.items===items && !order.node.visible)
  assert.equal(order.node.cases.byId.size,0)
  const loose={...c,x:8,y:1.7,z:4,q:new Quaternion().setFromAxisAngle(new V(1,0,0),.7)}
  other.spills.push(loose)
  weighCases(other.load,[])
  depot.update(other)
  const free=depot.spills.byId.get(c.id)
  assert.ok(free.material===material)
  near(free.getWorldPosition(new V()),new V(8,1.7,4))
  assert.ok(free.quaternion.equals(loose.q))
  loose.y=.44
  loose.q.identity()
  depot.update(other)
  assert.ok(free===depot.spills.byId.get(c.id))
  near(free.getWorldPosition(new V()),new V(8,.44,4))
  assert.ok(free.quaternion.equals(loose.q))
  other.spills.length=0
  depot.update(other)
  assert.equal(free.parent,null)
})

test('A tap selects the rendered rack carton through the open gate, respecting occlusion and order rules', t=>{
  canvas(t)
  const s=new Sim({spawn:'order'})
  const run=(seconds,input={})=>{
    for(let i=0;i<Math.round(seconds*TPS);i++)s.step(input)
  }
  run(.1)
  run(1.62,{lift:1})
  run(.4)
  const [left,right,,back]=orderStatus(s).stock.p.cases
  assert.match(collectCase(s,right.id),/Raise gates/)
  pickerSwitch(s,'gate')
  run(.5)
  assert.ok(orderStatus(s).ready)
  assert.match(collectCase(s,caseStock(orderLines[1])[0].id),/Tap Cobalt/)
  assert.equal(s.load.cases.length,0)

  const {scene,depot}=stockScene(s)
  new Vehicle(scene).update(s)
  scene.updateMatrixWorld()
  const {node}=depot.caseDecks.find(item=>item.uid===orderLines[0].uid)
  const cam=new PerspectiveCamera()
  for(const [w,h] of [[844,343],[390,480]]){
    const rect={left:23,top:77,width:w,height:h}
    const el={getBoundingClientRect:()=>rect}
    const view=Object.assign(Object.create(View.prototype),{
      cam,el,depot,scene,w,h,current:s,mode:'Cab',detail:-1,zoom:1,
      cabFov:85,eye:homeEye(),tilt:0,look:Math.PI
    })
    const turn=new CabTurn('5500')
    turn.throughGate(view)
    turn.advance(view,1)
    view.camera(s)
    const position=c=>node.cases.byId.get(c.id).getWorldPosition(new V())
    const tap=c=>{
      const [x,y]=view.project(position(c))
      return rackCaseAt(view,x+rect.left,y+rect.top)
    }
    assert.equal(tap(left),left.id)
    assert.equal(tap(right),right.id)
    assert.equal(tap(back),right.id)
    assert.equal(rackCaseAt(view,rect.left-1,rect.top),null)
    assert.equal(rackCaseAt(view,rect.left+5,rect.top+5),null)

    // Racks are drawn in instanced batches. Hidden geometry must not
    // intercept a tap, even if its last world transform still occludes it.
    const beam=new InstancedMesh(new BoxGeometry(.08,.08,.08),new MeshBasicMaterial(),1)
    beam.setMatrixAt(0,new Matrix4().setPosition(cam.position.clone().lerp(position(right),.5)))
    scene.add(beam)
    assert.equal(tap(right),null)
    beam.visible=false
    assert.equal(tap(right),right.id)
    if(w<h){
      assert.match(collectCase(s,tap(right)),/Cobalt/)
      assert.match(collectCase(s,tap(right)),/Tap Cobalt/)
      assert.deepEqual(s.load.cases.map(c=>c.id),[right.id])
      depot.update(s)
      scene.updateMatrixWorld()
      assert.equal(tap(back),back.id)
      assert.match(collectCase(s,tap(back)),/Cobalt/)
      assert.deepEqual(s.load.cases.map(c=>c.id),[right.id,back.id])
      assert.equal(s.load.mass,29+2*right.kg)
      assert.equal(orderStatus(s).target.source,1)
    }
  }
})

test('A packed order stays on the actual flexed fork deck across active and parked trucks',t=>{
  canvas(t)
  const cases=[]
  for(const line of orderLines)for(const c of caseStock(line).slice(0,line.quantity)){
    const placed=placeCase(cases,c)
    assert.ok(placed)
    cases.push(placed)
  }
  const scene=new Group(), truck=new Vehicle(scene), parked=new ParkedArt(scene)
  const check=(s,art)=>{
    assert.equal(art.cases.byId.size,cases.length)
    for(const c of cases){
      const m=art.cases.byId.get(c.id)
      near(m.scale,new V(c.w,c.h,c.d))
      near(m.getWorldPosition(new V()),s.world(new V().copy(c).applyQuaternion(loadRot(s)).add(loadBase(s))))
      assert.ok(m.castShadow&&m.receiveShadow)
    }
  }
  for(const model of ['5500','7500','4250']){
    const s=new Sim({spawn:'open',truck:model,kind:'cartons',mass:100})
    s.load=weighCases({...s.load,uid:'order-5500'},cases)
    s.flex.settle(s.load)
    truck.update(s)
    check(s,truck)
    const first=truck.cases.byId.get(cases[0].id)
    cases[0].x-=.012
    s.load=weighCases({...s.load},cases)
    truck.update(s)
    check(s,truck)
    assert.ok(truck.cases.byId.get(cases[0].id)===first)
    const unit={id:model,sim:s}
    parked.update([unit],null,new V())
    check(s,parked.bays[0])
    cases[0].x+=.012
    parked.update([unit],null,new V())
    check(s,parked.bays[0])
    parked.update([unit],unit,new V())
    assert.equal(parked.bays[0].node.visible,false)
  }
})
