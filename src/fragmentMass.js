// Calibrate a tapered core and the hollow extension independently to
// the existing part budgets. The shank never travels with a broken tip.
import {truck, dockTruck} from './spec.js'
import {width, thickness} from './flex.js'
import {sleeve, sleeveHeight, sleeveWidth} from './sleeves.js'

const cache=new WeakMap()

// Integrate each side of the actual cut. In particular, a fracture in
// the overhang removes only sleeve steel, leaving all of the core behind.
function tailFraction(length,u,area) {
  if(u<=0)return 1
  if(u>=length)return 0
  let total=0, tail=0
  const step=length/320
  for(let i=0;i<320;i++){
    const a=area((i+.5)*step)
    total+=a
    tail+=a*Math.min(1,Math.max(0,i+1-u/step))
  }
  return tail/total
}
export function sleeveArea(u){
  const w=sleeveWidth(u), h=sleeveHeight(u)
  return w*h-(w-.018)*(h-.010)
}
export function fragmentMass(blade){
  const d=blade.plastic?.fracture
  if(!d?.broken)return {mass:0,core:0,shell:0}
  const old=cache.get(blade)
  if(old?.at===d.at)return old
  const spec=blade.dock?dockTruck:truck
  const core=spec.forks*.3125*tailFraction(spec.forkLength,d.at,u=>width(u)*thickness(u,spec.blade))
  const shell=blade.extended ? sleeve.mass*.5*tailFraction(sleeve.length,d.at,sleeveArea) : 0
  const parts={at:d.at,mass:core+shell,core,shell}
  cache.set(blade,parts)
  return parts
}
