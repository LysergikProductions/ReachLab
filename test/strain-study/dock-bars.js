// C40TT integral sideshifter. Millimetres, N, N/mm². Local X forward,
// Y up from fork surface and Z right. X reverses the art model's Z.
// The rectangular solids differ in height. Both have 804 mm spans.
import {solidCore, barField, barAudit} from './bar-solid.js'
import {f64,plus,minus,scale,dot,axpy,combination,solveDense,patch,traction,resultant,rigid,rectangularJ} from './bars.js'
import {dockTruck, G} from '../../src/spec.js'

const sizes = [[28,84,804],[28,99,804]]
const cy = [412,108.5]
const half = sizes.map(dim=>dim.map(x=>x/2))
const weights = sizes.map(([a,b,c])=>a*b*c*7800e-9*G)
const slideWeight = dockTruck.carriage*.6*G
// A fitted end face carries translations and rotations to the 48 x 36 mm
// post centreline at X=-68, Z=±385. No clamped nodes at the outer ends.
function end(core,origin,side) {
  const [,y,z]=origin
  const [B,H]=core.size, edge=z+side*402
  const area=patch(core,origin,'End tie','tie',[-72,y-H/2,edge],[-44,y+H/2,edge])
  const [tx,ty,tz,rx,ry,rz]=Array.from({length:6},()=>f64(core.dof))
  for(const [i,v,x,y] of area.rows) {
    tx[i]=ty[i+1]=tz[i+2]=v
    rx[i+2]=y*12/H**2
    ry[i+2]=-x*12/B**2
    rz[i]=-y*12/(B*B+H*H)
    rz[i+1]=x*12/(B*B+H*H)
  }
  const dx=-10,dz=-17*side
  const ux=combination([tx,1],[ry,dz])
  const uy=combination([ty,1],[rz,dx],[rx,-dz])
  const uz=combination([tz,1],[ry,-dx])
  return {area,ux,uy,uz,rx,ry,rz,tx,ty}
}
function supports(cores, shift) {
  const origins=cy.map(y=>[-58,y,shift])
  const columns=[],ends=[],guides=[]
  // The two 98 mm bronze pads on each side have a 4 mm centre gap.
  // Project vertical support at X=-104.5 to the back face with a moment.
  function guide(bar,name,y,h,side,direction,offset=0) {
    const core=cores[bar], f=f64(core.dof)
    for(const z of [91*side,193*side]) {
      const area=patch(core,origins[bar],name,'bearing',[-72,y-h/2,z-49],[-72,y+h/2,z+49])
      axpy(f,traction(core,area,direction),.5)
      if(offset) for(const [i,,,dy] of area.rows) f[i]-=.5*dy*12*offset/(h*h)
    }
    guides.push({bar,column:columns.length,f,name})
    columns.push({D:bar?[null,f]:[f,null],flexibility:0})
  }
  const L=cy[0]-cy[1],A=48*36,Ix=A*36**2/12,Iz=A*48**2/12
  const mu=cores[0].mu,r=40
  const shear=I=>L**3/(12*I)+L/((5/6)*mu*A)
  for(const side of [-1,1]){
    guide(0,'Shelf pad',406,68,side,[0,1,0],-32.5)
    guide(0,'Captive liner',399,16,side,[-1,0,0])
    guide(1,'Lower bearing',131,30,side,[1,0,0])
    const [u,l]=cores.map((core,b)=>end(core,origins[b],side))
    ends.push(u)
    function link(a,b,flexibility) {columns.push({D:[a,b],flexibility})}
    link(u.uy,scale(l.uy,-1),L/A)
    link(combination([u.ux,1],[u.rz,L/2]),combination([l.ux,-1],[l.rz,L/2]),shear(Iz))
    link(combination([u.uz,1],[u.rx,-L/2]),combination([l.uz,-1],[l.rx,-L/2]),shear(Ix))
    link(scale(u.rx,r),scale(l.rx,-r),L*r*r/Ix)
    link(scale(u.ry,r),scale(l.ry,-r),L*r*r/(mu*rectangularJ(48,36)))
    link(scale(u.rz,r),scale(l.rz,-r),L*r*r/Iz)
  }
  // The common sideways translation is a free datum. Relative translation
  // remains in the system, so end posts can transfer transverse shear.
  const rigidModes=[]
  cores.forEach((core,b)=>rigid(core).forEach((r,i)=>{
    if(b||i!==2)rigidModes.push({b,r})
  }))
  const n=columns.length, count=n+rigidModes.length
  const matrix=Array.from({length:count},()=>f64(count))
  for(const c of columns)c.GD=c.D.map((f,b)=>f&&cores[b].solve(f))
  columns.forEach(({D,flexibility},i)=>{
    columns.forEach(({GD},j)=>{
      for(let b=0;b<2;b++) if(D[b]&&GD[b])matrix[i][j]+=dot(D[b],GD[b])
    })
    matrix[i][i]+=flexibility
    rigidModes.forEach(({b,r},j)=>{
      if(D[b])matrix[n+j][i]=matrix[i][n+j]=dot(r,D[b])
    })
  })
  return {origins,shift,columns,matrix,rigidModes,ends,guides}
}
function applied(cores,q,{origins,ends}) {
  const [c,s]=q.modes
  const loads=cores.map(core=>f64(core.dof))
  function apply(b,name,a,d,f) {
    const area=patch(cores[b],origins[b],name,'load',a,d)
    axpy(loads[b],traction(cores[b],area,f))
  }
  for(const hand of [-1,1]){
    const j=hand<0?2:5, z=q.shift+hand*dockTruck.forkOffset*1000
    const V=q.modes[j]*8000, F=q.modes[j+1]*1000, M=q.modes[j+2]*4000000
    const upper=(M+58*V-108.5*F)/(443-108.5)
    // Project the notched crest vertically onto the net section.
    apply(0,'Hook seat',[-72,454,z-43],[-44,454,z+43],[0,-V,0])
    apply(0,'Hook return',[-72,432,z-43],[-72,454,z+43],[upper,0,0])
    apply(1,'Shank',[-44,59,z-51],[-44,158,z+51],[F-upper,0,0])
  }
  for(const b of [0,1]) {
    const o=origins[b],w=weights[b]
    apply(b,'Bar weight',minus(o,half[b]),plus(o,half[b]),[-w*s,-w*c,0])
  }
  // Preserve the 60% moving-frame mass and centroid of inertia.js.
  const rem=slideWeight-weights[0]-weights[1]
  const pitch=(w,x,y)=>-w*((x+58)*c-(y-412)*s)
  const moment=pitch(slideWeight,-45,405)-pitch(weights[1],-58,108.5)
  for(const u of ends) {
    axpy(loads[0],u.tx,-.5*rem*s)
    axpy(loads[0],u.ty,-.5*rem*c)
    axpy(loads[0],u.rz,.5*moment)
  }
  return loads
}
let cores,system
export function solveDockBars(q,{mesh=[2,4,48]}={}) {
  const E=q.ec*1000
  if(!cores || q.nu!==cores[0].nu || mesh.some((n,i)=>n!==cores[0].mesh[i])){
    cores=sizes.map(size=>solidCore(mesh,q.nu,size))
    system=null
  }
  if(!system||system.shift!==q.shift)system=supports(cores,q.shift)
  const {columns,matrix,rigidModes,origins,guides}=system
  const f=applied(cores,q,system)
  const eu=f.map((v,b)=>cores[b].solve(v))
  const rhs=f64(matrix.length),n=columns.length
  columns.forEach(({D},i)=>{
    for(let b=0;b<2;b++)if(D[b])rhs[i]-=dot(D[b],eu[b])
  })
  rigidModes.forEach(({b,r},j)=>rhs[n+j]=-dot(r,f[b]))
  const p=solveDense(matrix.map(row=>row.slice()),rhs)
  columns.forEach(({D,GD},i)=>{
    for(let b=0;b<2;b++)if(D[b]){
      axpy(f[b],D[b],p[i])
      axpy(eu[b],GD[b],p[i])
    }
  })
  rigidModes.forEach(({b,r},j)=>axpy(eu[b],r,p[n+j]))
  return cores.map((core,b)=>({
    ...barField(core,origins[b].slice(),E,eu[b]),
    patches:guides.filter(g=>g.bar===b).map(g=>({
      name:g.name,kind:'bearing',...resultant(core,scale(g.f,p[g.column]))
    })),
    balance:{...resultant(core,f[b]),...barAudit(core,eu[b],f[b],E)},
  }))
}
