import { truck as T } from './spec.js'
// The measured openings determine width along each axis. Equal-width
// blocks are an approximation where the three individual spans are unknown.
export const blockX = (1.016 - 2 * 0.318) / 3
export const blockZ = (1.2192 - 2 * 0.37) / 3
export const sole = 0.021, bearerThickness = 0.016

// Stock origin is the centre of its base. Cargo depth references the
// pallet's initial 40-inch face, even if the truck enters from the side.
// Loose blue pallets and loaded salt pallets share the same timber frame.
export const isBlockPallet = p => p?.kind === 'salt' || p?.kind === 'chep'
// Centre member across the entry face, in metres. The order deck and
// source pallets use narrower timber than the standard warehouse stock.
// Keep the actual timber width even outside the jaws' opening range.
export function runnerWidth(p) {
  if (!p || p.kind === 'ibc' || p.kind === 'drum') return 0
  if (isBlockPallet(p)) return blockX
  if (Number.isFinite(p.runnerWidth) && p.runnerWidth > 0) return p.runnerWidth
  if (p.source != null) return .089
  return p.cases || p.uid === 'order-5500' ? .094 : .110
}
export const halfDepth = p => isBlockPallet(p) ? 0.6096 : 0.6
export const halfWidth = p => isBlockPallet(p) ? 0.508 : 0.5
export const sideEntry = (p, az = p?.az || 0) =>
  isBlockPallet(p) && Math.abs(Math.sin(az)) > Math.SQRT1_2
export const insertionHalf = (p, az = p?.az || 0) => sideEntry(p, az) ? halfWidth(p) : halfDepth(p)
// Maximum sine of longitudinal entry skew for both pockets and grippers.
export const maxEntrySkew = .103
export const entrySkew = (p, az) => Math.abs(sideEntry(p, az) ? Math.cos(az) : Math.sin(az))
// A side pickup acts on the lower faces of the three deck bearers.
// The free-body mass centre and visual datum remain deck-relative.
export const bearerDrop = p => sideEntry(p) ? bearerThickness : 0
// Channel from the centre block to the outer block minus half the
// fork width. Allow 2 mm of clearance for the collapsed support solution.
export function pocketTolerance(p, az, bladeWidth) {
  if (!isBlockPallet(p)) return 0.066
  return (sideEntry(p, az) ? 0.6096 - blockZ : 0.508 - blockX) - T.forkOffset - bladeWidth / 2 - 0.002
}
