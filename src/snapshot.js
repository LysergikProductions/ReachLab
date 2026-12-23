import {unpackFragments} from './fragment.js'
// A transfer record for immediate postMessage. The browser clones this
// graph on send, preserving IEEE doubles, typed arrays and object aliases.
// Keep the solver's stock and awake orders distinct. The latter determines
// impulse order and cannot be reconstructed from a set of active flags.
import {installBodies,packBodies,unpackBodies} from './parkedBody.js'
import {packPush, unpackPush} from './pushback.js'
import { Matrix3, Quaternion, Vector3 } from 'three'
import { Sim } from './physics.js'
import { ForkFlex } from './flex.js'
import { CoastMeter } from './coast.js'
import { depot } from './spec.js'
import { palletBox, fixed } from './geometry.js'
import { saltFreight, mixedFreight, chepFreight, bedKeys } from './shipment.js'
import { rackFreight } from './freight.js'
import { trailerWorld } from './trailerWorld.js'

// The default manifests are just as reproducible as fixed rack stock.
// A non-default mass, a raised bed or a moved load sends its full state.
const rack = depot.pallets.map((slot, i) => palletBox(rackFreight(slot, i)))
rack.push(...chepFreight().map(palletBox), ...mixedFreight().map(palletBox), ...saltFreight().map(palletBox))
const slotFor = new Map(rack.map((b, i) => [b.p.uid, i]))
const fieldCount = rack.map(b => Object.keys(b.p).length)
function encodeBox(b) {
  // Untouched warehouse inventory is identical at both ends. Once moved,
  // even a sleeping load retains its complete pose and integration state.
  if (!b.body && !b.motion && !b.supported) {
    const i = slotFor.get(b.p.uid)
    const ref = rack[i]
    if (ref && ref.o.equals(b.o) && ref.q.equals(b.q) &&
        ref.a === b.a && ref.b === b.b && ref.c === b.c &&
        ref.e[0].equals(b.e[0]) && ref.e[1].equals(b.e[1]) && ref.e[2].equals(b.e[2])) {
      const p = b.p
      let same = true
      for (const key in ref.p) if (!Object.is(ref.p[key], p[key])) { same = false; break }
      if (same && Object.keys(p).length === fieldCount[i]) return i
    }
  }
  // Per-pose collision parts are a derivative cache. They can include
  // dozens of oriented boxes per pallet and are rebuilt lazily.
  const { p, o, q, e, a, b: halfHeight, c, body, motion, supported } = b
  return { p, o, q, e, a, b: halfHeight, c, body, motion, supported }
}
export function snapshot(s) {
  const index = b => b ? s.stock.indexOf(b) : -1
  return {
    ...s,
    push:packPush(s),
    parkBodies:packBodies(s), parked:s.parkBodies?null:s.parked,
    parkedWheels:s.parkBodies?null:s.parkedWheels,
    fixed: s.parked ? 'fleet' : s.fixed === undefined ? undefined : (s.fixed.at(-1)?.sprung || s.fixed === trailerWorld()) ? 'van' : s.fixed,
    stock: s.stock.map(encodeBox),
    awake: Array.from(s.awake, index),
    stackBox: index(s.stackBox),
    focusBox: index(s.focusBox),
    pickup: s.pickup && { ...s.pickup, box: index(s.pickup.box) },
    borne: s.borne?.map(part => ({ ...part, box: index(part.box) })) || null,
    near: null, events: [], trail: [], coastMeter: null,
  }
}

const vector = v => Object.assign(new Vector3(), v)
const quaternion = q => new Quaternion(q._x, q._y, q._z, q._w)
const matrix = m => new Matrix3().fromArray(m.elements)
const bodyVectors = ['c', 'com', 'v', 'omega', 'L', 'lastV', 'filteredAccel', 'shellAccel', 'lastShellV', 'drift']
const truckVectors = ['o', 'v', 'L', 'omega', 'demand', 'lastDeckVelocity', 'com', 'accel', 'lastV',
  'bodyV', 'displayCom', 'plumb', 'line', 'accBody', 'support']

function decodeBox(raw) {
  if (typeof raw === 'number') return palletBox({ ...rack[raw].p })
  const b = palletBox(raw.p)
  b.q = quaternion(raw.q)
  b.o.copy(raw.o)
  for (let i = 0; i < 3; i++) b.e[i].copy(raw.e[i])
  b.a = raw.a
  b.b = raw.b
  b.c = raw.c
  b.motion = raw.motion
  b.supported = raw.supported
  const body = b.body = raw.body
  if (body) {
    for (const k of bodyVectors) if (body[k]) body[k] = vector(body[k])
    body.localInv = matrix(body.localInv)
    if (body.inv) body.inv = matrix(body.inv)
  }
  return b
}
function restoreMass(m) {
  m.c = vector(m.c)
  if (m.rel) m.rel = vector(m.rel)
  if (m.I) m.I = matrix(m.I)
  if (m.inv) m.inv = matrix(m.inv)
  for (const p of m.parts) {
    p.pos = vector(p.pos)
    if (p.rotation) p.rotation = quaternion(p.rotation)
  }
}

export function restore(data) {
  // Direct calls in the same realm need the copy that postMessage normally makes.
  if (data.flex instanceof ForkFlex) data = structuredClone(data)
  const s = { __proto__: Sim.prototype, ...data }
  s.push=unpackPush(data.push)
  s.fragments=unpackFragments(data.fragments||[])
  s.spills=(data.spills||[]).map(c=>({...c,q:quaternion(c.q),v:vector(c.v),omega:vector(c.omega)}))
  if(data.parkBodies)installBodies(s,unpackBodies(data.parkBodies),s.dockBed?trailerWorld(...bedKeys.map(k=>s[k])):fixed)
  else if (data.fixed === 'fleet') {
    const methods=Object.getPrototypeOf(rack[0])
    s.parked=data.parked.map(b => ({__proto__:methods,...b,o:vector(b.o),e:b.e.map(vector)}))
    s.fixed=s.parked.concat(s.dockBed?trailerWorld(...bedKeys.map(k=>s[k])):fixed)
  } else if (data.fixed === 'van') s.fixed = trailerWorld(...bedKeys.map(k=>s[k]))
  else if (data.fixed) {
    const methods = Object.getPrototypeOf(rack[0])
    s.fixed = data.fixed.map(b => ({ __proto__: methods, ...b, o: vector(b.o), e: b.e.map(vector) }))
  }
  s.stock = data.stock.map(decodeBox)
  const box = i => s.stock[i] ?? null
  s.focusBox = box(data.focusBox)
  s.stackBox = box(data.stackBox)
  if (s.pickup) s.pickup.box = box(data.pickup.box)
  if (s.borne) for (const part of s.borne) part.box = box(part.box)
  s.awake = new Set(data.awake.map(box))
  s.coastMeter = new CoastMeter()
  for (const k of truckVectors) if (s[k]) s[k] = vector(s[k])
  s.q = quaternion(s.q)
  if (s.inv) s.inv = matrix(s.inv)
  s.flex = { __proto__: ForkFlex.prototype, ...s.flex, deck: quaternion(s.flex.deck), origin: vector(s.flex.origin) }
  restoreMass(s.mass)
  if (s.displayMass !== s.mass) restoreMass(s.displayMass)
  return s
}
