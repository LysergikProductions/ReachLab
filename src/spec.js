import { bayPose, bayWorld, localBays, cabinetCentre, bankDepth, bankLength } from './bayLayout.js'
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
// Positive longitudinal force, travel and distance point toward the forks
// in the solver. Positive operator input points out of the power unit on
// the 5500. Multiplying by the same sign converts in either direction.
export const travelSign = s => s.picker ? -1 : 1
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
// OPC30TT, 9.296 m elevated height, 24 V, 660 mm outside bar setting.
// Extended height is the guard top. The rails end below it at full height.
export const pickerTruck = {
  ...truck, name:'5500-OPC30TT', travelMax:10.4/3.6, tillerRatio:ratioForTurns(3),
  wheelbase:1.435, leadingAxle:1.524, front:.660, rear:0, rearEdge:.226, head:1.704,
  reach:0, side:0, tiltUp:0, tiltDown:0, lift:9.296, minLift:.083, free:1.727,
  handoff:2.862, railTravel:6.434, collapsed:3.886, extended:11.455,
  blade:.0381, forkOffset:.279, cap:1361, mass:3146, driveUnit:116, forks:82,
  carriage:496, battery:816, batteryMin:726, batteryMax:907, capacityAh:775, volts:24,
}
export const specFor = cfg => cfg?.truck === '5500' ? pickerTruck : cfg?.truck === '4250' ? dockTruck : truck
const footprint = truck => [
  [-truck.front, -truck.wheelbase],
  [truck.front, -truck.wheelbase],
  [truck.rear, 0],
  [-truck.rear, 0],
]
export const corners = footprint(truck)
const dockCorners = footprint(dockTruck)
// The rear vertices coincide. This preserves the support diagram and
// four-column log layout while the actual tyre solve uses three contacts.
const pickerCorners = footprint(pickerTruck)
export const cornersFor = cfg => cfg?.truck === '5500' ? pickerCorners : cfg?.truck === '4250' ? dockCorners : corners
export const steerDelay = 3
export const validTillerRatio = (value, model = truck) =>
  Number.isFinite(value) && value >= 1.5 && value <= (model === dockTruck ? 4 : ratioForTurns(10))
export const def = {
  truck: '7500', snow: true, trailerHeight: 0, suspension: true, dockJoints: true,
  palletKg: 29, bagG: 62, wrapKg: 0.28, lane: 'left',
  kind: 'cartons',
  attachment: 'forks',
  forkFinish: 'working',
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
  turnAngle1: 8, turnSpeed1: 8, turnAngle2: 25, turnSpeed2: 5, turnAngle3: 40, turnSpeed3: 4,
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
  acceleration: 'medium',
  coast: 'medium',
  deadman: 'standard',
  deadmanDelay: 25,
}
// Quick start and Setup → Defaults share the operator settings. The
// interactive 4250 uses a different steering ratio from the solver fallback.
export function truckDefaults(truck) {
  const spec = specFor({truck})
  return {
    ...def, truck, battery: spec.battery, carriage: spec.carriage,
    tillerRatio: truck === '4250' ? 3.25 : spec.tillerRatio,
  }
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
  if (s.picker) {
    const r = clamp(mass / pickerTruck.cap, 0, 1)
    return lowering ? .42 + .04*r : .46 - .18*r
  }
  if (!s.dock) return lowering ? 0.56 : liftRate(mass)
  const share = Math.min(mass / s.spec.cap, 1)
  return lowering ? 0.4572 + 0.0508 * share : 0.5588 - 0.2286 * share
}
export const stageHeight = t => t.handoff ?? t.free
export const railTravel = t => t.railTravel ?? (t.extended - t.collapsed)
export const stretch = (h, t = truck) =>
  (Math.max(0, h - stageHeight(t)) * railTravel(t)) / (t.lift - stageHeight(t))
export const bayWidth = 2.9,
  aisleCentres = Array.from({length:15}, (_,i) => -10.35 + 6*i),
  rackRows = aisleCentres.flatMap(z => [z - 2.35, z + 2.35]),
  rackRuns = [[15.95, 42.05], [47.85, 73.95]],
  levels = [0, 1.72, 3.44, 5.16, 6.88]
