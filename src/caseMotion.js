// A quiet pallet is a single mass in the truck solver. Only solve
// horizontal contacts when the deck demands more than static friction,
// then hand unsupported cartons to the 6-DOF world solver.
import {Vector3 as V} from 'three'
import {DT,G,palletPocket} from './spec.js'
import {loadBase,loadRot,massProps,rotateTensor} from './inertia.js'
import {poseStock} from './geometry.js'
import {weighCases} from './caseMass.js'
import {stepSpills} from './caseSpills.js'

const onDeck=c=>c.y-c.h*.5<.1501
// BREAKAGE §8.6.4. Kinetic values are estimates for dry corrugated board.
const timber=.48, board=.40
const depth=(a,b,axis,key)=>(a[key]+b[key])*.5-Math.abs(a[axis]-b[axis])
function support(c,cases) {
  let best=0, under
  for(const b of cases) {
    if(Math.abs(c.y-b.y-(c.h+b.h)/2)>.001)continue
    const dx=depth(c,b,'x','w'), dz=depth(c,b,'z','d')
    if(dx<=0 || dz<=0)continue
    const area=Math.min(dx,c.w,b.w)*Math.min(dz,c.d,b.d)
    if(area>best){under=b;best=area}
  }
  return under
}
function supported(c,lower) {
  // Is the centre still inside the bearing patch? Several neighbours
  // can form one bearing surface across a narrow seam.
  if(onDeck(c))return Math.abs(c.x)<.5 && Math.abs(c.z)<.6
  let left=Infinity,right=-Infinity,back=Infinity,front=-Infinity
  for(const b of lower){
    if(Math.abs(c.y-b.y-(c.h+b.h)/2)>.001 ||
        depth(c,b,'x','w')<=0 || depth(c,b,'z','d')<=0)continue
    left=Math.min(left,b.x-b.w/2);right=Math.max(right,b.x+b.w/2)
    back=Math.min(back,b.z-b.d/2);front=Math.max(front,b.z+b.d/2)
  }
  return left<=c.x && right>=c.x && back<=c.z && front>=c.z
}
function separate(a,b) {
  if(Math.abs(a.y-b.y)>=(a.h+b.h)*.5-1e-6)return
  const dx=depth(a,b,'x','w'), dz=depth(a,b,'z','d')
  if(dx<=0||dz<=0)return
  const axis=dx<dz?'x':'z',v=dx<dz?'vx':'vz', dir=a[axis]>b[axis]?1:-1
  const fraction=b.kg/(a.kg+b.kg), overlap=dir*Math.min(dx,dz)
  a[axis]+=fraction*overlap
  b[axis]-=(1-fraction)*overlap
  const dv=a[v]-b[v]
  if(dir*dv<0){
    a[v]-=fraction*dv
    b[v]+=(1-fraction)*dv
  }
}
function slide(s,p,accel,q,origin,velocity,omega,centre) {
  const force=new V(0,-G,0).sub(accel).applyQuaternion(q.clone().invert())
  const normal=Math.max(0,-force.y), drive=Math.hypot(force.x,force.z)
  if(!p.sliding && force.y<=0 && drive<=board*normal)return false
  const cases=p.cases.slice().sort((a,b)=>a.y-b.y)
  // Integrate relative to each supporting box. A top layer can ride
  // with the bottom one while the whole column slips on the pallet.
  for(const c of cases){
    const wood=onDeck(c), b=wood?null:support(c,cases)
    const vx=c.vx||0, vz=c.vz||0, bx=b?.vx||0, bz=b?.vz||0
    const x=vx+force.x*DT-bx, z=vz+force.z*DT-bz
    const speed=Math.hypot(x,z)
    const stick=Math.hypot(vx-(b?.prevX||0),vz-(b?.prevZ||0))<.0001 &&
      speed<=(wood?timber:board)*normal*DT
    const kinetic=wood ? .36 : .31
    const scale=stick||!speed?0:Math.max(0,1-kinetic*normal*DT/speed)
    c.prevX=vx;c.prevZ=vz
    c.vx=bx+x*scale;c.vz=bz+z*scale
    c.x+=c.vx*DT;c.z+=c.vz*DT
  }
  for(let pass=0;pass<4;pass++)for(let i=1;i<cases.length;i++)
    for(let j=0;j<i;j++)separate(cases[i],cases[j])
  const kept=[]
  // Briefly unloading the tyres (or a descending pallet in free fall)
  // is not itself a spill. Detach when bearing is lost or the deck inverts.
  const upright=1-2*(q.x*q.x+q.z*q.z)>0
  for(const c of cases){
    if(upright && supported(c,kept)){kept.push(c);continue}
    const pos=new V(c.x,c.y,c.z).applyQuaternion(q).add(origin)
    const v=new V(c.vx,0,c.vz).applyQuaternion(q).add(velocity)
      .add(new V().crossVectors(omega,pos.clone().sub(centre)))
    s.spills.push({...c,x:pos.x,y:pos.y,z:pos.z,q:q.clone(),v,omega:omega.clone()})
    s.note(c.sku+' fell off · '+c.kg+' kg')
  }
  p.sliding=kept.some(c=>Math.abs(c.vx)+Math.abs(c.vz)>1e-6)
  // Preserve pick order across a slide. No bin packing on a moving load.
  weighCases(p,kept.length===cases.length?p.cases:p.cases.filter(c=>kept.includes(c)))
  s.motion++
  if(kept.length!==cases.length)s.revision++
  return true
}

function updateStock(b) {
  const {body:a,p}=b
  a.im=1/p.mass
  a.c.set(p.lateral,palletPocket+p.cargoY,.6-p.depth)
  a.com.copy(a.c).applyQuaternion(b.q).add(new V(p.x,p.y,p.z))
  const w=p.inertiaW**2,h=p.inertiaH**2,d=p.inertiaD**2
  a.localInv.set(12*a.im/(h+d),0,0,0,12*a.im/(w+d),0,0,0,12*a.im/(w+h))
  a.inv=rotateTensor(a.localInv,b.q)
  b.l[1]=p.height/2
  poseStock(b)
  a.quiet=0
}

export function stepCases(s,walking=false) {
  if(s.spills.length){
    stepSpills(s)
    if(s.spills.some(c=>!c.sleeping))s.motion++
  }
  const p=s.load
  if(!walking && p?.cases?.length){
    const q=s.q.clone().multiply(loadRot(s))
    const centre=s.world(s.mass.parts.at(-1).pos)
    if(slide(s,p,s.demand,q,s.world(loadBase(s)),s.lastDeckVelocity||s.v,s.omega,centre)){
      s.mass=massProps(s)
      s.com=s.world(s.mass.c)
      s.inv=rotateTensor(s.mass.inv,s.q)
    }
  }
  if(s.awake.size)for(const b of s.awake){
    if(!b.p.cases?.length || !b.body?.filteredAccel)continue
    const {p,body:a}=b
    if(slide(s,p,a.filteredAccel,b.q,new V(p.x,p.y,p.z),a.v,a.omega,a.com))updateStock(b)
  }
}
