// Visible quick-disconnect, the two vehicle harnesses and the parking
// saddle. Conductor centre lines end at the matching strain reliefs.
import * as T from 'three'
import { group, box, cyl, roundBox, mesh, pi } from './art.js'
import { bakeTrim } from './trim.js'
import { batteryOutlet, chargingJoint, joint, polePitch, tailToJoint, cableRadius } from './plugSpec.js'

const red=0xc12521, black=0x1b2023, sleeve=0x2a3137, gun=0x393e43,
  steel=0x8998a1, chrome=0xced5d6,
  gold=0xefab27
const signs=[-1,1]
const jacket=color=>new T.MeshStandardMaterial({color,roughness:.44,metalness:.06})
const conductors=[jacket(0x25282c),jacket(0xc4322e)]

// The two holes in the central web go all the way through. A hexagonal
// counterbore on the nut side and a round seat on the screw side let
// the same housing take the charger handle or the retaining clip.
function web(depth,side=0) {
  const s=new T.Shape()
  s.moveTo(.031,-.009);s.lineTo(.094,-.009);s.lineTo(.094,.009);s.lineTo(.031,.009)
  s.closePath()
  for(const z of [.042,.082]){
    const hole=new T.Path()
    if(side>0){
      for(let i=0;i<=6;i++){
        const a=i*pi/3
        hole[i?'lineTo':'moveTo'](z+.006*Math.cos(a),.006*Math.sin(a))
      }
    }else hole.absarc(z,0,side ? .0058 : .0043,0,2*pi,false)
    s.holes.push(hole)
  }
  const geo=new T.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:6})
  return geo.translate(0,0,-depth/2).rotateY(pi/2)
}
const webCore=web(.015), nutSeat=web(.002,1), screwSeat=web(.002,-1)
const moulded=jacket(0xabb0b2)
const lowVoltage=jacket(0xb82d2c)

// 107.9 × 69.9 × 33.3 mm each, 182.6 mm mated, with a 30 mm strain relief.
// A half rotated 180° about Y interleaves the two offset tongues.
// Origin is the lead end of the boots. +Z points out toward the cables.
export function plugHalf(parent,picker=false) {
  const key=picker ? lowVoltage : moulded
  const g=group(parent)
  g.name=picker?'24 V keyed connector':'36 V keyed connector'
  mesh(g,webCore,key,0,0,0)
  mesh(g,nutSeat,key,.0085,0,0)
  mesh(g,screwSeat,key,-.0085,0,0)
  roundBox(g,key,0,0,-.098,.0333,.0699,.0134,.0014)
  // Open-sided nose with a divider and separate sprung silver contacts.
  box(g,key,.01545,0,-.1208,.0024,.0699,.0342)
  for(const y of [-.03375,0,.03375])box(g,key,.0078,y,-.1208,.0144,.0024,.0342)
  for(const k of signs){
    const y=k*polePitch/2
    box(g,gun,.0078,y,-.105,.0137,.031,.0017)
    box(g,steel,.005,y,-.116,.002,.019,.021,'metal').rotation.y=.29
    cyl(g,chrome,.002,y,-.127,.002,.019,'y','metal')
    box(g,chrome,.0045,y,-.131,.002,.019,.009,'metal').rotation.y=-.55
    // Twin round barrels with five narrow grip ribs and raised +/− marks.
    cyl(g,key,0,y,-.0615,.01525,.063,'z')
    for(let j=0;j<5;j++)cyl(g,key,0,y,-.035-j*.0125,.01645,.002,'z')
    for(const side of signs) {
      box(g,key,side*.015,y,-.053,.002,.002,.009)
      if(k>0)box(g,key,side*.015,y,-.053,.002,.011,.002)
    }
    cyl(g,black,0,y,-.017,.0127,.034,'z')
    cyl(g,sleeve,0,y,-.026,.014,.011,'z')
    for(let j=0;j<3;j++)cyl(g,gun,0,y,-.005-j*.005,.01345,.0018,'z')
  }
  return g
}

