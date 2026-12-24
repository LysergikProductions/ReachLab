// 13 slide positions, 8 independent load cases per position. The
// projected tensors are decoded lazily on the first inspection.
import { encoded, offsets } from './strainBasis.js'
import { strainLoads } from './strainLoads.js'
import { DEG } from './spec.js'

const reach = {encoded,offsets,stressScale:20,rotationScale:3e5,forceScale:8}
function decode({encoded}) {
  const packed = atob(encoded)
  const table = new Int16Array(2*packed.length/3)
  for (let i=0, j=0; i<packed.length; i+=3) {
    const b = packed.charCodeAt(i+1)
    table[j++] = ((packed.charCodeAt(i)<<8) | b)<<16>>20
    table[j++] = ((b<<8) | packed.charCodeAt(i+2))<<20>>20
  }
  return table
}

// Linear superposition at individual material points before taking any
// norm. Each candidate stores five signed components of a deviatoric
// tensor with the Euclidean metric of von Mises stress.
function evaluate(index, modes, reverse, gain, field, {offsets,table,forceScale,rotationScale,stressScale}) {
  let start = offsets[index]
  for (let i=0;i<6;i++) {
    let force = 0
    for (let k=0;k<8;k++) force += table[start++] * modes[k]
    field.guides[i] += gain*force*forceScale
  }
  for (let r=0;r<2;r++) {
    const bar = r ? field.lower : field.upper
    const rotation = r ? field.lowerRotation : field.upperRotation
    for (let j=0;j<33;j++) {
      const n = table[start++], p = reverse ? 32-j : j
      let peak2 = 0
      for (let i=0;i<n;i++) {
        let a=0,b=0,c=0,d=0,e=0
        for (let k=0;k<8;k++) {
          const m = modes[k]
          a+=m*table[start++]; b+=m*table[start++]; c+=m*table[start++]
          d+=m*table[start++]; e+=m*table[start++]
        }
        peak2 = Math.max(peak2,a*a+b*b+c*c+d*d+e*e)
      }
      let angle = 0
      for (let k=0;k<8;k++) angle += table[start++]*modes[k]
      rotation[p] += gain*angle/(rotationScale*DEG)
      bar[p] += gain*Math.sqrt(peak2)/stressScale
    }
  }
}

export function stressField(gauges, carriage) {
  return stressKernel(gauges,strainLoads(gauges, carriage),reach)
}

// Each truck supplies its own load projection and independently calibrated
// solid response. Unpack only when a field is actually being displayed.
export function stressKernel(gauges,load,basis) {
  basis.table??=decode(basis)
  const {offsets}=basis
  const [c,s,x,y,z,u,v,w] = load.modes
  // Only positive slide is stored. Mirror BOTH load resultants and
  // bar stations to recover negative slide. No symmetry in the load
  // split or in the longitudinal pressure centres is assumed.
  const symmetric=x===u && y===v && z===w
  const reverse = gauges.shift < 0 || (gauges.shift === 0 &&
    (x>u || (x===u && (z>w || (z===w && y>v)))))
  const modes = reverse ? [c,s,u,v,w,x,y,z] : load.modes
  const field = {
    upper:new Float64Array(33), lower:new Float64Array(33),
    upperRotation:new Float64Array(33), lowerRotation:new Float64Array(33),
    guides:new Float64Array(6), load
  }
  const t = Math.min(1, Math.abs(gauges.shift)/.102)*(offsets.length-1)
  const p = Math.floor(t), f=t-p
  evaluate(p, modes, reverse, 1-f, field,basis)
  if (f>0) evaluate(p+1, modes, reverse, f, field,basis)
  if (reverse) {
    const g=field.guides
    field.guides=new Float64Array([g[2],g[3],g[0],g[1],g[5],g[4]])
  }
  // Suppress small left/right differences from envelope pruning in a
  // strictly centred symmetric case by keeping the larger local estimate.
  if (gauges.shift===0 && symmetric)
    for (const a of [field.upper,field.lower])
      for (let j=0;j<16;j++) a[j]=a[32-j]=Math.max(a[j],a[32-j])
  field.upperPeak = Math.max(...field.upper)
  field.lowerPeak = Math.max(...field.lower)
  field.upperTwist = Math.max(...field.upperRotation)-Math.min(...field.upperRotation)
  field.lowerTwist = Math.max(...field.lowerRotation)-Math.min(...field.lowerRotation)
  // Near-zero contact force may round negative after mode quantisation.
  field.unseated = Math.min(...field.guides) < -50
  return field
}
