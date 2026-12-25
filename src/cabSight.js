// Both the worker and local fallback use the same sampled truck geometry.
import { SightTester, bestSightline } from './sightSolver.js'
import { Vector3, Matrix4, Box3 } from 'three'
import { placeInCab } from './cab.js'
import { travelPose } from './cabTurn.js'
import { forkMinimum } from './forkmesh.js'
import { tipLocal, toe } from './flex.js'
import { sleeve } from './sleeves.js'
import { clamp } from './spec.js'
import { forkRot, face, loadBase, loadRot, up } from './inertia.js'
import { isBlockPallet, blockX, halfDepth, halfWidth } from './palletDims.js'
function sightTargets(t) {
  if (t.flex.clamp || t.jaws) return null
  let A = t.load ? null : t.pickup?.box,
    e = t.load || A?.p
  if (!e) {
    let m = forkRot(t),
      p = face(t, m),
      C = (x) => tipLocal(t, x).applyQuaternion(m).add(p)
    return { kind: 'tips', points: [C(-1), C(1)] }
  }
  if (e.kind === 'drum') return null
  let i = A ? t.local(new Vector3(e.x, e.y, e.z)) : loadBase(t),
    n = A ? t.q.clone().invert().multiply(A.q) : loadRot(t),
    s = new Vector3(1, 0, 0).applyQuaternion(n),
    o = new Vector3(0, 0, 1).applyQuaternion(n),
    r = Math.abs(s.z) > Math.abs(o.z),
    a = r ? s : o,
    l = r ? o : s,
    c = r ? halfDepth(e) : halfWidth(e),
    h = r ? halfWidth(e) : halfDepth(e)
  ;(i.addScaledVector(a, a.z > 0 ? -h : h), l.x < 0 && l.negate())
  let d = isBlockPallet(e) ? blockX / 2 : 0.055,
    u = r ? (2 * c) / 3 : c - d,
    f = r ? c / 3 : 0.8 * d
  return { kind: 'pallet', points: [-c, -u, -f, 0, f, u, c].map((m) => i.clone().addScaledVector(l, m)) }
}
var instanceMatrix = new Matrix4(),
  isOpaque = (t) =>
    t.isMesh &&
    t.material?.visible !== false &&
    (!t.material?.transparent || (t.material.opacity >= 0.85 && t.material.depthWrite)),
  SightScene = class {
    constructor() {
      ;((this.parts = []),
        (this.known = /* @__PURE__ */ new Map()),
        (this.region = new Box3()),
        (this.toCab = new Matrix4()),
        (this.mat = new Matrix4()),
        (this.bounds = new Box3()))
    }
    add(A, e) {
      let i = A.attributes.position
      if (!i?.count) return
      ;(!A.boundingBox || (A.userData.bend && this.known.get(A.id)?.version !== i.version)) &&
        A.computeBoundingBox()
      let n = this.bounds.copy(A.boundingBox).applyMatrix4(e)
      if (!n.intersectsBox(this.region)) return
      let s = this.known.get(A.id)
      ;((!s || s.version !== i.version) &&
        (this.changed.push([A.id, i.array, s ? null : A.index?.array, A.type === 'BoxGeometry']),
        this.known.set(A.id, (s = { version: i.version }))),
        (s.last = this.frame),
        this.parts.push([A.id, e.toArray(), [...n.min, ...n.max]]))
    }
    mesh(A) {
      if (isOpaque(A)) {
        if ((this.mat.multiplyMatrices(this.toCab, A.matrixWorld), !A.isInstancedMesh))
          return this.add(A.geometry, this.mat)
        for (let e = 0; e < A.count; e++)
          (A.getMatrixAt(e, instanceMatrix), this.add(A.geometry, instanceMatrix.premultiply(this.mat)))
      }
    }
    collect(A, e, i) {
      ;((this.parts = []),
        (this.changed = []),
        (this.frame = (this.frame || 0) + 1),
        this.region.set(
          placeInCab(new Vector3(-0.28, 1.62, -0.185), e),
          placeInCab(new Vector3(0.245, 2.1, 0.22), e),
        ))
      for (let r of i) this.region.expandByPoint(r)
      this.region.expandByScalar(0.035)
      let n = A.truck.g
      ;(n.updateWorldMatrix(true, true),
        this.toCab.copy(n.matrixWorld).invert(),
        n.traverseVisible((r) => this.mesh(r)))
      let s = A.depot
      if (s) {
        let r = this.bounds.copy(this.region).applyMatrix4(n.matrixWorld).clone()
        if (s.racks && s.rackBounds.intersectsBox(r)) {
          // The narrow sight volume typically intersects one half aisle.
          // Avoid unpacking distant instances on every cab camera scan.
          for (const {root,bounds} of s.rackSections || [{root:s.racks,bounds:s.rackBounds}]) {
            if (!bounds.intersectsBox(r)) continue
            root.updateWorldMatrix(true,true)
            root.traverse(a => this.mesh(a))
          }
        }
        for (let a of s.items || []) {
          let l = a.b
          if (!l || !a.node.visible) continue
          let { o: c, a: h, b: d, c: u } = l,
            f = r.min,
            g = r.max
          if (!(
            c.x + h < f.x ||
            c.x - h > g.x ||
            c.y + d < f.y ||
            c.y - d > g.y ||
            c.z + u < f.z ||
            c.z - u > g.z
          )) {
            ;(a.node.updateWorldMatrix(true, true), a.node.traverseVisible((m) => this.mesh(m)))
            for (let m of a.parts)
              !isOpaque(m.batch) ||
                m.i >= m.batch.count ||
                (m.batch.getMatrixAt(m.i, instanceMatrix),
                this.add(m.batch.geometry, instanceMatrix.premultiply(this.toCab)))
          }
        }
      }
      let o = []
      for (let [r, a] of this.known) this.frame - a.last > 45 && (this.known.delete(r), o.push(r))
      return { parts: this.parts, changed: this.changed, retired: o }
    }
  }
