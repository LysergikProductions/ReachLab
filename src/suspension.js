// The restrained van has two vertical degrees of freedom. Use displacements
// at the tandem and forward support as coordinates for rigid heave and pitch.
// Spring rates, support stations, tare distribution and damping are estimates.
// No axle levelling, deck flex, longitudinal creep or side-to-side roll.
import { DT, G, clamp } from './spec.js'
import { saltFreight, mixedFreight, van, mixedVan } from './shipment.js'
import { vertical } from './loadScale.js'
import { bedShare, joint } from './dockSurface.js'

const rear = van.mouth - 2.5, nose = van.mouth - van.length
const span = rear - (nose + 1.2)
const kR = 2.55e6, kF = 5.4e6, dampingRatio = 0.67
// Do not clamp the lever. A load on an overhang unloads the opposite end.
const lever = x => (rear - x) / span
const mean = lever(van.mouth - van.length / 2)
const variance = (van.length / span) ** 2 / 12
// Integrate a uniform 7.4 t body over the length of the deck.
const bareRR = 7400 * ((1 - mean) ** 2 + variance)
const bareFF = 7400 * (mean ** 2 + variance)
const bareRF = 7400 * (mean * (1 - mean) - variance)

export function createBed(cfg, model = van) {
  const y = (cfg.trailerHeight ?? 0) / 1000
  // Configured height is the even, fully laden datum. Preload includes the
  // tare implicitly and follows this manifest's actual package weights.
  let referenceN = 0, referenceFrontN = 0
  const freight = model.centre === mixedVan.centre ? mixedFreight(cfg) : saltFreight(cfg)
  for (const p of freight) {
    referenceN += p.mass * G
    referenceFrontN += p.mass * G * lever(p.x)
  }
  return {
    centre: model.centre, y, frontY: y, slope: 0, vy: 0, slopeV: 0,
    referenceN, referenceFrontN, loadN: referenceN, cargoN: referenceN, truckN: 0,
    rear: 0, front: 0, rearV: 0, frontV: 0, rearDV: 0, frontDV: 0,
  }
}

// Called once after the contact solve, before any cargo is put to sleep.
// Sum force and moment together, including the share transmitted through
// the hinged plate at its bearing on the trailer. No per-tick allocations.
export function stepBed(s, contacts, b = s.dockBed) {
  let cargo = 0, truck = 0, front = 0
  let rr = bareRR, rf = bareRF, ff = bareFF
  let activeRR = 0, activeRF = 0, activeFF = 0
  for (const box of s.stock) {
    const x = box.o.x
    // Loads parked on the overhead racks above the plate do not load the bed.
    if (x >= joint.hinge || (x > van.mouth && box.p.y > .5)) continue
    const share = bedShare(s, x, box.o.z, b)
    if (!share) continue
    const m = box.p.mass, coupled = m * share * share
    const f = lever(Math.min(x, joint.toe)), r = 1 - f
    if (s.awake.has(box)) {
      // Their solved impulses already include the last deck acceleration.
      // Predict the change for near-deck bodies, without adding any weight.
      const y = share * (b.y + b.slope * (Math.min(x, joint.toe) - van.mouth))
      if (box.p.y <= y + 0.025) {
        activeRR += coupled * r * r
        activeRF += coupled * r * f
        activeFF += coupled * f * f
      }
      continue
    }
    const force = m * G * share
    cargo += force
    front += force * f
    // Sleeping stock follows the deck. Its velocity is a weighted sum of
    // the two support velocities, hence the cross term in kinetic energy.
    rr += coupled * r * r
    rf += coupled * r * f
    ff += coupled * f * f
  }
  const driving = s.onFoot ? 0 : s.wheels.length
  const total = driving + (s.parkedWheels?.length ?? 0)
  for (let i = 0; i < total; i++) {
    const w = i < driving ? s.wheels[i] : s.parkedWheels[i - driving]
    if (!w.normal) continue
    const force = (w.surfaceN ?? w.normal) * bedShare(s, w.surfaceX, w.surfaceZ, b)
    if (!force) continue
    truck += force
    front += force * lever(Math.min(w.surfaceX, joint.toe))
  }
  for (const c of contacts) {
    // An awake pallet contributes only its actual remaining floor impulse.
    // Its fork-supported share already reaches the floor through the truck.
    const loose = c.cargoX != null
    const x = loose ? c.cargoX : c.bedX
    if (x == null || c.w) continue
    const share = bedShare(s, x, loose ? c.cargoZ : c.bedZ, b)
    if (!share) continue
    const force = vertical(c) / DT * share
    if (loose) cargo += force
    else truck += force
    front += force * lever(Math.min(x, joint.toe))
  }
  b.truckN = truck
  b.cargoN = cargo
  b.loadN = cargo + truck

  if (s.cfg.suspension === false) {
    b.rear = b.front = b.rearV = b.frontV = b.rearDV = b.frontDV = 0
  } else {
    // Backward Euler on a coupled 2x2 system. The added-mass correction
    // A*(previous dV - new dV) cancels the one-tick lag in cargo reaction
    // when multiple rows wake at once. It vanishes in steady motion.
    const df = b.referenceFrontN - front, dr = b.referenceN - b.loadN - df
    const cR = 2 * dampingRatio * Math.sqrt(kR * (rr + activeRR)) + DT * kR
    const cF = 2 * dampingRatio * Math.sqrt(kF * (ff + activeFF)) + DT * kF
    const a = rr + activeRR + DT * cR, d = ff + activeFF + DT * cF, cross = rf + activeRF
    const u = activeRR * b.rearDV + activeRF * b.frontDV + DT * (dr - kR * b.rear - cR * b.rearV)
    const v = activeRF * b.rearDV + activeFF * b.frontDV + DT * (df - kF * b.front - cF * b.frontV)
    const det = a * d - cross * cross
    b.rearDV = (d * u - cross * v) / det
    b.frontDV = (a * v - cross * u) / det
    b.rearV += b.rearDV
    b.frontV += b.frontDV
    const rearNext = b.rear + DT * b.rearV, frontNext = b.front + DT * b.frontV
    b.rear = clamp(rearNext, -0.085, 0.095)
    b.front = clamp(frontNext, -0.065, 0.070)
    if (rearNext !== b.rear) b.rearV = b.rearDV = 0
    if (frontNext !== b.front) b.frontV = b.frontDV = 0
  }
  b.slope = (b.rear - b.front) / span
  b.slopeV = (b.rearV - b.frontV) / span
  b.y = (s.cfg.trailerHeight ?? 0) / 1000 + b.rear + (van.mouth - rear) * b.slope
  b.vy = b.rearV + (van.mouth - rear) * b.slopeV
  b.frontY = b.y - van.length * b.slope
}
