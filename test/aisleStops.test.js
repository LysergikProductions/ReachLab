import test from 'node:test'
import assert from 'node:assert/strict'
import { Matrix4, Vector3 } from 'three'
import { aisleStops } from '../src/warehouseArt.js'
import { aisleCentres, rackRuns } from '../src/spec.js'

test('STOP faces outbound traffic on the right half of all 60 rack exits, clear of the cross aisle', t => {
  const saved = globalThis.document, words = []
  t.after(() => {
    if (saved) globalThis.document = saved
    else delete globalThis.document
  })
  const ctx = { fillRect() {}, fillText(text) { words.push([text, this.fillStyle]) } }
  globalThis.document = { createElement: () => ({ getContext: () => ctx }) }
  const stops = aisleStops()
  assert.deepEqual(words, [['STOP', '#fff8e8']])
  assert.ok(stops.isInstancedMesh && stops.material.polygonOffset && !stops.castShadow)
  assert.equal(stops.count, 60)
  const { position, uv } = stops.geometry.attributes
  const transform = new Matrix4(), exits = new Set()
  let centreExits = 0
  for (let i = 0; i < stops.count; i++) {
    stops.getMatrixAt(i, transform)
    const { x, z } = new Vector3().setFromMatrixPosition(transform)
    const aisle = aisleCentres.findIndex(mid => Math.abs(mid - z) < 1.5)
    const run = rackRuns.findIndex(([a, b]) => x > a && x < b)
    assert.ok(aisle >= 0 && run >= 0)
    const [a, b] = rackRuns[run]
    const direction = x < (a + b) / 2 ? -1 : 1
    const end = direction < 0 ? a : b
    exits.add([aisle, run, direction].join('/'))
    if (end === rackRuns[0][1] || end === rackRuns[1][0]) centreExits++
    for (let j = 0; j < position.count; j++) {
      const p = new Vector3().fromBufferAttribute(position, j).applyMatrix4(transform)
      const right = (p.z - aisleCentres[aisle]) * direction
      const setback = (end - p.x) * direction
      assert.ok(Math.abs(p.y) < 1e-6 && setback > 0 && setback < .8)
      assert.ok(right > 0 && right < 1.47)
      // The top of the letters points forwards. S is left of P.
      assert.equal((p.x - x) * direction > 0, uv.getY(j) === 1)
      assert.equal((p.z - z) * direction > 0, uv.getX(j) === 1)
    }
  }
  assert.equal(exits.size, 60)
  assert.equal(centreExits, 30)
})
