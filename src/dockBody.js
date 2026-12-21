// 4250-C40TT, 36 V. Dimensions in mm on the nominal road plane.
// The 4250 specification, rows E / K / M / P and battery table, set the
// removable pack, roller bed and entry height. Profile stations estimated
// from the 4000 Series stand-up brochure, particularly pages 7 and 15.
// The covers are separable from the equipment underneath for inspection.
import * as T from 'three'
import { box, roundBox, group, decal, mesh, texture, pi } from './art.js'
import { logo } from './coachwork.js'
import { bakeTrim } from './trim.js'

const paint=(color,metalness=.19,roughness=.35)=>new T.MeshStandardMaterial({color,metalness,roughness})
const red=paint(0xcb1128), crimson=paint(0x961322), lip=paint(0xe61c2b), amber=paint(0xe7ad25),
  graphite=paint(0x2b3036,.27,.45), rim=paint(0x484e54,.27,.45), brace=paint(0x20252a,.27,.45),
  pad=paint(0x23282f,.10,.66), rubber=paint(0x101418,.10,.66), trim=paint(0x353b43,.10,.66),
  alloy=paint(0xacb3b4,.53,.36), gun=paint(0x5c646d,.53,.36), brass=paint(0xbf9655,.53,.36),
  mould=paint(0x41484f,.14,.45),matBlack=paint(0x1b1e21,.08,.67),
  both=[-1,1]
const block=(g,c,x,y,z,w,h,d,r=0)=>r ?
  roundBox(g,c,x*.001,y*.001,z*.001,w*.001,h*.001,d*.001,r*.001):
  box(g,c,x*.001,y*.001,z*.001,w*.001,h*.001,d*.001)
function lathe(g,c,x,y,z,r,h,axis='y',n=16){
  const part=mesh(g,new T.CylinderGeometry(r*.001,r*.001,h*.001,n),c,x*.001,y*.001,z*.001)
  if(axis==='x')part.rotation.z=pi/2
  if(axis==='z')part.rotation.x=pi/2
  return part
}
function bolt(g,x,y,z,axis='x',r=7,direction=1) {
  for (const [offset,radius,h,c,n] of [[0,r,1.4,rubber,16],[1.25,r*.77,2.2,gun,12],[2.45,r*.36,.6,rubber,6]]){
    const a=offset*direction
    lathe(g,c,x+(axis==='x'?a:0),y+(axis==='y'?a:0),z+(axis==='z'?a:0),radius,h,axis,n)
  }
}
function loom(g,c,r,points) {
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p).multiplyScalar(.001)))
  return mesh(g,new T.TubeGeometry(path,points.length*4,r*.001,10),c,0,0,0)
}
function path(x,y,w,h,r=0) {
  const p=new T.Shape()
  p.moveTo(x+r,y);p.lineTo(x+w-r,y);p.quadraticCurveTo(x+w,y,x+w,y+r)
  p.lineTo(x+w,y+h-r);p.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
  p.lineTo(x+r,y+h);p.quadraticCurveTo(x,y+h,x,y+h-r)
  p.lineTo(x,y+r);p.quadraticCurveTo(x,y,x+r,y);p.closePath()
  return p
}
// Front elevations extrude toward +Z, side elevations (Z,Y) toward -X,
// and plan (X,Z) downwards. Thickness includes the fillet.
function sheet(g,c,p,at,t,b=1.4,axis='x') {
  const geo=new T.ExtrudeGeometry(p,{depth:t-2*b,bevelEnabled:b>0,bevelSize:b,bevelThickness:b,
    bevelSegments:2,curveSegments:axis==='y'?32:7})
  geo.translate(0,0,b)
  if(axis==='x'){geo.rotateY(-pi/2);geo.translate(at,0,0)}
  else if(axis==='y'){geo.rotateX(pi/2);geo.translate(0,at,0)}
  else geo.translate(0,0,at)
  geo.scale(.001,.001,.001)
  return mesh(g,geo,c,0,0,0)
}
// Lofted corners. Each end face has independent normals. Short transitions
// between stations soften the shoulders of the casting and the cushions.
function loft(g,c,sections) {
  const pos=[],ind=[],N=9,n=4*(N+1)
  for(const [k,[y,left,right,nose,aft,r1,r2,r3,r4]] of sections.entries()){
    const corners=[[right-r1,nose+r1,r1],[right-r2,aft-r2,r2],[left+r3,aft-r3,r3],[left+r4,nose+r4,r4]]
    for(const [i,[x,z,r]] of corners.entries())for(let a=0;a<=N;a++){
      const t=(i-1+a/N)*pi/2
      pos.push(.001*(x+r*Math.cos(t)),.001*y,.001*(z+r*Math.sin(t)))
    }
    if(k)for(let i=0;i<n;i++){
      const a=(k-1)*n+i,b=(k-1)*n+(i+1)%n
      ind.push(a,a+n,b,b,a+n,b+n)
    }
  }
  const b=pos.length/3
  pos.push(...pos.slice(0,n*3),...pos.slice(-n*3))
  for(let i=1;i<n-1;i++)ind.push(b,b+i,b+i+1,b+n,b+n+i+1,b+n+i)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setIndex(ind);geo.computeVertexNormals()
  return mesh(g,geo,c,0,0,0)
}
let plate, model, pack
function labels(){
  if(plate)return
  function label(w,h,draw){
    return new T.MeshStandardMaterial({map:texture(w,h,draw),roughness:.6,polygonOffset:true,polygonOffsetFactor:-1})
  }
  plate=label(720,238,(p,w,h)=>{
    p.fillStyle='#20252a';p.fillRect(0,0,w,h)
    p.fillStyle='#eca52c';p.fillRect(0,0,w,49)
    p.fillStyle='#101519';p.font='900 33px Arial';p.fillText('▲   TRACTION BATTERY',19,36)
    p.fillStyle='#efefef';p.font='bold 35px Arial';p.fillText('REACHWORKS   4250-C40TT',19,96)
    p.fillStyle='#c5cbce';p.font='600 27px Arial';p.fillText('36 V    /    1240 Ah    /    18 CELLS',19,138)
    p.fillStyle='#eeeeea';p.fillRect(19,159,383,59)
    p.fillStyle='#15191a'
    for(let i=32;i<394;i+=5+Math.round(3*Math.sin(i)))p.fillRect(i,163,1+Math.abs(Math.sin(i))*2.2,51)
    p.fillStyle='#feffff';p.font='bold 28px monospace';p.fillText('RW  •  TT',479,201)
  })
  model=label(688,218,(p,w,h)=>{
    p.fillStyle='#22262b';p.fillRect(0,0,w,h);p.fillStyle='#f5f5ef'
    p.save();p.transform(1,0,-.12,1,24,0);p.font='900 168px Arial'
    p.fillText('4250',6,169,435);p.restore()
    p.fillStyle='#d91c28';p.fillRect(474,39,9,137)
    p.fillStyle='#efeeea';p.font='bold 54px Arial';p.fillText('C40',512,93)
    p.fillStyle='#b7c0c4';p.font='bold 40px Arial';p.fillText('36 V',514,161)
  })
  pack=label(412,134,(p,w,h)=>{
    p.fillStyle='#efefea';p.fillRect(0,0,w,h)
    p.fillStyle='#282e30';p.font='900 45px Arial';p.fillText('36 V   /   1240 Ah',15,55,380)
    p.fillStyle='#ca1428';p.fillRect(16,73,382,46)
    p.fillStyle='#fffffb';p.font='bold 27px Arial';p.fillText('TRACTION   •   Pb',28,106)
  })
}

