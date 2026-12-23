// Flush epoxy in the wire sawcuts. Keep the small cross sections in their
// own mesh so the floor texture's 24–49 mm texels needn't resolve a 6 mm cut.
import * as T from 'three'
import { guidePaths, guideSlowDistance, guideMagnetOffset } from './guidePaths.js'

export function wireInlays() {
  const points = [], colours = [], index = [], paint = new T.Color()
  const vertex = (x, z, colour) => {
    points.push(x, 0, z)
    paint.setHex(colour).toArray(colours, colours.length)
    return points.length / 3 - 1
  }
  // One clipped-corner loop for the two passes. Only the straight portions
  // guide a truck. Short diagonal cuts take the return out of the lane.
  function circuit({xMin:a, xMax:b, z:lo}, {z:hi}) {
    const r = .17, k = Math.SQRT2 - 1
    const section = [
      [-.009,0x868888],[-.005,0x505559],[-.003,0x313837],
      [.003,0x3b403e],[.006,0x626766],[.009,0xadb0aa],
    ]
    let prev
    for(const [d, colour] of section) {
      // Mitre each offset strip where a diagonal meets the straight.
      const f = k*d
      const row = [
        [a+f,lo+d],[b-f,lo+d],[b+r-d,lo+r+f],[b+r-d,hi-r-f],
        [b-f,hi-d],[a+f,hi-d],[a-r+d,hi-r-f],[a-r+d,lo+r+f],
      ].map(([x,z])=>vertex(x,z,colour))
      if(prev) for(let i=0;i<8;i++){
        const j=(i+1)%8
        index.push(prev[i],row[i],row[j], prev[i],row[j],prev[j])
      }
      prev=row
    }
  }
  function plug(x,z) {
    const c = vertex(x,z,0x7a7268)
    for(let i=0;i<12;i++) {
      const a = -i*Math.PI/6, dx = Math.cos(a), dz = Math.sin(a)
      vertex(x+.016*dx,z+.016*dz,0x726e63)
      vertex(x+.021*dx,z+.021*dz,0x363e40)
      const u = c+1+2*i, v = c+1+2*((i+1)%12)
      index.push(c,u,v, u,u+1,v+1, u,v+1,v)
    }
  }
  // Small paired paint ticks at the acquisition point. The existing
  // white rack-end marks also cross the inlay at each aisle entrance.
  function marker(x,z,dir,side) {
    const mark=(dx,dz)=>vertex(x+dir*dx,z+side*dz,0xffc336)
    const a=mark(.36,.21), b=mark(.50,.06), c=mark(.57,.06), d=mark(.43,.21)
    if (dir*side>0) index.push(a,c,b,a,d,c)
    else index.push(a,b,c,a,c,d)
  }
  for (let i=0;i<guidePaths.length;i+=2) circuit(guidePaths[i],guidePaths[i+1])
  for (const {xMin,xMax,z} of guidePaths) {
    for (const [x,dir] of [[xMin,1],[xMax,-1]]) for(const side of [-1,1]){
      plug(x+dir*guideSlowDistance,z+side*guideMagnetOffset)
      marker(x,z,dir,side)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  const mesh = new T.Mesh(geo, new T.MeshLambertMaterial({
    vertexColors:true, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
  }))
  mesh.name = 'Guide wire inlays'
  mesh.receiveShadow = true
  return mesh
}
