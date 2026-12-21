// Force-controlled, biaxial fibre sections in the local fork frame.
// The ordinary tip solver supplies recoverable flex. Here we integrate
// ONLY the permanent strain, so the elastic compliance is counted once.
import { copyFracture, initialFlaw, netSection, damageSection } from './fracture.js'
import { truck, dockTruck } from './spec.js'
import { sleeve, sleeveWidth, sleeveHeight } from './sleeves.js'
import { width, thickness, E, spans } from './flex.js'

export const yieldMPa = 825
const b = .01                 // assumed post-yield slope / initial slope
const elasticTime = .012      // same dashpot as bearing and bladeContact
const flowTime = .001         // regularize a load step near full plasticity
const sub = 3                 // three material sections per visual interval
const limit = .13             // numerical envelope above the local tearing criterion
const fy = yieldMPa
const basis = new Map()

// CarriageLab 02.1 continuum/results.json, fine Q9 cut basis S0.
// Axial tension (N), downward shear (N), clockwise moment (N m).
// H is 2 mm below the inner heel of the reference R20, 102 x 44 fork.
export function heelStress(N,V,M){
  const xx=-3.8229456323563e-5*N +1.626906612829538e-4*V +.02130524484310662*M
  const yy=-3.0602133779245e-4*N +4.30485746859062e-4*V +.02130523508865525*M
  const xy= 1.3415431993966e-4*N -2.48964267744501e-4*V -.01741452417640182*M
  return Math.sqrt(xx*xx+yy*yy-xx*yy+3*xy*xy)
}
// Gauss-Legendre quadrature. Each station integrates over the area of
// the core and, if fitted, the four walls of the enclosing sleeve.
function rule(n){
  const points=[]
  for(let i=0;i<n;i++){
    let z=Math.cos(Math.PI*(i+.75)/(n+.5)),d
    for(let k=0;k<10;k++){
      let a=1,p=z
      for(let j=2;j<=n;j++)[a,p]=[p,((2*j-1)*z*p-(j-1)*a)/j]
      d=n*(z*p-a)/(z*z-1)
      z-=p/d
      if(Math.abs(p)<1e-14)break
    }
    points.push([z,2/((1-z*z)*d*d)])
  }
  return points
}
const across=rule(6), layers=rule(16), wall=rule(3)
function section(u,t,ext){
  const core=u<t.forkLength, w=core?width(u):0, h=core?thickness(u,t.blade):0
  const W=ext?sleeveWidth(u):w, H=ext?sleeveHeight(u):h
  const x=[],y=[],a=[],notch=[]
  let A=0,Ix=0,Iy=0
  function patch(cx,cy,wx,hy,nx,ny){
    for(const [i,wi] of nx)for(const [j,wj] of ny){
      const X=cx+i*wx/2,Y=cy+j*hy/2,da=wi*wj*wx*hy/4
      a.push(da);x.push(X);y.push(Y)
      A+=da; Ix+=da*X*X; Iy+=da*Y*Y
    }
  }
  if(core)patch(0,0,w,h,across,layers)
  if(ext)for(const sign of [-1,1]){
    patch(0,sign*(H-.005)/2,W,.005,across,wall)
    patch(sign*(W-.009)/2,0,.009,H-.01,wall,across)
  }
  const rx=Math.sqrt(Ix/A),ry=Math.sqrt(Iy/A)
  // Orthonormal basis {1, x/rx, y/ry}. Correct only the first 20 mm
  // for the local heel concentration. Remove its force and moment
  // projections to avoid adding a second external load at the heel.
  const heel=!ext && u<.020
  let avg=0,bend=0
  for(let i=0;i<a.length;i++){
    a[i]/=A; x[i]/=rx; y[i]/=ry
    if(heel){
      const surface=Math.min(1,Math.max(0,(y[i]*ry/h-.25)/(.25-.002/.044)))
      notch.push(surface); avg+=surface*a[i]; bend+=surface*a[i]*y[i]
    }
  }
  if(heel){
    const scale=(1-(u/.02)**2)/(1-avg-bend*h*(.5-.002/.044)/ry)
    for(let i=0;i<a.length;i++)notch[i]=(notch[i]-avg-bend*y[i])*scale
  }
  const corners=[0,0,0,0]
  for(let k=0;k<4;k++){
    const X=(k&1)?1:-1,Y=(k&2)?1:-1
    let best=-Infinity
    for(let i=0;i<x.length;i++){
      const score=X*x[i]+Y*y[i]
      if(score>best){best=score;corners[k]=i}
    }
  }
  return {u,rx,ry,corners,ax:1e-6/A,bx:1e-6/(A*rx),by:1e-6/(A*ry),half:H*.5,
    xmax:W*.5/rx,ymax:H*.5/ry,weights:Float64Array.from(a),
    x:Float64Array.from(x),y:Float64Array.from(y),notch:heel?Float64Array.from(notch):null}
}
function sections(blade){
  const key=(blade.dock?2:0)+(blade.extended?1:0)
  if(!basis.has(key)){
    const t=blade.dock?dockTruck:truck
    const n=spans*sub, step=(blade.extended?sleeve.length:t.forkLength)/n
    const cells=Array.from({length:n},(_,i)=>section((i+.5)*step,t,blade.extended))
    basis.set(key,{cells,step,t})
  }
  return basis.get(key)
}
function blank(n){
  return {yieldMPa,util:0,peak:0,tipX:0,tipY:0,tipZ:0,version:0,limited:false,flowing:false,
    trial:new Float64Array(3*n), zones:Array(n).fill(null), root:new Float64Array(3),
    heelMPa:0, location:0, pending:false}
}
// Initial condition for a controlled crack experiment. Resolve the cut to
// the nearest material station so its geometry, loads and output agree.
export function seedCrack(blade,depthMM,face='top',at=0){
  if(blade.isClamp)throw new RangeError('Gripper arms have no fork fracture calibration')
  const {cells,step}=sections(blade)
  if(!(at>=0 && at<=cells.length*step))throw new RangeError('Crack outside blade')
  const j=Math.min(cells.length-1,Math.floor(at/step))
  return initialFlaw(blade.plastic??=blank(cells.length),cells[j],j,face,depthMM)
}

