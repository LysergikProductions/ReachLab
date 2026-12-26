// The gauge contains deck pressure. A rack, floor or adjacent machine
// acts directly on the blade, through a separate set of solved rows.
// Keep these inputs out of the cargo scale and the motion solver.
import {fragmentMass} from './fragmentMass.js'
import {bladeEnd, bladeStation} from './flex.js'
import {G} from './spec.js'

export const direct = b => !!(b.contactFx || b.contactFy || b.contactFz || b.contactMx || b.contactLoads?.length)
export const separated = b => !!b.plastic?.fracture?.broken
export const resultant = b =>
  Math.hypot(b.contactFx || 0, (b.contactFy || 0) - b.force, b.contactFz || 0)

// Use both live blades during direct contact or separation. Mixing a
// previous averaged deck load with a newly broken fork leaves phantom
// cargo on the stump. Preserve normal averaging for pallet handling.
export function barSample(gauges, s) {
  if (!s?.flex || gauges.flex===s.flex) return gauges
  const {left,right}=s.flex
  if (!direct(left) && !direct(right) && !separated(left) && !separated(right)) return gauges
  return {flex:s.flex,shift:s.shift,tilt:s.tilt,h:s.h,backrestKg:s.backrestKg}
}

// Project onto the three independent cases per fork of the solid model.
// Positive is down, forward and nose-down, respectively. N and N·m.
// The resultant can vanish while the contacts still impose a couple.
export const shankCentre=.272
export const shankWeight=spec=>.1875*spec.forks*G
export function barLoad(b, spec, section, shankZ, c, s) {
  const lost=separated(b) ? fragmentMass(b).core : 0
  const length=lost ? Math.min(section.length,b.plastic.fracture.at) : section.length
  const u=section.u*(length/section.length)
  const blade=Math.max(0,.3125*spec.forks-lost)*G
  const shank=shankWeight(spec)
  const steel=blade*(u*c-section.y*s)+shank*(-shankZ*c-shankCentre*s)
  const at=bladeStation(b.at??0,bladeEnd(b))
  const normal=at===null ? 0 : Math.max(0,b.force||0)
  const gravity=normal+(blade+shank)*c
  return {
    down:gravity-(b.contactFy||0),
    forward:-gravity*s/c-(b.contactFz||0),
    moment:normal*(at??0)+steel-(b.contactMx||0),
  }
}
