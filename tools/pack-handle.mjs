import * as T from 'three'
import { MeshoptSimplifier } from 'meshoptimizer'
import { deflateRawSync } from 'node:zlib'
import fs from 'node:fs'
await MeshoptSimplifier.ready
const file = fs.readFileSync(process.argv[2])
const len=file.readUInt32LE(12), model = JSON.parse(file.toString('utf8',20,20+len))
const binary = file.subarray(len+28)
function data(index) {
 const a=model.accessors[index], b=model.bufferViews[a.bufferView], arr = ({5123: Uint16Array,5125:Uint32Array,5126:Float32Array})[a.componentType]
 const offset=binary.byteOffset+(b.byteOffset||0)+(a.byteOffset||0)
 return new arr(binary.buffer,offset,a.count*({VEC3:3,SCALAR:1})[a.type])
}
const pivots=[1,22,45,51,56,61,66], meshes=pivots.map(()=>[]), names=pivots.map(i=>model.nodes[i].name)
const states=[]
function processNode(id,mat=new T.Matrix4(),slot=-1){
 const n=model.nodes[id]
 let tx=mat.clone().multiply(new T.Matrix4().compose(
  new T.Vector3().fromArray(n.translation||[0,0,0]), new T.Quaternion().fromArray(n.rotation||[0,0,0,1]), new T.Vector3(1,1,1)))
 if(pivots.includes(id)){
  slot=pivots.indexOf(id)
  states[slot]=[new T.Vector3().setFromMatrixPosition(tx).toArray(), new T.Quaternion().setFromRotationMatrix(tx).toArray()]
  tx.identity()
 }
 if(n.mesh!=null){
  for (const p of model.meshes[n.mesh].primitives) {
   const positions = new T.BufferAttribute(data(p.attributes.POSITION).slice(),3)
   const normals = new T.BufferAttribute(data(p.attributes.NORMAL).slice(),3)
   positions.applyMatrix4(tx)
   normals.applyNormalMatrix(new T.Matrix3().getNormalMatrix(tx))
   const vertices=[], map=new Map(), pos=[], norm=[]
   for(let j=0; j<positions.count;j++) {
    const pt=positions.array.slice(j*3,j*3+3), nt=normals.array.slice(j*3,j*3+3)
    const key=[...pt,...nt].join('|')
    if(!map.has(key)) { map.set(key,pos.length/3); pos.push(...pt); norm.push(...nt) }
    vertices.push(map.get(key))
   }
   const indices=Uint32Array.from(data(p.indices),i=>vertices[i])
   const posArray=new Float32Array(pos),normArray=new Float32Array(norm)
   const lods=[indices]
   for(const [ratio,error,threshold] of [[.155,.00025,96],[.033,.001,32]]) {
     const [idx,err]=MeshoptSimplifier.simplifyWithAttributes(indices,posArray,3,normArray,3,[.012,.012,.012],null,
         Math.min(indices.length,Math.max(threshold,Math.floor(indices.length/3*ratio))*3),error,['ErrorAbsolute'])
     lods.push(idx)
   }
   meshes[slot].push({pos,norm,lods,material:p.material})
   console.log(n.name,pos.length/3,lods.map(a=>a.length/3))
  }
 }
 for(const c of n.children||[]) processNode(c,tx,slot)
}
processNode(0)
const mats = model.materials.map(m=> {
 const {baseColorFactor, metallicFactor,roughnessFactor}=m.pbrMetallicRoughness
 return [baseColorFactor.slice(0,3),metallicFactor,roughnessFactor]
})
const chunks=[], meta=[]
function add(values,channels=1,bytes=2){
 const n=values.length/channels, b=Buffer.alloc(values.length*bytes)
 let max=0
 for(let j=0;j<channels;j++){
  let prev=0
  for(let i=0;i<n;i++){
   const v=values[i*channels+j]
   const delta=v-prev
   for(let k=0;k<bytes;k++) b[(j*bytes+k)*n+i]=(delta>>>(8*k))&255
   prev=v
  }
 }
 chunks.push(b)
}
let sums=[0,0,0]
for(const [i,parts] of meshes.entries()) {
 const pos=[], norm=[], levels=[[],[],[]], groups=[[],[],[]]
 let base=0
 for (const p of parts.sort((a,b)=>a.material-b.material)){
  for(const v of p.pos)pos.push(v)
  for(const v of p.norm)norm.push(v)
  for(const [j,idx] of p.lods.entries()){
   if(!idx.length) continue
   const groupsForLOD=groups[j], prev=groupsForLOD.at(-1)
   if(prev && prev[0]===p.material) prev[1]+=idx.length
   else groupsForLOD.push([p.material,idx.length])
   for (const k of idx) levels[j].push(k+base)
  }
  base+=p.pos.length/3
 }
 const min=[0,1,2].map(a=>Math.min(...pos.filter((v,i)=>i%3===a)))
 const step=[0,1,2].map(a=>(Math.max(...pos.filter((v,i)=>i%3===a))-min[a])/65535)
 console.log(names[i],pos.length/3,levels.map(a=>a.length/3),'step um',step.map(v=>v*1e6))
 add(pos.map((v,j)=>Math.round((v-min[j%3])/step[j%3])),3)
 add(norm.map(v=>Math.round(v*32767)),3)
 for(const [j,idx] of levels.entries()) { add(idx,1,base<65536?2:3); sums[j]+=idx.length/3 }
 meta.push([names[i],...states[i],base,min,step,groups])
}
console.log('triangles',sums)
const blob=Buffer.concat(chunks), compact=deflateRawSync(blob,{level:9}).toString('base64')
console.log('raw',blob.length,'base64',compact.length)
fs.writeFileSync(process.argv[3]||'handleData.new.js','// Rigid surfaces, pivot frames and view-dependent indices from the supplied ReachLab joystick model.\nexport const handleMaterials = '+JSON.stringify(mats)+'\nexport const handleParts = '+JSON.stringify(meta)+'\nexport const handlePacked = "'+compact+'"\n')
