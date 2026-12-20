// ReachWorks 4250 • triplex. Local fabrication dimensions below are mm,
// translations returned to the truck are metres. The 627 mm tie, 2108 mm
// collapsed height and 5994 mm envelope WITH backrest follow the 4250 table.
// The individual sections, stroke allocation, hardware, hose routing and
// chain pitch are estimates. The middle crown carries two main sheaves.
// The two free-lift sheaves and the hose rollers ride the inner cylinders.
import * as T from 'three'
import { group, mesh, cyl, box, roundBox, decal, pi } from './art.js'
import { logo } from './coachwork.js'
import { mastExtension } from './mast.js'
import { bakeTrim } from './trim.js'

const finish = (color,metalness=.26,roughness=.44) =>
  new T.MeshStandardMaterial({color,metalness,roughness})
const black=finish(0x1e2329), edge=finish(0x363d45), dark=finish(0x11161a),
  red=finish(0xc51627), safety=finish(0xffb936), boot=finish(0x0f1216),
  metal=c=>finish(c,.6,.32), steel=metal(0x727f88), nickel=metal(0xc6cace),
  gunmetal=metal(0x434b54), brass=metal(0xbb935b), sides=[-1,1]
const V=T.Vector3, P=19.05
// Neutral radius for chordal action. Each chord on the sprocket has length
// P, just like each straight link. The two transition links are seated by
// their midpoint, with the discrepancy taken up at the pin clearances.
function run(count,r,y,anchor) {
  const eff=P/(2*Math.asin(P/(2*r)))
  return { count, r, y, eff, arc:pi*eff, anchor, end:2*y-anchor+pi*eff-P*count }
}
const main=run(106,38,1987,1875)
const free=run(96,50,1306,1306*2-509+pi*P/(2*Math.asin(P/100))-96*P)

export function dockReeving(s,extension) {
  const h=s.h*1000, lift=extension*1000, slack=(s.slack || 0)*1000
  const carriage=h-lift
  const stroke=(carriage-slack-55)*.5
  return {
    middle:lift*.5, inner:lift, carriage, stroke,
    // The moving seat represents the measured amount of play in the line.
    // It lets the carriage float without extending the chrome rod.
    main:{a:main.anchor, crown:main.y+lift*.5, b:main.end+lift, spec:main},
    free:{a:free.anchor-slack, crown:free.y+stroke, b:carriage+454, spec:free}
  }
}

