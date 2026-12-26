import { stepCases } from './caseMotion.js'
import { manualGuidance, readGuide, guided, steerOnWire, wireLimit } from './wireGuidance.js'
import { runnerContact } from './pickerClamp.js'
import { bayPose, localBays } from './bayLayout.js'
import { configurePicker, startPicker, pickerSpeed, pickerInputs, updateGrippers } from './picker.js'
import { pickerPivot } from './inertia.js'
import { nearFragments,fragmentRows,advanceFragments } from './fragment.js'
import { separateBlades } from './separation.js'
import { seedCrack } from './plastic.js'
import { crackPreset } from './fracturePreset.js'
import {trimPatches,truckParked,parkedRows,wakeParkStock,bindParked,advanceParked} from './parkedDynamics.js'
import {bladeRows, bladeSpeed, finishBlades} from './bladeContact.js'
import {initPush, truckCart, pushContacts, advancePush} from './pushback.js'
import { configureTurnBands, resetTurnLimit, stepTurnLimit, governGroundSpeed } from './dockSpeed.js'
import { resetDriveRpm, sampleDriveRpm, keySteeringRate, baseRate } from './steeringRate.js'
import { resetFine, updateFine, liftScale } from './fineControl.js'
import { keyboardStep, resetSteeringRamp } from './steeringKeys.js'
import { configureDocks, configureTrailer, vans, inboundFreight, laneZ, van } from './shipment.js'
import { createBed } from './suspension.js'
import { floorHeight, floorTerrain, floorVelocity, wheelTerrain, joint, bedAt } from './dockSurface.js'
import { stepDocks } from './dockStep.js'
import { trailerWorld } from './trailerWorld.js'
import { halfDepth, halfWidth, insertionHalf } from './palletDims.js'
import { roadGrip, advanceWet } from './snow.js'
import { gripFlow } from './pressure.js'
import { drumFeet } from './drum.js'
import { newPack, preparePack, availableLift, hydraulicDraw, limitDrive, stepPack } from './battery.js'
import { resetScale, stepScale, vertical } from './loadScale.js'
import { stepTank } from './liquid.js'
import { clampHandling, initialJaws, supportedDrum } from './clamp.js'
import { configure, testFreight, rackFreight, receiving, tools, drumReach, types } from './freight.js'
import { forkLength } from './sleeves.js'
import { resetContactSound, incoming, landed, jointSound } from './acoustics.js'
import { resetMast, stepSway, stageSpeed, finishStage, mastExtension } from './mast.js'
import { overheadBottom } from './overhead.js'
import { resetHoist, metered, resistTilt, seatGoal, guideRows, slide, settleGuide } from './hoist.js'
import { free, stable, supports, results, tryStick, carried } from './bearing.js'
import { ForkFlex, drop, pocketBase, bladeEnd, plasticDrop } from './flex.js'
import { CoastMeter, coastForces, returnRate, validCoast, stoppedSpeed, travelDemand } from './coast.js'
import { clearPose, remember } from './recovery.js'
import { limitTraction, sampleTraction } from './reachTraction.js'
import { buildWheels, swivel, dockDriveAngle, spinSpeed, finishWheel, setDriveBrake } from './wheels.js'
import { Vector3 as V, Quaternion, Matrix3, Euler } from 'three'
import {
  specFor, cornersFor,
  def,
  validTillerRatio,
  G,
  DEG,
  DT,
  move,
  clamp,
  corners,

  positions,
  depot,
  hoistRate,
  payloadKg,
  palletPocket,
  steerDelay,
} from './spec.js'
import { carriageVelocity, mastOmega, dockPivot, massProps, rotateTensor, up, right, forward, face, loadBase, loadRot, forkRot } from './inertia.js'
import { prepareStacks, finishStacks, solvePair, truckStock, stockContacts, syncBedCargo, wake } from './stock.js'
import {
  nearby,
  truckBoxes,
  legOverlap,
  hullsClearOfFloor,
  broad,
  manifold,
  intrudes,
  overlap,
  floorPoints, floorCeiling,
  inPocket, chepPocket,
  stockShapes,
  palletBox,
  poseStock,
  seating,
} from './geometry.js'
const grav = new V(0, -G, 0)
const mm = (value) => Math.round(1000 * value)
const cross = (a, b) => new V().crossVectors(a, b)
const yawQ = (a) => new Quaternion().setFromAxisAngle(up, a)
const contactOffset = -0.003
const handleRate = 2.5 // full travel fractions per second
// On a flat spawn, solve for tyre deflections which balance weight and
// both static moments. This avoids dropping the raised assembly onto its
// tyres when comparing different mast heights. A lightly loaded support
// may leave the plane, in which case the unilateral solver takes over.
function restPose(s) {
  let a = 0,
    b = 0,
    c = 0,
    d = 0,
    e = 0,
    f = 0
  s.corners.forEach(([x, z], i) => {
    const k = s.wheels[i].k
    a += k
    b += k * x
    c += k * z
    d += k * x * x
    e += k * x * z
    f += k * z * z
  })
  const inv = new Matrix3().set(a, b, c, b, d, e, c, e, f).invert()
  const base = s.q.clone()
  let p = s.mass.c
  for (let i = 0; i < 5; i++) {
    const r = new V(1, p.x, p.z).multiplyScalar(s.mass.mass * G).applyMatrix3(inv)
    s.o.y = -contactOffset - r.x
    s.q.copy(base).multiply(new Quaternion().setFromEuler(new Euler(r.z, 0, -r.y)))
    p = project(s.mass.c, grav.clone().applyQuaternion(s.q.clone().invert()), s.corners)
  }
}
const damper = (x, t, rate) => x + (t - x) * (1 - Math.exp(-rate * DT))
export function supportDistance(x, z, i, polygon = corners) {
  const [a, b] = polygon[i],
    [c, e] = polygon[(i + 1) % 4]
  if (c === a && e === b) return Infinity
  return ((c - a) * (z - b) - (e - b) * (x - a)) / Math.hypot(c - a, e - b)
}
export function signedMargin(x, z, polygon = corners) {
  let d = Infinity
  for (let i = 0; i < 4; i++) d = Math.min(d, supportDistance(x, z, i, polygon))
  return d
}
export function levelTilt(s) {
  if (Math.abs(s.tilt) < 0.011 && Math.abs(s.act.tilt) < 0.17) {
    s.tilt = 0
    return 0
  }
  return -Math.sign(s.tilt) * Math.min(1, Math.abs(s.tilt) * 2, Math.sqrt(40 * Math.abs(s.tilt)) / 3.9)
}
// Project a world-space line through current COM onto the chassis plane.
function project(c, dir, polygon) {
  if (dir.y > -0.05) return null
  const v = c.clone().addScaledVector(dir, -c.y / dir.y)
  v.margin = signedMargin(v.x, v.z, polygon)
  return v
}
const overheadNames = {pipe:'Pipe', rafter:'Rafter', ceiling:'Ceiling', light:'Ceiling light'}

// A high starting pose must also be reachable from below. The narrow guard
// could otherwise start entirely above a pipe. Sweep the high hulls up from
// clear air at the actual spawn, then refine the first stop to < 0.1 mm.
function fitInitialLift(s) {
  if (!s.picker || s.o.y + s.h + Math.max(2.16, s.load?.height || 0) < overheadBottom - .01) return
  const overhead = nearby(s).filter(b => b.overhead)
  if (!overhead.length) return
  const requested = s.h
  const blocked = height => {
    s.h = height
    return truckBoxes(s, true).some(a => a.o.y + a.b >= overheadBottom - .01 &&
      overhead.some(b => overlap(a,b,.008)))
  }
  let clear = overheadBottom - s.o.y - Math.max(2.16, s.load?.height || 0) - .01
  while (clear < requested) {
    let high = Math.min(clear + .04, requested)
    if (!blocked(high)) { clear = high; continue }
    while (high - clear > .0001) {
      const mid = (clear + high) / 2
      if (blocked(mid)) high = mid
      else clear = mid
    }
    s.h = clear
    resetMast(s)
    s.note('Initial height adjusted for overhead clearance')
    return
  }
}

// Full travel lever, low forks. Rates in m/s² at the current path-speed
// reference in m/s. These are simulator profiles, see qa/acceleration.md.
function travelRamp(s, speed) {
  const load = payloadKg(s) + s.toolKg
  const scale = s.cfg.acceleration === 'soft' ? .8 : 1
  if (s.dock) {
    const fraction = clamp(load / s.spec.cap, 0, 1)
    return scale * (.575 - .018 * fraction - .10 * (speed / s.spec.travelMax) ** 2)
  }
  // Approximate the 7500 AC/AC acceleration trace at 1,134 kg. Use
  // a little more response empty and roll off later at the higher cap.
  const v = speed * (load > 680 ? 1 : 12.1 / 12.9)
  const gain = 1 + .15 * (1 - clamp(load / 1134, 0, 1.8))
  return scale * gain * Math.max(.18, 1.055 - .18 * v - .036 * v * v)
}

