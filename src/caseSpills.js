// Detached order cartons. Velocities and angular momentum are in world
// coordinates. Reuse the pallet contact law and clipped contact patches,
// so an overhanging box can actually rotate around the edge of a board.
import { Matrix3, Quaternion, Vector3 as V } from 'three'
import { DT, G } from './spec.js'
import { rotateTensor, carriageVelocity, loadRot } from './inertia.js'
import { obb, broad, overlap, manifold, floorPoints, fixedNear, truckBoxes } from './geometry.js'
import { floorTerrain, floorVelocity } from './dockSurface.js'
import { patch, solvePair } from './stock.js'

function body(item) {
  const {x,y,z,q,w,h,d,kg,v,omega} = item
  const com = new V(x,y,z)
  const localInv = new Matrix3().set(
    12/(kg*(h*h+d*d)),0,0, 0,12/(kg*(w*w+d*d)),0, 0,0,12/(kg*(w*w+h*h)))
  const inv = rotateTensor(localInv,q)
  const L = omega.clone().applyMatrix3(inv.clone().invert())
  v.y -= G*DT
  const pad = .001 + DT*(v.length() + omega.length()*Math.hypot(w,h,d)*.5)
  return {item,com,q,v,omega,L,localInv,inv,im:1/kg,pad,box:obb(com,q,w,h,d,'carton')}
}

// Stock can contain thousands of untouched pallets. Cache only a small
// neighbourhood per two metre cell. Moving loads also get a direct test
// until they settle, at which point the neighbourhood gets refreshed.
const cells = new WeakMap()
function stockNear(s, p) {
  if (!s.stock?.length) return []
  const x = Math.floor(p.x/2)*2+1, z = Math.floor(p.z/2)*2+1
  let entry = cells.get(s.stock)
  if (!entry || entry.count !== s.stock.length || entry.rev !== s.revision || entry.awake !== s.awake?.size) {
    entry = {count:s.stock.length,rev:s.revision,awake:s.awake?.size,grid:new Map()}
    cells.set(s.stock,entry)
  }
  const key = x*1000+z
  if (!entry.grid.has(key))
    entry.grid.set(key,s.stock.filter(b => Math.abs(x-b.o.x)<b.a+2 && Math.abs(z-b.o.z)<b.c+2))
  return entry.grid.get(key)
}

// The cargo envelope covers gaps between cases. For a source pallet or
// the order pallet, test the actual deck and remaining cartons instead.
function palletHulls(list,load,q,cases) {
  const base = load.o.clone().addScaledVector(load.e[1],-load.l[1])
  const add = (x,y,z,w,h,d,kind) => list.push(obb(new V(x,y,z).applyQuaternion(q).add(base),q,w,h,d,kind))
  add(0,.075,0,1,.15,1.2,'deck')
  for (const c of cases) add(c.x,c.y,c.z,c.w,c.h,c.d,'case')
}

// Truck and stock poses have already been integrated. Treat them as
// moving boundaries, retaining the point velocity at the impact site.
function touch(rows,a,box,mu,b=null,driver=null,lift=null) {
  const pad = a.pad + (b?.pad || 0)
  if (box.p?.cases) {
    if (!broad(a.box,box,pad)) return
    const hulls = []
    palletHulls(hulls,box,box.q,box.p.cases)
    for (const hull of hulls) touch(rows,a,hull,mu,null,driver)
    return
  }
  const hit = overlap(a.box,box,pad)
  if (!hit) return
  for (const h of manifold(a.box,box,hit,pad)) {
    let dv
    if (driver) {
      dv = h.point.clone().sub(driver.com).cross(driver.omega).sub(driver.v)
      if (lift && ['carriage','fork','load','deck','case'].includes(box.kind)) dv.sub(lift)
    }
    const c = patch(a,b,h,box.kind==='deck' ? .48 : box.kind==='case' ? .40 : mu,dv)
    if (b || box.kind==='deck' || box.kind==='case') {
      // Use the relative slip at the contact point, including both
      // angular velocities. A rocking carton can have a stationary edge.
      const slip = r => a.v.dot(r.n)+a.omega.dot(r.ta)-r.goal-(b ? b.v.dot(r.n)+b.omega.dot(r.tb) : 0)
      if (slip(c.t)**2 + slip(c.u)**2 > .025**2) c.mu = box.kind==='deck' ? .36 : .31
    }
    rows.push(c)
  }
}

