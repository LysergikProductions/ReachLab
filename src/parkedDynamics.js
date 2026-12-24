// Coupled passive vehicles. All rows below enter the same alternating
// impulse solve as active tyres, flexible tines, loose stock and carts.
import {Vector3 as V} from 'three'
import {DT,G} from './spec.js'
import {floorPoints, fixedNear, overlap, manifold, broad, stockShapes} from './geometry.js'
import {wheelTerrain, floorTerrain, floorVelocity} from './dockSurface.js'
import {patch,wake} from './stock.js'
import {seatGoal} from './hoist.js'
import {vertical} from './loadScale.js'
import {bladeRows,finishBlades} from './bladeContact.js'
import {refreshForks,advanceBody,bindPassive,passiveGuide,wakeParked} from './parkedBody.js'

const skin=.003
export function truckParked(s,a,b,dv,contacts,spin,pad){
  const hit=overlap(a,b,pad)
  if(!hit)return false
  const other=wakeParked(s,b)
  for(const h of manifold(a,b,hit,pad)){
    const vel=spin?dv.clone().add(new V().crossVectors(spin,h.point.clone().sub(a.o))):dv
    const c=patch(s,other,h,b.component==='wheel'?.54:.31,vel)
    c.kind=a.kind
    c.side=a.forkSide
    c.steel=b.component!=='wheel'&&b.component!=='load'
    c.relative=vel
    c.parked=b.parked
    c.depth=h.depth
    c.headB=b.head; c.forkB=b.passiveSide
    // The moving attachment has already advanced to its commanded pose.
    // Use the previous gap to avoid charging that motion twice.
    c.normal.goal=seatGoal(h.depth,vel.dot(h.n))
    if(!s.tip&&(a.kind==='fork'||a.kind==='carriage')&&h.n.y>.6)c.under=true
    contacts.push(c)
  }
  return hit.depth>0
}

// Many chord end points can touch the same panel. Keep the deepest
// contact and the outermost points of each pressure patch, plus the
// deepest intermediate contacts. Otherwise solving identical normals
// for every seam in the steel would be quadratic in the number of seams.
export function trimPatches(contacts,start){
  if(contacts.length-start<=8)return
  const groups=[]
  for(let i=start;i<contacts.length;i++){
    const c=contacts[i]
    if(!c.parked||c.kind!=='fork')continue
    const group=groups.find(g=>g[0].parked===c.parked&&g[0].side===c.side&&
      g[0].headB===c.headB&&g[0].normal.n.dot(c.normal.n)>.9998)
    if(group)group.push(c)
    else groups.push([c])
  }
  for(const group of groups){
    if(group.length<=7)continue
    group.sort((a,b)=>b.depth-a.depth)
    const best=group[0], chosen=[best]
    // Select the extremes in both in-plane directions, weighting
    // penetration so that a distant open gap never hides a loaded edge.
    for(const axis of [best.t.n,best.u.n])for(const sign of [-1,1]){
      let top=-Infinity,pick
      for(const c of group){
        const score=c.depth+sign*.04*c.point.dot(axis)
        if(score>top){pick=c;top=score}
      }
      if(!chosen.includes(pick))chosen.push(pick)
    }
    for(const c of group)if(!chosen.includes(c)){
      if(chosen.length<7&&!chosen.some(o=>o.point.distanceToSquared(c.point)<.000001))chosen.push(c)
      else c.omit=true
    }
  }
  let n=start
  for(let i=start;i<contacts.length;i++)if(!contacts[i].omit)contacts[n++]=contacts[i]
  contacts.length=n
}

function tyre(s,b,w,contacts,group,pad){
  // Use the lowest part of the cylindrical tread as the truck rolls.
  // The pressure centre migrates towards the shoulder over the first
  // few millimetres of side-to-side compression, avoiding a sudden
  // jump between edges at level attitude.
  const p=new V(w.x,w.radius-.003,w.z).applyQuaternion(b.q).add(b.o)
  const axle=new V(Math.cos(w.steer),0,-Math.sin(w.steer)).applyQuaternion(b.q)
  const n=new V()
  wheelTerrain(s,p.x,p.z,n,w.radius)
  const tilt=axle.dot(n), half=w.width*.5
  p.addScaledVector(n.clone().addScaledVector(axle,-tilt).normalize(),-w.radius)
  p.addScaledVector(axle,-half*Math.tanh(tilt*half/.004))
  const y=wheelTerrain(s,p.x,p.z,n,w.radius)
  const gap=(p.y-y)*n.y
  w.gap=gap
  w.surfaceX=p.x; w.surfaceZ=p.z
  w.normal=w.surfaceN=0
  if(gap>Math.max(.012,pad)||b.angle>60)return
  const lat=axle.projectOnPlane(n).normalize()
  const vy=s.dockBed?floorVelocity(s,p.x,p.z):0
  const c=patch(b,null,{point:p,n,depth:-gap},w.mu,new V(0,-vy,0),lat)
  // Same implicit spring and damper as the driven truck. The parking
  // brake holds the powered wheels. A free wheel resists lateral slip
  // but can roll along the tread against rolling resistance.
  const r=c.normal, den=DT*w.k+w.damping
  r.soft=1/(DT*den)
  r.k=1/(1/r.k+r.soft)
  r.goal=(gap>0?-gap/DT:-gap*w.k/den)+vy*n.y
  if(!w.powered)c.freeRoll=w.rollingFactor
  group.tyres.push([c,w])
  contacts.push(c)
}

