// Local, one-way, small-strain solid submodel of the two fork bars.
// Adapted from CarriageLab 02.1 for independent fork forces and 542 mm
// pitch. X is forward, Y is up, Z to the operator's right. See README.md.
const g = 9.80665, pitch = 542
import { solidCore, footprint, barField, barAudit } from './bar-solid.js'
const f64 = (n) => new Float64Array(n)
const plus = (a, b) => a.map((v, i) => v + b[i])
const minus = (a, b) => a.map((v, i) => v - b[i])
const scale = (a, s) => a.map((v) => v * s)
const dot = (a, b) => {
  let d = 0
  for (let i = 0; i < a.length; ++i) d += a[i] * b[i]
  return d
}
function axpy(a, b, s = 1) {
  for (let i = 0; i < a.length; ++i) a[i] += s * b[i]
  return a
}
function combination(...terms) {
  const out = f64(terms[0][0].length)
  for (const [v, s] of terms) axpy(out, v, s)
  return out
}

// Dense equilibrium/compliance system. The off-diagonal blocks are
// rigid-mode work coefficients, hence partial pivoting, not Cholesky.
function solveDense(matrix, b) {
  const n = b.length
  for (let i = 0; i < n; ++i) {
    let row = i
    for (let j = i + 1; j < n; ++j) if (Math.abs(matrix[j][i]) > Math.abs(matrix[row][i])) row = j
    const a = matrix[row]
    if (!(Math.abs(a[i]) > 1e-15)) throw Error('Singular guide/post system')
    matrix[row] = matrix[i]
    matrix[i] = a
    const f = b[row]
    b[row] = b[i]
    b[i] = f
    for (let j = i + 1; j < n; ++j) {
      const ratio = matrix[j][i] / a[i]
      for (let k = i + 1; k < n; ++k) matrix[j][k] -= ratio * a[k]
      b[j] -= ratio * f
    }
  }
  for (let i = n - 1; i >= 0; --i) {
    for (let j = i + 1; j < n; ++j) b[i] -= matrix[i][j] * b[j]
    b[i] /= matrix[i][i]
  }
  return b
}

function patch(core, origin, name, kind, lo, hi) {
  const rows = footprint(core, minus(lo, origin), minus(hi, origin))
  return { name, kind, lo, hi, rows }
}
function traction(core, { rows }, [x, y, z], slopeX = 0) {
  const f = f64(core.dof)
  for (const [i, v, a] of rows) {
    const w = v + a * slopeX
    f[i] = x * w
    f[i + 1] = y * w
    f[i + 2] = z * w
  }
  return f
}

function resultant(core, f) {
  const [X, Y, Z] = core.dims
  let fx = 0,
    fy = 0,
    fz = 0,
    mx = 0,
    my = 0,
    mz = 0
  for (let k = 0, p = 0; k < Z; ++k)
    for (let j = 0; j < Y; ++j)
      for (let i = 0; i < X; ++i, p += 3) {
        const x = (core.size[0] * i) / (X - 1) - core.size[0]/2,
          y = (core.size[1] * j) / (Y - 1) - core.size[1]/2,
          z = (core.size[2] * k) / (Z - 1) - core.size[2]/2
        const a = f[p],
          b = f[p + 1],
          c = f[p + 2]
        fx += a
        fy += b
        fz += c
        mx += y * c - z * b
        my += z * a - x * c
        mz += x * b - y * a
      }
  return { forceN: [fx, fy, fz], momentNmm: [mx, my, mz] }
}

function rigid(core) {
  const [X, Y, Z] = core.dims
  const r = Array.from({ length: 6 }, () => f64(core.dof))
  for (let k = 0, p = 0; k < Z; ++k)
    for (let j = 0; j < Y; ++j)
      for (let i = 0; i < X; ++i, p += 3) {
        const x = (core.size[0] * i) / (X - 1) - core.size[0]/2,
          y = (core.size[1] * j) / (Y - 1) - core.size[1]/2,
          z = (core.size[2] * k) / (Z - 1) - core.size[2]/2
        r[0][p] = r[1][p + 1] = r[2][p + 2] = 1
        r[3][p + 1] = -z / 432
        r[3][p + 2] = y / 432
        r[4][p] = z / 432
        r[4][p + 2] = -x / 432
        r[5][p] = -y / 40
        r[5][p + 1] = x / 40
      }
  return r
}