function contacts(s,a,rows,hulls,lift) {
  const {box,com,pad} = a
  for (const point of floorPoints(box,s,pad)) {
    const n = new V()
    const depth = (floorTerrain(s,point.x,point.z,n)-point.y)*n.y
    if (depth < -pad) continue
    const c = patch(a,null,{point,n,depth},.47)
    c.normal.goal += floorVelocity(s,point.x,point.z)*n.y
    rows.push(c)
  }
  for (const fixture of fixedNear(s,com.x,com.z,box.a+pad,box.c+pad,box.o.y+box.b+pad))
    touch(rows,a,fixture,.36)
  const nearby = stockNear(s,com)
  for (const b of nearby) touch(rows,a,b,.43,null,b.body)
  if (s.awake?.size) for (const b of s.awake) if (!nearby.includes(b)) touch(rows,a,b,.43,null,b.body)
  for (const hull of hulls) touch(rows,a,hull,.31,null,s,lift)
}

// Midpoint rigid rotation conserves free-flight angular momentum even
// when a corner impact starts tumbling the box about several axes.
function integrate(a) {
  const {item,q,v,omega,L,localInv} = a
  item.x += v.x*DT
  item.y += v.y*DT
  item.z += v.z*DT
  if (omega.lengthSq()>1e-16) {
    const delta = new Quaternion()
    const rotate = (pose,w,dt) => pose.premultiply(delta.setFromAxisAngle(w.clone().normalize(),w.length()*dt)).normalize()
    const half = rotate(q.clone(),omega,DT/2)
    rotate(q,L.clone().applyMatrix3(rotateTensor(localInv,half)),DT)
    omega.copy(L).applyMatrix3(rotateTensor(localInv,q))
  }
  item.restTicks = v.lengthSq()<.009**2 && omega.lengthSq()<.045**2 ? (item.restTicks||0)+1 : 0
  item.sleeping = item.restTicks*DT >= .3
  if (item.sleeping) {
    v.set(0,0,0)
    omega.set(0,0,0)
  }
}

export function stepSpills(s) {
  const items = s.spills
  if (!items?.length) return
  const near = s.flex && items.some(c => Math.abs(c.x-s.o.x)<5 && Math.abs(c.z-s.o.z)<5)
  if (items.every(c=>c.sleeping) && !s.awake?.size &&
      !(near && (s.groundSpeed>.003 || Math.abs(s.act.h)>.003 || s.omega.lengthSq()>.001))) return
  const hulls = near ? truckBoxes(s) : []
  if (near && s.load?.cases)
    palletHulls(hulls,hulls.pop(),s.q.clone().multiply(loadRot(s)),s.load.cases)
  const lift = near ? carriageVelocity(s).applyQuaternion(s.q) : null
  const bodies = items.map(body), rows = []
  for (const [i,a] of bodies.entries()) {
    contacts(s,a,rows,hulls,lift)
    for (let j=0;j<i;j++) touch(rows,a,bodies[j].box,.40,bodies[j])
  }
  // A stack needs more sweeps for the floor reaction to propagate back
  // through the upper boxes. A residual rocking impulse can otherwise
  // keep resetting the sleep timer even after visible motion has stopped.
  const passes = rows.some(c => c.normal.b) ? 16 : 12
  for (let pass=0;pass<passes;pass++)
    for (const c of rows) solvePair(c)
  for (const a of bodies) integrate(a)
}