function named(p,name,x=0,y=0,z=0) {
  const g=group(p,x,y,z)
  g.name=name
  return g
}
function mm(parent,name) {
  const g=named(parent,name)
  g.scale.setScalar(.001)
  return g
}
function lathe(g,c,x,y,z,r,h,axis='y',n=24) {
  const m=mesh(g,new T.CylinderGeometry(r,r,h,n),c,x,y,z)
  if(axis==='x') m.rotation.z=-pi/2
  if(axis==='z') m.rotation.x=pi/2
  return m
}
function hex(g,c,x,y,z,r,h,axis='y') { return lathe(g,c,x,y,z,r,h,axis,6) }
function line(g,material,r,points){
  const path=new T.CatmullRomCurve3(points.map(p=>new V(...p)))
  mesh(g,new T.TubeGeometry(path,4*points.length,r,8,false),material,0,0,0)
}
// Channels run the full length. Solid through-web, two lips, tapered roots
// and bright contact strips on the rolling faces. Guide rollers on the next
// channel ride inside these surfaces instead of through the flanges.
const profiles=[
  // inside, outside, throat centre, half gap, lip, web, lower edge
  [273,334,1465,41,14,16,58],
  [220,269,1479,40,15,13,63],
  [164,217,1492,40.43,16.57,14,68]
]
function channel(g,i,side) {
  const [a,b,c,r,t,w,y]=profiles[i]
  const p=[[a,c-r-t],[b,c-r-t],[b,c+r+t],[a,c+r+t],[a,c+r],
    [b-w-4,c+r],[b-w,c+r-4],[b-w,c-r+4],[b-w-4,c-r],[a,c-r]]
  const geo=new T.ExtrudeGeometry(new T.Shape(p.map(([x,d])=>new T.Vector2(x*side,d))),{
    bevelThickness:1,bevelSize:1,bevelSegments:2,depth:2108-y-2
  })
  geo.rotateX(-pi/2)
  mesh(g,geo,black,0,y+1,0)
  const height=2108-y
  for(const k of sides){
    const x=side*(a+13)
    box(g,steel,x,(2108+y)/2,-c+k*(r-1.2),23,height-5,.46)
    box(g,edge,side*(a+8),(2108+y)/2,-c+k*(r+t+1.04),13,height-11,.18)
  }
  if(i===0) {
    // The lower part of the web is reserved for the tilt lugs.
    roundBox(g,red,side*335.4,1501,-1465,1.4,900,96,.6)
    if(typeof document!=='undefined')
      decal(g,logo(),side*336.25,1501,-1465,745,85,side*pi/2).rotateZ(pi/2)
    for(const v of [1018,1987,2060]) {
      cyl(g,dark,side*336,v,-1465,11,2,'x')
      hex(g,steel,side*338,v,-1465,8,3,'x')
      hex(g,dark,side*339.65,v,-1465,4,.5,'x')
    }
  }
}
function guide(g,i,side){
  const [a,b,c,r,t,w]=profiles[i], x=(a+b-w)/2
  const y=131+i*12, boss=profiles[i+1][1]
  // Opposed shoes at the moving heel and the fixed crown.
  cyl(g,steel,side*(boss+x)*.5,y,-c,13,x-boss,'x')
  cyl(g,gunmetal,side*x,y,-c,13,26,'x')
  for(const k of sides) {
    cyl(g,black,side*(x+k*12.2),y,-c,23,2,'x')
    hex(g,nickel,side*(x+k*14),y,-c,10,4,'x')
  }
}
function rollingPair(parent,i){
  const [a,b,c,r,t,w]=profiles[i], x=(a+b-w)/2
  const radius=r-1.51
  const g=mm(parent,'Lower guide rollers')
  g.position.set(0,(131+i*12)*.001,-c*.001)
  for(const side of sides){
    sleeve(g,gunmetal,side*x,0,0,radius-.35,13.2,22,'x')
    sleeve(g,steel,side*x,0,0,radius,radius-2,16,'x')
    for(const k of sides)cyl(g,brass,side*(x+k*11.2),radius-6,0,2,.7,'x')
  }
  bakeTrim(g)
  return dist=>{g.rotation.x=dist/radius}
}
function sleeve(g,c,x,y,z,outer,inner,length,axis='y'){
  const l=length/2
  const shape=[[inner,-l],[outer-.5,-l],[outer,-l+.5],[outer,l-.5],[outer-.5,l],[inner,l],[inner,-l]]
  const geo=new T.LatheGeometry(shape.map(p=>new T.Vector2(...p)),28)
  if(axis==='x')geo.rotateZ(pi/2)
  if(axis==='z')geo.rotateX(pi/2)
  return mesh(g,geo,c,x,y,z)
}
function tube(g,x,z,y0,y1,r) {
  const bore=x*x>20000?17.2:15.7
  sleeve(g,black,x,(y0+y1)/2,z,r,bore,y1-y0)
  for(const [y,rr,h,c] of [[y0+15,r+1,25,edge],[y0+34,r+.3,5,gunmetal],
      [y1-21,r+1,36,edge],[y1-32,r+1.5,4,dark],[y1-6,r+1.6,5,steel],
      [y1+.5,r-1,5,dark],[y1+4,r-3,2,brass]]) {
    sleeve(g,c,x,y,z,rr,bore,h)
  }
}
function shackle(g,x,y,z,axis,top=47){
  // Pin at y, post projects down to a locknut and the bearing washer.
  cyl(g,steel,x,y-top/2,z,7,top)
  cyl(g,gunmetal,x,y-top+2,z,12.5,4)
  hex(g,nickel,x,y-top+8,z,10,9)
  for(const k of sides) {
    const l=axis==='x'
    roundBox(g,gunmetal,x+(l?k*11:0),y-7,z+(l?0:k*11),l?4:16,28,l?16:4,1.5)
    cyl(g,steel,x+(l?k*13:0),y,z,7,3,axis)
  }
  cyl(g,nickel,x,y,z,4.5,28,axis)
}
function coupler(g,x,y,z,r=5) {
  cyl(g,steel,x,y+10,z,r+1,20)
  hex(g,nickel,x,y+4,z,r+2.3,8)
  cyl(g,gunmetal,x,y+16,z,r+1.45,3)
}
function frame(parent,i,sliders) {
  const g=mm(parent,['Outer channels and lift barrels','Middle channels and crown','Inner channels and free lift'][i])
  for(const side of sides){
    channel(g,i,side)
    if(i) guide(g,i-1,side)
    if(i<2) {
      const [a,b,c,r]=profiles[i]
      // A composite wear shoe follows the outside wall of the moving section.
      const x0=profiles[i+1][1]+1
      for(const k of sides) {
        box(g,gunmetal,side*(a+x0+.12)/2,2041,-c+k*(r+7),a-x0-.12,80,12)
      }
    }
  }
  if(i===0) {
    for(const [y,h] of [[90,66],[2066,70]]) {
      roundBox(g,black,0,y,-1352,627,h,25,3)
      roundBox(g,edge,0,y-h*.41,-1339.5,610,9,5,2)
      for(const side of sides) {
        roundBox(g,black,side*304,y,-1378,25,h,74,4)
        for(const k of sides){
          cyl(g,dark,side*301,y+k*17,-1339.4,9,3,'z')
          hex(g,steel,side*301,y+k*17,-1338,6.8,6,'z')
        }
      }
    }
    for(const side of sides){
      roundBox(g,black,side*257,95,-1391,57,54,62,4)
      tube(g,side*257,-1392,122,1944,27)
      const x=side*213
      // Twin hangers leave the centre of the driver's sightline open.
      roundBox(g,edge,x,1928,-1352,29,246,19,3)
      roundBox(g,edge,x,1815,-1376,29,26,63,3)
      for(const y of [1806,2007]) {
        cyl(g,dark,x,y,-1342,9,2,'z')
        hex(g,steel,x,y,-1339,6.3,4,'z')
      }
      roundBox(g,edge,side*246,1810,-1353,57,17,18,3)
      roundBox(g,black,side*257,1810,-1365,25,17,12,3)
      shackle(g,x,main.anchor,-1389,'z')
      for(const d of [1408,1419]) {
        roundBox(g,black,x,1818,-d,11,19,15,2)
        coupler(g,x,1828,-d,3.5)
      }
      // Pressure port and steel riser on each ram.
      line(g,gunmetal,5,[[side*257,161,-1369],[side*257,161,-1351],
        [side*233,157,-1348],[side*212,125,-1348],[side*183,122,-1351]])
      for(const y of [234,1720]) {
        sleeve(g,edge,side*257,y,-1392,28,26.9,12)
        hex(g,steel,side*257,y,-1366,6,4,'z')
      }
    }
  } else if(i===1) {
    roundBox(g,black,0,84,-1396,441,39,28,3)
    for(const k of sides) {
      roundBox(g,edge,k*223,84,-1419,9,39,52,3)
      // The polished rods are fixed length and telescope into the lower
      // barrels. At full rise 52 mm of rod remains within each gland.
      lathe(g,nickel,k*257,1118,-1392,17,1860)
      lathe(g,steel,k*257,2039,-1392,21,29)
      roundBox(g,black,k*245,2074,-1410,50,58,80,4)
      hex(g,steel,k*257,2104,-1392,14,7)
      for(const d of [1371,1429]) {
        roundBox(g,edge,k*175,2024,-d,42,104,7,3)
        cyl(g,gunmetal,k*175,1987,-d,17,8,'z')
        hex(g,nickel,k*175,1987,-d,10,9,'z')
      }
      cyl(g,steel,k*175,1987,-1400,9,56,'z')
    }
    // Neck the middle tie behind the inner reeving. Both free lift chains
    // and the two hose runs pass this bridge at every telescopic height.
    roundBox(g,black,0,2076,-1380,509,55,23,3)
    for(const k of sides)
      roundBox(g,black,k*191,2076,-1408,76,55,48,3)
    roundBox(g,edge,0,2095,-1368,415,13,4,2)
  } else {
    roundBox(g,black,0,93,-1462,279,49,54,3)
    roundBox(g,black,0,92,-1445,369,47,17,3)
    roundBox(g,edge,0,2082,-1470,399,49,51,3)
    roundBox(g,black,0,2096,-1496,381,10,5,2)
    line(g,steel,5,[[-106,165,-1431],[-85,157,-1425],[85,157,-1425],[106,165,-1431]])
    for(const k of sides) {
      roundBox(g,edge,k*137,132,-1416,29,43,75,3)
      shackle(g,k*137,main.end,-1389,'z',main.end-153.5)
      for(const d of [1408,1419])coupler(g,k*137,154,-d,3.5)
      tube(g,k*100,-1462,117,1116,27)
      const seat=free.anchor-148
      roundBox(g,edge,k*100,seat,-1432,30,19,23,3)
      sleeve(g,gunmetal,k*100,seat+25,-1412,10,7.25,43)
      const moving=mm(parent,'Free chain preload seat')
      shackle(moving,k*100,free.anchor,-1412,'x',46)
      cyl(moving,steel,k*100,free.anchor-96,-1412,7,103)
      bakeTrim(moving)
      sliders.push(moving)
      roundBox(g,edge,k*50,130,-1439,22,25,31,3)
      coupler(g,k*50,142,-1432)
      line(g,boot,4.5,[[k*137,154,-1419],[k*123,131,-1418],[k*74,127,-1418],[k*50,130,-1432]])
      line(g,steel,4,[[k*137,154,-1408],[k*150,174,-1412],
        [k*148,184,-1431],[k*129,184,-1458],[k*124,184,-1461]])
    }
  }
  bakeTrim(g)
}

