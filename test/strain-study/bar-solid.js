// Cartesian 27-node brick. Plane order is X-fastest, then Y, then Z.
// Internally E = 1, so the displacement vector in the solver is E*u.
// All quadrature and shape derivatives in this file apply to the solid,
// including the independent integration-point stress output.
const f64 = (n) => new Float64Array(n)
const gauss = [-Math.sqrt(0.6), 0, Math.sqrt(0.6)],
  weight = [5 / 9, 8 / 9, 5 / 9]
const shape = (a) => [(a * (a - 1)) / 2, 1 - a * a, (a * (a + 1)) / 2]
const derivative = (a) => [a - 0.5, -2 * a, a + 0.5]
const stations = [-1, 0, 1]
const reachSize = [30, 80, 864]

function gradients(dx, points) {
  let out = []
  for (let k = 0; k < 3; ++k)
    for (let j = 0; j < 3; ++j)
      for (let i = 0; i < 3; ++i) {
        let coords = [points[i], points[j], points[k]]
        let [x, y, z] = coords.map(shape),
          [a, b, c] = coords.map(derivative)
        let g = f64(81)
        for (let h = 0, m = 0; h < 3; ++h)
          for (let l = 0; l < 3; ++l)
            for (let n = 0; n < 3; ++n) {
              g[m++] = (2 * a[n] * y[l] * z[h]) / dx[0]
              g[m++] = (2 * x[n] * b[l] * z[h]) / dx[1]
              g[m++] = (2 * x[n] * y[l] * c[h]) / dx[2]
            }
        out.push({ g, coords, dv: ((dx[0] * dx[1] * dx[2]) / 8) * weight[i] * weight[j] * weight[k] })
      }
  return out
}

function brick({ gp, lambda, mu }) {
  const K = f64(81 * 81)
  for (const { g, dv } of gp)
    for (let i = 0; i < 81; i += 3)
      for (let j = 0; j < 81; j += 3) {
        let dot = mu * (g[i] * g[j] + g[i + 1] * g[j + 1] + g[i + 2] * g[j + 2])
        for (let a = 0; a < 3; ++a)
          for (let b = 0; b < 3; ++b) {
            K[(i + a) * 81 + j + b] +=
              dv * ((a === b ? dot : 0) + lambda * g[i + a] * g[j + b] + mu * g[i + b] * g[j + a])
          }
      }
  return K
}

// Use the same 3x3x3 element stiffness in every position in a single layer.
function layer(core) {
  let {
      mesh: [nx, ny],
      dims: [X],
      n,
      map,
    } = core,
    K = brick(core)
  let m = 3 * n,
    A = f64(m * m)
  for (let y = 0; y < ny; ++y)
    for (let x = 0; x < nx; ++x) {
      let base = 6 * (x + X * y)
      for (let i = 0; i < 81; ++i) {
        let r = (base + map[i]) * m + base
        for (let j = 0; j < 81; ++j) A[r + map[j]] += K[81 * i + j]
      }
    }
  return A
}

function cholesky(A, n) {
  for (let i = 0; i < n; ++i) {
    let r = n * i
    for (let j = 0; j <= i; ++j) {
      let q = n * j,
        a = A[r + j]
      for (let k = 0; k < j; ++k) a -= A[r + k] * A[q + k]
      if (i === j) {
        if (!(a > 0)) throw Error('Bar stiffness lost positive definiteness')
        A[r + j] = Math.sqrt(a)
      } else A[r + j] = a / A[q + j]
    }
  }
  return A
}
function down(L, f, offset, n) {
  for (let i = 0; i < n; ++i) {
    let a = f[offset + i],
      r = n * i
    for (let j = 0; j < i; ++j) a -= L[r + j] * f[offset + j]
    f[offset + i] = a / L[r + i]
  }
}
function up(L, f, offset, n) {
  for (let i = n - 1; i >= 0; --i) {
    let r = n * i,
      a = (f[offset + i] /= L[r + i])
    for (let j = 0; j < i; ++j) f[offset + j] -= a * L[r + j]
  }
}

