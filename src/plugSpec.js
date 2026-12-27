// Truck frame in metres. The grey 36 V plug and the red 24 V plug use
// the 350-series envelope. Stations and cable bends are visual estimates.
import { Vector3 } from 'three'

export const polePitch=.0349, tailToJoint=.1213, cableRadius=.011
// On the 7500 the input faces down behind the top lip. On the 4250 the
// input faces up from the mast-side pocket. Neither moves with the plug.
export const joint = (dock,picker=false) => picker ? new Vector3(-.537,.812,-.464) :
  dock ? new Vector3(.504,.644,-.951) : new Vector3(.5165,.888,-.506)
// The detached lead reaches the charger outside the compartment.
export const chargingJoint = (dock,picker=false)=>picker ? joint(false,true) :
  dock ? new Vector3(.601,.821,-.540) : new Vector3(.605,.786,-.382)

export function batteryOutlet(dock=false,picker=false,sign=0) {
  const p=picker ? new Vector3(-.457,.844,-.407) :
    dock ? new Vector3(.489,.887,-.516) : new Vector3(.496,.810,-.258)
  p.z+=sign*.018
  return p
}
// Sign is +1 for red, -1 for black and 0 at the midline.
export function chargeSocket(s,sign=0) {
  const a=chargingJoint(s.dock,s.picker)
  a.y+=sign*polePitch/2
  a.z+=tailToJoint
  return s.world(a)
}