function environment(s,b,contacts,group){
  const pad=Math.min(.12,skin+DT*(b.v.length()+b.omega.length()*3.5))
  for(const w of b.wheels)if(w.k)tyre(s,b,w,contacts,group,pad)
  const x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2
  const dx=(b.maxX-b.minX)/2+pad,dz=(b.maxZ-b.minZ)/2+pad
  const near=fixedNear(s,x,z,dx,dz,b.maxY+pad).filter(f=>!f.parked&&Math.abs(f.o.x-x)<=f.a+dx&&Math.abs(f.o.z-z)<=f.c+dz)
  for(const a of b.boxes){
    if(a.component!=='wheel'||b.angle>60)
      for(const point of floorPoints(a,s,pad)){
        const n=new V(),depth=(floorTerrain(s,point.x,point.z,n)-point.y)*n.y
        if(depth< -pad)continue
        const c=patch(b,null,{point,n,depth},.43)
        if(s.dockBed){
          c.normal.goal+=floorVelocity(s,point.x,point.z)*n.y
          c.bedX=point.x; c.bedZ=point.z
        }
        c.headA=a.head; c.forkA=a.passiveSide
        contacts.push(c)
      }
    for(const f of near){
      const hit=overlap(a,f,pad)
      if(!hit)continue
      for(const h of manifold(a,f,hit,pad)){
        const c=patch(b,null,h,.34)
        c.headA=a.head; c.forkA=a.passiveSide
        c.steel=true
        if(f.sprung){
          c.bedX=h.point.x; c.bedZ=f.bedCentre??h.point.z
          c.normal.goal+=floorVelocity(s,h.point.x,c.bedZ)*h.n.y
        }
        contacts.push(c)
      }
    }
  }
}
function neighbours(a,b,contacts){
  if(a.minX>b.maxX+skin||a.maxX<b.minX-skin||a.minZ>b.maxZ+skin||a.maxZ<b.minZ-skin)return
  for(const l of a.boxes)for(const r of b.boxes){
    const hit=overlap(l,r,skin)
    if(!hit)continue
    b.awake=true
    for(const h of manifold(l,r,hit,skin)){
      const c=patch(a,b,h,.35)
      c.headA=l.head; c.headB=r.head
      c.forkA=l.passiveSide; c.forkB=r.passiveSide
      c.steel=true
      contacts.push(c)
    }
  }
}

export function wakeParkStock(s){
  if(!s.parkBodies)return
  for(const b of s.parkBodies)if(b.awake){
    const x=(b.minX+b.maxX)/2,z=(b.minZ+b.maxZ)/2
    const dx=(b.maxX-b.minX)/2+skin,dz=(b.maxZ-b.minZ)/2+skin
    // Sleeping stock only joins the solve when a hull reaches it.
    for(const box of s.stock){
      if(s.awake.has(box)||Math.abs(box.o.x-x)>box.a+dx||Math.abs(box.o.z-z)>box.c+dz)continue
      if(b.boxes.some(a=>broad(a,box,skin)&&stockShapes(a,box).some(f=>overlap(a,f,skin))))wake(s,box)
    }
  }
}
export function parkedRows(s,contacts){
  if(!s.parkBodies?.some(b=>b.awake))return
  const groups=new Map()
  for(let i=0;i<s.parkBodies.length;i++){
    const b=s.parkBodies[i]
    if(!b.awake||groups.has(b))continue
    b.v.y-=G*DT
    const group={guide:passiveGuide(b),tyres:[]}
    groups.set(b,group)
    environment(s,b,contacts,group)
    for(const peer of s.parkBodies)if(peer!==b&&!groups.has(peer))neighbours(b,peer,contacts)
    // A collision can wake a vehicle earlier in the list.
    i=-1
  }
  return groups
}
export function bindParked(groups,contacts){
  if(!groups)return
  for(const c of contacts){
    if(!c.pair)continue
    const a=groups.get(c.normal.a), b=groups.get(c.normal.b)
    if(a)bindPassive(c,a.guide,c.headA)
    if(b)bindPassive(c,b.guide,c.headB,true)
  }
  for(const [truck,group] of groups)group.blades=bladeRows(truck,contacts,true)
}
export function advanceParked(s,groups,contacts){
  s.parkContact=null
  if(!groups)return
  let strongest=0
  for(const [b,group] of groups){
    for(const [c,w] of group.tyres){
      w.normal=c.normal.p/DT
      w.surfaceN=vertical(c)/DT
    }
    if(finishBlades(b,group.blades))refreshForks(b)
    advanceBody(b,group.guide)
    let force=0,total=0
    for(const c of contacts)if(c.parked===b.id&&c.normal.p){
      total+=c.normal.p
      if(['fork','carriage','load'].includes(c.kind))force-=vertical(c)/DT
    }
    let wheels=0,lift=0
    for(const w of b.wheels)if(w.gap>.002&&w.normal<50){
      wheels++
      lift=Math.max(lift,w.gap)
    }
    b.lifted=wheels
    if(total>strongest&&total/DT>1){
      strongest=total
      s.parkContact={id:b.id,force:Math.max(0,force),lift,wheels,stalled:!!s.liftRelief}
    }
    // A stationary truck can sleep on its wheels, never in midair or on
    // another truck. The next intersecting contact wakes it immediately.
    const quiet=!wheels&&!b.flex.left.plastic?.flowing&&!b.flex.right.plastic?.flowing&&total<.001&&b.v.lengthSq()<1e-7&&b.omega.lengthSq()<1e-7&&
      Math.abs(b.speed)<.0003&&b.wheels.every(w=>!w.k||w.normal>1)
    b.rest=quiet?b.rest+DT:0
    if(b.rest>.45){
      b.awake=false
      b.speed=b.rest=0
      b.L.set(0,0,0); b.omega.set(0,0,0); b.v.set(0,0,0)
    }
  }
  s.motion++
}