function pan(g) {
  // The gear and chain pass through the keyhole. Its 187 mm swept radius
  // is kept open all the way to the underside of the raised floor.
  const bottom=new T.Shape()
  bottom.moveTo(-514,-1055);bottom.lineTo(514,-1055);bottom.lineTo(514,36)
  bottom.quadraticCurveTo(514,191,359,191);bottom.lineTo(-359,191)
  bottom.quadraticCurveTo(-514,191,-514,36);bottom.closePath()
  const bore=new T.Path(),angle=Math.acos(113/190)
  bore.absarc(0,0,190,-angle,pi+angle,false)
  bore.lineTo(-113,-322);bore.lineTo(113,-322);bore.closePath()
  bottom.holes.push(bore)
  sheet(g,brace,bottom,126,57,1.35,'y')
  // Low steel cradle and inspection covers, viewed from underneath.
  block(g,graphite,0,68,-645,834,6,535,3)
  for(let s of both){
    block(g,brace,s*325,64,-644,72,7,446,3)
    for(let z of [-842,-707,-577,-443])bolt(g,325*s,60,z,'y',10,-1)
    block(g,graphite,s*275,67,-136,107,6,399,2)
    for(let z of [-300,20])bolt(g,s*275,64,z,'y',9,-1)
    for(let z of [-906,-373])block(g,graphite,s*274,140,z,490,31,26,4)
  }
  block(g,brace,0,172,-985,995,111,130,12)
  block(g,graphite,0,71,-982,784,9,96,4)
  for(let x of [-345,-140,140,345])bolt(g,x,66,-982,'y',11,-1)
  // The overhanging tunnel clears the swept tread and steering race.
  // The open end of the platform is on the operator's right.
  block(g,graphite,0,167,191,405,193,8,2)
  block(g,brace,0,265,-74,410,8,522,1)
  for(let s of both) {
    // Two triangular webs connect each six-bolt motor foot to the pan.
    block(g,graphite,s*216,209,-1060,226,193,22,6)
    for(let off of [58,95]){
      const web=new T.Shape()
      web.moveTo(-1051,300);web.lineTo(-1051,223)
      web.lineTo(-955,223);web.closePath()
      sheet(g,graphite,web,s*(216+off)+5,10,1)
    }
  }
  for(let side of both){
    const p=group(g);p.scale.x=side
    block(p,brace,163,192,-249,96,133,166,8)
    block(p,graphite,296,174,-70,207,101,511,5)
    block(p,graphite,443,143,-647,168,54,546,5)
    block(p,rim,522,135,-650,11,21,533,4)
    block(p,brace,510,152,-963,31,160,103,7)
    bolt(p,528,129,17,'x',10)
    bolt(p,528,129,-306,'x',10)
  }
}
function battery(g) {
  // The long rollers permit side withdrawal. Axes run along the truck.
  // The roller crown is at 190.5 mm. 18 cells in three banks of six.
  for(let i=-5;i<=5;i++){
    const x=87*i
    lathe(g,gun,x,165,-645,25.5,474,'z',24)
    for(let z of [-890,-400]){
      lathe(g,alloy,x,165,z,10,24,'z')
      block(g,graphite,x,154,z,43,56,16,5)
    }
  }
  block(g,graphite,0,208,-645,978,35,533,7)
  block(g,brace,0,569,-645,951,692,508,4)
  for(let s of both){
    block(g,graphite,s*482,601,-645,13,819,533,6)
    block(g,graphite,0,581,-645+s*260,952,778,13,6)
    block(g,rim,0,965,-645+s*258,955,21,17,6)
    decal(g,pack,s*.4894,s<0 ? .692 : .614,-.644,.30,.097,s*pi/2)
  }
  for(let i=0;i<3;i++)for(let j=0;j<6;j++){
    const x=(j-2.5)*156,z=-645+(i-1)*166,dir=i===1?-1:1
    block(g,pad,x,929,z,153,32,163,7)
    lathe(g,rubber,x,949,z,31,13)
    lathe(g,amber,x,960,z,24,13,'y',12)
    for(let k of both){
      lathe(g,gun,x+47*k,955,z,17,32)
      lathe(g,alloy,x+47*k,978,z,11,18,'y',6)
    }
    if(j<5)block(g,rubber,x+78,973,z,83,9,32,4)
    else if(i<2)block(g,rubber,437*dir,974,z+83,32,9,184,4)
  }
  // Opposite ends of the serpentine cell bank terminate at the left
  // battery gate. The external quick-disconnect completes the DC circuit.
  for(const s of both) {
    const z=-645+s*166
    block(g,s>0?crimson:rubber,437*s,984,z,33,29,49,6)
    const bend=s>0 ? [[448,1000,-543],[448,1000,-843],[412,1001,-890],
      [283,1001,-895],[-346,1001,-895],[-438,1001,-890],[-458,986,-884],
      [-462,939,-884],[-462,879,-878],[-470,846,-857]]
      : [[-447,1000,-813],[-461,990,-822],[-466,933,-826],
        [-466,860,-826],[-471,814,-848]]
    const y=821+s*17.45
    loom(g,s>0?crimson:rubber,9,[[s*437,990,z],...bend,[-493,y,-852],[-522,y,-852]])
  }
  // Front carrier and fixed plate receiving the two tilt ram clevises.
  block(g,graphite,0,531,-920,998,704,10,5)
  for(let s of both)block(g,brace,456*s,542,-937,59,586,24,7)
  block(g,graphite,0,505,-929,610,35,9,4)
}
// The motor lead bundles end at heat-sink mounted traction controllers.
// Terminal positions at the motors match the independent drive units.
// These are visual approximations. The electrical solver remains separate.
function drives(g) {
  // Truck side of the quick-disconnect. Its separate pair runs from
  // the left shoulder to the common controller bus. Keep both of these
  // below the supply glands so the harnesses stay apart along the pack.
  for (const s of both) {
    const y=702+s*17.45
    const h=274+s*17.45, rear=-330-s*14
    const path=s>0 ? [[-198,934,-999],[124,934,-999]] : []
    loom(g,s>0?crimson:rubber,8.6,[[-523,y,-329],[-502,y,-330],[-488,y-18,rear],
      [-490,h+86,rear],[-499,h+28,rear-8],[-499,h,-411],[-499,h,-493],[-499,h,-784],
      [-499,h,-872+s*21],[-490,h+28,-912+s*21],[-474,h+100,-963+s*15],[-466-13*s,510,-975+s*6],
      [-444-16*s,650,-984],[-395-16*s,y+33,-984-s*10],[-329,804,-984-s*14],[-280,904,-984-s*14],
      ...path,[s*211,902,-984],[s*212,866,-984]])
    block(g,graphite,s*212,864,-984,59,91,49,6)
    block(g,brace,s*212,845,-945,62,63,40,4)
    block(g,rim,s*212,848,-984,63,21,53,4)
  }
  for(let y of [628,649])lathe(g,y>640?crimson:rubber,0,y,-962,8,43,'x')
  for (let side of both) {
    const p=group(g);p.scale.x=side
    block(p,rim,126,675,-953,203,188,56,8)
    block(p,graphite,126,675,-987,201,184,21,6)
    block(p,pad,127,666,-1009,165,113,30,8)
    for(let y of [598,751])for(let x of [45,207])bolt(p,x,y,-998,'z',6,-1)
    for(let x=68;x<199;x+=13)block(p,rim,x,669,-1028,5,89,10,2)
    // Boot over the battery-side socket.
    lathe(p,brass,201,773,-977,11,13,'y',6)
    loom(p,rubber,9,[[213,825,-984],[210,804,-984],[201,791,-977],[201,774,-977]])
    for(let j=-1;j<=1;j++){
      const x=86+j*20, z=-1165+j*20
      lathe(p,brass,x,730,-1018,7,19,'z',6)
      loom(p,j?rubber:crimson,4.1,[[x,730,-1028],[x,728,-1064],[x,690,z+64],
        [x,629,z+48],[x,578,z+35],[95,557,z+11],[111,535,z]])
      lathe(p,gun,x,730,-1034,6,13,'z')
    }
    block(p,rubber,84,692,-1100,63,12,50,4).rotation.x=.52
    // Battery supply and return use a shared insulated DC bus.
    for(let y of [628,649])lathe(p,gun,25,y,-962,10,17,'x',6)
    // Flange at the base of each overhead guard bearer.
    block(p,brace,381,883,-953,91,26,56,5)
    for(let x of [349,413])bolt(p,x,883,-980,'z',8,-1)
    block(p,graphite,380,380,-937,87,115,23,5)
  }
}
// Estimated electrohydraulic package between the two traction units.
// The lift pump, motor, tank and valve bodies are section-level models.
// They illustrate the power path. Seal stacks and internal bores are omitted.
function hydraulics(g) {
  // Pump motor, vented end cap and flange. The foot sits on the central
  // transverse beam, between the gearbox castings.
  block(g,graphite,0,149,-1131,164,26,162,7)
  block(g,brace,0,175,-1058,151,82,16,6)
  for(const [y,r,h,c] of [[170,73,19,rim],[188,67,19,brace],[235,64,76,graphite],
    [281,66,16,brace],[311,64,48,graphite],[338,73,12,rim],[347,65,11,brace],
    [363,56,23,gun],[392,49,36,graphite],[416,51,13,gun]])
    lathe(g,c,0,y,-1131,r,h,'y',32)
  for(let j=0;j<22;j++){
    const angle=j*pi/11
    block(g,brace,64*Math.sin(angle),255,-1131+64*Math.cos(angle),6,125,5).rotation.y=angle
    if(!(j%3))bolt(g,65*Math.sin(angle),344,-1131+65*Math.cos(angle),'y',5)
  }
  for(let s of both)for(let k of both)bolt(g,73*s,162,-1125+k*67,'y',6)
  // Reservoir and return filters behind the power pack.
  block(g,brace,0,350,-993,520,235,112,11)
  block(g,graphite,0,460,-993,523,24,114,6)
  lathe(g,rim,209,478,-1001,27,15)
  lathe(g,rubber,209,491,-1001,29,14,'y',12)
  lathe(g,amber,209,499,-1001,18,3)
  for(let s of both){
    lathe(g,gun,s*135,389,-1060,28,24,'z')
    lathe(g,brace,s*135,389,-1075,21,8,'z',12)
  }
  // Relief block and valve bank. Paired elbows return to the fixed
  // bulkhead next to the two clevises, inside the jack portals.
  block(g,gun,0,473,-1131,137,76,94,5)
  for(let s of both){
    lathe(g,brass,s*31,431,-1131,13,23,'y',6)
    for(let a of [-1,0,1]){
      const x=s*(12+22*a+23)
      lathe(g,rim,x,476,-1183,10,18,'z',6)
      lathe(g,graphite,x,476,-1204,10,34,'z')
      lathe(g,alloy,x,476,-1223,7,6,'z',6)
    }
    for(let k of [-1,1]){
      const y=476+k*18
      lathe(g,brass,s*74,y,-1116,11,15,'x',6)
      loom(g,rubber,6,[[s*81,y,-1116],[s*102,y,-1086],[s*106,y,-1061],
        [s*130,517+k*12,-1001],[s*213,518+k*11,-969],
        [s*288,518+k*11,-961],[s*318,518+k*11,-950],[s*318,518+k*11,-929]])
      lathe(g,gun,s*318,518+k*11,-938,9,23,'z',6)
    }
    block(g,gun,198*s,518,-970,13,50,16,3)
    block(g,graphite,198*s,518,-947,13,45,35,3)
  }
  // Inlet hose linked to tank, with a steel crimp at either end.
  lathe(g,alloy,0,389,-1066,16,37,'z',8)
  lathe(g,rubber,0,389,-1082,13,21,'z')
}
// Rear compartment. Positions were reconstructed from the EV1838
// inspection photographs and the 4000-series design gallery. The left
// column supports a crank and post. Opposite is a slim padded wall.
// Sweep each sheet around its actual corner instead of butting the
// rear entrance into two square side panels.
function quarterReturn(g,c,side,outer,inner,r,startY,outerY,innerY,finishY) {
  const verts=[], idx=[], corner=528-r, end=192-r
  const spans=[]
  for(let n=0;n<=22;n++){
    const t=n*pi/44
    spans.push([side*(corner+r*Math.cos(t)),end+r*Math.sin(t),
      side*(corner+(r-outer)*Math.cos(t)),end+(r-outer)*Math.sin(t),
      outerY+(innerY-outerY)*(1-Math.cos(t))])
  }
  const last=spans.at(-1)
  for(let j=1;j<=19&&inner!==corner;j++){
    const f=j/19,d=side<0?f*f*f*f:f
    spans.push([side*(corner+(inner-corner)*f),192,side*(corner+(inner-corner)*f),192-outer,
      last[4]+(finishY-last[4])*d])
  }
  for(const [j,[x,z,a,b,top]] of spans.entries()){
    const v=verts.length/3
    for(const p of [[x,startY,z],[x,top,z],[a,top,b],[a,startY,b]])verts.push(...p)
    if(j)for(let k=0;k<4;k++){
      const l=(k+1)%4
      const points=[v-4+k,v-4+l,v+k,v+k,v-4+l,v+l]
      idx.push(...(side>0?points:points.reverse()))
    }
  }
  const v=verts.length/3-4
  const ends=[0,1,2,0,2,3,v,v+2,v+1,v,v+3,v+2]
  idx.push(...(side<0?ends:ends.reverse()))
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  geo.scale(.001,.001,.001)
  mesh(g,geo,c,0,0,0)
}
function standingFloor(g){
  // A slope over the steering crown lets the low outer step retain its
  // published height. The fixed annular race reaches Y=260 mm.
  const top=x=>278-Math.max(0,Math.min(1,(x-195)/180))*39
  const shape=new T.Shape()
  shape.moveTo(-48,269)
  for(const x of [-48,195,375,411])shape.lineTo(x,top(x))
  shape.lineTo(411,222);shape.lineTo(190,222);shape.lineTo(190,269)
  shape.closePath()
  // Exposed seam on the vertical face of the rubber at the threshold.
  sheet(g,matBlack,shape,-327,510,1.1,'z')
  const nose=new T.Shape()
  nose.moveTo(-54,129);nose.lineTo(409,129)
  for(const x of [409,375,195,-54])nose.lineTo(x,top(x)-4)
  nose.closePath()
  sheet(g,graphite,nose,187.2,7.8,.65,'z')
  for(const [lo,hi] of [[-46,195],[195,375],[375,410]]) {
    const dy=top(hi)-top(lo)
    block(g,rubber,(lo+hi)/2,(top(lo)+top(hi))/2-2.2,186,
      Math.hypot(hi-lo,dy),4.4,7,1.4).rotation.z=Math.atan2(dy,hi-lo)
  }
  // Low, flat rubber buttons on the suspension pad. Leave a slot
  // around the independent presence switch and the inner corner.
  for(let z=-311;z<176;z+=17)for(let x=-18;x<395;x+=17){
    if(x<130&&Math.hypot(Math.max(0,x-38),z+209)<88)continue
    const slope=x>195&&x<375?-.213:0
    const m=lathe(g,pad,x,top(x)+.45,z,5.8,1.6,'y',8)
    m.rotation.z=slope
  }
  block(g,brace,397,193,-76,18,66,510,3)
}
// The exposed D end moves about the transverse edge under the column.
// This mechanism belongs on its own pivot rather than the baked floor.
export function dockPedal(parent) {
  const foot=group(parent,-.031,.279,-.209)
  foot.name='4250 • operator presence switch'
  const plate=(size,heel,edge)=>{
    const shape=new T.Shape()
    shape.moveTo(heel,-size+edge);shape.quadraticCurveTo(heel,-size,heel+edge,-size)
    shape.lineTo(66,-size);shape.absarc(66,0,size,-pi/2,pi/2,false)
    shape.lineTo(heel+edge,size);shape.quadraticCurveTo(heel,size,heel,size-edge)
    shape.closePath()
    return shape
  }
  sheet(foot,rubber,plate(77,0,10),1,2,.6,'y')
  lathe(foot,brace,5,5,0,5,124,'z',16)
  const pedal=group(foot,.005,.004,0)
  pedal.name='D-shaped deadman treadle'
  sheet(pedal,brace,plate(72,0,8),3,6,1.4,'y')
  sheet(pedal,pad,plate(69,2,8),6.1,4,1.8,'y')
  for(let x=13;x<130;x+=14)for(let z=-56;z<=56;z+=14){
    if(Math.hypot(Math.max(x-66,0),z)<63)
      lathe(pedal,trim,x,6.55,z,4.2,1.1,'y',8)
  }
  bakeTrim(pedal)
  return {pedal,update(s){pedal.rotation.z=s.deadmanTime>0?.077:0}}
}
function cabWalls(g) {
  // Full-width toe wall, painted red below the one-piece console.
  block(g,crimson,0,207,-351,997,128,48,5)
  block(g,red,0,542,-351,998,565,48,8)
  block(g,mould,0,891,-350,995,148,46,7)
  for(const x of [-6,363]) bolt(g,x,307,-327,'z',5)
  // The left-hand column curves inward towards the centre of the truck.
  // Narrow black seam between upper and lower mouldings.
  const tower=[
    [264,-488,-57,-339,144,53,42,84,14],
    [278,-499,-43,-346,168,51,45,102,16],
    [293,-500,-38,-346,175,49,44,104,17],
    [723,-500,-38,-346,175,49,44,104,17],
    [742,-500,-38,-346,175,49,44,104,17],
    [748,-495,-43,-341,170,48,40,99,14]]
  loft(g,mould,tower)
  loft(g,brace,[[746,-495,-42,-341,171,49,43,104,15],[752,-495,-42,-341,171,49,43,104,15]])
  loft(g,mould,[[750,-496,-41,-341,171,50,42,105,14],
    [754,-500,-36,-346,177,50,44,107,17],
    [944,-500,-35,-346,182,51,45,110,17],
    [965,-500,-35,-346,182,51,45,110,17]])
  // Coved transition between front wall and column.
  const corner=new T.Shape()
  corner.moveTo(-92,-341);corner.lineTo(34,-341);corner.lineTo(34,-327)
  corner.quadraticCurveTo(-35,-327,-35,-257)
  corner.lineTo(-92,-257);corner.closePath()
  sheet(g,mould,corner,964,149,1,'y')
  // Side castings continue the dark lower skirt over the toe of the entry.
  for(const s of both){
    const p=group(g)
    p.scale.x=s
    const edge=s<0?47:393
    const r=s<0?103:89
    const end=192-r
    const height=s<0?1172:1213
    const lower=path(-377,74,377+end,326,1.6)
    sheet(p,graphite,lower,528,22,1.5)
    quarterReturn(g,graphite,s,s<0?7:20,edge,r,72.5,402,402,402)
    // Backing blocks close the area between the open pan and the skirt.
    loft(p,brace,[
      [87,401,514,-376,172,17,75,9,12],
      [113,400,514,-376,175,17,76,9,12],
      [386,400,514,-376,175,17,76,9,12],
      [400,404,510,-370,171,14,72,5,8]])
    block(p,brace,315,147,-70,159,63,481,8)
    const outer=new T.Shape()
    outer.moveTo(-375,404);outer.lineTo(end,404);outer.lineTo(end,height-4)
    outer.quadraticCurveTo(end,height,end-4,height)
    outer.lineTo(-224,height)
    outer.quadraticCurveTo(-330,height,-376,height-28)
    outer.closePath()
    sheet(p,red,outer,528,13,1.85)
    if(s<0){
      // Front-facing fresh-air slots and dark return lips are cut through
      // the rear-left wrap below the overhead guard attachment.
      const panel=new T.Shape()
      panel.moveTo(-425,404);panel.lineTo(-49,404)
      panel.lineTo(-49,707)
      panel.bezierCurveTo(-49,932,-122,1054,-207,1126)
      panel.quadraticCurveTo(-227,1144,-251,1144)
      panel.lineTo(-425,1137);panel.closePath()
      for(let i=0;i<5;i++)panel.holes.push(path(-391,946+32*i,179,13,5))
      sheet(g,red,panel,180,12,1.7,'z')
      block(g,rubber,-302,1017,176,204,160,5,2)
      for(let i=0;i<5;i++)
        block(g,crimson,-301,955+32*i,179,170,5,7,2).rotation.x=-.36
      // A narrow folded lip behind the louvres runs into the rear strut.
      block(g,red,-344,1136,174,169,13,13,4)
      block(g,red,-512,1127,11,14,35,149,6)
      block(g,brace,-105,395,171,64,34,31,3)
      block(g,brace,-260,215,167,248,269,31,7)
    }
    block(p,red,516,746,-369,18,682,16,3)
    block(p,crimson,513,566,-378,15,733,5)
    // Skin extends around each rear corner into the entry face.
    quarterReturn(g,red,s,12,s<0?528-r:edge,r,402,s<0?height-3:height-4,s<0?1137:1170,s<0?760:1162)
    if(s>0){
      // Right-hand wrap and inside pad taper towards the heel opening.
      loft(p,red,[[239,391,509,-339,175,13,65,12,33],
        [257,386,520,-348,184,18,83,15,36],
        [397,386,520,-348,184,18,83,15,36],
        [413,386,513,-348,178,17,79,12,36],
        [806,386,513,-348,178,17,79,12,36],
        [838,398,511,-345,176,20,86,14,27]])
      loft(p,pad,[[764,400,492,-294,139,14,68,14,16],
        [774,387,506,-303,159,21,80,20,25],
        [800,382,514,-312,177,25,89,25,28],
        [942,382,514,-312,177,25,89,25,28],
        [1105,394,514,-312,177,25,89,25,30],
        [1151,400,511,-309,172,25,82,23,29],
        [1172,406,503,-303,157,23,71,23,29],
        [1192,415,496,-293,108,23,53,25,29],
        [1208,425,488,-274,50,25,38,22,30],
        [1215,443,474,-259,16,14,15,13,13]])
      const m=decal(g,logo(),.5283,.831,-.025,.542,.061,pi/2)
      m.rotateZ(pi/2)
    }
  }
  standingFloor(g)
}
function gates(g) {
  for(let side of both){
    const p=group(g);p.scale.x=side
    // The battery case shows through the arch. The dark lower
    // retainer captures the sliding pack between keyed end returns.
    block(p,brace,495,580,-645,10,768,525,4)
    block(p,graphite,501,810,-646,3,91,458,1)
    for(const z of [-851,-432]){
      bolt(p,502,807,z,'x',9)
      block(p,graphite,503,557,z,4,307,13,2)
    }
    // Flat neutral pack finish, small voltage and capacity label.
    decal(g,pack,side*.503,side<0 ? .695 : .675,-.645,.27,.089,side*pi/2)
    const upper=new T.Shape()
    upper.moveTo(-926,404);upper.lineTo(-926,1039)
    upper.quadraticCurveTo(-862,1103,-712,1103)
    upper.lineTo(-565,1103);upper.quadraticCurveTo(-460,1103,-410,1113)
    upper.lineTo(-378,1119);upper.lineTo(-378,404)
    upper.lineTo(-397,404);upper.lineTo(-397,884)
    upper.quadraticCurveTo(-397,942,-448,944)
    upper.quadraticCurveTo(-664,965,-840,944)
    upper.quadraticCurveTo(-894,942,-894,886)
    upper.lineTo(-894,404);upper.closePath()
    sheet(p,red,upper,528,21,2)
    for(const z of [-905,-386]){
      block(p,crimson,514,636,z,13,557,19,4)
      block(p,graphite,509,287,z,23,214,27,4)
      bolt(p,521,236,z,'x',8)
      bolt(p,521,318,z,'x',8)
    }
    block(p,brace,513,918,-647,23,42,489,5)
    const stop=path(-923,92,542,308,6)
    const slot=new T.Shape()
    slot.moveTo(-813,329);slot.lineTo(-780,358);slot.lineTo(-506,358)
    slot.lineTo(-475,329);slot.closePath()
    stop.holes.push(slot)
    sheet(p,graphite,stop,529,18,1.8)
    block(p,rubber,509,340,-646,7,66,396,4)
    block(p,amber,518,344,-646,6,22,281,2)
    for(const z of [-804,-488])block(p,crimson,515,344,z,5,24,17,2)
    // Lower toe is relieved off the floor.
    block(p,brace,509,102,-651,23,56,540,6)
    block(p,brace,500,227,-643,19,30,512,3)
    for(const z of [-873,-421])bolt(p,529,124,z,'x',8)
  }
  // Insulating cover above the 18 cells. The separate painted
  // console cap seats on the low pad at 1.103 m.
  block(g,brace,0,1024,-646,1013,15,514,6)
  block(g,graphite,0,1039,-646,1012,24,522,6)
  block(g,graphite,0,1072,-791,1013,62,240,7)
  for(const s of both){
    const p=group(g);p.scale.x=s
    block(p,red,511,1061,-670,14,68,432,6)
  }
}
function driveCowl(g){
  // Main forward fairing, with two actual openings for the full stroke
  // of the tilt jacks. A curved wheel arch follows each front tyre.
  const front=path(-481,429,962,383,15)
  for(let i of both)front.holes.push(path(i*373-66,437,132,260,20))
  for(let j=0;j<8;j++)front.holes.push(path(-265,500+j*29,530,16,7))
  sheet(g,red,front,-1279,10,1.8,'z')
  for(let s of both){
    const p=group(g);p.scale.x=s
    // The slotted skin wraps ahead of the battery compartment.
    const flank=new T.Shape()
    flank.moveTo(-1274,437);flank.quadraticCurveTo(-1124,398,-1124,227)
    flank.lineTo(-1124,132);flank.lineTo(-1099,78);flank.lineTo(-930,78)
    flank.lineTo(-930,1082);flank.lineTo(-1038,1042)
    flank.lineTo(-1200,1011);flank.quadraticCurveTo(-1274,999,-1274,921)
    flank.closePath()
    sheet(p,red,flank,527,16,2.3)
    const skirt=new T.Shape()
    skirt.moveTo(-1155,367);skirt.lineTo(-1132,305)
    skirt.lineTo(-1111,89);skirt.lineTo(-1100,77)
    skirt.lineTo(-928,77);skirt.lineTo(-928,399)
    skirt.lineTo(-1167,399);skirt.closePath()
    sheet(p,graphite,skirt,528,7,1.6)
    block(p,crimson,511,630,-925,24,787,16,5)
    block(p,red,523,631,-932,13,791,16,6)
    block(p,brace,518,397,-940,13,221,6,2)
    block(p,amber,525,423,-953,12,145,26,3)
    for(const y of [189,629,940])bolt(p,527,y,-984,'x',6)
    // Vertical corner return comes up above the wheel arch only.
    loft(p,red,[
      [438,455,522,-1271,-1242,19,5,5,4],[448,442,526,-1278,-1239,26,5,5,7],
      [891,442,526,-1278,-1239,26,5,5,7],[934,448,521,-1274,-1233,25,4,4,7]])
    // A swept lip covers the edge of the wheel opening.
    loom(p,crimson,6,[[525,439,-1270],[525,408,-1207],[525,367,-1168],
      [525,307,-1136],[525,227,-1122],[525,148,-1122]])
    block(p,graphite,437,243,-1078,152,328,70,13)
    block(p,graphite,474,143,-994,99,134,212,9)
    block(p,brace,514,129,-1033,22,92,163,4)
    for(let i=0;i<4;i++)block(p,crimson,522,222+i*28,-1041,13,11,141,4)
    // Model ID is on the cowl, above the five pressed cooling louvres.
    decal(g,model,s*.5275,.791,-1.103,.271,.086,s*pi/2)
    decal(g,plate,s*.5275,.687,-1.103,.143,.047,s*pi/2)
  }
  // Domed top spans the two vertical traction units. Front grille and
  // return are set back from the inclined outer mast, even at +5 degrees.
  const hood=new T.Shape()
  hood.moveTo(-1274,808);hood.lineTo(-1274,917)
  hood.quadraticCurveTo(-1274,1006,-1192,1016)
  hood.lineTo(-1050,1048);hood.lineTo(-930,1088);hood.quadraticCurveTo(-910,1093,-910,1084)
  hood.lineTo(-910,1042);hood.lineTo(-1171,980)
  hood.quadraticCurveTo(-1247,968,-1247,903);hood.lineTo(-1247,808);hood.closePath()
  sheet(g,red,hood,516,1032,5)
  for(let s of both){
    const p=group(g);p.scale.x=s
    for(let j=0;j<4;j++)block(p,crimson,457-29*j,1024,-1112,9,8,157,3).rotation.x=-.084
    bolt(p,490,1031,-1036,'y',7)
    bolt(p,488,1023,-1150,'y',7)
  }
  for(let j=0;j<8;j++)block(g,brace,0,512+j*29,-1274,514,5,13,2).rotation.x=-.53
  // Right-hand acoustic grille and protective bezel.
  for(const [z,r,c] of [[-1275,50,brace],[-1279,46,rim],[-1281,43,rubber]])
    lathe(g,c,419,756,z,r,3,'z',36)
  for(let j=-3;j<=3;j++)
    block(g,graphite,419,756+j*11,-1283,2*Math.sqrt(43**2-(j*11)**2),5,3,1.5)
}
export function dockBody(parent) {
  const root=group(parent)
  root.name='4250 • chassis, battery and shoulder supports'
  labels()
  for(const [name,make,removable] of [
    ['Cradle and steering tunnel',pan,false],
    ['Offset entry, suspension mat, steering tower and right hip support',cabWalls,false],
    ['36 V • 18 cells, traction leads and roller bed',battery,false],
    ['Traction controllers and three-phase leads',drives,false],
    ['Hydraulic pump, reservoir and valve bank',hydraulics,false],
    ['Battery gates, retainer pins and insulating cover',gates,true],
    ['Vented drive cowl and wheel arches',driveCowl,true],
  ]) {
    const part=group(root)
    part.name=name
    if(removable)part.userData.servicePanel=true
    if([battery,drives,hydraulics].includes(make))part.userData.serviceUnit=true
    make(part)
    bakeTrim(part)
    for(const p of part.children.slice())if(p.isGroup&&!p.children.length)part.remove(p)
  }
  return root
}