export class Sim {
  constructor(conf = {}) {
    const draft = { ...def, ...conf }
    configurePicker(draft,conf)
    const trailer = draft.spawn === 'trailer'
    const cfg = this.cfg = configure(trailer ? configureTrailer(draft) : configureDocks(draft))
    this.spec = specFor(cfg)
    this.corners = cornersFor(cfg)
    this.picker = cfg.truck === '5500'
    this.dock = cfg.truck === '4250'
    if (this.dock) {
      const t = this.spec
      configureTurnBands(cfg)
      cfg.extension = 0
      cfg.height = clamp(cfg.height, t.minLift, t.lift)
      cfg.tilt = clamp(cfg.tilt, t.tiltDown, t.tiltUp)
      cfg.carriage = t.carriage
      if (!(cfg.battery >= t.batteryMin && cfg.battery <= t.batteryMax)) cfg.battery = t.battery
    }
    if (cfg.spawn!=='order' && !trailer && cfg.kind !== 'ibc') {
      if (conf.mass == null) cfg.mass = types[cfg.kind].kg
      if (conf.cargoY == null) cfg.cargoY = types[cfg.kind].y
    }
    this.toolKg = tools[cfg.attachment].extra
    this.pack = newPack(cfg)
    this.jaws = cfg.attachment === 'clamp' ? initialJaws(cfg.drumSide) : null
    this.stackBox = null
    this.stackKg = 0
    if (!validTillerRatio(cfg.tillerRatio, this.spec)) cfg.tillerRatio = this.spec.tillerRatio
    if (this.picker || !['soft', 'medium', 'hard'].includes(cfg.acceleration)) cfg.acceleration = def.acceleration
    if (!validCoast(cfg.coast)) cfg.coast = def.coast
    if (!['standard', 'immediate'].includes(cfg.deadman)) cfg.deadman = def.deadman
    if (!Number.isFinite(cfg.deadmanDelay) || cfg.deadmanDelay < 0 || cfg.deadmanDelay > 60)
      cfg.deadmanDelay = def.deadmanDelay
    this.coastMeter = new CoastMeter()
    // The 4250 option lets the operator leave D-01 in line with the
    // reach truck in bay 01 for a rear lift. All spares keep their bays.
    // Optional staging position for comparing the open receiving bays.
    const atDoor = this.dock && cfg.spawn==='dock' && vans.find(v=>v.door===cfg.dockDoor)
    const loc = atDoor ? [positions.dock[0],atDoor.centre,positions.dock[2]] : cfg.spawn==='order' ? [15.878,-11.286,-Math.PI/2] : this.dock && cfg.spawn === 'endLift'
      ? bayPose(localBays[0].x,11.5) : positions[cfg.spawn]
    const manifests = vans.map(v=>inboundFreight(cfg,v))
    for (const [i,v] of vans.entries()) this[v.bedKey] = createBed(cfg,v,manifests[i])
    // Keep the picker's open-floor exercise clear for a full-height lift.
    const startX = this.picker && cfg.spawn === 'open' ? 0 : loc[0]
    this.o = new V(startX, floorHeight(this, startX, loc[1]), loc[1])
    if (trailer) this.o.z = laneZ(cfg.lane === 'right')
    if (this.picker && cfg.spawn === 'rack') this.o.z -= .039
    if (this.dock && cfg.spawn === 'rack') this.o.z -= 0.063
    this.q = yawQ(loc[2])
    this.v = new V()
    this.L = new V()
    this.omega = new V()

    this.h = cfg.height
    this.reach = cfg.extension
    this.shift = cfg.shift
    this.tilt = cfg.tilt
    this.steer = 0
    resetSteeringRamp(this)
    this.discAngle = 0
    this.lockCount = 0
    this.centring = false
    this.handle = 0
    resetFine(this)
    this.tractionRef = null
    resetHoist(this)
    resetContactSound(this)
    this.powerLoss = this.lowerOnly = this.pack.depleted
    if(this.picker)this.guidance=manualGuidance()
    this.deadmanTime = this.deadmanTicks = 0
    this.act = { h: 0, reach: 0, shift: 0, tilt: 0 }
    this.clock = 0
    this.tip = false
    this.fallen = false
    this.events = []
    this.fragments = []
    this.spills = []
    this.lastImpact = -1
    this.legLeftN = this.legRightN = this.legImpactSpeed = this.legHitCount = 0
    this.lastLegTouch = -Infinity
    this.cutoffAt = null
    this.firstLift = null
    this.liftTime = 0
    this.load = cfg.mass > 0 && cfg.attachment !== 'clamp' ? testFreight(cfg) : null
    this.pickup = null
    this.freeUntil = -Infinity
    this.holdTime = 0
    this.demand = new V()
    this.lastDeckVelocity = null
    this.supportedKg = 0
    this.focusBox = null
    this.carrying = false
    this.hAccel = 0
    this.stock = depot.pallets.map((p, i) => palletBox(rackFreight(p, i)))
    if(this.picker)startPicker(this)
    initPush(this)
    this.fixed = trailerWorld(...vans.map(v=>this[v.bedKey]))
    for (const items of manifests.reverse()) for (const p of items) this.stock.push(palletBox(p))
    this.revision = 0
    this.motion = 0
    this.awake = new Set()
    for (const v of vans) syncBedCargo(this, undefined, this[v.bedKey])
    this.pushAt = -Infinity
    this.pushText = ''
    this.pushN = this.pushSpeed = this.pushMass = 0
    if (cfg.spawn === 'push') {
      for (let i = 0; i < 2; i++) {
        this.stock.push(
          palletBox({
            kind: 'cartons',
            uid: 'push-' + i,
            id: 1001 + i,
            mass: cfg.targetMass,
            depth: 0.6,
            cargoY: 0.6,
            lateral: 0,
            x: this.o.x,
            y: 0,
            z: this.o.z - 3.95 - i * 1.95,
            yaw: 0,
          }),
        )
      }
    }
    if (cfg.spawn === 'mixed' || cfg.spawn === 'drum') {
      for (const p of receiving(this.o, cfg.spawn === 'drum', cfg.delivery)) this.stock.push(palletBox(p))
      if (cfg.spawn === 'drum') {
        const bottom = { ...testFreight(cfg), x: this.o.x, y: 0, z: this.o.z - this.spec.head - drumReach }
        const drum = palletBox(bottom)
        this.stock.push(drum)
        if (cfg.drumSide) {
          // Start with the empty pads together, clear of the drum ends.
          // Leave a short run-up, with no initial speed or spin.
          drum.q.setFromAxisAngle(new V(0, 0, 1), -Math.PI / 2)
          const a = wake(this, drum)
          a.com.set(this.o.x, drum.l[0], bottom.z - 0.65 - drum.l[0])
          poseStock(drum)
        }
        if (cfg.drumStack) {
          this.stock.push(
            palletBox({ ...bottom, id: 1001, uid: 'lot-1001', mass: cfg.drumTopMass, y: bottom.height }),
          )
        }
      }
    }
    if (cfg.spawn === 'pick') {
      this.stock.push(
        palletBox({
          ...testFreight(cfg),
          mass: cfg.mass || 900,
          x: this.o.x,
          y: 0,
          z: this.o.z - (this.picker ? 3.363 : this.dock ? 3.339 : 2.825) - (forkLength(cfg) - this.spec.forkLength),
          yaw: 0,
        }),
      )
      const test = Number.isFinite(cfg.testInsertion)
      if (test) {
        const b = this.stock.at(-1).p
        const side = cfg.testSide === 'left' ? -1 : cfg.testSide === 'right' ? 1 : 0
        b.x = this.o.x + side * 2 * this.spec.forkOffset
        b.z =
          this.o.z -
          (this.spec.head +
            this.spec.reach +
            forkLength(cfg) +
            0.6 -
            clamp(cfg.testInsertion, 0, Math.min(1.2, forkLength(cfg))))
        this.focusBox = this.stock[this.stock.length - 1] = palletBox(b)
      }
      this.load = null
      this.h = test ? 0.12 : 0.092
      this.reach = test ? this.spec.reach : 0
      this.shift = 0
      this.tilt = 0
    }
    resetMast(this)
    this.bearingShare = 0
    this.flex = new ForkFlex(this.load, this.tilt, cfg.attachment, this.dock, this.picker, cfg)
    if(this.picker)updateGrippers(this,true)
    if (crackPreset(cfg)) seedCrack(this.flex.right,cfg.crackMM)
    // A low custom start with full extension and negative tilt can
    // still put the rear runner over a leg as the heel swings aft.
    // Lift only at spawn. During play, a runner is free to land and roll.
    const overlapY = legOverlap(this)
    if (overlapY > 0) {
      this.h += overlapY + 0.002
      this.note('Initial height adjusted for baseleg clearance')
    }
    fitInitialLift(this)
    this.mass = massProps(this)
    if (this.load) carried(this)
    this.wheels = buildWheels(cfg)
    resetDriveRpm(this)
    restPose(this)
    // Setup may request a low heel with negative tilt. Start at contact
    // without injecting the initial intersection as an impact.
    if (!this.load && this.h < 0.14) {
      let correction = 0
      for (const b of truckBoxes(this))
        if (b.kind === 'fork') {
          for (const pt of floorPoints(b, this))
            correction = Math.max(correction, floorHeight(this, pt.x, pt.z) - pt.y)
        }
      if (correction > 0) {
        const axis = up.clone()
        if (this.dock) axis.applyQuaternion(forkRot(this))
        this.slack = correction / axis.applyQuaternion(this.q).y
        this.h += this.slack
        this.mass = massProps(this)
      }
    }
    this.com = this.world(this.mass.c)
    this.groundSpeed = 0
    this.accel = new V()
    this.lastV = new V()
    this.bodyV = new V()
    this.speed = 0
    this.limit = this.picker ? pickerSpeed(this) : this.dock ? resetTurnLimit(this) : 0
    this.contact = ''
    this.near = null
    this.hint = ''
    this.minMargin = Infinity
    this.impacts = 0
    this.peak = 0
    this.trail = []
    this.trailTime = -1
    this.recoveries = 0
    resetScale(this)
    this.measure()
    remember(this)
  }
  recover() {
    const p = clearPose(this, restPose)
    if (!p) return false
    for (const k of ['h', 'reach', 'shift', 'tilt', 'mass', 'o', 'q', 'flex']) this[k] = p[k]
    for (const v of [this.v, this.omega, this.L, this.lastV, this.accel, this.bodyV]) v.set(0, 0, 0)
    for (const k in this.act) this.act[k] = 0
    resetHoist(this)
    resetContactSound(this)
    this.powerLoss = this.lowerOnly = this.pack.depleted
    if(this.picker)this.guidance=manualGuidance()
    this.deadmanTime = this.deadmanTicks = 0
    resetMast(this)
    this.contact = this.hint = ''
    this.legLeftN = this.legRightN = 0
    this.lastLegTouch = -Infinity
    this.near = null
    this.pushAt = -Infinity
    this.pushN = this.pushSpeed = this.pushMass = 0
    this.tip = this.fallen = this.centring = false
    this.firstLift = this.cutoffAt = null
    this.tractionRef = null
    resetSteeringRamp(this)
    resetFine(this)
    this.liftTime = this.handle = this.steer = this.discAngle = this.speed = this.groundSpeed = this.peak = 0
    this.corners = cornersFor(this.cfg)
    const oldWheels = this.wheels
    this.wheels = buildWheels(this.cfg)
    resetDriveRpm(this)
    this.wheels.forEach((w, i) => { w.wet = oldWheels[i].wet })
    this.com = this.world(this.mass.c)
    resetScale(this)
    this.limit = this.picker ? pickerSpeed(this) : this.dock ? resetTurnLimit(this) : (payloadKg(this) + this.toolKg > 680 ? 12.1 : 12.9) / 3.6
    if (this.dock && this.cfg.limits && this.h > .6)
      this.limit = Math.min(this.limit, (this.h > this.spec.collapsed ? 2.9 : 5.6) / 3.6)
    for (const w of this.wheels) {
      if(w.inactive)continue
      const pt = this.world(new V(w.x, contactOffset, w.z))
      w.gap = pt.y - wheelTerrain(this,pt.x,pt.z,new V(),w.radius)
      finishWheel(w, Math.max(0, -w.gap * w.k) * DT, 0)
    }
    this.measure()
    this.trail = []
    this.trailTime = -1
    remember(this)
    this.coastMeter = new CoastMeter()
    this.bearingShare = 0
    if (this.pickup?.box) this.pickup.box.supported = false
    this.pickup = this.focusBox = null
    this.holdTime = this.hAccel = this.supportedKg = 0
    this.freeUntil = -Infinity
    this.carrying = false
    this.unseat = false
    this.demand.set(0, 0, 0)
    this.lastDeckVelocity = null
    if (this.load) this.load.settle = null
    if (this.load) carried(this)
    this.measure()
    this.pack.lastSteer = 0
    this.recoveries++
    this.note('Truck recovered')
    return true
  }
  world(local) {
    return local.clone().applyQuaternion(this.q).add(this.o)
  }
  local(world) {
    return world.clone().sub(this.o).applyQuaternion(this.q.clone().invert())
  }
  yaw() {
    const f = forward.clone().applyQuaternion(this.q)
    return Math.atan2(-f.x, -f.z)
  }
  note(msg) {
    this.events.push({ t: this.clock, msg })
    if (this.events.length > 60) this.events.shift()
  }
  // Clearance under the lowest corner of a carried pallet, measured
  // against the floor at each corner or the absolute height of a shelf.
  supportGap(y, straight = false, absolute = false) {
    const p = this.load,
      q = this.q.clone().multiply(forkRot(this))
    const origin = straight ? new V(p.dx || 0, -palletPocket, -insertionHalf(p) - (p.dz || 0)) : pocketBase(this.flex)
    const base = this.world(face(this))
    const height = origin.applyQuaternion(q).y + base.y - y
    if (!straight) q.multiply(this.flex.deck)
    if (this.dockBed && !absolute && base.x < joint.hinge+3 && y===0) {
      base.add(origin)
      const side = right.clone().applyQuaternion(q).multiplyScalar(halfWidth(p))
      const along = forward.clone().applyQuaternion(q).multiplyScalar(halfDepth(p))
      let gap = Infinity
      for (let i=-1; i<=1; i+=2) for (let j=-1; j<=1; j+=2) {
        const x = base.x + i*side.x + j*along.x
        const z = base.z + i*side.z + j*along.z
        gap = Math.min(gap,base.y+i*side.y+j*along.y-floorHeight(this,x,z))
      }
      return gap
    }
    return (
      height -
      halfWidth(p) * Math.abs(right.clone().applyQuaternion(q).y) -
      halfDepth(p) * Math.abs(forward.clone().applyQuaternion(q).y)
    )
  }
  supportObstructed(b) {
    const boxes = truckBoxes(this)
    const hull = boxes.at(-1)
    return (
      legOverlap(this, 0.018) > 0 ||
      nearby(this).some((o) => o !== b && !!overlap(hull, o, 0.004))
    )
  }
  handling(things, u) {
    this.hint = ''
    this.near = null
    if (this.cfg.attachment === 'clamp') return clampHandling(this, things, u, free)
    if (this.load) {
      // Switch from static friction to independent rigid bodies BEFORE
      // touch-down or a loss of static equilibrium. No pocket depth switch.
      const gap = this.h > 0.65 && this.angle < 3 && !things.length ? Infinity : this.supportGap(0)
      let landing = gap < 0.014 && (this.act.h < 0 || u.lift < 0 || gap < 0.004)
      // Release the condensed static solution one sweep before the leg.
      // The deck retains its pose and velocity and the two blade springs
      // and the obstructed runner then support it independently.
      landing ||= legOverlap(this, 0.014) > 0
      if (!landing && (this.act.h < 0 || u.lift < 0 || this.act.reach || this.act.shift || this.act.tilt)) {
        // Let a stack receive the load directly, just like a shelf. A
        // horizontal push against the side of a pallet is a different case.
        const bottom = this.dockBed ? this.supportGap(0,false,true) : gap
        if (things.some((b) => (b.kind === 'shelf' || b.p) && Math.abs(b.o.y + b.b - bottom) < 0.04)) {
          const hull = truckBoxes(this).at(-1)
          landing = things.some((b) => {
            if (!(b.kind === 'shelf' || b.p)) return false
            const hit = overlap(hull, b, 0.012)
            return hit && (b.kind === 'shelf' || hit.n.y > 0.6)
          })
        }
      }
      if (this.tip || !stable(this, this.load) || landing || this.unseat) {
        this.unseat = false
        free(this, things)
      } else {
        if (this.h < 0.3 || things.some((t) => t.kind === 'shelf' && Math.abs(t.o.y + t.b - gap) < 0.14)) {
          const seat = seating(this)
          if (seat && !this.load?.cases) this.hint = 'Lower to set on ' + (seat.rack ? 'rack' : 'floor')
        }
        return
      }
    }
    if (this.tip) return
    for (const b of things) {
      if (!b.p || b.p.kind === 'drum' || b.e[1].y < 0.8) continue
      const r = b.p.kind === 'chep' ? chepPocket(this,b) : inPocket(this, b.p)
      if (!r) continue
      if (
        r.dz > this.flex.length + 0.283 ||
        r.dz < -0.16 ||
        Math.abs(r.dx) > 0.85 ||
        r.top < -0.35 ||
        r.top > 0.42
      )
        continue
      if (
        this.cfg.testSide &&
        b === this.focusBox &&
        !this.pickup &&
        Math.abs(r.top - 0.12) < 0.012 &&
        this.h < 0.13 &&
        !this.act.h
      ) {
        this.hint = 'Hold Shift + ↑ to lift slowly'
      } else if (r.ok && r.dz < this.flex.length) {
        this.near = b
        this.hint = 'Insertion · ' + mm(r.insertion) + ' mm'
      } else if (!this.pickup?.box)
        this.hint =
          r.top > 0.148
            ? 'Above pocket'
            : r.dz < this.flex.length
              ? 'Check tine clearance'
              : 'Align with pallet pockets'
      return
    }
  }
  // Encoder increments are consumed in order. Never derive steering
  // from the absolute spinner angle, even when crossing +/- pi.
  turnDisc(delta, steeringStep) {
    const old = this.steer
    const limit = this.spec.steerLimit
    const next = old + (steeringStep ?? delta / this.cfg.tillerRatio)
    this.steer = Math.abs(next) >= limit - 1e-12
      ? Math.sign(next) * limit : clamp(next, -limit, limit)
    const arrived = Math.abs(this.steer) === limit && old !== this.steer
    if (arrived) this.lockCount++
    if (this.dock) {
      // The 4250's crank hits a physical stop with its rear swivel.
      // Discard overtravel on every input, even within an encoder batch.
      this.discAngle = this.steer * this.cfg.tillerRatio
    } else {
      // The 7500 and 5500 can free-spin at lock. The axle stays at
      // the stop until the first reverse increment, regardless of how
      // far the disc has spun. Preserve all direct spinner movement.
      this.discAngle += arrived && steeringStep !== undefined
        ? (this.steer - old) * this.cfg.tillerRatio : delta
    }
  }
  steering(u) {
    if (u.center) this.centring = true
    if (u.encoder) {
      this.centring = false
      for (const delta of u.encoder) this.turnDisc(delta)
    }
    if (u.keyParts) {
      for (const p of u.keyParts) this.steerFor(p.steer, p.dt, true, p.fine, u.encoder)
    } else {
      this.steerFor(clamp(u.steer || 0, -1, 1), DT, u.keySteer, u.keyFine ?? u.fine, u.encoder)
    }
  }
  steerFor(command, dt, keyboard, fine, encoder) {
    if (command) this.centring = false
    // Signed simulated seconds. A reversal always starts a fresh ramp.
    if (!keyboard || !command || this.steerHold * command < 0) resetSteeringRamp(this)
    if (dt <= 0) return
    if (Math.abs(command) === 1) {
      // Update the speed of the A/D movement, even during an uninterrupted
      // hold. Wheel gearing, steering limits and non-keyboard paths are fixed.
      const scale = fine ? 0.35 : 1
      const step = keyboard
        ? keyboardStep(this, command, dt, keySteeringRate(this)*scale)
        : command * dt * baseRate * scale
      this.turnDisc(step * this.cfg.tillerRatio, step)
    } else if (command) {
      // The repeatable comparison uses a fractional target angle.
      const next = move(this.steer, command * this.spec.steerLimit, dt * 1.6)
      this.turnDisc((next - this.steer) * this.cfg.tillerRatio, next - this.steer)
    } else if (!encoder && (this.centring || this.cfg.assist)) {
      const next = move(this.steer, 0, dt * 2.6)
      this.turnDisc((next - this.steer) * this.cfg.tillerRatio, next - this.steer)
    }
    if (!this.steer) this.centring = false
  }
  command(u, things) {
    if (this.tip) u = {}
    const mass = payloadKg(this) + this.toolKg
    // No operator input must not turn the tiller during a deadman stop.
    if (this.picker && guided(this)) steerOnWire(this, u)
    else if (!this.powerLoss && this.deadmanTime <= steerDelay && (!u.brake || u.encoder || u.steer || u.keyParts || u.center))
      this.steering(u)
    else resetSteeringRamp(this)
    // Preserve handle response, including the faster return to neutral.
    // The height/reach governor acts downstream on propulsion only.
    this.handle = u.brake ? 0 : move(this.handle, u.drive || 0, DT * (u.drive ? handleRate : returnRate))
    updateFine(this, u)
    const hoistScale = liftScale(this.liftFine)
    const scale = u.fine ? 0.23 : 1
    const share = Math.min(mass / this.spec.cap, 1)
    const speed = hoistRate(this, mass, u.lift < 0)
    let target = {
      h: (u.lift || 0) * speed,
      reach: ((u.extend || 0) * this.spec.reach) / (2.21 + share * 0.2),
      shift: (u.side || 0) * 0.105,
      tilt: ((u.tilt || 0) * 7) / (1.82 + 0.3 * share),
    }
    if (target.h > 0) target.h = availableLift(this, target.h * hoistScale) / hoistScale
    const range = {
      h: [this.spec.minLift + this.slack, this.spec.lift, 2.0],
      reach: [0, this.spec.reach, 1.75],
      tilt: [this.spec.tiltDown, this.spec.tiltUp, 25],
      shift: [-this.spec.side, this.spec.side, 0.95],
    }
    const prev = { stageProgress: this.stageProgress }
    let changing = false
    for (const k in target) {
      prev[k] = this[k]
      const [low, high, acc] = range[k]
      // Removing power cuts the command in one tick. A moving assembly
      // still needs finite time to stop as the valve closes.
      const cut =
        u.brake &&
        (k === 'shift' ||
          k === 'reach' ||
          (k === 'h' && this.liftFlow > 0) ||
          this.deadmanTime > this.cfg.deadmanDelay)
      let v = move(
        k === 'h' ? this.liftFlow : this.act[k],
        target[k] * (k === 'h' ? hoistScale : scale),
        DT * (cut ? Math.max(acc, 5) : acc),
      )
      if (k === 'h') v = stageSpeed(this, gripFlow(this, metered(this, v), things, this.liftFine), target.h * hoistScale)
      if (k === 'tilt') v = resistTilt(this, v)
      v = clamp(
        v,
        -Math.sqrt(2 * acc * Math.max(0, this[k] - low)),
        Math.sqrt(2 * acc * Math.max(0, high - this[k])),
      )
      this[k] = clamp(this[k] + DT * v, low, high)
      this.act[k] = (this[k] - prev[k]) / DT
      if (this.act[k] !== 0) changing = true
    }
    if (!changing && !this.transferring) return false
    if (this.load && this.load.kind !== 'drum' && this.act.h < 0) {
      const bottom = this.world(loadBase(this))
      if (bottom.y - floorHeight(this, bottom.x, bottom.z) < 0.005 && !seating(this)) {
        this.h = prev.h
        this.act.h = 0
      }
    }
    // Guard the particular surfaces approached by the attachment. Contact
    // at one corner cannot lock out an unrelated motion away from a second
    // obstruction. Horizontal push can feed the impulse solve, but a blocked
    // pallet cannot be driven through a wall by the reach actuator.
    if (!things.length && hullsClearOfFloor(this)) return true
    const protectOperator = this.picker && things.some(b => b.overhead)
    const candidate = truckBoxes(this, protectOperator)
    const need = []
    for (let i = 0; i < candidate.length; i++) {
      const a = candidate[i]
      if (!['fork', 'load', 'carriage', 'mast'].includes(a.kind)) continue
      let floor = -Infinity
      for (const pt of floorPoints(a, this)) floor = Math.max(floor, floorHeight(this, pt.x, pt.z) - pt.y)
      const yields = !this.tip && (a.kind === 'fork' || a.kind === 'carriage')
      const held = this.flex.clamp && a.kind === 'load'
      if (!held && floor > 0.002 && !yields) need.push({ i, depth: floor })
      for (const b of things) {
        if (a.overheadOnly && !b.overhead) continue
        if (!broad(a, b)) continue
        // The deck can move with the lifting steel. Keep rigid side
        // contacts, runners and all static hydraulic stops.
        if (
          !this.load &&
          b.p &&
          b.p.kind !== 'drum' &&
          !this.flex.clamp &&
          (a.kind === 'fork' || a.pocketPart==='clamp') &&
          a.e[1].dot(b.e[1]) > 0.48 &&
          (this.act.h > 0 || this.act.tilt || this.act.shift || this.act.reach)
        ) {
          const shapes = stockShapes(a, b)
          const lid = overlap(a, shapes[0])
          if (
            (!lid || lid.n.dot(b.e[1]) < -0.58 || (this.pickup?.box === b && lid.depth < 0.0035)) &&
            !shapes.slice(1).some((part) => {
              const h = overlap(a, part)
              return h && h.depth > 0.0012 && !(part.bearer && h.n.dot(b.e[1]) < -0.58)
            })
          )
            continue
        }
        // Movable steel exchanges impulse with the attachment. A rigid
        // hydraulic stop applies only to the fixed structure behind it.
        if (b.cart!=null || b.parked) continue
        const depth = intrudes(a, b)
        const tol = b.overhead ? .0001 : b.p && (this.act.reach || this.act.shift) ? 0.003 : 0.0012
        if (depth > tol) {
          // An underside support is solved by the sliding carriage. Other
          // interference (side faces, ceilings) remains a hydraulic stop.
          if (
            !b.overhead && (yields || held) &&
            stockShapes(a, b).every((part) => {
              const hit = overlap(a, part)
              return !hit || hit.depth <= tol || hit.n.y > 0.6
            })
          )
            continue
          need.push({ i, b, depth })
        }
      }
    }
    if (need.length) {
      const next = {
        h: this.h,
        tilt: this.tilt,
        reach: this.reach,
        shift: this.shift,
        stageProgress: this.stageProgress,
      }
      Object.assign(this, prev)
      const before = truckBoxes(this, protectOperator)
      for (const { i, b, depth, clearance = 0 } of need) {
        let was = 0
        if (before[i]) {
          if (b) was = intrudes(before[i], b)
          else
            for (const pt of floorPoints(before[i], this))
              was = Math.max(was, floorHeight(this, pt.x, pt.z) - pt.y + clearance)
        }
        if (depth > was + 0.000001) {
          for (const key in this.act) this.act[key] = 0
          this.contact = b?.overhead ? overheadNames[b.kind] + ' · hydraulic stop' : 'Hydraulic stop'
          return false
        }
      }
      Object.assign(this, next)
    }
    return true
  }
  // Impulse rows for a single dynamic assembly versus the stationary world.
  // Effective mass includes translation and the full rotated inertia tensor.
  row(r, axis, extra, desired, soft = 0) {
    const t = cross(r, axis),
      j = t.clone().applyMatrix3(this.inv)
    return {
      r,
      axis,
      t,
      j,
      soft,
      guide: null, gh: 0,
      lambda: 0,
      goal: desired - extra.dot(axis),
      k: 1 / (this.im + t.dot(j) + soft),
    }
  }
  solve(row, lo, hi) {
    const dl =
      (row.goal -
        row.axis.dot(this.v) -
        row.t.dot(this.omega) -
        row.soft * row.lambda -
        (row.bending ? bladeSpeed(row) : 0) -
        (row.guide ? row.gh * row.guide.speed : 0)) *
      row.k
    const d = clamp(row.lambda + dl, lo, hi) - row.lambda
    this.applyImpulse(row, d)
  }
  applyImpulse(row, d) {
    if (d === 0) return
    if (row.guide) slide(row, d)
    row.lambda += d
    this.v.addScaledVector(row.axis, d * this.im)
    this.omega.addScaledVector(row.j, d)
    this.L.addScaledVector(row.t, d)
  }
  travelTarget(u, governed) {
    const fine = this.travelFine ?? +!!u.fine
    const cap = travelDemand(this, 1, fine)
    const sign = Math.sign(u.drive || 0)
    // A returning lever must neither power past a reduced command nor
    // brake towards a stale, lower command when reapplied on the roll.
    // Keep the launch slew from rest and through an actual reversal.
    // At lock most of the steering pivot's motion is sideways.
    const moving = sign * this.speed > 0 && this.groundSpeed > stoppedSpeed
    const attained = moving ? this.groundSpeed : 0
    const pickup = moving ? attained + handleRate * cap * DT : 0
    const request = sign ? sign * Math.min(Math.abs(travelDemand(this, u.drive, fine)),
      Math.max(sign * travelDemand(this, this.handle, fine), pickup)) : 0
    // Coasting, stopping, and plugging retain the normal torque paths.
    // A reversal must not store up a full launch while still plugging.
    const ramp = !this.picker && this.cfg.acceleration !== 'hard'
    if ((!governed && !ramp) || !sign || u.brake || this.tip || sign * request <= 0 ||
        sign * this.speed < -stoppedSpeed) {
      this.tractionRef = null
      return request
    }
    // Slew the signed path-speed command before applying the steering
    // geometry. The tyre solver still determines actual speed and slip.
    // A fresh request starts at the speed already attained. Reductions
    // in demand or a lower speed cap take effect without an extra delay.
    const from = Math.max(attained, sign * (this.tractionRef ?? this.speed))
    // Never accelerate faster just because the mast went up.
    let rate = governed ? .55 * cap : Infinity
    if (ramp) rate = Math.min(rate, travelRamp(this, from))
    this.tractionRef = sign * Math.min(sign * request, from + rate * DT)
    return this.tractionRef
  }
  wheelRows(i, rel, u, pathTarget, driveAngle) {
    if(this.wheels[i].inactive)return null
    const w = this.wheels[i],
      front = i < 2,
      n = new V()
    const pt = this.world(new V(w.x, contactOffset, w.z))
    if (this.dockBed) {
      w.surfaceX = pt.x
      w.surfaceZ = pt.z
      const vy = floorVelocity(this,pt.x,pt.z)
      if (vy) { rel = rel.clone(); rel.y -= vy }
    }
    let road = wheelTerrain(this,pt.x,pt.z,n,w.radius)
    if (front && !this.dock) {
      // Paired rollers see the same joint at different times. Average
      // both supports at their bogie pivot, retaining the old drain model.
      const dz = forward.clone().applyQuaternion(this.q).multiplyScalar(this.picker?.089:.0665)
      if (pt.x < -12.87 && this.cfg.dockJoints !== false) {
        const second = new V()
        road = 0.5 * (wheelTerrain(this,pt.x+dz.x,pt.z+dz.z,n,w.radius) +
          wheelTerrain(this,pt.x-dz.x,pt.z-dz.z,second,w.radius))
        n.add(second).normalize()
      } else {
        road = 0.5 * (floorHeight(this,pt.x+dz.x,pt.z+dz.z) + floorHeight(this,pt.x-dz.x,pt.z-dz.z))
      }
    }
    if (pt.x < -12.85 && pt.x > -18.35 && this.cfg.dockJoints !== false)
      jointSound(this,w,pt.x,pt.z,w.normal)
    else if (w.lastDockX != null) w.lastDockX = null
    const gap = (pt.y - road) * n.y
    w.gap = gap
    const mu = roadGrip(this,w,pt.x,pt.z)
    // The picker operator faces the steer tyre. Clockwise handwheel
    // input therefore swivels this tyre the other way in chassis space.
    const a = this.picker ? -this.steer : this.steer
    // Turning the common steer head rolls the two rear tyres in opposite
    // directions even if the chassis itself does not move.
    const pivotSpeed = this.dock && !front ? w.axleX * (a - w.steer) / DT : 0
    w.steer = front ? 0 : this.dock ? a : Math.atan2(Math.sin(a), Math.cos(a) - (w.x * Math.sin(a)) / this.spec.wheelbase)
    const f = new V(-Math.sin(w.steer), 0, -Math.cos(w.steer))
      .applyQuaternion(this.q)
      .projectOnPlane(n)
      .normalize()
    const lat = cross(f, n),
      r = pt.sub(this.com)
    w.rolling = f.dot(this.v) + cross(r, f).dot(this.omega) + f.dot(rel) + pivotSpeed
    // Targets follow the signed longitudinal projection at each contact.
    // The inside drive can reverse in a tight turn about the front axle.
    const angle = this.dock && front ? driveAngle : a
    const projection = Math.cos(angle) - (w.x * Math.sin(angle)) / this.spec.wheelbase
    const mult = this.dock && front ? projection : Math.hypot(Math.sin(angle), projection)
    const wanted = pathTarget * mult
    const braking = u.brake || this.tip
    const force = Math.abs(this.handle) < 0.02
      ? (Math.abs(w.rolling) < 0.12 ? 11500 : coastForces.short) : 7400
    // Releasing fine control and travel together must never apply power
    // from the returning handle at the newly raised speed cap.
    w.target = braking || !u.drive ? 0 : wanted
    w.maxP = w.powered ? force * DT : 0
    // Drive feedback is a force per velocity error. The solver works in
    // impulses. Keep the 2.3.0 force law and slip per newton at all rates.
    const duration = 240 * DT
    w.gain = !w.powered ? 0 : (braking ? 30000 : 1000) * duration
    if (w.powered) {
      setDriveBrake(this, w, mult < 0 ? {...u, drive: -u.drive} : u)
      if (this.dock) {
        w.maxP *= 0.5
        w.gain *= 0.5
      }
      if (!this.dock && !this.picker) limitTraction(w, u.drive, this.tractionRef !== null)
      limitDrive(this, w)
    }
    if (gap > 0.012 || this.fallen) {
      finishWheel(w, 0, 0)
      advanceWet(this,w)
      return null
    }
    const k = w.k,
      d = w.damping
    const softness = 1 / (DT * (DT * k + d))
    const normal = this.row(r, n, rel, gap > 0 ? -gap / DT : (-gap * k) / (DT * k + d), softness)
    const sideways = this.row(r, lat, rel, 0, 0.00085 / duration)
    const longitudinal = this.row(r, f, rel, -pivotSpeed, 0.0006 / duration)
    return { pair:false, normal, sideways, longitudinal, w, mu }
  }
  solveRolling(contact, limit) {
    const { longitudinal: row, w, normal } = contact
    // Undo the previous iteration's contact impulse in the local velocity.
    // Solve together for road impulse and spin speed, then project the
    // impulse onto the remaining circle of friction. Never clamp speed.
    const freeV =
      row.axis.dot(this.v) +
      row.t.dot(this.omega) +
      (row.guide ? row.gh * row.guide.speed : 0) -
      row.goal -
      (1 / row.k - row.soft) * row.lambda
    const s = spinSpeed(w, row.k, row.k * freeV, normal.lambda * w.rollingFactor)
    const p = clamp((s - freeV) * row.k, -limit, limit)
    this.applyImpulse(row, p - row.lambda)
  }
  impact(point, n, depth, rel, mu = 0.43) {
    const r = point.clone().sub(this.com)
    const tangent = cross(n, Math.abs(n.y) > 0.8 ? right : up).normalize()
    return {
      pair:false, w:null, relative: rel,
      normal: this.row(r, n, rel, clamp(((depth - 0.0007) * 0.17) / DT, -1.5, 1.7), 0.000011),
      sideways: this.row(r, tangent, rel, 0, 0.00001),
      longitudinal: this.row(r, cross(n, tangent), rel, 0, 0.00001),
      mu,
    }
  }
  // Separate the hot iteration from contact generation. Keep the original
  // reverse/forward traversal, friction-circle projection and pass count.
  solveContacts(contacts, passes) {
    if (contacts.stackRows) prepareStacks(contacts)
    for (let iter = 0; iter < passes; iter++) {
      const inc = (iter & 1) ? 1 : -1
      for (let k = inc === 1 ? 0 : contacts.length - 1; k >= 0 && k < contacts.length; k += inc) {
        const a = contacts[k]
        if (a.pair) {
          solvePair(a)
          continue
        }
        this.solve(a.normal, 0, Infinity)
        const max = a.normal.lambda * a.mu
        const side = Math.sqrt(Math.max(0, max * max - a.longitudinal.lambda ** 2))
        this.solve(a.sideways, -side, side)
        const avail = Math.sqrt(Math.max(0, max * max - a.sideways.lambda ** 2))
        if (a.w) this.solveRolling(a, avail)
        else this.solve(a.longitudinal, -avail, avail)
      }
    }
    if (contacts.stackRows && finishStacks(contacts)) this.solveContacts(contacts, passes)
  }
  step(u = {}) {
    if(this.picker){
      this.gateFraction=move(this.gateFraction,+this.gateOpen,DT/.32)
      u=pickerInputs(this,u)
      readGuide(this,u)
      if (this.guidance.mode === 'lost') u = {...u, drive:0}
    }
    // Space represents taking the foot OFF the pedal. The horn is
    // independent. Keep raw input intact for recording and prediction.
    this.deadmanTicks = u.brake ? this.deadmanTicks + 1 : 0
    this.deadmanTime = this.deadmanTicks * DT
    this.powerLoss = !!u.powerLoss || this.pack.depleted
    preparePack(this)
    // Exhausting usable traction charge leaves the metered return valve
    // available. An explicit supply disconnect removes that control too.
    // The shaft lock itself must never start the operator's pedal timer.
    this.lowerOnly = this.pack.depleted && !u.powerLoss
    if (this.powerLoss) {
      const allowReturn = this.lowerOnly && this.deadmanTime <= this.cfg.deadmanDelay
      u = {
        brake: true,
        powerLoss: true,
        fine: u.fine,
        lift: allowReturn ? Math.min(0, u.lift || 0) : 0,
      }
    } else if (u.brake) {
      const aux = this.deadmanTime <= this.cfg.deadmanDelay
      u = {
        ...u,
        drive: 0,
        extend: 0,
        side: 0,
        lift: aux ? Math.min(0, u.lift || 0) : 0,
        tilt: aux ? u.tilt : 0,
      }
    }
    this.coastMeter.beforeStep(this, u)
    const things = nearby(this)
    this.contact = ''
    this.handling(things, u)
    const swaying = stepSway(this)
    const beforeLift = this.act.h
    const oldRails = mastExtension(this)
    const stageStart = this.stageProgress
    const changing = this.command(u, things)
    finishStage(this, stageStart, changing)
    this.liftFlow = this.act.h
    this.liftDemand=Math.max(0,u.lift||0)*liftScale(this.liftFine)
    hydraulicDraw(this)
    const old = this.mass
    const oldFlex = this.load && (things.length || !hullsClearOfFloor(this)) ? this.flex.clone() : null
    this.hAccel = (this.act.h - beforeLift) / DT
    // Use the previous filtered acceleration of the deck, including
    // its angular motion, and gravity resolved in the tote frame.
    if (this.load?.kind === 'ibc' && this.cfg.liquidMotion) {
      const a = this.demand.clone()
      a.y += G
      a.applyQuaternion(this.q.clone().multiply(loadRot(this)).invert())
      stepTank(this.load, a.x, a.y, a.z)
    }
    const bent = (!!this.load || (this.jaws && (this.arm || this.flex.left.force || this.flex.right.force))) &&
      this.flex.step(this, this.hAccel)
    if (changing || bent || this.flexUpdated || swaying) this.mass = massProps(this, old, DT)
    else this.mass.rel.set(0, 0, 0)
    let m = this.mass
    const rel = old.c.clone().sub(m.c).applyQuaternion(this.q).divideScalar(DT)
    this.o.copy(this.com).sub(m.c.clone().applyQuaternion(this.q))
    this.im = 1 / m.mass
    this.inv = rotateTensor(m.inv, this.q)
    this.omega.copy(this.L).sub(m.rel.clone().applyQuaternion(this.q)).applyMatrix3(this.inv)
    this.v.y -= G * DT
    this.limit = this.picker ? pickerSpeed(this) : this.dock ? stepTurnLimit(this) : (payloadKg(this) + this.toolKg > 680 ? 12.1 : 12.9) / 3.6
    if (this.picker) this.limit = Math.min(this.limit, wireLimit(this.guidance))
    const governed = this.cfg.limits && (this.reach > 0.03 || this.h > 0.6)
    if (governed && !this.picker) this.limit = Math.min(this.limit, (this.h > this.spec.collapsed ? 2.9 : 5.6) / 3.6)
    // Height governs launch slew. The steering cap has its own ramp in stepTurnLimit.
    const demand = this.travelTarget(u, governed)
    let pathTarget = demand
    if (this.dock && u.drive && this.travelFine !== 1 && !u.brake && demand * u.drive > 0 &&
        Math.sign(u.drive) * this.speed >= -stoppedSpeed) {
      const governedTarget = governGroundSpeed(this, demand)
      pathTarget = governedTarget + this.travelFine * (demand - governedTarget)
    }
    const contacts = []
    // Sample rear contact before assigning front motor targets, then
    // keep the original FL, FR, RR, RL order in the impulse solver.
    let rr, rl, driveAngle
    if (this.dock) {
      swivel(this)
      rr = this.wheelRows(2, rel, u, pathTarget)
      rl = this.wheelRows(3, rel, u, pathTarget)
      driveAngle = dockDriveAngle(this)
    }
    for (let i = 0; i < (this.dock ? 2 : 4); i++) {
      const a = this.wheelRows(i, rel, u, pathTarget, driveAngle)
      if (a) contacts.push(a)
    }
    if (rr) contacts.push(rr)
    if (rl) contacts.push(rl)
    const firstHull = contacts.length
    // Contact with concrete, pallet faces, beams, upright frames or walls.
    // Wheel rows are already built separately. Only skip hull generation
    // when the nearby list is empty and every floor probe is out of range.
    const steelNearby = nearFragments(this)
    const protectOperator = this.picker && things.some(b => b.overhead)
    const boxes = !steelNearby && !things.length && hullsClearOfFloor(this) ? [] : truckBoxes(this, protectOperator)
    const bodySpin = mastOmega(this)
    const hinge = bodySpin?.clone().applyQuaternion(this.q) || null
    // An AABB rejection cannot remove a possible manifold. Keep all
    // blade segments for the separate elastic support stage below.
    const pairs = []
    let shiftRate, pivot, rot
    const looseSteel=steelNearby ? new Map() : null
    for (const a of boxes) {
      pairs.length = 0
      const sweep = a.kind === 'leg' ? Math.max(0.003, DT * 0.8) : 0.003
      // A carried pallet can cross a large fraction of a board between
      // samples at 60 TPS. Solve the closing gap before penetration can
      // create a large separation impulse against a trapped pallet.
      // Cover one tick of travel at the thin nose, where a board can
      // otherwise be penetrated by more than the entire toe thickness.
      // Only the gap along the front contact normal can stop the truck.
      const steel = a.forkSide<0 ? this.flex.left : this.flex.right
      const recoverable = steel.tip-plasticDrop(steel,bladeEnd(steel))
      const nose = a.kind === 'fork' && !this.flex.clamp && a.forkNose
        ? Math.min(.095, .002 + DT * (this.groundSpeed + this.omega.length() * a.o.distanceTo(this.com))) : 0
      const advance = nose || (a.kind === 'load' && !this.jaws && things.some(b => !b.p) ? DT * this.groundSpeed : 0)
      // Allow the deformed tip to regain its shape without losing
      // contact just because its elastic travel exceeds the skin.
      const gapToTruck = a.kind==='fork' ?
        Math.max(.004,nose,Math.abs(recoverable)*DT/(DT+.012)+.001) : .004
      // Only sweep towards the dock beam faces. No vertical inflation of
      // the beam opening, even at the highest approach speed at 60 TPS.
      const beamTravel = a.kind === 'mast' || a.kind === 'carriage' || a.kind === 'guard'
        ? Math.min(.1, DT * (this.groundSpeed + .08 + this.omega.length() * (a.o.distanceTo(this.com) + a.b))) : 0
      // A raised truck can approach a truss or cross a pipe in either
      // direction. Include rotation about the low centre of mass.
      const roofTravel = a.o.y + a.b < overheadBottom - .15 ? 0 :
        Math.min(.15, .001 + DT * (this.v.length() + this.omega.length() * (a.o.distanceTo(this.com) + a.a + a.b + a.c)))
      for (const b of things) {
        if (a.overheadOnly && !b.overhead) continue
        if (b.overhead) {
          if (broad(a,b,roofTravel)) pairs.push(b)
          continue
        }
        if(b.parked){
          if(broad(a,b,gapToTruck))pairs.push(b)
          continue
        }
        const beam = beamTravel && b.kind === 'pushback beam'
        if (Math.abs(a.o.x-b.o.x) > a.a+b.a+(beam ? beamTravel : advance) || Math.abs(a.o.z-b.o.z) > a.c+b.c+advance ||
            Math.abs(a.o.y-b.o.y) > a.b+b.b+(beam ? 0 : sweep)) continue
        pairs.push(b)
      }
      const held = a.kind === 'load' && this.flex.clamp && !this.tip
      if (!looseSteel && !pairs.length && !held && a.o.y - a.b > floorCeiling(a,this)) continue
      const dv = rel.clone()
      const underside = !this.tip && (a.kind === 'fork' || a.kind === 'carriage')
      if (a.kind === 'fork' || a.kind === 'load' || a.kind === 'carriage') {
        shiftRate ??= carriageVelocity(this)
        const shift = shiftRate.clone()
        if (bent && oldFlex && a.kind === 'fork') {
          const side = a.forkSide < 0 ? 'left' : 'right'
          const vy = (drop(oldFlex[side], a.forkAt) - drop(this.flex[side], a.forkAt)) / DT
          shift.add(new V(0, vy, 0).applyQuaternion(rot ??= forkRot(this)))
        } else if (bent && oldFlex && a.kind === 'load') {
          const centre = (f) =>
            pocketBase(f).add(new V(0, (this.load.height || 1.21) / 2, 0).applyQuaternion(f.deck))
          shift.add(centre(this.flex).sub(centre(oldFlex)).applyQuaternion(rot ??= forkRot(this)).divideScalar(DT))
        }
        dv.add(shift.applyQuaternion(this.q))
        if (hinge) {
          pivot ??= this.world(face(this))
          dv.add(cross(hinge, a.o.clone().sub(pivot)))
        }
      }
      if ((this.dock||this.picker) && a.kind === 'mast') {
        if (hinge) dv.add(cross(hinge, a.o.clone().sub(this.world(this.picker?pickerPivot:dockPivot))))
        if (a.stage) dv.addScaledVector(up.clone().applyQuaternion(forkRot(this)).applyQuaternion(this.q),
          a.stage * (mastExtension(this) - oldRails) / DT)
      }
      if (a.pocketPart === 'camera')
        dv.add(new V(this.mastVX || 0, this.act.h, this.mastVZ || 0).applyQuaternion(this.q))
      if (!this.dock && !this.picker && a.kind === 'mast' && a.stage)
        dv.add(new V(this.mastVX || 0, (mastExtension(this) - oldRails) / DT, this.mastVZ || 0).applyQuaternion(this.q))
      const spin = (a.kind === 'fork' || a.kind === 'load' || a.kind === 'carriage' || (a.kind === 'mast' && (this.dock||this.picker))) ? hinge : null
      if(looseSteel){
        looseSteel.set(a,dv)
        if (!pairs.length && !held && a.o.y - a.b > floorCeiling(a,this))continue
      }
      for (const pt of a.overheadOnly ? [] : held ? drumFeet(a, this.cfg.slope, this) : floorPoints(a, this)) {
        const n = new V(),
          dep = floorTerrain(this,pt.x,pt.z,n) - pt.y
        if (a.kind === 'load' && dep > -0.004) this.unseat = true
        if (dep > -0.004) {
          let v = spin ? dv.clone().add(cross(hinge, pt.clone().sub(a.o))) : dv
          const vy = this.dockBed && floorVelocity(this,pt.x,pt.z)
          if (vy) { v = v.clone(); v.y -= vy }
          const c = this.impact(pt, n, dep, v)
          if (this.dockBed) { c.bedX = pt.x; c.bedZ = pt.z }
          c.kind = a.kind
          c.side = a.forkSide
          if (held) {
            c.gripSeat = true
            c.normal.goal = seatGoal(dep*n.y, v.dot(n))
            c.normal.k = 1 / (1 / c.normal.k - c.normal.soft)
            c.normal.soft = 0
          }
          if (underside) {
            c.under = true
            c.normal.goal = seatGoal(dep * n.y, v.dot(n))
            // Remove this tick's free-fall increment from closing speed.
            if (a.kind === 'fork')
              c.bladeSpeed = Math.max(
                0,
                -v.dot(n) - this.v.dot(n) - this.omega.dot(c.normal.t) - G * DT * n.y,
              )
          }
          contacts.push(c)
        }
      }
      for (const b of pairs) {
        // Predict contact as a rising drum closes the last few millimetres
        // under an independent top drum. Allow separation in the other direction.
        const drumTop = this.jaws && a.kind === 'load' && b.p?.kind === 'drum' && b.o.y > a.o.y + a.b - 0.006
        const runner = a.kind === 'leg' && b.p && b.o.y > a.o.y + a.b
        const beam = beamTravel && b.kind === 'pushback beam'
        const padding = b.overhead ? roofTravel : beam ? beamTravel : nose ? Math.max(.003, nose) : advance && b.p && b.p.kind !== 'drum' ? advance : runner ? Math.max(0.003, DT * 0.8) :
          drumTop || held || (underside && (b.kind === 'shelf' || (b.p && a.o.y > b.o.y + b.b - 0.006))) ? 0.003 : 0
        if (!b.parked && Math.abs(a.o.y - b.o.y) > a.b + b.b + padding) continue
        if (b.cart!=null) {
          truckCart(this,a,b,dv,contacts,spin)
          continue
        }
        if (b.parked) {
          if(!truckParked(this,a,b,dv,contacts,spin,gapToTruck))continue
        } else if (b.p) {
          const start = contacts.length
          const touched = truckStock(this, a, b, dv, contacts, padding, spin, nose)
          for (let i = start; i < contacts.length; i++) {
            contacts[i].side ??= a.forkSide
          }
          // A drum resting on another produces support, not repeated impacts.
          if (
            !touched ||
            (this.jaws && a.kind === 'load' && b.p.kind === 'drum' && contacts[start]?.normal.n.y < -0.6)
          )
            continue
        } else {
          const hit = overlap(a, b, padding)
          if (!hit) continue
          const under = !b.overhead && underside && hit.n.y > 0.6
          const support = !b.overhead && held && hit.n.y > 0.6
          const beamFace = beam && Math.abs(hit.n.x) > .9
          const toeFace = nose && hit.n.dot(a.e[2]) > .75
          if (hit.depth <= 0 && !b.overhead && !beamFace && !toeFace && (beam || (!under && !support))) continue
          // Clip the tall mast to the narrow beam face. A point halfway
          // along the mast gives the wrong lever arm as the truck pitches.
          for (const hp of beamFace || b.overhead ? manifold(a,b,hit,padding) : [hit]) {
            let v = spin ? dv.clone().add(cross(hinge, hp.point.clone().sub(a.o))) : dv
            if (b.sprung) {
              const bed = bedAt(this,b.bedCentre) ?? this.dockBed
              v = v.clone()
              v.y -= bed.vy + bed.slopeV * (hp.point.x - van.mouth)
              if (b.kind !== 'header') v.x += bed.slopeV * (hp.point.y - bed.y)
            }
            const c = this.impact(hp.point, hp.n, hp.depth, v, 0.29)
            // The attachment displacement is already in the hull pose.
            // Allow all remaining travel up to the beam within this tick.
            if ((beamFace || toeFace || b.overhead) && hp.depth <= 0) c.normal.goal = hp.depth / DT
            if (b.sprung) { c.bedX = hp.point.x; c.bedZ = b.bedCentre ?? hp.point.z }
            c.kind = a.kind
            c.side = a.forkSide
            c.steel = b.overhead || b.kind === 'pushback beam' || b.kind === 'frame' || b.kind === 'shelf' || b.kind === 'post' || b.kind === 'door' || b.kind === 'compactor'
            if (under || support) {
              if (support) c.gripSeat = true
              else c.under = true
              c.normal.goal = seatGoal(hp.depth, v.dot(hp.n))
            }
            contacts.push(c)
          }
          if (hit.depth <= 0) continue
        }
        const tag = overheadNames[b.kind] ||
          {
            'pushback beam':'Pushback beam', 'pallet stop':'Pallet stop', 'rear stop':'Rear stop',
            upright:'Upright', brace:'Brace', guard:'Guard',
            stock: b.p?.kind === 'drum' ? 'Drum' : 'Pallet',
            wall: 'Wall',
            compactor:'Compactor', door: 'Dock', jamb:'Dock', lintel:'Dock', 'charger rack':'Charger', 'charger sign':'Charger', 'parked truck':'Parked truck', 'end guard':'Guard',
            shelf: 'Beam',
            post: 'Bollard',
            frame: 'Upright',
          }[b.kind] || 'Rack'
        if (a.kind === 'load' && (!b.p || this.load.dz > 0.006)) this.unseat = true
        this.contact = tag + ' contact'
        if (this.clock - this.lastImpact > 0.6) {
          this.note(this.contact)
          this.impacts++
        }
        this.lastImpact = this.clock
      }
    }
    if(this.parkBodies)trimPatches(contacts,firstHull)
    const beams = supports(this, things, boxes, rel, contacts)
    if(this.fragments.length)fragmentRows(this,contacts,looseSteel?boxes.filter(a=>!a.overheadOnly):[],a=>looseSteel.get(a).clone())
    const rolling=pushContacts(this,contacts)
    const runner=this.picker && runnerContact(this,contacts,rel,hinge)
    wakeParkStock(this)
    if (this.awake.size) stockContacts(this, contacts)
    const passive=parkedRows(this,contacts)
    bindParked(passive,contacts)
    const guide = guideRows(this, contacts, beforeLift)
    if (contacts.length > firstHull) incoming(this, contacts, firstHull, rel)
    // The high mass ratio in a fast pallet impact can leave large
    // velocity errors after the ordinary iteration budget. Add 20
    // forward/reverse sweeps for small impact islands. Avoid imposing
    // that cost on every object in a densely packed trailer.
    const rapidImpact = this.awake.size > 0 && this.awake.size <= 2 && (this.load || this.awake.size > 1) &&
      Math.abs(this.speed) > 0.6 && contacts.some(c => c.stock && !c.beam)
    // At rest a small residual between the three tyre impulses can yaw
    // the picker off its wire over a long dwell. Converge that solve
    // more closely (65/33/17 sweeps at 60/120/240 TPS). Keep the usual
    // budget for travel, lift, external contacts and unloaded wheels.
    const idleOnWire = this.picker && guided(this) && !u.drive && !changing &&
      this.groundSpeed < .025 && firstHull === 3 && contacts.length === firstHull
    const passes = idleOnWire ? 1 + Math.round(3840 * DT) : rapidImpact ? 65 : guide?.pressure ? 40 :
      this.awake.size ? Math.min(45, 21 + 4 * this.awake.size) : 13
    const steelRows=bladeRows(this,contacts)
    this.solveContacts(contacts, rolling?Math.max(passes,92):passive?Math.max(passes,guide?.parked?80:35):passes)
    if(this.picker)this.dragN=runner?-runner.t.p/DT:0
    for (const a of contacts)
      if (a.w) {
        const r = a.longitudinal
        a.w.rolling = r.axis.dot(this.v) + r.t.dot(this.omega) - r.goal + (r.guide ? r.gh * r.guide.speed : 0)
        finishWheel(a.w, a.normal.lambda, r.lambda)
        // Suspension responds to the full vertical reaction, including
        // the vertical component of traction on an inclined leveler.
        if (this.dockBed) a.w.surfaceN = vertical(a) / DT
        advanceWet(this,a.w)
        a.w.slip = Math.abs(
          a.sideways.axis.dot(this.v) +
            a.sideways.t.dot(this.omega) -
            a.sideways.goal +
            (a.sideways.guide ? a.sideways.gh * guide.speed : 0),
        )
      }
    // Both rolling and airborne wheels now have their final solved RPM.
    // The next steering command sees the last TPS completed wheel samples.
    if (!this.dock && !this.picker) sampleTraction(this, this.wheels[3])
    sampleDriveRpm(this)
    this.legLeftN = this.legRightN = 0
    if (contacts.length > firstHull) {
      // Report solved upward reactions on loose pallets. A held support
      // latches until separation, so solver chatter cannot repeat a hit.
      let approach = 0
      for (let i = firstHull; i < contacts.length; i++) {
        const c = contacts[i]
        if (c.kind !== 'leg' || !c.stock || c.normal.n.y > -0.6 || !c.normal.p) continue
        const f = Math.max(0, -vertical(c) / DT)
        if (c.side < 0) this.legLeftN += f
        else this.legRightN += f
        approach = Math.max(approach, c.closing)
        if (this.clock - this.lastLegTouch < 0.08) c.closing = 0
      }
      if (this.legLeftN + this.legRightN > 5) {
        const side = this.legLeftN > this.legRightN ? 'Left' : 'Right'
        this.hint = side + ' baseleg supporting pallet'
        if (this.clock - this.lastLegTouch >= 0.08) {
          this.legImpactSpeed = approach
          this.legHitCount++
          this.note(side + ' baseleg · ' + approach.toFixed(2) + ' m/s')
        }
        this.lastLegTouch = this.clock
      }
      landed(this, contacts, firstHull)
    }
    if (guide && settleGuide(this, guide, contacts)) {
      // Reconstruct the solved carriage pose with total momentum unchanged.
      // The mass centre, steel, cab geometry and telemetry share that pose.
      this.hAccel = (this.act.h - beforeLift) / DT
      m = this.mass = massProps(this, old, DT)
      rel.copy(old.c).sub(m.c).applyQuaternion(this.q).divideScalar(DT)
      this.inv = rotateTensor(m.inv, this.q)
      this.omega.copy(this.L).sub(m.rel.clone().applyQuaternion(this.q)).applyMatrix3(this.inv)
    }
    const rebounding = !!(this.flex.left.profile || this.flex.right.profile)
    if (this.jaws) supportedDrum(this, contacts)
    results(this, beams, contacts)
    this.flexUpdated = finishBlades(this,steelRows,beams) || rebounding || !!(this.flex.left.profile || this.flex.right.profile)
    if(this.parkBodies)advanceParked(this,passive,contacts)
    stepScale(this, contacts, old)
    stepDocks(this, contacts)
    if(rolling)advancePush(this,contacts)
    if(this.fragments.length)advanceFragments(this,contacts)
    stepPack(this)
    this.com.addScaledVector(this.v, DT)
    const rate = this.omega.length()
    if (rate > 1e-12)
      this.q
        .premultiply(new Quaternion().setFromAxisAngle(this.omega.clone().divideScalar(rate), rate * DT))
        .normalize()
    this.o.copy(this.com).sub(m.c.clone().applyQuaternion(this.q))
    this.bodyV
      .copy(this.v)
      .add(cross(this.omega, this.o.clone().sub(this.com)))
      .add(rel)
    this.groundSpeed = Math.hypot(this.bodyV.x, this.bodyV.z)
    this.speed = this.bodyV.dot(forward.clone().applyQuaternion(this.q))
    const measured = this.v.clone().sub(this.lastV).divideScalar(DT)
    this.accel.lerp(measured, 1 - Math.exp(-DT / 0.085))
    // Use a faster contact response than the dashboard's acceleration filter.
    // A turn loads the cargo at its own radius. Include the difference
    // between chassis and cargo velocity in the sticking friction test.
    if (this.load) {
      const off = m.parts.at(-1).pos.clone().sub(m.c).applyQuaternion(this.q)
      const localVelocity = carriageVelocity(this)
      if (bodySpin)
        localVelocity.add(cross(bodySpin, m.parts.at(-1).pos.clone().sub(face(this))))
      localVelocity.applyQuaternion(this.q)
      const v = this.v
        .clone()
        .add(cross(this.omega, off))
        .addScaledVector(localVelocity, 1 - this.load.mass / m.mass)
      const a = this.lastDeckVelocity
        ? v.clone().sub(this.lastDeckVelocity).divideScalar(DT)
        : measured.clone()
      // A force from another pallet is already acting on the load.
      // Subtract its translational contribution before asking what force
      // the fork surface and carriage have to supply through static grip.
      if (this.awake.size)
        for (const c of contacts)
          if (c.pair && c.kind === 'load') {
            for (const row of [c.normal, c.t, c.u]) a.addScaledVector(row.n, -row.p / (DT * this.load.mass))
          }
      this.demand.lerp(a, 1 - Math.exp(-DT / 0.016))
      this.lastDeckVelocity = v
    } else {
      this.lastDeckVelocity = null
      this.demand.lerp(measured, 1 - Math.exp(-DT / 0.016))
    }
    if(this.load?.cases?.length || this.spills.length || this.awake.size) stepCases(this)
    this.lastV.copy(this.v)
    separateBlades(this)
    this.clock += DT
    if (this.holdTime) {
      const box = this.pickup?.box
      tryStick(this)
      if (this.load && box) {
        // Its mass just moved into the rigid assembly in this same tick.
        if (this.borne) this.borne = this.borne.filter(part => part.box !== box)
        this.supportedKg = this.borne?.reduce((sum, part) => sum + part.lift, 0) || 0
      }
    }
    if (
      this.focusBox &&
      !this.pickup?.box &&
      this.focusBox.o.distanceToSquared(this.world(face(this))) > 6.25
    )
      this.focusBox = null
    if(this.picker)updateGrippers(this)
    this.measure()
    this.coastMeter.afterStep(this)
    remember(this)
  }
  measure() {
    const qInv = this.q.clone().invert(),
      normal = up.clone().applyQuaternion(qInv)
    this.roll = -Math.atan2(normal.x, normal.y) / DEG
    this.pitch = Math.atan2(-normal.z, Math.hypot(normal.x, normal.y)) / DEG
    // Loose pallets stay out of the truck's inertia matrix. For readouts,
    // apportion a shared pallet by measured external support. Truck reactions
    // always come directly from the coupled contact solve.
    const b = this.pickup?.box, m = this.supportedKg
    const net = this.accel.clone()
    this.displayMass = this.mass
    this.displayCom = this.com
    const external = this.jaws && this.load ? this.load.mass * (1 - this.gripShare) : 0
    if (this.borne?.length || external) {
      const parts = [...this.mass.parts], c = this.mass.c.clone()
      let mass = this.mass.mass
      // The drum remains mechanically coupled for inertia. Only the
      // portion borne here belongs in the supported-mass diagnostic.
      if (external) {
        const head = parts.pop()
        mass -= external
        c.lerp(head.pos, -external / mass)
        if (head.m > external) parts.push({ ...head, m: head.m - external })
      }
      for (const { box, m } of this.borne || []) {
        const pos = this.local(box.body.com)
        mass += m
        c.lerp(pos, m / mass)
        net.lerp(box.body.filteredAccel || this.accel, m / mass)
        parts.push({ name: 'Loose cargo', pos, m })
      }
      this.displayMass = { mass, c, parts }
      this.displayCom = this.world(c)
    } else if (b && m > 0) {
      const t = this.mass.mass + m
      const pos = this.local(b.body.com)
      const c = this.mass.c.clone().lerp(pos, m / t)
      this.displayMass = { mass: t, c, parts: [...this.mass.parts, { name: 'Pallet', pos, m }] }
      this.displayCom = this.world(c)
    }
    const centre = this.displayMass.c
    this.heightAGL = this.displayCom.y - floorHeight(this, this.displayCom.x, this.displayCom.z)
    this.angle = Math.acos(clamp(normal.y, -1, 1)) / DEG
    this.peak = Math.max(this.peak, this.angle)
    this.plumb = project(centre, grav.clone().applyQuaternion(qInv), this.corners)
    // During loss of grip use the acceleration of the combined system
    // for the diagnostic line. Do not differentiate a changing mass share.
    if (!this.borne && b && m > 0) net.lerp(b.body.filteredAccel || this.accel, m / this.displayMass.mass)
    this.line = project(centre, grav.clone().sub(net).applyQuaternion(qInv), this.corners)
    this.accBody = this.accel.clone().applyQuaternion(qInv)
    this.minMargin = Math.min(this.minMargin, this.line?.margin ?? Infinity)
    this.totalNormal = this.wheels.reduce((n, w) => n + w.normal, 0)
    this.support = new V()
    for (const w of this.wheels) {
      w.share = w.normal / Math.max(1, this.totalNormal)
      this.support.x += w.x * w.share
      this.support.z += w.z * w.share
      w.filtered = damper(w.filtered ?? w.share, w.share, 24)
    }
    this.lifted = this.wheels.filter((w) => !w.inactive && w.gap > 0.002 && w.normal < 50).length
    this.liftTime = this.lifted ? this.liftTime + DT : 0
    if (this.liftTime > 0.05 && this.firstLift === null) {
      this.firstLift = Math.max(0, this.clock - 0.05)
      this.note('Wheel lift')
    }
    // These angles flag the UI and cut drive power only. There is no
    // artificial tipping impulse, pose animation or rotation clamp.
    if (!this.tip && this.angle > 22) {
      this.tip = true
      this.cutoffAt = this.clock
      this.note('High lean · controls off')
    }
    if (this.angle > 62 && !this.fallen) {
      this.fallen = true
      this.note('Overturn')
    }
  }
}
