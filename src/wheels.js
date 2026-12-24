// Contact groups are ordered FL, FR, RR, RL on both trucks.
// Length in m, force in N, rotational inertia in kg m². See MODEL.md
// for specimen data and assumptions behind the elastic and spin models.
import { cornersFor, clamp, DT, G } from './spec.js'
import { coastLimit, fineSpeed, returnRate, stoppedSpeed, retainingHold, travelDemand } from './coast.js'
import { reachEffort } from './reachTraction.js'
export const drive = 3
export const driveIndex = s => s.dock ? 0 : drive
export function buildWheels(cfg) {
  const dock = cfg.truck === '4250'
  const picker = cfg.truck === '5500'
  const dims = picker ? [
    [.076, .092, 2, 95, .022], [.076, .092, 2, 95, .022],
    [.1525, .127, 1, 85, 4], // unused log column
    [.1525, .127, 1, cfg.durometer, 4],
  ] : dock ? [
    [0.206375, 0.1778, 1, 85, 4.5],
    [0.206375, 0.1778, 1, 85, 4.5],
    [0.127, 0.127, 1, 85, 0.12],
    [0.127, 0.127, 1, 85, 0.12],
  ] : [
    // radius, width per tyre, count, Shore A, equivalent inertia
    [0.0635, 0.092, 2, 95, 0.014],
    [0.0635, 0.092, 2, 95, 0.014],
    [0.1015, 0.102, 1, 95, 0.06],
    [0.1715, 0.152, 1, cfg.durometer, 6],
  ]
  return cornersFor(cfg).map(([x, z], i) => {
    const [radius, width, count, shore, inertia] = dims[i]
    // One secant measurement per comparison compound at 26.5 kN.
    // Scale by width, a contact-length estimate and rollers in parallel.
    const delta = { 85: 3.4, 90: 2.0, 95: 1.6 }[shore] * 0.001
    const tyreK = (26500 / delta) * (width / 0.114) * Math.sqrt(radius / 0.1715) * count
    const mountK = i < 2 ? 25e6 : 10e6
    const k = 1 / (1 / tyreK + 1 / mountK)
    const damping = i < 2 ? 82000 * Math.sqrt(k / 8.4e6) : 67000 * Math.sqrt(k / 4.25e6)
    return {
      x,
      z,
      axleX: x,
      powered: dock ? i < 2 : i === drive,
      wet: 0, onSnow: false, onPlate: false, mu: cfg.mu,
      radius,
      width,
      count,
      shore,
      inertia,
      tyreK,
      k: picker && i===2 ? 0 : k,
      inactive:picker && i===2,
      damping,
      spinMass: inertia / (radius * radius),
      rollingFactor: (cfg.rollingMM * 0.001) / radius,
      normal: 0,
      gap: 0,
      steer: 0,
      spin: 0,
      slip: 0,
      tread: 0,
      rolling: 0,
      rpm: 0,
      longSlip: null,
      driveForce: 0,
      shaftSpeed: 0, roadForce: 0, excessAccel: 0, encoderError: 0, errorRate: 0,
      tractionState: 'normal', tractionScale: 1,
      tractionDirection: 0, tractionTime: 0, tractionLimit: 0,
      brakeMode: 'neutral',
      coastHandle: 0,
      brakeTorque: 0,
      brakeHits: 0,
      angularSpeed: 0,
      target: 0,
      maxP: 0,
      gain: 0,
      tyreMM: 0,
    }
  })
}
// Raymond 1112860, 8-26 and 7-61. Use drive encoder speed expressed at
// the tread. After engagement, sliding on a slick floor cannot release
// the spring brake. The immediate profile deliberately skips auto-plug.
const springCutIn = 0.8 / 3.6
// Estimated electric retardation envelope at the wheel. Bound both
// torque and mechanical power. No floor or future grip estimate enters
// the controller, so the drive can still slide on slick concrete.
const plugForce = 6300
const plugPower = 15000
const fullPlugForce = 10300
// Small differences between path and tread speed are normal in a turn.
// Do not classify them as an automatic speed-limit intervention.
const overspeedMargin = 0.025 // m/s
export function setDriveBrake(s, w, u) {
  const wireStop = s.guidance?.mode === 'lost'
  if (u.brake || s.tip || wireStop) {
    w.coastHandle = 0
    if (
      s.powerLoss ||
      (s.cfg.deadman === 'immediate' && (!wireStop || u.brake || s.tip)) ||
      w.brakeMode === 'locked' ||
      Math.abs(w.tread) <= springCutIn
    ) {
      if (w.brakeMode !== 'locked') w.brakeHits++
      w.brakeMode = 'locked'
      w.gain = w.target = w.maxP = 0
    } else {
      w.brakeMode = 'autoPlug'
      w.target = 0
      w.maxP = DT * Math.min(plugForce, plugPower / Math.abs(w.tread))
    }
    return
  }
  // Carry the Short profile's brief handle-return phase across changes
  // between release, partial demand and plug. Holding a small command
  // must not restart it or keep the higher return torque indefinitely.
  const returning = Math.max(0, w.coastHandle - DT * returnRate)
  if (!u.drive) {
    w.coastHandle = returning
    w.maxP = coastLimit(s, w, returning) * DT
    const stopped = Math.max(Math.abs(w.rolling), Math.abs(w.tread)) <= stoppedSpeed
    w.brakeMode = stopped || retainingHold(s, w) ? 'neutral' : 'coast'
    return
  }
  // The input ramp can still point the old way when a reversal is
  // requested. Brake to zero until the ramp allows reverse torque.
  if (u.drive * w.target < 0) w.target = 0
  const speed = Math.sign(u.drive) * w.rolling
  const fine = s.travelFine ?? +!!u.fine
  if (speed < -stoppedSpeed) {
    w.coastHandle = returning
    w.brakeMode = 'plug'
    // Blend the extra opposing effort continuously from neutral. Apply
    // this before the 4250 torque split, battery and tyre constraints.
    const full = s.dock || s.picker ? fullPlugForce : reachEffort(s, u.drive, true)
    const base = Math.min(full, coastLimit(s, w, returning))
    // Shift gives digital controls the same smaller command as a lever
    // requesting the fine travel speed at the current truck limit.
    const scale = s.limit > fineSpeed ? 1 + fine * (fineSpeed / s.limit - 1) : 1
    const amount = Math.min(1, Math.abs(u.drive) * scale)
    w.maxP = (base + amount * (full - base)) * DT
  } else if (speed > stoppedSpeed && speed > Math.abs(w.target) &&
      s.groundSpeed <= s.limit + overspeedMargin &&
      (s.dock ? Math.abs(travelDemand(s, u.drive, fine)) < s.limit : fine > 0 || Math.abs(u.drive) < 1)) {
    // Keep the new target in the implicit motor solve so it can catch
    // the roll. A partial 4250 input still at the cap is not an ease-off.
    w.coastHandle = returning
    w.brakeMode = 'coast'
    w.maxP = coastLimit(s, w, returning) * DT
  } else {
    w.coastHandle = Math.abs(s.handle)
    w.brakeMode = 'drive'
    // A held reversal can enter drive with the tyre still unloaded.
    if (!s.dock && !s.picker) w.maxP = Math.min(w.maxP, DT * reachEffort(s, u.drive, false))
  }
}
const shrink = (p, bound) => Math.sign(p) * Math.max(0, Math.abs(p) - bound)
// Eliminate wheel angular speed from the coupled wheel/body impulse solve.
// Spin coordinate S = radius * omega. With S as velocity, effective mass is
// I/r². The implicit controller impulse, limited by torque, acts only at
// the drive. The drag impulse opposes rotation but cannot reverse it.
export function spinSpeed(w, extraMass, extraMomentum, drag) {
  // Enforce the shaft constraint inside every contact iteration. The
  // body still receives only the friction-limited road impulse.
  if (w.brakeMode === 'locked') return 0
  const m = w.spinMass + extraMass
  const p = w.spinMass * w.tread + extraMomentum
  if (!w.maxP) return shrink(p, drag) / m
  const free = shrink(p + w.gain * w.target, drag) / (m + w.gain)
  const motor = clamp(w.gain * (w.target - free), -w.maxP, w.maxP)
  return shrink(p + motor, drag) / m
}
export function finishWheel(w, normalP, roadP) {
  const next = spinSpeed(w, 0, -roadP, normalP * w.rollingFactor)
  w.normal = normalP / DT
  w.tyreMM = (1000 * w.normal) / w.tyreK
  const locked = w.brakeMode === 'locked'
  w.driveForce = locked ? 0 : clamp(w.gain * (w.target - next), -w.maxP, w.maxP) / DT
  // Reaction torque at the wheel in N m. The first locked tick includes
  // the idealised one-step arrest of the reflected rotational inertia.
  w.brakeTorque = locked ? ((roadP - w.spinMass * w.tread) * w.radius) / DT : 0
  w.tread = next
  w.angularSpeed = next / w.radius
  w.rpm = (w.angularSpeed * 30) / Math.PI
  w.spin += w.angularSpeed * DT
  w.longSlip = w.normal > 1 ? w.tread - w.rolling : null
  if (w.longSlip === null) w.slip = 0
}