// Same removable half on the truck and in the empty bay's holster.
export function chargerHalf(parent,picker=false,side=-1){
  const g=plugHalf(parent,picker)
  g.name='Charger plug'
  for(const sign of signs) {
    box(g,gun,side*.026,0,-.062+sign*.020,.034,.014,.012)
    cyl(g,chrome,side*.043,0,-.062+sign*.020,.004,.005,'x','metal')
  }
  roundBox(g,gold,side*.049,0,-.065,.014,.019,.071,.005)
  return g
}

// A movable 24 V controller lead is specific to the order picker.
const curve=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
const parkBoot=()=>new T.Vector3(joint(false,true).x,.547,-.264)
const motorOutlet=()=>new T.Vector3(-.496,.693,-.233)
function pickerRuns(charging){
  const {x,y,z}=joint(false,true)
  const start=z-tailToJoint, end=z+tailToJoint
  const a=batteryOutlet(false,true), b=motorOutlet()
  const low=.683, left=start-.045, right=a.z-.004
  const sweep=right-left, depth=a.y-low
  const supply=signs.map(k=>{
    const gap=.013*k
    return curve([
      [a.x-.015,a.y,a.z+.018*k],[a.x-.026,a.y-.002,a.z+.017*k],
      [a.x-.037,a.y-.018,a.z+.015*k],
      [a.x-.038,low+depth*.50,right+gap],
      [a.x-.039,low+depth*.18-.007*k,right-sweep*.105+.011*k],
      [a.x-.042,low+depth*.026-.012*k,right-sweep*.316+.004*k],
      [a.x-.046,low-gap,right-sweep*.535],
      [a.x-.050,low+depth*.083-.011*k,left+sweep*.213-.006*k],
      [a.x-.053,low+depth*.275-.006*k,left+sweep*.061-.011*k],
      [x+.019,low+(y-low)*.587,left-gap],
      [x+.009,y-.038+.005*k,left+.003-.013*k],
      [x+.002,y-.009+.013*k,start-.031-.009*k],
      [x,y+polePitch*k/2,start-.014],
      [x,y+polePitch*k/2,start],
    ])
  })
  const park=parkBoot(), dz=b.z-end
  const drive=signs.map(k=>{
    const off=k*polePitch/2, boot=y+off
    const h=b.y+off, bow=x-.008-k*.0155
    if(charging){
      const drop=b.y-park.y
      return curve([
        [b.x-.015,h,b.z],[b.x-.029,h-.001,b.z],
        [x-.011+k*.014,h-.014,b.z-.019],
        [x-.015+k*.014,b.y-drop*.38+.009*k,b.z-.046-.013*k],
        [x-.007+k*.009,b.y-drop*.61,park.z-.020-.015*k],
        [x,park.y+.026,park.z-off-.003],
        [x,park.y,park.z-off],
      ])
    }
    return curve([
      [b.x-.015,h,b.z],[b.x-.028,h,b.z-.001],
      [bow+.009,h+.009,b.z-dz*.13],
      [bow,h+.042,b.z-dz*.29],
      [bow+.002,h+.089,b.z-dz*.50],
      [x-.006*k,h+.115,b.z-dz*.74],
      [x,boot,end+.016],[x,boot,end],
    ])
  })
  return {supply,drive}
}

