import test from 'node:test'
import assert from 'node:assert/strict'
import {bladeStress} from '../src/pickerStress.js'
import {truck, dockTruck, pickerTruck} from '../src/spec.js'
import {strainLoads} from '../src/strainLoads.js'
import {dockModes} from '../src/dockModes.js'

const sample=(left={},right={},tilt=0)=>({tilt,shift:0,flex:{
  left:{force:0,at:0,...left},right:{force:0,at:0,...right}
}})
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const area=.102*.044, Z=area*.044/6

// Independent check from the *upper* piece of the shank. A horizontal
// cut above the lower bearing sees only the hook and steel above it.
for(const [spec,seat,top,low] of [[truck,.059,.494,.133],[dockTruck,.058,.443,.1085]]){
  test(spec.name+' • both shanks balance the carriage hook reactions at mid-height',()=>{
    const p=sample({force:8200,at:.82},{force:2700,at:.4})
    const field=bladeStress(p,{spec}).shanks
    assert.equal(field.spanMM,505)
    const modes=spec===truck?strainLoads(p).modes:dockModes(p)
    for(const [values,k] of [[field.upper,2],[field.lower,5]]){
      assert.equal(values.length,33)
      const V=8000*modes[k], M=4000*modes[k+2]
      const hook=(M+seat*V)/(top-low)
      const own=spec.forks*.1875*9.80665
      const y=.505/2
      const B=hook*(top-y)-(seat-.022)*V
      const N=V-own*(.505-y)/.466
      close(values[16],(B/Z+N/area)*1e-6)
      close(values[0],((M+.022*V)/Z+(V-own)/area)*1e-6)
      close(values[32],0)
      assert.ok(values.every(v=>Number.isFinite(v)&&v>=0))
    }
    assert.ok(field.upper[16]>field.lower[16])
    const reversed=bladeStress(sample(p.flex.right,p.flex.left),{spec}).shanks
    assert.deepEqual(reversed.lower,field.upper)
    assert.deepEqual(reversed.upper,field.lower)
  })

  test(spec.name+' • upward support, opposed loads, tilt and the retained stump',()=>{
    const empty=bladeStress(sample(),{spec}).shanks
    const live=flex=>bladeStress(sample({force:10000,at:.95}),{spec,...flex}).shanks
    const up={contactFy:7000,contactMx:4200}
    const balanced=live(sample({...up,force:7000,at:.6}))
    balanced.upper.forEach((value,i)=>close(value,empty.upper[i]))
    const reversed=live(sample(up))
    assert.ok(reversed.upper[0]>110)
    assert.deepEqual(reversed.lower,empty.lower)
    const couple=live(sample({...up,force:7000,at:.9}))
    close(couple.upper[0]-empty.upper[0],2100/Z*1e-6)
    const cut={dock:spec===dockTruck,plastic:{fracture:{broken:true,at:.2}}}
    const stump=live(sample({...cut,force:9000,at:.8},cut))
    assert.deepEqual(stump.upper,stump.lower)
    assert.ok(stump.upper[0]<empty.upper[0])
    for(const tilt of [-3,4]){
      const tilted=live(sample({...up,contactFz:-2200},{},tilt))
      assert.notEqual(tilted.upper[16],reversed.upper[16])
      close(tilted.upper[32],0)
    }
  })
}

test('7500 • tip-centred loads retain both shanks and shear near the top return',()=>{
  const at=1.067+4*Number.EPSILON
  const p=sample({force:6890,at},{force:7160,at})
  const {upper,lower}=bladeStress(p,{spec:truck}).shanks
  close(Math.max(...upper),233.9,.1)
  close(Math.max(...lower),242.9,.1)
  // Just under the upper hook, the shear term dominates. Compare
  // against a dense independent scan of the entire 44 mm section.
  const modes=strainLoads(p).modes, V=modes[2]*8000, M=modes[4]*4000
  const y=.505*30/32, Q=(M+.059*V)/.361
  const B=Q*(.494-y)-.037*V
  const N=V-truck.forks*.1875*9.80665*(.505-y)/.466
  let peak=0
  for(let j=-1000;j<=1000;j++){
    const t=j/1000
    peak=Math.max(peak,Math.hypot(N/area+B*t/Z,Math.sqrt(3)*1.5*Q/area*(1-t*t)))
  }
  close(upper[30],peak*1e-6,.02)
})

test('5500 • straight forks have no vertical shank field',()=>{
  assert.equal(bladeStress(sample({force:6500,at:.6}),{spec:pickerTruck}).shanks,null)
})
