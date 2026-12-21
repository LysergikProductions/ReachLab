// Reduced-order estimate for gameplay. None of the fracture parameters is
// measured on a ReachWorks fork. Lengths in m, stress and E in MPa.
// Four corner fibres per station retain their own reversal and crack
// histories. The summary reports one governing flaw, never the sum of
// unrelated cracks. Forecast copies must include the hidden histories.
const E = 210000, yieldMPa = 825
const Kc = 75                       // assumed MPa sqrt(m)
const initiate = .060              // reference tensile plastic strain
const seed = .00010                // assumed initial 0.10 mm surface flaw
const paris = 1.65e-11              // m per cycle, K in MPa sqrt(m)
const threshold = 2                // short crack estimate, MPa sqrt(m)
const stride = 8                    // state per monitored fibre
const deadBand = 35                 // E times the reversal deadband (MPa)

// Smooth Q&T 4140 coupon strain-life curve, Iteration 67, p.5 and App.1:
// https://fde.uwaterloo.ca/Fde/Materials/SMDIdbase/Steel/FatigueReports/Iter_067.pdf
// Scale only the elastic coefficient by the ratio of our yield strength
// to cyclic yield (871.3 MPa). Transfer to forged forks and extrapolation
// outside .003–.010 strain amplitude are estimates. Tabulate on a log scale.
const reversals = Float64Array.from({length:161}, (_,i)=>10**(i/16))
const amplitudes = reversals.map(r=>1447.2*(yieldMPa/871.3)*r**(-.055)+E*3.042*r**(-.809))
function usage(amplitude) {
  if (amplitude < amplitudes.at(-1)) return 0
  let lo=0, hi=amplitudes.length-1
  while(hi-lo>1){
    const i=(hi+lo)>>1
    if(amplitudes[i]>amplitude)lo=i
    else hi=i
  }
  const t=Math.max(0,(amplitudes[lo]-amplitude)/(amplitudes[lo]-amplitudes[hi]))
  return 1/(reversals[lo]+t*(reversals[hi]-reversals[lo]))
}

function blank(count){
  return {damage:0,fatigue:0,crack:0,at:0,broken:false,cause:'',face:'',mode:'',
    depthMM:0,intensity:0,critical:Kc,history:new Float64Array(count*4*stride),
    flaws:Array(count).fill(null),governing:-1}
}
export function copyFracture(f){
  return {...f,history:f.history.slice(),flaws:f.flaws.map(v=>v?{...v}:null)}
}

const vertical = face=>face==='top'||face==='bottom'
function flaw(g,face,depth,cause){
  const size=vertical(face)?2*g.half:2*g.rx*g.xmax
  if(!(depth>0 && depth<.7*size))throw new RangeError('Initial crack must be within the intact ligament range')
  return {face,depth,size,cause,corner:-1}
}
function report(f,g,j,c,intensity,mode=''){
  // Prefer the deepest relative crack. A fracture always wins.
  if(f.broken||(!mode && j!==f.governing && c.depth/c.size<=f.crack))return
  f.governing=j
  f.at=g.u
  f.damage=1
  f.crack=mode?1:c.depth/c.size
  f.depthMM=1000*(mode?c.size:c.depth)
  f.broken=!!mode
  f.cause=c.cause
  f.face=c.face
  f.mode=mode
  f.intensity=intensity
  if(mode)f.criticalDepthMM=1000*c.depth
}
// Establish a defined starting flaw in the experimental specimen. Nothing
// in the subsequent force solve distinguishes this from a naturally grown
// crack. No impulse, fracture time or failure location is prescribed.
export function initialFlaw(p,g,j,face,depthMM){
  if(!['top','bottom','left','right'].includes(face))throw new RangeError('Unknown crack face')
  const c=flaw(g,face,depthMM*.001,'pre-existing')
  const f=p.fracture??=blank(p.zones.length)
  if(f.broken || f.flaws[j])throw new Error('Section already damaged')
  f.flaws[j]=c
  report(f,g,j,c,0)
  p.version++
  return f
}

// Through-width edge-crack surrogate. The opening bending moment loads
// the remaining section modulus (proportional to ligament depth squared).
// A closing moment seats the faces and bypasses this concentration.
export function netSection(c,g,n,x,y){
  const normal=vertical(c.face)?y*g.ymax:x*g.xmax
  const sign=c.face==='top'||c.face==='right'?1:-1
  return n+normal*sign>0 ? 1/(1-c.depth/c.size) : 1
}

