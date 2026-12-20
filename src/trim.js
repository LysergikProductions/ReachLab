import * as T from 'three'

// Three emits the corner fillets of a rounded box as separate triangles.
// The original grid gives an exact index without tolerance-based welding.
// Store one lookup per resolution, never modify the shared source meshes.
const grids = new Map()
function roundGrid(geo) {
  if (geo.type !== 'RoundedBoxGeometry' || geo.index) return null
  const n = 2 * geo.parameters.segments + 1
  if (!grids.has(n)) {
    const box = new T.BoxGeometry(1, 1, 1, n, n, n)
    const order = new Uint32Array(box.attributes.position.count)
    for (let i = 0; i < box.index.count; i++) order[box.index.getX(i)] = i
    grids.set(n, { order, index: box.index })
  }
  const grid = grids.get(n)
  return grid.index.count === geo.attributes.position.count ? grid : null
}

// Collapse the fixed parts of a rigid assembly once, after its last fitting
// is attached. Colours are stored in linear space. Keep moving parts on
// separate pivots and leave textured surfaces and pick targets independent.
export function bakeTrim(root, shadows = true, skip = null) {
  root.updateWorldMatrix(true, true)
  const batches = new Map()
  root.traverse(part => {
    const m = part.material
    if (part === skip || !part.isMesh || part.isInstancedMesh ||
      !m?.isMeshStandardMaterial || m.map || m.transparent || m.vertexColors ||
      m.normalMap || m.emissiveMap || m.emissive.getHex() || m.side !== T.FrontSide) return
    const key = [m.metalness, m.roughness, part.castShadow, part.receiveShadow].join('/')
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push(part)
  })
  const inv = root.matrixWorld.clone().invert()
  const transform = new T.Matrix4(), normalMatrix = new T.Matrix3(), v = new T.Vector3()
  for (const parts of batches.values()) {
    const first = parts[0]
    if (parts.length === 1) {
      if (!shadows) first.castShadow = first.receiveShadow = false
      continue
    }
    let count = 0, n = 0
    for (const { geometry } of parts) {
      count += roundGrid(geometry)?.order.length ?? geometry.attributes.position.count
      n += geometry.index?.count ?? geometry.attributes.position.count
    }
    const coords = new Float32Array(3 * count), normals = new Float32Array(3 * count)
    const colors = new Float32Array(3 * count)
    const indices = count > 65535 ? new Uint32Array(n) : new Uint16Array(n)
    let base = 0, offset = 0
    for (const part of parts) {
      const { position, normal } = part.geometry.attributes
      const grid = roundGrid(part.geometry)
      const index = grid?.index ?? part.geometry.index
      const vertices = grid?.order.length ?? position.count
      transform.multiplyMatrices(inv, part.matrixWorld)
      normalMatrix.getNormalMatrix(transform)
      const reverse = transform.determinant() < 0
      for (let i = 0; i < vertices; i++) {
        const j = 3 * (base + i)
        const source = grid ? grid.order[i] : i
        v.fromBufferAttribute(position, source).applyMatrix4(transform).toArray(coords, j)
        v.fromBufferAttribute(normal, source).applyNormalMatrix(normalMatrix).toArray(normals, j)
        part.material.color.toArray(colors, j)
      }
      const length = index ? index.count : position.count
      for (let i = 0; i < length; i += 3) {
        for (let j = 0; j < 3; j++) {
          const k = i + (reverse ? 2 - j : j)
          indices[offset++] = base + (index ? index.getX(k) : k)
        }
      }
      base += vertices
      part.removeFromParent()
    }
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.BufferAttribute(coords, 3))
    geo.setAttribute('normal', new T.BufferAttribute(normals, 3))
    geo.setAttribute('color', new T.BufferAttribute(colors, 3))
    geo.setIndex(new T.BufferAttribute(indices, 1))
    const surface = first.material.clone()
    surface.color.setHex(0xffffff)
    surface.vertexColors = true
    const trim = new T.Mesh(geo, surface)
    trim.castShadow = shadows && first.castShadow
    trim.receiveShadow = shadows && first.receiveShadow
    root.add(trim)
  }
  return root
}
