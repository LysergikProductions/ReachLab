// The sprinkler runs along world Z. Project the box onto the pipe's
// cross-section after clipping at its two flat ends. This keeps the
// clearance at a tilted corner as round as the visible pipe.
import { Vector3 as V } from 'three'

const turn = (a,b,c) => (b.x-a.x)*(c.y-a.y) - (b.y-a.y)*(c.x-a.x)

function silhouette(box, centre, half) {
  const vertices = [], points = []
  for (let i=0; i<8; i++) {
    const p = centre.clone()
    for (let j=0; j<3; j++) p.addScaledVector(box.e[j], i & (1<<j) ? box.l[j] : -box.l[j])
    vertices.push(p)
    if (Math.abs(p.z) <= half) points.push(p)
  }
  if (Math.abs(centre.z) + box.c > half) {
    for (let i=0; i<8; i++) for (const bit of [1,2,4]) {
      if (i & bit) continue
      const a = vertices[i], b = vertices[i | bit]
      for (const z of [-half,half]) if ((a.z-z)*(b.z-z) < 0)
        points.push(a.clone().lerp(b,(z-a.z)/(b.z-a.z)))
    }
  }
  // Monotone chain, counterclockwise when viewed along the pipe.
  points.sort((a,b) => a.x-b.x || a.y-b.y)
  const chain = list => {
    const out = []
    for (const p of list) {
      while (out.length > 1 && turn(out.at(-2),out.at(-1),p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return chain(points).concat(chain(points.reverse()))
}

export function pipeContact(box, pipe, pad = 0, flip = false) {
  const centre = box.o.clone().sub(pipe.o)
  const radius = pipe.pipeRadius, cap = pipe.c + box.c - Math.abs(centre.z)
  if (cap <= -pad) return null
  const hull = silhouette(box, centre, pipe.c + pad)
  let nearest, normal, distance2 = Infinity, inside = true
  for (let i=0; i<hull.length; i++) {
    const a = hull[i], b = hull[(i+1)%hull.length]
    const dx = b.x-a.x, dy = b.y-a.y, length2 = dx*dx + dy*dy
    if (length2 < 1e-24) continue
    if (a.x*b.y-a.y*b.x < 0) inside = false
    const t = Math.max(0, Math.min(1, -(a.x*dx + a.y*dy)/length2))
    const x = a.x + t*dx, y = a.y + t*dy, r2 = x*x + y*y
    if (r2 >= distance2) continue
    distance2 = r2
    nearest = a.clone().lerp(b,t)
    normal = new V(-dy,dx,0).normalize()
  }
  if (!nearest) return null
  // Inside the projected hull the pipe axis has crossed the box surface.
  // Resolve toward the nearest exit rather than reversing the response.
  const distance = Math.sqrt(distance2) * (inside ? -1 : 1)
  const depth = radius - distance
  if (depth <= -pad) return null
  if (cap < depth) {
    const sign = Math.sign(centre.z) || 1
    const point = (inside ? new V() : nearest.clone()).setZ(sign*(pipe.c-cap/2)).add(pipe.o)
    const n = new V(0,0,flip ? -sign : sign)
    return {point,n,depth:cap,line:[{point,n,depth:cap}]}
  }
  if (Math.abs(distance)>1e-10) normal.set(nearest.x/distance, nearest.y/distance, 0)
  // A pipe parallel to a flat face can bear on both ends of a line.
  // Intersect that line with the three local slabs to get the two arms.
  let lo = -pipe.c, hi = pipe.c
  for (let i=0; i<3; i++) {
    const e = box.e[i]
    if (Math.abs(e.z) < 1e-9) continue
    const mid = centre.z + ((centre.x-nearest.x)*e.x + (centre.y-nearest.y)*e.y)/e.z
    const span = box.l[i]/Math.abs(e.z)
    lo = Math.max(lo,mid-span)
    hi = Math.min(hi,mid+span)
  }
  const point = pipe.o.clone().addScaledVector(normal, radius - depth/2)
  const n = flip ? normal.negate() : normal
  const at = z => ({point:point.clone().setZ(pipe.o.z+z), n, depth})
  const hit = at(hi>=lo ? (lo+hi)/2 : nearest.z)
  return {...hit, line:hi-lo>.001 ? [at(lo),at(hi)] : [hit]}
}
