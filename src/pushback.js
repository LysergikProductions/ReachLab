// The trolley is a rigid body. Only the four treads, flanges, keepers
// and end buffers refer to the parent lane. Once clear of it, a trolley
// retains its momentum and the same collision geometry in the warehouse.
import {Vector3 as V, Quaternion, Matrix3} from 'three'
import {PB, lanes, normal, front, onLane, railQ} from './pushSpec.js'
import {DT,G,clamp} from './spec.js'
import {rotateTensor, up} from './inertia.js'
import {floorTerrain, floorVelocity} from './dockSurface.js'
import {obb, overlap, broad, manifold, fixedNear, palletBox} from './geometry.js'
import {wakeParked} from './parkedBody.js'
import {patch,wake} from './stock.js'
import {seatGoal} from './hoist.js'
import {freight} from './freight.js'

const across=new V(0,0,1), halfGauge=PB.gauge/2, down=normal.clone().negate(), rear=front.clone().negate()
const gap=.0025, sides=[-1,1], centre=new V(0,-.027,0)
const I=new Matrix3().set(6.95,0,0, 0,16.35,0, 0,0,9.55).invert()
const vector=(c,x,y,z)=>new V(x,y,z).applyQuaternion(c.q).add(c.o)
const at=(c,p)=>c.o.clone().add(p)
const track=(i,p)=>p.clone().sub(lanes[i].o).applyQuaternion(new Quaternion().copy(railQ).invert())
const raise=(c,y)=>vector(c,0,y,0)
const wheels=[]
for(const side of sides)for(const end of sides)
  wheels.push({side,end,r:new V(end*PB.axleX,PB.axleY,side*halfGauge)})
const shape=[]
const part=(kind,x,y,z,w,h,d)=>shape.push({kind,x,y,z,w,h,d})
for(const a of sides) {
  part('shelf',0,-.019,a*.40483125,PB.half*2,.038,.0888625)
  part('toe',PB.half-.007,-.055,a*halfGauge,.014,.0432,.05)
  for(const end of sides) {
    const edge=PB.rail/2+PB.play
    part('roller',end*PB.axleX,PB.axleY,a*(halfGauge+(edge-.017)/2),PB.tread*2,2*PB.tread,edge+.017)
    part('flange',end*PB.axleX,PB.axleY,a*(halfGauge+edge+.003175),2*PB.flange,2*PB.flange,.00635)
  }
  part('keeper web',.544,(PB.tabY-.038)/2,a*(PB.halfW-.003175),.052,-.038-PB.tabY,.00635)
  part('keeper lug',.544,PB.tabY,a*(PB.halfW-.003175+.013),.052,.00635,.030)
}
for(const [x,w] of [[PB.half-.036,.072],[0,.064],[-PB.half+.036,.072]])
  part('shelf',x,-.019,0,w,.038,.7208)
part('cart stop',PB.half,(PB.stop-.038)/2,0,PB.lip,PB.stop+.038,PB.plate)

