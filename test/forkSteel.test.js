import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, ShaderLib, Vector3 } from 'three'
import { ForkFlex, spans } from '../src/flex.js'
import { forkGeometry, forkMeshes } from '../src/forkmesh.js'
import { ForkSteel } from '../src/forkSteel.js'
import { fragmentMesh } from '../src/crackArt.js'
import { seedCrack } from '../src/plastic.js'

test('Only the bare strips, worn picker tops and exposed extension tips take the metal finish', () => {
  for (const [extended, dock, picker] of [
    [false,false,false], [false,true,false], [false,true,true], [true,false,false], [true,true,false]
  ]) {
    const { position, forkWear } = forkGeometry(extended, dock, false, picker).attributes
    assert.equal(forkWear.count, position.count)
    assert.ok(forkWear.array.every(Number.isFinite))
    const strip = (position.count - 16) / 8
    for (let i = 0; i < strip * 8; ++i) {
      const face = Math.floor(i / strip)
      const d = -position.getZ(i)
      const mask = forkWear.getZ(i)
      assert.ok(mask >= 0 && mask <= 1)
      if (picker) assert.equal(mask, Number(face === 0 && d > .68))
      else if (extended && d > .028 && d < 1.46) assert.equal(mask, 0)
      else if (d >= .022 || dock) assert.equal(mask, 1)
      else if (d <= .004) assert.equal(mask, 0)
    }
    assert.ok(forkWear.getW(strip) > forkWear.getW(0))
    assert.ok(forkWear.getW(0) > forkWear.getW(strip * 2))
    assert.equal(forkWear.getZ(position.count - 1), 1)
  }
})

test('Bending leaves the grain in place and Stress bypasses steel shading on every truck', () => {
  const root = new Group(), pose = forkMeshes(root)
  const [a,b] = root.children, finish = a.material
  const field = { upper: new Float64Array(spans+1), lower: new Float64Array(spans+1) }
  for (const truck of ['7500', '4250', '5500', '7500']) {
    const flex = new ForkFlex(null, 0, 'forks', truck === '4250', truck === '5500')
    pose(flex)
    assert.ok(a.material instanceof ForkSteel)
    const { position, forkWear } = a.geometry.attributes
    const rest = position.array.slice(), wear = forkWear.array.slice()
    flex.left.force = 6000
    flex.left.at = .8
    pose(flex, field, () => 0xffbc36)
    assert.notDeepEqual(position.array, rest)
    assert.ok(!(a.material instanceof ForkSteel))
    assert.equal(a.material, b.material)
    pose(flex)
    assert.equal(a.material, finish)
    assert.equal(b.material, finish)
    assert.deepEqual(a.geometry.attributes.forkWear.array, wear)
  }
})

test('A severed picker blade retains its red flanks, worn patch and shared brush map', () => {
  const flex = new ForkFlex(null, 0, 'forks', true, true)
  const blade = flex.left
  Object.assign(seedCrack(blade, 2, 'top', .27), { broken:true, crack:1 })
  const part = fragmentMesh({blade, centre:new Vector3()})
  const before = forkGeometry(false,true,false,true).attributes.forkWear
  // A fragment drops the heel cap, but keeps the original eight nose vertices.
  const after = part.geometry.attributes.forkWear
  const cap = 8 * before.itemSize
  assert.deepEqual(after.array.slice(0, -cap), before.array.slice(0, -2 * cap))
  assert.deepEqual(after.array.slice(-cap), before.array.slice(-cap))
  const compile = material => {
    const shader = {...ShaderLib.standard, uniforms:{}}
    material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader, /texture2D\(forkBrush/)
    return shader.uniforms.forkBrush.value
  }
  assert.equal(compile(part.material), compile(new ForkSteel()))
})
