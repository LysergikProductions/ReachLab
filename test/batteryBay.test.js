import test from 'node:test'
import assert from 'node:assert/strict'
import { Box3, Group, Raycaster, Vector3 } from 'three'
import { bays, batteryBay, parkedBattery } from '../src/batteryBay.js'
import { batteryOutlet, joint } from '../src/plugSpec.js'
import { powerUnit } from '../src/coachwork.js'
import { dockBody } from '../src/dockBody.js'
import { PickerChassis } from '../src/pickerChassis.js'
import { setDetail } from '../src/walkaround.js'

function fixture(t){
  const old=globalThis.document,buttons=new Map()
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,measureText:()=>({width:800})},
    {get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={
    createElement:()=>({getContext:()=>ctx}),body:{classList:{toggle(){}}},querySelectorAll:()=>[],
    getElementById(key){
      if(!buttons.has(key))buttons.set(key,{setAttribute(k,v){this[k]=v}})
      return buttons.get(key)
    }
  }
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
}

for(const [model,b] of Object.entries(bays)){
  const dock=model==='4250', picker=model==='5500'
  const grip=picker?[-91,237]:dock?[-7,336]:[10,341]
  const screw=picker?[91,237]:dock?[72,227]:[44,259]
  const ray=(root,sign,[dz,y])=>new Raycaster(new Vector3(sign*.65,y*.001,(b.z+dz)*.001),
      new Vector3(-sign,0,0)).intersectObject(root,true)
  test(model+' • both gates are pierced, clamp seats on the case and rollers meet the base',t=>{
    fixture(t)
    const root=new Group()
    if(dock)dockBody(root)
    else if(picker)new PickerChassis(root)
    else {powerUnit(root);batteryBay(root,model)}
    root.updateMatrixWorld(true)
    const tray=root.getObjectByName(model+' • black traction battery')
    const bed=root.getObjectByName(model+' • roller bed')
    const gate=root.getObjectByName(model+' • battery retainers')
    const base=new Box3().setFromObject(tray,true).min.y
    assert.ok(Math.abs(base-b.crown*.001)<1e-6)
    const crown=new Raycaster(new Vector3(0,.36,(b.z+b.span/2-57)*.001),new Vector3(0,-1,0))
    // Even roller counts straddle X=0 on the order picker.
    if(picker)crown.ray.origin.x=(b.face-49)/9000
    const support=crown.intersectObject(bed,true)
    assert.ok(support.length && Math.abs(support[0].point.y-base)<1e-6)
    const inlet=batteryOutlet(dock,picker)
    const hit=ray(tray,Math.sign(inlet.x),[inlet.z*1000-b.z,inlet.y*1000])[0]
    assert.ok(hit.point.distanceTo(inlet)<.0005)
    const parked=new Group()
    parkedBattery(parked,model)
    parked.updateMatrixWorld(true)
    for(const sign of [-1,1]){
      for(const assembly of [root,parked]){
        const handle=ray(assembly,sign,grip)[0]
        assert.ok(Math.abs(handle.point.x-sign*b.face*.001)<.001,'no filler inside grip')
      }
      const side=ray(gate,sign,screw).filter(hit=>hit.point.x*sign>0)
      assert.ok(side.length>0)
      assert.ok(side.every(hit=>hit.point.x*sign>=b.face*.001-1e-6),'gate clears tray')
      const contact=new Raycaster(new Vector3(0,screw[1]*.001,(b.z+screw[0])*.001),new Vector3(sign,0,0))
      assert.ok(Math.abs(contact.intersectObject(gate,true)[0].distance-b.face*.001)<1e-6)
    }
    const access=ray(root,picker?1:-1,screw)[0]
    assert.ok(Math.abs(access.point.x)*1000>b.gate-4 && Math.abs(access.point.x)*1000<b.gate-2,'exposed adjustment screw')
    tray.removeFromParent()
    assert.equal(ray(root,1,[0,626]).length,0,'clear view through empty bay')
  })
  if(!picker)test(model+' • the power input is recessed inside the mast end of the opening',t=>{
    fixture(t)
    const root=new Group()
    if(dock)dockBody(root)
    else powerUnit(root)
    root.updateMatrixWorld(true)
    const p=joint(dock)
    const outer=y=>ray(root,1,[p.z*1000-b.z,y])[0]?.point.x??0
    assert.ok(p.z<b.z*.001 && p.x>0)
    if(dock){
      assert.ok(outer(644)<p.x-.016,'socket clears the pocket back')
      assert.ok(outer(472)>p.x+.016,'red sill covers the wire entry')
    }else{
      assert.ok(outer(950)>p.x+.016,'receiver behind the upper lip')
      assert.ok(outer(860)<p.x-.016,'battery plug exposed below the lip')
    }
  })
  test(model+' • Battery cutaway restores the previous orbit and clears on leaving Inspect',t=>{
    fixture(t)
    const view={inspectPicker:picker,inspectDock:dock,detail:-1,mode:'Orbit'}
    const toggle=document.getElementById('soloPart')
    setDetail(view,10)
    assert.equal(toggle.hidden,false)
    assert.equal(toggle.textContent,'Hide pack')
    Object.assign(view,{az:1.7,elv:.13,zoom:.7,detailPan:new Vector3(0,.1,.02)})
    const saved={...view}
    toggle.onclick()
    assert.ok(view.soloPart)
    assert.equal(toggle.textContent,'Show pack')
    toggle.onclick()
    for(const key of ['az','elv','zoom','detailPan'])assert.equal(view[key],saved[key])
    toggle.onclick()
    setDetail(view,-1)
    setDetail(view,10)
    assert.ok(!view.soloPart)
  })
}