// A shrink sleeve wraps *both* jackets. Sweep an obround between
// corresponding points rather than passing a tube through the bends.
function wrap(g,pair,from,to,colour,radius){
  const vertices=[],indices=[], steps=7, sides=14
  for(let i=0;i<=steps;i++){
    const t=from+(to-from)*i/steps
    const a=pair[0].getPoint(t), b=pair[1].getPoint(t)
    const across=b.clone().sub(a).normalize()
    const tangent=pair[0].getTangent(t).add(pair[1].getTangent(t)).normalize()
    const up=tangent.cross(across).normalize()
    for(let j=0;j<sides;j++){
      const side=j<7, angle=(side?-pi/2:pi/2)+(j%7)*pi/6
      const p=(side?b:a).clone().addScaledVector(across,radius*Math.cos(angle))
        .addScaledVector(up,radius*Math.sin(angle))
      vertices.push(...p.toArray())
      if(i){
        const m=i*sides+j,n=i*sides+(j+1)%sides
        indices.push(m-sides,n-sides,n,n,m,m-sides)
      }
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  mesh(g,geo,colour,0,0,0)
}

function gland(g,x,y,z,k){
  cyl(g,sleeve,x+.008,y,z,.0135,.030,'x')
  cyl(g,black,x,y,z,.0173,.014,'x')
  cyl(g,steel,x-.008,y,z,.016,.004,'x','metal')
  cyl(g,sleeve,x-.014,y,z,.0142,.009,'x')
  cyl(g,k>0?red:black,x-.0186,y,z,.012,.002,'x')
}
// Narrow folded clips support the fixed plug from the upper sill and the
// parking shoe from the rear cheek. Leave the space behind them clear for
// the pack leads, which run against the case rather than through the clips.
function mounts(g){
  const {x,y,z}=joint(false,true), rear=motorOutlet()
  const top=.982, rail=x+.019
  const post=z-.055
  box(g,gun,rail,(y+top-.033)/2,post,.005,top-y+.043,.037)
  box(g,gun,(rear.x+rail)/2,top,post,rear.x-rail+.014,.010,.038)
  for(const k of signs){
    cyl(g,chrome,rail-.004,top-.012,post+k*.010,.004,.004,'x','metal')
    box(g,steel,x,y+k*.038,post,.042,.005,.032,'metal')
    box(g,gun,x-.020,y+k*.033,post,.004,.013,.032)
  }
  const p=parkBoot()
  const clip=group(g,p.x,p.y,p.z)
  clip.rotation.x=-pi/2
  const d=rear.x-x
  // Rubber-lined blind cap for the isolated controller contacts.
  box(clip,gun,(d+.021)/2,0,-.100,d-.012,.056,.080)
  box(clip,gun,.019,0,-.104,.005,.077,.082)
  for(const k of signs){
    box(clip,steel,0,k*.038,-.070,.042,.005,.029,'metal')
    box(clip,gun,-.020,k*.033,-.070,.004,.013,.029)
    box(clip,sleeve,0,k*.038,-.124,.040,.005,.042)
    cyl(clip,steel,.014,k*.017,-.091,.004,.005,'x','metal')
  }
  box(clip,black,-.019,0,-.124,.004,.080,.042)
  roundBox(clip,gun,0,0,-.144,.043,.082,.009,.002)
  box(clip,gold,-.022,0,-.135,.002,.042,.005)
}
function pickerFitting(connected){
  const dock=false,picker=true
  const g=new T.Group()
  const {x,y,z}=joint(dock,picker)
  const a=batteryOutlet(dock,picker), b=motorOutlet()
  const face=plugHalf(g,picker)
  face.name='Battery plug'
  face.rotation.y=pi
  face.position.set(x,y,z-tailToJoint)
  mounts(g)

  // While charging, only the charger touches the battery. The handset at
  // the lower clip is on the unpowered controller harness.
  const truck=plugHalf(g,picker)
  truck.name='Truck plug'
  if(connected){
    truck.rotation.x=-pi/2
    truck.position.copy(parkBoot())
  }else truck.position.set(x,y,z+tailToJoint)
  if(connected)chargerHalf(g,picker).position.set(x,y,z+tailToJoint)
  const {supply,drive}=harnessRuns(dock,picker,connected)
  for(const [i,k] of signs.entries()){
    gland(g,a.x,a.y,a.z+k*.018,k)
    gland(g,b.x,b.y+k*polePitch/2,b.z,k)
    mesh(g,new T.TubeGeometry(supply[i],56,cableRadius,10),conductors[i],0,0,0)
    mesh(g,new T.TubeGeometry(drive[i],26,cableRadius,10),conductors[i],0,0,0)
  }
  wrap(g,supply,.594,.673,sleeve,.0125)
  wrap(g,supply,.606,.614,black,.0131)
  wrap(g,supply,.654,.662,black,.0131)
  wrap(g,supply,.277,.284,0x7f8081,.0126)
  bakeTrim(g)
  g.name='5500 • '+(connected?'battery to charger':'battery to traction bus')
  return g
}

// The 36 V trucks have a permanent inlet. Its mate hangs from the battery
// and changes position when it is transferred to the charger. Local +Z of
// the fixed half points into the truck (up on a Reach, down on a 4250).
function inlet(dock){
  const g=new T.Group(), p=joint(dock)
  g.name=dock?'4250 • drive inlet in mast recess':'7500 • drive inlet behind upper lip'
  const socket=plugHalf(g)
  socket.name='Truck plug'
  socket.rotation.x=dock?pi/2:-pi/2
  socket.position.copy(p)
  socket.position.y+=dock?-tailToJoint:tailToJoint
  const y=p.y+(dock?-.061:.061)
  box(g,gun,p.x-.019,y,p.z,.005,.084,.078)
  for(const k of signs){
    cyl(g,steel,p.x+.010,y+k*.020,p.z,.005,.004,'x','metal')
    box(g,sleeve,p.x-.005,y,p.z+k*.037,.030,.068,.005)
  }
  if(!dock){
    // Feed-throughs turn into the body above the recessed receiver.
    for(const k of signs){
      const z=p.z-k*polePitch/2
      cyl(g,black,p.x,1.021,z,.011,.025)
      cyl(g,sleeve,p.x,1.031,z,.015,.008)
    }
  }
  return bakeTrim(g)
}

// External portions only. The dock cable pair crosses the top of the
// black tray and folds into the upright plug. The Reach has enough free
// length to hang in a much deeper loop, entirely below the canopy.
export function harnessRuns(dock,picker,charging){
  if(picker)return pickerRuns(charging)
  const a=batteryOutlet(dock), p=charging?chargingJoint(dock):joint(dock)
  const supply=signs.map(k=>{
    const gap=.013*k, off=k*polePitch/2
    const head=[[a.x+.015,a.y,a.z+.018*k],[a.x+.023,a.y-.003,a.z+.017*k]]
    if(charging){
      // The two jackets rotate into the horizontal charging plug. Match
      // the slack to the length of each installed lead in its drive pose.
      const bend=p.z-tailToJoint
      if(dock){
        const h=k>0 ? .7026 : .6777
        return curve([...head,
          [a.x+.038,a.y-.026,a.z+.014*k],
          [.537+.011*k,.782,-.526+.010*k],
          [.546+.014*k,h+.041,-.546+.006*k],
          [.561+.014*k,h+.008,-.582+.005*k],
          [.582+.014*k,h,-.627+.003*k],
          [.601+.014*k,h+.014,-.677+.004*k],
          [.612+.014*k,h+.052,-.706+.008*k],
          [.613+.014*k,p.y-.060+.013*k,bend-.056+.003*k],
          [.608+.008*k,p.y-.017+.016*k,bend-.041+.002*k],
          [p.x+.002,p.y+off-.002,bend-.022],
          [p.x,p.y+off,bend-.012],[p.x,p.y+off,bend]
        ])
      }
      const h=k>0 ? .5597 : .5604
      return curve([...head,
        [a.x+.041,a.y-.033,a.z+.014*k],
        [a.x+.060+k*.009,a.y+(h-a.y)*.60,a.z-.019+k*.011],
        [a.x+.084+gap,h+.024,a.z-.072+.004*k],
        [p.x-.014+.020*k,h,(a.z+bend)*.5],
        [p.x+.015+.020*k,h+.018,bend+.044],
        [p.x+.031+.020*k,h+.058,bend-.004],
        [p.x+.028+gap,p.y-.036+k*.008,bend-.078-.009*k],
        [p.x+.007+.003*k,p.y+off-.004,bend-.028],
        [p.x,p.y+off,bend-.012],[p.x,p.y+off,bend]
      ])
    }
    if(dock){
      return curve([...head,
        [.516,.860-.009*k,-.554+.013*k],
        [.514,.834-gap,-.646],
        [.514,.818-gap,-.753],
        [.513,.821-gap,-.835],
        [.511,.828-gap,-.892],
        [.507,.817-.009*k,-.934+.012*k],
        [p.x,.793,p.z+off],
        [p.x,p.y+tailToJoint,p.z+off]
      ])
    }
    return curve([...head,
      [.524,.780,a.z+.014*k],
      [.521,.683,-.259+gap],
      [.518,.578-.004*k,-.275+.012*k],
      [.516,.519-.010*k,-.322+.008*k],
      [.514,.500-gap,-.393],
      [.513,.522-.011*k,-.463-.008*k],
      [.513,.581-.004*k,-.497-.012*k],
      [.515,.663,p.z-.014*k],
      [p.x,.736,p.z-off],
      [p.x,p.y-tailToJoint,p.z-off]
    ])
  })
  return {supply,drive:[]}
}
function tractionLead(dock,charging){
  const g=new T.Group(), a=batteryOutlet(dock)
  g.name=(dock?'4250':'7500')+(charging?' • battery to charger':' • battery to drive inlet')
  const p=charging?chargingJoint(dock):joint(dock)
  const face=plugHalf(g)
  face.name='Battery plug'
  face.position.copy(p)
  face.rotation.set(charging?0:dock?pi/2:-pi/2,pi,0)
  if(charging){
    face.position.z-=tailToJoint
    chargerHalf(g,false,1).position.copy(p).z+=tailToJoint
  }else face.position.y+=dock?tailToJoint:-tailToJoint
  // Silver extraction tab below the upper reveal on the 7500.
  if(!dock){
    const lift=group(face,-.020,0,-.062)
    for(const k of signs)cyl(lift,chrome,0,0,k*.020,.004,.014,'x','metal')
    box(lift,steel,-.004,0,0,.004,.021,.057,'metal')
    for(const k of signs)box(lift,steel,-.009,k*.017,.009,.006,.005,.048,'metal').rotation.x=k*-.48
    roundBox(lift,chrome,-.009,0,.032,.012,.065,.011,.003,'metal')
  }
  const {supply}=harnessRuns(dock,false,charging)
  const outlet=group(g);outlet.scale.x=-1
  for(const [i,k] of signs.entries()){
    gland(outlet,-a.x,a.y,a.z+k*.018,k)
    mesh(g,new T.TubeGeometry(supply[i],56,cableRadius,10),conductors[i],0,0,0)
  }
  if(!dock){
    wrap(g,supply,.386,.458,sleeve,.0125)
    wrap(g,supply,.392,.400,black,.0131)
    wrap(g,supply,.445,.454,black,.0131)
  }
  wrap(g,supply,.658,.668,0x898682,.0126)
  return bakeTrim(g)
}

// Reuse both plug poses and keep the body-mounted receiver in the scene
// when the battery tray is hidden. No allocations on charge ticks.
const fixed=[],templates=[]
export class BatteryLeads {
  constructor(parent){
    this.root=group(parent)
    this.root.name='Battery leads and disconnect'
    this.sockets=[]
    this.parts=[]
  }
  update(s){
    const connected=s.chargingBay!=null,dock=!!s.dock
    const id=(s.picker?4:dock?2:0)+(connected?1:0)
    if(this.id===id)return
    this.id=id
    this.root.clear()
    if(!s.picker){
      const index=Number(dock)
      fixed[index]??=inlet(dock)
      this.root.add(this.sockets[index]??=fixed[index].clone())
    }
    templates[id]??=s.picker?pickerFitting(connected):tractionLead(dock,connected)
    this.removable=this.parts[id]??=templates[id].clone()
    this.root.add(this.removable)
  }
}
