// Visible quick-disconnect, the two vehicle harnesses and the parking
// saddle. Conductor centre lines end at the matching strain reliefs.
import * as T from 'three'
import { group, box, cyl, roundBox, mesh, pi } from './art.js'
import { bakeTrim } from './trim.js'
import { joint, polePitch, tailToJoint, cableRadius } from './plugSpec.js'

const red=0xc12521, black=0x1b2023, sleeve=0x2a3137, gun=0x393e43,
  key=0x969e9e, bevel=0xb8c0ba, steel=0x8998a1, chrome=0xced5d6,
  positive=0xff5143, gold=0xefab27
const signs=[-1,1]
const conductor=sign=>sign>0?red:black

// 107.9 × 69.9 × 33.3 mm each, 182.6 mm mated, with an assumed 30 mm
// boot. A half rotated 180° about Y interleaves the two offset tongues.
// Origin is the lead end of the boots. +Z points out toward the cables.
export function plugHalf(parent,picker=false) {
  const key=picker ? red : 0x969e9e
  const g=group(parent)
  g.name=picker?'24 V keyed connector':'36 V keyed connector'
  roundBox(g,key,0,0,-.06735,.0333,.0699,.0747,.0034)
  for(const k of signs){
    const y=k*polePitch/2
    // Separate insulated halves with recessed, unsprung contact blades.
    roundBox(g,key,.0084,y,-.1204,.0161,.0337,.035,.0017)
    box(g,gun,.00024,y,-.12,.00035,.024,.032)
    box(g,chrome,-.00012,y,-.119,.00031,.013,.025,'metal')
    box(g,bevel,.01635,y,-.120,.0004,.025,.026)
    // Ribbed boot, keyed polarity collars, crimp ferrule and cable seal.
    cyl(g,sleeve,0,y,-.017,.014,.034,'z')
    cyl(g,black,0,y,-.002,.012,.005,'z')
    cyl(g,conductor(k),0,y,-.021,.01475,.010,'z')
    for(let j=0;j<3;j++)cyl(g,gun,0,y,-.005-j*.004,.0148,.002,'z')
    cyl(g,gun,0,y,-.0285,.0156,.003,'z')
    for(const side of signs) {
      const x=side*.0168
      // Recessed plus/minus and the raised lands alongside the sockets.
      cyl(g,sleeve,x,y,-.044,.009,.0009,'x')
      box(g,k>0?positive:bevel,side*.0174,y,-.044,.0008,.0025,.011)
      if(k>0)box(g,positive,side*.0174,y,-.044,.0008,.011,.0025)
      for(const d of signs)box(g,bevel,x,y+.0138*d,-.073,.001,.0027,.046)
      for(let j=0;j<4;j++)box(g,bevel,x,y,-.086-.004*j,.0011,.024,.0016)
      cyl(g,gun,x,0,k>0?-.048:-.076,.004,.001,'x')
      cyl(g,black,side*.01736,0,k>0?-.048:-.076,.00325,.0004,'x')
    }
  }
  box(g,gun,.0083,0,-.117,.014,.0012,.024)
  return g
}

// Same removable half on the truck and in the empty bay's holster.
export function chargerHalf(parent,picker=false){
  const g=plugHalf(parent,picker)
  g.name='Charger plug'
  for(const sign of signs) {
    box(g,gun,-.029,0,-.065+sign*.021,.025,.014,.012)
    cyl(g,chrome,-.043,0,-.065+sign*.021,.004,.005,'x','metal')
  }
  roundBox(g,gold,-.049,0,-.065,.014,.019,.071,.005)
  return g
}

