// Four parking positions share a freestanding bank of 36 V chargers.
// The cables are docked in their cradles. No cable is attached to a truck.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { batch, box, cyl, decal, group, mesh, pi, rng, rod, texture } from './art.js'

const dark=0x1c2731, frame=0x445665, zinc=0x9ba8b2, cream=0xe3e7df,
      guard=0xffb414, teal=0x007c78, cable=0x191d21
const navy='#102932', amber='#ffbe22', white='#f9ffff'
const number=i=>'0'+(i+1)

function bolt(ctx,x,y,s,c) {
  ctx.fillStyle=c
  ctx.beginPath()
  for (const [u,v] of [[.15,-.5],[-.32,.09],[-.05,.09],[-.17,.5],[.34,-.12],[.05,-.12]])
    ctx.lineTo(x+s*u,y+s*v)
  ctx.closePath()
  ctx.fill()
}

// One opaque sign atlas keeps four different stall numbers, bilingual
// wayfinding and the repeated small cabinet artwork in one draw call.
function lettering(root) {
  const quads=[]
  const map=texture(2048,1024,g=>{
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
    text('BAY   01–04',1464,232,76,white,525)
    for (let i=0;i<4;i++) {
      const x=i*512
      rect(x,320,512,108,'#056961')
      rect(x,320,153,108,amber)
      text(number(i),x+23,407,90,navy,108)
      text('36 V',x+193,398,66,white,166)
      for (let j=0;j<3;j++) rect(x+400+j*21,350,10,48,white)
    }
    // Black polycarbonate control panel. Standby LED below is separate.
    rect(0,448,490,576,'#1b2831')
    text('RW',24,510,48,amber)
    text('POWER   /   HF 36',127,507,36,white,331)
    rect(17,547,453,157,'#070f13')
    rect(43,578,249,89,'#487172')
    text('STANDBY',59,639,42,'#cefff5',215)
    for (let i=0;i<3;i++) {
      g.fillStyle=i===2?'#dd4435':'#7e9297'
      g.beginPath()
      g.arc(335+47*i,625,17,0,2*pi)
      g.fill()
    }
    text('36 V     •     CC / DC',37,770,31,white)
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
    text('RW    /    HF 36',880,853,55,navy)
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

function paint(root) {
  const map=texture(2048,840,(g,w,h)=>{
    const random=rng(189)
    g.fillStyle='#155d5880'
    g.fillRect(0,0,w,h)
    // From the front (+Z sightline), the low X end is on the right.
    for(let i=0;i<4;i++) {
      const x=(3-i)*512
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
    for(let i=0;i<=4;i++) {
      const x=12+506*i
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
  decal(root,m,7,.002,14.05,10,4.1,pi,-pi/2)
}

function signBox(g,put) {
  // The wayfinding box is entirely over the rack, clear of the stalls.
  box(g,dark,7,5.55,16.55,9.94,1.5,.86)
  for(const s of [-1,1]) {
    put(7,5.55,16.55+s*.434,9.8,1.43,s<0?pi:0,0,0,2048,300)
    put(7+s*4.974,5.55,16.55,.786,1.43,s*pi/2,512,448,320,576)
    for (const x of [3,7,11]) {
      cyl(g,frame,x,9.29,16.55+s*.29,.016,5.98)
      cyl(g,zinc,x,6.355,16.55+s*.29,.046,.11)
      box(g,dark,x,12.19,16.55+s*.29,.32,.1,.14)
    }
  }
  for(let i=0;i<4;i++) {
    const x=3.25+i*2.5
    box(g,zinc,x,4.78,16.55,1.87,.05,.32)
    box(g,0xfffdeb,x,4.744,16.55,1.73,.036,.23,'lit')
  }
}

function steel(g) {
  // Two bumper rails, floor anchors and a rear cable tray.
  for(const z of [16.2,16.9]) {
    for(const y of [.19,.49]) box(g,guard,7,y,z,9.84,.125,.103)
    for(let i=0;i<5;i++) {
      const x=2.11+i*2.445
      box(g,frame,x,.022,z,.21,.044,.192)
      cyl(g,guard,x,.395,z,.071,.71)
      cyl(g,dark,x,.655,z,.072,.062)
      cyl(g,dark,x,.751,z,.069,.015)
      for(const d of [-1,1]) cyl(g,zinc,x+.078*d,.054,z+.061,.012,.02)
    }
  }
  for(let i=0;i<5;i++) {
    const x=2.11+i*2.445
    box(g,frame,x,.084,16.55,.15,.12,.65)
    box(g,frame,x,1.13,16.65,.103,2.09,.112)
    box(g,zinc,x,1.164,16.588,.068,1.956,.018)
    rod(g,frame,[x,.15,16.275],[x,.89,16.62],.082)
    box(g,zinc,x,1.05,16.526,.091,.066,.423)
  }
  for(const y of [1.04,1.756,2.129]) box(g,frame,7,y,16.735,9.88,.11,.086)
  box(g,zinc,7,.887,16.758,9.87,.1,.095)
  for(const y of [.97,1.836]) cyl(g,zinc,7,y,16.84,.022,9.88,'x')
}

function leads() {
  const path=new T.CatmullRomCurve3([
    [.12,1.07,16.4],[.12,.868,16.38],[.047,.705,16.34],[-.126,.662,16.34],
    [-.24,.824,16.33],[-.31,1.545,16.33],[-.414,1.675,16.33],
    [-.566,1.697,16.33],[-.673,1.62,16.33],[-.734,1.466,16.33],
    [-.75,1.315,16.33]
  ].map(p=>new T.Vector3(...p)))
  return new T.TubeGeometry(path,40,.016,8,false)
}

function cabinet(g,x,i,wire,put) {
  const c=x+.283
  box(g,teal,x,2.038,16.535,2.25,.29,.063)
  put(x,2.038,16.5,1.23,.26,pi,512*i,320,512,108)
  put(x,1.984,16.57,.797,.168,0,512*i,320,512,108)
  box(g,cream,c,1.456,16.527,.72,.799,.403)
  box(g,dark,c,1.459,16.324,.697,.76,.03)
  box(g,teal,c+.3,1.462,16.30,.062,.745,.026)
  put(c-.024,1.457,16.305,.59,.694,pi,0,448,490,576)
  cyl(g,0xb7ffb3,c+.298,1.648,16.275,.015,.025,'z','lit')
  for(const s of [-1,1]) {
    box(g,frame,x+.93*s,2.118,16.63,.091,.097,.149)
    for(let k=0;k<6;k++)
      box(g,dark,c+.362*s,1.197+.036*k,16.522,.004,.016,.27)
    box(g,zinc,c+.244*s,1.051,16.516,.083,.052,.445)
    cyl(g,cable,x+.12,1.027,16.4+.022*s,.026,.067)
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

  // Hook and connector holster. Both insulated conductors are visible.
  box(g,frame,x-.555,1.405,16.67,.56,.728,.077)
  cyl(g,dark,x-.493,1.506,16.48,.177,.316,'z')
  cyl(g,dark,x-.493,1.506,16.273,.207,.034,'z')
  cyl(g,frame,x-.493,1.506,16.251,.17,.014,'z')
  put(x-.493,1.506,16.24,.237,.142,pi,855,448,522,312)
  box(g,dark,x-.748,1.16,16.454,.153,.255,.348)
  box(g,zinc,x-.75,1.254,16.326,.112,.153,.147)
  box(g,0xa62026,x-.75,1.2,16.246,.107,.04,.019)
  box(g,dark,x-.75,1.068,16.287,.18,.069,.086)
}

export function chargerArt(parent) {
  const root=group(parent), g=group(root)
  root.name='Battery bay'
  const wire=leads(), labels=lettering(root)
  paint(root)
  signBox(g,labels.put)
  steel(g)
  for(let i=0;i<4;i++) cabinet(g,3.25+2.5*i,i,wire,labels.put)
  batch(g)
  labels.finish()
  return root
}
