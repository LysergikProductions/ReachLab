// The base world is immutable. Keep its original closed door and west wall
// for every other scenario, including a concurrent predictor or comparison.
import { Vector3, Quaternion } from 'three'
import { fixed, obb } from './geometry.js'
import { warehouse } from './spec.js'
import { van } from './shipment.js'
const q=new Quaternion()
let cached
export function trailerWorld(bed) {
  if (bed) return movingWorld(bed)
  if (cached) return cached
  const {mouth,centre:z,opening,inside,length,ceiling:h}=van
  const out=fixed.filter(b=>!(b.kind==='wall' && b.o.x < -18) &&
                            !(['door','lintel'].includes(b.kind) && b.o.z===z))
  const add=(kind,x,y,z,w,height,d)=>out.push(obb(new Vector3(x,y,z),q,w,height,d,kind))
  const north=z-opening/2, south=z+opening/2
  add('wall',mouth-0.15,6.15,(warehouse.north+north)/2,0.3,12.3,north-warehouse.north)
  add('wall',mouth-0.15,6.15,(warehouse.south+south)/2,0.3,12.3,warehouse.south-south)
  add('header',mouth-0.15,(12.3+h)/2,z,0.3,12.3-h,opening)
  for (const side of [-1,1])
    add('trailer wall',mouth-length/2,h/2,z+side*(inside/2+0.045),length,h,0.09)
  add('trailer nose',mouth-length-0.075,h/2,z,0.15,h,inside)
  add('trailer roof',mouth-length/2,h+0.06,z,length,0.12,inside)
  cached=out
  return out
}

// Isolate each live / forecast van. Retain box identity for the broad
// phase and recompute the pose from the original dimensions, without drift.
function movingWorld(bed) {
  const base=trailerWorld(), list=base.slice()
  for(let i=list.length-5;i<list.length;i++) {
    const b=base[i]
    list[i]=obb(b.o.clone(),q,2*b.a,2*b.b,2*b.c,b.kind)
    list[i].sprung=true
  }
  positionVan(list,bed)
  return list
}
export function positionVan(list,bed) {
  const base=trailerWorld()
  const cos=1/Math.sqrt(1+bed.slope*bed.slope), sin=bed.slope*cos
  for(let i=list.length-5;i<list.length;i++) {
    const b=base[base.length-(list.length-i)], live=list[i]
    if(b.kind==='header') {
      // Only the bottom of the doorway follows the sill.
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