var minimumEye = new Vector3(-0.255, 1.635, -0.172),
  maximumEye = new Vector3(0.233, 2.092, 0.206)
function smoothStep(t, A, e) {
  let i = clamp((t - A) / (e - A), 0, 1)
  return i * i * (3 - 2 * i)
}
function forkClearance(t) {
  let A = up.clone().applyQuaternion(t.q.clone().invert()),
    e = forkRot(t)
  return face(t, e).sub(placeInCab(travelPose(t).eye, t)).dot(A) + forkMinimum(t.flex, A.applyQuaternion(e.invert()))
}
function createSightWorker() {
  if (typeof Worker === 'undefined' || typeof __SIGHT_CODE__ !== 'string') return null
  const url = URL.createObjectURL(new Blob([__SIGHT_CODE__], { type: 'text/javascript' }))
  try {
    return new Worker(url, {name: 'ReachLab cab sightlines'})
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Give both trucks the same range of body motion over their individual
// lift envelopes. Positive Z is rearward in the cab. Stay inside the same
// eye box as manual lean, including the 4250's offset operator stance.
export function naturalEye(s) {
  const eye = travelPose(s).eye
  const start = placeInCab(eye.clone(),s).y
  const rise = smoothStep(s.h, start, s.spec.lift)
  // Stay on the same side of the guard with or without a pallet,
  // including the instant the load transfers to a rack.
  const loaded = !!(s.load || s.pickup?.box)
  const x = s.dock ? (loaded ? .115 : .102) : eye.x + .026
  const y = s.dock ? (loaded ? 1.838 : 1.794) : (loaded ? 1.796 : 1.816)
  // A slight dip near the 4250's top stop opens the gap under the
  // last guard rib, exposing more of the underside behind the edge.
  const drop = .064 * rise + (s.dock ? .034 * smoothStep(rise, .7, 1) : 0)
  // The Reach starts forward to see over the backrest. As tracking
  // engages, lean back under the guard, then follow the lift upwards.
  const back = s.dock ? eye.z : .122
  return new Vector3(x, y - drop, back + (.204 - back) * rise)
}
function visibilityPoints(t, A, e = placeInCab(travelPose(t).eye, t)) {
  if (A.kind === 'pallet') return A.points
  let i = forkRot(t),
    n = new Vector3(0, -(t.flex.extended ? sleeve.toe : toe), 0).applyQuaternion(i),
    s = new Vector3(0, 1, 0).applyQuaternion(i)
  return A.points.flatMap((o) => {
    let r = o.clone()
    e && s.dot(o) > s.dot(e) && r.add(n)
    let a = t.flex.extended ? 0.028 : 0.018
    return [r, r.clone().setX(r.x - a), r.clone().setX(r.x + a)]
  })
}
function scanRequest(t, A, e, i, n) {
  let s = visibilityPoints(e, i, null),
    o = new Vector3(0, 1, 0).applyQuaternion(forkRot(e)).toArray(),
    r = e.flex.extended ? sleeve.toe : toe,
    a = naturalEye(e).toArray()
  return {
    kind: i.kind,
    // A previous clear ray near centre must not pull the operator
    // across the cab as the solver tries different gaps in the guard.
    minEyeX: e.cfg?.truck === '7500' ? a[0] - .016 : undefined,
    tipNormal: o,
    tipThickness: r,
    targets: s.map((l) => l.toArray()),
    previous: n,
    nominal: a,
    offset: placeInCab(new Vector3(), e).toArray(),
    monitor: A.monitor?.size,
    scene: t.collect(A, e, s),
  }
}
// Critically damped motion with bounded acceleration. Integrating short
// substeps preserves velocity through a new scan, reversals and stalls.
function followAxis(position, goal, key, motion, frequency, speed, acceleration, dt) {
  let v = motion[key]
  const count = Math.max(1, Math.ceil(dt * 120))
  const h = dt / count
  for (let i = 0; i < count; i++) {
    const error = goal - position
    const a = clamp(frequency * (frequency * error - 2 * v), -acceleration, acceleration)
    const next = clamp(v + h * a, -speed, speed)
    position += .5 * (v + next) * h
    v = next
  }
  if (Math.abs(position - goal) < 1e-5 && Math.abs(v) < 1e-4) {
    position = goal
    v = 0
  }
  motion[key] = v
  return position
}

// Aim a little below the load at height. Keep room in the lower frame for
// the cab monitor without losing the working edge at a narrow FOV.
function frameLift(view, s, eye, target, yaw) {
  const half = clamp(view.cabFov * view.zoom, 32, 110) * Math.PI / 360
  const pitch = Math.atan2(target.y, Math.hypot(target.x, target.z))
  const normal = pitch + .036 * Math.min(1, half / .672)
  const panel = s.dock ? view.truck?.deck?.dockDisplay : view.truck?.deck?.display
  if (!panel || !view.truck.g) return normal
  const lowerEdge = panel.screen.localToWorld(new Vector3(0, -.5, 0))
  const relative = view.truck.g.worldToLocal(lowerEdge).sub(eye)
  const depth = -relative.z * Math.cos(yaw) - relative.x * Math.sin(yaw)
  const framed = Math.atan2(relative.y, Math.max(.1,depth)) + .49 * half
  return Math.max(pitch - (s.dock ? .5 : .65) * half, Math.min(normal, framed))
}
export class CabSight {
  constructor(A = createSightWorker) {
    ;((this.factory = A), (this.scene = new SightScene()), (this.manual = false), this.reset())
  }
  reset() {
    ;((this.serial = (this.serial || 0) + 1),
      (this.lastKey = null),
      (this.rescan = false),
      (this.weight = 0),
      (this.commanded = false),
      (this.kind = null),
      (this.wait = 0),
      (this.last = null),
      (this.motion = { x: 0, y: 0, z: 0, look: 0, tilt: 0 }),
      (this.manual = false),
      (this.active = false),
      (this.delta = 0))
  }
  status(A) {
    let e = document.getElementById('sightStatus')
    if (((e.hidden = !A.autoSight), e.hidden)) return
    let i = this.kind === 'pallet' ? 'Pallet edge' : 'Fork tips',
      n = 'Finding a sightline\u2026'
    ;(A.current?.jaws
      ? (n = 'Inactive with drum gripper')
      : A.cabTurn?.motion
        ? (n = 'Turning in cab\u2026')
        : this.weight
          ? this.manual
            ? (n = 'Manual view \xB7 lift, lower or press Home to resume')
            : !this.active && Math.cos(A.look) < 0
              ? (n = 'Waiting for forward view')
              : this.last &&
                (n = this.last.visible
                  ? i + ' \xB7 ' + this.last.visible + ' of ' + this.last.total + ' clear at target pose'
                  : i + ' hidden \xB7 holding aim')
          : (n = 'Below eye level \xB7 free view'),
      e.textContent !== n && (e.textContent = n))
  }
  release() {
    ;(this.reset(), (this.manual = true))
  }
  operatorLift(A, e, i) {
    !this.manual ||
      !e ||
      A.tip ||
      (A.powerLoss && !A.lowerOnly) ||
      ((A.deadmanTime || A.powerLoss) && (e > 0 || A.deadmanTime > A.cfg.deadmanDelay)) ||
      (e * A.liftFlow > 0 && Math.sign(e) * (A.h - i) > 1e-9 && (this.commanded = true))
  }
  connect() {
    if (!(this.worker || this.local)) {
      try {
        this.worker = this.factory()
      } catch {}
      if (!this.worker) {
        this.local = new SightTester()
        return
      }
      ;((this.worker.onmessage = (A) => {
        ;((this.busy = false), this.sent === this.serial && ((this.last = A.data), (this.view.dirty = true)))
      }),
        (this.worker.onmessageerror = this.worker.onerror =
          (A) => {
            ;(A.preventDefault(),
              this.worker.terminate(),
              (this.worker = null),
              (this.local = new SightTester()),
              (this.scene = new SightScene()),
              (this.busy = false),
              (this.lastKey = null),
              (this.view.dirty = true))
          }))
    }
  }
  scan(A, e, i) {
    if (this.busy || this.wait > 0) return
    let n = [
      i.kind,
      A.monitor?.size,
      e.revision,
      Math.round(e.o.x * 40),
      Math.round(e.o.z * 40),
      Math.round(e.yaw() * 80),
      Math.round(e.h * 250),
      Math.round(e.reach * 150),
      Math.round(e.tilt * 10),
      ...i.points.flatMap((o) => [Math.round(o.x * 150), Math.round(o.y * 150), Math.round(o.z * 150)]),
    ].join('/')
    if (this.lastKey === n) return
    this.connect()
    let s = scanRequest(this.scene, A, e, i, this.last?.eye ?? A.eye.toArray())
    ;((this.lastKey = n),
      (this.wait = this.worker ? 0.083 : 0.16),
      this.worker
        ? ((this.view = A), (this.sent = this.serial), (this.busy = true), this.worker.postMessage(s))
        : (this.last = bestSightline(this.local.load(s.scene), s)))
  }
  tick(A, e, i, n, s = false) {
    if (((this.delta = 0), this.sim !== e && (this.reset(), (this.sim = e)), A.mode !== 'Cab')) return
    if (n || A.cabTurn.motion || e.tip) {
      if (A.cabTurn.manualGlance && this.manual && !e.tip && A.autoSight) return
      ;(this.active || this.manual) && this.reset()
      return
    }
    if (!A.autoSight || e.jaws) {
      ;(this.active || this.manual) && this.reset()
      return
    }
    let o = smoothStep(forkClearance(e), 1e-9, .255)
    if ((!!o != !!this.weight && (A.dirty = true), (this.weight = o), !(!o && !this.active))) {
      if (this.manual) {
        if (!this.commanded || A.drag || s) return
        ;((this.manual = this.commanded = false),
          A.cabTurn.manualGlance && A.cabTurn.reset(),
          (A.look = Math.atan2(Math.sin(A.look), Math.cos(A.look))),
          (A.dirty = true))
      } else if (!this.active && Math.cos(A.look) < 0) return
      ;((this.delta = Math.min(1 / 15, i)),
        (this.wait = Math.max(0, this.wait - i)),
        ((!this.lastKey && !this.busy) || (this.rescan && this.wait === 0 && !this.busy)) && (A.dirty = true))
    }
  }
  apply(view, sim) {
    const dt = this.delta
    this.delta = 0
    if (!dt || this.manual || sim.tip) return
    const target = this.weight && view.autoSight ? sightTargets(sim) : null
    if (target?.kind !== this.kind) {
      this.serial++
      this.last = null
      this.lastKey = null
      this.rescan = false
      this.kind = target?.kind
      this.wait = 0
    }
    if (!target && !this.active) return
    this.active = true
    const prior = view.eye.clone(), oldYaw = view.look, oldPitch = view.tilt
    const {eye:posture, look:restYaw, tilt:restPitch} = travelPose(sim, view.cabFov)
    const weight = this.weight
    if (target) {
      this.rescan = this.busy || this.wait > 0
      this.scan(view, sim, target)
      // Favour the steady lean during a lift. Settle toward the tested
      // sightline when the carriage slows and the gap stays put.
      const aim = naturalEye(sim)
      if (this.last?.visible) {
        const candidate = new Vector3().fromArray(this.last.eye)
        const moving = smoothStep(Math.abs(sim.liftFlow ?? 0), .03, .25)
        aim.lerp(candidate, 1 - .93 * moving)
      }
      posture.lerp(aim,weight)
    }
    const motion = this.motion
    for (const axis of ['x','y','z']) {
      const side = axis === 'x'
      // Allow the longer climb back to the high 7500 travel stance.
      const rise = axis === 'y' && !target && sim.cfg.truck === '7500'
      view.eye[axis] = followAxis(view.eye[axis], posture[axis], axis, motion,
        7.5, side ? .19 : rise ? .205 : .155, side ? .66 : .52, dt)
    }
    view.eye.clamp(minimumEye, maximumEye)
    let yaw = restYaw, pitch = restPitch
    if (target) {
      const points = target.points
      const eye = placeInCab(view.eye.clone(), sim)
      const centre = points[0].clone().lerp(points.at(-1),.5).sub(eye)
      yaw += (clamp(Math.atan2(-centre.x,-centre.z),-.57,.57) - restYaw) * weight
      // Give the side-mounted 4250 screen room beside the steering
      // overlay. Fade out the bias when the operator zooms in.
      if (sim.dock) yaw += .176 *
        smoothStep(view.cabFov * view.zoom, 45, 76) * weight
      const goal = frameLift(view, sim, eye, centre, yaw)
      pitch += (clamp(goal, -.79, 1.4) - restPitch) * weight
    }
    const delta = oldYaw - yaw
    const unwrapped = Math.abs(delta) <= Math.PI ? oldYaw : yaw + Math.atan2(Math.sin(delta),Math.cos(delta))
    view.look = followAxis(unwrapped,yaw,'look',motion,9,.85,2.8,dt)
    view.tilt = followAxis(oldPitch,pitch,'tilt',motion,10,.96,3.1,dt)
    const moved = prior.distanceToSquared(view.eye)>1e-14 || oldYaw!==view.look || oldPitch!==view.tilt
    if (moved) view.dirty = true
    if (!target && !moved) this.active = false
  }
}
