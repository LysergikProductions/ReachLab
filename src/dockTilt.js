// 4250 trunnions and twin double-acting cylinders. Metres in the chassis
// frame. Bore, clevis, gland and pin dimensions are estimates. In the ram
// frame +Y follows its axis, +X the nominal pin and +Z the hydraulic ports.
import * as T from 'three'
import { group, mesh, rod, V, roundBox, cyl, pi } from './art.js'
import { bakeTrim } from './trim.js'
import { dockPivot } from './inertia.js'

const paint = (color,metalness=.28,roughness=.39) => new T.MeshStandardMaterial({color,metalness,roughness})
const cast=paint(0x30363a), recess=paint(0x171b21), graphite=paint(0x454a50),
  ring=paint(0x868f94,.6,.32), nut=paint(0xb7c0c2,.6,.32), bronze=paint(0xc68f53,.6,.32),
  bright=paint(0xdee4e7,.76,.19), elastomer=paint(0x15181a,.08,.71)
const X=new V(1,0,0)
export const baseEye = side => new V(side * .375,.500,-.990)
export const mastEye = side => new V(side * .375,.685,-1.469)
export const ramLength = (side,q) =>
  mastEye(side).sub(dockPivot).applyQuaternion(q).add(dockPivot).distanceTo(baseEye(side))

