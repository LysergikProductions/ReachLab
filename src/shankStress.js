// Nominal stresses in the vertical legs of the two hooked forks.
// Use the same seat offset and distributed horizontal bearing faces as
// test/strain-study/{bars,dock-bars}.js. Heights are above the blade
// surface in the tilted fork frame, in metres. The seat bears vertically
// at the upper edge of the return. The hooks are assumed to stay seated.
import {barLoad, shankCentre, shankWeight} from './barLoad.js'
import {section, dockSection, spans, shankHeight} from './flex.js'
import {DEG, dockTruck, pickerTruck, clamp} from './spec.js'

const reach={seat:.059, lower:[.093,.173], upper:[.488,.500], section}
const dock={seat:.058, lower:[.059,.158], upper:[.432,.454], section:dockSection}
const midpoint=([a,b])=>(a+b)/2

// Peak plane-stress von Mises estimate across a rectangular section.
// The larger normal magnitude at a given depth occurs where axial and
// bending stress add. Include the neutral axis and both outer fibres.
function equivalent(axial,bending,shear){
  const edge=axial+bending, shear2=3*shear*shear
  if(bending*bending>=shear2)return edge
  let peak=edge*edge
  for(let i=0;i<16;i++){
    const t=i/16, normal=axial+t*bending
    peak=Math.max(peak,normal*normal+shear2*(1-t*t)**2)
  }
  return Math.sqrt(peak)
}

function shank(b,spec,hook,c,s){
  const thickness=spec.shank??spec.blade, z=thickness/2
  const area=spec.forkWidth*thickness, modulus=area*thickness/6
  const {down:V,forward:F,moment:M}=barLoad(b,spec,hook.section,z,c,s)
  const {seat,lower,upper}=hook
  // Horizontal loads on the two bars from moment and force equilibrium.
  const top=(M+seat*V-midpoint(lower)*F)/(midpoint(upper)-midpoint(lower))
  const bottom=F-top
  const weight=shankWeight(spec), length=2*(shankHeight-shankCentre)
  const values=new Float64Array(spans+1)
  for(let i=0;i<=spans;i++){
    const y=i*shankHeight/spans
    // Remove steel above this cut from the whole-fork wrench. Spread
    // the shank mass uniformly while preserving the bar model's centroid.
    const above=Math.min(length,shankHeight-y)
    const own=weight*above/length
    const supported=y>=upper[1]?V:0
    let Q=F+own*s
    let B=M+z*V-y*F+own*s*(shankHeight-above/2-y)+(seat-z)*supported
    const N=V-own*c-supported
    // Only the part of a bearing face below the cut contributes. Its
    // resultant acts at the centre of that part, even inside the patch.
    for(const patch of [lower,upper]){
      const [lo,hi]=patch
      const h=clamp(y-lo,0,hi-lo)
      const reaction=(patch===lower?bottom:top)*h/(hi-lo)
      Q-=reaction
      B+=reaction*(y-lo-h/2)
    }
    values[i]=equivalent(Math.abs(N)/area,Math.abs(B)/modulus,1.5*Q/area)*1e-6
  }
  return values
}

export function shankStress(sample,spec){
  if(spec===pickerTruck)return null
  const hook=spec===dockTruck?dock:reach
  const a=(sample.tilt||0)*DEG,c=Math.cos(a),s=Math.sin(a)
  const {left,right}=sample.flex
  // Same left/right channel convention as the horizontal blade bands.
  return {upper:shank(left,spec,hook,c,s),lower:shank(right,spec,hook,c,s),
    spanMM:shankHeight*1000}
}
