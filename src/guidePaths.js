// Two picking lanes in each of the warehouse's 3.51 m clear aisles.
// The same 318 mm reach from the platform edge to the stock face
// as the first Order 01 bay is available on either side of the aisle.
import { aisleCentres, rackRuns } from './spec.js'

const offset = .936
const lead = 3
const xMin = rackRuns[0][0] - lead
const xMax = rackRuns.at(-1)[1] + lead

// Raymond 1031794B, Fig. 8-2. The deceleration magnet pair straddles
// each guide. No extra magnets at the intervening cross aisle.
export const guideSlowDistance = 6.1
export const guideMagnetOffset = .114
export const guidePaths = aisleCentres.flatMap((z, i) => [-1, 1].map(side => ({
  id: String.fromCharCode(65 + i), side, z: z + side * offset, xMin, xMax,
})))
