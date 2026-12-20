// SI units. Chassis frame is centred between the two steering wheels, on
// the nominal road plane. X right, Y up, -Z toward the forks.
// One fixed step per world. Only change at a run boundary. Forecasts run
// in a separate JS realm with their own clock, set before restoring state.
export const physicsRates = Object.freeze([60,120,240])
export let TPS = 240, DT = 1 / TPS
const rateHooks = []
export function onRateChange(fn) {
  rateHooks.push(fn)
  fn(TPS)
}
export function setPhysicsRate(hz) {
  if (!physicsRates.includes(hz)) throw new RangeError('Choose 60, 120 or 240 TPS')
  if (TPS === hz) return
  TPS = hz
  DT = 1 / hz
  for (const fn of rateHooks) fn(hz)
}
export const G = 9.80665,
  DEG = Math.PI / 180
// The 7500 axle travels from −limit to +limit. Keep the measured
// handwheel travel in turns, without rounding the derived gearing.
const reachSteerLimit = 1.52
export const ratioForTurns = turns => turns * Math.PI / reachSteerLimit
export const turnsForRatio = ratio => ratio * reachSteerLimit / Math.PI
export const truck = {
  name: '7500-R45TT',
  wheelbase: 1.578,
  steerLimit: reachSteerLimit,
  tillerRatio: ratioForTurns(6),
  front: 0.6035,
  rear: 0.347,
  rearEdge: 0.34,
  head: 1.166,
  reach: 0.577,
  lift: 7.645,
  free: 2.083,
  collapsed: 3.327,
  extended: 8.56,
  minLift: 0.055,
  side: 0.102,
  forkLength: 1.067,
  blade: 0.044,
  forkWidth: 0.102,
  forkOffset: 0.271,
  cap: 2041,
  tiltDown: -3,
  tiltUp: 4,
  mass: 2922,
  driveUnit: 80,
  forks: 95.25,
  battery: 1100,
  carriage: 363, batteryMin: 1043, batteryMax: 1179, capacityAh: 875,
  operator: 80,
}
// 4250-C40TT, 188 inch triplex, integral sideshift. See verification/4250-references.md.
export const dockTruck = {
  ...truck, name: '4250-C40TT', travelMax: 3.57632,
  tillerRatio: 2.75, // Existing solver fallback. The interactive 4250 starts at 3.25.
  wheelbase: 1.349, front: 0.451, rear: 0.07, rearEdge: 0.195, head: 1.68,
  reach: 0, lift: 4.775, free: 0.889, collapsed: 2.108, extended: 5.994,
  // Free lift with backrest is the clearance limit, not the end of
  // the cylinder stroke. The estimated carriage run leaves 360 mm of
  // inter-stage overlap and space for the rollers when fully raised.
  handoff: 1.395, railTravel: 3.38,
  blade: .0381, shank: .044, cap: 1814, tiltUp: 5, tiltDown: -3,
  mass: 3250, battery: 1240, batteryMin: 1177, batteryMax: 1315, capacityAh: 1240,
  driveUnit: 115, carriage: 185, forks: 82,
}
export const specFor = cfg => cfg?.truck === '4250' ? dockTruck : truck
const footprint = truck => [
  [-truck.front, -truck.wheelbase],
  [truck.front, -truck.wheelbase],
  [truck.rear, 0],
  [-truck.rear, 0],
]
export const corners = footprint(truck)
const dockCorners = footprint(dockTruck)
export const cornersFor = cfg => cfg?.truck === '4250' ? dockCorners : corners
export const steerDelay = 3
export const validTillerRatio = (value, model = truck) =>
  Number.isFinite(value) && value >= 1.5 && value <= (model === dockTruck ? 4 : ratioForTurns(10))
export const def = {
  truck: '7500', snow: true, trailerHeight: 0, suspension: true, dockJoints: true,
  palletKg: 29, bagG: 62, wrapKg: 0.28, lane: 'left',
  kind: 'cartons',
  attachment: 'forks',
  fill: 50,
  liquidMotion: true,
  drumDiameter: 0.58,
  drumStack: false,
  drumSide: false,
  drumTopMass: 112,
  delivery: 1,
  mass: 1100,
  depth: 0.6,
  lateral: 0,
  cargoY: 0.6,
  height: 0.34,
  extension: 0,
  shift: 0,
  tilt: 0,
  limits: true,
  // Estimated 4250 steering bands. Angles in degrees, Ground speeds in km/h.
  turnAngle1: 20, turnSpeed1: 8, turnAngle2: 50, turnSpeed2: 4,
  mu: 0.68,
  palletMu: 0.4,
  forkMu: 0.3,
  targetMass: 650,
  carriage: 363,
  durometer: 85,
  rollingMM: 1.19,
  slope: 3,
  battery: 1100,
  charge: 100,
  health: 100,
  operator: 80,
  spawn: 'open',
  assist: false,
  tillerRatio: truck.tillerRatio,
  coast: 'medium',
  deadman: 'standard',
  deadmanDelay: 25,
}
export const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x))
export const move = (a, b, d) => a + clamp(b - a, -d, d)
export function lerpTable(x, p) {
  for (let i = 1; i < p.length; i++) {
    if (x <= p[i][0])
      return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * clamp((x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]), 0, 1)
  }
  return p[p.length - 1][1]
}
// Supported share of gross cargo mass for the governor and stability.
// The live scale includes acceleration separately.
export const payloadKg = s =>
  (s.load?.mass || 0) * (s.jaws ? (s.gripShare ?? 1) : 1) + (s.supportedKg || 0)