// Work-conjugate mean displacements and least-squares rotations on the
// whole 28 x 80 end attachment. Transport these from the patch centre
// to the upright centreline (X=89, Z=shift ±426) by rigid offsets.
function attachment(core, origin, side) {
  const [, cy, shift] = origin,
    z = shift + side * 432
  const area = patch(core, origin, 'Backrest upright', 'tie', [66, cy - 40, z], [94, cy + 40, z])
  const [tx, ty, tz, rx, ry, rz] = Array.from({ length: 6 }, () => f64(core.dof))
  for (const [i, v, x, y] of area.rows) {
    tx[i] = ty[i + 1] = tz[i + 2] = v
    rx[i + 2] = (y * 12) / 80 ** 2
    ry[i + 2] = (-x * 12) / 28 ** 2
    rz[i] = (-y * 12) / (28 ** 2 + 80 ** 2)
    rz[i + 1] = (x * 12) / (28 ** 2 + 80 ** 2)
  }
  const dx = 9,
    dz = -side * 6
  const ux = combination([tx, 1], [ry, dz]),
    uy = combination([ty, 1], [rz, dx], [rx, -dz])
  const uz = combination([tz, 1], [ry, -dx])
  return { area, ux, uy, uz, rx, ry, rz, tx, ty }
}
function rectangularJ(a, b) {
  let sum = 0
  for (let n = 1; n < 40; n += 2) sum += Math.tanh((Math.PI * n * a) / (2 * b)) / n ** 5
  return ((a * b ** 3) / 3) * (1 - (192 * b * sum) / (a * Math.PI ** 5))
}

