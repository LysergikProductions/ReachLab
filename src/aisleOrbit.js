import { aisleCentres, rackRuns, clamp } from './spec.js'

function fade(value, a, b) {
  const t = clamp((value - a) / (b - a), 0, 1)
  return t*t*(3 - 2*t)
}

// Aim along the aisle from the fork end. Keep the same view through the
// short break between runs while the truck stays aligned with the row.
export function aisleOrbit(home, target, yaw, height, radius, scale, screenHeight) {
  const forward = -Math.sin(yaw)
  if (Math.abs(forward) <= .6) return home
  const aisle = aisleCentres.find(z => Math.abs(z - target.z) < 1.75)
  if (aisle === undefined) return home
  const inside = Math.min(target.x - rackRuns[0][0], rackRuns.at(-1)[1] - target.x)
  const offset = aisle - target.z
  const weight = fade(inside, -3, 0) * fade(Math.abs(forward), .6, .94) *
    (1 - fade(Math.abs(offset), 1.35, 1.75))
  if (!weight) return home

  // The reference 5500 has a 2.75 m lift, a 7.84 m arm and a 47.5°
  // elevation. Back along the aisle as the mast rises, below the pipes.
  // Leave space for a low load and for the upper carriage when the roof
  // limits the elevation. Short screens lose more height to the toolbars.
  const minimum = clamp(radius, 6.9, 7.48)
  const fit = height * (1.60 + .17 * fade(height, 5, 8.5))
  const zoom = Math.max(minimum, fit) / radius * (1 + .09 * fade(1000-screenHeight, 0, 360))
  const distance = radius * zoom * scale
  const rise = clamp(10.30 - target.y, 0, Math.sin(.83) * distance)
  const flat = Math.sqrt(distance * distance - rise * rise)
  const elevation = Math.atan2(rise, flat)

  // Allow for the two rack faces and the existing camera collision margin.
  // Prefer a three-quarter view on centre, blending across to the other
  // shoulder as the truck moves towards the opposite rack.
  const sign = Math.sign(forward)
  const side = 2 * fade(offset * sign, -.65, .1) - 1
  const cross = clamp((offset * sign + 1.50 * side) / flat, -.465, .465)
  const headingError = Math.atan2(sign * Math.cos(yaw), Math.abs(forward))
  // Choose the same arc throughout a turn, including when the open-floor
  // angle happens to be opposite the moving aisle camera.
  const forkEnd = Math.PI - home.az
  const turn = Math.atan2(Math.sin(forkEnd), Math.cos(forkEnd)) - Math.asin(cross) - headingError
  return {
    az:home.az + weight * turn,
    elv:home.elv + weight * (elevation - home.elv),
    zoom:home.zoom + weight * (zoom - home.zoom),
  }
}
