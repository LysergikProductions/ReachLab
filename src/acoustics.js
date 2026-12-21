import { bladeSpeed } from './bladeContact.js'
// Passive contact microphones. All measurements use the existing 240 Hz
// contact rows. Never inject a force or evaluate the Web Audio graph here.
import { joint } from './dockSurface.js'
import { van } from './shipment.js'
import { DT, G, DEG, clamp, depot } from './spec.js'
import { right } from './inertia.js'

export function resetContactSound(s) {
  s.bladeNormal = s.bladeSlip = s.bladePan = s.floorPan = 0
  s.hitCount ??= 0
  s.jointHits ??= 0
  s.jointTime = -Infinity
  s.hitKind = 'body'
  s.hitStrength = s.hitPan = 0
  s.hitTime = s.lastDeckTouch = -Infinity
}

// These tangents have zero target speed. The negative row goal restores
// attachment motion relative to the chassis. The last term is the passive
// carriage's contribution on a slope or while the truck rocks.
export function scrapeSpeed(s, r) {
  return s.v.dot(r.axis) + s.omega.dot(r.t) - r.goal + (r.bending ? bladeSpeed(r) : 0) + (r.guide ? r.gh * r.guide.speed : 0)
}

// Read incoming speed before the impulse solver. Do not use the error-
// correcting bias velocity to excite a hit, or a resting pallet could knock
// on the floor every tick. Both bodies have already received gravity.
export function incoming(s, contacts, first, rel) {
  let attachment
  for (let i = first; i < contacts.length; i++) {
    const c = contacts[i]
    if (c.bladeSpeed != null) continue
    const r = c.normal
    const n = r.n || r.axis
    const a = r.a || s
    let speed = a.v.dot(n) + a.omega.dot(r.ta || r.t) + (r.shell || 0)
    if (r.b) speed -= r.b.v.dot(n) + r.b.omega.dot(r.tb)
    else speed += G * DT * n.y
    if (r.guide) speed += r.gh * r.guide.speed
    if (c.beam && !c.relative) {
      // Flexible support rows use distance bias and stored bending, so
      // reconstruct the requested blade motion at the patch instead.
      if (!attachment)
        attachment = rel.clone().set(s.act.shift, s.act.h, -s.act.reach).applyQuaternion(s.q).add(rel)
      speed += attachment.dot(n) - c.cos * c.at * s.act.tilt * DEG
    } else if (c.relative) speed += c.relative.dot(n)
    c.closing = -speed
  }
}

function panAt(s, c) {
  if (c.beam) return c.side ? 1 : -1
  if (c.side != null) return c.side
  const r = c.normal
  const x = right.clone().applyQuaternion(s.q)
  // For loose pallets, use the centre of the struck body.
  const location = c.pair ? (c.stock ? r.b : r.a).com.clone().sub(s.o) : r.r
  return clamp((location.dot(x) + (c.pair ? 0 : s.mass.c.x)) / 0.9, -1, 1)
}

function material(c) {
  if(c.steel)return 'steel'
  return c.pair || c.kind === 'load' ? 'wood' : c.steel ? 'steel' : 'body'
}

// J * approach / 2 estimates impact energy in joules. A settled or sliding
// contact without a fresh normal approach stays silent. During compression
// of the flexible tines, closing motion can continue over many steps. The
// first touch latches that deck until it has actually left both blades.
export function landed(s, contacts, first) {
  const deckHeld = s.clock - s.lastDeckTouch < 0.08
  const ready = s.clock >= DT && s.clock - s.hitTime >= 0.135
  let best,
    energy = 0.018
  for (let i = first; i < contacts.length; i++) {
    const c = contacts[i]
    const impulse = c.pair ? c.normal.p : c.normal.lambda
    if (c.beam && impulse > 0.05) s.lastDeckTouch = s.clock
    if (!ready || !(c.closing > 0.03) || (c.beam && deckHeld)) continue
    const value = 0.5 * impulse * c.closing
    if (value > energy) {
      energy = value
      best = c
    }
  }
  if (!best) return
  s.hitTime = s.clock
  s.hitCount++
  s.hitKind = material(best)
  // Combine points of the winning material, so simultaneous left and
  // right impacts sound like one object rather than the first solver row.
  let total = 0,
    pan = 0
  for (let i = first; i < contacts.length; i++) {
    const c = contacts[i]
    if (!(c.closing > 0.03) || (c.beam && deckHeld) || material(c) !== s.hitKind) continue
    const value = 0.5 * (c.pair ? c.normal.p : c.normal.lambda) * c.closing
    if (!(value > 0)) continue
    total += value
    pan += value * panAt(s, c)
  }
  s.hitStrength = Math.min(1, 0.12 + Math.log1p(total * 2) / 8.5)
  s.hitPan = clamp(pan / total, -1, 1)
}

// Passive wheel microphones. Crossing speed is measured across the seam
// in world space. A spinning tread or holding the brake cannot retrigger it.
// Collapse simultaneous left/right hits. A skew approach can separate them.
export function jointSound(s,w,x,z,load) {
  const px=w.lastDockX, pz=w.lastDockZ
  w.lastDockX=x
  w.lastDockZ=z
  if (px==null || Math.abs(px-x)>.07 || Math.abs(pz-z)>.07 || load<300) return
  let delta=0, lip=false
  for (const centre of depot.docks) {
    const side=Math.abs(z-centre)-joint.halfWidth
    if (side>.07) continue
    const deployed=s.dockBed && centre===van.centre
    const end=deployed ? joint.end : joint.closedEnd
    if (side<=0) {
      lip=deployed && (x<joint.toe)!==(px<joint.toe)
      if (lip || (x<end)!==(px<end) || (x<joint.hinge)!==(px<joint.hinge)) delta=Math.abs(x-px)
    }
    if (x<=joint.hinge && x>=end && (side<0)!==(Math.abs(pz-centre)<joint.halfWidth))
      delta=Math.max(delta,Math.abs(z-pz))
  }
  const speed=delta/DT
  if (speed<.06) return
  const level=clamp(Math.sqrt(speed*load/42000)*(lip?1.2:.84),0,1)
  const pan=clamp(w.x*1.5,-1,1)
  if (s.clock-s.jointTime<.055) {
    s.jointPan=(s.jointPan+pan)*.5
    s.jointStrength=Math.max(s.jointStrength,level)
    return
  }
  s.jointHits++
  s.jointStrength=level
  s.jointTime=s.clock
  s.jointPan=pan
  s.jointLip=lip
}