function stud(g,c,x,y,z,r,h,axis='x',faces=6) {
  const geo=new T.CylinderGeometry(r,r,h,faces)
  if(axis==='x')geo.rotateZ(pi/2)
  if(axis==='z')geo.rotateX(pi/2)
  return mesh(g,geo,c,x,y,z)
}
function sleeve(g,c,x,y,z,ro,ri,h) {
  const section=[[ri,-h/2],[ro-.0008,-h/2],[ro,-h/2+.0008],[ro,h/2-.0008],[ro-.0008,h/2],[ri,h/2],[ri,-h/2]]
  const geo=new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),32)
  geo.rotateZ(pi/2)
  return mesh(g,geo,c,x,y,z)
}
// Ears have actual bored pin holes. The flat side seats against its
// support and the curved tangent end carries the bearing.
function ear(g,c,x,y,z,w,reach,r,hole,dir=1) {
  const p = new T.Shape()
  p.moveTo(0,r)
  p.lineTo(reach,r*1.36)
  p.lineTo(reach,-r*1.36)
  p.lineTo(0,-r)
  p.absarc(0,0,r,-pi/2,-3*pi/2,true)
  const a=new T.Path()
  a.absarc(0,0,hole,0,2*pi,false)
  p.holes.push(a)
  const geo=new T.ExtrudeGeometry(p,{depth:w-.002,bevelSize:.001,bevelThickness:.001,bevelSegments:2,curveSegments:16})
  geo.translate(0,0,-w/2+.001)
  geo.rotateY(-dir*pi/2)
  return mesh(g,geo,c,x,y,z)
}
function hingePin(g,x,y,z,width,r,side) {
  stud(g,ring,x,y,z,r,width,'x',28)
  for(const hand of [-1,1]){
    const u=x+hand*(width/2+.0014)
    sleeve(g,hand===side?nut:graphite,u,y,z,1.29*r,.6*r,.0028)
    stud(g,hand===side?graphite:nut,u+hand*.0022,y,z,.88*r,.003,'x',24)
    stud(g,recess,u+hand*.0039,y,z,.39*r,.0007)
  }
}
function trunnion(base,moving,side) {
  const {y,z}=dockPivot, x=.346*side
  roundBox(base,cast,side*.315,y,-1.362,.082,.139,.018,.004)
  ear(base,cast,x,y,z,.020,.099,.049,.034)
  sleeve(base,bronze,x,y,z,.0345,.0284,.021)
  sleeve(base,graphite,x,y,z,.041,.0346,.021)
  stud(moving,ring,x,y,z,.028,.024,'x',36)
  stud(moving,cast,side*.358,y,z,.025,.002,'x',32)
  stud(moving,graphite,side*.3595,y,z,.016,.001,'x',24)
  // Split cap flange and shims.
  for (const hand of [-1,1]){
    const v=y+hand*.057
    roundBox(base,cast,x,v,z+.003,.021,.019,.055,.003)
    roundBox(base,ring,x,v,z+.003,.022,.019,.002,.0003)
    stud(base,ring,x,v,z-.027,.009,.003,'z',18)
    stud(base,nut,x,v,z-.033,.007,.009,'z')
    for(const j of [-1,1]){
      const u=side*(.310+j*.02)
      stud(base,graphite,u,v-.006*hand,-1.373,.009,.005,'z',16)
      stud(base,ring,u,v-.006*hand,-1.379,.0066,.009,'z')
    }
  }
}
function mounts(base,moving,side) {
  const a=baseEye(side), b=mastEye(side)
  roundBox(base,cast,a.x,a.y,-.932,.096,.113,.014,.004)
  for(const i of [-1,1]) {
    ear(base,cast,a.x+i*.026,a.y,a.z,.015,.052,.031,.016)
    ear(moving,graphite,b.x+i*.026,b.y,b.z,.015,.041,.030,.016,-1)
    for(const j of [-1,1]){
      stud(base,ring,a.x+i*.035,a.y+j*.043,-.943,.006,.008,'z')
    }
  }
  roundBox(moving,cast,side*.343,b.y,b.z-.003,.016,.121,.094,.005)
  roundBox(moving,graphite,side*.376,b.y,b.z-.046,.071,.09,.013,.003)
  hingePin(base,a.x,a.y,a.z,.068,.0157,side)
  hingePin(moving,b.x,b.y,b.z,.068,.0157,side)
  for(const i of [-1,1]){
    stud(moving,ring,side*.353,b.y+i*.049,b.z+.011,.008,.007)
  }
}
function makeCylinder(body,side) {
  const a=baseEye(side), b=mastEye(side)
  const ram=group(body,...a.toArray())
  ram.name=(side>0?'Right':'Left')+' tilt cylinder'
  const housing=group(ram)
  housing.name='Barrel, gland and service lines'
  // Match the hold calculation with a 60 mm bore and 35 mm rod.
  // The piston pack travels between the two service ports.
  sleeve(housing,cast,0,0,0,.029,.0174,.036)
  sleeve(housing,bronze,0,0,0,.0175,.0159,.036)
  roundBox(housing,cast,0,.036,0,.036,.032,.034,.005)
  stud(housing,cast,0,.060,0,.036,.026,'y',36)
  const section=[[.030,.073],[.035,.073],[.0365,.075],[.0365,.324],[.0375,.326],[.0375,.330],[.036,.332],[.030,.332],[.030,.073]]
  mesh(housing,new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),44),cast,0,0,0)
  for(const [at,r,inner,len,c] of [
    [.337,.037,.0176,.01,graphite],[.345,.039,.0176,.007,ring],
    [.355,.038,.0176,.013,graphite],[.363,.031,.0176,.005,nut],
    [.367,.024,.0176,.004,elastomer],[.370,.021,.0176,.002,bronze]
  ]) sleeve(housing,c,0,at,0,r,inner,len).rotation.z=-pi/2
  for(let k=0;k<6;k++){
    const u=k*pi/3
    stud(housing,recess,.034*Math.cos(u),.361,.034*Math.sin(u),.0026,.002,'y')
  }
  // Captive hydraulic pipe and swaged 90-degree elbows, routed to
  // adjacent hose ports at the heel of the cylinder.
  for(const [at,i] of [[.086,-1],[.305,1]]) {
    const x=i*.010
    stud(housing,graphite,x,at,.035,.011,.012,'z')
    stud(housing,nut,x,at,.043,.009,.007,'z')
    cyl(housing,ring,x,at,.050,.006,.011,'z')
    roundBox(housing,ring,x,at,.056,.014,.014,.014,.003)
    stud(housing,nut,x,at-.011,.056,.008,.01,'y')
    if(i>0) {
      cyl(housing,ring,x,.180,.056,.0045,.221)
      roundBox(housing,graphite,.010,.196,.045,.019,.017,.029,.004)
      stud(housing,nut,x,.067,.056,.008,.012,'y')
    }
    const outlet=at>.1?.058:.069
    cyl(housing,graphite,x,outlet-.007,.056,.0075,.021)
    const path=new T.CatmullRomCurve3([[x,outlet-.013,.056],[x,.021,.056],[x,-.011,.044],[x,-.028,.012],[x,-.043,.005]].map(p=>new V(...p)))
    mesh(housing,new T.TubeGeometry(path,16,.0054,8,false),elastomer,0,0,0)
  }
  bakeTrim(housing)
  const shaft=group(ram)
  shaft.name='Hardened rod, locknut and pivot block'
  stud(shaft,bright,0,-.172,0,.0175,.218,'y',40)
  for(const [at,r,len,c] of [
    [-.277,.0297,.006,ring],[-.271,.02995,.006,bronze],
    [-.265,.0296,.006,ring],[-.259,.02998,.006,elastomer],
    [-.253,.0297,.006,ring]
  ]) sleeve(shaft,c,0,at,0,r,.0175,len).rotation.z=-pi/2
  stud(shaft,graphite,0,-.286,0,.021,.010,'y')
  stud(shaft,graphite,0,-.065,0,.018,.009,'y',32)
  stud(shaft,ring,0,-.056,0,.026,.012,'y')
  for(let n=0;n<7;n++)cyl(shaft,graphite,0,-.05+.002*n,0,.015,.0016)
  roundBox(shaft,cast,0,-.026,0,.035,.026,.035,.004)
  sleeve(shaft,cast,0,0,0,.028,.0176,.036)
  sleeve(shaft,bronze,0,0,0,.0177,.0159,.036)
  bakeTrim(shaft)
  const axis=new V(), x=new V(), z=new V(), mat=new T.Matrix4()
  return {ram,shaft,update(q) {
    axis.copy(b).sub(dockPivot).applyQuaternion(q).add(dockPivot).sub(a)
    shaft.position.y=axis.length()
    axis.normalize()
    z.crossVectors(X,axis).normalize()
    x.crossVectors(axis,z)
    ram.quaternion.setFromRotationMatrix(mat.makeBasis(x,axis,z))
  }}
}
export function dockTilt(parent,rails) {
  const fixed=group(parent), moving=group(rails)
  fixed.name='Drive unit trunnion caps and cylinder brackets'
  moving.name='Mast trunnions and upper clevises'
  const pair=[-1,1].map(side=>{
    trunnion(fixed,moving,side)
    mounts(fixed,moving,side)
    return makeCylinder(fixed,side)
  })
  // Keep rigid supports separate from the moving rams during batching.
  pair.forEach(p=>p.ram.removeFromParent())
  bakeTrim(fixed)
  bakeTrim(moving)
  pair.forEach(p=>fixed.add(p.ram))
  return {fixed,moving,pair,update(q){for(const p of pair)p.update(q)}}
}
