// A case moves as one rigid object, including the print, tape and lid.
// Six shared paper textures cover every case on the racks, forks and floor.
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { texture } from './art.js'

const paper = new Map()
const width = 512, height = 1280
// One atlas per SKU. Leave gutters for the mipmaps at the carton edges.
const end = [8, 344], side = [360, 696], lid = [712, 1152], bottom = [1168, 1272]
function cartonShape() {
  const shape = new RoundedBoxGeometry(1, 1, 1, 1, .009)
  const uv = shape.attributes.uv
  const faces = [side, side, lid, bottom, end, end]
  for (let i = 0; i < uv.count; i++) {
    const [top, base] = faces[Math.floor(i * 6 / uv.count)]
    uv.setY(i, 1 - (base - (base - top) * uv.getY(i)) / height)
  }
  return shape
}
const carton = cartonShape()
// The packing solver already swapped the two dimensions. Turn the print
// and taped seam with the carton, leaving its actual collider axes intact.
const turned = carton.clone().rotateY(Math.PI / 2)

function tag(c, line, colour, y, size) {
  c.save()
  c.translate(width * (1 - size) / 2, y - 98 * size)
  c.scale(size, size)
  c.fillStyle = '#845634'
  c.fillRect(1, 2, 512, 196)
  c.fillStyle = '#fbf7e9'
  c.fillRect(0, 0, 512, 196)
  c.fillStyle = colour
  c.fillRect(0, 0, 18, 196)
  c.fillStyle = '#172733'
  c.font = '900 65px Arial'
  c.fillText(line.bin, 36, 73, 323)
  c.font = 'bold 39px Arial'
  c.fillText(line.sku.toUpperCase(), 37, 122, 440)
  c.font = 'bold 35px Arial'
  c.fillText(line.kg + ' kg', 379, 69, 118)
  for (let j = 0; j < 92; j++)
    c.fillRect(39 + j * 4.7, 139, 1 + (j * 7 + line.source * 19) % 3, 37)
  c.restore()
}

function print(c, line) {
  const colour = '#' + line.colour.toString(16).padStart(6, '0')
  c.fillStyle = '#b27d48'
  c.fillRect(0, 0, width, height)
  c.fillStyle = '#d6a266'
  c.fillRect(0, lid[0] - 8, width, lid[1] - lid[0] + 16)
  // Kraft flutes run with the vertical folds. Contrast is slight so they
  // fade into the paper at normal working distances.
  for (let x = 0; x < width; x += 4) {
    c.fillStyle = '#8e583213'
    c.fillRect(x, 0, 1, height)
    c.fillStyle = '#ffeac50f'
    c.fillRect(x + 1, 0, 1, height)
  }
  for (const [top, base] of [end, side]) {
    const middle = (top + base) / 2
    c.fillStyle = colour
    c.fillRect(0, middle - 48, width, 96)
    c.fillStyle = '#8b5c36'
    c.fillRect(0, base - 4, width, 4)
    c.fillRect(0, top + 4, width, 2)
    c.fillStyle = '#d6a266'
    c.fillRect(0, top - 8, width, 12)
    tag(c, line, colour, middle - 4, top === end[0] ? .72 : .76)
  }
  c.fillStyle = '#e9c78a'
  c.fillRect(233, 0, 46, 82)
  c.fillRect(233, lid[0] - 8, 46, height)
  c.fillStyle = '#ac7a49'
  c.fillRect(255, lid[0], 2, height - lid[0])
  tag(c, line, colour, (lid[0] + lid[1]) / 2, .67)
}

function printedPaper(line) {
  if (!paper.has(line.sku)) {
    const map = texture(width, height, c => print(c, line))
    paper.set(line.sku, new T.MeshStandardMaterial({ map, roughness: .84 }))
  }
  return paper.get(line.sku)
}

// A stack lives under the pallet base. The same renderer under the scene
// accepts world-centred loose cases, with their full tumble quaternion.
export class CaseArt {
  constructor(parent) {
    this.parent = parent
    this.byId = new Map()
    this.frame = 0
  }
  update(records) {
    this.frame++
    if (!records?.length) {
      if (this.byId.size) {
        for (const m of this.byId.values()) this.parent.remove(m)
        this.byId.clear()
      }
      return
    }
    for (const c of records) {
      let m = this.byId.get(c.id)
      if (!m) {
        m = new T.Mesh(carton, printedPaper(c))
        m.name = c.id
        m.castShadow = m.receiveShadow = true
        m.userData.unbatched = true
        this.byId.set(c.id, m)
        this.parent.add(m)
      }
      m.userData.frame = this.frame
      m.geometry = c.w < c.d ? turned : carton
      m.scale.set(c.w, c.h, c.d)
      m.position.copy(c)
      if (c.q) m.quaternion.copy(c.q)
      else m.quaternion.identity()
    }
    if (records.length !== this.byId.size) {
      for (const [id, m] of this.byId) if (m.userData.frame !== this.frame) {
        this.parent.remove(m)
        this.byId.delete(id)
      }
    }
  }
}