// A reversal is only counted after motion in the opposite direction.
// Under a stationary load neither this counter nor Paris growth advances.
// Uses successive half cycles rather than a full offline rainflow count.
function reverse(h,i,e,sigma){
  const d=h[i+7], dif=e-h[i+5]
  if(!d || d*dif>=0){
    if(!d && Math.abs(dif)<deadBand)return 0
    h[i+5]=e;h[i+6]=sigma
    if(!d)h[i+7]=Math.sign(dif)
    return 0
  }
  if(Math.abs(dif)<deadBand)return 0
  const ds=Math.abs(Math.max(0,h[i+6])-Math.max(0,h[i+4]))
  if(ds>0){
    const amplitude=.5*Math.abs(h[i+5]-h[i+3])
    h[i+2]=Math.min(1,h[i+2]+usage(amplitude))
  }
  h[i+3]=h[i+5];h[i+4]=h[i+6];h[i+5]=e;h[i+6]=sigma;h[i+7]=-d
  return ds
}

// Single-edge tension approximation. For deep flaws or a grossly yielded
// section K is only an indicator. Use a separate tensile tearing limit.
const edge=c=>1.12*Math.sqrt(Math.PI*c.depth)
function opens(c,x,y){
  return c.face==='top'?y>0:c.face==='bottom'?y<0:c.face==='right'?x>0:x<0
}

export function damageSection(p,g,j,n,tx,ty,bias,dt,triax){
  const z=p.zones[j]
  let f=p.fracture
  if(f?.broken)return
  if(!f){
    if(!z && Math.abs(n)+g.xmax*Math.abs(tx)+g.ymax*Math.abs(ty)+Math.abs(bias)<200)return
    f=p.fracture=blank(p.zones.length)
  }
  const h=f.history
  let c=f.flaws[j],traction=0,delta=0,tearing=0,maxTension=0
  for(let k=0;k<4;k++){
    const a=g.corners[k],x=g.x[a],y=g.y[a],i=(4*j+k)*stride
    const local=bias?bias*g.notch[a]:0
    const nominal=n+tx*x+ty*y+local
    const plastic=z?z.fibre[a]:0
    const e=z?nominal+z.n+z.x*x+z.y*y:nominal
    const stress=e-plastic
    const ds=reverse(h,i,e,stress)
    const de=Math.max(0,(plastic-h[i])/E)
    h[i]=plastic
    // Positive plastic increments under tension only. The heel gets the
    // S0 plane-stress triaxiality estimate. Other fibres use uniaxial
    // tension. Mild rate sensitivity and the notch multiplier are assumed.
    const weight=de>0 && stress>0 ?
      (y>0 && bias ? triax : 1)/(1+.01*Math.log1p(de/dt)) : 0
    const prior=h[i+1]+h[i+2]
    h[i+1]+=de*weight/initiate
    const spent=h[i+1]+h[i+2]
    if(!c && spent>f.damage && !f.crack){
      f.at=g.u;f.fatigue=h[i+2];f.damage=Math.min(1,spent)
    }
    if(!c && spent>=1){
      const face=Math.abs(tx*x)>Math.abs(ty*y+local)?(x>0?'right':'left'):(y>0?'top':'bottom')
      c=f.flaws[j]=flaw(g,face,seed,h[i+2]>.5?'fatigue':'overload')
      c.corner=k
    }
    if(!c || !opens(c,x,y))continue
    // Use the opening traction, bounded by the local hardening stress.
    // This avoids interpreting an elastic trial peak as a real stress.
    const opening=Math.max(0,Math.min(stress,yieldMPa+Math.abs(plastic)*.01/.99))
    traction=Math.max(traction,opening)
    if(c.corner===k || c.corner<0){
      delta=Math.max(delta,ds)
      const excess=Math.max(0,spent-Math.max(prior,1))
      tearing=Math.max(tearing,c.cause==='pre-existing'?de*weight:excess*initiate)
      maxTension=Math.max(maxTension,Math.max(0,plastic/E))
    }
  }
  if(!c)return
  // Paris m=3 and short-crack threshold use the order of magnitude in
  // IIW XIII-2151-07 / XV-1254-07, Table 3.6-1 (steel in air).
  // Keep both load reversal and ductile tearing in units of metres.
  const range=edge(c)*delta
  if(range>threshold)c.depth+=.5*paris*range**3
  c.depth+=Math.min(tearing*.12,c.size) // assumed 1.2 mm per 1% beyond initiation
  const K=edge(c)*traction
  const mode=K>=Kc?'toughness':maxTension>=.12?'tearing':c.depth>=.7*c.size?'ligament':''
  report(f,g,j,c,K,mode)
}
