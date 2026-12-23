// 12- or 18-cell flooded traction pack. State is owned by the Sim, including
// the single RC polarisation branch. All resistance and power limits are
// illustrative estimates. They are not Raymond controller calibration.
import { clamp, DT, G, specFor, payloadKg, stageHeight, railTravel } from './spec.js'
import { drive } from './wheels.js'
import { stoppedSpeed } from './coast.js'
const cellScale = cfg => cfg?.truck === "5500" ? 2/3 : 1
const electronics = 150,
  copper = 1250 / (7400 * 7400)
// 36 V open-circuit reference at 10% intervals. The last measured
// point at the low end is 10%. Extrapolate the bottom interval.
const curve = [34.07, 34.52, 34.97, 35.44, 35.87, 36.31, 36.72, 37.12, 37.49, 37.85, 38.2]
export function rested(charge) {
  const i = Math.min(9, Math.floor(charge * 0.1))
  return curve[i] + (curve[i + 1] - curve[i]) * (charge * 0.1 - i)
}
export function resistance(charge, health) {
  const age = 1 + 2.9 * (1 - health / 100)
  const low = 1 - charge / 100
  return 0.0056 * age * (1 + 0.85 * low * low)
}
export function packPreview(charge = 100, health = 100, cfg) {
  const capacity = specFor(cfg).capacityAh
  const scale=cellScale(cfg), ocv = rested(charge)*scale
  return { ah: (capacity * health) / 100, ocv, loaded: ocv - 300 * resistance(charge, health)*scale }
}
export function newPack(cfg) {
  const charge = (cfg.charge = Number.isFinite(cfg.charge) ? clamp(cfg.charge, 0, 100) : 100)
  const health = (cfg.health = Number.isFinite(cfg.health) ? clamp(cfg.health, 40, 100) : 100)
  const { ah, ocv } = packPreview(charge, health, cfg)
  return {
    cellScale:cellScale(cfg),
    charge,
    health,
    ah,
    ocv,
    volts: ocv,
    minimum: ocv,
    drop: 0,
    amps: 0,
    watts: 0,
    limited: false,
    depleted: !charge,
    polarization: 0,
    r: resistance(charge, health)*cellScale(cfg),
    budget: 0,
    hydraulics: 0,
    aux: 0,
    peakAmps: 0,
    motorWatts: 0,
    regenLimited: false,
    plugActive: false,
    plugAuto: false,
    plugSlip: false,
    plugHadSlip: false,
    plugMinimum: null,
    plugPeakDrop: 0,
    plugPeakDraw: 0,
    usedWh: 0,
    lastSteer: 0,
  }
}
// Determine power available at the assumed discharge limit. Positive
// travel and lifting share it. Braking torque always remains independent.
export function preparePack(s) {
  const p = s.pack
  p.limited = false
  const scale=p.cellScale ?? 1, floor=28.8*scale
  p.r = resistance(p.charge, p.health)*scale
  p.ocv = rested(p.charge)*scale
  p.budget = p.depleted || s.powerLoss ? 0 : Math.max(0, ((p.ocv - p.polarization - floor) * floor) / p.r)
}
function movingKg(s) {
  const truck = specFor(s.cfg)
  const rails =
    s.h - s.slack >= stageHeight(truck)
      ? ((s.picker ? 248 + 310 / 2 : s.dock ? 180 + 220 / 2 : 198 + 247 / 2) * railTravel(truck)) / (truck.lift - stageHeight(truck))
      : 0
  const payload = payloadKg(s) + (s.parkedLiftN||0) / G
  return s.cfg.carriage + truck.forks + s.toolKg + payload + rails + (s.picker ? s.cfg.operator : 0)
}
export function availableLift(s, speed) {
  if (speed <= 0) return speed
  if (s.powerLoss) return 0
  const cap = (Math.max(0, s.pack.budget - 550) * 0.78) / (G * movingKg(s))
  if (cap < speed) {
    s.pack.limited = true
    return cap
  }
  return speed
}
export function hydraulicDraw(s) {
  const p = s.pack,
    a = s.act
  const steering = Math.min(1, Math.abs(s.steer - p.lastSteer) / (1.6 * DT))
  p.lastSteer = s.steer
  // Residual actuator motion after shutdown and gravity return consume
  // no pump power. The model does not meter a separate valve supply.
  if (s.powerLoss) {
    p.aux = p.hydraulics = 0
    return
  }
  const jaw = s.jaws && !s.deadmanTime && ['opening', 'closing'].includes(s.jaws.mode)
  p.aux = electronics + 460 * steering + (jaw ? 680 : 0)
  // Lowering is gravity-fed. Take flow, not the carriage float, as the
  // powered vertical speed. Include rail take-up during the mast handoff.
  // A relief valve diverts pump flow even with a stalled carriage.
  // Use the commanded metering fraction at rated load, independent of
  // the small velocity increments used to retry the lift each tick.
  const bypass=s.liftRelief && s.liftFlow>0 ? (s.picker?.28:s.dock?.3302:.41)*s.liftDemand : 0
  const lift = Math.max(0, s.liftFlow, bypass||0)
  const work = (lift * G * movingKg(s)) / 0.78 + Math.max(0, s.stageFlow) * 4800
  const shift =
    (1650 * Math.abs(a.reach)) / 0.26 + (820 * Math.abs(a.shift)) / 0.105 + (740 * Math.abs(a.tilt)) / 3.8
  p.hydraulics = work + shift + (work + shift > 5 ? 400 : 0)
}
export function limitDrive(s, w) {
  const p = s.pack
  // A slipping wheel can already be accelerating in reverse while the
  // chassis is still going forwards. Limit that powered phase as well.
  if ((w.brakeMode !== 'drive' && w.brakeMode !== 'plug' && w.brakeMode !== 'coast') ||
      w.tread * w.target < 0 || Math.abs(w.target) <= Math.abs(w.tread)) return
  const watts = Math.max(0, p.budget - p.aux - p.hydraulics) / (s.dock ? 2 : 1)
  const v = (Math.abs(w.tread) + 0.012) / 0.86
  // Invert the motor power approximation |F v| / efficiency + k F².
  const force = (2 * watts) / (v + Math.sqrt(v * v + 4 * copper * watts))
  // 6.3 hp AC traction motor at its nominal shaft power. Peak launch force estimated.
  if (s.picker) w.maxP=Math.min(w.maxP, DT*4700/Math.max(1,Math.abs(w.tread)))
  if (force * DT < w.maxP) {
    w.maxP = force * DT
    p.limited = true
  }
}
// DC link estimate per powered wheel. Positive watts leave the bus.
// Mechanical input falls with shaft speed. Winding losses scale with
// torque squared, even under braking or holding torque at zero speed.
// Use actual tread speed, since the shaft can reverse during a skid.
export function drivePower(w) {
  if (w.brakeMode === 'locked') return 0
  const f = w.driveForce, shaft = f * w.tread
  return (shaft >= 0 ? shaft / 0.86 : 0.57 * shaft) + copper * f * f
}

