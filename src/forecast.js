import {unpackFragments} from './fragment.js'
import {installBodies,packBodies,unpackBodies} from './parkedBody.js'
import {fixed} from './geometry.js'
import {packPush, unpackPush} from './pushback.js'
import { bedKeys } from './shipment.js'
import { trailerWorld } from './trailerWorld.js'
import { floorHeight } from './dockSurface.js'
// A separate world on the same time step. Display 0.50 s even when the
// background task computes extra points to absorb worker latency.
import { Vector3 } from 'three'
import { Sim, levelTilt, supportDistance } from './physics.js'
import { DT, truck as T, payloadKg, onRateChange } from './spec.js'
import { palletBox } from './geometry.js'
import { CoastMeter } from './coast.js'

export const horizon = 0.5
export let spare, stepsAhead
onRateChange(hz => {
  spare = Math.round(0.2 * hz)
  stepsAhead = Math.round(horizon * hz)
})
export const sides = ['Front', 'Right', 'Rear', 'Left']

function copyBox(b) {
  // A forecast collision must be free to change the box's basis and pose
  // without moving any part of the active simulation.
  const copy = palletBox({ ...b.p })
  if (b.p.cases) copy.p.cases = b.p.cases.map(c=>({...c}))
  copy.q.copy(b.q)
  copy.o.copy(b.o)
  for (let i = 0; i < 3; i++) copy.e[i].copy(b.e[i])
  for (const k of ['a', 'b', 'c', 'motion', 'supported']) copy[k] = b[k]
  if (b.body) {
    copy.body = {}
    for (const [k, v] of Object.entries(b.body))
      copy.body[k] = ArrayBuffer.isView(v) ? v.slice() : v?.clone ? v.clone() : v
  }
  return copy
}

export function branch(s) {
  // Populate all fields in the literal. Assigning this many properties
  // individually puts the forecast world in slow dictionary mode on V8.
  const b = { __proto__: Sim.prototype, ...s }
  for (const k of Object.keys(s)) if (s[k]?.clone) b[k] = s[k].clone()
  b.push=unpackPush(packPush(s))
  b.fragments=s.fragments.length?unpackFragments(structuredClone(s.fragments)):[]
  b.cfg = { ...s.cfg }
  b.rpmSamples = s.rpmSamples.slice()
  for(const key of bedKeys) if(s[key]) b[key]={...s[key]}
  const world = s.dockBed && s.fixed?.at(-1)?.sprung ? trailerWorld(...bedKeys.map(k=>b[k])) : fixed
  if (s.parkBodies) installBodies(b,unpackBodies(packBodies(s)),world)
  else if (world !== fixed) b.fixed = (s.parked || []).concat(world)
  b.pack = { ...s.pack }
  if (s.guidance) b.guidance = { ...s.guidance }
  b.jaws = s.jaws ? { ...s.jaws } : null
  b.act = { ...s.act }
  b.load = s.load ? { ...s.load } : null
  if (s.load?.cases) b.load.cases = s.load.cases.map(c=>({...c}))
  b.spills=s.spills.map(c=>({...c,q:c.q.clone(),v:c.v.clone(),omega:c.omega.clone()}))
  // Copy exact last-tick inertia, including the pre-solve beam strain.
  b.mass = {
    ...s.mass,
    rel: s.mass.rel.clone(),
    c: s.mass.c.clone(),
    inv: s.mass.inv.clone(),
    I: s.mass.I.clone(),
    parts: s.mass.parts.map((p) => ({ ...p, pos: p.pos.clone(), rotation: p.rotation?.clone() ?? null })),
  }
  b.wheels = s.wheels.map((w) => ({ ...w }))
  b.stock = s.stock.map(copyBox)
  b.borne = s.borne?.map(part => ({...part, box: b.stock[s.stock.indexOf(part.box)]})) || null
  b.arm = s.arm ? { ...s.arm } : null
  b.stackBox = s.stackBox ? b.stock[s.stock.indexOf(s.stackBox)] : null
  b.focusBox = s.focusBox ? b.stock[s.stock.indexOf(s.focusBox)] : null
  b.pickup = s.pickup
    ? { ...s.pickup, box: s.pickup.box ? b.stock[s.stock.indexOf(s.pickup.box)] : null }
    : null
  // Preserve the solver iteration order as well as body identity.
  b.awake = new Set(Array.from(s.awake, (item) => b.stock[s.stock.indexOf(item)]))
  b.near = null
  b.events = []
  b.trail = []
  b.coastMeter = new CoastMeter()
  return b
}