// Eliminate the middle plane of one layer or the common plane of two
// substructures. Reuse its factorisation throughout the uniform grid.
// The two outer planes remain completely unconstrained.
function condense(K, n) {
  const m = 3 * n,
    t = 2 * n
  const L = f64(n * n),
    W = f64(t * n),
    S = f64(t * t)
  for (let i = 0; i < n; ++i) {
    let j = (n + i) * m + n
    L.set(K.subarray(j, j + n), i * n)
  }
  cholesky(L, n)
  for (let i = 0; i < t; ++i) {
    let a = (i < n ? i : i + n) * m,
      r = i * n
    W.set(K.subarray(a + n, a + 2 * n), r)
    down(L, W, r, n)
    for (let j = 0; j <= i; ++j) {
      let v = K[a + (j < n ? j : j + n)],
        s = j * n
      for (let k = 0; k < n; ++k) v -= W[r + k] * W[s + k]
      S[i * t + j] = S[j * t + i] = v
    }
  }
  return { L, W, S }
}

// Select a datum for the free solid using six orthogonal, distributed
// rigid modes on the two outer planes. These terms vanish for equilibrated
// loading. All physical restraints enter later as work-conjugate loads.
function datum(core, S) {
  let {
      n,
      dims: [X, Y],
    } = core,
    t = 2 * n
  const modes = Array.from({ length: 6 }, () => f64(t))
  for (let h = 0; h < 2; ++h)
    for (let j = 0; j < Y; ++j)
      for (let i = 0; i < X; ++i) {
        const x = (core.size[0] * i) / (X - 1) - core.size[0]/2,
          y = (core.size[1] * j) / (Y - 1) - core.size[1]/2,
          z = (h - 0.5) * core.size[2]
        const p = 3 * (i + X * j) + h * n
        for (let d = 0; d < 3; ++d) modes[d][p + d] = 1
        modes[3][p + 1] = -z
        modes[3][p + 2] = y
        modes[4][p] = z
        modes[4][p + 2] = -x
        modes[5][p] = -y
        modes[5][p + 1] = x
      }
  const A = S.slice()
  for (const v of modes) {
    const a = 10 / v.reduce((s, u) => s + u * u, 0)
    for (let i = 0; i < t; ++i) for (let j = 0; j < t; ++j) A[i * t + j] += a * v[i] * v[j]
  }
  return cholesky(A, t)
}

function factor(core) {
  const {
      mesh: [, , nz],
      n,
    } = core,
    order = [],
    blocks = new Map()
  function split(a, count) {
    let b = a + 1,
      c = a + 2 * count,
      left,
      right
    if (count > 1) {
      const h = Math.floor(count / 2)
      b = a + 2 * h
      left = split(a, h)
      right = split(b, count - h)
    }
    if (!blocks.has(count)) {
      let K
      if (count === 1) K = layer(core)
      else {
        K = f64(9 * n * n)
        for (let i = 0; i < 2 * n; ++i)
          for (let j = 0; j < 2 * n; ++j) {
            K[i * 3 * n + j] += left[i * 2 * n + j]
            K[(i + n) * 3 * n + j + n] += right[i * 2 * n + j]
          }
      }
      blocks.set(count, condense(K, n))
    }
    const { L, W, S } = blocks.get(count)
    order.push({ a: a * n, b: b * n, c: c * n, L, W })
    return S
  }
  const root = datum(core, split(0, nz))
  return (f) => {
    const u = f.slice(),
      last = u.length - n
    for (let step = 0; step < order.length; ++step) {
      const { a, b, c, L, W } = order[step]
      // End-face wrenches need only the final two-plane solve and back
      // substitution. Skip unloaded subtrees for narrow contacts as well.
      let nz = b
      while (nz < b + n && u[nz] === 0) ++nz
      if (nz === b + n) continue
      down(L, u, b, n)
      for (let i = 0, r = 0; i < 2 * n; ++i) {
        let v = 0
        for (let j = 0; j < n; ++j) v += W[r++] * u[b + j]
        u[i < n ? a + i : c + i - n] -= v
      }
    }
    const ends = f64(2 * n)
    ends.set(u.subarray(0, n))
    ends.set(u.subarray(last), n)
    down(root, ends, 0, 2 * n)
    up(root, ends, 0, 2 * n)
    u.set(ends.subarray(0, n))
    u.set(ends.subarray(n), last)
    for (let step = order.length - 1; step >= 0; --step) {
      const { a, b, c, L, W } = order[step]
      for (let i = 0, r = 0; i < 2 * n; ++i) {
        const v = u[i < n ? a + i : c + i - n]
        for (let j = 0; j < n; ++j) u[b + j] -= W[r++] * v
      }
      up(L, u, b, n)
    }
    return u
  }
}

