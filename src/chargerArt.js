// One freestanding bank with independent, metered 36 V leads.
import { localBays as bays, bayWorld, bayLocal, bayYaw, bayPitch } from './bayLayout.js'
import { chargerHalf } from './batteryLeads.js'
import { polePitch } from './plugSpec.js'
import { bakeTrim } from './trim.js'
import { cordGeometry, guideX, guideY, guideZ, restX, restY, restZ } from './chargeCord.js'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { batch, box, cyl, decal, group, mesh, pi, rng, rod, texture } from './art.js'

const dark=0x1c2731, frame=0x445665, zinc=0x9ba8b2, cream=0xe3e7df,
      guard=0xffb414, teal=0x007c78, cable=0x191d21
const navy='#102932', amber='#ffbe22', white='#f9ffff'
const number=i=>String(i+1).padStart(2,'0')
const pitch=bayPitch, width=bays.length*pitch, start=bays[0].x-pitch/2, middle=start+width/2
const post=i=>i===0?start+.11:i===bays.length?start+width-.11:start+i*pitch

function bolt(ctx,x,y,s,c) {
  ctx.fillStyle=c
  ctx.beginPath()
  for (const [u,v] of [[.15,-.5],[-.32,.09],[-.05,.09],[-.17,.5],[.34,-.12],[.05,-.12]])
    ctx.lineTo(x+s*u,y+s*v)
  ctx.closePath()
  ctx.fill()
}

// Keep UVs, logical dimensions and all bay positions identical. On touch
// devices rasterise each atlas at half resolution on both axes. The 2D
// context retains this transform for subsequent live meter updates.
function chargerTexture(touch,w,h,draw) {
  if(!touch)return texture(w,h,draw)
  return texture(w/2,h/2,g=>{
    g.scale(.5,.5)
    draw(g,w,h)
  })
}

// An opaque sign atlas keeps bilingual
// wayfinding and the repeated small cabinet artwork in one draw call.
function lettering(root,touch) {
  const quads=[]
  const map=chargerTexture(touch,2048,1024,g=>{
    function rect(x,y,w,h,c) {
      g.fillStyle=c
      g.fillRect(x,y,w,h)
    }
    function text(s,x,y,h,c=white,w=2048) {
      g.font='900 '+h+'px Arial, sans-serif'
      g.fillStyle=c
      g.fillText(s,x,y,w)
    }
    rect(0,0,2048,1024,navy)
    // Long faces of the hanging light box.
    rect(0,0,314,300,amber)
    rect(47,74,206,152,navy)
    rect(253,116,20,69,navy)
    rect(62,89,176,122,amber)
    bolt(g,154,150,111,navy)
    text('RECHARGE',374,207,165,white,951)
    rect(1388,55,6,188,'#4da99e')
    text('BATTERY',1462,139,98,'#a8f0de',527)
    text('BAY   01–'+number(bays.length-1),1464,232,76,white,525)
    // The live display and the illuminated bay signs use a separate atlas.
    rect(0,448,490,576,'#1b2831')
    text('RW',24,510,48,amber)
    text('POWER  /  HF DC',127,507,36,white,331)
    rect(17,547,453,157,'#070f13')
    rect(29,558,276,135,'#1e4649')
    for (let i=0;i<3;i++) {
      g.fillStyle=i===2?'#dd4435':'#7e9297'
      g.beginPath()
      g.arc(335+47*i,625,17,0,2*pi)
      g.fill()
    }
    text('24 / 36 V    •    DC',37,770,31,white)
    for(let j=0;j<10;j++) for(let i=0;i<2;i++) {
      rect(29+229*i,804+j*19,204,11,'#10181f')
      rect(29+229*i,804+j*19,204,2,'#647780')
    }
    rect(512,448,320,576,amber)
    bolt(g,672,731,373,navy)
    rect(855,448,522,312,'#eeeedd')
    rect(855,448,522,106,'#c63724')
    text('DANGER',973,526,68)
    bolt(g,926,649,123,navy)
    text('HAUTE TENSION',994,631,40,navy,355)
    text('HIGH VOLTAGE',994,699,40,navy,355)
    rect(855,784,522,240,white)
    text('RW    /    HF DC',880,853,55,navy)
    const random=rng(77)
    for (let i=883;i<1345;i+=7+random()*6) rect(i,890,2+random()*5,91,navy)
  })
  function put(x,y,z,w,h,yaw,u,v,du,dv) {
    const p=new T.PlaneGeometry(w,h), uv=p.attributes.uv
    for(let i=0;i<4;i++) {
      uv.setXY(i,(u+1+(du-2)*uv.getX(i))/2048,1-(v+1+(dv-2)*(1-uv.getY(i)))/1024)
    }
    quads.push(p.rotateY(yaw).translate(x,y,z))
  }
  return {
    put,
    finish() {
      const m=new T.Mesh(mergeGeometries(quads),new T.MeshStandardMaterial({
        map,roughness:.75,emissiveMap:map,emissive:0x777777,
      }))
      m.receiveShadow=true
      root.add(m)
    }
  }
}

