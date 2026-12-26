import test from 'node:test'
import assert from 'node:assert/strict'
import { Group, Matrix3, Vector3, Vector4, MeshStandardMaterial, ShaderLib } from 'three'
import { placeBeacon } from '../src/hdLighting.js'
import { applyShading } from '../src/hdShading.js'
import { strobeZ } from '../src/pickerChassis.js'
import { beaconOutput } from '../src/pickerBeacon.js'

test('5500 HD spill follows the tube and its baffles stay in tractor metres through yaw and tip',()=>{
  const truck=new Group(), chassis=new Group(), lamp=new Group()
  truck.add(chassis)
  chassis.scale.setScalar(.001)
  chassis.add(lamp)
  lamp.position.set(0,1177,strobeZ)
  const point=new Vector4(), axes=new Matrix3()
  const u={rlBeacon:{value:point},rlBeaconLocal:{value:axes}}
  for(const pose of [[0,0,0],[.04,-1.13,.032],[.2,2.2,-1.46]]){
    truck.rotation.set(...pose,'YXZ')
    truck.position.set(47.7,.24,32.2)
    placeBeacon(u,lamp,beaconOutput({picker:true,clock:.35}))
    const source=new Vector3().copy(point)
    assert.equal(point.w,1)
    assert.ok(source.distanceTo(truck.localToWorld(new Vector3(0,1.228,-.548)))<1e-9)
    for(const local of [new Vector3(0,-.034,.27),new Vector3(.24,.2,-.67),new Vector3(-.9,.06,.1)]){
      const world=truck.localToWorld(local.clone().add(new Vector3(0,1.228,-.548)))
      assert.ok(world.sub(source).applyMatrix3(axes).distanceTo(local)<1e-9)
    }
    placeBeacon(u,lamp,beaconOutput({picker:true,clock:.42}))
    assert.equal(point.w,0)
  }
})

test('5500 HD shader limits amber to visible receiving faces without another shadow map',()=>{
  const ren={renderBufferDirect(){},properties:{get:()=>({})}}
  const mat=new MeshStandardMaterial()
  const u={rlBeaconLocal:{value:new Matrix3()},rlBeacon:{value:new Vector4()}}
  const undo=applyShading({ren},u)
  undo.prepare(mat)
  const shader={uniforms:{},fragmentShader:ShaderLib.standard.fragmentShader}
  mat.onBeforeCompile(shader,ren)
  assert.equal(shader.uniforms.rlBeaconLocal,u.rlBeaconLocal)
  const f=shader.fragmentShader
  assert.ok(f.includes('rlAmber(P,N)*rlBeacon.w'))
  assert.ok(f.includes('rlBeaconLocal*ray'))
  assert.ok(f.includes('(1.-mast)*(1.-hood)*incidence'))
  assert.ok(!f.includes('rlLocal(P-rlBeacon.xyz'))
  undo()
  mat.dispose()
})