export function copyPlastic(p){
  if(!p)return p
  const q={...p}
  if(p.fracture)q.fracture=copyFracture(p.fracture)
  for(const k of ['root','trial','X','Y','Z'])if(p[k])q[k]=p[k].slice()
  q.zones=p.zones.map(z=>z?{...z,fibre:z.fibre.slice()}:null)
  return q
}

// Return mapping with linear kinematic hardening. Plastic history and
// section means are stored as stress equivalents E*strain (MPa).
// Under prescribed force and moments the three generalized strains are
// unknown. Solve their increments together, integrating the consistent
// 3 x 3 section tangent over all currently yielding fibres.
function project(g,p,index,n,x,y,local,dt){
  const {weights:w,x:X,y:Y,notch}=g
  let h=p.zones[index]
  if(!h && !local && Math.abs(n)+g.xmax*Math.abs(x)+g.ymax*Math.abs(y)<=fy)return false
  const k=(1-b)/(1+flowTime/dt)
  let dn=0,dx=0,dy=0
  const a=n+(h?.n||0), l=x+(h?.x||0), v=y+(h?.y||0)
  for(let it=0;it<16;it++){
    let f=-dn,r=-dx,t=-dy
    let A=1,B=0,C=0,D=1,F=0,H=1
    for(let i=0;i<w.length;i++){
      const xi=X[i], yi=Y[i]
      const trial=a+dn+(l+dx)*xi+(v+dy)*yi+(local?notch[i]*local:0)-(h?h.fibre[i]/(1-b):0)
      const over=Math.abs(trial)-fy
      if(over<=1e-8)continue
      const c=k*w[i], force=c*Math.sign(trial)*over
      f+=force; r+=force*xi; t+=force*yi
      A-=c; B-=c*xi; C-=c*yi; D-=c*xi*xi; F-=c*xi*yi; H-=c*yi*yi
    }
    if(Math.max(Math.abs(f),Math.abs(r),Math.abs(t))<1e-8)break
    // Symmetric elimination. A positive hardening slope keeps the
    // section tangent positive definite through a full plastic hinge.
    const d=D-B*B/A, e=F-B*C/A
    const j=(t-C*f/A-e*(r-B*f/A)/d)/(H-C*C/A-e*e/d)
    const i=(r-B*f/A-e*j)/d
    dn+=(f-B*i-C*j)/A; dx+=i; dy+=j
  }
  if(Math.abs(dn)+Math.abs(dx)+Math.abs(dy)<1e-8)return false
  if(!h)h=p.zones[index]={n:0,x:0,y:0,fibre:new Float64Array(w.length)}
  // Integrate the committed values, including any clipped fibres. Keep
  // reverse yielding possible even after reaching the model envelope.
  let d0=0,d1=0,d2=0,changed=false
  const max=E*1e-6*limit
  for(let i=0;i<w.length;i++){
    const xi=X[i],yi=Y[i],old=h.fibre[i]
    const trial=a+dn+(l+dx)*xi+(v+dy)*yi+(local?notch[i]*local:0)-old/(1-b)
    if(Math.abs(trial)>fy+1e-8){
      let next=old+k*Math.sign(trial)*(Math.abs(trial)-fy)
      if(Math.abs(next)>max){p.limited=true;next=Math.sign(next)*max}
      if(Math.abs(next-old)>1e-8)changed=true
      h.fibre[i]=next
    }
    const value=w[i]*h.fibre[i]
    d0+=value;d1+=value*xi;d2+=value*yi
  }
  h.n=d0;h.x=d1;h.y=d2
  return changed
}

