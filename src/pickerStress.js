// Nominal bending stress along each 5500 fork. The actual pressure
// resultant comes from the live fork solver. This display has no feedback
// to the plasticity, inertia or collision calculations.
import {pickerTruck as spec, G} from './spec.js'
import {E, thickness, width} from './flex.js'
const length=spec.forkLength, step=length/128
function section(x) {
  const b=width(x), h=thickness(x,spec.blade)
  return {mass:7850*b*h*step, Z:b*h*h/6, EI:E*b*h**3/12}
}
const members=Array.from({length:128},(_,i)=>section((i+.5)*step))
const samples=Array.from({length:33},(_,i)=>section(i*4*step))
function bar({force,at}){
  let slope=0, forceOut=0, moment=0, root
  const values=new Float64Array(33)
  for(let i=128;i>=0;i--){
    if(i%4===0){
      const M=moment+force*Math.max(0,at-i*step)
      values[i/4]=M/samples[i/4].Z*1e-6
      if(!i)root=M
    }
    if(i===0)break
    const {mass,EI}=members[i-1]
    slope+=(moment+forceOut*step*.5+force*Math.max(0,at-(i-.5)*step))*step/EI
    moment+=(forceOut+mass*G*.5)*step
    forceOut+=mass*G
  }
  return {values,root,degrees:slope*180/Math.PI}
}
export function pickerStress(gauges) {
  const l=bar(gauges.flex.left),r=bar(gauges.flex.right)
  return {upper:l.values,lower:r.values,upperTwist:l.degrees,lowerTwist:r.degrees,
    root:Math.max(l.root,r.root),spanMM:length*1000}
}
