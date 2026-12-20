// Stand-up 4250. The operator's right hip rests at +X. The left hand
// turns the aft crank while the right reaches across the front wall.
// Mould dimensions in mm except where passed to Three directly.
import * as T from 'three'
import { group, mesh, roundBox, cyl, decal, texture, pi } from './art.js'
import { bakeTrim } from './trim.js'
import { dockKnob } from './tiller.js'
import { dockHandle } from './dockHandle.js'
import { handleLegend } from './handle.js'
import { dockPedal } from './dockBody.js'
export { dockCab } from './dockGuard.js'
const surface=(color,metalness=.12,roughness=.49)=>new T.MeshStandardMaterial({color,metalness,roughness})
const trim=surface(0x495159), fade=surface(0x41484f), shell=surface(0x545b62),
  ink=surface(0x191f24), rubber=surface(0x24272d,.02,.60), seat=surface(0x32363c,.035,.49),
  joint=surface(0x11161b), crank=surface(0x24272d,.26,.30), alloy=surface(0x929ba0,.62,.36),
  paint=surface(0xcb1128,.19,.35), red=surface(0xd3232a,.10,.33), zinc=surface(0x596064,.56,.34)
const unit=(parent,name,x=0,y=0,z=0)=>Object.assign(group(parent,x*.001,y*.001,z*.001),{name})
const block=(g,c,x,y,z,w,h,d,r=3)=>roundBox(g,c,x*.001,y*.001,z*.001,w*.001,h*.001,d*.001,r*.001)
function spun(g,c,x,y,z,section,n=48){
  const pts=section.map(([r,h])=>new T.Vector2(r*.001,h*.001))
  return mesh(g,new T.LatheGeometry(pts,n),c,x*.001,y*.001,z*.001)
}
function bolt(g,x,y,z,r=3.4,axis='y'){
  cyl(g,zinc,x*.001,y*.001,z*.001,r*.001,.0017,axis)
  cyl(g,joint,x*.001,y*.001+(axis==='y'?.001:0),z*.001+(axis==='z'?.001:0),r*.00046,.0006,axis)
}
function path(points){
  const shape=new T.Shape()
  shape.moveTo(...points[0])
  for(const p of points.slice(1)) {
    if(p.length===2)shape.lineTo(...p)
    else if(p.length===4)shape.quadraticCurveTo(...p)
    else shape.bezierCurveTo(...p)
  }
  shape.closePath()
  return shape
}
// The top of a plan outline is at 'top' after rolling the edge. A rising
// surface function forms the inclined returns without separate wedge caps.
function plate(g,c,outline,bottom,top,r=2,profile=null){
  const geo=new T.ExtrudeGeometry(outline,{depth:top-bottom-2*r,bevelEnabled:r>0,
    bevelThickness:r,bevelSize:r,bevelSegments:5,curveSegments:16})
  const a=geo.attributes.position
  if(profile)for(let i=0;i<a.count;i++){
    const z=a.getZ(i)
    a.setZ(i,z-profile(a.getX(i),a.getY(i),1-(z+r)/(top-bottom)))
  }
  geo.rotateX(pi/2);geo.scale(.001,.001,.001)
  if(profile)geo.computeVertexNormals()
  return mesh(g,geo,c,0,(top-r)*.001,0)
}
function frame(g,c,outline,depth,r){
  const geo=new T.ExtrudeGeometry(outline,{depth,bevelSize:r,bevelThickness:r,
    bevelSegments:5,curveSegments:14})
  geo.scale(.001,.001,.001)
  return mesh(g,geo,c,0,0,0)
}
function batch(g){
  bakeTrim(g)
  const clean=o=>{
    for(const p of o.children.slice()) {
      if(!p.isGroup)continue
      clean(p)
      if(!p.children.length)p.removeFromParent()
    }
  }
  clean(g)
}
function deckMoulding(g){
  // Single L-shaped upper skirt with a return behind the spinner.
  const outline=()=>path([[-493,-650],[489,-650],[489,-336],[219,-336],
    [168,-336,111,-280],[56,-228],[-7,-173,-39,-124,-39,-61],
    [-39,123],[-39,174,-92,174],[-373,174],
    [-471,174,-493,90],[-493,-650]])
  plate(g,fade,outline(),959,1035,6)
  plate(g,ink,outline(),1034,1039,1.4)
  const skin=outline()
  plate(g,trim,skin,1038,1062,7)
  // Structural cap returns to the front sheet above the battery. The
  // front upright is let into a recess on the left, leaving the RHS clear.
  const header=path([[-511,-912],[500,-912],[516,-912,516,-895],
    [516,-659],[483,-629],[392,-634],[-81,-662],[-480,-650],[-511,-676]])
  plate(g,paint,header,1088,1113,6,(x,z,t)=>t*(47-52*Math.max(0,-z-780)/138))
  // Moulded storage lid, integral deep drink well, shallow copy tray.
  const cover=path([[-496,-668],[462,-666],[491,-663,493,-632],[493,-581],
    [225,-594],[128,-594,70,-610],[-17,-625],[-138,-645,-199,-533],
    [-265,-493],[-321,-475,-332,-427],[-494,-425]])
  const cup=new T.Path()
  cup.absarc(-349,-563,43,0,2*pi,true)
  cover.holes.push(cup)
  plate(g,shell,cover,1056,1156,6)
  spun(g,fade,-349,1156,-563,[[0,-79],[27,-79],[32,-77],[33,-71],
    [36,-7],[37,-3],[39,-.8],[42,.3],[46,.15],[47,0]].reverse(),64)
  spun(g,ink,-349,1156,-563,[[0,-77],[31,-77],[32,-76],[0,-76]].reverse(),52)
  // Rectangular tray with an inboard thumb scallop and a sunken floor.
  const tray=path([[-493,-439],[-307,-439],[-277,-428,-273,-390],[-273,-268],
    [-283,-204,-317,-183],[-478,-181],[-492,-186,-493,-211]])
  const inset=path([[-475,-417],[-316,-417],[-298,-417,-298,-399],[-298,-263],
    [-301,-211,-333,-206],[-459,-206],[-475,-206,-475,-221]])
  tray.holes.push(inset)
  plate(g,trim,tray,1057,1153,4)
  block(g,fade,-387,1091,-312,193,31,231,14)
  block(g,seat,-391,1106,-314,160,3,191,1)
  for(const z of [-402,-220])bolt(g,-459,1108,z)
  // Rising rear lip sweeps into the vertical post on the left.
  const shoulder=path([[-493,-185],[-344,-185],[-311,-160,-339,-127],[-393,-91],
    [-414,-28,-414,59],[-488,59],[-493,36]])
  plate(g,trim,shoulder,1057,1154,5,(x,z,t)=>-t*Math.min(74,Math.max(0,(x+458)*.63)))
  block(g,ink,-449,1079,99,94,34,86,9)
  block(g,fade,-449,1095,99,89,9,81,4)
  for(const x of [-488,-410])bolt(g,x,1100,99)
  // Raised red edging above the flat tray, blended into the rear casting.
  block(g,paint,-505,1115,-261,15,86,789,7)
  block(g,paint,504,1129,-495,16,81,355,7)
}
// Crank with a constant-height thrust bearing in a pressed triangular recess.
function steering(root){
  const socket=unit(root,'Steering • triangular inset and spindle',-237,1062,-11)
  const insert=k=>path([[-87*k,-75*k],[80*k,-75*k],
    [145*k,-75*k,118*k,-25*k],[44*k,72*k],[4*k,112*k,-38*k,72*k],
    [-119*k,-19*k],[-158*k,-75*k,-87*k,-75*k]])
  plate(socket,fade,insert(1.16),-5,8,5)
  plate(socket,ink,insert(1),5,10,2)
  plate(socket,trim,insert(.97),8,13,2)
  spun(socket,joint,0,12,0,[[0,0],[59,0],[57,5],[52,9],[50,10],[0,11]])
  for(let n=0;n<3;n++)spun(socket,ink,0,20+n*4,0,[[36,0],[46,.2],[48,2],[47,3],[38,4]])
  spun(socket,zinc,0,31,0,[[0,0],[42,0],[43,1.7],[41,4],[0,4]])
  batch(socket)
  const rot=unit(socket,'Steering • crank rotation',0,35,0)
  const lever=unit(rot,'Forged steering arm')
  lever.rotation.y=-dockKnob
  const outline=path([[1,-44],[106,-27],[135,-22,135,0],[135,22,106,27],[1,44],
    [-22,45,-44,26,-44,0],[-44,-26,-22,-45,1,-44]])
  plate(lever,crank,outline,0,23,5,(x,z)=>Math.max(0,x)*.071)
  spun(lever,joint,0,21,0,[[0,0],[36,0],[36,4],[32,6],[0,6]])
  spun(lever,seat,0,27,0,[[0,-2],[30,-2],[29,1],[25,1.6],[0,2]])
  for(const x of [-31,31])bolt(lever,x,27,0,2.6)
  spun(lever,zinc,106,27,0,[[0,-3],[18,-3],[17,3],[12,5],[10,21],[0,21]])
  spun(lever,rubber,106,32,0,[[0,0],[16,0],[19,3],[17,14],[20,23],
    [26,32],[29,40],[29.4,46],[28.4,51],[25,56],[22,57],[19,56.5],[0,56]])
  spun(lever,crank,106,88,0,[[0,-1],[20,-1],[20,1],[16,2.8],[8,3.8],[0,4]])
  batch(lever)
  return rot
}
// Right elbow rests across the front cowl. The bulged upper pad returns
// into the side cushion at the operator's right hip.
function cushion(g){
  const n=56,m=40,coords=[],indices=[]
  // Each cross section is lofted around the upholstered edge, allowing a
  // continuous curved shoulder along both the front and back of the pad.
  const p=(u,v)=>{
    const a=Math.abs(2*u-1),b=Math.abs(2*v-1)
    const x=185+311*u+(1-v)*(31*(1-u))-14*u*b**6
    const f=-643+12*(1-u)+35*u*u
    const z=f*(1-v)+v*(-309+24*(1-u)-8*u**3)+21*a**6*(1-2*v)
    const h=1228-91*v-11*Math.sin(u*pi)+14*Math.sin(pi*v)
      -14*b**8-10*a**8+13*u**3
    return [x,h,z]
  }
  const point=(a,b,c)=>coords.push(a*.001,b*.001,c*.001)
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    point(...p(i/n,j/m))
    if(j && i){
      const k=j*(n+1)+i
      indices.push(k-n-2,k-1,k,k-n-2,k,k-n-1)
    }
  }
  const border=[]
  for(let i=0;i<n;i++)border.push(i)
  for(let j=0;j<m;j++)border.push(j*(n+1)+n)
  for(let i=n;i>0;i--)border.push(m*(n+1)+i)
  for(let j=m;j>0;j--)border.push(j*(n+1))
  let prev=border
  for(const [k,dy] of [[1.024,-9],[1.036,-23],[1.026,-41],[1.008,-59],[.992,null]]){
    const layer=border.map(i=>{
      const idx=coords.length/3
      point(330+(1000*coords[3*i]-330)*k,dy===null?1055:Math.max(1069,1000*coords[3*i+1]+dy),
        -460+(1000*coords[3*i+2]+460)*k)
      return idx
    })
    for(let j=0;j<layer.length;j++){
      const k=(j+1)%layer.length
      indices.push(prev[j],prev[k],layer[k],prev[j],layer[k],layer[j])
    }
    prev=layer
  }
  const hub=coords.length/3
  point(330,1055,-460)
  for(let j=0;j<prev.length;j++)indices.push(hub,prev[j],prev[(j+1)%prev.length])
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setIndex(indices);geo.computeVertexNormals()
  mesh(g,geo,seat,0,0,0)
  const seam=new T.CatmullRomCurve3(border.filter((_,i)=>i%3===0).map(i=>
    new T.Vector3((coords[3*i]-.33)*1.036+.33,coords[3*i+1]-.022,(coords[3*i+2]+.46)*1.036-.46)),true)
  mesh(g,new T.TubeGeometry(seam,168,.0021,8,true),rubber,0,0,0)
}
function indicator(){
  // The small segmented display retains the battery bar and warning lamp.
  // The simulation displays ground speed when the truck is rolling.
  const led=texture(384,220,()=>{})
  const c=led.image.getContext('2d')
  const mat=new T.MeshBasicMaterial({map:led,toneMapped:false})
  let prev=''
  return {mat,update(s){
    const soc=Math.round(s.pack.charge),kmh=(s.groundSpeed*3.6).toFixed(1)
    const key=[kmh,soc,s.powerLoss,s.pack.limited].join('/')
    if(key===prev)return
    prev=key
    c.fillStyle='#12171b';c.fillRect(0,0,384,220)
    c.fillStyle='#28121b';c.fillRect(20,14,344,89)
    if(s.powerLoss)return void(led.needsUpdate=true)
    c.fillStyle='#ff4646';c.font='bold 72px monospace';c.textAlign='right'
    c.fillText(kmh,236,83);c.font='bold 32px Arial';c.fillText('km/h',351,82)
    c.strokeStyle='#bbc3bf';c.lineWidth=4;c.strokeRect(150,121,65,85)
    c.fillStyle='#bbc3bf';c.fillRect(169,113,26,8)
    for(let j=0;j<5;j++) {
      c.fillStyle=j>=Math.ceil(soc/20)?'#292b31':j<1?'#ff3943':j<3?'#efba17':'#d9ed49'
      c.fillRect(158,187-j*14,49,11)
    }
    c.fillStyle=s.pack.limited?'#ff4d2e':'#bbc3bf';c.font='bold 38px monospace';c.fillText(soc+'%',358,181)
    led.needsUpdate=true
  }}
}
function cluster(g){
  // Dashboard and key share a raked face. Recessing the lens and keys
  // leaves the surrounding curved brow proud of the panel.
  const back=path([[-147,-228],[-146,-249,-120,-251],[0,-263,120,-251],[146,-249,147,-228],
    [147,-99],[147,-74,117,-74],[-119,-74],[-147,-74,-147,-100]])
  plate(g,fade,back,-11,26,5,(x,z,t)=>t*Math.max(0,(-z-99)*.83))
  const pod=unit(g,'Instrument cluster',0,90,-148)
  pod.rotation.x=-.908
  const rim=path([[-136,-56],[-140,52],[-130,64,0,85,130,64],[140,52],[136,-56],
    [34,-51,-36,-51,-136,-56]])
  const hole=path([[-111,-35],[-114,29],[-114,36,-106,39],[-74,48,54,55,105,39],
    [112,37,112,30],[108,-28],[108,-35,103,-35],[-35,-31,-49,-31,-111,-35]])
  rim.holes.push(hole)
  frame(pod,trim,rim,16,3)
  const recess=unit(pod,'Recessed battery gauge and key',0,0,0)
  frame(recess,ink,hole,3,2)
  const display=indicator()
  block(recess,joint,-62,3,6,76,54,5,2)
  decal(recess,display.mat,-.062,.003,.009,.073,.047)
  for(const [i,label] of ['▲','▼','↵'].entries()){
    const y=23-i*19
    block(recess,i===2?red:zinc,-5,y,7,22,16,6,2)
    const a=texture(96,64,ctx=>{
      ctx.fillStyle='#e9ecea';ctx.font='bold 41px Arial';ctx.textAlign='center';ctx.fillText(label,48,48)
    })
    decal(recess,new T.MeshBasicMaterial({map:a,transparent:true}),-.005,y*.001,.0103,.019,.013)
  }
  const barrel=unit(recess,'Ignition key',26,3,6)
  barrel.rotation.x=pi/2
  spun(barrel,alloy,0,0,0,[[0,-2],[15,-2],[15,2],[13,4],[0,4]])
  spun(barrel,joint,0,4,0,[[0,-1],[11,-1],[11,3],[8,4],[0,4]])
  const key=unit(barrel,'Key blade')
  key.rotation.y=.31
  block(key,alloy,0,11,0,4,11,12,1)
  block(key,rubber,0,22,0,9,19,24,3)
  mesh(key,new T.TorusGeometry(.011,.0009,8,32),alloy,0,.028,.017).rotation.x=pi/2
  const stop=unit(recess,'Disconnect switch',75,5,5)
  stop.rotation.x=pi/2
  spun(stop,ink,0,0,0,[[0,-2],[20,-2],[20,3],[17,6],[0,6]])
  bakeTrim(pod)
  const cap=unit(stop,'Red power disconnect')
  spun(cap,red,0,0,0,[[0,0],[10,0],[10,13],[17,13],[20,15],[20,24],[19,26],[17,27],[0,27]])
  mesh(cap,new T.TorusGeometry(.0085,.0007,8,32),rubber,0,.027,.0).rotation.x=pi/2
  return {cap,display}
}
function controlGuide(g){
  // The 4250 has both red switches, with no reach circuit to actuate.
  decal(g,handleLegend(true),-.169,-.0052,-.010,.084,.084,0,-pi/2)
}
export function dockConsole(deck) {
  const root=unit(deck.root,'4250 • operator equipment')
  const panels=unit(root,'Wraparound dash and storage')
  deckMoulding(panels)
  const pad=unit(panels,'Elbow cushion')
  cushion(pad)
  batch(panels)
  const base=unit(root,'Angled dashboard and right hand control',14,1068,-381)
  base.rotation.y=.515
  const surround=unit(base,'Moulded arm support and control chart')
  const saddle=path([[-142,-220],[133,-222],[142,-198,141,41],[140,73,116,91],
    [107,99,107,126],[107,162,71,162],[-69,162],[-107,162,-107,125],
    [-107,96,-126,76],[-142,62,-142,39],[-143,-105]])
  plate(surround,trim,saddle,-41,-6.55,5)
  controlGuide(surround)
  batch(surround)
  const {cap,display}=cluster(base)
  const control=dockHandle(base)
  const tiller=steering(root)
  const foot=dockPedal(root)
  return {
    root, handle:control.root, control, tiller, cap, pedal:foot.pedal,
    update(s,horn){
      root.visible=s.cfg.truck==='4250'
      if(!root.visible)return
      control.update(s,horn)
      tiller.rotation.y=-s.discAngle
      foot.update(s)
      cap.position.y=(s.operatorInput?.powerLoss||(s.powerLoss&&!s.pack.depleted))?-.010:0
      display.update(s)
    }
  }
}