function paint(root,touch) {
  const map=chargerTexture(touch,512*bays.length,840,(g,w,h)=>{
    const random=rng(189)
    g.fillStyle='#155d5880'
    g.fillRect(0,0,w,h)
    // From the front (+Z sightline), the low X end is on the right.
    for(let i=0;i<bays.length;i++) {
      const x=(bays.length-1-i)*512
      g.fillStyle='#f4eddc'
      g.fillRect(x+53,811,113,13)
      g.fillRect(x+346,811,113,13)
      g.font='900 95px Arial, sans-serif'
      g.textAlign='center'
      g.fillText(number(i),x+256,823)
      g.fillStyle='#dcebe67a'
      for(let y=153;y<697;y+=135) g.fillRect(x+251,y,10,57)
    }
    g.fillStyle='#ffbf29'
    for(let i=0;i<=bays.length;i++) {
      const x=Math.max(11,Math.min(w-11,512*i))
      g.fillRect(x-9,0,18,h)
      g.fillRect(x-38,781,76,13)
      g.fillRect(x-38,464,76,13)
    }
    g.fillRect(0,0,w,118)
    g.fillStyle='#253139'
    for(let x=-108;x<w;x+=82) {
      g.beginPath()
      g.moveTo(x,13)
      g.lineTo(x+41,13)
      g.lineTo(x+122,105)
      g.lineTo(x+81,105)
      g.fill()
    }
    // Wear and tyre arcs cut through to the concrete below.
    g.globalCompositeOperation='destination-out'
    g.strokeStyle='#00000035'
    for(let k=0;k<28;k++) {
      g.beginPath()
      g.arc(random()*w,h-random()*500,100+random()*280,random()*3,random()*5)
      g.lineWidth=3+random()*14
      g.stroke()
    }
    g.fillStyle='#000000a8'
    for(let i=0;i<14000;i++) g.fillRect(random()*w,random()*h,2+3*random(),1.5)
  })
  const m=new T.MeshStandardMaterial({map,roughness:.95,transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-1})
  decal(root,m,middle,.002,14.05,width,4.1,pi,-pi/2)
}

function signBox(g,put) {
  // The wayfinding box is entirely over the rack, clear of the stalls.
  box(g,dark,middle,5.55,16.55,width-.06,1.5,.86)
  for(const s of [-1,1]) {
    put(middle,5.55,16.55+s*.434,width-.2,1.43,s<0?pi:0,0,0,2048,300)
    put(middle+s*(width*.5-.026),5.55,16.55,.786,1.43,s*pi/2,512,448,320,576)
    for (const x of [start+1,middle,start+width-1]) {
      cyl(g,frame,x,9.29,16.55+s*.29,.016,5.98)
      cyl(g,zinc,x,6.355,16.55+s*.29,.046,.11)
      box(g,dark,x,12.19,16.55+s*.29,.32,.1,.14)
    }
  }
  for(const {x} of bays) {
    box(g,zinc,x,4.78,16.55,1.87,.05,.32)
    box(g,0xfffdeb,x,4.744,16.55,1.73,.036,.23,'lit')
  }
}