export function edgeIndex(p, polygon) {
  if (!p) return -1
  let best = Infinity,
    index = -1
  for (let i = 0; i < 4; i++) {
    const d = supportDistance(p.x, p.z, i, polygon)
    if (d < best) {
      best = d
      index = i
    }
  }
  return index
}
const controls = [
  'powerLoss',
  'drive',
  'brake',
  'steer',
  'keySteer',
  'keyFine',
  'center',
  'fine',
  'side',
  'extend',
  'tilt',
  'level',
]
export function matches(a, b, delta = 0) {
  // A short mouse click completes a fixed lift pulse. The preview already
  // includes its release. Reuse only if the remaining pulse ends at the
  // very same tick, with the same direction, or both are now neutral.
  if (a.liftTicks == null) {
    if (b.liftTicks != null || (a.lift || 0) !== (b.lift || 0)) return false
  } else {
    const left = Math.max(0, a.liftTicks - delta)
    if (left !== (b.liftTicks ?? 0)) return false
    if (left > 0 && a.lift !== b.lift) return false
    if (left === 0 && b.liftTicks == null && b.lift) return false
  }
  if (!!a.encoder !== !!b.encoder || b.encoder?.length) return false
  for (const k of controls) {
    if (k === 'tilt' && b.level) continue
    if ((a[k] || 0) !== (b[k] || 0)) return false
  }
  return true
}
export function point(s) {
  const p = s.line
  return {
    polygon: s.corners,
    chepBedY: s.chepBed?.y, chepBedSlope: s.chepBed?.slope, chepBedV: s.chepBed?.vy, chepBedRate: s.chepBed?.slopeV,
    empty7BedY: s.empty7Bed?.y, empty7BedSlope: s.empty7Bed?.slope, empty7BedV: s.empty7Bed?.vy, empty7BedRate: s.empty7Bed?.slopeV,
    empty9BedY: s.empty9Bed?.y, empty9BedSlope: s.empty9Bed?.slope, empty9BedV: s.empty9Bed?.vy, empty9BedRate: s.empty9Bed?.slopeV,
    mixedY: s.mixedBed?.y, mixedSlope: s.mixedBed?.slope,
    mixedV: s.mixedBed?.vy, mixedRate: s.mixedBed?.slopeV,
    bedY: s.dockBed?.y, bedSlope: s.dockBed?.slope,
    bedV: s.dockBed?.vy, bedRate: s.dockBed?.slopeV,
    wet0: s.wheels[0].wet, wet1: s.wheels[1].wet, wet2: s.wheels[2].wet, wet3: s.wheels[3].wet,
    line: p && Number.isFinite(p.margin) ? { x: p.x, z: p.z, margin: p.margin } : null,
    support: s.pickup?.state || 'none',
    lost: s.pickup?.state === 'released' && s.clock - s.pickup.time <= DT * 1.5,
    lift: s.liftTime > 0.025,
    tip: s.tip,
    jawCommand: s.jaws?.sequence,
    leftTip: s.flex.left.tip,
    rightTip: s.flex.right.tip,
    height: s.h,
    slack: s.slack,
    flow: s.liftFlow,
    stroke: s.gripStroke,
    takeup: s.gripTakeup,
    progress: s.stageProgress,
    pedal: s.deadmanTicks,
    steer: s.steer,
    steerHold: s.steerHold,
    steerRise: s.steerRise,
    steerCross: s.steerCross,
    travelFine:s.travelFine, travelFineFilter:s.travelFineFilter,
    liftFine:s.liftFine, liftFineFilter:s.liftFineFilter,
    driveRpmSMA: s.driveRpmSMA,
    rpmCursor: s.rpmCursor,
    speed: s.speed,
    tractionRef: s.tractionRef, groundSpeed: s.groundSpeed,
    coastLeft: s.wheels[0].coastHandle, coastRight: s.wheels[1].coastHandle,
    coastRear: s.wheels[3].coastHandle,
    turnCap: s.turnCap, turnFrom: s.turnFrom, turnTarget: s.turnTarget, turnTime: s.turnTime,
    mass: s.mass.mass,
    x: s.o.x,
    z: s.o.z,
  }
}

export function summarize(points) {
  let closest = null,
    crossing = null,
    lift = null,
    lean = null
  let slip = null,
    loss = null
  const path = []
  for (let i = 0; i < points.length; i++) {
    const p = points[i],
      t = (i + 1) * DT
    if (slip === null && p.support === 'slipping') slip = t
    if (loss === null && p.lost) loss = t
    if (p.tip) {
      lean = t
      break
    }
    if (lift === null && p.lift) lift = t
    if (p.line && (!closest || p.line.margin < closest.margin)) closest = p.line
    if (!crossing && p.line?.margin < 0) crossing = { t, edge: edgeIndex(p.line, p.polygon) }
    if (Math.floor((i+1)*20/stepsAhead) !== Math.floor(i*20/stepsAhead)) path.push(p.line)
  }
  // A projection past the truck's own high-lean cutoff is not meaningful.
  const line = lean === null ? points.at(-1).line : null
  return { line, path, closest, crossing, lift, lean, slip, loss }
}

