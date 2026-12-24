import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, Matrix4, Vector3 as V} from 'three'
import {obb} from '../src/geometry.js'
import {addOverheadFixtures, overheadBottom} from '../src/overhead.js'
import {steelwork} from '../src/warehouseArt.js'

test('Overhead fixtures match the rendered trusses, roof, lights and pipe runs', t => {
  const old = globalThis.document
  t.after(() => { globalThis.document = old })
  const noop = () => {}
  const ctx = new Proxy({createLinearGradient:() => ({addColorStop:noop})},
    {get:(obj,key) => obj[key] ?? noop})
  globalThis.document = {createElement:() => ({getContext:() => ctx})}
  const scene = new Group()
  steelwork(scene)
  scene.updateMatrixWorld(true)

  const fixtures = []
  addOverheadFixtures(obb, fixtures)
  const byKind = kind => fixtures.filter(b => b.kind === kind)
  assert.equal(byKind('rafter').length, 17*(60+2) + 50)
  assert.equal(byKind('light').length, 17*14*3)
  assert.equal(byKind('ceiling').length, 1)
  assert.deepEqual(byKind('pipe').map(b => b.o.x), [-14,-1,12,25,38,51,64,77])
  assert.equal(Math.min(...fixtures.map(b => b.o.y-b.b)), overheadBottom)
  assert.equal(overheadBottom, 10.522)
  assert.ok(fixtures.every(b => b.overhead))

  // Match by centre rather than draw order. Instancing packs the final
  // transforms as floats, so allow ten micrometres across the 101 m span.
  const key = p => p.toArray().map(n => Math.round(1000*n)).join(',')
  const remaining = new Map(fixtures.map(b => [key(b.o),b]))
  assert.equal(remaining.size, fixtures.length)
  const m = new Matrix4()
  scene.traverse(mesh => {
    if (!mesh.isInstancedMesh) return
    for (let i=0; i<mesh.count; ++i) {
      mesh.getMatrixAt(i,m)
      m.premultiply(mesh.matrixWorld)
      const p = new V().setFromMatrixPosition(m)
      const b = remaining.get(key(p))
      if (!b) continue
      assert.ok(p.distanceTo(b.o) < 1e-5)
      const axis = j => new V().setFromMatrixColumn(m,j)
      if (b.kind === 'pipe') {
        assert.equal(mesh.geometry.type,'CylinderGeometry')
        assert.equal(b.pipeRadius,.052)
        assert.ok(Math.abs(axis(0).length()-b.pipeRadius) < 1e-6)
        assert.ok(Math.abs(axis(2).length()-b.pipeRadius) < 1e-6)
        assert.ok(axis(1).distanceTo(new V(0,0,2*b.c)) < 1e-5)
      } else {
        assert.equal(mesh.geometry.type,'BoxGeometry')
        for (let j=0; j<3; ++j)
          assert.ok(axis(j).distanceTo(b.e[j].clone().multiplyScalar(2*b.l[j])) < 1e-5)
      }
      remaining.delete(key(p))
    }
  })
  assert.equal(remaining.size, 0)
})
