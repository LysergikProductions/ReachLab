import { Box3, Raycaster, Vector3 } from 'three'

function visible(node) {
  for (let p = node; p; p = p.parent) if (!p.visible) return false
  return true
}

// A short reach from the cab should not test every triangle in the
// warehouse floor and the mast. Cache the bounds locally so picking
// never changes the renderer's bounds for moving or deforming meshes.
const bounds = new WeakMap()
function localBox(position) {
  let box = bounds.get(position)
  if (!box || box.version !== position.version) {
    box = new Box3().setFromBufferAttribute(position)
    box.version = position.version
    bounds.set(position, box)
  }
  return box
}

// Use the most recently rendered transforms. A tap is in CSS pixels,
// independent of device pixel ratio, canvas insets and render scale.
export function rackCaseAt(view, clientX, clientY) {
  const { cam, depot, scene, el } = view
  if (view.walker || view.detail >= 0 || !depot.caseDecks?.length) return null
  const { left, top, width, height } = el.getBoundingClientRect()
  const x = (clientX - left) / width, y = (clientY - top) / height
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) return null
  const ray = new Raycaster()
  ray.layers.mask = cam.layers.mask
  ray.setFromCamera({ x: x * 2 - 1, y: 1 - y * 2 }, cam)
  // The clipping planes are perpendicular to the eye axis, not the ray.
  const cosine = ray.ray.direction.dot(cam.getWorldDirection(new Vector3()))
  ray.near = cam.near / cosine
  ray.far = cam.far / cosine

  // Only the six source pallets are selectable. Test their individual
  // cartons first so a miss never has to raycast the warehouse.
  const cartons = []
  for (const { b, node } of depot.caseDecks) {
    if (b?.p.source == null || !visible(node)) continue
    for (const m of node.cases.byId.values()) {
      if (m.visible && m.material.visible) cartons.push(m)
    }
  }
  const hit = ray.intersectObjects(cartons, false)[0]
  if (!hit) return null

  // Check opaque gates, rack members, other freight and carried cartons
  // between the camera and the selected face. Decals are transparent.
  ray.far = hit.distance
  const blockers = [], worldBox = new Box3()
  const path = new Box3().setFromPoints([ray.ray.origin, hit.point])
  scene.traverseVisible(m => {
    if (blockers.length || !m.isMesh || m === hit.object || m.material.visible === false ||
      m.material.transparent || !m.layers.test(ray.layers)) return
    if (!m.isInstancedMesh) {
      worldBox.copy(localBox(m.geometry.attributes.position)).applyMatrix4(m.matrixWorld)
      if (!path.intersectsBox(worldBox)) return
    }
    m.raycast(ray, blockers)
  })
  return blockers.length ? null : hit.object.name
}
