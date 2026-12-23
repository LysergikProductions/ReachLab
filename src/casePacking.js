// Upright cartons in the pallet frame, in metres. Measure height from the
// underside of the wood and leave 8 mm between adjacent carton sides.
const deck = .15, limit = 1.45, gap = .008, eps = 1e-8
const minBearing = .72

// Candidate centres along one axis. Start close-packed rows on the
// centreline, either side of it or at an edge. Also try centre alignment,
// flush edges and side-by-side placement with every carton already aboard.
function seats(cases, key, dim, size, span) {
  const half = (span-size)/2, pitch = size+gap
  const points = new Set()
  function add(pos) {
    if (Math.abs(pos)<=half+eps) points.add(Math.round(pos*1e8)/1e8)
  }
  for (const d of [0, half, pitch/2, pitch]) {
    add(d)
    add(-d)
  }
  for (const c of cases) {
    add(c[key])
    for (const side of [-1, 1]) {
      add(c[key]+side*((c[dim]+size)/2+gap))
      add(c[key]+side*(c[dim]-size)/2)
    }
  }
  // How many cartons of this size would fit in a row at this alignment?
  return [...points].map(pos=>({
    pos, room:1+Math.floor((half+pos+eps)/pitch)+Math.floor((half-pos+eps)/pitch),
  }))
}

// The caller owns the pick sequence. Only the current load and this one
// carton participate. Retain its identity and record its actual footprint.
export function placeCase(existing, incoming) {
  const {w:width, d:depth, h, kg} = incoming
  if (![width,depth,h,kg].every(n=>Number.isFinite(n)&&n>0) || deck+h>limit+eps) return null
  let mass = 29+kg, mx = 0, mz = 0 // 29 kg pallet, centred
  for (const c of existing) {
    mass += c.kg
    mx += c.kg*c.x
    mz += c.kg*c.z
  }
  let best = null, cost = Infinity
  const directions = width===depth ? [[width,depth]] : [[width,depth],[depth,width]]
  for (const [w,d] of directions) {
    const xs = seats(existing,'x','w',w,1), zs = seats(existing,'z','d',d,1.2)
    for (const {pos:x,room:nx} of xs) for (const {pos:z,room:nz} of zs) {
      // Lower from above. The highest obstruction sets the landing plane.
      // Only actual contact patches in that plane count toward support.
      let base = deck, support = 0, largest = 0, under = null
      for (const c of existing) {
        const dx = Math.abs(c.x-x), dz = Math.abs(c.z-z)
        const ox = (c.w+w)/2-dx, oz = (c.d+d)/2-dz
        if (ox<=-gap+eps || oz<=-gap+eps) continue
        const top = c.y+c.h/2
        if (top<base-eps) continue
        if (top>base+eps) {
          base = top
          support = largest = 0
          under = null
        }
        if (ox<=0 || oz<=0) continue
        const area = Math.min(ox,c.w,w)*Math.min(oz,c.d,d)/(w*d)
        support += area
        // A narrow seam is fine, an open void under the centre is not.
        if (dx<=c.w/2+gap/2 && dz<=c.d/2+gap/2 && area>largest) {
          largest = area
          under = c
        }
      }
      if (base+h>limit+eps) continue
      // Prefer low placements and keep the combined centre of mass near
      // the middle. These weights only rank feasible placements.
      const eccentricity = Math.hypot(mx+x*kg,mz+z*kg)/mass
      let score = base+.65*eccentricity
      if (base===deck) {
        // Preserve two independent columns for mixed sizes. Pack the
        // middle row first with room for neighbours fore and aft.
        score -= .045*Math.min(nx,2)*nz
        if (2*w+gap<=1 && Math.abs(x)<(w+gap)/2-eps) score += .22
        score += .12*(x*x+z*z)
      } else {
        if (!under || support<minBearing-eps) continue
        // Prefer full bearing directly over a heavier carton.
        score += .38*(1-support)+.25*Math.hypot(x-under.x,z-under.z)+.003*Math.max(0,kg-under.kg)
      }
      if (score<cost-eps) {
        cost = score
        best = {...incoming,w,d,x,z,y:base+h/2}
      }
    }
  }
  return best
}
