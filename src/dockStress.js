// Distinct 4250 solid calibration and trunnion balance. All inputs are
// read-only. No collision, motion or forecast result depends on this file.
import {barSample,direct} from './barLoad.js'
import {Vector3} from 'three'
import {dockSection as section} from './flex.js'
import {G, DEG, dockTruck as t} from './spec.js'
import {dockPivot, dockStages, forkRot} from './inertia.js'
import {baseEye, mastEye} from './dockTilt.js'
import {mastExtension} from './mast.js'
import {stressKernel} from './strainField.js'
import {encoded,offsets} from './dockBasis.js'
import {dockModes, dockScales} from './dockModes.js'

const table={encoded, offsets, ...dockScales}
const carriedParts = new Set([...dockStages.map(m=>m.name),'Carriage','Forks','Pallet'])

// Positive torque requires retraction. A load transferred behind the
// trunnion reverses this demand and pressurises the larger cap area.
export function tiltHold(gauges,s) {
  const q=forkRot(s ?? gauges)
  const gravity=new Vector3(0,-G,0)
  if(s?.q) gravity.applyQuaternion(s.q.clone().invert())
  const arms=[-1,1].map(side=>{
    const r=mastEye(side).sub(dockPivot).applyQuaternion(q)
    const pull=baseEye(side).sub(dockPivot).sub(r).normalize()
    return r.y*pull.z-r.z*pull.y
  })
  let torque=0
  const gravityMoment=(m,p)=>m*((p.z-dockPivot.z)*gravity.y-(p.y-dockPivot.y)*gravity.z)
  if(s?.mass?.parts) {
    // Count the retained pallet only once. Loose bodies are split by
    // their measured share of support through the carriage, not chassis.
    for(const {name,m,pos} of s.mass.parts)
      if(carriedParts.has(name))torque+=gravityMoment(m,pos)
    if(s.borne?.length){
      for(const {lift,box} of s.borne) if(lift>0)
        torque+=gravityMoment(lift,s.local(box.body.com))
    } else if (s.pickup?.box && s.supportedKg>0) {
      torque+=gravityMoment(s.supportedKg,s.local(s.pickup.box.body.com))
    }
  } else {
    // Standalone calibration and UI tests use a level chassis and the
    // equivalent vertical load through each indicated pressure centre.
    const h=gauges.h??t.minLift
    const rise=mastExtension({spec:t,h})
    const add=(m,y,z)=>{torque+=gravityMoment(m,new Vector3(0,y,z).sub(dockPivot).applyQuaternion(q).add(dockPivot))}
    for(const {kg,factor,z,base} of dockStages)add(kg,(t.collapsed+base)/2+factor*rise,z)
    add(.4*t.carriage,h+.31,-t.head+.107)
    add(.6*t.carriage,h+.405,-t.head+.045)
    add(.625*t.forks,h+section.y,-t.head-section.u)
    add(.375*t.forks,h+.272,-t.head+t.shank/2)
    for(const v of [gauges.flex.left,gauges.flex.right])
      add(v.force/(G*Math.cos(gauges.tilt*DEG)),h,-t.head-v.at)
  }
  // Transfer each direct blade wrench from its heel to the trunnion.
  // The gravity balance above already includes cargo and retained steel.
  const sample=barSample(gauges,s)
  for(const b of [sample.flex.left,sample.flex.right]){
    if(!direct(b))continue
    const heel=new Vector3(0,sample.h??t.minLift,-t.head).sub(dockPivot).applyQuaternion(q)
    const f=new Vector3(b.contactFx||0,b.contactFy||0,b.contactFz||0).applyQuaternion(q)
    const m=new Vector3(b.contactMx||0,0,0).applyQuaternion(q)
    torque-=heel.cross(f).x+m.x
  }
  const retract=torque>=0
  const area=Math.PI/4*(60**2-(retract?35**2:0))
  const tiltN=torque/(arms[0]+arms[1])
  return {torque,arms,area,tiltN,tiltMPa:Math.abs(tiltN)/area,chamber:retract?'Rod':'Cap'}
}

export function dockStress(gauges,s,hold=tiltHold(gauges,s)) {
  const field=stressKernel(gauges,{...hold,modes:dockModes(barSample(gauges,s))},table)
  field.spanMM=804
  return field
}