// Changes in slide position move the bearing integrals but leave every
// upright load pattern fixed in material coordinates.
const uprightResponses = new WeakMap()
function reflectVector(core, v, sign) {
  const out = f64(v.length)
  for (let p = 0; p < v.length; p += core.n) {
    const q = v.length - p - core.n
    for (let j = 0; j < core.n; j += 3) {
      out[p + j] = sign * v[q + j]
      out[p + j + 1] = sign * v[q + j + 1]
      out[p + j + 2] = -sign * v[q + j + 2]
    }
  }
  return out
}
function system(core, shift, guideWidthScale, postScale) {
  const origins = [
    [79, -143, shift],
    [79, -470, shift],
  ]
  const columns = [],
    guides = [],
    ends = []
  function guide(bar, name, lo, hi, dir, slopeX = 0) {
    const area = patch(core, origins[bar], name, 'bearing', lo, hi)
    const f = traction(core, area, dir, slopeX)
    guides.push({ bar, area, f, column: columns.length })
    columns.push({ D: bar ? [null, f] : [f, null], flexibility: 0 })
  }
  // Unit-E beam flexibilities. All column coefficients have the units
  // of a force. The rotation columns use a 40 mm reference arm.
  const L = 327,
    r = 40,
    G = core.mu,
    A = 46 * 24,
    Ix = (A * 24 ** 2) / 12,
    Iz = (A * 46 ** 2) / 12
  const shear = (I) => L ** 3 / (12 * I) + L / ((5 / 6) * G * A)
  for (const s of [-1, 1]) {
    // The actual liner is X=60..82. Its overlap with the prismatic
    // section is 64..82. A linear distribution puts its centroid at 71.
    const z = s * 201
    guide(0, 'Shelf pad', [64, -183, z - 56], [82, -183, z + 56], [0, 1, 0], -2 / 27)
    function band(bar, name, edge, width, y, h, dir) {
      const a = s * edge,
        b = s * (edge - width * guideWidthScale)
      guide(bar, name, [64, y, Math.min(a, b)], [64, y + h, Math.max(a, b)], [dir, 0, 0])
    }
    band(0, 'Captive liner', 278, 86, -170, 12, -1)
    band(1, 'Lower bearing', 266, 62, -490, 44, 1)
    const [u, l] = origins.map((o) => attachment(core, o, s))
    const indices = []
    function mode(top, bottom, flexibility, parity, opposed = true) {
      indices.push(columns.length)
      columns.push({ D: [top, bottom], flexibility: flexibility / postScale, parity, opposed })
    }
    mode(u.uy, scale(l.uy, -1), L / A, 1)
    mode(combination([u.ux, 1], [u.rz, L / 2]), combination([l.ux, -1], [l.rz, L / 2]), shear(Iz), 1, false)
    mode(combination([u.uz, 1], [u.rx, -L / 2]), combination([l.uz, -1], [l.rx, -L / 2]), shear(Ix), -1, false)
    mode(scale(u.rx, r), scale(l.rx, -r), (L * r * r) / Ix, -1)
    mode(scale(u.ry, r), scale(l.ry, -r), (L * r * r) / (G * rectangularJ(46, 24)), -1)
    mode(scale(u.rz, r), scale(l.rz, -r), (L * r * r) / Iz, 1)
    ends.push({ indices, top: u, bottom: l })
  }
  const modes = []
  // Common translation in Z is a datum, not a physical support reaction.
  // Keep relative Z free so the two posts may develop balanced shears.
  rigid(core).forEach((r, i) => {
    if (i !== 2) modes.push({ bar: 0, r })
    modes.push({ bar: 1, r })
  })
  const m = columns.length,
    n = m + modes.length
  const Aeq = Array.from({ length: n }, () => f64(n))
  let responses = uprightResponses.get(core)
  if (!responses) {
    responses = []
    uprightResponses.set(core, responses)
  }
  for (const { column } of guides) {
    const c = columns[column]
    c.GD = c.D.map((f) => f && core.solve(f))
  }
  // Mirror only the free-bar responses to the six upright modes.
  // Unsymmetrical loads and supports still use full-span equilibrium.
  ends.forEach(({ indices }, side) =>
    indices.forEach((column, i) => {
      const c = columns[column],
        key = 2 * i + side
      if (!responses[key]) {
        if (side) responses[key] = responses[2 * i].map((v) => reflectVector(core, v, c.parity))
        else {
          const top = core.solve(c.D[0])
          responses[key] = [top, c.opposed ? scale(top, -1) : core.solve(c.D[1])]
        }
      }
      c.GD = responses[key]
    }),
  )
  for (let i = 0; i < m; ++i) {
    const { D, flexibility } = columns[i]
    for (let j = 0; j < m; ++j) {
      const { GD } = columns[j]
      for (let b = 0; b < 2; ++b) if (D[b] && GD[b]) Aeq[i][j] += dot(D[b], GD[b])
    }
    Aeq[i][i] += flexibility
    modes.forEach(({ bar, r }, k) => {
      if (D[bar]) Aeq[m + k][i] = Aeq[i][m + k] = dot(r, D[bar])
    })
  }
  return { core, shift, origins, guideWidthScale, postScale, guides, ends, columns, modes, Aeq }
}

function loadCases(q, { core, origins, ends }) {
  const loads = [[], []]
  function distribute(b, name, kind, lo, hi, F) {
    const area = patch(core, origins[b], name, kind, lo, hi)
    loads[b].push({ area, f: traction(core, area, F) })
  }
  const [c,s] = q.modes
  const wp = 38 * g, wb = 30 * 80 * 864 * 7800 * 1e-9 * g
  for (const sign of [-1, 1]) {
    // Each fork supplies a point wrench about its own heel, including
    // blade and shank tare. The 361 mm hook couple reacts its moment
    // about (79,-470). Force units N, moment units N·mm.
    const i = sign < 0 ? 2 : 5
    const down = 8000 * q.modes[i], fy = -down, fx = 1000 * q.modes[i+1]
    const upper = (4000000 * q.modes[i+2] + 59 * down - 133 * fx) / 361
    const z = q.shift + (sign * pitch) / 2
    distribute(0, 'Hook seat', 'load', [64, -103, z - 43], [94, -103, z + 43], [0, fy, 0])
    distribute(0, 'Hook return', 'load', [64, -115, z - 43], [64, -103, z + 43], [upper, 0, 0])
    distribute(1, 'Shank face', 'load', [94, -510, z - 51], [94, -430, z + 51], [fx - upper, 0, 0])
  }
  for (const b of [0, 1]) {
    const o = origins[b],
      h = [15, 40, 432]
    distribute(b, 'Bar gravity', 'weight', minus(o, h), plus(o, h), [-wb * s, -wb * c, 0])
  }
  // The slider tare includes the bars. Put only the
  // remainder at the end attachments. Preserve both force and pitch
  // moment of the original mass at (62,-225), per side.
  const mz = (w, x, y) => -w * ((x - 80) * c - (y + 143) * s)
  for (const {
    top: { area, tx, ty, rz },
  } of ends) {
    const f = combination(
      [tx, -(wp - wb) * s],
      [ty, -(wp - wb) * c],
      [rz, mz(wp, 62, -225) - mz(wb, 79, -306.5)],
    )
    loads[0].push({ area: { ...area, name: 'Slide and guard balance', kind: 'weight' }, f })
  }
  return loads
}