export const liftRate = (m) =>
  lerpTable(m, [
    [0, 0.76],
    [454, 0.68],
    [907, 0.58],
    [1361, 0.51],
    [1588, 0.46],
    [2041, 0.41],
    [3400, 0.25],
  ])
// The endpoints for the 4250 are the C40 rated and empty hydraulic speeds.
export function hoistRate(s, mass, lowering) {
  if (!s.dock) return lowering ? 0.56 : liftRate(mass)
  const share = Math.min(mass / s.spec.cap, 1)
  return lowering ? 0.4572 + 0.0508 * share : 0.5588 - 0.2286 * share
}
export const stageHeight = t => t.handoff ?? t.free
export const railTravel = t => t.railTravel ?? (t.extended - t.collapsed)
export const stretch = (h, t = truck) =>
  (Math.max(0, h - stageHeight(t)) * railTravel(t)) / (t.lift - stageHeight(t))
export const bayWidth = 2.9,
  rackRows = [-8, -12.7, -17.4],
  levels = [0, 1.72, 3.44, 5.16, 6.88]
export const drain = { x: 8, z: 5, r: 3.3, grate: 0.34 }
export const blockSize = [1, 0.15, 1.2]
export const palletPocket = 0.127
export const warehouse = { w: 18, d: 21 }
export function ground(x, z, slope = 3) {
  const dx = x - drain.x, dz = z - drain.z
  if (Math.abs(dx) >= drain.r || Math.abs(dz) >= drain.r) return 0
  const r = Math.hypot(dx,dz)
  return Math.min(0, (Math.max(r, drain.grate) - drain.r) * slope * 0.01)
}
export function terrain(x, z, slope, n) {
  const dx = x - drain.x,
    dz = z - drain.z
  if (Math.abs(dx) >= drain.r || Math.abs(dz) >= drain.r) {
    n.set(dx * 0, 1, dz * 0)
    return 0
  }
  const r = Math.hypot(dx, dz)
  const k = r < drain.r && r > drain.grate ? (-slope * 0.01) / r : 0
  n.set(dx * k, 1, dz * k).normalize()
  return Math.min(0, (Math.max(r, drain.grate) - drain.r) * slope * 0.01)
}
export const positions = {
  turn: [-3, -3, 0],
  open: [-0.68, 8, 0],
  mixed: [-0.68, 8, 0],
  drum: [-0.68, 8, 0],
  pick: [-0.68, 5, 0],
  push: [-0.68, 7, 0],
  rack: [-0.68, -5.62, 0],
  drain: [6.9, 10.8, 0],
  dock: [-10, 5, Math.PI / 2],
  trailer: [-11.2, 5, Math.PI / 2],
  aisle: [6, -10.35, Math.PI / 2],
}
export function makeDepot() {
  const solid = [],
    pallets = [],
    uprights = [],
    shelves = [],
    docks = [-2, 5, 12]
  const add = (kind, x, y, z, w, h, d) => solid.push({ kind, x, y, z, w, h, d })
  for (let i of [-1, 1]) {
    add('wall', i * 18.15, 5.7, 0, 0.3, 11.4, 42)
    add('wall', 0, 5.7, i * 21.15, 36, 11.4, 0.3)
  }
  for (let z of docks) add('door', -17.54, 2.01, z, 0.69, 4.02, 3.7)
  for (let z of docks) for (let side of [-1, 1]) add('post', -17.23, 0.53, z + side * 1.92, 0.22, 1.06, 0.22)
  for (let j = 0; j < rackRows.length; j++) {
    const z = rackRows[j]
    for (let i = -4; i <= 4; i++) {
      const x = (i + 0.5) * bayWidth
      uprights.push({ x, z })
      add('frame', x, 3.69, z, 0.096, 7.38, 1.19)
    }
    for (let i = -3; i <= 4; i++) {
      const x = i * bayWidth
      for (let k = 0; k < levels.length; k++) {
        const y = levels[k]
        if (k) {
          shelves.push({ x, y, z })
          add('shelf', x, y - 0.063, z, 2.82, 0.126, 1.1)
        }
        for (let side of [-1, 1]) {
          const id = (i + 5) * 17 + j * 35 + k * 31 + (side + 1) * 12
          if ((i === 0 && j === 0 && side < 0) || id % 10 < 3 || (!k && j === 0 && Math.abs(i) < 2)) continue
          pallets.push({
            x: x + side * 0.68,
            z,
            y,
            id,
            mass: 500 + (id % 14) * 75,
            depth: 0.6,
            cargoY: 0.6,
            lateral: 0,
            yaw: 0,
          })
        }
      }
    }
  }
  return { solid, pallets, uprights, shelves, docks }
}
export const depot = makeDepot()
