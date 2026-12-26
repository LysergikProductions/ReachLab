import test from 'node:test'
import assert from 'node:assert/strict'
import { DirectionalLight, Vector3, MeshBasicMaterial, ShaderLib, MeshStandardMaterial } from 'three'
import { placeOverhead } from '../src/hdLighting.js'
import { applyShading } from '../src/hdShading.js'

function cabMap(){
  const sun=new DirectionalLight()
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:1,far:48})
  sun.shadow.camera.updateProjectionMatrix()
  return sun
}

test('HD guard and panel stay in phase across 5 cm boundaries at 4.4 km/h, even on a ramp',()=>{
  const sun=cabMap()
  const offsets=[new Vector3(-.23,1.235,.022),new Vector3(-.13,2.42,-.05)]
  const delta=new Vector3(-.07,.025,-1).normalize().multiplyScalar(4.4/3.6/240)
  const pos=new Vector3(5.01,.002,8.04)
  let start
  for(let i=0;i<241;i++){
    placeOverhead(sun,pos)
    sun.updateMatrixWorld()
    sun.target.updateMatrixWorld()
    sun.shadow.updateMatrices(sun)
    const projected=offsets.map(v=>v.clone().add(pos).applyMatrix4(sun.shadow.matrix))
    start??=projected
    for(const [n,point] of projected.entries()){
      assert.ok(point.distanceTo(start[n])*2048 < 1e-6,'shadow drift at tick '+i)
    }
    pos.add(delta)
  }
})
test('HD keeps fixture direction fixed across travel and honours the walking camera target',()=>{
  const sun=cabMap(),d=new Vector3(2.5,17,-1.75)
  for(const origin of [new Vector3(-18.3,.14,22),new Vector3(33,.01,51),null]){
    const target=origin ? origin.clone().add(new Vector3(0,1.8,-1)) : sun.target.position.set(31,1.8,40).clone()
    placeOverhead(sun,origin)
    assert.ok(sun.target.position.distanceTo(target)<1e-9)
    assert.ok(sun.position.clone().sub(target).distanceTo(d)<1e-9)
  }
})
test('HD keeps the full soft shadow kernel and filters subpixel strip reflections',()=>{
  const ren={renderBufferDirect(){},properties:{get:()=>({})}}
  const material=new MeshStandardMaterial()
  const undo=applyShading({ren},{})
  undo.prepare(material)
  const shader={fragmentShader:ShaderLib.standard.fragmentShader,uniforms:{}}
  material.onBeforeCompile(shader,ren)
  assert.ok(shader.fragmentShader.includes('#include <shadowmap_pars_fragment>'))
  assert.ok(shader.fragmentShader.includes('fwidth(hit)'))
  assert.ok(shader.fragmentShader.indexOf('fwidth(hit)')<shader.fragmentShader.indexOf('if(gloss>'))
  undo()
  material.dispose()
})
test('HD instrument sampling only affects LCDs and restores on preset exit',()=>{
  const ren={renderBufferDirect(){},properties:{get:()=>({})}}
  const screen=new MeshBasicMaterial(), other=new MeshBasicMaterial()
  screen.userData.instrumentLCD=true
  const before=screen.onBeforeCompile
  const undo=applyShading({ren},{})
  undo.prepare(screen)
  undo.prepare(other)
  const shader={fragmentShader:ShaderLib.basic.fragmentShader,uniforms:{}}
  screen.onBeforeCompile(shader,ren)
  assert.ok(shader.fragmentShader.includes('texture2D(map,vMapUv,-.6)'))
  assert.equal(other.onBeforeCompile,before)
  undo()
  assert.equal(screen.onBeforeCompile,before)
  screen.dispose()
  other.dispose()
})
