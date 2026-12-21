import { stepBed } from './suspension.js'
import { advanceStock, syncBedCargo } from './stock.js'
import { positionVan } from './trailerWorld.js'

function follow(s,bed,y,slope) {
  if(!bed || (y===bed.y && slope===bed.slope))return
  syncBedCargo(s,{y,slope},bed)
  positionVan(s.fixed,bed)
}

// Both suspensions see the same solved tick, before a pallet can go to
// sleep. Advance loose bodies once, then move sleepers with their own bed.
export function stepDocks(s,contacts) {
  const a=s.dockBed, b=s.mixedBed
  const ay=a?.y, ag=a?.slope, by=b?.y, bg=b?.slope
  if(a)stepBed(s,contacts,a)
  if(b)stepBed(s,contacts,b)
  if(!s.onFoot || s.awake.size)advanceStock(s,contacts)
  follow(s,a,ay,ag)
  follow(s,b,by,bg)
}
