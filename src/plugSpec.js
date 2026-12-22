// Truck frame in metres. The pair is modelled after a 36 V grey keyed
// 350-series plug. The connector stations and harness paths are estimates.
import { Vector3 } from 'three'

export const polePitch=.0349, tailToJoint=.1213, cableRadius=.011
export const joint = (dock,picker=false) => picker ? new Vector3(-.598,.812,-.294) : new Vector3(-.604,dock ? .821 : .793,dock?-.636:-.387)
// Sign is +1 for red, -1 for black and 0 at the midline.
export function chargeSocket(s,sign=0) {
  const a=joint(s.dock,s.picker)
  a.y+=sign*polePitch/2
  a.z+=tailToJoint
  return s.world(a)
}