let saved
export function solidCore(mesh, nu, size = reachSize) {
  const [nx, ny, nz] = mesh
  if (mesh.length !== 3 || mesh.some((n) => !Number.isInteger(n) || n < 1) || !(nu > -1 && nu < 0.5))
    throw RangeError('Invalid bar mesh or Poisson ratio')
  if (saved && saved.nu === nu && size.every((s,i)=>saved.size[i]===s) && mesh.every((n, i) => saved.mesh[i] === n)) return saved
  const dims = mesh.map((n) => 2 * n + 1),
    [X, Y, Z] = dims
  const dx = size.map((s, i) => s / mesh[i]),
    n = 3 * X * Y
  const map = []
  for (let k = 0; k < 3; ++k)
    for (let j = 0; j < 3; ++j)
      for (let i = 0; i < 3; ++i) {
        const p = 3 * (i + X * j) + k * n
        map.push(p, p + 1, p + 2)
      }
  const core = {
    mesh: mesh.slice(),
    size: size.slice(),
    dims,
    dx,
    n,
    dof: n * Z,
    map,
    nu,
    mu: 1 / (2 + 2 * nu),
    lambda: nu / ((1 + nu) * (1 - 2 * nu)),
    gp: gradients(dx, gauss),
    node: gradients(dx, stations),
  }
  core.solve = factor(core)
  saved = core
  return core
}

// Normalised 1D integrals of shape functions and their first moments.
// lo/hi are bar-centred. Cut long elements exactly at each patch edge.
function integrals(lo, hi, len, count) {
  const h = len / count,
    tol = 1e-8
  if (lo < -len / 2 - tol || hi > len / 2 + tol || hi < lo) throw RangeError('Bar patch falls off mesh')
  const out = Array.from({ length: 2 * count + 1 }, (_, i) => [i, 0, 0])
  if (lo === hi) {
    const cell = Math.min(count - 1, Math.max(0, Math.floor((lo + len / 2) / h)))
    const N = shape(2 * ((lo + len / 2) / h - cell) - 1)
    for (let i = 0; i < 3; ++i) out[2 * cell + i][1] = N[i]
  } else {
    for (let cell = 0; cell < count; ++cell) {
      const left = cell * h - len / 2,
        a = Math.max(lo, left),
        b = Math.min(hi, left + h)
      if (b <= a) continue
      for (let f = 0; f < 3; ++f) {
        const x = (a + b + (b - a) * gauss[f]) / 2
        const N = shape((2 * (x - left)) / h - 1)
        for (let i = 0; i < 3; ++i) {
          const v = out[2 * cell + i],
            w = (N[i] * weight[f] * (b - a)) / (2 * (hi - lo))
          v[1] += w
          v[2] += w * (x - (lo + hi) / 2)
        }
      }
    }
  }
  return out.filter((v) => Math.abs(v[1]) + Math.abs(v[2]) > 1e-15)
}