function steel(g) {
  // Two bumper rails, floor anchors and a rear cable tray.
  for(const z of [16.2,16.9]) {
    for(const y of [.19,.49]) box(g,guard,middle,y,z,width-.16,.125,.103)
    for(let i=0;i<=bays.length;i++) {
      const x=post(i)
      box(g,frame,x,.022,z,.21,.044,.192)
      cyl(g,guard,x,.395,z,.071,.71)
      cyl(g,dark,x,.655,z,.072,.062)
      cyl(g,dark,x,.751,z,.069,.015)
      for(const d of [-1,1]) cyl(g,zinc,x+.078*d,.054,z+.061,.012,.02)
    }
  }
  for(let i=0;i<=bays.length;i++) {
    const x=post(i)
    box(g,frame,x,.084,16.55,.15,.12,.65)
    box(g,frame,x,1.13,16.65,.103,2.09,.112)
    box(g,zinc,x,1.164,16.588,.068,1.956,.018)
    rod(g,frame,[x,.15,16.275],[x,.89,16.62],.082)
    box(g,zinc,x,1.05,16.526,.091,.066,.423)
  }
  for(const y of [1.04,1.756,2.129]) box(g,frame,middle,y,16.735,width-.12,.11,.086)
  box(g,zinc,middle,.887,16.758,width-.13,.1,.095)
  for(const y of [.97,1.836]) cyl(g,zinc,middle,y,16.84,.022,width-.12,'x')
}

function supply() {
  const path=new T.CatmullRomCurve3([
    [.12,1.027,16.4],[.12,.851,16.4],[.094,.731,16.4],[-.008,.67,16.4],
    [-.144,.687,16.4],[-.222,.787,16.4],[-.234,1.178,16.4],
    [-.257,1.367,16.4],[-.354,1.465,16.4]
  ].map(p=>new T.Vector3(...p)))
  return new T.TubeGeometry(path,36,.011,8,false)
}

