// Truck coordinates, in metres. One shared estimated mount for the visible
// grille and the sound source, on the mast side of the right power unit.
import { Vector3, Quaternion } from 'three'
import { clamp } from './spec.js'

export const hornMount = Object.freeze({ x: 0.465, y: 0.89, z: -0.781 })
export const dockHornMount = Object.freeze({x:.419, y:.756, z:-1.283})
const ray = new Vector3(), inverse = new Quaternion()

// The listener is the active main lens. The monitor render must never change it.
// Direct energy spreads with distance and is shaded by the back of the casing.
// The room has a less directional, more slowly attenuated arrival.
export function hornField(s, camera) {
  ray.copy(s.dock ? dockHornMount : hornMount).applyQuaternion(s.q).add(s.o).sub(camera.position)
  const distance = ray.length()
  ray.divideScalar(Math.max(0.001, distance))
  const facing = ray.applyQuaternion(inverse.copy(s.q).invert()).z
  const beam = clamp((facing + 1) * 0.5, 0, 1)
  ray.applyQuaternion(s.q).applyQuaternion(inverse.copy(camera.quaternion).invert())
  const behind = Math.max(0, ray.z)
  const spread = 1.28 / Math.max(1.28, distance)
  return {
    distance,
    pan: clamp(ray.x * 0.93, -0.93, 0.93),
    direct: spread * (0.76 + 0.35 * beam) * (1 - 0.16 * behind),
    cutoff: (3250 + 6900 * beam) * (1 - 0.37 * behind) / (1 + 0.035 * distance),
    wet: 0.88 / (1 + 0.069 * distance),
  }
}