// Bulkhead penetrations and tinned clamping lands sit on different body
// panels. All conductor radii and contact planes are shared with the bank.
function gland(g,x,y,z,k){
  cyl(g,sleeve,x+.027,y,z,.0135,.048,'x')
  cyl(g,black,x,y,z,.0173,.014,'x')
  cyl(g,steel,x-.008,y,z,.016,.004,'x','metal')
  cyl(g,sleeve,x-.014,y,z,.0142,.009,'x')
  cyl(g,conductor(k),x-.0186,y,z,.012,.002,'x')
}
const curve=points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
function harness(g,k,points){
  const path=curve(points)
  mesh(g,new T.TubeGeometry(path,36,cableRadius,12,false),conductor(k),0,0,0)
}
function saddle(g,x,y,z,park){
  // Open-backed saddles. One captures the battery plug, the lower one
  // supports the disconnected vehicle connector until the driver returns.
  box(g,sleeve,-.512,y,z,.052,.074,.046)
  roundBox(g,gun,-.547,y,z,.031,.102,.068,.004)
  roundBox(g,sleeve,-.575,y,z,.023,.070,.045,.003)
  for(const side of signs) {
    const h=y+side*.039
    box(g,steel,x+.014,h,z,.060,.007,.038,'metal')
    roundBox(g,gun,x-.017,h-side*.004,z,.006,.015,.039,.002)
    cyl(g,steel,-.565,y+side*.042,z-.024,.005,.008,'x','metal')
    cyl(g,black,-.5695,y+side*.042,z-.024,.002,.002,'x')
  }
  if(park) {
    // Tapered mouth of the insulating parking cap.
    roundBox(g,black,x,y,z-.074,.048,.084,.037,.005)
    roundBox(g,sleeve,x,y,z-.088,.051,.087,.012,.003)
    roundBox(g,gold,x-.024,y,z-.073,.004,.048,.008,.0015)
    box(g,gun,x+.072,y,z-.078,.094,.054,.023)
  }
}
function fitting(dock,connected,picker){
  const g=new T.Group()
  const {x,y,z}=joint(dock,picker)
  const startZ=z-tailToJoint, endZ=z+tailToJoint
  const motorY=y-.119, parkedY=y-.238
  const caseX=picker?-.494:dock?-.527:-.537
  const supplyZ=picker?-.565:dock?-.852:-.596
  const driveZ=picker?-.080:dock?-.329:-.116
  // Potted supply on the battery hatch. The red conductor is always above
  // the black one at the mating plane. The pack itself stays in the truck.
  const face=plugHalf(g,picker)
  face.name='Battery plug'
  face.rotation.y=pi
  face.position.set(x,y,startZ)
  saddle(g,x,y,z-.055,false)
  saddle(g,x,parkedY,z+.044,true)
  // While charging, only the charger touches the battery. The handset at
  // the lower clip is on the unpowered controller harness.
  const truck=plugHalf(g,picker)
  truck.name='Truck plug'
  truck.position.set(x,connected?parkedY:y,endZ)
  if(connected)chargerHalf(g,picker).position.set(x,y,endZ)
  for(const k of signs) {
    const dy=k*polePitch/2, cy=y+dy
    gland(g,picker?-.458:caseX,cy,supplyZ,k)
    harness(g,k,[
      [picker?-.471:caseX-.013,cy,supplyZ],[caseX-.032,cy-.001,supplyZ+.002],
      [x+.012,cy-.006,supplyZ+.019],[x+.003,cy-.008,startZ-.046],
      [x,cy-.002,startZ-.021],[x,cy,startZ+.002],
    ])
    const h=motorY+dy, dir=connected?-1:1
    gland(g,caseX,h,driveZ,k)
    // Both placements of the motor half use a mirrored service loop.
    // Splay the legs laterally through the bend to separate the conductors.
    const bend=x-.003-.016*k
    harness(g,k,[
      [caseX-.013,h,driveZ],[caseX-.025,h,driveZ],
      [bend+.011,h+.017*dir,driveZ-.024+.010*k],[bend,h+.059*dir,driveZ-.048+.009*k],
      [bend+.002,h+.094*dir,endZ+.074],[x-.006*k,h+.115*dir,endZ+.047],
      [x,h+.119*dir,endZ+.023],[x,h+.119*dir,endZ-.002],
    ])
  }
  bakeTrim(g)
  g.name=(picker?'5500':dock?'4250':'7500')+(connected?' • battery to charger':' • battery to traction bus')
  return g
}

// The live truck can also stand in for a parked one when viewed close up.
// Cache four rigid templates, with no geometry allocations on charge ticks.
const templates=[]
export class BatteryLeads {
  constructor(parent){
    this.root=group(parent)
    this.root.name='36 V • battery leads and disconnect'
    this.parts=[]
  }
  update(s){
    const connected=s.chargingBay!=null
    const id=(s.picker?4:s.dock?2:0)+(connected?1:0)
    if(this.id===id)return
    this.id=id
    templates[id]??=fitting(!!s.dock,connected,s.picker)
    const part=this.parts[id]??=templates[id].clone()
    this.root.clear()
    this.root.add(part)
  }
}
