// Press-on traction option for the 4250. The shoulder notches stop short
// of the rolling centre rib. Dimensions are visual estimates in mm.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { mesh, rng } from './art.js'

const size = 384, pitches = 4, clamp = x => Math.max(0, Math.min(1, x))
let shared
function texture(data) {
  const t = new T.DataTexture(data,size,size)
  t.wrapS = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = 4
  t.needsUpdate = true
  return t
}

// The same four pitches tile every tyre. Both colour and tangent normals
// are mipmapped so individual lugs merge at warehouse viewing distances.
function tread() {
  if (shared) return shared
  const rand = rng(4250)
  const colour = new Uint8Array(size*size*4), normals = new Uint8Array(colour.length)
  const height = new Float32Array(size*size)
  // Overlapping dirt patches, short scrubs and pits. Wrap around the
  // circumference so even a mark crossing the mould seam stays whole.
  const dirt = new Float32Array(size*size)
  for (let i=0; i<1650; ++i) {
    const x = size*rand(), y = size*rand()
    const h = i<380 ? 4+15*rand() : .5+1.7*rand()
    const w = h*(.8+1.2*rand()), stain = (rand()-.65)*(i<380 ? .34 : .62)
    for (let a=Math.max(0,Math.ceil(y-h)); a<=y+h && a<size; ++a)
      for (let b=Math.ceil(x-w); b<=x+w; ++b)
        dirt[a*size+(b+size)%size] += stain*clamp(1-((a-y)/h)**2-((b-x)/w)**2)
  }
  for (let y=0; y<size; ++y) {
    const v = ((y+.5)/size-.5)*3, a = Math.abs(v) // ±1 at the shoulders
    const bend = Math.max(0, 1-Math.abs(a-.545)/.235)
    const offset = (v>0 ? .5 : 0) + .21*bend
    const width = .05+.04*clamp((a-.55)*2.5)
    const dust = clamp((1.07-a)*5)
    const grain = .94 + .045*rand() + .02*Math.sin(37*a)
    for (let x=0; x<size; ++x) {
      const u = (x+.5)*pitches/size - offset
      const gap = Math.abs(u-Math.round(u)) - width
      const end = Math.max(.219-a, a-1.11)
      const edge = Math.max(gap, end*1.5)
      const depth = clamp(.5-12*edge)
      const i = y*size+x, j = i*4
      // Grey transfer on the contact face, dark rubber in the recesses,
      // a slightly polished edge and fine circumferential drag marks.
      const face = .20 + .69*dust
      const tint = face*clamp(grain+dirt[i]+(rand()-.5)*.18) *
        (1-.91*depth+.11*clamp(1-Math.abs(edge-.053)*25))
      colour[j] = colour[j+1] = colour[j+2] = 255*tint
      colour[j+3] = 255
      height[i] = -5*depth + dirt[i]*.34 + .105*rand()
    }
  }
  for (let y=0; y<size; ++y) for (let x=0; x<size; ++x) {
    const i = y*size+x, j = i*4
    const dx = height[x ? i-1 : i+size-1] - height[x+1<size ? i+1 : i-size+1]
    const dy = height[y ? i-size : i] - height[y+1<size ? i+size : i]
    const k = 127/Math.sqrt(dx*dx+dy*dy+1)
    normals[j] = Math.round(128+k*dx)
    normals[j+1] = Math.round(128+k*dy)
    normals[j+2] = Math.round(128+k)
    normals[j+3] = 255
  }
  return shared = {map:texture(colour), normalMap:texture(normals)}
}

const moulds = new Map()
function mould(w, compact) {
  const drive = w.powered, r = w.radius*1000, a = w.width*500
  const key = [r,a,compact].join('/')
  if (moulds.has(key)) return moulds.get(key)
  const d = drive ? 13 : 8, band = drive ? 142.875 : 82.55
  const edge = compact ? [[band,-a],[r-d,-a],[r-2,-a+.4*d],[r,-a+d]]
    : [[band,-a+2],[band+2,-a],[band+5,-a],[band+6,-a+.6],[band+8,-a+.6],
      [band+9,-a],[r-d-5,-a],[r-d-4,-a+.7],[r-d-3,-a+.7],[r-d-2,-a],
      [r-d,-a],[r-.54*d,-a+.09*d],[r-.22*d,-a+.33*d],[r-1,-a+.65*d],[r,-a+d]]
  const profile = [...edge, ...edge.slice().reverse().map(([r,x])=>[r,-x]), edge[0]]
  const count = drive ? 20 : 16, segments = count*(compact ? 2 : 6)
  const geo = new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),segments)
  const {uv, position, normal} = geo.attributes
  const meridian = profile.map((_,j)=>[normal.getY(j),normal.getZ(j)])
  const samples = compact ? [0,.5] : [0,.1,.4,.5,.6,.9]
  for (let i=0; i<=segments; i++) {
    // Sample the two staggered groove exits and their lips. Only pull
    // rubber inward, retaining the solver radius across the centre rib.
    const u = Math.floor(i/samples.length) + samples[i%samples.length]
    const angle = 2*Math.PI*u/count, sn = Math.sin(angle), cs = Math.cos(angle)
    for (let j=0; j<profile.length; ++j) {
      const [radius,x] = profile[j], k = i*profile.length+j
      const v = x/a + Math.sign(x)*.086*(r-radius)/d
      const exit = !compact && u%1 === (x>0 ? .5 : 0)
      const notch = exit ? .32*d*clamp(1-Math.abs(Math.abs(v)-.995)*9) : 0
      position.setXYZ(k,x,-sn*(radius-notch),cs*(radius-notch))
      uv.setXY(k,u/pitches,.5+v/3)
      const [axial, radial] = meridian[j]
      normal.setXYZ(k,axial,-sn*radial,cs*radial)
    }
  }
  moulds.set(key,geo)
  return geo
}

function compound(w) {
  return new T.Color(w.powered ? 0x9f9f9c : 0x555457)
}

export function dockTyre(roll,w) {
  const dry = compound(w), wet = dry.clone().multiplyScalar(.29)
  const rubber = new T.MeshStandardMaterial({color:dry, roughness:.89, ...tread()})
  const tyre = mesh(roll,mould(w,false),rubber,0,0,0)
  return {roll,rubber,tyre,dry,wet}
}

// The parking brake holds each wheel in its last pose until the next
// handover. Bake all four bands in one draw, including spin and swivel.
export function parkedTyres(g,s) {
  const parts = s.wheels.map(w=>{
    const geo = mould(w,true).clone()
    const c = compound(w).multiplyScalar(1-.71*w.wet)
    const colour = new Float32Array(geo.attributes.position.count*3)
    for (let i=0; i<colour.length; i+=3) c.toArray(colour,i)
    geo.setAttribute('color',new T.BufferAttribute(colour,3))
    geo.scale(.001,.001,.001).rotateX(-w.spin)
    geo.translate(w.axleX,w.radius,w.powered ? w.z : 0)
    if (!w.powered) geo.rotateY(s.steer)
    return geo
  })
  const rubber = new T.MeshStandardMaterial({roughness:.89,vertexColors:true,...tread()})
  const tyres = mesh(g,mergeGeometries(parts),rubber,0,0,0)
  tyres.name = '4250 • parked press-on tyres'
  return tyres
}
