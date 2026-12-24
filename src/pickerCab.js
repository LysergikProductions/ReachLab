// 5500 OPC30TT rising compartment. The caller provides the fork-face
// transform. In the following shop coordinates +X is the operator's right,
// Y is measured from the tops of the blades, Z from the mast to the forks.
// All dimensions before conversion to Three.js are millimetres.
import * as T from 'three'
import { group, mesh, box, roundBox, cyl, rod, decal, texture, pi } from './art.js'
import { bakeTrim } from './trim.js'
import { pickerHandle } from './pickerHandle.js'
import { pickerKnob } from './tiller.js'
import { logo } from './coachwork.js'
import {rest,open} from './pickerJaw.js'
import {wideClamp} from './pickerGripper.js'
import {runnerWidth} from './palletDims.js'
import { DEG, pickerTruck } from './spec.js'
const mm = .001
const part = (g,name,x=0,y=0,z=0) => Object.assign(group(g,x*mm,y*mm,z*mm),{name})
const material = (color,metalness=.1,roughness=.54) => new T.MeshStandardMaterial({color,metalness,roughness})
const skin = material(0x51575d), rise = material(0x60666b), seam = material(0x1a2025),
  dark = material(0x22282e), well = material(0x363c41), wheel = material(0x32363b),
  edge = material(0x3f454b), guard = material(0x444a50), graphite = material(0x282e34),
  knob = material(0x1b1e21,.2,.32), nickel = material(0x91999d,.4,.37),
  powder = material(0x52585d,.4,.37), pin = material(0x20242a,.4,.37),
  ivory = material(0xd5d1c3), signal = material(0xed2029), brass = material(0xd5af5e,.4,.37),
  green = material(0x098e54), boot = material(0x13171a), white = material(0xe0e6e7)