function cabinet(g,x,wire,put) {
  const c=x+.283
  box(g,teal,x,2.038,16.535,2.25,.29,.063)
  box(g,dark,x,2.038,16.499,2.201,.268,.012)
  box(g,cream,c,1.456,16.527,.72,.799,.403)
  box(g,dark,c,1.459,16.324,.697,.76,.03)
  box(g,teal,c+.3,1.462,16.30,.062,.745,.026)
  put(c-.024,1.457,16.305,.59,.694,pi,0,448,490,576)
  cyl(g,dark,c+.298,1.648,16.275,.024,.032,'z')
  for(const s of [-1,1]) {
    box(g,frame,x+.93*s,2.118,16.63,.091,.097,.149)
    for(let k=0;k<6;k++)
      box(g,dark,c+.362*s,1.197+.036*k,16.522,.004,.016,.27)
    box(g,zinc,c+.244*s,1.051,16.516,.083,.052,.445)
    cyl(g,cable,x+.12,1.027,16.4+.022*s,.020,.067)
    cyl(g,zinc,x+.12,1.037,16.4+.022*s,.021,.009)
    mesh(g,wire,s<0?cable:0xb4241c,x,0,.022*s)
  }
  // Ventilated rear, power drop and disconnect box.
  box(g,zinc,c,1.424,16.745,.674,.612,.035)
  for(let k=0;k<7;k++) box(g,frame,c+.155,1.276+.041*k,16.77,.264,.019,.018)
  put(c-.136,1.446,16.765,.256,.153,0,855,448,522,312)
  put(c-.137,1.288,16.765,.236,.109,0,855,784,522,240)
  cyl(g,frame,x-.39,1.146,16.815,.027,.528)
  box(g,cream,x-.39,1.44,16.733,.361,.427,.207)
  box(g,dark,x-.39,1.44,16.851,.38,.44,.041)
  cyl(g,guard,x-.39,1.44,16.876,.115,.03,'z')
  cyl(g,0xcc2418,x-.39,1.44,16.917,.063,.061,'z')
  box(g,0xb21914,x-.39,1.447,16.961,.042,.161,.042).rotation.z=-.47

  // Reel, fairlead and parking shoe. The fixed supply pair enters the
  // hub from the right. The longer leads pay out from the left.
  box(g,frame,x-.555,1.34,16.67,.56,.846,.077)
  cyl(g,dark,x-.493,1.506,16.48,.145,.316,'z')
  for(const z of [16.287,16.608])cyl(g,dark,x-.493,1.506,z,.205,.026,'z')
  cyl(g,frame,x-.493,1.506,16.264,.17,.022,'z')
  put(x-.493,1.506,16.25,.237,.142,pi,855,448,522,312)
  for(let j=0;j<6;j++) {
    const a=j*pi/3
    cyl(g,zinc,x-.493+.188*Math.cos(a),1.506+.188*Math.sin(a),16.271,.008,.012,'z')
  }
  box(g,frame,x-.735,1.505,16.395,.172,.151,.15)
  box(g,dark,x+guideX,guideY+.09,16.316,.13,.124,.305)
  box(g,zinc,x+guideX,guideY+.09,16.157,.112,.105,.018)
  for(const s of [-1,1]) {
    const outlet=x+guideX+s*polePitch/2
    cyl(g,cable,outlet,guideY+.019,guideZ,.017,.038)
    cyl(g,s>0?0xb4241c:0x424d51,outlet,guideY+.008,guideZ,.0174,.007)
  }
  // The low socket grips the tip of the *same* keyed half as the truck.
  box(g,frame,x-.501,restY,16.485,.169,.152,.357)
  box(g,cable,x-.498,restY,16.258,.091,.115,.115)
  box(g,zinc,x-.497,restY,16.192,.093,.109,.017)
  box(g,dark,x-.549,restY,restZ,.019,.098,.069)
  box(g,0xffb414,x-.495,restY,16.18,.063,.018,.01)
  for(const s of [-1,1])cyl(g,frame,x-.497,restY+s*.038,16.181,.005,.008,'z')
}