// A compact leaf and pin mesh repeated at alternating lateral offsets.
// Instancing keeps every pin visible without a draw call per link.
const leaves=[]
function leaf(outer) {
  if(leaves[+outer]) return leaves[+outer]
  const g=new T.Group()
  const p=P/2, sp=outer?6:2
  const shape=new T.Shape([[-6,-p-2],[-3,-p-6],[3,-p-6],[6,-p-2],[5,0],
    [6,p+2],[3,p+6],[-3,p+6],[-6,p+2],[-5,0]].map(a=>new T.Vector2(...a)))
  const strip=new T.ExtrudeGeometry(shape,{bevelEnabled:false,depth:3.7})
  strip.translate(0,0,-1.85).rotateY(pi/2)
  for(const k of sides)mesh(g,strip,outer?gunmetal:steel,k*sp,0,0)
  lathe(g,nickel,0,-p,0,3.35,18,'x',8)
  bakeTrim(g)
  return leaves[+outer]=g.children[0]
}
function reeve(parent,spec){
  const lift=spec===free
  const wrap=mm(parent,lift?'Carriage leaf chains':'Main lift leaf chains')
  const chains=[false,true].map(outer=>{
    const {geometry,material}=leaf(outer)
    const links=new T.InstancedMesh(geometry,material,spec.count)
    links.name=(lift?'Free lift':'Main lift')+(outer?' outer links':' inner links')
    links.instanceMatrix.setUsage(T.DynamicDrawUsage)
    links.castShadow=links.receiveShadow=true
    // Full-stage bounds avoid recomputing a long line of boxes every frame.
    links.boundingSphere=new T.Sphere(new V(0,lift?1050:1900,-1450),lift?1250:1980)
    wrap.add(links)
    return links
  })
  const {count,r,eff,arc}=spec
  const m=new T.Matrix4(), prev=new V(), next=new V(), y=new V(), z=new V()
  const x=lift?new V(1,0,0):new V(0,0,1)
  return ({a,crown})=>{
    for(const side of sides){
      for(let i=0;i<=count;i++) {
        const run=i*P-(crown-a)
        let q,h
        if(run<0) { q=r; h=crown+run }
        else if(run>arc) { q=-r; h=crown-(run-arc) }
        else { const theta=run/eff; q=r*Math.cos(theta); h=crown+r*Math.sin(theta) }
        if(lift)next.set(side*100,h,-1462+q)
        else next.set(side*(175+q),h,-1389)
        if(i>0){
          y.subVectors(next,prev).normalize()
          z.crossVectors(x,y)
          m.makeBasis(x,y,z).setPosition(prev.add(next).multiplyScalar(.5))
          chains[i%2].setMatrixAt(((i-1)>>1)+(side>0?count/2:0),m)
        }
        prev.copy(next)
      }
    }
    for(const item of chains) { item.instanceMatrix.needsUpdate=true; item.boundingBox=null }
  }
}

