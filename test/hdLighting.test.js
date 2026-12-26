import test from 'node:test'
import assert from 'node:assert/strict'
import {MeshStandardMaterial,ShaderLib} from 'three'
import {warehouseField,applyShading} from '../src/hdShading.js'
import {adaptation} from '../src/hdLighting.js'
import {vans} from '../src/shipment.js'

test('HD eye adaptation only at eye height in a trailer, smoothly limited to 21%',()=>{
  for (const {centre:z} of vans){
    const at=x=>({x,y:1.7,z})
    assert.equal(adaptation(at(-16),true),1)
    assert.equal(adaptation(at(-26),false),1)
    assert.equal(adaptation({...at(-26),y:4},true),1)
    assert.equal(adaptation({...at(-26),z:z+2},true),1)
    assert.equal(adaptation(at(-26),true),1.21)
    const a=adaptation(at(-19),true), b=adaptation(at(-21),true)
    assert.ok(1<a && a<b && b<1.21)
  }
})

test('HD light field darkens the rack below the top beam while lighting the aisle and roof',()=>{
  const tex=warehouseField()
  const {width,height,data,depth}=tex.image
  assert.equal(data.length,width*height*depth)
  const sample=(x,y,z)=>data[(y*height+(z+18)*2)*width+(x+18)*2]
  const under=sample(20,0,28), aisle=sample(20,0,26)
  assert.ok(under>0 && aisle>under*2)
  assert.ok(sample(20,8,28)>under*2)
  assert.ok(sample(10,0,28)>under*2)
  tex.dispose()
})

test('HD shader can re-enter via a cached Standard program and retains the original material hooks',()=>{
  const mat=new MeshStandardMaterial()
  let calls=0
  const original=mat.onBeforeCompile=shader=>{shader.uniforms.existing={value:1}}
  const key=mat.customProgramCacheKey=()=> 'steel'
  const state={uniforms:{}}
  const draw=()=>{calls++}
  const ren={renderBufferDirect:draw, properties:{get:()=>state}}
  const field={value:1}
  for(let pass=0;pass<2;pass++){
    const undo=applyShading({ren},{rlField:field})
    ren.renderBufferDirect(null,null,null,mat)
    assert.equal(state.uniforms.rlField,field)
    assert.match(mat.customProgramCacheKey(),/^steel\|reachlab-hd/)
    const shader={uniforms:{},fragmentShader:ShaderLib.standard.fragmentShader}
    mat.onBeforeCompile(shader,ren)
    assert.equal(shader.uniforms.existing.value,1)
    assert.equal(shader.uniforms.rlField,field)
    assert.ok(shader.fragmentShader.includes('vec3 rlProjected='))
    assert.ok(shader.fragmentShader.includes('sampler3D rlField'))
    if(pass)mat.dispose()
    undo()
    assert.equal(ren.renderBufferDirect,draw)
    assert.equal(mat.onBeforeCompile,original)
    assert.equal(mat.customProgramCacheKey,key)
    state.uniforms={}
  }
  assert.equal(calls,2)
})

test('Concrete attenuates ceiling reflections independently of truck and trailer finishes',()=>{
  const slab=new MeshStandardMaterial(), paint=new MeshStandardMaterial()
  const ren={renderBufferDirect:()=>{},properties:{get:()=>({})}}
  const undo=applyShading({ren,depot:{floor:{material:slab}}},{})
  for(const mat of [paint,slab]){
    undo.prepare(mat)
    const shader={uniforms:{},fragmentShader:ShaderLib.standard.fragmentShader}
    mat.onBeforeCompile(shader,ren)
    assert.equal(shader.uniforms.rlCeilingSheen.value,mat===slab?.34:1)
    assert.ok(shader.fragmentShader.includes('*rlCeilingSheen;'))
  }
  undo()
  slab.dispose()
  paint.dispose()
})