// Solve by flexibility. For spring/constraint load shapes D, free-solid
// flexibility G and rigid columns R, u = G(f + Dp) + Rr. Solve both
// spring compatibility and the six equilibrium equations for each bar.
let cache
export function solveBars(q, { mesh = [2, 4, 48], guideWidthScale = 1, postScale = 1 } = {}) {
  const E = q.ec * 1000
  if (!(E > 0 && postScale > 0 && guideWidthScale > 0 && guideWidthScale <= 3))
    throw RangeError('Invalid bar modulus, post stiffness or bearing width')
  const core = solidCore(mesh, q.nu)
  if (
    !cache ||
    cache.core !== core ||
    cache.shift !== q.shift ||
    cache.guideWidthScale !== guideWidthScale ||
    cache.postScale !== postScale
  )
    cache = system(core, q.shift, guideWidthScale, postScale)
  const { origins, columns, modes, Aeq, guides, ends } = cache
  const loads = loadCases(q, cache)
  const f = loads.map((list) => list.reduce((a, { f }) => axpy(a, f), f64(core.dof)))
  const eu = f.map(core.solve)
  const rhs = f64(Aeq.length),
    m = columns.length
  columns.forEach(({ D }, i) => {
    for (let b = 0; b < 2; ++b) if (D[b]) rhs[i] -= dot(D[b], eu[b])
  })
  modes.forEach(({ bar, r }, i) => {
    rhs[m + i] = -dot(r, f[bar])
  })
  const p = solveDense(
    Aeq.map((a) => a.slice()),
    rhs,
  )
  columns.forEach(({ D, GD }, i) => {
    for (let b = 0; b < 2; ++b)
      if (D[b]) {
        axpy(eu[b], GD[b], p[i])
        axpy(f[b], D[b], p[i])
      }
  })
  modes.forEach(({ bar, r }, i) => axpy(eu[bar], r, p[m + i]))
  for (const { bar, area, f, column } of guides) loads[bar].push({ area, f: scale(f, p[column]) })
  for (const { indices, top, bottom } of ends) {
    for (const b of [0, 1]) {
      const force = f64(core.dof)
      for (const i of indices) axpy(force, columns[i].D[b], p[i])
      loads[b].push({ area: (b ? bottom : top).area, f: force })
    }
  }
  return origins.map((origin, b) => {
    const patches = loads[b].map(({ area: { name, kind, lo, hi }, f }) => ({
      name,
      kind,
      lo: lo.slice(),
      hi: hi.slice(),
      ...resultant(core, f),
    }))
    // A separate section cut using the applied traction resultants.
    // The first/last entries are limiting values just inside the ends.
    const equilibriumTorque = f64(core.dims[2])
    for (let k = 0; k < equilibriumTorque.length; k++) {
      const z = origin[2] - 432 + (864 * k) / (equilibriumTorque.length - 1)
      for (const { lo, hi, momentNmm } of patches) {
        const a = lo[2],
          d = hi[2] - a
        const fraction = d > 0 ? Math.min(1, Math.max(0, (z - a) / d)) : a < origin[2] ? 1 : 0
        equilibriumTorque[k] -= fraction * momentNmm[2]
      }
    }
    const balance = { ...resultant(core, f[b]), ...barAudit(core, eu[b], f[b], E) }
    return {
      ...barField(core, origin.slice(), E, eu[b]),
      beam: b + 1,
      label: b ? 'Lower fork bar' : 'Upper fork bar',
      patches,
      balance,
      equilibriumTorque,
    }
  })
}

// Shared linear algebra and patch operators for the unequal 4250 bars.
export {f64, plus, minus, scale, dot, axpy, combination, solveDense, patch, traction, resultant, rigid, rectangularJ}
