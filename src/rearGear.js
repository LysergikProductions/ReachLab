import {
  CatmullRomCurve3, CylinderGeometry, ExtrudeGeometry, LatheGeometry,
  Shape, TubeGeometry, Vector2, Vector3,
} from 'three'
import { group, mesh, cyl, roundBox } from './art.js'
import { bakeTrim } from './trim.js'
import { truck } from './spec.js'

// Dimensions in mm. Tyre sizes, tracks and rotations follow the simulation.
// The two views establish the arrangement of the arms, rocker and caster.
// Boss locations, casting profiles and spring dimensions are estimated.
const track = truck.rear * 1000
const u = 127.845, v = 35, b = 215, k = -56.01, h = 273.25
const span = Math.hypot(track - u - b, h + v - k)
const steel = 0x8b9498, ground = 0xc0c3bf, dark = 0x191c20, iron = 0x383d42
const paint = 0xb81a26, edge = 0x881722, metal = 'metal', pi = Math.PI
const sides = [-1, 1]
function turned(g, color, outline, style = metal, n = 40) {
  const geo = new LatheGeometry(outline.map(p => new Vector2(...p)), n)
  geo.rotateZ(-pi / 2)
  return mesh(g, geo, color, 0, 0, 0, style)
}
function hex(g, c, x, y, z, r, d, axis = 'y') {
  const head = mesh(g, new CylinderGeometry(r,r,d,6), c, x,y,z,metal)
  if (axis === 'x') head.rotation.z = pi / 2
}
function screw(g,x,y,z,r=13) {
  cyl(g,dark,x,y-1,z,1.25*r,2)
  cyl(g,steel,x,y-3,z,1.18*r,2, 'y',metal)
  hex(g,ground,x,y-8,z,r,8)
  hex(g,dark,x,y-12.3,z,r*.48,1)
}
// A machined plate with broken edges. XY of the pattern maps to XZ of the truck.
function plate(g, color, shape, y, thickness, bevel=1.3) {
  const geo = new ExtrudeGeometry(shape, {
    depth: thickness-2*bevel, bevelThickness:bevel, bevelSize:bevel,
    bevelSegments:1, curveSegments:5, steps:1,
  })
  geo.rotateX(pi/2)
  return mesh(g,geo,color,0,y+thickness/2-bevel,0)
}
function tyre(roll, drive) {
  const r=drive?171.5:101.5, a=drive?76:51, shoulder=drive?7:5
  const band=drive?133:75, ring=drive?111:62, hub=drive?67:34, n=drive?56:44
  // Smooth composite band, rounded mould edges and a slightly dulled tread.
  const skin=[[r,a-10],[r,a-shoulder],[r-1,a-3.6],[r-shoulder*.4,a-1.3],
              [r-shoulder,a],[band,a],[band,-a],[r-shoulder,-a],
              [r-shoulder*.4,-a+1.3],[r-1,-a+3.6],[r,-a+shoulder],[r,-a+10]]
  turned(roll,drive?0xa62829:0xba3031,skin,'',n)
  turned(roll,drive?0x843031:0x9e3433,[[r,-a+10],[r,-a+16],[r,a-16],[r,a-10]],'',n)
  turned(roll,iron,[[ring,-a-1],[ring+3,-a-3],[band-2,-a-3],[band,-a-1],
                     [band,a+1],[band-2,a+3],[ring+3,a+3],[ring,a+1],[ring,-a-1]],metal,n)
  turned(roll,steel,[[hub,-a+12],[hub+4,-a+8],[ring-5,-a+8],[ring,-a+1],
                      [ring,a-1],[ring-5,a-8],[hub+4,a-8],[hub,a-12],[hub,-a+12]],metal,n)
  turned(roll,iron,[[0,-a+4],[hub-4,-a+4],[hub,-a+8],[hub,a-8],[hub-4,a-4],[0,a-4]])
  for (const side of sides) {
    turned(roll,steel,[[band-4,side*(a+3.2)],[band-1,side*(a+3.2)]].sort((i,j)=>side*(j[0]-i[0])),'metal',n)
    if (drive && side===1) continue
    const count=drive?8:6, rr=drive?87:47
    for (let j=0;j<count;j++) {
      const y=rr*Math.cos(j*2*pi/count), z=rr*Math.sin(j*2*pi/count)
      cyl(roll,dark,side*(a-7),y,z,drive?11:6,2,'x')
      hex(roll,ground,side*(a-4),y,z,drive?8:4.2,5,'x')
    }
    // Inspection witness on the hub lets slow wheel roll read in close-up.
    roundBox(roll,0xf1b85b,side*(a+3.3),ring+8,0,1.5,10,4,.5)
    if (drive) {
      cyl(roll,dark,-73,0,0,49,5,'x')
      cyl(roll,steel,-77,0,0,41,6,'x',metal)
      cyl(roll,iron,-81,0,0,35,5,'x',metal)
      hex(roll,steel,-85,0,0,16,4,'x')
    }
  }
  bakeTrim(roll)
}
function driveUnit(steer) {
  const hub = group(steer,0,171.5,0)
  // The bell runs into the recessed wheel centre. The offset gearbox
  // climbs beside the tyre and meets the slew ring just above the crown.
  turned(hub,iron,[[0,72],[69,72],[74,78],[75,87],[71,101],[65,114],[54,122],[37,126],[0,126]])
  turned(hub,dark,[[0,81],[79,81],[81,83],[81,89],[79,91],[0,91]])
  cyl(hub,steel,126,0,0,31,3,'x',metal)
  cyl(hub,iron,128,0,0,26,3,'x',metal)
  for(let i=0;i<8;i++) hex(hub,steel,121,56*Math.cos(i*pi/4),56*Math.sin(i*pi/4),6,10,'x')
  roundBox(steer,iron,100,262,0,39,161,103,17,metal)
  roundBox(steer,dark,101,276,0,42,100,71,8)
  roundBox(steer,iron,92,336,0,31,53,72,9,metal)
  for (const [y,r,d,c] of [[351,104,10,iron],[360,110,10,dark],[368,106,6,steel]]) {
    mesh(steer,new CylinderGeometry(r,r,d,40),c,0,y,0,metal)
  }
  for(let j=0;j<10;j++) {
    const q=(j+.5)*pi/5
    if (Math.cos(q)>.8) continue
    hex(steer,steel,94*Math.cos(q),349,94*Math.sin(q),6,8)
  }
}
function casterUnit(steer) {
  // Axle and twin cheeks are fixed to the swivelling fork. The springs
  // terminate in the turning upper seat, below the fixed mounting flange.
  cyl(steer,ground,0,101.5,0,18,149,'x',metal)
  const pattern=new Shape()
  pattern.moveTo(-33,102)
  pattern.bezierCurveTo(-33,61,33,61,33,102)
  pattern.lineTo(44,207); pattern.lineTo(39,220); pattern.lineTo(-39,220)
  pattern.lineTo(-44,207); pattern.closePath()
  for (const hand of sides) {
    const cheek=group(steer,hand*63,0,0)
    cheek.rotation.z = -pi/2
    const fork=plate(cheek,iron,pattern,0,15)
    fork.rotation.y=-pi/2
    // Align the plate outline to the YZ plane of each cheek.
    cyl(steer,dark,hand*72,101.5,0,24,5,'x')
    cyl(steer,steel,hand*75,101.5,0,21,4,'x',metal)
    hex(steer,iron,hand*80,101.5,0,15,7,'x')
    hex(steer,dark,hand*84,101.5,0,7,1.4,'x')
    const x=hand*59
    cyl(steer,iron,x,259,0,11,89,'y',metal)
    for (const y of [225,295]) cyl(steer,dark,x,y,0,26,6,'y',metal)
    const points=[]
    for (let i=0;i<=84;i++) {
      const theta=i*pi/7
      points.push(new Vector3(x+19.5*Math.cos(theta),231+58*i/84,19.5*Math.sin(theta)))
    }
    const coil = new TubeGeometry(new CatmullRomCurve3(points),84,4.1,6,false)
    mesh(steer,coil,ground,0,0,0,metal)
  }
  roundBox(steer,iron,0,216,0,151,16,91,6,metal)
  roundBox(steer,iron,0,302,0,166,13,73,5,metal)
  cyl(steer,dark,0,260,0,24,76,'y',metal)
  cyl(steer,steel,0,274,0,25,26,'y',metal)
  cyl(steer,dark,0,310,0,74,8,'y',metal)
}
function knuckle(steer,drive) {
  const m=drive?1:-1
  roundBox(steer,iron,m*(drive?110:99),102,24,drive?55:78,26,50,9,metal)
  if (drive) roundBox(steer,iron,108,132,22,44,68,52,12,metal)
  cyl(steer,iron,m*u,102,v,22,26,'y',metal)
  cyl(steer,steel,m*u,86,v,17,6,'y',metal)
  cyl(steer,dark,m*u,82,v,15,4,'y',metal)
  hex(steer,steel,m*u,117,v,14,6)
}
function equalizer(root) {
  const rocker=group(root,0,0,-h)
  rocker.name='Centre rocker'
  const outline=new Shape()
  outline.moveTo(-b+5,k-23)
  outline.bezierCurveTo(-143,-66,-94,-42,-36,-42)
  outline.lineTo(36,-42)
  outline.bezierCurveTo(94,-42,143,-66,b-5,k-23)
  outline.bezierCurveTo(b+26,k-28,b+33,k+12,b+7,k+22)
  outline.lineTo(149,-9)
  outline.bezierCurveTo(112,6,44,21,17,29)
  outline.quadraticCurveTo(0,35,-17,29)
  outline.bezierCurveTo(-44,21,-112,6,-149,-9)
  outline.lineTo(-b-7,k+22)
  outline.bezierCurveTo(-b-33,k+12,-b-26,k-28,-b+5,k-23)
  plate(rocker,paint,outline,99,23)
  for(const i of sides) {
    cyl(rocker,edge,b*i,98,k,24,24)
    cyl(rocker,steel,b*i,84,k,17,8,'y',metal)
    hex(rocker,steel,b*i,114,k,14,9)
  }
  cyl(rocker,edge,0,97,0,32,26)
  cyl(rocker,iron,0,81,0,25,9,'y',metal)
  screw(rocker,0,76,0,18)
  bakeTrim(rocker)
  return rocker
}
function arm(root,drive) {
  // Arc radii clear the tyre sweep at lock. Sample a variable-width forging
  // about a curved centre line, with circular eyes at both ends.
  const link=group(root)
  link.name=drive?'Drive drag link':'Caster drag link'
  const stations=drive ?
    [[0,0,18],[25,91,17],[59,151,18],[80,167,20],[111,173,20],[160,161,20],
     [215,142,21],[261,122,23],[286,110,23],[307,91,22],[335,53,18],[span,0,19]] :
    [[0,0,18],[29,54,17],[60,95,18],[93,120,19],[126,127,20],[170,122,21],
     [224,108,21],[262,92,21],[305,65,19],[336,35,18],[span,0,19]]
  const curve=new CatmullRomCurve3(stations.map(([x,z,r])=>new Vector3(x,z,r)))
  const points=[]
  for (const side of sides) {
    for(let i=0;i<=32;i++) {
      const f=side===-1?i/32:1-i/32
      const p=curve.getPoint(f), t=curve.getTangent(f), alpha=Math.atan2(t.y,t.x)
      points.push(new Vector2(p.x-side*p.z*Math.sin(alpha),p.y+side*p.z*Math.cos(alpha)))
      if (i===32) for(let j=1;j<9;j++) {
        const ang=alpha+side*pi/2+j*pi/9
        points.push(new Vector2(p.x+p.z*Math.cos(ang),p.y+p.z*Math.sin(ang)))
      }
    }
  }
  const shape=new Shape(points)
  shape.closePath()
  const forging=plate(link,paint,shape,72,17,1.6)
  if (!drive) forging.scale.z=-1
  for (const x of [0,span]) {
    cyl(link,edge,x,71,0,20,18)
    screw(link,x,62,0)
  }
  bakeTrim(link)
  return link
}
export function rearGear(parent) {
  const root=group(parent)
  root.name='Linked steering'
  root.scale.setScalar(.001)
  const fixed=group(root), rocker=equalizer(root)
  fixed.name="Mounting flanges"
  for (const [x,r,y,d] of [[-track,111,378,14],[track,97,319.5,11]]) {
    mesh(fixed,new CylinderGeometry(r,r,d,32),iron,x,y,0,metal)
  }
  // Centre pivot mounting pad (pan underside at 150 mm).
  roundBox(fixed,iron,0,142,-h,122,17,106,8,metal)
  cyl(fixed,dark,0,122,-h,39,24,'y',metal)
  cyl(fixed,steel,0,113,-h,34,5,'y',metal)
  for(const i of sides) for(const j of sides) screw(fixed,46*i,133.5,-h+39*j,8)
  bakeTrim(fixed)
  const heads=sides.map(side=>{
    const drive=side===-1
    const steer=group(root,side*track,0,0)
    steer.name=drive?'Traction gearbox':'Sprung caster'
    if(drive) driveUnit(steer)
    else casterUnit(steer)
    knuckle(steer,drive)
    bakeTrim(steer)
    for(const child of steer.children.slice()) if(child.isGroup && !child.children.length) steer.remove(child)
    const roll=group(steer,0,drive?171.5:101.5,0)
    roll.name=drive?'Drive tyre':'Idler tyre'
    tyre(roll,drive)
    return {steer,roll,link:arm(root,drive),side,index:drive?3:2}
  })
  let left=NaN, right=NaN
  return s=>{
    const wheels=s.wheels
    heads[0].roll.rotation.x=-wheels[3].spin
    heads[1].roll.rotation.x=-wheels[2].spin
    if (left===wheels[3].steer && right===wheels[2].steer) return
    left=wheels[3].steer
    right=wheels[2].steer
    for (const p of heads) {
      const theta=wheels[p.index].steer, c=Math.cos(theta), sn=Math.sin(theta)
      p.steer.rotation.y=theta
      p.link.position.set(p.side*(track-u*c)+v*sn,0,p.side*u*sn+v*c)
    }
    // Both Ackermann angles come from the existing wheel model. Close the
    // two fixed-length arms by solving for rocker yaw and small fore/aft
    // bushing compliance (under 0.6 mm across the nominal lock range).
    let a=-.25*(left+right), dz=0
    const [l,r]=heads
    for (let n=0;n<4;n++) {
      const c=Math.cos(a), sn=Math.sin(a)
      for(const p of heads) {
        const x=p.side*b*c+k*sn, z=-p.side*b*sn+k*c
        const dx=x-p.link.position.x, d=z-h+dz-p.link.position.z
        p.dx=dx; p.dz=d
        p.e=(dx*dx+d*d-span*span)/2
        p.j=dx*z-d*x
      }
      const det=l.j*r.dz-r.j*l.dz
      if (Math.abs(det)<1e-6) break
      a+=(r.e*l.dz-l.e*r.dz)/det
      dz+=(l.e*r.j-r.e*l.j)/det
    }
    rocker.position.z=-h+dz
    rocker.rotation.y=a
    for (const p of heads) p.link.rotation.y=Math.atan2(-p.dz,p.dx)
  }
}
