import { bayLocal, bayYaw, localBays } from './bayLayout.js'
// Conventional charging of a 12- or 18-cell flooded pack. Current is positive
// at the cabinet and negative at the battery. This is simulated time only.
import {DEG, clamp} from './spec.js'
import {rested, resistance} from './battery.js'

const bulk=.16, finish=.045, efficiency=.90
const slope=(bulk-finish)/.1
const turn=.80, tail=.90
const seconds=3600/efficiency
const finishTime=(1-tail)*seconds/finish
const taperTime=seconds*Math.log(bulk/finish)/slope
const bulkEnd=taperTime+finishTime
export function currentRate(soc){
  if(soc>=100)return 0
  return bulk-slope*clamp(soc/100-turn,0,tail-turn)
}
// Integrate d(SOC)/dt = efficiency * current / usable_Ah exactly in
// each segment. This handles partial charges and changes of step size.
export function chargeTime(soc){
  const x=clamp(soc/100,0,1)
  if(x>=tail)return (1-x)*seconds/finish
  if(x>=turn)return finishTime+seconds*Math.log(currentRate(soc)/finish)/slope
  return bulkEnd+(turn-x)*seconds/bulk
}
export function chargeAtTime(left){
  if(left<=0)return 100
  if(left<=finishTime)return 100*(1-left*finish/seconds)
  if(left<=bulkEnd)return 100*(tail-finish*Math.expm1((left-finishTime)*slope/seconds)/slope)
  return Math.max(0,100*(turn-(left-bulkEnd)*bulk/seconds))
}
export function station(_,index){
  return {index,unit:null,state:'standby',amps:0,volts:0,secondsLeft:0,addedAh:0,
    start:0,compensation:0,displayKey:-1}
}
// Rear axle within the painted bay, with the power unit at the cabinet.
// A fork passing through a painted area cannot claim that stall.
export function available(chargers,s) {
  if(!s || s.tip || s.fallen)return null
  const p=bayLocal(s.o.x,s.o.z)
  if(p.z<14.25 || p.z+s.spec.rearEdge>15.63 || p.x<2 || p.x>14.5)return null
  const yaw=s.yaw()-bayYaw
  if(Math.abs(yaw)>25*DEG)return null
  for(const c of chargers){
    if(c.unit)continue
    const x=p.x-localBays[c.index].x
    if(Math.abs(x)<=.7 && Math.abs(x-.9*Math.sin(yaw))<=.8)return c
  }
  return null
}
function atRest(p){
  p.amps=p.watts=p.motorWatts=p.hydraulics=p.aux=0
  p.limited=p.regenLimited=p.plugActive=p.plugAuto=p.plugSlip=false
  p.ocv=rested(p.charge)*(p.cellScale??1)
  p.r=resistance(p.charge,p.health)*(p.cellScale??1)
  p.volts=p.ocv-p.polarization
  p.drop=p.polarization
}
export function plugIn(c,unit){
  const s=unit.sim, p=s.pack
  atRest(p)
  if(!c)return
  s.chargingBay=c.index
  c.unit=unit
  c.start=p.charge
  c.secondsLeft=chargeTime(p.charge)
  c.state='charging'
  advanceCharger(c,0)
}
export function unplug(c){
  const s=c.unit.sim
  s.chargingBay=null
  atRest(s.pack)
  s.powerLoss=s.lowerOnly=s.pack.depleted
  Object.assign(c,station(null,c.index))
}
export function advanceCharger(c,dt){
  if(c.state!=='charging')return false
  const p=c.unit.sim.pack
  // Compensated subtraction keeps an entire shift independent of tick rate.
  const diff=dt-c.compensation, left=c.secondsLeft-diff
  c.compensation=(c.secondsLeft-left)-diff
  c.secondsLeft=left<1e-8 ? 0 : left
  if(dt>0) p.charge=chargeAtTime(c.secondsLeft)
  p.depleted=p.charge<=0
  p.ocv=rested(p.charge)*(p.cellScale??1)
  p.r=resistance(p.charge,p.health)*(p.cellScale??1)
  c.addedAh=(p.charge-c.start)*p.ah/100
  if(!c.secondsLeft){
    c.state='full'
    c.amps=0
    p.polarization=0
    atRest(p)
    c.volts=p.volts
    return true
  }
  c.amps=p.ah*currentRate(p.charge)
  p.amps=-c.amps
  // Estimated charge-side voltage. Rise to 2.40 V/cell, hold during
  // taper, then allow 2.55 V/cell at termination. Surface charge decays
  // in the existing six-second polarization branch after disconnect.
  const f=clamp(p.charge/80,0,1)
  const terminal=p.ocv+c.amps*p.r
  c.volts=terminal+(43.2*(p.cellScale??1)-terminal)*f*f+2.7*(p.cellScale??1)*clamp((p.charge-90)/10,0,1)
  p.polarization+=(p.amps*p.r*.42-p.polarization)*(-Math.expm1(-dt/6))
  p.volts=c.volts
  p.drop=p.ocv-p.volts
  p.watts=p.amps*p.volts
  // Keep traction energy usage separate from energy supplied at the bay.
  const key=Math.round(p.charge*100)*10000+Math.round(c.amps*10)
  if(key===c.displayKey)return false
  c.displayKey=key
  return true
}