function integrate(p,model){
  if(!p.Y)for(const key of ['X','Y','Z'])p[key]=new Float64Array(spans+1)
  const {step,cells}=model
  const factor=step/(E*1e-6)
  let ax=0,ay=0,x=0,y=0,z=0
  // Small section strains can produce appreciable rotations. March the
  // unloaded centreline at its stretched length using midpoint angles.
  for(let j=0;j<cells.length;j++){
    const s=cells[j], h=p.zones[j]
    const dx=h?h.x*factor/s.rx:0, dy=h?h.y*factor/s.ry:0
    const a=ax+dx*.5, c=ay+dy*.5, theta=Math.hypot(a,c)
    const length=step+(h?h.n*factor:0)
    const radial=theta>1e-9?Math.sin(theta)/theta:1
    x+=length*a*radial; y+=length*c*radial
    z+=step-length*Math.cos(theta)-dy*s.half
    ax+=dx;ay+=dy
    if((j+1)%sub===0){
      const i=(j+1)/sub
      p.X[i]=x;p.Y[i]=y;p.Z[i]=z
    }
  }
  p.tipX=x;p.tipY=y;p.tipZ=z;p.version++
}

// Input forces are in N, distance u runs outward from the heel, +Y up,
// +Z towards the shank. The physical stress follows the steel component
// of the Kelvin-Voigt response, not an instantaneous impulse divided by dt.
export function updatePlastic(blade,loads,dt){
  if(blade.plastic?.fracture?.broken){
    blade.plastic.util=blade.plastic.heelMPa=0
    return false
  }
  if(!loads.length&&!blade.plastic?.pending){
    if(blade.plastic)blade.plastic.flowing=false
    return false
  }
  const model=sections(blade), {cells,t}=model
  const p=blade.plastic??=blank(cells.length),rate=dt/(elasticTime+dt)
  let N=0,V=0,M=0
  for(const f of loads){
    N-=f.z;V-=f.y;M-=f.u*f.y+(f.dy+t.blade*.5)*f.z
  }
  const root=p.root
  root[0]+=rate*(N-root[0]);root[1]+=rate*(V-root[1]);root[2]+=rate*(M-root[2])
  // Scale the 44 mm cut by area and section modulus on the 4250.
  // An extension changes the section, so use its composite fibres alone.
  const scale=.044/t.blade
  p.heelMPa=blade.extended?0:heelStress(root[0]*scale,root[1]*scale,root[2]*scale**2)
  const ah=1e-6/(t.forkWidth*t.blade)
  const nominal=ah*(root[0]+6*root[2]*(1-4/44)/t.blade)
  const notch=Math.sign(nominal)*p.heelMPa-nominal
  // Mean stress / equivalent stress at the CarriageLab heel cut.
  const trace=(-3.44250794116013e-4*root[0]+5.931763081275938e-4*root[1])*scale+
    .04261047993176187*root[2]*scale**2
  const triax=p.heelMPa>0?Math.exp(1.5*Math.max(0,Math.min(.4,trace/(3*p.heelMPa)-1/3))):1
  let peak=p.heelMPa,where=0,flowing=false
  for(let j=0;j<cells.length;j++){
    const s=cells[j],u=s.u
    let x=0,y=0,z=0
    for(const f of loads)if(u<f.u){
      x+=(f.u-u)*f.x+f.dx*f.z
      y-=(f.u-u)*f.y+(f.dy+s.half)*f.z
      z-=f.z
    }
    const i=3*j, trial=p.trial
    let n=trial[i]+=rate*(s.ax*z-trial[i])
    let tx=trial[i+1]+=rate*(s.bx*x-trial[i+1])
    let ty=trial[i+2]+=rate*(s.by*y-trial[i+2])
    const c=p.fracture?.flaws[j]
    const net=c?netSection(c,s,n,tx,ty):1
    if(net>1){
      const vertical=c.face==='top'||c.face==='bottom'
      n*=net
      tx*=vertical?net:net*net
      ty*=vertical?net*net:net
    }
    let stress=Math.abs(n)+s.xmax*Math.abs(tx)+s.ymax*Math.abs(ty)
    const bias=s.notch?notch*net:0
    if(bias){
      for(let k=0;k<s.x.length;k++)stress=Math.max(stress,
        Math.abs(n+s.x[k]*tx+s.y[k]*ty+s.notch[k]*bias))
    }
    if(stress>peak){peak=stress;where=u}
    if(project(s,p,j,n,tx,ty,bias,dt))flowing=true
    if(!blade.isClamp)damageSection(p,s,j,n,tx,ty,bias,dt,triax)
  }
  p.flowing=flowing
  p.pending=loads.length>0||peak>1e-6||flowing
  p.util=p.pending?peak/fy:0
  p.peak=Math.max(p.peak,p.util)
  p.location=where
  if(flowing)integrate(p,model)
  if(p.fracture?.broken){
    p.flowing=p.pending=false
    p.version++
    return true
  }
  return flowing
}
