// Cargo dimensions are from the pallet floor. The solver stores the height
// of the composite mass centre relative to the top of the fork pocket.
import { clamp, def, palletPocket } from './spec.js'
import { initTank } from './liquid.js'
import { sleeve } from './sleeves.js'
export const drumReach = 1.43
export const drumSizes = { min: 400, max: 640 } // Setup display in mm
export const gripperMass = 68
export const tools = {
  forks: { name: 'Standard forks', extra: 0 },
  extensions: { name: 'Extensions', extra: sleeve.mass },
  clamp: { name: 'Drum gripper', extra: gripperMass },
}
export const types = {
  cartons: { name: 'Cartons', height: 1.21, kg: 1100, y: 0.6 },
  crate: { name: 'Timber crate', height: 0.94, kg: 1470, y: 0.39 },
  drums: { name: 'Drum pair', height: 1.04, kg: 460, y: 0.45 },
  ibc: { name: 'Water tote', height: 1.16, kg: 560, y: 0.28 },
  drum: { name: 'Steel drum', height: 0.88, kg: 218, y: 0.44 - palletPocket },
}
export const cargoName = (p) => p?.cases ? (p.cases.length?p.cases.length+' case'+(p.cases.length===1?'':'s'):'Empty pallet') : p?.kind === 'chep' ? 'CHEP pallet' : p?.kind === 'salt' ? 'Fine salt' : types[p?.kind]?.name || 'Cartons'
export function configure(c) {
  if (!Object.hasOwn(tools, c.attachment)) c.attachment = 'forks'
  if (!Object.hasOwn(types, c.kind)) c.kind = 'cartons'
  if (c.attachment === 'clamp' || c.kind === 'drum' || c.spawn === 'drum') {
    c.attachment = 'clamp'
    c.spawn = 'drum'
    c.kind = 'drum'
    c.mass = clamp(c.mass || 218, 18, 350)
    c.drumDiameter = Number.isFinite(c.drumDiameter)
      ? clamp(Math.round(c.drumDiameter * 1000), drumSizes.min, drumSizes.max) / 1000
      : def.drumDiameter
    c.drumSide = c.drumSide === true
    c.drumStack = !c.drumSide && c.drumStack === true
    c.drumTopMass = Number.isFinite(c.drumTopMass)
      ? clamp(Math.round(c.drumTopMass), 18, 350)
      : def.drumTopMass
    c.cargoY = types.drum.y
    c.depth = 0.6
    c.lateral = 0
    c.height = c.drumSide ? c.drumDiameter / 2 - 0.02 : 0.6
    c.shift = c.extension = c.tilt = 0
    delete c.testSide
    delete c.testInsertion
  } else if (c.kind === 'ibc') {
    const p = initTank({}, c.fill)
    c.mass = p.mass
    c.fill = p.fill
    c.depth = 0.6
    c.lateral = 0
    c.cargoY = p.cargoY
  } else if (c.kind !== 'cartons') {
    c.cargoY = clamp(c.cargoY, 0.1, types[c.kind].height - palletPocket - 0.01)
  }
  return c
}
export function freight(kind, id, opts = {}) {
  const t = types[kind]
  const p = {
    kind,
    id,
    uid: 'lot-' + id,
    mass: t.kg,
    depth: 0.6,
    lateral: 0,
    cargoY: t.y,
    height: t.height,
    dx: 0,
    dz: 0,
    yaw: 0,
    ...opts,
  }
  if (kind === 'ibc') return initTank(p)
  // Matching box for an upright uniform cylinder. Each lateral variance
  // is R²/4. The pair adds its longitudinal spacing by parallel axes.
  if (kind === 'drum') {
    if (!(p.diameter > 0 && Number.isFinite(p.diameter))) p.diameter = def.drumDiameter
    p.inertiaW = p.inertiaD = Math.sqrt(3) * (p.diameter / 2)
    p.inertiaH = p.height
  } else if (kind === 'drums') {
    p.inertiaW = 0.54
    p.inertiaH = 0.91
    p.inertiaD = 1.13
  } else if (kind === 'crate') p.inertiaH = 0.89
  return p
}
export function bareTestPallet(cfg) {
  return (cfg.spawn === 'open' || (cfg.truck === '5500' && cfg.spawn === 'pick')) &&
    cfg.kind === 'cartons' && cfg.mass === def.palletKg
}
export function testFreight(cfg) {
  if (bareTestPallet(cfg))
    return freight('cartons',1000,{mass:29,cases:[],height:.15,inertiaH:.15,cargoY:-.045,
      runnerWidth:clamp(cfg.runnerWidth??.110,.032,.127)})
  return freight(cfg.kind, 1000, {
    mass: cfg.mass,
    depth: cfg.depth,
    cargoY: cfg.cargoY,
    lateral: cfg.lateral,
    fill: cfg.fill,
    ...(cfg.truck==='5500' && Number.isFinite(cfg.runnerWidth) ?
      {runnerWidth:clamp(cfg.runnerWidth,.032,.127)} : {}),
    ...(cfg.kind === 'drum' ? { diameter: cfg.drumDiameter } : {}),
  })
}
// Stable IDs survive sleeping, pickup, hand-off, placement and prediction.
// Keep the deterministic patterns independent of the physics clock.
export function rackFreight(slot, i) {
  const seed = (Math.imul(i + 53, 0x9e3779b1) >>> 0) ^ (slot.id * 197)
  const n = (seed >>> 4) % 16
  const kind = n === 1 || n === 13 ? 'ibc' : n < 5 ? 'crate' : n < 8 ? 'drums' : 'cartons'
  const kg =
    kind === 'crate'
      ? 820 + ((seed >>> 9) % 43) * 25
      : kind === 'drums'
        ? 190 + ((seed >>> 12) % 17) * 20
        : slot.mass
  const lateral = kind === 'crate' ? (((seed >>> 16) % 5) - 2) * 0.045 : 0
  const depth = kind === 'crate' ? 0.5 + ((seed >>> 11) % 5) * 0.05 : 0.6
  return freight(kind, slot.id, {
    ...slot,
    uid: 'bay-' + i,
    depth,
    lateral,
    cargoY: types[kind].y,
    mass: kg,
    fill: 20 + ((seed >>> 15) % 17) * 5,
  })
}
export function receiving(o, grip, delivery = 1) {
  const at = (i, kind, x, z, opts = {}) => freight(kind, 1200 + i, { x: o.x + x, y: 0, z: o.z - z, ...opts })
  if (grip)
    return [
      at(1, 'drum', -1.65, 3.8, { mass: 112, diameter: 0.44 }),
      at(2, 'drum', 1.65, 3.8, { mass: 285, diameter: 0.62 }),
      at(3, 'drums', -3.3, 3.8),
    ]
  // A new manifest changes gross masses and distribution, never the
  // starting pose. Replaying a delivery always yields identical cargo.
  if (delivery > 1) {
    let state = Math.imul(delivery, 0x9e3779b1) >>> 0
    function draw(n) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return Math.floor((state * n) / 4294967296)
    }
    return [
      at(1, 'crate', -1.7, 3.85, {
        mass: 650 + draw(54) * 25,
        lateral: (draw(13) - 6) * 0.03,
        depth: 0.4 + draw(9) * 0.05,
        cargoY: 0.28 + draw(8) * 0.05,
      }),
      at(2, 'drums', 1.7, 3.85, { mass: 150 + draw(36) * 10, depth: 0.5 + draw(11) * 0.02 }),
      at(3, 'cartons', -3.4, 3.85, {
        mass: 180 + draw(67) * 20,
        cargoY: 0.4 + draw(11) * 0.04,
        lateral: (draw(9) - 4) * 0.025,
      }),
      at(4, 'ibc', 3.4, 3.85, { fill: 10 + draw(19) * 5 }),
    ]
  }
  return [
    at(1, 'crate', -1.7, 3.85, { mass: 1680, lateral: 0.14, depth: 0.74, cargoY: 0.5 }),
    at(2, 'drums', 1.7, 3.85, { mass: 460 }),
    at(3, 'cartons', -3.4, 3.85, { mass: 310, cargoY: 0.71 }),
    at(4, 'ibc', 3.4, 3.85, { fill: 90 }),
  ]
}
