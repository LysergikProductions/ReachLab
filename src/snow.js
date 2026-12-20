// Use the deployed plate footprint for the trailer and the parked footprint elsewhere.
import { joint } from "./dockSurface.js"
import { van } from "./shipment.js"
import { depot, DT, clamp } from './spec.js'

export const plate = { door: -17.19, lip: -13, halfWidth: 1.3 }

function onPlate(x, z) {
  if (x > plate.lip || x < plate.door) return false
  for (let i = 0; i < depot.docks.length; i++)
    if (Math.abs(z - depot.docks[i]) <= plate.halfWidth) return true
  return false
}

// Relative friction and moisture transfer are tunable engineering estimates.
// Return one coefficient for the combined longitudinal/lateral friction cone.
// Do not change cfg.mu, which is the clean, dry concrete reference.
export function roadGrip(s, w, x, z) {
  w.onPlate = onPlate(x, z) || Boolean(s.dockBed && x < plate.door && x >= joint.toe && Math.abs(z-van.centre)<=plate.halfWidth)
  w.onSnow = w.onPlate && !!s.cfg.snow
  const scale = w.onSnow ? 0.18 : w.onPlate ? 0.86 - 0.44 * w.wet : 1 - 0.48 * w.wet
  return (w.mu = s.cfg.mu * scale)
}

// Advance exactly once per physics tick, after the current normal impulse
// and angular speed are known. The film belongs to the tread, not to the
// truck body. A spinning tyre cycles fresh surface through the patch even
// at zero ground speed, whereas sliding with a locked wheel does not.
export function advanceWet(s, w) {
  if (!w.onSnow && !w.wet) return
  const contact = w.normal > 1
  const turns = contact ? Math.abs(w.angularSpeed) * DT / (2 * Math.PI) : 0
  if (contact && w.onSnow) {
    // Small stationary pickup from melting snow, much faster during rotation.
    w.wet += (1 - w.wet) * -Math.expm1(-2.4 * turns - 0.06 * DT)
  } else {
    // Wiping on a dry surface removes ~63% per four turns. Evaporation is
    // deliberately slow so waiting at a stop cannot instantly restore grip.
    w.wet = w.wet * Math.exp(-turns / 4) - 0.001 * DT
    if (w.wet < 0.005) w.wet = 0
  }
  w.wet = clamp(w.wet, 0, 1)
}
