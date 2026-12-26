// Elastic compliance of direct fork contacts. Coordinates in the blade
// frame are X right, Y up, Z towards the heel. A compressive load applied
// above the neutral axis can lift a tip even with no vertical reaction.
import {updatePlastic} from './plastic.js'
import {sideBend, bladeEnd, crackHinge} from './flex.js'
import {DT, truck, dockTruck, clamp} from './spec.js'
import {E, width, thickness, beamPitch, spans, drop, supportDrop, tangent, contactAt} from './flex.js'
import {sleeve, sleeveWidth, sleeveHeight} from './sleeves.js'
import {face, forkRot} from './inertia.js'

const tau=.012 // same Kelvin–Voigt time as the pallet support solver
const fields=['contactX','contactY','contactZ','contactDX','contactDY']
const count=spans+1
// Integrate the reciprocal section stiffnesses and their first and
// second moments once. Sleeves and cores share curvature in the overlap.
function sectionTable(spec,extended){
  const L=extended?sleeve.length:spec.forkLength
  const n=spans*32, ds=L/n, table=[new Float64Array(10)]
  for(let i=1;i<=n;i++){
    const u=(i-.5)*ds, a=table[i-1].slice()
    const w=u<spec.forkLength ? width(u) : 0, h=thickness(u,spec.blade)
    let area=w*h, lateral=h*w**3, vertical=w*h**3
    if(extended){
      const W=sleeveWidth(u), H=sleeveHeight(u), iw=W-.018, ih=H-.010
      area+=W*H-iw*ih
      lateral+=H*W**3-ih*iw**3
      vertical+=W*H**3-iw*ih**3
    }
    const X=12*ds/(E*lateral), Y=12*ds/(E*vertical)
    const depth=(extended?sleeveHeight(u):h)*.5
    a[0]+=X; a[1]+=u*X; a[2]+=u*u*X
    a[3]+=Y; a[4]+=u*Y; a[5]+=u*u*Y
    a[6]+=depth*Y; a[7]+=depth*u*Y
    a[8]+=depth*depth*Y
    a[9]+=ds/(E*area)
    table.push(a)
  }
  return {table,ds}
}
const sections=[truck,dockTruck].flatMap(spec=>[sectionTable(spec,false),sectionTable(spec,true)])
// Each vector contains the work-conjugate force and moment coefficients.
// M_lateral(t) = mx - t*x, M_vertical(t) = my - t*y + depth(t)*z.
// A centred push on a uniform cross section produces only axial strain.
function flexibility(a,b){
  const m=a.u<b.u?a.m:b.m
  return a.mx*b.mx*m[0]-(a.x*b.mx+b.x*a.mx)*m[1]+a.x*b.x*m[2]+
    a.my*b.my*m[3]-(a.y*b.my+b.y*a.my)*m[4]+a.y*b.y*m[5]+
    (a.z*b.my+b.z*a.my)*m[6]-(a.z*b.y+b.z*a.y)*m[7]+a.z*b.z*(m[8]+m[9])
}
function moments(section,u){
  const f=u/section.ds, index=Math.min(Math.floor(f),section.table.length-2)
  const p=section.table[index], q=section.table[index+1], m=p.slice()
  for(let i=0;i<m.length;i++)m[i]+=(f-index)*(q[i]-p[i])
  return m
}
// Apply the same extra reciprocal stiffness integrals to the impulse
// solve and the rebuilt shape. Never mutate the shared intact table.
function damagedMoments(m,u,hinge) {
  if (!hinge || u <= hinge.at) return m
  const {at,x,y,depth,axial} = hinge, v = m.slice()
  v[0]+=x; v[1]+=at*x; v[2]+=at*at*x
  v[3]+=y; v[4]+=at*y; v[5]+=at*at*y
  v[6]+=depth*y; v[7]+=depth*at*y
  v[8]+=depth*depth*y; v[9]+=axial
  return v
}
const impulse=r=>r.p??r.lambda
export function bladeSpeed(row){
  const wire=row.bending
  let v=0
  for(let i=0;i<wire.terms.length;i++)v+=wire.coeff[i]*impulse(wire.terms[i])
  return v
}
// Construct the symmetric compliance block inside the contact solve.
// A direct contact contributes to the velocity of every contact on that
// tine. The vertical support/support block already lives in bearing.js.
function couple(b,rows){
  const scale=1/(DT*(tau+DT))
  for(const a of rows){
    const r=a.row
    // When two blades touch, both compliance blocks contribute to
    // the same velocity constraint with their own action/reaction sign.
    const wire=r.bending||{terms:[],coeff:[]}
    for(const v of rows){
      if(a.bearing && v.bearing)continue
      const k=scale*flexibility(a,v)
      if(!k)continue
      if(a===v)r.k=1/(1/r.k+k)
      wire.terms.push(v.row)
      wire.coeff.push(k)
    }
    if(wire.terms.length)r.bending=wire
    if(!a.bearing && (b.contactX || b.profile)){
      const old=a.x*contactAt(b,'contactX',a.u)+a.y*(contactAt(b,'contactY',a.u)-(b.profile?supportDrop(b,a.u):0))+
        a.z*(contactAt(b,'contactZ',a.u)+a.dx*contactAt(b,'contactDX',a.u)+a.dy*contactAt(b,'contactDY',a.u))
      r.goal+=old/(tau+DT)
    }
  }
}
export function bladeRows(s,contacts,parked=false){
  if(s.flex.clamp)return
  let rows, base, inv, section, hinges
  for(const c of contacts){
    const second=parked && c.normal.b===s
    const side=parked ? (second?c.forkB:c.normal.a===s?c.forkA:0) : c.kind==='fork'?c.side:0
    if(Math.abs(side)!==1)continue
    if(!rows){
      rows=[[],[]]
      hinges=[crackHinge(s.flex.left),crackHinge(s.flex.right)]
      base=parked ? s.forkBase.clone().addScaledVector(s.axis,s.slide).applyQuaternion(s.q).add(s.o) : s.world(face(s))
      inv=s.q.clone().multiply(parked?s.forkRot:forkRot(s)).invert()
      section=sections[2*Number(s.flex.dock)+Number(s.flex.extended)]
    }
    const p=c.pair?c.point.clone():s.com.clone().add(c.normal.r)
    p.sub(base).applyQuaternion(inv)
    const b=side<0?s.flex.left:s.flex.right
    const u=clamp(-p.z,0,bladeEnd(b)), m=damagedMoments(moments(section,u),u,hinges[side<0?0:1])
    const dx=p.x-side*(s.flex.offset??truck.forkOffset)-sideBend(b,u)
    const dy=p.y+drop(b,u)
    const out=rows[side<0?0:1]
    for(const row of c.pair?[c.normal,c.t,c.u]:[c.normal,c.sideways,c.longitudinal]){
      const {x,y,z}=(row.axis||row.n).clone().applyQuaternion(inv).multiplyScalar(second?-1:1)
      // Pitch about the physical heel uses the actual contact point.
      // The compliance terms below use the local, deflected surface.
      const pitch=p.y*z-p.z*y
      out.push({u,m,row,x,y,z,dx,dy,pitch,mx:u*x+dx*z,my:u*y+dy*z})
    }
  }
  if(!rows)return
  if(!parked)for(const c of contacts)if(c.beam && rows[c.side]?.length){
    const u=c.at, y=-c.cos
    rows[c.side].push({u,m:damagedMoments(moments(section,u),u,hinges[c.side]),row:c.normal,x:0,y,z:0,mx:0,my:u*y,bearing:true})
  }
  for(let i=0;i<2;i++)if(rows[i].length)couple(i?s.flex.right:s.flex.left,rows[i])
  return {rows,section,hinges}
}
// Accumulate the signed response to the solved impulses along all 33
// stations. Never add these impulses to the rigid truck a second time.
// Form one signed section load for each real contact. Support pressure
// and retained cargo are mutually exclusive. Do not apply the same
// beam reaction again via the contact block's cross-coupling entries.
function materialStep(s,b,rows,beam){
  const loads=[]
  for(const a of rows||[]){
    if(a.bearing)continue
    const f=impulse(a.row)/DT
    if(f)loads.push({u:a.u,x:f*a.x,y:f*a.y,z:f*a.z,dx:a.dx,dy:a.dy})
  }
  if(beam?.length && !s.load){
    for(const a of beam){
      const force=a.normal.p*a.cos/DT
      if(force)loads.push({u:a.at,x:0,y:-force,z:0,dx:0,dy:0})
    }
  }else if(!b.profile && b.force>0){
    const arm=b.armN||0
    loads.push({u:arm?truck.forkLength:b.at,x:0,y:arm-b.force,z:0,dx:0,dy:0})
    if(arm)loads.push({u:b.armAt,x:0,y:-arm,z:0,dx:0,dy:0})
  }
  return updatePlastic(b,loads,DT)
}
export function finishBlades(s,block,beams){
  let changed=false
  for(let i=0;i<2;i++){
    const b=i?s.flex.right:s.flex.left, rows=block?.rows[i]
    if(materialStep(s,b,rows,beams?.[i])){
      b.tip=drop(b,bladeEnd(b))
      b.angle=-Math.atan(tangent(b,bladeEnd(b)))
      changed=true
    }
    if(!b.contactX && !rows?.length)continue
    const active=[]
    let fx=0,fy=0,fz=0,mx=0
    if(rows)for(const a of rows){
      if(a.bearing)continue
      const f=impulse(a.row)/DT
      if(!f)continue
      a.force=f
      active.push(a)
      fx+=a.x*f; fy+=a.y*f; fz+=a.z*f; mx+=a.pitch*f
    }
    b.contactFx=fx; b.contactFy=fy; b.contactFz=fz; b.contactMx=mx
    // Keep individual stations for the stress overlay. Equal and opposite
    // forces can bend a blade even when the net vertical force vanishes.
    // Copy only solved scalars, never the contact graph or solver rows.
    b.contactLoads=active.length?active.map(a=>({u:a.u,fy:a.y*a.force,mx:a.pitch*a.force})):null
    if(!active.length&&!b.contactX)continue
    changed=true
    if(!b.contactX)for(const key of fields)b[key]=new Float64Array(count)
    const ds=beamPitch(b), alpha=DT/(tau+DT)
    let peak=0
    for(let j=1;j<count;j++){
      const u=j*ds
      let x=0,y=0,z=0,dx=0,dy=0,partial
      for(const a of active){
        const m=u<a.u?(partial??=damagedMoments(block.section.table[32*j],u,block.hinges[i])):a.m, f=a.force
        const rx=a.mx*m[0]-a.x*m[1], ry=a.my*m[3]-a.y*m[4]+a.z*m[6]
        x+=f*(u*rx-a.mx*m[1]+a.x*m[2])
        y+=f*(u*ry-a.my*m[4]+a.y*m[5]-a.z*m[7])
        z+=f*(a.my*m[6]-a.y*m[7]+a.z*(m[8]+m[9]))
        dx+=f*rx; dy+=f*ry
      }
      b.contactX[j]+=alpha*(x-b.contactX[j])
      b.contactY[j]+=alpha*(y-b.contactY[j])
      b.contactZ[j]+=alpha*(z-b.contactZ[j])
      b.contactDX[j]+=alpha*(dx-b.contactDX[j])
      b.contactDY[j]+=alpha*(dy-b.contactDY[j])
      peak=Math.max(peak,Math.abs(b.contactX[j]),Math.abs(b.contactY[j]),Math.abs(b.contactZ[j]))
    }
    if(!active.length && peak<1e-9)for(const key of fields)b[key]=null
    b.tip=drop(b,bladeEnd(b))
    b.angle=-Math.atan(tangent(b,bladeEnd(b)))
  }
  return changed
}
