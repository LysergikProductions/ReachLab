// 7500 universal stance. Sections are in millimetres in the chassis frame.
// +Z is toward the step, X increases from the spinner to the hand control.
import * as T from 'three'
import { group, mesh, roundBox, cyl, texture, decal, pi, rng } from './art.js'
import { bakeTrim } from './trim.js'
import { homeKnob } from './tiller.js'

const coal=0x272b31, seam=0x16191e, rubber=0x20242a, zinc=0x999fa4, steel=0x61666b
const resin=(color,roughness=.52,metalness=.09)=>new T.MeshStandardMaterial({color,roughness,metalness})
const grey=resin(0x555a60), hood=resin(0x464c53), lip=resin(0x64696f),
  vinyl=resin(0x36393e,.73), satin=resin(0x171a1e,.34), metal=resin(0xb0b2b1,.31,.62),
  paint=resin(0xcb1228,.38,.23), red=resin(0xe22a30,.36)
const at=(g,name,x=0,y=0,z=0)=>Object.assign(group(g,x/1000,y/1000,z/1000),{name})
const block=(g,c,x,y,z,w,h,d,r=3)=>roundBox(g,c,x/1000,y/1000,z/1000,w/1000,h/1000,d/1000,r/1000)
function turn(g,c,x,y,z,profile,n=64){
  const geo=new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r/1000,h/1000)),n)
  return mesh(g,geo,c,x/1000,y/1000,z/1000)
}
function trace(g,c,pts,r,closed=false,n=40){
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p).multiplyScalar(.001)),closed)
  return mesh(g,new T.TubeGeometry(path,n,r/1000,10,closed),c,0,0,0)
}
function outline(pts){
  const s=new T.Shape()
  s.moveTo(...pts[0])
  for(const p of pts.slice(1)){
    if(p.length===2)s.lineTo(...p)
    else if(p.length===4)s.quadraticCurveTo(...p)
    else s.bezierCurveTo(...p)
  }
  return s.closePath()
}
// Plan mouldings take a true machined recess, not a printed dark rectangle.
function slab(g,c,shape,lo,hi,r,plan=true){
  const geo=new T.ExtrudeGeometry(shape,{depth:hi-lo-2*r,bevelEnabled:r>0,
    bevelSize:r,bevelThickness:r,bevelSegments:5,curveSegments:16})
  if(plan)geo.rotateX(pi/2)
  geo.scale(.001,.001,.001)
  return mesh(g,geo,c,0,plan?(hi-r)/1000:0,plan?0:(lo+r)/1000)
}
function screw(g,x,y,z,r=4){
  turn(g,coal,x,y,z,[[0,-1],[r+1,-1],[r+1,.2],[0,.2]],20)
  turn(g,metal,x,y,z,[[r,0],[r,.65],[r-.6,1.3],[0,1.3]],20)
  cyl(g,seam,x*.001,(y+1.38)*.001,z*.001,r*.00047,.00024)
  for(const a of [.34,.34+pi/2])block(g,coal,x,y+1.52,z,r*1.4,.21,.75,.1).rotation.y=a
}
function print(draw,w=768,h=240,solid=false){
  return new T.MeshStandardMaterial({map:texture(w,h,draw),roughness:.56,
    transparent:!solid,depthWrite:solid,polygonOffset:true,polygonOffsetFactor:-1})
}
function splinedCover(g,c,sections){
  // Nested transverse profiles with changing shoulder and crown radii.
  // The section rolls from the right lip to the left, then round the underside.
  const v=[],idx=[],sides=56
  const pow=k=>Math.sign(k)*Math.pow(Math.abs(k),.51)
  for(const [i,[z,x,w,b,t]] of sections.entries()){
    for(let j=0;j<sides;j++){
      const a=j*2*pi/sides
      v.push((x+w*pow(Math.cos(a)))*.001,((t+b)+(t-b)*pow(Math.sin(a)))*.0005,z*.001)
      if(i){
        const m=(i-1)*sides+j,n=(i-1)*sides+(j+1)%sides
        idx.push(m,n,m+sides,n,n+sides,m+sides)
      }
    }
  }
  const end=(sections.length-1)*sides
  for(let k=1;k<sides-1;k++)idx.push(0,k+1,k,end,end+k,end+k+1)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geo.setIndex(idx);geo.computeVertexNormals()
  mesh(g,geo,c,0,0,0)
}
function dashboard(base){
  const g=at(base,'Crowned dashboard • ignition and badge reader',8,0,0)
  splinedCover(g,hood,[
    [-567,0,146,1143,1219],[-517,0,184,1110,1294],[-475,0,195,1082,1318],
    [-414,0,202,1041,1321],[-324,0,208,1035,1291],[-203,0,215,1020,1248],
    [-129,0,217,1003,1229],[-88,0,215,987,1210],[-68,0,208,985,1190],
    [-59,0,195,987,1166],[-56,0,176,992,1132],[-55,0,146,1027,1099]])
  // The curved pad closes the deck above the separate red lower bulkhead.
  splinedCover(g,vinyl,[
    [-152,0,186,982,1192],[-122,0,206,966,1221],[-87,0,211,944,1215],
    [-62,0,207,933,1201],[-41,0,198,927,1171],[-29,0,181,928,1136],
    [-24,0,153,934,1074],[-21,0,113,957,1013]])
  trace(g,seam,[[-206,1157,-65],[-185,1195,-68],[-120,1215,-82],[0,1224,-88],
    [120,1215,-82],[185,1195,-68],[206,1157,-65]],1.55)
  const top=at(g,'Recessed centre panel and pen pocket',0,1297,-302)
  top.rotation.x=-1.183
  // Local Y runs up the incline and local Z is normal to the face.
  const brow=outline([[-190,-144],[-190,91],[-189,151,-152,164],
    [-88,182,92,182,152,164],[186,155,190,96],[190,-144],
    [161,-151,125,-148],[0,-127,-125,-148],[-160,-151,-190,-144]])
  const panel=outline([[-152,-72],[-151,-5],[-151,33,-128,38],
    [-52,56,47,56,128,38],[151,34,151,7],[152,-72],[63,-54,-63,-54,-152,-72]])
  const slot=outline([[-120,109],[-109,114],[-101,119,99,119,109,114],[120,109],
    [123,106,119,96],[115,89,104,89],[-92,89],[-122,89,-120,109]])
  brow.holes.push(panel,slot)
  slab(top,grey,brow,-56,10,6,false)
  slab(top,coal,slot,-24,-6,2,false)
  trace(top,seam,[[-109,101,-5],[-91,98,-6],[0,98,-6],[93,98,-6],[111,101,-5]],2)
  slab(top,seam,panel,-30,1,3,false)
  const insert=outline([[-143,-63],[-143,9],[-143,25,-126,30],
    [-44,47,44,47,126,30],[143,27,143,10],[143,-63],[0,-40,-143,-63]])
  slab(top,vinyl,insert,.3,3.5,1.4,false)
  const mask=outline([[-136,-28],[-136,6],[-136,20,-120,23],
    [-30,40,60,39,120,23],[133,20,135,7],[136,-49],[89,-45],
    [67,-44,55,-30],[44,-19,18,-19],[-75,-19,-136,-28]])
  slab(top,seam,mask,3,4.7,.7,false)
  const face=outline([[-134,-26],[-134,6],[-134,18,-120,21],
    [-30,38,60,37,120,21],[131,18,133,7],[134,-47],[89,-43],
    [67,-42,55,-28],[44,-17,18,-17],[-75,-17,-134,-26]])
  slab(top,hood,face,4.4,5.5,.5,false)
  const key=at(top,'Recessed round power key',89,-7,5.45)
  key.rotation.x=pi/2
  turn(key,seam,0,0,0,[[0,-1],[29,-1],[28,1.6],[25,2],[0,2]])
  turn(key,resin(0x979b9e),0,0,0,[[25,1],[25,2.6],[24,3.8],[11,3.8],[10,2],[0,2]])
  turn(key,coal,0,0,0,[[10,1],[10,3.6],[0,3.6]],40)
  turn(key,resin(0xa3a6ab),0,0,0,[[9,3],[8.8,4],[0,4]],40)
  const reader=print(c=>{
    c.fillStyle='#e3e5e4';c.font='italic 900 48px Arial';c.fillText('REACHWORKS',4,207,308)
    c.strokeStyle='#181d21';c.lineWidth=5;c.strokeRect(79,18,85,86)
    c.save();c.translate(121,60);c.rotate(-.16)
    c.lineWidth=4;c.strokeStyle='#bac1c3';c.strokeRect(-24,-11,39,26)
    c.fillStyle='#c5c9c9';c.fillRect(-16,-18,39,26);c.restore()
  },344,224)
  decal(top,reader,-.063,-.015,.00585,.096,.064)
  return g
}
function workspace(g){
  const plan=outline([[-511,-490],[-511,-538,-470,-547],[-345,-574,-155,-556],
    [230,-557],[440,-553,491,-511,514,-411],[518,-209],[516,-133,496,-99],
    [453,-79],[445,-141,390,-180,323,-164],[276,-157,249,-112,251,-48],
    [202,-52],[192,-128,107,-141],[0,-119],[-186,-99],[-209,-178,-269,-194],
    [-389,-217,-473,-187,-483,-99],[-514,-94]])
  slab(g,hood,plan,1134,1235,12)
  const lipPlan=outline([[-511,-490],[-510,-524,-483,-540],[-442,-559,-287,-561],
    [289,-562],[471,-559,503,-509,516,-419],[518,-131],[500,-122],
    [494,-360,434,-369,382,-328],[288,-227],[164,-205],[-135,-255],
    [-216,-221,-390,-229,-487,-228],[-515,-242]])
  slab(g,grey,lipPlan,1199,1264,9)
  for(const side of [-1,1]){
    const edge=side===1?[[393,1258,-555],[461,1259,-532],[498,1260,-485],
      [517,1257,-411],[521,1252,-280],[521,1230,-152],[518,1204,-106]]:
      [[-402,1255,-556],[-476,1253,-539],[-511,1257,-512],[-518,1254,-451],[-519,1241,-261],[-520,1203,-156]]
    trace(g,paint,edge,4.8)
  }
  // A metal writing surface with folded edges and a finger recess above the spinner.
  const table=at(g,'Brushed writing shelf',-328,1294,-387)
  table.rotation.x=.194
  block(table,hood,0,-45,2,305,90,307,17)
  block(table,seam,0,-1,-5,292,10,284,4)
  block(table,resin(0x969a9c,.38,.36),0,5,-5,288,4.5,283,2)
  for(const x of [-141.8,141.8]) block(table,metal,x,8,-4,3.6,8,280,1.5)
  block(table,metal,0,8,-144,285,8,3.3,1.6)
  block(table,coal,0,-8.6,143,189,14,7,3.4)
  for(const x of [-125,125])screw(table,x,7.35,-127,3.55)
  // Transition from the top cover to the deep pocket around the grip.
  splinedCover(g,grey,[
    [-513,333,145,1158,1269],[-448,341,157,1148,1294],[-391,345,168,1141,1304],
    [-290,347,172,1144,1301],[-241,346,171,1140,1281],[-198,341,165,1134,1247],
    [-166,338,159,1129,1218],[-132,335,147,1133,1185]])
  const shoulder=outline([[168,-328],[273,-304],[332,-294,411,-245,441,-187],
    [469,-127,468,-96],[431,-123],[400,-169,362,-189,330,-194],
    [291,-199,272,-143,267,-99],[254,-37],[210,-41],[201,-179,162,-205]])
  slab(g,hood,shoulder,1135,1252,9)
  // Opaque liner under the front of the joystick well.
  block(g,coal,345,1170,-120,186,55,143,25)
  trace(g,seam,[[270,1211,-84],[291,1202,-118],[339,1202,-134],[397,1202,-119],[427,1202,-84]],2.4)
  // Narrow painted flange follows the outboard cheek, with the rounded
  // inner edge seated in the fixed housing up to the auxiliary handle.
  const rim=outline([[-117,1256],[-117,1278],[-117,1392,-90,1437,-36,1437],
    [88,1437,126,1416,172,1371],[206,1347,238,1344,259,1332],
    [258,1322],[239,1334,199,1337,166,1362],[124,1403,87,1424,-36,1424],
    [-86,1424,-109,1382,-109,1278],[-109,1256]])
  const returnLip=at(g,'Control pocket • painted return',508,0,0)
  returnLip.rotation.y=-pi/2
  slab(returnLip,paint,rim,-1.8,6.6,1.6,false)
  for(const x of [-118,113])screw(g,x,1264,-536)
}
function ignition(g){
  const lock=at(g,'Ignition barrel and spare key',260,1292,-272)
  lock.rotation.x=.245
  turn(lock,satin,0,0,0,[[0,-25],[26,-25],[26,4],[23,7],[0,7]])
  turn(lock,metal,0,0,0,[[20,7],[19,8.4],[16,9.5],[15,8],[0,8]])
  turn(lock,rubber,0,0,0,[[15,8],[15,10],[13,12],[0,12]])
  const stem=at(lock,'Turned key',0,12,0)
  stem.rotation.y=-.26
  block(stem,metal,0,2,0,4,7,15,1)
  block(stem,satin,0,13,0,11,20,31,5)
  block(stem,coal,0,16,0,12,12,28,5)
  const loop=at(stem,'Split ring',0,19,24)
  loop.rotation.set(1.21,.12,.08)
  for(const h of [0,.00145])mesh(loop,new T.TorusGeometry(.014,.00092,10,48),metal,0,0,h)
  const spare=at(stem,'Spare',0,12,42)
  spare.rotation.x=.48
  turn(spare,rubber,0,0,0,[[0,0],[8,0],[9,2],[17,14],[17,18],[0,18]],32).rotation.x=pi/2
  block(spare,satin,0,-1,7,12,15,18,5)
  const blade=outline([[-4,15],[4,15],[4,32],[3,35],[4,38],[0,43],[-4,40],
    [-2,38],[-4,36],[-2,34],[-4,33],[-2,30],[-4,28],[-4,26],[-2,24],[-4,21]])
  slab(spare,resin(0xceba82,.29,.63),blade,-1.1,1.1,.35)
  block(spare,steel,1,1.14,29,.6,.22,21,.1)
}
function disconnect(base){
  // A right-hand tractor-deck installation following the fore/aft variant.
  const stop=at(base,'Emergency disconnect • pedestal',308,1300,-426)
  turn(stop,coal,0,0,0,[[0,-13],[37,-13],[37,2],[35,6],[32,7],[0,7]])
  turn(stop,resin(0xd4a833),0,0,0,[[32,6],[32,8],[30,9],[0,9]])
  turn(stop,satin,0,0,0,[[22,8],[21,11],[18,13],[0,13]])
  bakeTrim(stop)
  const cap=at(stop,'Power disconnect • pushbutton')
  turn(cap,resin(0x891c26),0,0,0,[[0,0],[12.5,0],[12,25],[0,27]],48)
  turn(cap,red,0,0,0,[[0,24],[23,24],[26,25],[27.5,28],[27.5,36],[27,39],
    [25,41],[21,41.7],[11,42.3],[0,42.6]])
  mesh(cap,new T.TorusGeometry(.012,.00085,8,48),resin(0xb41d22),0,.0421,0).rotation.x=pi/2
  bakeTrim(cap)
  return {stop,stopCap:cap}
}
function steering(base){
  const ring=at(base,'Steering wheel • rolled bezel',-332,1202,8)
  // Carry the outer skin down the rounded corner above the drive unit.
  const aft=outline([[-178,-81],[-175,-173,99,-147],[167,-65,166,86],
    [165,172,131,219],[106,283,58,294],[-13,294],[-105,294,-153,215],[-182,169,-181,96]])
  slab(ring,hood,aft,-126,2,16)
  const returnCap=outline([[-178,-7],[-175,-132,102,-134],[146,-53,154,117],
    [148,205,112,247],[101,279,66,292],[-9,292],[-119,288,-162,191],[-180,159,-180,106]])
  slab(ring,grey,returnCap,-47,5.75,14)
  trace(ring,paint,[[-191,-17,63],[-191,-16,160],[-168,-15,214],[-119,-15,271],[-46,-15,305],
    [21,-15,308],[88,-15,300],[121,-15,259]],4.2)
  const platform=outline([[-175,-172],[-121,-202,-22,-209],[101,-210,154,-164],
    [174,-142,174,-57],[174,66],[170,113,147,141],[120,175,58,183],
    [-86,188],[-157,171,-177,112],[-186,77,-185,-2]])
  const hole=new T.Path()
  hole.absarc(0,0,150,0,pi*2,true)
  platform.holes.push(hole)
  slab(ring,grey,platform,-104,28,8)
  turn(ring,hood,0,0,0,[[146,-45],[146,18],[145,23],[141,25],[136,21],[132,16],
    [130,10],[130,-4],[0,-4]],80)
  turn(ring,seam,0,0,0,[[133,4],[133,17],[132,20],[130,21],[128,21],[127,19],[127,7],[0,7]],80)
  trace(ring,coal,[[0,28.5,147],[0,28.5,159],[0,28.5,179],[0,28,190],[0,23,194],[0,13,194],[0,7.3,198],[0,6.4,203],[0,6.4,209],[0,6.4,256],[0,6.4,272],[0,6.2,292],[0,1,303],[0,-10,306]],1.18)
  bakeTrim(ring)
  const tiller=at(ring,'Steering disc • spinner and crescent',0,10,0)
  turn(tiller,satin,0,0,0,[[0,-3],[123,-3],[125,0],[125,8],[124,12],[122,13],[118,13],[115,11],[0,11]],88)
  turn(tiller,resin(0x373c42,.46),0,0,0,[[117,10],[116,13],[111,14],[65,14.65],[0,15]],88)
  const knob=at(tiller,'Steering spinner',101*Math.cos(homeKnob),13,101*Math.sin(homeKnob))
  turn(knob,steel,0,0,0,[[0,0],[22,0],[22,6],[18,9],[0,9]])
  turn(knob,satin,0,0,0,[[20,8],[19,12],[17,18],[17,28],[19,34],[26,41],
    [30,48],[31,56],[29,63],[25,67],[23,67],[21,65]])
  turn(knob,coal,0,0,0,[[22,65],[22,67],[19,69],[12,70],[0,70]])
  const pts=[]
  for(let i=0;i<=32;i++){
    const a=homeKnob+1.79+(2*pi-3.58)*i/32
    const x=101*Math.cos(a),z=101*Math.sin(a)
    const y=42+19*Math.pow(Math.sin(pi*i/32),.55)
    pts.push([x,y,z])
    if(i===0 || i===32){
      turn(tiller,satin,x,0,z,[[0,10],[21,10],[21,18],[19,28],[18,44],[17,51],[13,56],[7,58],[0,59]],40)
      screw(tiller,x,59,z,5.15)
    }
  }
  trace(tiller,satin,pts,16.8,false,84)
  const brand=print(c=>{
    c.fillStyle='#86898c';c.font='italic 900 76px Arial';c.fillText('REACHWORKS',4,84,600)
  },612,100)
  decal(tiller,brand,0,.0154,0,.111,.018,0,-pi/2)
  bakeTrim(tiller)
  return {ring,tiller}
}
// Fine stippling follows each casting after the fixed trim is batched.
// Project from model coordinates so that it also exports as a regular UV map.
let grain
function finish(g){
  if(!grain){
    const a=new Uint8Array(256*256*4),random=rng(599)
    for(let i=0;i<a.length;i+=4){
      const shade=212+Math.floor(43*random())
      a[i]=a[i+1]=a[i+2]=shade;a[i+3]=255
    }
    grain=new T.DataTexture(a,256,256)
    grain.wrapS=grain.wrapT=T.RepeatWrapping
    grain.magFilter=T.LinearFilter
    grain.generateMipmaps=true
    grain.minFilter=T.LinearMipmapLinearFilter
    grain.needsUpdate=true
  }
  for(const m of g.children){
    if(!m.isMesh || !m.material.vertexColors || m.material.metalness>.16 ||
      m.material.map || m.material.roughness<.41)continue
    const pos=m.geometry.attributes.position,uv=new Float32Array(2*pos.count)
    for(let i=0;i<pos.count;i++){
      uv[2*i]=(pos.getX(i)-.52*pos.getY(i))*4.5
      uv[2*i+1]=(pos.getZ(i)+.75*pos.getY(i))*4.5
    }
    m.geometry.setAttribute('uv',new T.BufferAttribute(uv,2))
    m.material.map=grain
  }
}
export function reachConsole(deck,base){
  const mould=at(base,'Dash moulding and writing shelf')
  workspace(mould)
  dashboard(mould)
  ignition(mould)
  bakeTrim(mould)
  finish(mould)
  Object.assign(deck,steering(base),disconnect(base))
  finish(deck.ring)
}
