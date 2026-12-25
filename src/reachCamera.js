// 7500. Metres relative to the level, centred, retracted fork heel.
// The camera is on the mast-side lift carriage, below the moving reach
// head. The guard dimensions and optical centre are photo estimates.
import { Vector3 } from 'three'
import { truck } from './spec.js'

export const mastLens = Object.freeze({ x: 0, y: -.025, z: .344 })
export const cameraGuard = Object.freeze({ width: .196, height: .034, depth: .040, recess: .004 })

export function lensOnMast(s) {
  return new Vector3(mastLens.x + (s.mastDX || 0), s.h + mastLens.y,
    -truck.head + mastLens.z + (s.mastDZ || 0))
}
