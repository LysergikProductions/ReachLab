// Nominal vertical bending of the standard forks. This display has no
// feedback into the plasticity, inertia or collision calculations.
import {truck, dockTruck, pickerTruck, G} from './spec.js'
import {E, bladeEnd, bladeStation, spans, thickness, width} from './flex.js'
import {barSample} from './barLoad.js'
import {shankStress} from './shankStress.js'

const divisions=spans*4
function beam(spec) {
  const step=spec.forkLength/divisions
  function section(x){
    const b=width(x), h=thickness(x,spec.blade)
    return {weight:7850*b*h*G, Z:b*h*h/6, EI:E*b*h**3/12}
  }
  const members=Array.from({length:divisions},(_,i)=>section((i+.5)*step))
  const samples=Array.from({length:spans+1},(_,i)=>section(i*4*step))
  return {step,members,samples}
}
const beams=new Map([truck,dockTruck,pickerTruck].map(spec=>[spec,beam(spec)]))

function blade(b,{step,members,samples}){
  const end=bladeEnd(b)
  // Down is positive. Deck pressure and direct support are distinct,
  // signed loads. Take the absolute value only after summing moments.
  const force=b.force||0, at=bladeStation(b.at,end)??0
  // Older snapshots retain only a resultant and its heel moment. For a
  // single vertical contact this ratio recovers its station exactly.
  const fy=b.contactFy||0, mx=b.contactMx||0
  const arm=fy ? bladeStation(mx/fy,end)??0 : end
  function bending(x){
    let M=force*Math.max(0,at-x)
    if(b.contactLoads?.length){
      for(const c of b.contactLoads)if(x<c.u && c.u<=end)M-=c.mx-x*c.fy
    }else if(x<arm)M-=mx-x*fy
    return M
  }

  let slope=0, forceOut=0, moment=0
  const values=new Float64Array(spans+1)
  // Work inwards from the attached tip. Preserve the original material
  // grid and integrate only the remaining part of a cell at a fracture.
  for(let i=divisions-1;i>=0;i--){
    const x=i*step
    if(x>=end)continue
    const dx=Math.min(step,end-x), {weight,EI}=members[i]
    slope+=(moment+forceOut*dx*.5+bending(x+dx*.5))*dx/EI
    moment+=(forceOut+weight*dx*.5)*dx
    forceOut+=weight*dx
    if(i%4===0)values[i/4]=Math.abs(moment+bending(x))/samples[i/4].Z*1e-6
  }
  return {values,root:Math.abs(moment+bending(0)),degrees:slope*180/Math.PI}
}
export function bladeStress(sample,s) {
  const spec=s?.spec??(s?.picker?pickerTruck:s?.dock?dockTruck:truck)
  const model=beams.get(spec)??beam(spec)
  const reading=barSample(sample,s)
  const {left,right}=reading.flex
  const l=blade(left,model),r=blade(right,model)
  return {upper:l.values,lower:r.values,upperTwist:l.degrees,lowerTwist:r.degrees,
    root:Math.max(l.root,r.root),spanMM:spec.forkLength*1000,shanks:shankStress(reading,spec)}
}
export function pickerStress(gauges) {
  return bladeStress(gauges,{spec:pickerTruck})
}
