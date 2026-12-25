import { Vector3, Box3, Matrix4, Ray, BufferAttribute } from 'three'

var vertexA = new Vector3(),
  vertexB = new Vector3(),
  vertexC = new Vector3(),
  intersection = new Vector3(),
  ray = new Ray(),
  direction = new Vector3(),
  vertex = (t, A, e) => e.fromBufferAttribute(t, A)
function buildBoundsTree(t) {
  let A = t.attributes.position,
    e = t.index?.array || Uint32Array.from({ length: A.count }, (a, l) => l),
    i = Uint32Array.from({ length: e.length / 3 }, (a, l) => 3 * l),
    n = t.type === 'BoxGeometry'
  function s(a) {
    let l = a.box.makeEmpty()
    if (a.left) return l.union(s(a.left)).union(s(a.right))
    for (let c = a.lo; c < a.hi; c++) {
      let h = i[c]
      for (let d = h; d < h + 3; d++) l.expandByPoint(vertex(A, e[d], vertexA))
    }
    return l
  }
  function o(a, l) {
    let c = { lo: a, hi: l, box: new Box3(), left: null, right: null },
      { min: h, max: d } = s(c)
    if (l - a <= 10 || n) return c
    let u = d.x - h.x,
      f = d.y - h.y,
      g = d.z - h.z,
      m = u >= f && u >= g ? 0 : f >= g ? 1 : 2,
      p = 1.5 * (h.getComponent(m) + d.getComponent(m)),
      C = a
    for (let x = a; x < l; x++) {
      let B = i[x]
      A.getComponent(e[B], m) + A.getComponent(e[B + 1], m) + A.getComponent(e[B + 2], m) < p &&
        ((i[x] = i[C]), (i[C++] = B))
    }
    return (
      Math.min(l - C, C - a) < (l - a) * 0.06 && (C = (a + l) >>> 1),
      (c.left = o(a, C)),
      (c.right = o(C, l)),
      c
    )
  }
  let r = o(0, i.length)
  return {
    root: r,
    cube: n,
    order: i,
    p: A,
    ids: e,
    version: A.version,
    refit() {
      ;(s(r), (this.version = A.version))
    },
  }
}
function intersectsBox(t, A, e, i, n) {
  let s = t.min,
    o = t.max
  if (e.x === 0) {
    if (A.x < s.x || A.x > o.x) return false
  } else {
    let l = (s.x - A.x) / e.x,
      c = (o.x - A.x) / e.x
    if (((i = Math.max(i, Math.min(l, c))), (n = Math.min(n, Math.max(l, c))), n < i)) return false
  }
  if (e.y === 0) {
    if (A.y < s.y || A.y > o.y) return false
  } else {
    let l = (s.y - A.y) / e.y,
      c = (o.y - A.y) / e.y
    if (((i = Math.max(i, Math.min(l, c))), (n = Math.min(n, Math.max(l, c))), n < i)) return false
  }
  if (e.z === 0) return A.z >= s.z && A.z <= o.z
  let r = (s.z - A.z) / e.z,
    a = (o.z - A.z) / e.z
  return Math.min(n, Math.max(r, a)) >= Math.max(i, Math.min(r, a))
}
function intersectsMesh(t, A, e, i) {
  let n = ray.origin,
    s = ray.direction
  if (!intersectsBox(A.box, n, s, e, i)) return false
  if (t.cube) return true
  if (A.left) return intersectsMesh(t, A.left, e, i) || intersectsMesh(t, A.right, e, i)
  let { p: o, ids: r, order: a } = t,
    l = s.lengthSq()
  for (let c = A.lo; c < A.hi; c++) {
    let h = a[c]
    if (
      (vertex(o, r[h], vertexA),
      vertex(o, r[h + 1], vertexB),
      vertex(o, r[h + 2], vertexC),
      ray.intersectTriangle(vertexA, vertexB, vertexC, false, intersection))
    ) {
      let d = intersection.sub(n).dot(s)
      if (d >= e * l && d <= i * l) return true
    }
  }
  return false
}
export class SightTester {
  constructor() {
    ;((this.parts = []), (this.trees = /* @__PURE__ */ new Map()))
  }
  load({ parts: A, changed: e, retired: i }) {
    this.number = 0
    for (let n of i) this.trees.delete(n)
    for (let [n, s, o, r] of e) {
      let a = this.trees.get(n)
      if (a) ((a.p.array = s), a.refit())
      else {
        let l = new BufferAttribute(s, 3),
          c = buildBoundsTree({
            type: r ? 'BoxGeometry' : '',
            attributes: { position: l },
            index: o ? { array: o } : null,
          })
        this.trees.set(n, c)
      }
    }
    this.count = A.length
    for (let n = 0; n < this.count; n++) {
      let [s, o, r] = A[n],
        a = (this.parts[n] ??= { bounds: new Box3(), inverse: new Matrix4(), tree: null })
      ;(a.bounds.min.fromArray(r),
        a.bounds.max.fromArray(r, 3),
        a.inverse.fromArray(o).invert(),
        (a.tree = this.trees.get(s)))
    }
    return ((this.parts.length = this.count), this)
  }
  clear(A, e) {
    ;(this.number++, direction.subVectors(e, A))
    let i = direction.length()
    if (i < 0.03) return false
    let n = 0.026 / i,
      s = 1 - 2e-3 / i
    for (let o = 0; o < this.count; o++) {
      let r = this.parts[o]
      if (
        intersectsBox(r.bounds, A, direction, n, s) &&
        (ray.origin.copy(A).applyMatrix4(r.inverse),
        ray.direction.copy(e).applyMatrix4(r.inverse).sub(ray.origin),
        intersectsMesh(r.tree, r.tree.root, n, s))
      )
        return false
    }
    return true
  }
}
export function bestSightline(
  t,
  { kind: A, targets: e, offset: i, previous: n, nominal: s, tipNormal: r, tipThickness: a, minEyeX = -.216 },
) {
  let l = e.map((E) => new Vector3().fromArray(E)),
    c = A === 'pallet',
    h = new Vector3().fromArray(i),
    d = new Vector3().fromArray(s),
    u = n ? new Vector3().fromArray(n) : d,
    f = new Vector3(),
    g = new Vector3(),
    m = c ? [0.18, 0.14, 0.08, 0.11, 0.08, 0.14, 0.18] : [0.34, 0.08, 0.08, 0.34, 0.08, 0.08],
    p = c ? [0, 6, 1, 5, 3, 2, 4] : [0, 3, 1, 4, 2, 5],
    C = m.reduce((E, k) => E + k, 0) + 0.165,
    x = c ? null : new Vector3().fromArray(r),
    B = c ? null : l.map((E) => E.clone().addScaledVector(x, -a)),
    M = null
  function b(E, k = -1) {
    g.copy(E).add(h)
    let T = 0,
      L = 0,
      G = 0,
      V = C
    for (let O of p) {
      let U = !c && x.dot(l[O]) > x.dot(g) ? B[O] : l[O]
      if (!t.clear(g, U)) {
        if (((V -= m[O]), V <= k)) return null
        continue
      }
      ;((G |= 1 << O), (T += m[O]), ++L)
    }
    return ((c ? G & 3 && G & 96 : G & 7 && G & 56) && (T += 0.165), { mask: G, score: T, count: L })
  }
  function y(E, k, T) {
    if (
      E < minEyeX ||
      E > 0.178 ||
      k < 1.68 ||
      k > 2.04 ||
      Math.abs(E - d.x) > .092 || Math.abs(k - d.y) > .086 ||
      T < d.z - .0385 ||
      T > 0.206
    )
      return
    f.set(E, k, T)
    let L = f.distanceTo(u),
      V = f.distanceTo(d) * 3.2 + Math.min(.32, L * 1.2),
      O = M ? M.value + V + 1e-7 : -1
    if (O >= C) return
    let U = b(f, O)
    if (!U) return
    let P = U.score - V
    ;(!M || P > M.value + 1e-7) && (M = { ...U, value: P, eye: f.clone() })
  }
  // Start near the natural posture and the previous solution. Look for
  // small corrections before considering distant windows in the guard.
  y(...s)
  if (n) y(...n)
  if (minEyeX > d.x - .032) y(minEyeX, d.y, d.z)
  for (const side of [-1, 1]) {
    y(d.x + side * .043, d.y, d.z)
    y(d.x, d.y + side * .048, d.z)
    y(d.x + side * .059, d.y - .042, d.z - .023)
  }
  // Stay in the rear half of the operator space. Several elevations
  // around each lateral offset let the sightline clear the mast crossbars
  // without a large fore/aft movement.
  for (const dx of [0,-.032,.032,-.074,.074]) {
    for (const dy of [0,.033,-.033,.075,-.075]) {
      y(d.x + dx, d.y + dy, d.z)
      y(d.x + dx, d.y + dy, d.z - .038)
    }
  }
  {
    let { x: E, y: k, z: T } = M.eye
    for (let L of [-1, 1])
      (y(E + L * 0.023, k, T),
        y(E, k + L * 0.034, T),
        y(E, k, T + L * 0.035),
        y(E + L * 0.018, k - L * 0.024, T - 0.014))
  }
  M.count || M.eye.copy(d)
  let S = b(f.set(-0.035, 1.912, 0.136))
  return {
    eye: M.eye.toArray(),
    mask: M.mask,
    visible: M.count,
    home: S.count,
    total: l.length,
    rays: t.number,
  }
}
