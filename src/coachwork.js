// ReachWorks 7500 • shell stations in millimetres. The original calibration,
// wheel centres, operator eye and load geometry live in the simulator.
import * as T from 'three'
import { group, mesh, box, roundBox, cyl, sign, decal, texture, pi, rng } from './art.js'
import { hornMount } from './horn.js'
import { operatorGuard } from './cab.js'

const coat = (color, metalness=.19, roughness=.35) => new T.MeshStandardMaterial({color,metalness,roughness})
const scarlet=coat(0xce1429), oxblood=coat(0x821225), recessed=coat(0xb01120), rim=coat(0x4a5057,.27,.45),
 frame=coat(0x26292e,.27,.45), skirt=coat(0x32343a,.27,.45), dark=coat(0x111419,.14,.58),
 iron=coat(0x22262a,.14,.58), slate=coat(0x41474f,.14,.58), pad=coat(0x282c32,.14,.58),
 alloy=coat(0x92969a,.54,.32), both=[-1,1]
const block=(g,c,x,y,z,w,h,d,r)=>r?roundBox(g,c,x/1000,y/1000,z/1000,w/1000,h/1000,d/1000,r/1000):box(g,c,x/1000,y/1000,z/1000,w/1000,h/1000,d/1000)
function capsule(x,y,w,h,r) {
 const p = new T.Path()
 p.moveTo(x+r,y);p.lineTo(x+w-r,y);p.quadraticCurveTo(x+w,y,x+w,y+r)
 p.lineTo(x+w,y+h-r);p.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
 p.lineTo(x+r,y+h);p.quadraticCurveTo(x,y+h,x,y+h-r)
 p.lineTo(x,y+r);p.quadraticCurveTo(x,y,x+r,y);return p
}
// For a side elevation the drawing axes are truck z and y. For rear
// elevations use x and y. Aluminium louvers are cut through the skins.
function panel(g,c,path,at,thick=7,b=1.3,plane='side') {
 const geo = new T.ExtrudeGeometry(path,{depth:thick-2*b,bevelSize:b,bevelThickness:b,bevelSegments:3,curveSegments:plane==='plan'?24:7,bevelEnabled:b>0})
 geo.translate(0,0,b)
 if(plane==='side') { geo.rotateY(-pi/2);geo.translate(at,0,0) }
 else if(plane==='plan') { geo.rotateX(pi/2);geo.translate(0,at,0) }
 else geo.translate(0,0,at-thick)
 geo.scale(.001,.001,.001)
 return mesh(g,geo,c,0,0,0)
}
function poly(points){return new T.Shape(points.map(p=>new T.Vector2(...p)))}
// Sweep asymmetric pressings through horizontal stations. Distinct corner
// radii let the rear corner flow into the flat service door and armrest.
function casting(g,c,stations) {
 const pos=[], idx=[], step=10, n=4*(step+1)
 for(const [k,[y,l,r,f,a,rf,ra,ri,rl]] of stations.entries()){
  for (const [j,[x,z,rr]] of [[r-rf,f+rf,rf],[r-ra,a-ra,ra],[l+ri,a-ri,ri],[l+rl,f+rl,rl]].entries()){
   for(let i=0;i<=step;i++) {
    const theta=(j-1+i/step)*pi/2
    pos.push((x+rr*Math.cos(theta))*.001,y*.001,(z+rr*Math.sin(theta))*.001)
   }
  }
  if(k) for(let j=0;j<n;j++){
   const a=(k-1)*n+j,b=(k-1)*n+(j+1)%n
   idx.push(a,a+n,b,b,a+n,b+n)
  }
 }
 const back=pos.length/3-n
 for(let j=1;j<n-1;j++)idx.push(0,j,j+1,back,back+j+1,back+j)
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geo.setIndex(idx);geo.computeVertexNormals()
 return mesh(g,geo,c,0,0,0)
}
function fast(g,x,y,z,r=7,side=true){
 const setback=side?x:z
 for (const [i,[radius,depth,col,sides]] of [[r,1.8,dark,18],[r*.72,2,rim,14],[r*.38,1,dark,6]].entries()){
  const geo=new T.CylinderGeometry(radius*.001,radius*.001,depth*.001,sides)
  if(side) geo.rotateZ(pi/2)
  else geo.rotateX(pi/2)
  const f=(setback+i*.9)*.001
  mesh(g,geo,col,side?f:x*.001,y*.001,side?z*.001:f)
 }
}
let logoMat
export function logo() {
 if (logoMat) return logoMat
 const map=texture(1152,132,(p,w,h)=>{
  p.save();p.translate(5,0);p.transform(1,0,-.155,1,19,0)
  p.fillStyle='#f7f7f2'
  // Two tines and a rising diagonal form the W stamp.
  p.beginPath()
  for(const [x,y] of [[3,13],[36,13],[36,72],[73,13],[110,13],[50,114],[3,114]])p.lineTo(x,y)
  p.fill();p.beginPath()
  for(const [x,y] of [[67,114],[126,13],[159,13],[100,114]])p.lineTo(x,y)
  p.fill()
  p.font='900 127px Arial';p.textBaseline='alphabetic'
  const name='REACHWORKS',a=951/p.measureText(name).width
  p.translate(175,0);p.scale(a,1);p.lineWidth=3;p.strokeStyle=p.fillStyle
  p.strokeText(name,0,110);p.fillText(name,0,110)
  p.restore()
 })
 return logoMat=new T.MeshStandardMaterial({map,alphaTest:.43,roughness:.5,polygonOffset:true,polygonOffsetFactor:-1})
}
let serialMat
function serial(){
 if(serialMat)return serialMat
 return serialMat=new T.MeshStandardMaterial({map:texture(540,212,(p,w,h)=>{
  p.fillStyle='#26292c';p.fillRect(0,0,w,h)
  p.fillStyle='#eca031';p.fillRect(0,0,w,47)
  p.fillStyle='#131619';p.font='900 34px Arial';p.fillText('▲  POWER DISCONNECT',11,35)
  p.fillStyle='#f3f3ef';p.font='bold 28px Arial';p.fillText('REACHWORKS    7500-R45TT',11,85)
  p.fillStyle='#bdc3c6';p.font='25px Arial';p.fillText('36 V    •    ELECTRIC    •    AC',11,121)
  p.fillStyle='#dde5e5';p.fillRect(12,142,360,56)
  p.fillStyle='#16191c'
  for(let x=20;x<358;x+=6+Math.round(4*Math.sin(x)))p.fillRect(x,146,1+Math.abs(Math.sin(x))*3,46)
  p.fillStyle='#f9f7e8';p.font='bold 23px monospace';p.fillText('RW  7500',396,177)
 })})
}
function battery(g){
 // A through-opening for transverse battery withdrawal. The two
 // bulkheads have replaceable wear strips facing the roller bed.
 block(g,recessed,0,590,-580,1028,740,31,6)
 block(g,recessed,0,590,-168,1022,740,36,6)
 // Keep the right side of the crossmember behind the vertical disconnect.
 // The top pad still ends at 1191 mm, with room below its rolled corner.
 block(g,frame,-12,995,-388,1015,207,461,11)
 block(g,dark,0,341,-151,640,24,44,6)
 block(g,slate,0,1088,-401,1016,206,491,71)
 block(g,pad,0,966,-145,652,199,105,36)
 lowerCab(g)
 for (const side of both){
  const p=group(g);p.scale.x=side
  // Four sections roll around the leading edge. Three stiffening beads
  // return onto the side skin just above the baseleg shoulder.
  casting(p,scarlet,[
    [296,390,531,-688,-567,69,7,10,20],[304,390,536,-690,-567,71,7,10,20],
    [350,390,536,-690,-567,71,7,10,20],[940,390,536,-675,-567,66,7,10,20],
    [1089,390,535,-660,-567,63,7,10,20],[1140,390,533,-637,-567,53,8,11,20],
    [1155,397,524,-622,-568,39,9,12,19]])
  for(let y of [314,339,364])casting(p,recessed,[
   [y-6,412,535,-690,-590,70,4,7,10],[y-3,412,540,-695,-590,74,5,7,10],
   [y,412,541,-696,-590,75,5,7,10],[y+5,412,535,-690,-590,70,4,7,10]])
  const surround=new T.Shape(), lip=side>0?888:889
  surround.moveTo(-587,302);surround.lineTo(-587,1153)
  surround.bezierCurveTo(-471,1165,-264,1155,-117,1134)
  surround.lineTo(-117,302);surround.lineTo(-185,302);surround.lineTo(-185,832)
  surround.quadraticCurveTo(-185,lip,-236,lip);surround.lineTo(-548,lip)
  surround.quadraticCurveTo(-566,lip,-566,872);surround.lineTo(-566,302);surround.closePath()
  if(side>0){
   // One continuous 2 mm outer skin hides the socket. Its inner return
   // folds up on either side of the plug, leaving the bottom accessible.
   panel(p,scarlet,surround,536,2,.55)
   const channel=poly([[-568,891],[-552,891],[-552,1020],[-460,1020],
     [-460,891],[-187,891],[-187,1086],[-568,1086]])
   panel(p,frame,channel,534,41,1.2)
  }else panel(p,scarlet,surround,536,13,2.2)
  block(p,dark,528,743,-112,11,764,12,3)
  block(p,slate,492,1151,-355,69,32,446,15)
  decal(g,logo(),side*.537,.665,-.151,.433,.049,side*pi/2).rotateZ(pi/2)
  decal(g,sign('7500',null,'#f9f9f5',2.54,'900'),side*.537,.998,-.488,.132,.055,side*pi/2)
  decal(g,sign('AC   /   36 V',null,'#fff7f5',5.5,'700'),side*.537,.958,-.489,.116,.022,side*pi/2)
  decal(g,serial(),side*.537,.924,-.349,.111,.043,side*pi/2)
 }
}
// Operator-facing skins. The capacity decal sits directly on the red
// pressing below the single bolster. Keep that land open, including when
// the nearest wheel is turned through its full articulation.
function lowerCab(g) {
 const bulk=group(g)
 bulk.name='7500 • lower bulkhead and heel guards'
 for(const x of [-151,151]){
   fast(bulk,x,365,-139,8,false)
   cyl(bulk,alloy,x*.001,.365,-.136,.005,.002,'z','metal')
 }
 // Fitted vinyl grain on the one-piece roll. Use a local normal map to
 // keep the texture on all sides as the viewing angle changes.
 const n=128, rand=rng(703), grain=new Uint8Array(n*n*4)
 for(let i=0;i<n*n;i++){
   const a=rand()*2*pi, r=rand()**2*.48
   grain.set([128+127*r*Math.cos(a),128+127*r*Math.sin(a),128+127*Math.sqrt(1-r*r),255],4*i)
 }
 const bump=new T.DataTexture(grain,n,n)
 bump.wrapS=bump.wrapT=T.RepeatWrapping
 bump.magFilter=T.LinearFilter
 bump.generateMipmaps=true
 bump.minFilter=T.LinearMipmapLinearFilter
 bump.needsUpdate=true
 const vinyl=new T.MeshStandardMaterial({color:0x323338,roughness:.68,normalMap:bump})
 const outline=new T.Shape()
 outline.moveTo(-164,925)
 outline.quadraticCurveTo(-164,934,-149,934)
 outline.lineTo(149,934)
 outline.quadraticCurveTo(164,934,164,921)
 outline.lineTo(164,734)
 outline.bezierCurveTo(164,701,139,688,0,686)
 outline.bezierCurveTo(-139,688,-164,701,-164,734)
 outline.closePath()
 const padGeo=new T.ExtrudeGeometry(outline,{
   bevelThickness:26,bevelSize:26,bevelSegments:8,curveSegments:12,depth:39
 })
 const uv=padGeo.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/78,uv.getY(i)/78)
 padGeo.scale(.001,.001,.001)
 mesh(bulk,padGeo,vinyl,0,0,-.113).name='Textured knee bolster'
 // Thin lower skin beside the wheel sweep. The upper return crosses
 // the 443 mm wheel-well roof only after rising above it.
 casting(bulk,iron,[
   [310,-209,-201,-135,190,3,3,3,3],[329,-209,-200,-136,196,4,4,4,4],
   [349,-210,-200,-136,198,4,5,4,4],[390,-213,-200,-136,198,5,7,5,4],
   [424,-225,-201,-136,198,8,13,9,7],[444,-230,-204,-136,197,10,15,10,9],
   [452,-310,-206,-136,197,19,24,18,12],[468,-330,-218,-136,195,18,24,18,12],
   [483,-330,-244,-136,191,20,27,20,12],[497,-330,-257,-136,190,20,29,20,12],
   [521,-330,-265,-136,188,20,27,20,12]])
 block(bulk,iron,-245,378,191,77,136,12,5)
 block(bulk,dark,-204,341,22,12,11,314,4)
 // On the caster side the grille is perforated. Each slot opens onto
 // a black return with its own inset blade rather than a painted stripe.
 block(bulk,iron,228,365,34,11,70,344,5)
 block(bulk,iron,269,488,34,93,203,344,10)
 block(bulk,dark,231,487,21,13,215,279,5)
 const grille=new T.Shape()
 grille.moveTo(-131,345)
 grille.lineTo(174,345)
 grille.quadraticCurveTo(196,345,196,370)
 grille.lineTo(196,552)
 grille.quadraticCurveTo(196,600,167,600)
 grille.lineTo(-113,600)
 grille.quadraticCurveTo(-131,600,-131,585)
 grille.closePath()
 for(let i=0;i<7;i++)for(const z of [-108,27]){
   const y=402+i*25
   grille.holes.push(capsule(z,y,119,14,6))
   block(bulk,pad,224.5,y+10,z+59.5,2.8,9,110,1.3).rotation.z=.45
 }
 panel(bulk,skirt,grille,223,7,1.2)
 for(const z of [-113,168])for(const y of [373,579]){
   cyl(bulk,dark,.215,y*.001,z*.001,.0065,.002,'x')
   mesh(bulk,new T.CylinderGeometry(.0045,.0045,.002,6),rim,.2135,y*.001,z*.001).rotation.z=pi/2
 }
 // Recessed entry beam channels face one another. Leave the entire
 // threshold unobstructed between the two columns.
 for(const side of both){
   const x=side<0?-268:235
   block(bulk,pad,x+side*18,499,233,39,320,64,12)
   block(bulk,dark,x,501,245,9,270,29,4)
   block(bulk,alloy,x-side*4,501,245,4,264,21,1.7)
   block(bulk,iron,x-side*6,501,245,2,229,15,.9)
   for(const y of [391,611]){
     cyl(bulk,alloy,(x-side*7)*.001,y*.001,.245,.0035,.0018,'x','metal')
     cyl(bulk,dark,(x-side*8)*.001,y*.001,.245,.0015,.0005,'x')
   }
   for(const y of [420,493,566]){
     cyl(bulk,dark,(x-side*7)*.001,y*.001,.245,.006,.002,'x')
     cyl(bulk,0x351b23,(x-side*8)*.001,y*.001,.245,.004,.001,'x')
   }
 }
}
function shell(g,drive) {
 // Tapered radius rear pillar. The outer skin rolls continuously onto the
 // aft face, with shadow lines between the shell, boot and dashboard.
 const a=drive?285:251, top=drive?1097:1130
 if(drive) casting(g,skirt,[
  [346,285,521,122,314,8,140,46,12],[354,284,526,122,319,8,145,46,12],
  [388,284,526,122,319,8,145,46,12],[395,289,518,122,314,8,139,41,12]])
 const profiles=[
 [drive?386:352,a+6,518,-103,305,12,142,47,22],
 [drive?391:358,a+1,527,-108,316,12,147,49,21],
 [drive?395:370,a,529,-108,318,12,148,50,21],
 [399,a,529,-108,318,12,148,50,21],
 [top-147,a,529,-108,318,12,148,50,21],
 [top-54,a+2,529,-108,317,12,147,47,21],
 [top-16,a+10,528,-108,304,12,139,49,21],
 [top-4,a+18,524,-106,290,12,131,47,21],
 [top,a+25,515,-101,273,12,120,40,22]]
 casting(g,scarlet,profiles)
 // A milled cap along the seam and two pressed banks of narrow vents.
 const skin=new T.Shape()
 skin.moveTo(-107,361);skin.lineTo(115,361);skin.lineTo(115,top-9)
 skin.bezierCurveTo(70,top+3,-44,top+15,-107,1131);skin.closePath()
 const n=drive?6:4
 for(let i=0;i<n;i++)skin.holes.push(capsule(-61,top-103-i*27,107,12,4))
 panel(g,scarlet,skin,537,10,1.7)
 block(g,dark,530,top-100-(n-1)*13.5,-9,3,n*27+7,128,1)
 const vents=drive?7:4, ventBase=drive?454:top-230
 // A curved return begins above the sill. Blend the cheek bevel into the
 // console instead of leaving an exposed sheet corner at the top.
 const band=new T.Shape()
 band.moveTo(293,363);band.lineTo(380,363);band.lineTo(380,top-81);band.quadraticCurveTo(380,top-60,355,top-60);band.lineTo(324,top-60)
 band.quadraticCurveTo(294,top-60,293,top-98);band.closePath()
 panel(g,scarlet,band,323,8,1.2,'rear')
 // Vent pockets follow the changing normal around the corner.
 const bank=group(g,0,0,0)
 for(let i=0;i<vents;i++) {
  const y=ventBase+27*i
  const points=[],indices=[]
  for(let j=0;j<=24;j++){
   const u=j/24, theta=.48+.899*u, edge=(j===0||j===24)?1.8:0
   for(const [dh,radius] of [[-2,149],[edge,149.65],[12-edge,149.65],[14,149]]) {
    points.push((381+Math.cos(theta)*radius)*.001,(y+dh)*.001,(170+Math.sin(theta)*radius)*.001)
   }
   if(j)for(let k=0;k<3;k++){const b=(j-1)*4+k;indices.push(b,b+1,b+4,b+1,b+5,b+4)}
  }
  const sh=new T.BufferGeometry()
  sh.setAttribute('position',new T.Float32BufferAttribute(points,3));sh.setIndex(indices);sh.computeVertexNormals()
  mesh(bank,sh,dark,0,0,0)
 }
 fast(g,324,drive?824:695,323,8,false)
 // Inner black trim has an undercut for the standing operator.
 casting(g,pad,[
 [drive?386:358,a,418,-107,258,30,55,20,19],[389,a-17,412,-105,276,30,57,36,26],
 [top-118,a-19,415,-105,276,30,58,36,26],[top-30,a-37,438,-106,290,30,74,45,26],
 [top+5,a-37,448,-111,281,30,76,47,26]])
 if(drive) {
  casting(g,slate,[
  [913,254,495,-209,185,38,57,42,38],[964,190,510,-248,193,53,77,61,44],
  [1053,172,523,-268,183,51,86,70,57],[1119,162,521,-269,161,52,87,72,52],
  [1169,160,510,-245,136,54,99,63,48],[1190,176,483,-213,107,47,84,54,43]])
 }else{
  casting(g,slate,[
  [1005,226,485,-154,278,25,73,44,31],[1077,210,520,-196,306,25,100,49,38],
  [1132,204,531,-165,319,34,109,55,35],[1168,219,515,-145,312,37,102,56,42],
  [1181,240,494,-135,296,47,92,45,43]])
 }
}
// The apron is a perimeter member. Two actual openings in the bottom
// pan expose the steering hubs and let the wheels swivel inside the skirt.
function apron(g) {
 const plate=new T.Shape()
 plate.moveTo(-541,-686);plate.lineTo(541,-686);plate.lineTo(541,141)
 plate.quadraticCurveTo(541,323,362,323);plate.lineTo(-362,323)
 plate.quadraticCurveTo(-541,323,-541,141);plate.closePath()
 for(const s of both){
  const hole=new T.Path()
  hole.absarc(s*347,0,189,0,Math.PI*2,true)
  plate.holes.push(hole)
 }
 // Use a shallow bottom plate and split the upper casting at the bay.
 panel(g,frame,plate,170,20,1.25,'plan')
 // Keep both ends of the apron open between the two castings.
 // Even a thin web across an end would cover the adjusting screw.
 const bridge=new T.Shape()
 bridge.moveTo(-541,-194);bridge.lineTo(541,-194);bridge.lineTo(541,141)
 bridge.quadraticCurveTo(541,323,362,323);bridge.lineTo(-362,323)
 bridge.quadraticCurveTo(-541,323,-541,141);bridge.closePath()
 bridge.holes=plate.holes
 panel(g,frame,bridge,291,121,1.25,'plan')
 // Pressed inspection cover between the two wheel wells.
 block(g,dark,0,149,70,265,6,326,20)
 block(g,skirt,0,145,70,253,6,313,19)
 for(const x of [-104,104]) for(const z of [-62,201]){
   cyl(g,iron,.001*x,.141,z*.001,.012,.003)
   mesh(g,new T.CylinderGeometry(.008,.008,.004,6),rim,.001*x,.138,z*.001)
 }
 for(let x of [-65,0,65])block(g,frame,x,142,75,19,6,187,3)
 for(const s of both) for(const z of [-430,-244,238]){
   const x=s*(z>0?.398:.463)
   cyl(g,dark,x,.149,z*.001,.017,.004)
   mesh(g,new T.CylinderGeometry(.011,.011,.007,6),rim,x,.144,z*.001)
   cyl(g,iron,x,.140,z*.001,.005,.002)
 }
 for(const s of both)block(g,skirt,322*s,149,-211,216,7,13,3)

 // Wheel well roofs back the drive bearing flange and caster carrier.
 for(const s of both){
  const h=s<0?385:325
  cyl(g,iron,.347*s,h*.001+.010,0,.118,.02)
  cyl(g,skirt,.347*s,h*.001+.025,0,.114,.029)
  block(g,pad,s*372,h+37,0,258,42,365,20)
  if(s<0){
    block(g,skirt,-496,375,0,68,51,346,7)
    block(g,iron,-276,358,177,130,105,15,6)
  } else block(g,iron,271,347,185,68,42,185,7)
  block(g,skirt,s*386,h+1,-151,246,67,66,10)
  block(g,frame,s*407,h+4,153,211,63,56,11)
  block(g,frame,s*523,h-26,0,24,74,353,9)
 }
 block(g,frame,0,183,-622,1052,237,113,20)
 block(g,iron,0,155,-621,993,199,92,14)
 for(let i=-2;i<=2;i++)block(g,skirt,181*i,54,-589,41,9,128,3)
 const step=poly([[-357,280],[357,280],[355,247],[324,188],[277,156],[-277,156],[-324,188],[-355,247]])
 panel(g,skirt,step,338,76,5,'rear')
 block(g,dark,0,293,300,588,13,70,4)
 for(let k of both)block(g,iron,k*194,289,319,150,16,24,5)
 for(const s of both){
  const m=group(g);m.scale.x=s
  const side=new T.Shape()
  side.moveTo(-664,65);side.lineTo(-211,65);side.lineTo(-155,185)
  side.lineTo(160,185);side.lineTo(160,353);side.lineTo(-112,354)
  side.lineTo(-112,363);side.lineTo(-181,362);side.lineTo(-181,163)
  side.lineTo(-569,163);side.lineTo(-569,297);side.lineTo(-664,297);side.closePath()
  panel(m,skirt,side,546,14,2.3)
  block(m,frame,536,113,-381,23,94,343,7)
  block(m,iron,540,162,-387,4,4,325,1)
  fast(m,546,201,-593,8);fast(m,546,201,-166,8)
  block(m,dark,539,359,4,6,6,213,2)
  // Wrap the sill behind the rear tyre, tapering into the step.
  casting(m,skirt,[
   [166,295,498,196,321,18,101,25,15],[183,284,516,192,330,16,111,32,16],
   [204,279,524,192,333,15,117,32,16],[343,279,524,192,333,15,117,32,16],
   [354,286,522,190,328,15,116,32,16]])
  block(m,skirt,381,325,243,208,66,118,25)
  const lip=new T.Shape()
  lip.moveTo(546,148);lip.quadraticCurveTo(546,327,391,331)
  lip.lineTo(391,294);lip.quadraticCurveTo(507,290,507,148);lip.closePath()
  panel(m,skirt,lip,350,163,2,'plan')
  fast(m,321,303,333,6,false)
  // Tapered upright covers the corner of the pack adjacent to the mast.
  block(m,frame,473,200,-660,146,189,85,12)
 }
 // The black sweep at the centre of the opening follows the kick plate.
 decal(g,logo(),0,.221,.339,.338,.039)
}
function fittings(g) {
 const {x,y,z}=hornMount
 block(g,iron,464,885,-709,135,140,147,23)
 for(const [r,d,dz,c] of [[62,46,12,frame],[56,5,-12,rim],[51,4,-16,dark]])cyl(g,c,x,y,z+dz*.001,r*.001,d*.001,'z')
 for(let j=-3;j<=3;j++)block(g,slate,x*1000,890+j*13,-801,2*Math.sqrt(51**2-(j*13)**2),5,5,2)
 operatorGuard(g)
 // Beaded safety beacon, elastomer isolator and bronze mounting bracket.
 const beacon=group(g,.448,2.352,.173)
 block(beacon,frame,0,7,0,138,26,178,10)
 for(const [r,h,y,c] of [[69,21,29,iron],[66,14,46,skirt],[58,12,57,iron],[55,91,106,0xff951b],[56,6,155,iron],[50,7,161,skirt]]){
  const geo=new T.CylinderGeometry(.001*r,.001*r,.001*h,40)
  mesh(beacon,geo,c,0,y*.001,0,c===0xff951b?'lit':'')
 }
 for(let i=0;i<8;i++)cyl(beacon,0xffbc42,0,.071+.0105*i,0,.056,.003,'y','lit')
 for(const s of both){
  decal(g,logo(),s*.523,2.310,-.202,.51,.058,s*pi/2)
  fast(g,s*522,2273,-609,9)
 }
 decal(g,logo(),0,2.282,.3385,.448,.051)
}
export function powerUnit(g){
 g.name='7500 • battery, operator bay and overhead guard'
 apron(g)
 battery(g)
 for(const s of both){const p=group(g);p.scale.x=s;shell(p,s<0)}
 fittings(g)
}