function wheel(parent,x,z,r,axis,groove=false){
  const w=named(parent,groove?'Hose roller':'Chain sheave',x,0,z)
  const h=groove?6:11, a=groove?r-5.1:r-7.1
  const shape=[[10,-h],[a-12,-h],[a-9,-h+3],[a-6,-h+3],[a-5,-h],
    [a+2.5,-h],[a+2.5,-h+1],[a,-h+1.8],[a,h-1.8],[a+2.5,h-1],[a+2.5,h],
    [a-5,h],[a-6,h-3],[a-9,h-3],[a-12,h],[10,h],[10,-h]]
  const geo=new T.LatheGeometry(shape.map(p=>new T.Vector2(...p)),36)
  if(axis==='x')geo.rotateZ(pi/2)
  else geo.rotateX(pi/2)
  mesh(w,geo,gunmetal,0,0,0)
  const ring=(c,u,v,rr,len)=>lathe(w,c,axis==='x'?0:u,v,axis==='x'?u:0,rr,len,axis,12)
  sleeve(w,brass,0,0,0,12,9.1,h*2+.8,axis)
  for(let i=0;i<6;i++)ring(i?steel:brass,(a-14)*Math.sin(i*pi/3),(a-14)*Math.cos(i*pi/3),3,h*2+.2)
  bakeTrim(w)
  return w
}
function returnLoop(g,x,z,r,thickness,axis){
  const geo=new T.TorusGeometry(r,thickness,8,28,pi)
  if(axis==='x')geo.rotateY(-pi/2)
  mesh(g,geo,boot,x,0,z)
}
function freeHead(parent) {
  const g=mm(parent,'Free lift crossheads and polished rods')
  for(const k of sides) {
    lathe(g,nickel,k*100,-500,-1462,15.5,868)
    lathe(g,steel,k*100,-67,-1462,20,23)
    roundBox(g,edge,k*100,-59,-1462,44,12,45,3)
    for(const i of sides) {
      roundBox(g,black,k*(100+15*i),-21,-1462,7,77,31,3)
      hex(g,nickel,k*(100+19*i),0,-1462,10,5,'x')
    }
    // Separate hose idler shares the rising crosshead, offset 38 mm.
    roundBox(g,black,k*73,-35,-1483,18,31,68,4)
    roundBox(g,edge,k*68,-14,-1500,11,54,30,4)
    cyl(g,steel,k*58,0,-1500,9,38,'x')
    hex(g,nickel,k*40,0,-1500,11,6,'x')
    cyl(g,steel,k*100,0,-1462,9,36,'x')
    returnLoop(g,k*50,-1500,68,4.8,'x')
  }
  bakeTrim(g)
  return g
}
function hoseRuns(parent,isFree) {
  const g=mm(parent,isFree?'Sideshift feeds':'Main hose runs')
  const count=isFree?4:8
  const hoses=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,10),boot,count)
  hoses.boundingSphere=new T.Sphere(new V(0,isFree?1050:1900,-1450),isFree?1250:1980)
  hoses.instanceMatrix.setUsage(T.DynamicDrawUsage)
  hoses.name=isFree?'Carriage lines':'Triplex feeds'
  g.add(hoses)
  const m=new T.Matrix4()
  return pose=>{
    let i=0
    const line=(x,z,y,r)=>{
      m.makeScale(r,pose.crown-y,r)
      m.setPosition(x,(pose.crown+y)/2,z)
      hoses.setMatrixAt(i++,m)
    }
    for(const k of sides) {
      if(isFree){
        line(k*50,-1432,161,4.8)
        line(k*50,-1568,pose.b+101,4.8)
      }else for(const d of [1408,1419]){
        line(k*213,-d,1846,4)
        line(k*137,-d,pose.b-main.end+173,4)
      }
    }
    hoses.instanceMatrix.needsUpdate=true
    hoses.boundingBox=null
  }
}
export function dockMast(rails,s) {
  const outer=named(rails,'Stationary mast'), mid=named(rails,'Intermediate mast'), top=named(rails,'Inner mast')
  const sliders=[]
  for(const [i,p] of [outer,mid,top].entries())frame(p,i,sliders)
  const middleRoll=rollingPair(mid,0), innerRoll=rollingPair(top,1)
  const rising=freeHead(top)
  const pulleys=mm(mid,'Main ram sheaves')
  pulleys.position.y=main.y*.001
  const clevis=mm(top,'Carriage chain clevises and line couplers')
  for(const k of sides) {
    shackle(clevis,k*100,454,-1512,'x',46)
    coupler(clevis,k*50,536,-1568)
    for(const d of [1408,1419]) {
      returnLoop(pulleys,k*175,-d,38,4,'z')
      sleeve(pulleys,gunmetal,k*175,0,-d,33.8,9.2,10,'z')
    }
  }
  bakeTrim(pulleys)
  bakeTrim(clevis)
  const moving=sides.map(k=>({
    k, large:wheel(pulleys,k*175,-1389,38,'z'),
    small:wheel(rising,k*100,-1462,50,'x'),
    idler:wheel(rising,k*50,-1500,68,'x',true)
  }))
  const mainLinks=reeve(outer,main), freeLinks=reeve(top,free)
  const mainLines=hoseRuns(outer,false), freeLines=hoseRuns(top,true)
  let last=-1, prevSlide=-1, prevStroke=-1
  function update(state,extension) {
    const pose=dockReeving(state,extension)
    if(last!==pose.inner) {
      mid.position.y=extension*.5
      top.position.y=extension
      middleRoll(pose.middle)
      innerRoll(pose.middle)
      mainLinks(pose.main)
      mainLines(pose.main)
      for(const {k,large} of moving)large.rotation.z=-k*pose.middle/main.r
      last=pose.inner
    }
    if(Math.abs(prevSlide-pose.carriage)>1e-8||Math.abs(prevStroke-pose.stroke)>1e-8){
      rising.position.y=pose.free.crown*.001
      clevis.position.y=pose.carriage*.001
      for(const slider of sliders)slider.position.y=.001*(pose.free.a-free.anchor)
      freeLinks(pose.free)
      freeLines(pose.free)
      for(const {small,idler} of moving){
        small.rotation.x=pose.stroke/free.r
        idler.rotation.x=pose.stroke/68
      }
      prevSlide=pose.carriage
      prevStroke=pose.stroke
    }
  }
  update(s,mastExtension(s))
  return {mid,top,outer,update}
}
