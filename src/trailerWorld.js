// Keep the unmodified depot for static design checks. Every run has the
// same five openings, with an isolated set of sprung boxes per prediction.
import { Vector3, Quaternion } from 'three'
import { fixed, obb } from './geometry.js'
import { compactor, addCompactor } from './compactor.js'
import { warehouse } from './spec.js'
import { van, vans as bays } from './shipment.js'
const q=new Quaternion()
let cached, movingCount
function template() {
  const out=fixed.filter(b=>!(b.kind==='wall' && b.o.x < warehouse.west) &&
    !(b.kind==='door' && b.o.z===compactor.centre) &&
    !(['door','lintel'].includes(b.kind) && bays.some(v=>v.centre===b.o.z)))
  const add=(kind,x,y,z,w,height,d)=>out.push(obb(new Vector3(x,y,z),q,w,height,d,kind))
  const wall=(a,b)=>add('wall',van.mouth-.15,6.15,(a+b)/2,.3,12.3,b-a)
  let edge=warehouse.north
  for(const v of bays){
    wall(edge,v.centre-v.opening/2)
    edge=v.centre+v.opening/2
  }
  wall(edge,warehouse.south)
  addCompactor(out,obb)
  const start=out.length
  for(const {mouth,centre:z,opening,inside,length,ceiling:h} of bays.slice().reverse()){
    const first=out.length
    add('header',mouth-.15,(12.3+h)/2,z,.3,12.3-h,opening)
    for(const side of [-1,1])
      add('trailer wall',mouth-length/2,h/2,z+side*(inside/2+.045),length,h,.09)
    add('trailer nose',mouth-length-.075,h/2,z,.15,h,inside)
    add('trailer roof',mouth-length/2,h+.06,z,length,.12,inside)
    for(let i=first;i<out.length;i++)out[i].bedCentre=z
  }
  movingCount=out.length-start
  return out
}

export function trailerWorld(...beds) {
  const base=cached??=template()
  if(!beds.length)return base
  const list=base.slice()
  for(let i=list.length-movingCount;i<list.length;i++){
    const b=base[i]
    const live=list[i]=obb(b.o.clone(),q,2*b.a,2*b.b,2*b.c,b.kind)
    live.sprung=true
    live.bedCentre=b.bedCentre
  }
  for(const bed of beds)if(bed)positionVan(list,bed)
  return list
}

// Parked hulls may precede the fixtures. Preserve broad-phase identity and
// pitch each trailer about its own sill from its original pose, without drift.
export function positionVan(list,bed) {
  const base=trailerWorld()
  const cos=1/Math.sqrt(1+bed.slope*bed.slope), sin=bed.slope*cos
  for(let i=movingCount;i>0;i--){
    const b=base[base.length-i], live=list?.[list.length-i]
    if(b.bedCentre!==(bed.centre??van.centre) || !live?.sprung || live.bedCentre!==b.bedCentre)continue
    if(b.kind==='header'){
      live.o.y=b.o.y+bed.y/2
      live.l[1]=live.b=b.b-bed.y/2
      continue
    }
    const arm=b.o.x-van.mouth
    live.o.x=van.mouth+arm*cos-b.o.y*sin
    live.o.y=bed.y+arm*sin+b.o.y*cos
    live.e[0].set(cos,sin,0)
    live.e[1].set(-sin,cos,0)
    live.a=b.a*cos+b.b*Math.abs(sin)
    live.b=b.b*cos+b.a*Math.abs(sin)
  }
}
