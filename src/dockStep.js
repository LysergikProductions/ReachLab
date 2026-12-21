import { stepBed } from './suspension.js'
import { depot } from './spec.js'
import { joint } from './dockSurface.js'
import { vans } from './shipment.js'
import { advanceStock, syncBedCargo } from './stock.js'
import { positionVan } from './trailerWorld.js'

// Reuse the partitions without adding derived state to worker packets.
// A pallet's current position selects the suspension, not its manifest.
const work=new WeakMap()
const [first,second]=depot.docks, gap=second-first
const atDoor=depot.docks.map(z=>vans.findIndex(v=>v.centre===z))
export function stepDocks(s,contacts) {
  let rows=work.get(s)
  if(!rows){
    rows=vans.map(v=>({key:v.bedKey,items:[],y:0,slope:0}))
    work.set(s,rows)
  }
  for(const r of rows)r.items.length=0
  for(const b of s.stock){
    if(b.o.x>=joint.hinge)continue
    const i=atDoor[Math.round((b.o.z-first)/gap)]
    if(i>=0)rows[i].items.push(b)
  }
  // Read every reaction at the same instant. Advance loose freight once,
  // then bring the sleepers and collision fixtures along with their deck.
  for(const r of rows){
    const bed=s[r.key]
    if(!bed)continue
    r.y=bed.y
    r.slope=bed.slope
    stepBed(s,contacts,bed,r.items)
  }
  if(!s.onFoot || s.awake.size)advanceStock(s,contacts)
  for(const r of rows){
    const bed=s[r.key]
    if(!bed || (r.y===bed.y && r.slope===bed.slope))continue
    syncBedCargo(s,r,bed)
    positionVan(s.fixed,bed)
  }
}
