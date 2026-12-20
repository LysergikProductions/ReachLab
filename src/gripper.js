// Slip-on drum lifter in the tilted fork frame. The two shoes slide
// independently on the crosshead. The solver drives all jaw positions.
import { group, box, cyl, batch } from './art.js'
import { truck, clamp } from './spec.js'
import { liningDepth } from './freightArt.js'

const paint = 0x0cb595,
  edge = 0x42d2ae,
  shadow = 0x087565
const black = 0x202b32,
  pad = 0x182024,
  zinc = 0xb8c5c8,
  amber = 0xffc348

function frame(parent) {
  const g = group(parent)
  // Open square pockets. Keep the original steel visible at each mouth.
  for (const hand of [-1, 1]) {
    const x = hand * truck.forkOffset
    for (const k of [-1, 1]) {
      box(g, k > 0 ? paint : shadow, x, -0.022 + k * 0.0305, -0.591, 0.134, 0.009, 0.99)
      box(g, paint, x + k * 0.062, -0.022, -0.591, 0.01, 0.054, 0.99)
      box(g, black, x, -0.022 + k * 0.0305, -0.101, 0.137, 0.013, 0.014)
      box(g, black, x + k * 0.062, -0.022, -0.101, 0.013, 0.055, 0.014)
    }
    // Locking screws, washers and sliding T handles.
    cyl(g, shadow, x, 0.02, -0.189, 0.026, 0.015, 'y', 'metal')
    cyl(g, black, x, 0.034, -0.189, 0.018, 0.015, 'y', 'metal')
    cyl(g, zinc, x, 0.077, -0.189, 0.008, 0.094, 'y', 'metal')
    cyl(g, zinc, x, 0.122, -0.189, 0.006, 0.114, 'x', 'metal')
    for (const k of [-1, 1]) cyl(g, black, x + k * 0.055, 0.122, -0.189, 0.008, 0.009, 'x', 'metal')
    // Diagonal gusset from each pocket to the outboard slide stop.
    box(g, shadow, hand * 0.369, -0.022, -0.923, 0.039, 0.046, 0.207).rotation.y = -hand * 0.55
    box(g, paint, hand * 0.408, 0.001, -1.044, 0.038, 0.105, 0.106)
    cyl(g, black, hand * 0.408, 0.057, -1.044, 0.012, 0.009, 'y', 'metal')
    cyl(g, zinc, hand * 0.24, 0.028, -1.044, 0.012, 0.31, 'x', 'metal')
  }
  box(g, paint, 0, -0.02, -1.044, 0.848, 0.062, 0.118)
  box(g, shadow, 0, -0.013, -0.945, 0.44, 0.048, 0.055)
  box(g, edge, 0, 0.01, -0.945, 0.437, 0.006, 0.054)
  // Keep the centre low enough for the fork camera to see the drum rib.
  // A single yellow index sits on the truck centreline.
  box(g, black, 0, 0.012, -1.011, 0.166, 0.011, 0.18)
  box(g, amber, 0, 0.018, -1.011, 0.015, 0.004, 0.18)
  for (const i of [-1, 1]) {
    box(g, amber, i * 0.044, 0.018, -1.024, 0.009, 0.004, 0.078).rotation.y = i * 0.62
    box(g, shadow, i * 0.093, 0.025, -1.044, 0.027, 0.042, 0.088)
  }
  batch(g)
}

function jaw(parent, hand) {
  const g = group(parent)
  // Sliding collar around the crosshead rail, then the projecting arm.
  const collar = -hand * 0.064
  box(g, paint, collar, 0.029, -1.044, 0.056, 0.047, 0.09)
  box(g, amber, collar, 0.029, -0.998, 0.012, 0.044, 0.003)
  box(g, paint, -hand * 0.022, 0.02, -1.095, 0.139, 0.068, 0.036)
  box(g, shadow, hand * 0.027, 0.02, -1.175, 0.044, 0.066, 0.153)
  box(g, edge, hand * 0.027, 0.053, -1.175, 0.043, 0.004, 0.151)
  for (const [x, z] of [
    [collar, -1.049],
    [hand * 0.027, -1.216],
  ]) {
    cyl(g, black, x, 0.057, z, 0.015, 0.007, 'y', 'metal')
    cyl(g, zinc, x, 0.063, z, 0.009, 0.007, 'y', 'metal')
  }

  // Nine articulated blocks keep a constant lining length as the opening
  // narrows. Each pad is tangent to a circle through the contact face.
  // Only the instance transforms change, all blocks share one draw.
  const bar = box(g, paint, hand * 0.027, 0.02, 0, 0.033, 0.051, 1)
  const blocks = []
  for (let i = -4; i <= 4; i++) {
    const layer = (color, offset, width, height, y) => {
      const m = box(g, color, 0, y, 0, width, height, 1)
      m.userData = { i, offset, lining: color === pad }
    }
    layer(pad, 0.009, 0.018, 0.069, 0.02)
    layer(paint, 0.03, 0.026, 0.064, 0.02)
    layer(edge, 0.03, 0.027, 0.004, 0.054)
    layer(black, 0.013, 0.009, 0.004, 0.055)
  }
  let skin, barSlot, lastZ, lastRadius, lastInset
  batch(g, true, (m, mesh, slot) => {
    if (m === bar) {
      skin = mesh
      barSlot = slot
    } else if (m.userData.offset != null) blocks.push({ m, slot })
  })
  return (x, z, radius, inset) => {
    g.position.x = x
    if (lastZ === z && lastRadius === radius && lastInset === inset) return
    lastInset = inset
    lastZ = z
    lastRadius = radius
    // The arm telescopes between its fixed collar and the back of the shoe.
    bar.position.z = (z - 1.225) * 0.5
    bar.scale.z = -1.225 - z
    bar.updateMatrix()
    skin.setMatrixAt(barSlot, bar.matrix)
    const step = 0.035 / radius
    const chord = 2 * Math.tan(step / 2)
    for (const { m, slot } of blocks) {
      const { i, offset, lining } = m.userData
      const a = i * step
      if (lining) m.scale.x = 0.018 + inset
      const r = radius + offset - (lining ? inset / 2 : 0)
      m.position.x = hand * (r * Math.cos(a) - radius)
      m.position.z = z + r * Math.sin(a)
      m.rotation.y = -hand * a
      m.scale.z = r * chord
      m.updateMatrix()
      skin.setMatrixAt(slot, m.matrix)
    }
    skin.instanceMatrix.needsUpdate = true
    skin.boundingSphere = null
    skin.boundingBox = null
  }
}

export function makeGripper(head) {
  let mount, left, right, held
  let inset = 0
  return (s) => {
    if (s.cfg.attachment !== 'clamp') {
      if (mount) mount.visible = false
      held = undefined
      inset = 0
      return
    }
    if (!mount) {
      mount = group(head)
      frame(mount)
      left = jaw(mount, -1)
      right = jaw(mount, 1)
    }
    mount.visible = true
    const jaws = s.jaws
    const radius = clamp((jaws.right - jaws.left) / 2, 0.2, 0.32)
    if (s.load !== held) {
      held = s.load
      inset = held ? liningDepth(held) : 0
    }
    left(jaws.left, jaws.z, radius, inset)
    right(jaws.right, jaws.z, radius, inset)
  }
}