export const drain = { x: 8, z: 5, r: 3.3, grate: 0.34 }
export const blockSize = [1, 0.15, 1.2]
export const palletPocket = 0.127
// The reference point is still on the receiving floor. Dock 02 and
// the original trailer, drain and floor exercises retain their coordinates.
export const warehouse = Object.freeze({ west: -18, east: 82, north: -18, south: 83 })
export const door = Object.freeze({width: 2.55, height: 2.84, post: 1.69})
export const bays = localBays.map(({x,z})=>bayWorld(x,z))
// Leave bay 05 clear for the operator's starting truck.
export const stalls = bays.slice(0,-1)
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
  rack: [19.62, -10.32, 0],
  endLift: bayPose(13.95,14.50,Math.PI/2),
  charging: bayPose(localBays[4].x,11.5),
  pushback: [-11.55, 54, Math.PI / 2],
  drain: [6.9, 10.8, 0],
  dock: [-10, 5, Math.PI / 2],
  trailer: [-11.2, 5, Math.PI / 2],
  aisle: [26.1, -10.35, Math.PI / 2],
}
export function makeDepot() {
  const solid = [],
    pallets = [],
    uprights = [],
    shelves = [],
    docks = Array.from({length:12}, (_,i) => -2 + 7*i)
  const add = (kind, x, y, z, w, h, d) => solid.push({ kind, x, y, z, w, h, d })
  const {west,east,north,south}=warehouse
  const cx=(west+east)/2, cz=(north+south)/2
  for (const x of [west-.15,east+.15])
    add('wall',x,6.15,cz,.3,12.3,south-north)
  for (const z of [north-.15,south+.15])
    add('wall',cx,6.15,z,east-west,12.3,.3)
  for (const z of docks) {
    add('door', -17.54, door.height/2, z, .69, door.height, door.width)
    for (const side of [-1, 1]) {
      add('post', -17.23, .53, z + side * door.post, .22, 1.06, .22)
      add('jamb',-17.64,1.55,z+side*(door.width/2+.105),.72,3.10,.21)
    }
    add('lintel',-17.64,3.24,z,.72,.8,door.width)
  }
  add('charger rack', cabinetCentre.x, 1.1, cabinetCentre.z, bankDepth, 2.2, bankLength)
  add('charger sign', cabinetCentre.x, 5.55, cabinetCentre.z, bankDepth, 1.5, bankLength)
  // Clear width 3.51 m between the two frame faces. Leave the 5.8 m
  // cross aisle clear, including the ground-level pallet positions.
  let seed=20701
  const random=()=> (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296
  for (let j=0; j<rackRows.length; ++j) {
    const z=rackRows[j]
    for (const [start] of rackRuns) {
      for (let i=0; i<=9; i++) {
        const x=start+i*bayWidth
        uprights.push({x,z})
        add('frame',x,3.69,z,.096,7.38,1.19)
        if (i===0 || i===9) add('end guard',x+(i===0?-.1:.1),.3,z,.14,.56,1.36)
      }
      for (let i=0; i<9; i++) {
        const x=start+(i+.5)*bayWidth
        const block=random()
        for (const y of levels) {
          if (y) {
            shelves.push({x,y,z})
            add('shelf',x,y-.063,z,2.82,.126,1.1)
          }
          for (const side of [-1,1]) {
            // Leave the initial rack exercise and aisle mouths available.
            // Heavier concentrations in selected bays give mixed stock
            // without turning every one of 5,400 spaces into a live body.
            if (j===0 && i<3 && start<40) continue
            if (random() > (block<.15 ? .40 : .045) * (y ? 1 : .61)) continue
            const id=10+Math.floor(random()*970)
            pallets.push({x:x+side*.68,z,y,id,mass:500+(id%14)*75,depth:.6,
              cargoY:.6,lateral:0,yaw: j%2 ? Math.PI : 0})
          }
        }
      }
    }
  }
  return { solid, pallets, uprights, shelves, docks }
}
export const depot = makeDepot()
