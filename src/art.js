import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
const cube = new T.BoxGeometry(),
  barrel = new T.CylinderGeometry(1, 1, 1, 16),
  plate = new T.PlaneGeometry()
const mats = new Map(),
  round = new Map()
export const V = T.Vector3,
  pi = Math.PI
export function group(o, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  g.position.set(x, y, z)
  o.add(g)
  return g
}
export function mat(color, style = '') {
  if (color.isMaterial) return color
  const key = color + style
  if (!mats.has(key))
    mats.set(
      key,
      style === 'lit'
        ? new T.MeshBasicMaterial({ color })
        : new T.MeshStandardMaterial({
            color,
            metalness: style === 'metal' ? 0.49 : 0.06,
            roughness: style === 'metal' ? 0.39 : 0.83,
          }),
    )
  return mats.get(key)
}
export function mesh(o, geo, c, x, y, z, style) {
  const m = new T.Mesh(geo, mat(c, style))
  m.position.set(x, y, z)
  o.add(m)
  m.castShadow = true
  m.receiveShadow = true
  return m
}
export function box(o, c, x, y, z, w, h, d, style = '') {
  const m = mesh(o, cube, c, x, y, z, style)
  m.scale.set(w, h, d)
  return m
}
export function roundBox(o, c, x, y, z, w, h, d, r = 0.04, style = '') {
  const key = [w, h, d, r].join('|')
  if (!round.has(key)) round.set(key, new RoundedBoxGeometry(w, h, d, 2, r))
  return mesh(o, round.get(key), c, x, y, z, style)
}
export function cyl(o, c, x, y, z, r, h, axis = 'y', style = '') {
  const m = mesh(o, barrel, c, x, y, z, style)
  m.scale.set(r, h, r)
  if (axis === 'x') m.rotation.z = pi / 2
  if (axis === 'z') m.rotation.x = pi / 2
  return m
}
const Y = new V(0, 1, 0)
export function connect(m, a, b) {
  const d = new V().subVectors(b, a)
  m.position.lerpVectors(a, b, 0.5)
  m.scale.y = d.length()
  m.quaternion.setFromUnitVectors(Y, d.normalize())
  return m
}
export function rod(o, c, a, b, w = 0.04, round = false, style = '') {
  return connect(
    round ? cyl(o, c, 0, 0, 0, w / 2, 1, 'y', style) : box(o, c, 0, 0, 0, w, 1, w, style),
    new V(...a),
    new V(...b),
  )
}
export function texture(w, h, draw, cpuCanvas = false) {
  const cn = document.createElement('canvas')
  cn.width = w
  cn.height = h
  const ctx = cn.getContext('2d',cpuCanvas ? {willReadFrequently:true} : undefined)
  draw(ctx, w, h)
  const t = new T.CanvasTexture(cn)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 4
  return t
}
const labels = new Map()
export function sign(text, bg, fg = '#ffffff', aspect = 4, weight = 'bold', font = 'Arial') {
  const key = [text, bg, fg, aspect, weight, font].join(':')
  if (!labels.has(key)) {
    const t = texture(Math.round(144 * aspect), 144, (g, w, h) => {
      if (bg) {
        g.fillStyle = bg
        g.fillRect(0, 0, w, h)
      }
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = weight + ' 106px ' + font
      g.fillStyle = fg
      g.fillText(text, w * 0.5, h * 0.54, w * 0.91)
    })
    const m = new T.MeshStandardMaterial({
      map: t,
      transparent: !bg,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
    labels.set(key, m)
  }
  return labels.get(key)
}
export function decal(o, c, x, y, z, w, h, ry = 0, rx = 0) {
  const m = mesh(o, plate, c, x, y, z)
  m.scale.set(w, h, 1)
  m.rotation.set(rx, ry, 0, 'YXZ')
  m.castShadow = false
  return m
}
export function radial() {
  const t = texture(128, 128, (g, w, h) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    f.addColorStop(0, '#000000b0')
    f.addColorStop(0.52, '#00000066')
    f.addColorStop(1, '#00000000')
    g.fillStyle = f
    g.fillRect(0, 0, w, h)
  })
  return new T.MeshBasicMaterial({ map: t, depthWrite: false, transparent: true })
}
// Batch repeated rigid geometry using one colour per instance.
export function batch(g, shadows = true, register = null) {
  const by = new Map()
  g.updateWorldMatrix(true, true)
  const inv = g.matrixWorld.clone().invert()
  g.traverse((m) => {
    // Individually movable cargo must keep its own local transform.
    if (!m.isMesh || m.isInstancedMesh || m.userData.unbatched) return
    const a = m.material,
      materialKey = a.map || (a.transparent && !a.batchByColor) ? a.uuid : a.type + '|' + a.metalness,
      key = m.geometry.id + '/' + materialKey + '/' + m.castShadow
    if (!by.has(key)) by.set(key, [])
    by.get(key).push(m)
  })
  for (const all of by.values()) {
    if (all.length < 2) {
      if (!shadows) all[0].castShadow = false
      continue
    }
    const first = all[0],
      a = first.material.clone()
    a.color.set(0xffffff)
    const b = new T.InstancedMesh(first.geometry, a, all.length)
    all.forEach((m, i) => {
      b.setMatrixAt(i, new T.Matrix4().multiplyMatrices(inv, m.matrixWorld))
      b.setColorAt(i, m.material.color)
      register?.(m, b, i)
      m.removeFromParent()
    })
    b.castShadow = shadows && first.castShadow
    b.receiveShadow = true
    g.add(b)
  }
  return g
}
export function releaseBatch(g) {
  g.traverse((m) => {
    if (m.isInstancedMesh) {
      m.dispose()
      m.material.dispose()
    }
  })
  g.clear()
}
export function rng(seed = 13) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}