export function agrees(expected, s) {
  return (
      expected.chepBedY === s.chepBed?.y && expected.chepBedSlope === s.chepBed?.slope &&
      expected.chepBedV === s.chepBed?.vy && expected.chepBedRate === s.chepBed?.slopeV &&
      expected.empty7BedY === s.empty7Bed?.y && expected.empty7BedSlope === s.empty7Bed?.slope &&
      expected.empty7BedV === s.empty7Bed?.vy && expected.empty7BedRate === s.empty7Bed?.slopeV &&
      expected.empty9BedY === s.empty9Bed?.y && expected.empty9BedSlope === s.empty9Bed?.slope &&
      expected.empty9BedV === s.empty9Bed?.vy && expected.empty9BedRate === s.empty9Bed?.slopeV &&
      expected.mixedY === s.mixedBed?.y && expected.mixedSlope === s.mixedBed?.slope &&
      expected.mixedV === s.mixedBed?.vy && expected.mixedRate === s.mixedBed?.slopeV &&
      expected.bedY === s.dockBed?.y && expected.bedSlope === s.dockBed?.slope &&
      expected.bedV === s.dockBed?.vy && expected.bedRate === s.dockBed?.slopeV &&
      expected.support === (s.pickup?.state || 'none') &&
      expected.wet0 === s.wheels[0].wet && expected.wet1 === s.wheels[1].wet &&
      expected.wet2 === s.wheels[2].wet && expected.wet3 === s.wheels[3].wet &&
      expected.x === s.o.x &&
      expected.z === s.o.z &&
      expected.height === s.h &&
      expected.slack === s.slack &&
      expected.flow === s.liftFlow &&
      expected.stroke === s.gripStroke &&
      expected.takeup === s.gripTakeup &&
      expected.progress === s.stageProgress &&
      expected.pedal === s.deadmanTicks &&
      expected.jawCommand === s.jaws?.sequence &&
      expected.leftTip === s.flex.left.tip &&
      expected.rightTip === s.flex.right.tip &&
      expected.steer === s.steer &&
      expected.steerHold === s.steerHold &&
      expected.steerRise === s.steerRise &&
      expected.steerCross === s.steerCross &&
      expected.travelFine === s.travelFine && expected.travelFineFilter === s.travelFineFilter &&
      expected.liftFine === s.liftFine && expected.liftFineFilter === s.liftFineFilter &&
      expected.driveRpmSMA === s.driveRpmSMA &&
      expected.rpmCursor === s.rpmCursor &&
      expected.speed === s.speed &&
      expected.tractionRef === s.tractionRef && expected.groundSpeed === s.groundSpeed &&
      expected.coastLeft === s.wheels[0].coastHandle && expected.coastRight === s.wheels[1].coastHandle &&
      expected.coastRear === s.wheels[3].coastHandle &&
      expected.turnCap === s.turnCap && expected.turnFrom === s.turnFrom &&
      expected.turnTarget === s.turnTarget && expected.turnTime === s.turnTime &&
      expected.mass === s.mass.mass
  )
}

// The local and background paths advance with the very same tick function.
export function extend(p, input) {
  // The disc delivers increments, not a rate. A held disc stays put.
  // A released mouse tap supplies only its remaining hydraulic pulse.
  const u = { ...input, keyParts: null, encoder: input.encoder ? [] : null }
  for (let i = p.queue.length; i < p.lookahead; i++) {
    if (u.level) u.tilt = levelTilt(p.future)
    if (u.liftTicks != null && i >= u.liftTicks) u.lift = 0
    p.future.step(u)
    p.queue.push(point(p.future))
  }
}