// Integral of each shape function times (1, x-xc, y-yc, z-zc) over
// the patch, divided by patch area or volume, keyed by base DOF.
export function footprint(core, lo, hi) {
  let [X, Y] = core.dims
  const [xs, ys, zs] = core.size.map((len, i) => integrals(lo[i], hi[i], len, core.mesh[i]))
  let rows = []
  for (let [k, z, e] of zs)
    for (let [j, y, b] of ys)
      for (let [i, x, a] of xs)
        rows.push([3 * (i + X * (j + Y * k)), x * y * z, a * y * z, x * b * z, x * y * e])
  return rows
}

// Full strain recovery with engineering shear. The independent Gauss
// stresses are never averaged. Nodal stresses are a volume-weighted
// recovery from the adjacent elements, exact here for uniform volumes.
function recover(g, u, s, p, lambda, mu) {
  let xx = 0,
    yy = 0,
    zz = 0,
    xy = 0,
    yz = 0,
    zx = 0
  for (let k = 0; k < 81; k += 3) {
    const x = g[k],
      y = g[k + 1],
      z = g[k + 2]
    const a = u[k],
      b = u[k + 1],
      c = u[k + 2]
    xx += x * a
    yy += y * b
    zz += z * c
    xy += y * a + x * b
    yz += z * b + y * c
    zx += x * c + z * a
  }
  const tr = lambda * (xx + yy + zz)
  s[p] += tr + 2 * mu * xx
  s[p + 1] += tr + 2 * mu * yy
  s[p + 2] += tr + 2 * mu * zz
  s[p + 3] += mu * xy
  s[p + 4] += mu * yz
  s[p + 5] += mu * zx
}
function equivalent(xyz, stress) {
  const vm = f64(xyz.length / 3)
  let stressMPa = -1,
    peakIndex = -1
  for (let i = 0, p = 0; i < vm.length; ++i, p += 6) {
    const x = stress[p],
      y = stress[p + 1],
      z = stress[p + 2]
    const v = (vm[i] = Math.sqrt(
      ((x - y) ** 2 + (y - z) ** 2 + (z - x) ** 2) / 2 +
        3 * (stress[p + 3] ** 2 + stress[p + 4] ** 2 + stress[p + 5] ** 2),
    ))
    if (v > stressMPa) {
      stressMPa = v
      peakIndex = i
    }
  }
  return {
    xyz,
    stress,
    vm,
    peakIndex,
    stressMPa,
    locationMm: Array.from(xyz.subarray(3 * peakIndex, 3 * peakIndex + 3)),
  }
}
function surface(X, Y, Z) {
  const tri = []
  function face(base, du, dv, cols, rows) {
    for (let j = 0; j < rows - 1; ++j)
      for (let i = 0; i < cols - 1; ++i) {
        const a = base + i * du + j * dv
        tri.push(a, a + du, a + du + dv, a, a + du + dv, a + dv)
      }
  }
  face(0, X, 1, Y, X)
  face(X * Y * (Z - 1), 1, X, X, Y)
  face(0, 1, X * Y, X, Z)
  face(X * (Y - 1), X * Y, 1, Z, X)
  face(0, X * Y, X, Z, Y)
  face(X - 1, X, X * Y, Y, Z)
  return new Uint32Array(tri)
}
export function barField(core, origin, E, eu) {
  const { mesh, dims, map, gp, node, dx, lambda, mu, dof } = core
  const [nx, ny, nz] = mesh,
    [X, Y, Z] = dims,
    M = 27 * nx * ny * nz
  const xyz = f64(dof),
    stress = f64(dof * 2),
    u = f64(dof),
    count = new Uint8Array(dof / 3)
  const gaussXYZ = f64(3 * M),
    gaussStress = f64(6 * M),
    e = f64(81)
  const low = core.size.map((a, i) => origin[i] - a / 2)
  let sample = 0
  for (let k = 0; k < nz; ++k)
    for (let j = 0; j < ny; ++j)
      for (let i = 0; i < nx; ++i) {
        const base = 6 * (i + X * (j + Y * k))
        for (let a = 0; a < 81; ++a) e[a] = eu[base + map[a]]
        for (let a = 0; a < 27; ++a, ++sample) {
          const p = base + map[3 * a],
            w = gp[a]
          ++count[p / 3]
          recover(node[a].g, e, stress, 2 * p, lambda, mu)
          recover(w.g, e, gaussStress, 6 * sample, lambda, mu)
          gaussXYZ[3 * sample] = low[0] + dx[0] * (i + (w.coords[0] + 1) / 2)
          gaussXYZ[3 * sample + 1] = low[1] + dx[1] * (j + (w.coords[1] + 1) / 2)
          gaussXYZ[3 * sample + 2] = low[2] + dx[2] * (k + (w.coords[2] + 1) / 2)
        }
      }
  let maxDispMm = 0,
    maxTwistRad = 0,
    min = Infinity,
    max = -Infinity
  const twist = f64(Z),
    torque = f64(Z),
    simpson = (i, n) => (i === 0 || i === n - 1 ? 1 : i % 2 ? 4 : 2)
  for (let k = 0, p = 0; k < Z; ++k) {
    let den = 0
    for (let j = 0; j < Y; ++j)
      for (let i = 0; i < X; ++i, p += 3) {
        const x = (dx[0] * i) / 2 - core.size[0]/2,
          y = (dx[1] * j) / 2 - core.size[1]/2
        xyz[p] = origin[0] + x
        xyz[p + 1] = origin[1] + y
        xyz[p + 2] = low[2] + (dx[2] * k) / 2
        for (let h = 0; h < 3; ++h) u[p + h] = eu[p + h] / E
        for (let h = 0; h < 6; ++h) stress[2 * p + h] /= count[p / 3]
        maxDispMm = Math.max(maxDispMm, Math.hypot(u[p], u[p + 1], u[p + 2]))
        const w = (simpson(i, X) * simpson(j, Y) * dx[0] * dx[1]) / 36
        twist[k] += w * (x * u[p + 1] - y * u[p])
        den += w * (x * x + y * y)
        torque[k] += w * (x * stress[2 * p + 4] - y * stress[2 * p + 5])
      }
    twist[k] /= den
    maxTwistRad = Math.max(maxTwistRad, Math.abs(twist[k]))
    min = Math.min(min, twist[k])
    max = Math.max(max, twist[k])
  }
  return {
    ...equivalent(xyz, stress),
    gauss: equivalent(gaussXYZ, gaussStress),
    mesh: mesh.slice(),
    dims: dims.slice(),
    tri: surface(X, Y, Z),
    u,
    origin,
    maxDispMm,
    twist,
    torque,
    maxTwistRad,
    twistRangeRad: [min, max],
  }
}

// Reassemble K u from the original elements, independently of condensation.
export function barAudit(core, eu, f, E) {
  const {
    mesh: [nx, ny, nz],
    dims: [X, Y],
    map,
  } = core
  const K = brick(core),
    internal = f64(core.dof)
  for (let k = 0; k < nz; ++k)
    for (let j = 0; j < ny; ++j)
      for (let i = 0; i < nx; ++i) {
        const base = 6 * (i + X * (j + Y * k))
        for (let a = 0; a < 81; ++a) {
          let v = 0
          for (let b = 0; b < 81; ++b) v += K[81 * a + b] * eu[base + map[b]]
          internal[base + map[a]] += v
        }
      }
  let force = 0,
    residual = 0,
    energy = 0,
    work = 0
  for (let i = 0; i < f.length; ++i) {
    force += f[i] ** 2
    residual += (internal[i] - f[i]) ** 2
    energy += internal[i] * eu[i]
    work += f[i] * eu[i]
  }
  return {
    relative: Math.sqrt(residual / (force || 1)),
    energyJ: energy / (2000 * E),
    fullLoadWorkJ: work / (1000 * E),
  }
}
