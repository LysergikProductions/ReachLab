import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,Vector3,Box3} from 'three'
import {Sim} from '../src/physics.js'
import {ParkedArt} from '../src/parked.js'
import {PickerChassis} from '../src/pickerChassis.js'
import {mastExtension} from '../src/mast.js'
import {pickerTruck as P} from '../src/spec.js'

const near=(a,b,epsilon=1e-6)=>assert.ok(Math.abs(a-b)<epsilon,a+' vs '+b)
test('P-03 stays on the rails through an external lift, a detail change and set-down',t=>{
  const noop=()=>{},gradient=()=>({addColorStop:noop})
  const paint=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,
    measureText:()=>({width:300})},{get:(o,k)=>o[k]??noop})
  const doc=globalThis.document
  t.after(()=>{globalThis.document=doc})
  globalThis.document={createElement:()=>({getContext:()=>paint})}
  const s=new Sim({truck:'5500',spawn:'open',mass:0})
  const scene=new Group(), art=new ParkedArt(scene)
  const unit={id:'P-03',sim:s}
  const detailed=new PickerChassis(new Group())
  s.o.set(0,0,0)
  s.q.identity()
  const h0=P.minLift
  const lengths=[]
  for(const h of [h0,.18,1.727,2.861,2.862,2.863,3.8,4.78,6.2,P.lift,4.78,2.9,1.2,h0]){
    s.h=h
    s.slack=h-h0
    art.update([unit],{},new Vector3(0,1,5))
    const slot=art.bays[0], e=Math.max(0,h-P.handoff)
    near(slot.head.position.y,h)
    detailed.update(s,mastExtension(s),true)
    for(const model of [slot.pickerBody,detailed]){
      const part=name=>model.root.getObjectByName(name)
      const runner=part('Carriage runners and chain anchors')
      const inner=part('Inner telescopic and free-lift barrel')
      const middle=part('Outer telescopic and side cylinder rods')
      const y=p=>p.getWorldPosition(new Vector3()).y
      near(y(runner),h)
      near(y(inner),e)
      near(y(middle),e/2)
      const b=new Box3().setFromObject(inner,true)
      assert.ok(y(runner)+.855<=b.max.y && y(runner)+.081>=b.min.y)
      const chains=[]
      model.root.traverse(m=>{if(m.name==='Reeved lift chains')chains.push(m)})
      assert.equal(chains.length,2)
      for(const [i,chain] of chains.entries()){
        const a=chain.geometry.attributes.position
        const uv=chain.geometry.attributes.uv
        near(a.getY(a.count-1)/1000,i?h+.144:e+.220)
        lengths[i]??=uv.getY(a.count-1)
        near(uv.getY(a.count-1),lengths[i],.0001)
      }
    }
  }
})
