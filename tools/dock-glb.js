// Bake a neutral 4250 or 7500 directly from the live vehicle assembly.
// The desktop export needs no instancing extension.
import * as T from 'three'
import { computeMikkTSpaceTangents } from 'three/addons/utils/BufferGeometryUtils.js'
import * as MikkTSpace from 'three/addons/libs/mikktspace.module.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { Vehicle } from '../src/truck.js'
import { Sim } from '../src/physics.js'
import { version } from '../package.json'

async function exportTruck(model='4250') {
  if(!['4250','7500'].includes(model))throw new Error('Unknown truck '+model)
  if (model==='7500') await MikkTSpace.ready
  const scene=new T.Scene()
  const truck=new Vehicle(scene)
  const s=new Sim({truck:model,spawn:'open',height:.17,mass:0,extension:0,tilt:0,shift:0})
  // Set the chassis reference pose before the bogies sample the floor.
  // Removing tyre deflection afterwards leaves the 7500 rollers below it.
  s.o.set(0,0,0)
  s.q.identity()
  truck.update(s)
  // Floor decals belong to the warehouse and stay in world coordinates.
  scene.remove(truck.shadow,truck.pshadow)
  const g=truck.g
  if(g.name!=='ReachWorks '+s.spec.name || s.load || s.h!==.17 || s.reach || s.tilt || s.shift || s.steer)
    throw new Error('Unexpected truck or starting pose')
  g.userData={
    model:g.name,revision:'ReachLab '+version,units:'m',
    posture:'Upright, lift 170 mm, no load, steering centred, joystick in neutral',
    dimensions:'Reconstructed for simulation. See README.md in the source package.'
  }
  if(!s.dock){
    for(const [node,name] of [
      [truck.mast,'Triplex mast'],[truck.mast.children[0]?.children[0],'Outer mast'],
      [truck.mid,'Intermediate mast'],[truck.top,'Inner mast'],
      [truck.deck.reachDashboard,'Reach operator station'],[truck.deck.footwell,'Floor'],
      [truck.deck.pedal,'Deadman pedal'],[truck.deck.stop,'Power disconnect'],
      [truck.deck.ring,'Steering bezel'],[truck.deck.tiller,'Steering disc']
    ]) if(node) node.name ||= name
  }
  truck.inspection.visible=false
  truck.load.visible=false
  let parts=0, triangles=0, meshCount=0
  function prepare(o,ancestor) {
    if(o.isLOD) o.levels.forEach(({object},i)=>object.visible=i===0)
    if(!o.visible)return false
    const label=o.name||ancestor
    if(o.isMesh) {
      if(o.isInstancedMesh) {
        // The 7500 also instances textured decals. Keep one UV set per
        // copy, and preserve baked as well as per-instance vertex colour.
        const n=o.count, src=o.geometry, attr=src.attributes, pos=attr.position
        const uv=o.material.map && attr.uv ? new Float32Array(n*pos.count*2) : null
        if(o.material.map && !uv)throw new Error('Missing texture coordinates on '+label)
        const a=new Float32Array(n*pos.count*3), b=new Float32Array(a.length), c=new Float32Array(a.length)
        const len=src.index?.count??pos.count, idx=new Uint32Array(len*n)
        const colour=new T.Color(), vec=new T.Vector3(), m=new T.Matrix4(), nm=new T.Matrix3(), mult=new T.Color()
        for(let i=0;i<n;i++){
          o.getMatrixAt(i,m)
          nm.getNormalMatrix(m)
          const reflected=m.determinant()<0
          if(o.instanceColor)o.getColorAt(i,colour)
          if(uv)uv.set(attr.uv.array,i*pos.count*2)
          for(let j=0;j<pos.count;j++){
            const k=3*(i*pos.count+j)
            vec.fromBufferAttribute(pos,j).applyMatrix4(m).toArray(a,k)
            vec.fromBufferAttribute(attr.normal,j).applyNormalMatrix(nm).toArray(b,k)
            if(attr.color) mult.fromBufferAttribute(attr.color,j).multiply(colour).toArray(c,k)
            else colour.toArray(c,k)
          }
          for(let j=0;j<len;j++){
            const source=reflected ? j+2-2*(j%3) : j
            idx[len*i+j]=i*pos.count+(src.index?.getX(source)??source)
          }
        }
        const geo=new T.BufferGeometry()
        for(const [key,array] of [['position',a],['normal',b],['color',c]])geo.setAttribute(key,new T.BufferAttribute(array,3))
        if(uv)geo.setAttribute('uv',new T.BufferAttribute(uv,2))
        geo.setIndex(new T.BufferAttribute(idx,1))
        const mat=o.material.clone()
        mat.vertexColors=true
        const out=new T.Mesh(geo,mat)
        out.name=label+' • repeated hardware'
        out.position.copy(o.position);out.quaternion.copy(o.quaternion);out.scale.copy(o.scale)
        o.parent.add(out)
        prepare(out,label)
        return false
      }
      o.name ||= ancestor+' • surface '+(++meshCount)
      // Omit erased construction faces and orthonormalise packed normals.
      // A shared geometry can also be used with a textured material.
      // Strip unused UVs on an export-only copy.
      if(o.geometry.attributes.uv && !Object.values(o.material).some(x=>x?.isTexture)){
        o.geometry=o.geometry.clone()
        o.geometry.deleteAttribute("uv")
      }
      const geo=o.geometry
      const normal=geo.attributes.normal
      const v=new T.Vector3()
      if(normal) {
        const f=new Float32Array(normal.count*3)
        for(let i=0;i<normal.count;i++){
          v.fromBufferAttribute(normal,i)
          if (v.lengthSq()<1e-16)v.set(0,1,0)
          v.normalize().toArray(f,i*3)
        }
        geo.setAttribute('normal',new T.BufferAttribute(f,3))
      }
      // Carry the grained vinyl bolster's tangent frame with the mesh
      // so different viewers agree on the normal-map orientation.
      if(o.material.normalMap && !geo.attributes.tangent){
        computeMikkTSpaceTangents(geo,MikkTSpace)
      }
      triangles+=(geo.index?.count??geo.attributes.position.count)/3
      parts++
      return true
    }
    for(const child of o.children.slice()) if(!prepare(child,label))o.remove(child)
    return !!o.children.length
  }
  prepare(g,g.name)
  g.updateMatrixWorld(true)
  const bb=new T.Box3().setFromObject(g,true)
  const file=await new GLTFExporter().parseAsync(scene,{binary:true,onlyVisible:true,trs:true,maxTextureSize:2048})
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([file],{type:'model/gltf-binary'}))
  a.download='ReachWorks-'+model+'.glb'
  a.click()
  return {model:g.name,revision:g.userData.revision,parts,triangles,bounds:[bb.min.toArray(),bb.max.toArray()],bytes:file.byteLength}
}
window.exportTruck=exportTruck