function hulls(c,i){
  return shape.filter(p=>p.kind!=='keeper lug'||!(c.broken & (p.z<0?1:2))).map(p=>{
    const b=obb(vector(c,p.x,p.y,p.z),c.q,p.w,p.h,p.d,p.kind)
    b.cart=i
    return b
  })
}
function home(l,i){
  const r={o:onLane(l,-PB.start,PB.deck,0),q:l.q.clone(),mode:'rail',spin:0,broken:0,
    depth:0,rests:4,force:0,active:false,body:null,speed:0,spinRate:0,quiet:0}
  r.boxes=hulls(r,i)
  return r
}
// The immutable home poses are shared by prediction branches and spares.
const empty=lanes.map(home)
export function initPush(s){
  s.push=empty.map(c=>({...c,o:c.o.clone(),q:c.q.clone()}))
  s.pushMoving=false
  s.pushRevision=0
  // Dock 09 is the photographed bay. Seed its left lane, and the centre
  // lane in the two-pallet exercise only. These are regular cargo bodies.
  for(const i of (s.cfg.spawn==='pushback'?[72,73]:[72])){
    const c=s.push[i]
    const pos=vector(c,PB.half-PB.lip/2-.6,0,0)
    const b=palletBox(freight('cartons',8100+i,{...pos,yaw:Math.PI/2,mass:900,uid:'dock-'+i}))
    b.q.premultiply(c.q)
    b.e.forEach(e=>e.applyQuaternion(c.q))
    b.o.copy(pos).addScaledVector(b.e[1],b.l[1])
    b.a=b.radius(new V(1,0,0))
    b.b=b.radius(up)
    b.c=b.radius(across)
    s.stock.push(b)
  }
}
export function packPush(s){
  const changed=[]
  for(const [i,c] of s.push.entries()) if(c.body){
    const a=c.body
    changed.push([i,c.o.toArray(),c.q.toArray(),c.spin,c.mode,c.broken,c.active,c.rests,c.depth,
      c.speed,c.quiet,c.spinRate,c.force,a.com.toArray(),a.v.toArray(),a.L.toArray(),a.omega.toArray()])
  }
  return changed
}
function body(c){
  return {com:raise(c,-.027),im:1/PB.mass,v:new V(),L:new V(),omega:new V(),inv:rotateTensor(I,c.q)}
}
export function unpackPush(data){
  const list=empty.map(c=>({...c,o:c.o.clone(),q:c.q.clone()}))
  for(const [i,o,q,spin,mode,broken,active,rests,depth,speed,quiet,spinRate,force,com,v,L,w] of data){
    const c=list[i]
    c.o.fromArray(o)
    c.q.fromArray(q)
    Object.assign(c,{spin,mode,lastMode:mode,broken,active,rests,depth,speed,quiet,spinRate,force,body:body(c),boxes:hulls(c,i)})
    c.body.com.fromArray(com)
    c.body.v.fromArray(v)
    c.body.L.fromArray(L)
    c.body.omega.fromArray(w)
  }
  return list
}
export function engage(s,c){
  c.active=true
  s.pushMoving=true
  const a=c.body??=body(c)
  if(a.prepared!==s.clock){
    a.prepared=s.clock
    a.inv=rotateTensor(I,c.q)
    a.omega.copy(a.L).applyMatrix3(a.inv)
    a.v.y-=G*DT
  }
  return a
}
const contact=(a,p,n,depth,mu)=>patch(a,null,{point:p,n,depth},mu)
function rollers(c,i,rows){
  const a=c.body
  let captive=0,above=0
  c.wheelRows=[]
  c.keeperRows=[]
  const margin=Math.max(.003,DT*(a.v.length()+a.omega.length()*.8))
  for(const {r,side} of wheels) {
    const pt=at(c,r.clone().applyQuaternion(c.q)), p=track(i,pt)
    const rise=p.y-PB.rail-PB.tread, dz=p.z-side*halfGauge
    if(p.x< -PB.length || p.x>-.018 || Math.abs(dz)>.033 || rise<-.026)continue
    if(rise<PB.flange-PB.tread) {
      above++
      for(const dir of sides)if(dir*dz>PB.play-margin){
        const plane=across.clone().multiplyScalar(-dir)
        rows.push(contact(a,pt,plane,dir*dz-PB.play,.035))
      }
    }
    if(rise<=margin) {
      const w=contact(a,pt.addScaledVector(normal,-PB.tread),normal,-rise,PB.rolling)
      w.rollingCart=true
      c.wheelRows.push(w)
      rows.push(w)
    }
  }
  for (const side of sides) {
    const mask=side<0?1:2
    if(c.broken&mask)continue
    const pt=vector(c,.544,PB.tabY,side*.464), p=track(i,pt)
    if(!((p.x<-.023 && p.x>-.1754) || (p.x< -1.0976 && p.x> -1.4024)))continue
    if(Math.abs(p.z-side*.464)>.023 || p.y>.043)continue
    captive++
    const depth=p.y-(PB.deck+PB.tabY+PB.keeperGap)
    if(depth>=-margin) {
      const k=contact(a,pt,down,depth,.15)
      k.mask=mask
      c.keeperRows.push(k)
      rows.push(k)
    }
  }
  // The rubber bumper contacts the downturned toes. Once the cart is
  // lifted above the two front plates there is no longitudinal end stop.
  for(const side of sides)for(const end of sides) {
    const pt=vector(c,end*PB.half,end>0?-.071:-.022,side*halfGauge)
    const p=track(i,pt)
    if(Math.abs(p.z-side*halfGauge)>.069||p.y>(end>0?.068:.141)||p.y<0)continue
    const depth=end>0?p.x+PB.start-PB.half:-(p.x+PB.start+PB.half+PB.stroke)
    if(depth< -margin || depth>.06)continue
    const dir=end>0?rear:front
    const b=contact(a,pt,dir,depth,.12)
    if(depth>-.001 && a.v.dot(dir)<-.18)b.normal.goal+=-.075*a.v.dot(dir)
    rows.push(b)
  }
  if(!above && !captive){
    c.mode='free'
    c.quiet=0
  } else c.mode=above===4?'rail':'lifting'
}
function manifoldRows(rows,a,b,left,right,mu,pad){
  const hit=overlap(left,right,pad)
  if(!hit)return
  for(const h of manifold(left,right,hit,pad))rows.push(patch(a,b,h,mu))
}
// Free carts use frame members instead of a solid bounding box. The open
// areas remain available to the blades and all four wheels can hit the slab.
function surroundings(s,c,i,rows){
  const a=c.body
  const sweep=Math.max(gap,DT*(a.v.length()+.8*a.omega.length()))
  const near=fixedNear(s,c.o.x,c.o.z,1+sweep,1+sweep)
  for(const b of c.boxes) {
    for(const f of near){
      if(!broad(b,f,sweep))continue
      if(f.lane===i && c.mode!=='free')continue
      if(f.parked){
        const hit=overlap(b,f,sweep)
        if(hit)for(const h of manifold(b,f,hit,sweep)){
          const row=patch(a,wakeParked(s,f),h,.32)
          row.headB=f.head; row.forkB=f.passiveSide
          rows.push(row)
        }
      }else manifoldRows(rows,a,null,b,f,.32,sweep)
    }
    if(b.o.y-b.b>.32+sweep)continue
    for(const x of sides)for(const y of sides)for(const z of sides) {
      const pt=b.o.clone().addScaledVector(b.e[0],x*b.l[0]).addScaledVector(b.e[1],y*b.l[1]).addScaledVector(b.e[2],z*b.l[2])
      const n=new V(), depth=(floorTerrain(s,pt.x,pt.z,n)-pt.y)*n.y
      if(depth< -sweep)continue
      const row=contact(a,pt,n,depth,.39)
      row.normal.goal+=floorVelocity(s,pt.x,pt.z)*n.y
      rows.push(row)
    }
  }
}
export function truckCart(s,a,b,dv,rows,spin){
  const c=s.push[b.cart]
  const pad=Math.max(.002,DT*(s.groundSpeed+(c.body?.v.length()||0)))
  const hit=overlap(a,b,pad)
  if(!hit)return
  const other=engage(s,c)
  for(const h of manifold(a,b,hit,pad)){
    const vel=spin?dv.clone().add(new V().crossVectors(spin,h.point.clone().sub(a.o))):dv
    const r=patch(s,other,h,a.kind==='load'?.38:.25,vel)
    r.relative=vel
    r.kind=a.kind
    r.steel=true
    r.side=a.forkSide
    r.cart=b.cart
    r.normal.goal=seatGoal(h.depth,vel.dot(h.n))
    if(!s.tip && (a.kind==='fork'||a.kind==='carriage') && h.n.y>.6) r.under=true
    if(a.kind==='load' && h.n.y>.6 && hit.depth>=-.001)s.unseat=true
    rows.push(r)
  }
}
function within(b,c,pad){
  return Math.abs(b.o.x-c.o.x)<b.a+.85+pad && Math.abs(b.o.y-c.o.y)<b.b+.85+pad && Math.abs(b.o.z-c.o.z)<b.c+.85+pad
}
export function pushContacts(s,rows){
  if (!s.pushMoving && !s.awake.size) return false
  // Start a dormant cart from the first moving pallet touching it.
  for(const b of s.awake)for(const c of s.push) {
    if(c.active || !within(b,c,.03))continue
    if(c.boxes.some(h=>broad(b,h,c.depth>1.15 ? .04 : .01)))engage(s,c)
  }
  if(!s.pushMoving)return false
  const done=new Set()
  for(const [i,c] of s.push.entries()) if(c.active)done.add(i)
  for(const i of done){
    const c=s.push[i], a=engage(s,c)
    c.wheelRows=c.keeperRows=null
    if(c.mode!=='free')rollers(c,i,rows)
    if(c.mode!=='rail')surroundings(s,c,i,rows)
    const pad=Math.max(gap,DT*(a.v.length()+a.omega.length()*.8))
    for (const b of s.stock){
      if(!within(b,c,pad+.12))continue
      const sweep=Math.max(pad,b.body?.v.length()*DT||0)
      for(const f of c.boxes) {
        if(!broad(b,f,sweep))continue
        const hit=overlap(b,f,sweep)
        if(!hit)continue
        const other=wake(s,b)
        for(const q of manifold(b,f,hit,sweep)){
          const t=patch(other,a,q,.39)
          t.cartCargo=i
          rows.push(t)
        }
      }
    }
    if(c.mode==='rail')continue
    for(let j=0;j<s.push.length;j++){
      const d=s.push[j]
      if(i===j || Math.abs(c.o.x-d.o.x)>1.7 || c.o.distanceToSquared(d.o)>3.1)continue
      if(j<i && d.active && d.mode!=='rail')continue
      for(const b of c.boxes)for(const f of d.boxes)if(broad(b,f,pad)){
        manifoldRows(rows,a,engage(s,d),b,f,.24,pad)
        done.add(j)
      }
    }
  }
  return true
}
// A full lane is one resting contact group. Otherwise the large mass
// ratio leaves a small residual velocity and an idle cart creeps forever.
// Require a loaded deck, the other pallet seated on both rails, alignment,
// low speeds and no truck contact. Lifting either load wakes the group.
function parkedPair(s,i,c,rows){
  if(c.mode!=='rail' || c.rests!==4 || c.depth<1.15 || c.force<PB.mass*G*1.4 ||
     c.body.v.lengthSq()>16e-6 || c.body.omega.lengthSq()>64e-6 || Math.abs(c.speed)>.00045)return
  let back,entry
  for(const b of s.stock){
    if(Math.abs(b.o.z-c.o.z)>.07 || Math.abs(b.o.x-c.o.x)>1.4 || b.p.y<lanes[i].y || b.p.y>lanes[i].y+.30)continue
    if(!b.body || b.supported || b.body.drift || b.body.v.lengthSq()>9e-6 ||
       b.body.omega.lengthSq()>36e-6 || b.e[1].dot(normal)<.99998)return
    const p=track(i,new V(b.p.x,b.p.y,b.p.z))
    if(Math.abs(p.y-PB.deck)<.003 && Math.abs(p.x+PB.start+c.depth)<.07)back=b
    if(Math.abs(p.y-PB.rail)<.003 && Math.abs(p.x+PB.start)<.07)entry=b
  }
  if(!entry || !back || (!overlap(entry,back,.003) && !overlap(entry,c.boxes.find(b=>b.kind==='cart stop'),.003)) ||
     rows.some(r=>r.cart===i || r.stock===back || r.stock===entry))return
  return [entry,back]
}
function halt(a){
  a.v.set(0,0,0)
  a.L.set(0,0,0)
  a.omega.set(0,0,0)
}
export function advancePush(s,rows){
  if(!s.pushMoving)return
  s.pushMoving=false
  for (const [i,c] of s.push.entries()) {
    if(!c.active)continue
    const a=c.body, oldMode=c.lastMode||'rail'
    for (const k of c.keeperRows||[]) if(k.normal.p/DT>PB.keeperN) c.broken|=k.mask
    c.rests=c.mode==='free'?0:c.wheelRows.filter(r=>r.normal.p>1e-6).length
    c.force=(c.wheelRows||[]).reduce((n,r)=>n+r.normal.p,0)/DT
    c.wheelRows=c.keeperRows=null
    a.com.addScaledVector(a.v,DT)
    const w=a.omega.length()
    if(w>1e-12)c.q.premultiply(new Quaternion().setFromAxisAngle(a.omega.clone().divideScalar(w),w*DT)).normalize()
    c.o.copy(a.com).sub(centre.clone().applyQuaternion(c.q))
    c.depth=-track(i,c.o).x-PB.start
    if(c.rests)c.spinRate=-a.v.dot(front)/PB.tread
    else c.spinRate*=Math.exp(-DT*1.6)
    c.spin+=c.spinRate*DT
    c.speed=-a.v.dot(front)
    c.boxes=hulls(c,i)
    const pair=parkedPair(s,i,c,rows)
    const still=(c.mode==='free'||c.depth<.001) && a.v.lengthSq()<2e-7 && w<.00065
    c.quiet=pair||still ? c.quiet+DT : 0
    if(c.quiet>.42){
      c.active=false
      c.speed=c.spinRate=0
      halt(a)
      for(const pallet of pair||[]){
        halt(pallet.body)
        s.awake.delete(pallet)
      }
    }else s.pushMoving=true
    if(c.mode==='free' && oldMode!=='free')s.note('Cart off rails · '+lanes[i].label)
    c.lastMode=c.mode
    s.motion++
    s.pushRevision++
  }
}