// Hold the last plugging event's pack measurements between frames.
// These are net pack readings including auxiliary and hydraulic loads.
// Scalars keep the live run and every forecast branch independent.
function oppositeSpin(w) {
  return w.brakeMode === 'plug' && w.normal > 1 &&
    Math.abs(w.tread) > stoppedSpeed && Math.abs(w.rolling) > stoppedSpeed && w.tread * w.rolling < 0
}
function recordPlug(p, first, second) {
  const auto = first.brakeMode === 'autoPlug' || second?.brakeMode === 'autoPlug'
  const active = auto || first.brakeMode === 'plug' || second?.brakeMode === 'plug'
  p.plugSlip = active && (oppositeSpin(first) || (!!second && oppositeSpin(second)))
  if (active) {
    if (!p.plugActive || p.plugAuto !== auto) {
      p.plugMinimum = p.volts
      p.plugPeakDrop = p.plugPeakDraw = 0
      p.plugAuto = auto
      p.plugHadSlip = false
    }
    if (p.plugSlip) p.plugHadSlip = true
    p.plugMinimum = Math.min(p.plugMinimum, p.volts)
    p.plugPeakDrop = Math.max(p.plugPeakDrop, p.drop)
    p.plugPeakDraw = Math.max(p.plugPeakDraw, p.amps)
  }
  p.plugActive = active
}
export function stepPack(s) {
  const p = s.pack
  const e = p.ocv - p.polarization
  let i = 0
  const a = s.wheels[s.dock ? 0 : drive], b = s.dock ? s.wheels[1] : null
  p.motorWatts = 0
  p.regenLimited = false
  if (!s.powerLoss && !p.depleted) {
    p.motorWatts = drivePower(a) + (b ? drivePower(b) : 0)
    // Regeneration tapers to zero as the pack fills. The control model
    // dissipates any remaining braking power. Locked wheels return none.
    const acceptance = 6200 * clamp((100 - p.charge) / 4, 0, 1)
    const demand = p.aux + p.hydraulics + p.motorWatts
    p.regenLimited = demand < -acceptance - 1
    const power = clamp(demand, -acceptance, p.budget)
    if (demand > p.budget + 1) p.limited = true
    // Low-current solution of P = I (E - R I), stable at very small P.
    i = (2 * power) / (e + Math.sqrt(Math.max(0, e * e - 4 * p.r * power)))
    i = clamp(i, (-(100 - p.charge) * 36 * p.ah) / DT, (p.charge * 36 * p.ah) / DT)
  }
  p.amps = i
  p.volts = e - i * p.r
  p.drop = p.ocv - p.volts
  p.watts = p.volts * i
  recordPlug(p, a, b)
  p.minimum = Math.min(p.minimum, p.volts)
  p.peakAmps = Math.max(p.peakAmps, i)
  p.usedWh += (p.watts * DT) / 3600
  p.charge = clamp(p.charge - ((i < 0 ? i * 0.9 : i) * DT) / (36 * p.ah), 0, 100)
  p.polarization += (i * p.r * 0.42 - p.polarization) * (1 - Math.exp(-DT / 6))
  if (p.charge < 1e-9) {
    p.charge = 0
    p.depleted = true
  }
}