function block(g,c,x,y,z,w,h,d,r=0) {
  return r ? roundBox(g,c,x*mm,y*mm,z*mm,w*mm,h*mm,d*mm,r*mm) :
    box(g,c,x*mm,y*mm,z*mm,w*mm,h*mm,d*mm)
}
const round = (g,c,x,y,z,r,h,axis='z') => cyl(g,c,x*mm,y*mm,z*mm,r*mm,h*mm,axis)
const link = (g,c,a,b,d) => rod(g,c,a.map(v=>v*mm),b.map(v=>v*mm),d*mm,true)
function tube(g,c,points,r,n=20,ends=false) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p).multiplyScalar(mm)),ends)
  return mesh(g,new T.TubeGeometry(path,n,r*mm,8,ends),c,0,0,0)
}
function spindle(g,c,x,y,z,section,n=32) {
  const pts=section.map(([r,h])=>new T.Vector2(r*mm,h*mm))
  const out=mesh(g,new T.LatheGeometry(pts,n),c,x*mm,y*mm,z*mm)
  out.rotation.x=pi/2
  return out
}
function screw(g,x,y,z,r=4.5) {
  round(g,pin,x,y,z,r+1.2,1.7)
  round(g,nickel,x,y,z+1.6,r,2.8)
  mesh(g,new T.CylinderGeometry(r*.00054,r*.00054,.00035,6),pin,
    x*mm,y*mm,(z+3)*mm).rotation.x=pi/2
}
// Shared low-sided stock for bolt heads. These are baked into the same
// two finishes as the arm and its pin, including on parked machines.
const hexStock=new T.CylinderGeometry(1,1,1,6)
function hex(g,c,x,y,z,r,h){
  const head=mesh(g,hexStock,c,x*mm,y*mm,z*mm)
  head.scale.set(r*mm,h*mm,r*mm)
  head.rotation.z=pi/2
}
function outline(list){
  const shape=new T.Shape()
  shape.moveTo(...list[0])
  for(const p of list.slice(1)) {
    if(p.length===2)shape.lineTo(...p)
    else if(p.length===4)shape.quadraticCurveTo(...p)
    else shape.bezierCurveTo(...p)
  }
  return shape.closePath()
}
// The extrusion is in the operator's view plane. A shear keeps the
// control recess and the steering pad on the same raked face.
function casting(g,c,shape,depth,z,r=2,slope=0,datum=0,flat=false) {
  for(const [i,p] of shape.holes.entries()){
    const points=p.getPoints(7)
    if(T.ShapeUtils.isClockWise(points))shape.holes[i]=new T.Path(points.reverse())
  }
  const geo=new T.ExtrudeGeometry(shape,{depth:depth-r*2,bevelEnabled:r>0,
    bevelThickness:r,bevelSize:r,bevelSegments:3,curveSegments:7})
  if(slope)geo.applyMatrix4(new T.Matrix4().makeShear(0,0,0,slope,0,0))
  if(flat)geo.rotateX(pi/2)
  geo.scale(mm,mm,mm)
  const offset=(z-depth+r-datum*slope)*mm
  return mesh(g,geo,c,0,flat?(z-r)*mm:0,flat?0:offset)
}
function decalMat(w,h,draw,transparent=false) {
  return new T.MeshStandardMaterial({map:texture(w,h,draw),roughness:.68,transparent,
    depthWrite:!transparent,polygonOffset:true,polygonOffsetFactor:-1})
}
function letter(g,text,x,y,z,w,h,colour='#eeeeeb'){
  const surface=decalMat(768,110,c=>{
    c.font='italic 1000 96px Arial';c.fillStyle=colour;c.textAlign='center'
    c.fillText(text,384,90,737)
  },true)
  return decal(g,surface,x*mm,y*mm,z*mm,w*mm,h*mm)
}
// Batching the fittings separately from their pivots preserves all motion.
function finish(g){
  bakeTrim(g)
  const prune=o=>{for(const p of [...o.children])if(p.isGroup){
    prune(p);if(!p.children.length)p.removeFromParent()
  }}
  prune(g)
  return g
}
const releaseHinge=[106,132,175], releaseRaised=-19*DEG
function footwell(g){
  // The top surface stands 114 mm above the forks. The two arm sockets
  // and the centre clamp shoes sit below the bolted nosing.
  block(g,guard,0,48,362,991,110,724,4)
  block(g,graphite,0,-14.5,360,818,35,705,4)
  for(const s of [-1,1]){
    block(g,edge,s*pickerTruck.forkOffset/mm,-11,531,134,51,384,3)
    block(g,material(0xc5152b),s*pickerTruck.forkOffset/mm,-19,615,102,38,219,2)
    block(g,guard,s*435,31,687,115,53,68,2)
    for(const y of [18,64])for(const x of [432,477])screw(g,s*x,y,724,3)
    for(const x of [40,193])screw(g,s*x,x===40?19:80,725,6)
    block(g,dark,s*480,106,451,21,12,527,2)
    // A restrained metal edge outside the rubber mat. The two raised
    // ribs and flush fixings stay below the 114 mm walking surface.
    for(const x of [475,485])block(g,rise,s*x,112.8,451,4,1.6,507)
    for(const z of [218,461,684]){
      round(g,nickel,s*480,113,z,6,1.8,'y')
      round(g,pin,s*480,113.9,z,2.6,.2,'y')
    }
  }
  block(g,skin,0,106,715,988,8,18,2)
  // Cut the rubber and its stud pattern around the rolled steel surround.
  const [centre]=releaseHinge
  const matEdge=outline([[-469,126],[centre-92,126],[centre-92,249],
    [centre-92,272,centre-68,272],[centre+68,272],[centre+92,272,centre+92,249],
    [centre+92,126],[469,126],[469,701],[-469,701]])
  casting(g,boot,matEdge,11,113,2,0,0,true)
  const mat=decalMat(256,256,(c,w,h)=>{
    c.fillStyle='#272b2f';c.fillRect(0,0,w,h)
    for(let j=0;j<16;j++)for(let i=-1;i<16;i++){
      const x=i*16+8+j%2*8,y=j*16+8
      for(const [col,dy,r] of [['#111416',1,6],['#383c40',-.4,5.5],
        ['#51575c',-1,5],['#656b70',-1.6,4.2],['#484d51',0,4],['#3c4146',.7,3.4]]){
        c.fillStyle=col;c.beginPath();c.arc(x,y+dy,r,0,2*pi);c.fill()
      }
    }
  })
  mat.map.wrapS=mat.map.wrapT=T.RepeatWrapping
  mat.map.repeat.set(4/932,2.5/575)
  const rubber=new T.Shape(matEdge.getPoints(8).map(v=>new T.Vector2(v.x,-v.y)))
  const textureFace=new T.ShapeGeometry(rubber).rotateX(-pi/2).scale(mm,mm,mm)
  mesh(g,textureFace,mat,0,.114,0)
  // The tall black rectangle is the opening in the raked kick plate.
  for(const [a,b] of [[-455,centre-72],[centre+72,455]]){
    block(g,edge,(a+b)/2,172,135,b-a,159,123,3).rotation.x=-.44
  }
  const bracket=part(g,'Recessed release pedal bracket',...releaseHinge)
  block(bracket,seam,0,44,-28,145,137,24)
  block(bracket,graphite,0,34,-12,139,106,10,1)
  for(const y of [22,49])screw(bracket,-12,y,-7,2.3)
  // The folded flange sits in the mat, with a well for the linkage.
  const rim=outline([[-87,-32],[-87,72],[-87,94,-65,94],[65,94],
    [87,94,87,72],[87,-32],[66,-32],[66,67],[66,74,59,74],
    [-59,74],[-66,74,-66,67],[-66,-32]])
  casting(bracket,powder,rim,13,-14,4,0,0,true)
  const trim=material(0x676b6c,.4,.37)
  tube(bracket,trim,[[-84,-15,31],[-84,-15,69],[-82,-15,82],[-75,-15,89],
    [-61,-15,91],[61,-15,91],[75,-15,89],[82,-15,82],[84,-15,69],[84,-15,31]],2,48)
  block(bracket,knob,0,-28,17,139,2,110)
  block(bracket,guard,0,-19,77,130,17,14,3)
  // Each cheek turns into the well, tapering towards the console lip.
  const returnFlange=outline([[-6,-11],[-6,91],[4,91],[48,-11]])
  for(const side of [-1,1]){
    const panel=casting(bracket,powder,returnFlange,5,5,1.5)
    panel.rotation.y=-pi/2+side*.12
    panel.position.set((side*65.5+2.5)*mm,0,0)
    block(bracket,pin,side*62,-13,8,5,27,46,2)
    round(bracket,pin,side*62,0,0,10,5,'x')
    round(bracket,powder,side*59,0,0,6,2,'x')
  }
  round(bracket,powder,0,0,0,5,129,'x')
  tube(bracket,powder,[[65,-8,1],[65,6,1],[65,9,0],[65,6,-1],[65,-5,-1],[65,-8,-4]],.85,16)
  block(bracket,graphite,-62,-16,52,6,23,14,2)
  round(bracket,pin,-58,-6,52,3,13,'x')
  round(g,seam,-97,115,411,87,5,'y')
  round(g,powder,-97,117,411,81,4,'y')
}
function deadman(g) {
  const p=part(g,'Presence pedal • sprung circular pad',-97,119,411)
  spindle(p,wheel,0,0,0,[[0,0],[78,0],[78,2],[76,5],[72,6],[0,6]],48).rotation.x=0
  for(let i=-6;i<=6;i++)block(p,guard,0,6.5,10*i,2*Math.sqrt(70**2-100*i*i),1.6,5)
  return finish(p)
}
function releasePedal(frame){
  // A short formed steel pedal projects from the mast-side pivot. The
  // dark anti-slip strip stops just short of the exposed rolled nose.
  const p=part(frame,'Clamp release pedal',...releaseHinge)
  round(p,pin,0,0,0,6,114,'x')
  const tread=outline([[-55,6],[55,6],[55,82],[55,90,47,90],
    [-47,90],[-55,90,-55,82]])
  casting(p,material(0x737473,.4,.37),tread,4.5,3,1,0,0,true)
  block(p,knob,0,3.1,39,111,1.2,67,.5)
  const cheek=outline([[-4,1],[25,-1],[71,-1],[68,-10],[52,-11],
    [43,-11],[38,-10,36,-6],[29,-5],[5,-5],[-4,-4]])
  // Two pierced tabs hang below the fold, straddling a central cutout.
  const skirt=outline([[-54,-2],[54,-2],[54,-8],[52,-11,38,-11],
    [35,-11,35,-16],[35,-23,29,-23],[24,-23],[18,-23,18,-16],
    [18,-11,14,-11],[-14,-11],[-18,-11,-18,-16],[-18,-23,-24,-23],
    [-29,-23],[-35,-23,-35,-16],[-35,-11,-38,-11],[-54,-11,-54,-8]])
  for(const side of [-1,1]){
    const ear=casting(p,pin,cheek,5,5,.65)
    ear.rotation.y=-pi/2
    ear.position.set((side*52+2.5)*mm,0,0)
    const hole=new T.Path()
    hole.absarc(side*27,-16,3.4,0,2*pi)
    skirt.holes.push(hole)
  }
  casting(p,well,skirt,6,65,.65)
  round(p,powder,-29,-22,45,3,14,'x')
  block(p,edge,-29,-13,46,5,24,15,1)
  finish(p)
  // A short extension spring underneath the tread stretches as the
  // pedal goes down. Both eyes remain attached throughout the stroke.
  const turns=11, wire=[[0,0,0],[0,6,0]]
  for(let i=0;i<=turns*8;i++){
    const a=i*pi/4
    wire.push([3.8*Math.cos(a),8+i*43/(turns*8),3.8*Math.sin(a)])
  }
  wire.push([0,53,0],[0,60,0])
  const spring=tube(frame,edge,wire,.89,turns*9)
  spring.name='Clamp pedal return spring'
  const fixed=new T.Vector3(-.058,-.006,.052),delta=new T.Vector3(),axis=new T.Vector3(0,1,0)
  p.userData.setTravel=travel=>{
    const angle=releaseRaised*(1-T.MathUtils.clamp(travel,0,1))
    if(angle===p.rotation.x)return
    p.rotation.x=angle
    delta.set(-.035,-.022,.045).applyQuaternion(p.quaternion)
    spring.position.addVectors(p.position,delta)
    delta.subVectors(fixed,delta)
    spring.scale.y=delta.length()/.060
    spring.quaternion.setFromUnitVectors(axis,delta.normalize())
  }
  p.userData.setTravel(0)
  return p
}
function gate(g,sign) {
  // Single bar, rubber end cap and bolted trunnion. Both arms
  // rotate independently about their respective transverse hinge pins.
  const p=part(g,'Flip-up gate • '+(sign<0?'left':'right'),sign*464,1068,194)
  block(p,edge,0,0,237,42,119,476,10)
  block(p,skin,0,2,232,45,75,451,5)
  block(p,graphite,0,50,227,42,16,453,5)
  block(p,well,0,-49,227,43,16,453,5)
  // Boot wraps the free end. Its rolled lip, recessed pad and moulded
  // ribs distinguish the end of the gate from the floor when looking down.
  block(p,boot,0,0,460,50,122,16,5)
  block(p,graphite,0,0,477,50,124,30,8)
  block(p,dark,0,0,491.5,39,107,4,2)
  for(let n=-3;n<=3;n++)block(p,well,0,n*13,494,33,4,2)
  round(p,edge,0,0,0,55,51,'x')
  // A pair of cheek plates share the arm's pivot. Keep the inner one
  // outside the 76 mm sweep of the stationary support at the control panel.
  for(const side of [-1,1]){
    const heel=side===sign?47:80
    block(p,guard,side*23,0,(heel+147)/2,3,68,147-heel)
    for(const [z,y] of [[heel+15,17],[heel+15,-17],[128,0],[433,0]]){
      round(p,pin,side*24,y,z,8.3,3.4,'x')
      hex(p,nickel,side*26,y,z,6.2,2)
    }
    for(const y of [-34,34])block(p,well,side*22.5,y,284,1.4,3,268)
  }
  round(p,pin,sign*26,0,0,38,3,'x')
  round(p,powder,sign*28,0,0,33,2,'x')
  round(p,graphite,sign*29,0,0,19,1.5,'x')
  hex(p,nickel,sign*30,0,0,13,2)
  hex(p,pin,sign*31,0,0,6,.7)
  return finish(p)
}
// The opening narrows behind the raked lip. The straight section of
// the right wall carries the control spindle. The back is a service cover.
function controlPocket(g){
  const profile=(d,right)=>outline([[-55+1.5*d,1201-d],[-67+1.5*d,1256-d,-11+1.5*d,1256-d],
    [right-60,1256-d],[right,1256-d,right,1196-d],[right,976+d],
    [right,946+d,right-37,946+d],[93+.7*d,946+d],[57+.7*d,946+d,39+.7*d,976+d]])
  const rows=[
    [5,379,0,9],[9,371,0,10],[10,351,0,11],[12,343,0,13],
    [14,339,0,16],[15,337,.08,18],[19,337,.65,22],
    [24,336,1,22],[29,333,1,13],[34,328,1,7],[41,321,1,3],[49,313,1,0]
  ]
  const coords=[],index=[]
  for(const [i,[d,x,t,r]] of rows.entries()){
    const loop=profile(d,x).getPoints(10)
    loop.pop()
    const n=loop.length
    for(const [j,p] of loop.entries()){
      const z=(246-.165*(p.y-1077)-r)*(1-t)+(144+r)*t
      coords.push(p.x*mm,p.y*mm,z*mm)
      if(!i)continue
      const a=(i-1)*n+j,b=(i-1)*n+(j+1)%n
      index.push(a,a+n,b,b,a+n,b+n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  mesh(g,geo,guard,0,0,0)
  casting(g,seam,profile(32,330),13,144,2)
  casting(g,well,profile(51,311),10,145,3)
  for(const x of [153,272])screw(g,x,1011,146,4.2)
  return profile(0,381)
}
// Moulded lower body, magazine pocket, raked control panel and grab handle.
function consoleBody(g){
  block(g,guard,0,718,52,947,1213,97,7)
  for(const sign of [-1,1]){
    block(g,edge,sign*466,590,59,56,956,115,6)
    block(g,guard,sign*457,1253,65,60,296,129,5)
    block(g,dark,sign*450,1073,93,24,162,118,6)
    block(g,edge,sign*431,1068,156,19,126,159,6)
    round(g,pin,sign*437,1068,194,44,13,'x')
    for(const y of [160,650,1190])round(g,pin,sign*486,y,71,6,9,'x')
  }
  block(g,well,0,798,104,865,1136,66,18)
  const lower=outline([[-430,261],[-430,881],[430,881],[430,261],[430,237,406,237],
    [-406,237],[-430,237,-430,261]])
  const pocket=outline([[-375,813],[-375,872,-320,872],[319,872],[375,872,375,813],
    [375,667],[375,629,339,629],[58,629],[34,629,20,603],[-31,494],
    [-43,468,-80,468],[-335,468],[-375,468,-375,506]])
  lower.holes.push(pocket)
  casting(g,skin,lower,116,234,8)
  casting(g,well,pocket,26,154,4)
  // Brochure in a thin clear sleeve behind the inboard retainer.
  const booklet=part(g,'Operator guide',-247,659,176)
  booklet.rotation.z=.045
  block(booklet,white,0,0,0,144,196,10,2)
  const cover=decalMat(288,392,(c,w,h)=>{
    c.fillStyle='#e1dfd7';c.fillRect(0,0,w,h)
    c.fillStyle='#293038';c.fillRect(0,0,w,71)
    c.fillStyle='#ffffff';c.font='bold 30px Arial';c.fillText('Operator guide',11,46)
    c.fillStyle='#32393f';c.font='bold 24px Arial';c.fillText('5500 • OPC30TT',15,112)
    c.fillRect(48,173,139,127);c.fillRect(170,140,17,161)
    c.fillRect(190,176,73,8);c.fillRect(187,291,88,9)
    c.fillStyle='#c62036';c.fillRect(48,209,99,72);c.fillRect(0,355,w,37)
  })
  decal(booklet,cover,0,0,.0055,.142,.193)
  const retainer=outline([[-367,518],[-367,696],[-332,696],[-325,696,-322,685],
    [-307,608],[-303,593,-285,593],[-157,593],[-142,593,-131,609],[-68,689],
    [-56,705,-33,705],[362,705],[362,662],[362,640,330,640],[60,640],
    [27,640,9,604],[-44,494],[-54,478,-85,478],[-330,478],[-367,478,-367,518]])
  casting(g,edge,retainer,25,234,5)
  const kick=outline([[-62,242],[47,564],[56,583,80,583],[430,583],
    [430,257],[430,242,416,242]])
  casting(g,edge,kick,9,242,3)
  letter(g,'REACHWORKS',232,307,245.5,294,46,'#30363b')
  // The right-hand recess opens through the face. A shallow circular
  // bearing housing surrounds the full steering disc on the left.
  // Front = 246 mm at the steering centre, falling back toward the mast.
  const body=outline([[-428,889],[-431,1245],[-431,1268,-405,1268],
    [403,1268],[431,1268,431,1238],[428,888]])
  const handle=controlPocket(g)
  body.holes.push(handle)
  casting(g,skin,body,120,246,8,-.165,1077)
  // The upper panel has a broad recess. The handle and instruments sit
  // below its rim, on a common 32 degree slope.
  const brow=outline([[-431,1272],[-431,1375],[-431,1403,-398,1403],
    [395,1403],[431,1403,431,1374],[431,1272]])
  const slot=outline([[-381,1292],[-372,1369],[-369,1395,-346,1395],
    [314,1395],[350,1395,366,1361],[393,1291]])
  brow.holes.push(slot)
  casting(g,skin,brow,91,215,7,-.63,1270)
  casting(g,dark,slot,14,181,3,-.63,1270)
  block(g,guard,0,1386,58,852,38,109,7)
  const panel=part(g,'Dashboard • recessed instrument pods',0,1333,163)
  panel.rotation.x=-Math.atan(.63)
  block(panel,well,118,0,-7,487,126,15,7)
  block(panel,dark,0,1,0,176,115,13,6)
  block(panel,well,-241,0,-22,238,108,9,4)
  tube(panel,knob,[[-346,-44,-11],[-346,-21,14],[-331,-12,24],[-303,-12,25],
    [-129,-12,25],[-103,-15,24],[-94,-21,12],[-88,-38,-15]],14,32)
  for(const x of [-330,-99])round(panel,pin,x,-36,-3,19,15)
  block(panel,dark,223,1,-1,265,116,13,5)
  // Power disconnect, key bezel, key blank and lanyard ring.
  spindle(panel,nickel,229,-5,5,[[0,0],[18,0],[18,4],[15,6],[0,6]])
  spindle(panel,boot,229,-5,10,[[0,0],[11,0],[11,3],[0,3]])
  block(panel,nickel,229,-5,17,11,3,12)
  block(panel,knob,229,-5,31,24,9,20,4).rotation.z=-.4
  mesh(panel,new T.TorusGeometry(.010,.00085,6,26),nickel,.237,-.014,.036)
  spindle(panel,pin,304,-5,5,[[0,0],[26,0],[26,6],[23,9],[0,9]])
  // Adjacent switch legends printed as linework, separate from the live gauge.
  const legend=decalMat(495,352,(c,w,h)=>{
    c.fillStyle='#252a30';c.fillRect(0,0,w,h)
    c.strokeStyle=c.fillStyle='#d2d5d4';c.lineWidth=5;c.font='bold 37px Arial'
    c.fillText('TRAVEL',19,54);c.fillText('LIFT',317,54)
    c.lineCap='round';c.lineJoin='round'
    const line=(...points)=>{c.beginPath();for(const p of points)c.lineTo(...p);c.stroke()}
    line([32,227],[32,91],[15,117],[32,91],[49,117]);line([15,201],[32,227],[49,201])
    line([218,224],[175,223],[115,124],[90,130],[84,147],[144,246],[219,246])
    line([183,123],[166,150],[197,150],[183,123])
    for(const off of [0,123]){
      line([336,101+off],[348,101+off],[348,177+off],[446,177+off])
      const y=139+off,s=off===0?1:-1
      line([404,y+s*22],[404,y-s*32],[385,y-s*8],[404,y-s*32],[423,y-s*8])
    }
    c.fillText('HORN',74,332)
  })
  decal(panel,legend,.151,0,.006,.111,.082)
  return panel
}
function steering(g){
  const housing=part(g,'Recessed steering drive',-224,1077,246)
  housing.rotation.x=-Math.atan(.165)
  spindle(housing,seam,0,0,0,[[0,-18],[162,-18],[162,0],[159,5],[154,6],[151,5],[151,2],[0,2]],72)
  const disc=part(housing,'Steering disc and free spinner',0,0,5)
  spindle(disc,wheel,0,0,0,[[0,-4],[148,-4],[149,1],[148,4],[145,7],
     [121,8],[81,8],[54,9],[38,11],[18,13],[0,13]],72)
  const grip=part(disc,'Spinner',121*Math.cos(pickerKnob),-121*Math.sin(pickerKnob),8)
  spindle(grip,pin,0,0,0,[[0,-2],[24,-2],[24,2],[21,5],[14,7],[0,7]],36)
  spindle(grip,nickel,0,0,0,[[0,6],[14,6],[13,17],[0,17]])
  spindle(grip,knob,0,0,0,[[0,10],[18,10],[21,11],[23,14],[23,16],[20,23],
    [18,34],[20,50],[24,58],[25,64],[24.5,68],[22,72],[17,74],[0,74]],40)
  spindle(grip,boot,0,0,74,[[0,-1],[15,-1],[15,1],[13,2],[0,2]])
  spindle(grip,well,0,0,76,[[0,0],[8,0],[8,1],[0,1]],20)
  finish(disc)
  return disc
}
function guardLabels(g){
  decal(g,logo(),-.39,1.825,.115,.394,.059).rotation.z=pi/2
  const plate=decalMat(590,560,(c,w,h)=>{
    c.fillStyle='#d9dbd8';c.fillRect(0,0,w,h)
    c.fillStyle='#21272b';c.font='italic 1000 46px Arial';c.fillText('REACHWORKS',19,58)
    c.font='bold 27px Arial';c.fillText('ELECTRIC ORDER PICKER',21,103)
    const lines=[['MODEL','5500 OPC30TT'],['CAPACITY AT 600 mm','1 361 kg'],['BATTERY','24 V'],
      ['FORK LENGTH','1 067 mm'],['PLATFORM WIDTH','991 mm'],['POWER','AC DRIVE + AC LIFT']]
    for(const [i,line] of lines.entries()){
      const y=122+i*52
      c.fillStyle='#21272b';c.fillRect(17,y,556,43)
      c.fillStyle='#eef1ee';c.font='bold 23px Arial';c.fillText(line[0],26,y+30)
      c.fillText(line[1],329,y+30)
    }
    c.fillStyle='#26292b';c.font='bold 28px Arial';c.fillText('SIMULATION ONLY',21,478)
    c.font='22px monospace';c.fillText('RL-5500 / SERIES 29',21,516)
    for(let i=0;i<43;i++)c.fillRect(329+5.5*i,454,1+(i*7%4),69)
  })
  decal(g,plate,-.39,1.541,.115,.155,.149)
  const label=decalMat(440,910,(c,w,h)=>{
    c.fillStyle='#ced1ce';c.fillRect(0,0,w,h)
    c.fillStyle='#b21f2e';c.fillRect(6,7,w-12,81)
    c.fillStyle='#fff';c.font='bold 52px Arial';c.fillText('⚠ WARNING',28,65)
    c.fillStyle='#343b42';c.fillRect(6,89,w-12,h-96)
    c.fillStyle='#f1f4f5';c.font='bold 33px Arial'
    const lines=[
      ['Fall hazard','Secure your harness','and tether before use.','Check both sidegates.'],
      ['Crush hazard','Stay within platform.','Keep away from mast,','chains and moving parts.'],
      ['Overhead clearance','Check the entire path','of the platform, load','and overhead guard.'],
      ['ReachLab simulation','Use the operator manual','for the actual truck.']
    ]
    let y=135
    for(const [i,title] of lines.entries()){
      c.font='bold 34px Arial';c.fillText(title[0],21,y,w-41)
      c.font='28px Arial'
      for(const line of title.slice(1)){y+=41;c.fillText(line,21,y,w-41)}
      if(i<3)c.fillRect(18,y+32,w-36,2)
      y+=77
    }
  })
  decal(g,label,.39,1.898,.115,.148,.306)
  block(g,dark,391,1698,119,112,67,37,18)
  block(g,boot,391,1685,128,76,40,26,12)
}
function canopy(g){
  // Welded front screen and bent sheet side posts. The centre opening
  // contains actual rods so parallax works during head movement.
  for(const s of [-1,1]){
    block(g,guard,390*s,1744,56,182,742,112,6)
    block(g,dark,298*s,1751,77,12,733,45,4)
    block(g,well,478*s,1757,41,23,710,72,3)
    for(const y of [1430,2042])screw(g,469*s,y,112)
    block(g,guard,461*s,2133.5,371,60,51,695,4)
    for(const x of [90,270])block(g,graphite,x*s,2134,366,30,46,649,3)
  }
  block(g,guard,0,2133.5,30,980,51,60,5)
  block(g,guard,0,2133.5,697,980,51,62,5)
  block(g,graphite,0,2088,69,615,32,49,4)
  block(g,graphite,0,1411,69,588,14,36,2)
  for(let i=-6;i<=6;i++)round(g,dark,i*43.5,1748,71,1.9,673,'y')
  for(let j=0;j<12;j++)round(g,dark,0,1436+j*56,74.3,2.5,602,'x')
  for(const x of [-279,-150,150,279]){
    screw(g,x,2089,93)
    screw(g,x,1412,87,3.8)
  }
  const pad=outline([[-462,694],[-462,507],[-455,489,-439,489],[-356,489],
    [-336,489,-334,510],[-322,594],[-314,613,-281,613],[281,613],[314,613,322,594],
    [334,510],[336,489,356,489],[439,489],[455,489,462,507],[462,694]])
  casting(g,ivory,pad,32,2109,11,0,0,true)
  block(g,well,0,2080,612,639,14,29,4)
  for(const x of [-275,-135,135,275])round(g,nickel,x,2072,612,4.6,3,'y')
  // Tether rail along the front flange of the overhead guard.
  tube(g,powder,[[-163,2124,726],[-163,2134,747],[-143,2134,751],[143,2134,751],
    [163,2134,747],[163,2124,726]],7,26)
  for(const x of [-162,162]){block(g,edge,x,2131,729,37,42,8,3);screw(g,x,2119,734)}
  guardLabels(g)
}
function lightKit(g){
  // Option shown in the factory gallery. Twin work lamps and a fan on
  // the operator's left. The fan shroud has an open concentric grille.
  for(const sign of [-1,1]){
    const body=part(g,'Side work lamp',sign*403,2015,277)
    // Bridge the lamp pivot to the underside of the outer guard rail.
    block(body,guard,sign*18,90,0,114,8,92)
    for(const z of [-28,28]){
      round(body,pin,sign*51,85,z,10,3,'y')
      round(body,nickel,sign*51,82,z,6,4,'y')
    }
    block(body,dark,0,78,0,43,66,64,5)
    round(body,nickel,0,69,0,8,71,'x')
    for(const side of [-1,1]){
      round(body,pin,side*24,69,0,15,6,'x')
      hex(body,powder,side*31,69,0,11,9)
    }
    const lamp=part(body,'Adjustable lamp head')
    lamp.rotation.order='YXZ';lamp.rotation.y=sign*1.14;lamp.rotation.x=.55
    spindle(lamp,dark,0,0,0,[[0,-31],[41,-31],[55,-24],[60,-11],[60,17],[57,23],
      [51,24],[49,19],[0,18]],36)
    round(lamp,nickel,0,0,20,48,4)
    for(let n=0;n<7;n++){
      const t=n*pi/3,r=n===6?0:29
      round(lamp,white,r*Math.sin(t),r*Math.cos(t),23,11,3)
    }
    tube(g,boot,[[sign*403,2065,277],[sign*403,2096,255],[sign*432,2101,144],
      [sign*411,2074,106]],4)
  }
  const fan=part(g,'Platform fan',-238,1993,166)
  fan.rotation.x=.37;fan.rotation.y=.22
  block(fan,graphite,0,79,-15,64,48,24,5)
  block(fan,dark,0,0,0,112,112,42,6)
  round(fan,boot,0,0,23,53,5)
  for(let i=0;i<7;i++){
    const fanBlade=part(fan,'Rotor blade')
    fanBlade.rotation.z=2*pi*i/7
    block(fanBlade,well,13,27,26,24,40,4,2).rotation.z=-.73
  }
  round(fan,wheel,0,0,28,17,9)
  for(let i=1;i<=5;i++)mesh(fan,new T.TorusGeometry(.0095*i,.00135,6,28),nickel,0,0,.033)
  for(const i of [-1,1])link(fan,nickel,[i*51,-51,34],[-i*51,51,34],3)
  for(const x of [-48,48])for(const y of [-48,48])screw(fan,x,y,29,3)
  tube(g,seam,[[-255,2037,151],[-279,2042,136],[-294,1980,121],
    [-288,1650,118],[-290,1445,117],[-261,1403,94]],3)
}
function lanyard(g){
  // A retracting line clipped to an implied harness behind the camera.
  const r=part(g,'Retractable tether',-119,2134,751)
  const hook=(p,scale=1)=>{
    const q=part(p,'Snap hook')
    q.scale.setScalar(scale)
    tube(q,brass,[[9,-53,0],[4,-55,0],[-12,-45,0],[-16,-28,0],[-17,3,0],
      [-12,14,0],[0,17,0],[12,11,0],[14,-9,0]],4,26)
    link(q,nickel,[10,-49,0],[14,-8,0],5)
    round(q,nickel,8,-48,0,5,10)
  }
  hook(r)
  block(r,powder,0,-62,0,20,22,22,5)
  block(r,green,0,-115,0,113,97,72,23)
  block(r,dark,0,-115,0,114,98,8,4)
  block(r,green,0,-115,17,103,83,44,19)
  round(r,well,0,-117,40,24,4)
  round(r,green,0,-117,42,18,4)
  block(r,pin,0,-164,0,42,11,18,3)
  finish(r)
  const tape=part(r,'Self-retracting webbing',0,-167,0)
  block(tape,boot,0,-50,0,21,100,4)
  for(const i of [-1,1])block(tape,brass,i*9,-50,0,1.8,100,4.5)
  finish(tape)
  const end=part(r,'Lower connector')
  block(end,graphite,0,-10,0,26,37,13,5)
  for(const y of [-19,-4])round(end,nickel,0,y,6,3,2)
  const snap=part(end,'Gate',0,-73,0)
  snap.rotation.z=pi;hook(snap,.94)
  finish(end)
  return {tape,end}
}
// S4, the maintained rocker on the travel-control side of the dashboard.
// Dimensions are estimated. The centre of its collar sits flush against
// the 32° brow, beyond the end of the recessed disconnect panel.
function wireSelector(panel){
  const mount=part(panel,'Wire guide selector',408,0,10.42)
  block(mount,dark,0,0,0,29,65,2,1)
  block(mount,graphite,0,0,1,27,44,5,2)
  block(mount,boot,0,0,3.2,23,40,2,1)
  const labels=decalMat(116,260,c=>{
    c.fillStyle='#ececea';c.textAlign='center';c.font='bold 28px Arial'
    c.fillText('AUTO',58,34,98);c.fillText('MAN',58,248,98)
  },true)
  decal(mount,labels,0,0,.0012,.029,.065)
}
function wireRocker(panel){
  // This pivot must be added after the stationary console is batched.
  const rocker=part(panel,'S4 • AUTO / MAN',408,0,14.7)
  block(rocker,edge,0,0,0,20,36,11,2.5)
  for(const side of [-1,1]){
    const face=part(rocker,'Rocker pad',0,side*8.5,5.2)
    face.rotation.x=side*.09
    block(face,knob,0,0,0,19.5,17.7,2.4,1)
    // S4 is closed (I) in MAN and open (O) in AUTO, per test I66.
    if(side===-1) block(face,ivory,0,0,1.3,1.3,7,.25)
    else mesh(face,new T.TorusGeometry(.003,.00058,5,20),ivory,0,0,.0011)
  }
  rocker.rotation.x=.21
  return finish(rocker)
}

// Raymond 1301126/001B, fig. 3-2 and pp. 8-14–8-15. Two inward green
// triangles span the dashed yellow centreline in the red truck outline.
// The lens colours and spacing remain visible even with the lamps off.
function guideLamps(c,triangles,wire){
  c.save()
  c.fillStyle=triangles?'#45ff75':'#374b46'
  if(triangles){c.shadowColor=c.fillStyle;c.shadowBlur=7}
  for(const side of [-1,1]){
    c.beginPath()
    c.moveTo(139+side*39,233)
    c.lineTo(139+side*12,250)
    c.lineTo(139+side*39,267)
    c.closePath();c.fill()
  }
  c.fillStyle=wire?'#ffe133':'#4d4b3e'
  if(wire){c.shadowColor=c.fillStyle;c.shadowBlur=7}
  else c.shadowBlur=0
  for(const y of [216,241,266])c.fillRect(133,y,12,18)
  c.restore()
}
function instrument(g){
  // The red matrix, steering arc and wire indicators share one texture.
  // The housing, buttons, and printed bezel remain physical parts.
  const ledColours=['#45ff75','#ffe133','#ff4138']
  const display=texture(480,320,()=>{})
  const c=display.image.getContext('2d')
  const panel=new T.MeshBasicMaterial({map:display,toneMapped:false})
  decal(g,panel,0,.001,.0073,.171,.114)
  for(const [i,text] of ['▲','▼','↵'].entries()){
    const x=i===2?53:23,y=i===1?-34:-10
    block(g,i===2?signal:ivory,x,y,9,20,19,5,2)
    const mark=decalMat(56,56,ctx=>{
      ctx.fillStyle=i===2?'#fafbfe':'#1d2027';ctx.font='bold 40px Arial'
      ctx.beginPath()
      if(text==='↵'){
        ctx.moveTo(47,10);ctx.lineTo(47,33);ctx.lineTo(19,33);ctx.lineTo(19,44)
        ctx.lineTo(5,29);ctx.lineTo(19,14);ctx.lineTo(19,25);ctx.lineTo(39,25);ctx.lineTo(39,10)
      }else{
        const up=text==='▲'
        ctx.moveTo(28,up?13:42);ctx.lineTo(44,up?42:13);ctx.lineTo(12,up?42:13)
      }
      ctx.closePath();ctx.fill()
    },true)
    decal(g,mark,x*mm,y*mm,.0118,.019,.018)
  }
  let last=''
  return function update(s,gauges){
    const charge=Math.round(s.pack?.charge??100)
    // Read the actual steer tyre angle. The handwheel can keep turning
    // at full lock without moving the indicator off the outer red LED.
    const angle=Math.abs(s.steer||0)
    const led=angle<5*DEG?0:Math.sign(s.steer)*(angle<=30*DEG?1:2)
    const speed=Math.abs(s.groundSpeed??s.speed??0)*3.6
    const height=(gauges?.h??s.h??.083)+.114
    const off=s.powerLoss || s.pack?.depleted
    const mode=s.guidance?.mode
    // Estimated 1.5 Hz flash, tied to simulation time. A change of
    // lamp phase invalidates the display texture only at a blink edge.
    const blink=Math.floor((s.guidance?.elapsed??s.clock??0)*3)%2===0
    const triangles=!off&&(mode==='locked'||(blink&&(mode==='search'||mode==='acquiring')))
    const wire=triangles&&mode!=='search'
    const message=off?'':mode==='lost'?'LOST WIRE':
      s.gateOpen||s.gateFraction>0?'GATE':s.tethered===false?'TETHER':
      mode==='search'?'SEEKING':mode==='acquiring'?'ALIGNING':
      speed>=.1?speed.toFixed(1)+' km/h':height.toFixed(2)+' m'
    const state=[message,charge,led,off,!!s.palletGripped,triangles,wire].join('|')
    if(state===last)return
    last=state
    const draw=(str,x,y,font,color,w=480)=>{
      c.fillStyle=color;c.font=font;c.fillText(str,x,y,w)
    }
    c.fillStyle='#1e2025';c.fillRect(0,0,480,320)
    c.save();c.translate(48,210);c.rotate(-pi/2)
    draw('REACHWORKS',0,0,'italic 900 33px Arial','#e6e8ea',196);c.restore()
    c.lineWidth=4;c.strokeStyle='#bfc1c2'
    c.beginPath();c.roundRect(77,12,375,79,13);c.stroke()
    c.fillStyle='#1a0a0e';c.fill()
    if(message){
      c.shadowColor='#ff2e2e';c.shadowBlur=9
      draw(message,93,73,'bold 65px monospace','#ff3d39',340)
      c.shadowBlur=0
      c.fillStyle='rgba(28,3,4,.5)'
      for(let i=84;i<441;i+=7)c.fillRect(i,19,1,65)
      for(let i=20;i<86;i+=7)c.fillRect(85,i,356,1)
    }
    c.strokeStyle='#bc3342';c.lineWidth=4
    c.beginPath();c.moveTo(67,294);c.lineTo(67,166)
    c.arc(139,166,72,pi,0);c.lineTo(211,294);c.lineTo(192,294)
    c.lineTo(192,203);c.lineTo(86,203);c.lineTo(86,294);c.closePath();c.stroke()
    for(let i=-2;i<=2;i++){
      c.save();c.translate(139,181);c.rotate(.49*i)
      c.fillStyle='#60646a';c.fillRect(-2,-63,4,23)
      const lit=!off&&led===i
      c.fillStyle=lit?ledColours[Math.abs(i)]:'#464850'
      if(lit){c.shadowColor=c.fillStyle;c.shadowBlur=7}
      c.beginPath();c.arc(0,-55,8,0,2*pi);c.fill();c.restore()
    }
    guideLamps(c,triangles,wire)
    // Keep the simulator's pallet-grip cue separate from guidance.
    draw('><',367,270,'bold 37px monospace',!off&&s.palletGripped?'#d4fc45':'#676c73')
    c.strokeStyle='#b5b8be';c.strokeRect(248,156,183,142)
    draw('◀',262,196,'22px Arial','#d4d6d7')
    draw('◀',262,261,'22px Arial','#d4d6d7')
    for(let i=0;i<10;i++){
      c.fillStyle=off||charge<=i*10?'#363b43':i<2?'#ff5343':i<4?'#ffba33':'#cdec59'
      c.fillRect(252+17*i,110,13,22)
    }
    display.needsUpdate=true
  }
}
function disconnect(g){
  const cap=part(g,'Power disconnect',304,-5,13)
  spindle(cap,signal,0,0,0,[[0,0],[11,0],[11,11],[21,12],[23,15],[23,27],[21,30],[0,30]])
  spindle(cap,material(0xff4b45),0,0,30,[[0,0],[17,0],[13,1],[0,1]])
  return finish(cap)
}
export class PickerCab {
  constructor(parent){
    this.root=part(parent,'5500 • rising operator compartment')
    const frame=part(this.root,'Operator coordinates',0,0,724)
    frame.rotation.y=pi
    const fixed=part(frame,'Moving platform, cowl and overhead guard')
    footwell(fixed)
    consoleBody(fixed)
    canopy(fixed)
    lightKit(fixed)
    finish(fixed)
    const panel=part(frame,'Live instruments',0,1333,163)
    panel.rotation.x=-Math.atan(.63)
    this.display=instrument(panel)
    wireSelector(panel)
    finish(panel)
    this.wireSwitch=wireRocker(panel)
    this.stop=disconnect(panel)
    this.disc=steering(frame)
    this.control=pickerHandle(frame)
    this.gates=[gate(frame,-1),gate(frame,1)]
    this.pedal=deadman(frame)
    this.grippers=wideClamp(frame)
    this.clamp=this.grippers.map(hand=>hand.pivot)
    this.release=releasePedal(frame)
    this.tether=lanyard(frame)
    // Keep the articulated side gates and outer cab intact at every range.
    // A distant parked picker's recessed fittings occupy only a few pixels.
    this.fittings = frame.children.filter(child => child !== fixed && !this.gates.includes(child))
    this.hornButton=document.getElementById?.('horn')
  }
  update(s,gauges=s){
    this.root.visible=s.picker??(s.cfg?.truck==='5500')
    if(!this.root.visible)return
    this.disc.rotation.z=-(s.discAngle||0)
    const u=s.operatorInput
    // Signed solver travel is forks first. Reverse it only in the
    // palm's coordinates. The 5500 has no tilt or sideshift functions.
    this.control.update({travelFine:s.travelFine,liftFine:s.liftFine,operatorInput:{
      fine:u?.fine,
      joystick:-(u?.joystick??s.handle??u?.drive??0),
      lift:u?.lift??(s.liftFlow||0)/.42,
      extend:u?.extend||0
    }},this.hornButton?.classList?.contains?.('active'))
    this.pedal.position.y=s.deadmanTime>0?.130:.119
    this.stop.position.z=(u?.powerLoss||(s.powerLoss&&!s.pack?.depleted))?.003:.013
    this.wireSwitch.rotation.x=s.guidance&&s.guidance.mode!=='off' ? -.21 : .21
    const fraction=T.MathUtils.clamp(s.gateFraction??+!!s.gateOpen,0,1)
    for(const p of this.gates)p.rotation.x=-fraction*pi/2
    const half=runnerWidth(s.load)/2
    for(const [i,hand] of this.grippers.entries()){
      const gap=i===0?s.jawLeft:s.jawRight
      const fallback=s.palletGripped?half+(i===0?1:-1)*(s.load?.dx||0):rest
      hand.update(gap??T.MathUtils.clamp(fallback,rest,open))
    }
    this.release.userData.setTravel(s.releaseTravel||0)
    this.tether.tape.scale.y=s.tethered===false?1.05:4.5
    this.tether.end.position.y=-.167-.1*this.tether.tape.scale.y
    this.display(s,gauges)
  }
}
