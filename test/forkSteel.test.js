import test from 'node:test'
import assert from 'node:assert/strict'
import { Sim } from '../src/physics.js'
import { Fleet } from '../src/fleet.js'
import { Group, ShaderLib, Vector3 } from 'three'
import { ForkFlex, spans } from '../src/flex.js'
import { forkGeometry, forkMeshes } from '../src/forkmesh.js'
import { ForkSteel } from '../src/forkSteel.js'
import { fragmentMesh } from '../src/crackArt.js'
import { seedCrack } from '../src/plastic.js'

test('Both sides of a blade use rest coordinates, while extension stripes retain the masked finish', () => {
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
      if (extended && d > .028 && d < 1.46) assert.equal(mask, 0)
      else assert.equal(mask,1)
      if (!extended && face===0 && d>.03) assert.ok(Math.abs(forkWear.getY(i)-d)<1e-6)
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
  const before = forkGeometry(false,true,false,true,-1).attributes.forkWear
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

test('Each finish follows its own truck between fleet parking, boarding and load changes',()=>{
  for(const truck of ['7500','4250','5500']){
    const root=new Group(),pose=forkMeshes(root)
    const first=new Sim({truck,forkFinish:'heavy',mass:0,height:.17,spawn:'open'})
    const fleet=new Fleet(first)
    const [left,right]=root.children
    assert.deepEqual(fleet.units.map(u=>u.sim.flex.forkFinish),['heavy','light','working','heavy','light'])
    for(const [serial,u] of fleet.units.entries()){
      const s=u.sim
      const age={light:0,working:1,heavy:2}[s.cfg.forkFinish]
      const expected=[age,s.picker?2:s.dock?1:0,serial,0]
      const check=()=>{
        pose(s.flex)
        assert.deepEqual(left.material.finish.toArray(),expected)
        assert.equal(left.geometry.attributes.forkWear.getZ(0),-1)
        assert.equal(right.geometry.attributes.forkWear.getZ(0),1)
        for(const blade of [s.flex.left,s.flex.right]){
          assert.equal(blade.forkFinish,s.cfg.forkFinish)
          assert.deepEqual(new ForkSteel().setFinish(blade).finish.toArray(),expected)
        }
      }
      check()
      if (!serial) continue
      assert.ok(fleet.park())
      assert.equal(fleet.board(u),s)
      s.flex.settle(null)
      check()
    }
  }
})

test('Wear changes no contact geometry and both hands share one filtered data texture',()=>{
  const g=new Group(),pose=forkMeshes(g)
  let previous
  for(const forkFinish of ['light','working','heavy']){
    const f=new ForkFlex(null,0,'forks',true,false,{forkFinish})
    pose(f)
    const [a,b]=g.children
    assert.deepEqual(a.geometry.attributes.position.array,b.geometry.attributes.position.array)
    if(previous)assert.deepEqual(previous,a.geometry.attributes.position.array)
    previous=a.geometry.attributes.position.array.slice()
    const shader={...ShaderLib.standard,uniforms:{}}
    a.material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.forkFinish.value,a.material.finish)
    assert.ok(shader.uniforms.forkBrush.value.generateMipmaps)
    assert.equal(a.material,b.material)
  }
})