// Estimated 4250 controller behaviour. The rear head can swivel in air,
// but its angle should not keep steering the front motor differential.
// Require both current contact and load. Use compression for the first
// tick, when no normal impulse has been solved, and to catch lift-off
// immediately. A single loaded steering tyre can still guide the truck.
export function dockDriveAngle(s) {
  if (!s.steer) return 0
  let rearN = 0
  for (let i = 2; i < 4; i++) {
    const w = s.wheels[i]
    if (w.gap >= 0) continue
    const springN = -w.gap * w.k
    rearN += s.clock === 0 ? springN : Math.min(springN, w.normal)
  }
  const f = Math.min(1, rearN / (0.05 * s.mass.mass * G))
  return s.steer * (f * f * (3 - 2 * f))
}

// Both small rear tyres pivot about the same vertical pin, but roll on
// separate bearings. Near lock one centre lies inside the other three.
// Collapse the redundant edge only in the support hull. Both physical
// contacts remain active. Replace the hull so forecast snapshots keep
// their own geometry, allocating only when steering actually changes.
export function swivel(s) {
  const a = s.steer
  if (s.wheels[2].steer === a) return
  const c = Math.cos(a), sn = Math.sin(a)
  const {front, wheelbase} = s.spec
  const hull = cornersFor(s.cfg).slice()
  for (let i=2;i<4;i++) {
    const w=s.wheels[i]
    w.x=w.axleX*c
    w.z=-w.axleX*sn
    hull[i]=[w.x,w.z]
  }
  const arm = front*sn
  if (arm > wheelbase*c) hull[2]=hull[3]
  else if (arm < -wheelbase*c) hull[3]=hull[2]
  s.corners=hull
}