// Share an emissive atlas between the cabinet panels, the fronts and
// backs of the large status strips, and the round recessed pilot lamps.
function displays(root,touch){
  const quads=[], stride=206, w=2048, h=stride*bays.length
  const map=chargerTexture(touch,w,h,()=>{})
  const ctx=map.image.getContext('2d')
  function put(i,x,y,z,wide,tall,yaw,u,du,round=false){
    const geo=round ? new T.CircleGeometry(wide/2,16) : new T.PlaneGeometry(wide,tall)
    const uv=geo.attributes.uv
    for(let k=0;k<uv.count;k++){
      uv.setXY(k,(u+2+uv.getX(k)*(du-4))/w,1-(i*stride+3+(1-uv.getY(k))*(stride-6))/h)
    }
    quads.push(geo.rotateY(yaw).translate(x,y,z))
  }
  for(const [i,{x}] of bays.entries()){
    put(i,x,2.038,16.491,2.18,.264,pi,0,1570)
    put(i,x,2.038,16.57,2.18,.264,0,0,1570)
    put(i,x+.353,1.59,16.302,.33,.158,pi,1576,425)
    put(i,x+.581,1.648,16.258,.037,.037,pi,2008,37,true)
  }
  const panel=new T.Mesh(mergeGeometries(quads),new T.MeshBasicMaterial({map,toneMapped:false}))
  panel.name='Live charger screens'
  root.add(panel)
  const prev=[]
  return (i,station)=>{
    const unit=station?.unit, state=station?.state||'standby'
    const pct=unit?Math.min(100,unit.sim.pack.charge):0
    const amps=Math.round(station?.amps||0)
    const volts=(station?.volts||0).toFixed(1)
    const soc=state==='full'?'100':Math.min(99.99,pct).toFixed(2)
    const key=[state,unit?.id,soc,amps,volts].join('/')
    if(prev[i]===key)return
    prev[i]=key
    const lit=state==='charging'?'#83f8c6':state==='full'?'#96deff':'#ffca69'
    const title=state.toUpperCase()
    ctx.save()
    ctx.translate(0,i*stride)
    function rect(x,y,dx,dy,c){
      ctx.fillStyle=c
      ctx.fillRect(x,y,dx,dy)
    }
    function text(v,x,y,px,c,limit){
      ctx.fillStyle=c
      ctx.font='bold '+px+'px Arial'
      ctx.fillText(v,x,y,limit)
    }
    rect(0,0,w,stride,'#10282d')
    rect(0,0,198,stride,amber)
    text(number(i),25,154,147,navy,151)
    rect(236,49,14,110,lit)
    text(title,277,144,117,lit,679)
    if(unit){
      text(unit.id,1008,89,72,white,192)
      text(soc+'%',1246,89,77,lit,282)
      rect(1010,122,512,32,'#41545b')
      rect(1010,122,pct*5.12,32,lit)
    }else{
      text('24/36 V',1100,144,114,'#d6e6e5',323)
      bolt(ctx,1494,104,116,amber)
    }
    rect(1576,0,425,stride,'#102326')
    text(title,1595,71,68,lit,377)
    text(unit?amps+' A   '+volts+' V':'24 / 36 V DC',1595,130,52,white,375)
    text(unit?unit.id+'   '+soc+'%':'READY',1595,186,51,lit,374)
    rect(2007,0,41,stride,lit)
    ctx.restore()
    map.needsUpdate=true
  }
}

// The hose is swept in cabinet coordinates. Carry the full parked pose
// (including roll and pitch) back through the same transform as the reel.
const inverseBank=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),-bayYaw)
export function cabinetPose(s) {
  if (!s) return null
  const {x,z}=bayLocal(s.o.x,s.o.z)
  const o=new T.Vector3(x,s.o.y,z), q=s.q.clone().premultiply(inverseBank)
  return {o,q,dock:s.dock,picker:s.picker,world:v=>v.clone().applyQuaternion(q).add(o)}
}
export function chargerArt(parent,touch=false) {
  const root=group(parent), g=group(root)
  root.name='Battery bay'
  const wire=supply(), labels=lettering(root,touch), draw=displays(root,touch)
  const jacket=new T.MeshStandardMaterial({vertexColors:true,roughness:.64})
  paint(root,touch)
  signBox(g,labels.put)
  steel(g)
  const circuits=bays.map(({x},i)=>{
    cabinet(g,x,wire,labels.put)
    const parked=chargerHalf(root)
    parked.position.set(x+restX,restY,restZ)
    parked.rotation.y=-pi/2
    bakeTrim(parked)
    const lead=mesh(root,cordGeometry(x,null),jacket,0,0,0)
    lead.name='Charger '+number(i)+' DC pair'
    const pos=new T.Vector3(), q=new T.Quaternion()
    let last=null
    draw(i,null)
    return station=>{
      draw(i,station)
      const s=station?.unit?.sim||null
      // Electrical readings update independently from the costly 3D cable.
      if(last===s&&(!s||(pos.equals(s.o)&&q.equals(s.q))))return
      if(s){pos.copy(s.o);q.copy(s.q)}
      last=s
      parked.visible=!s
      lead.geometry.dispose()
      lead.geometry=cordGeometry(x,cabinetPose(s))
    }
  })
  root.update=fleet=>{
    for(let i=0;i<circuits.length;i++)circuits[i](fleet?.chargers?.[i])
  }
  batch(g)
  labels.finish()
  const origin=bayWorld(0,0)
  root.position.set(origin.x,0,origin.z)
  root.rotation.y=bayYaw
  return root
}
