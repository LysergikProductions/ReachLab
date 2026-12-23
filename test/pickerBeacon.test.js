import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Vector3 } from 'three'
import { Sim } from '../src/physics.js'
import { beaconOutput, beaconPowered } from '../src/pickerBeacon.js'
import { PickerChassis } from '../src/pickerChassis.js'

test('5500 amber light follows the visible intervals of the stationary and moving truck',()=>{
  for(const hz of [60,120,240]){
    const s={picker:true,clock:0}
    let lit=false, starts=[], ends=[]
    for(let i=0;i<5.3*hz;i++){
      s.clock=i/hz
      const on=!!beaconOutput(s)
      if(on!==lit)(on?starts:ends).push(s.clock)
      lit=on
    }
    assert.equal(starts.length,7)
    assert.equal(ends.length,7)
    for(const [i,t] of [.267,.982,1.702,2.464,3.142,3.902,4.622].entries()){
      assert.ok(Math.abs(starts[i]-t)<.045)
      assert.ok(Math.abs(ends[i]-starts[i]-.42)<1/hz)
    }
  }
})
test('5500 strobe follows switched power, independent of speed',()=>{
  const s={picker:true,clock:.35}
  for(const state of [{picker:false},{onFoot:true},{chargingBay:0},{powerLoss:true},
    {operatorInput:{powerLoss:true}},{pack:{depleted:true}}]){
    assert.equal(beaconPowered({...s,...state}),false)
    assert.equal(beaconOutput({...s,...state}),0)
  }
  assert.equal(beaconOutput({...s,speed:0}),1)
  assert.equal(beaconOutput({...s,speed:2}),1)
  assert.equal(beaconOutput({...s,clock:.9}),0)
})
test('lens stays on tractor as cab rises, and both parked models stay dark',t=>{
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const paint=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    measureText:()=>({width:300})},{get:(o,k)=>o[k]??noop})
  const doc=globalThis.document
  t.after(()=>{globalThis.document=doc})
  globalThis.document={createElement:()=>({getContext:()=>paint})}
  const s=new Sim({truck:'5500',spawn:'order',mass:29})
  s.clock=.35
  for(const compact of [false,true]){
    const truck=new PickerChassis(new Group(),compact)
    const lens=truck.root.getObjectByName('Amber lens')
    s.h=.1
    truck.update(s,0)
    const base=lens.getWorldPosition(new Vector3())
    assert.ok(base.y>1.15 && base.y<1.21 && base.z<-.4 && base.z>-.7)
    assert.equal(lens.material.emissiveIntensity>0,!compact)
    s.h=6
    truck.update(s,4.3)
    assert.deepEqual(lens.getWorldPosition(new Vector3()),base)
    truck.update(s,4.3,true)
    assert.equal(lens.material.emissiveIntensity,0)
    assert.ok(!lens.parent.getObjectByName('Amber bloom')?.visible)
  }
})