export class Predictor {
  constructor(lookahead = stepsAhead) {
    this.lookahead = lookahead
    this.reset()
  }
  reset() {
    this.source = this.future = this.last = this.result = null
    this.queue = []
  }
  read(s, input = {}) {
    if (s.tip) {
      this.reset()
      return null
    }
    const delta = Math.round((s.clock - this.time) / DT)
    const same =
      this.source === s &&
      s.recoveries === this.recoveries &&
      this.future.cfg.dockJoints === s.cfg.dockJoints &&
      this.future.cfg.suspension === s.cfg.suspension &&
      this.future.cfg.trailerHeight === s.cfg.trailerHeight &&
      this.future.cfg.snow === s.cfg.snow &&
      this.future.cfg.mu === s.cfg.mu &&
      this.future.cfg.assist === s.cfg.assist &&
      this.future.cfg.acceleration === s.cfg.acceleration &&
      this.future.cfg.coast === s.cfg.coast &&
      this.future.cfg.deadman === s.cfg.deadman &&
      this.future.cfg.deadmanDelay === s.cfg.deadmanDelay &&
      this.future.cfg.forkMu === s.cfg.forkMu &&
      this.future.cfg.turnAngle1 === s.cfg.turnAngle1 && this.future.cfg.turnSpeed1 === s.cfg.turnSpeed1 &&
      this.future.cfg.turnAngle2 === s.cfg.turnAngle2 && this.future.cfg.turnSpeed2 === s.cfg.turnSpeed2 &&
      this.future.cfg.turnAngle3 === s.cfg.turnAngle3 && this.future.cfg.turnSpeed3 === s.cfg.turnSpeed3 &&
      this.future.cfg.limits === s.cfg.limits
    const expected = this.queue[delta - 1]
    if (same && !delta && this.last === input) return this.result
    const reuse =
      same &&
      delta > 0 &&
      delta <= this.lookahead &&
      matches(this.last, input, delta) &&
      agrees(expected, s)
    if (reuse) this.queue.splice(0, delta)
    else {
      this.future = branch(s)
      this.queue = []
    }
    this.source = s
    this.recoveries = s.recoveries
    this.time = s.clock
    this.last = input
    extend(this, input)
    this.result = summarize(this.queue)
    return this.result
  }
}

// Vertical spread of the floor directly under the wheel groups. This is
// a surface cue, distinct from body roll and intentional fork tilt.
function floorSpread(s) {
  let low = Infinity,
    high = -Infinity
  for (const w of s.wheels) {
    const p = s.world(new Vector3(w.x, 0, w.z))
    const h = floorHeight(s, p.x, p.z)
    low = Math.min(low, h)
    high = Math.max(high, h)
  }
  return high - low
}
export function assess(s, preview) {
  const actual = s.line
  const over = Math.max(s.pickup?.box?.p.mass || 0, payloadKg(s)) > (s.spec||T).cap + 1e-6
  const spread = s.tip ? 0 : floorSpread(s)
  const lift = s.liftTime > 0.025
  const nowOut = actual?.margin < 0
  let level = '',
    title = '',
    detail = '',
    edge = -1,
    ahead = false
  const direction = (index) => sides[index] + ' edge'
  if (s.tip) {
    level = 'red'
    title = s.fallen ? 'Overturn' : 'High lean'
    detail = 'Controls off'
  } else if (nowOut || lift) {
    level = 'red'
    edge = nowOut ? edgeIndex(actual, s.corners) : -1
    title = nowOut ? direction(edge) : 'Wheel lift'
    detail = nowOut ? (lift ? 'Outside · wheel lift' : 'Load line outside') : 'Contact lost'
  } else if (preview?.crossing || preview?.lift || preview?.lean) {
    level = 'red'
    ahead = true
    const t = Math.min(preview.crossing?.t ?? Infinity, preview.lift ?? Infinity, preview.lean ?? Infinity)
    if (t === preview.crossing?.t) {
      edge = preview.crossing.edge
      title = direction(edge)
    } else title = t === preview.lift ? 'Wheel lift' : 'High lean'
    detail = (edge >= 0 ? 'Crossing in ' : 'In ') + Math.max(0.01, t).toFixed(2) + ' s'
  } else if (s.pickup?.state === 'released' && s.clock - s.pickup.time < 1.2) {
    level = 'red'
    title = 'Lost support'
    detail = 'Load left the forks'
  } else if (preview?.loss) {
    level = 'red'
    ahead = true
    title = 'Loss of support'
    detail = 'In ' + preview.loss.toFixed(2) + ' s'
  } else if (over) {
    level = 'red'
    title = 'Heavy load'
    detail = 'Above ' + (s.spec||T).cap.toLocaleString('en-CA') + ' kg reference'
  } else if (s.pickup?.state === 'slipping' || preview?.slip) {
    level = 'amber'
    ahead = s.pickup?.state !== 'slipping'
    title = 'Pallet moving'
    detail = ahead ? 'In ' + preview.slip.toFixed(2) + ' s' : 'Relative to forks'
  } else if (actual?.margin < 0.1 || preview?.closest?.margin < 0.1) {
    const live = actual?.margin < 0.1
    ahead = !live
    const p = live ? actual : preview.closest
    edge = edgeIndex(p, s.corners)
    level = 'amber'
    title = direction(edge)
    detail = Math.round(1000 * p.margin) + ' mm ' + (live ? 'now' : 'ahead')
  } else if (spread >= 0.015) {
    level = 'amber'
    title = 'Uneven floor'
    detail = Math.round(spread * 1000) + ' mm across wheels'
  }
  return { level, title, detail, edge, over, spread, ahead }
}
