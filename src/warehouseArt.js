// Receiving is west. The floor is one continuously mapped slab, including
// the cut-outs in front of every dock and the fine grid around the drain.
import * as T from 'three'
import { box, cyl, rod, group, batch, pi, texture, decal, sign, rng } from './art.js'
import { warehouse, depot, drain, aisleCentres, bayWidth, levels, rackRuns as runs, door as opening } from './spec.js'
import { van, vans } from './shipment.js'
import { REAR_X } from './pushSpec.js'

const { west, east, north, south } = warehouse
const width = east - west, depth = south - north
const cx = (west + east) / 2, cz = (north + south) / 2
const steel = 0x536576, charcoal = 0x1f303c, amber = 0xffbd21, zinc = 0x8c9ba5
const zones = ['#007785', '#2458a0', '#ab4823']
const zone = i => zones[Math.floor(i / 5)]
const letter = i => String.fromCharCode(65 + i)
const number = n => String(n).padStart(2, '0')
// One high-resolution paint stamp for every exit. The small lettering
// would be only four texels high on the Low preset's warehouse slab.
export function aisleStops() {
  const map = texture(512, 96, (g, w, h) => {
    g.fillStyle = '#b33631'
    g.fillRect(0, 0, w, h)
    g.font = '900 94px Arial, sans-serif'
    g.textAlign = 'center'
    g.fillStyle = '#fff8e8'
    g.fillText('STOP', w / 2, 81, 178)
    // Light wear through to the concrete, shared across all instances.
    const random = rng(4250)
    g.fillStyle = '#999ea14d'
    for (let i = 0; i < 1100; i++)
      g.fillRect(random() * w, random() * h, .5 + random() * 2, 1 + random() * 2)
  })
  const strip = new T.PlaneGeometry(1.45, .28).rotateX(-pi / 2)
  const paint = new T.MeshLambertMaterial({
    map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  })
  const stops = new T.InstancedMesh(strip, paint, aisleCentres.length * runs.length * 2)
  stops.name = 'Rack aisle exits'
  stops.receiveShadow = true
  const matrix = new T.Matrix4()
  let slot = 0
  // Exiting along +X puts the driver's right at +Z. Reverse both the
  // offset and the lettering at the opposite end. The full strip stays
  // inside the rack run, leaving through traffic on the cross aisle clear.
  for (const z of aisleCentres) for (const [a, b] of runs) {
    for (const [end, direction] of [[a, -1], [b, 1]]) {
      matrix.makeRotationY(-direction * pi / 2)
      matrix.setPosition(end - direction * .32, 0, z + direction * .735)
      stops.setMatrixAt(slot++, matrix)
    }
  }
  return stops
}

export function floorTexture(low) {
  const size = low ? 2048 : 4096
  return texture(size, size, (g,w,h) => {
    const rand = rng(765)
    const patch = g.createImageData(w,64)
    const across = Float32Array.from({length:w},(_,i) => 1.6*Math.cos(i/w*380) + 1.4*Math.sin(i/w*55))
    for(let y=0;y<h;y+=64) {
      for(let j=0;j<64;j++) {
        const along = 1.5*Math.sin((y+j)/h*427)
        for(let i=0;i<w;i++) {
          const k = (j*w+i)*4
          const n = 151 + (rand()-.5)*15 + along + across[i]
          patch.data[k]=n
          patch.data[k+1]=n+5
          patch.data[k+2]=n+8
          patch.data[k+3]=255
        }
      }
      g.putImageData(patch,0,y)
    }
    g.scale(w/width,h/depth)
    g.translate(-west,-north)
    const line = (a,b,c,d,col,l=.07) => {
      g.strokeStyle=col
      g.lineWidth=l
      g.beginPath()
      g.moveTo(a,b)
      g.lineTo(c,d)
      g.stroke()
    }
    const print = (str,x,z,size,angle=0,col='#fffcf0da') => {
      g.save()
      g.translate(x,z)
      g.rotate(angle)
      g.fillStyle=col
      g.textAlign='center'
      g.textBaseline='middle'
      g.font='bold '+size+'px Arial'
      g.fillText(str,0,0)
      g.restore()
    }
    const yellow='#ffc336', ivory='#f5f4e5d9'
    for(let i=0;i<7800;i++) {
      const x=west+rand()*width,z=north+rand()*depth,r=.1+rand()**4*2.8
      const gr=g.createRadialGradient(x,z,0,x,z,r)
      gr.addColorStop(0,rand()>.5?'#433e3410':'#fffaee10')
      gr.addColorStop(1,'#d4c5bb00')
      g.fillStyle=gr
      g.fillRect(x-r,z-r,r*2,r*2)
    }
    // Cast-in concrete joints and variations from slab to slab.
    for(let x=west;x<=east;x+=5) {
      for(let z=north;z<=south;z+=5) {
        g.fillStyle=rand()>.5?'#fff6dc0a':'#23344109'
        g.fillRect(x,z,5,5)
      }
      line(x,north,x,south,'#d4d7d2',.036)
      line(x-.021,north,x-.021,south,'#576365',.022)
    }
    for(let z=north;z<=south;z+=5) {
      line(west,z,east,z,'#d4d7d2',.036)
      line(west,z-.021,east,z-.021,'#576365',.022)
    }
    // Soft occlusion under the perimeter and selective rack rows, including
    // the low preset and sections outside the local dynamic shadow map.
    for(const [x,z,dx,dz] of [[west,cz,1,0],[east,cz,-1,0],[cx,north,0,1],[cx,south,0,-1]]) {
      const f=g.createLinearGradient(x,z,x+dx*1.6,z+dz*1.6)
      f.addColorStop(0,'#102437aa')
      f.addColorStop(.25,'#23333926')
      f.addColorStop(1,'#22353500')
      g.fillStyle=f
      g.fillRect(west,north,width,depth)
    }
    for(const [i,z] of aisleCentres.entries()) for(const [a,b] of runs) {
      for(const side of [-1,1]) {
        const u=z+side*2.35
        const f=g.createLinearGradient(0,u-1.5,0,u+1.5)
        f.addColorStop(0,'#15262b00')
        f.addColorStop(.5,'#161e26a1')
        f.addColorStop(1,'#15262b00')
        g.fillStyle=f
        g.fillRect(a-.21,u-1.5,b-a+.42,3)
        line(a-.4,u-side*.84,b+.4,u-side*.84,yellow,.088)
        for(const x of [a-.4,b+.4]) line(x,u-side*.84,x,u+side*.68,yellow,.088)
      }
      for(const [x,d] of [[a-.93,1],[b+.93,-1]]) {
        g.fillStyle='#33445659'
        g.fillRect(x-.54,z-.64,1.08,1.28)
        print(letter(i),x,z,1.08,d*pi/2)
        for(const j of [-1,1]) line(x,z+.72*j,x,z+1.15*j,ivory,.08)
      }
    }
    for (const [i,z] of depot.docks.entries()) {
      g.fillStyle='#38495745'
      g.fillRect(west,z-1.95,6.48,3.9)
      for(const s of [-1,1]) line(west,z+1.95*s,-11.5,z+1.95*s,yellow,.105)
      for(let j=0;j<12;j++) line(-11.5,z-1.83+j*.308,-11.86,z-1.62+j*.308,yellow,.127)
      print(number(i+1),-12.4,z,1.08,-pi/2)
      // Leave the training area and the 24 salt staging spaces clear.
      if (i<3) continue
      for(const x of [-4.8,-3.14,-1.48,.18]) for(const dz of [-2.2,-.65,.9]) {
        for(const e of [0,1]) for(const k of [0,1]) {
          const xx=x+1.48*e, zz=z+dz+1.36*k
          line(xx,zz,xx+(1-2*e)*.26,zz,ivory,.047)
          line(xx,zz,xx,zz+(1-2*k)*.25,ivory,.047)
        }
      }
    }
    for(const x of [-10.9,-5.35,1.95,12.25]) line(x,-6,x,78,yellow,.092)
    for(let z=-6;z<77;z+=3) line(-8.125,z,-8.125,z+1.55,ivory,.08)
    for(const z of [-2,12,26,40,54,68]) {
      print('↑',-9.49,z,2.2)
      print('↓',-6.71,z+4,2.2)
    }
    // Pedestrian crossings lead to the end-wall exit lanes.
    for(const z of [-7.45,79.3]) {
      g.fillStyle='#2c394254'
      g.fillRect(-11,z-.83,23.4,1.66)
      for(let j=0;j<33;j++) {
        g.fillStyle=ivory
        g.fillRect(-10.87+j*.71,z-.74,.34,1.48)
      }
      for(const s of [-1,1]) line(-11,z+s*.95,12.4,z+s*.95,yellow,.102)
    }
    for(const z of [-5.48,77.43]) print('R E C E I V I N G',-1.6,z,.54)
    g.beginPath()
    g.arc(drain.x,drain.z,drain.r+.12,0,2*pi)
    g.lineWidth=.085
    g.setLineDash([.38,.2])
    g.strokeStyle=yellow
    g.stroke()
    g.setLineDash([])
    print('DRAIN   /   01',drain.x,drain.z+4,.435)
    // Faint paired tyre trails and scuffs on the central handling apron.
    for(let k=0;k<460;k++) {
      const x=west+rand()*(k<220?32:width), z=north+rand()*depth
      const r=.7+rand()*1.2,a=k*.437,b=a+rand()*2.2
      for(const off of [0,.82]) {
        g.beginPath()
        g.arc(x,z,r+off,a,b)
        g.strokeStyle='#382e2410'
        g.lineWidth=.06+rand()*.065
        g.stroke()
      }
    }
  })
}

// One sectional shutter serves both the closed and raised positions.
// Door dimensions are the clear panel, excluding guides and rubber seals.
const { width:doorWidth, height:doorHeight, post }=opening
// A shared vertical texture lets mipmaps filter seams and shallow ribs
// below a pixel, without layering parallel faces on the shutter.
let shutterFinish
function curtain(door) {
  if(!shutterFinish){
    const map=texture(16,7*256,(g,w,h)=>{
      g.fillStyle='#dadcd7'
      g.fillRect(0,0,w,h)
      for(let j=0;j<7;j++){
        const centre=(j+.5)*256
        g.fillStyle='#26313b'
        g.fillRect(0,centre-128,w,5)
        g.fillStyle='#f4f6ef'
        g.fillRect(0,centre-123,w,2)
        if(j===3)continue
        for(const side of [-1,1]){
          const y=centre+side*51
          g.fillStyle='#c4c9c8'
          g.fillRect(0,y-4,w,8)
          g.fillStyle='#ecede7'
          g.fillRect(0,y-4,w,2)
          g.fillStyle='#a9b1b1'
          g.fillRect(0,y+3,w,2)
        }
      }
    })
    // A depth tie with the projecting hinges or window belongs to the hardware.
    shutterFinish=new T.MeshStandardMaterial({map,metalness:.06,roughness:.83,depthFunc:T.LessDepth})
  }
  const y=doorHeight/2
  box(door,shutterFinish,.277,y,0,.106,doorHeight,doorWidth)
  // Raised hinges and a single glazed sight port with a rubber gasket.
  box(door,0x293035,.341,y,0,.022,.237,.475)
  box(door,0x141f29,.355,y,0,.008,.194,.432)
  box(door,0x425363,.361,y+.060,0,.004,.047,.426)
  box(door,0x728188,.362,y+.084,0,.005,.008,.426)
  for(let j=1;j<7;j++) for(const k of [-1,1]) {
    box(door,zinc,.34,j*doorHeight/7,k*1.17,.018,.108,.077)
    box(door,steel,.353,j*doorHeight/7,k*1.17,.016,.021,.093)
  }
  box(door,charcoal,.309,.029,0,.073,.055,doorWidth)
  box(door,amber,.345,.093,0,.014,.072,doorWidth-.042)
}

// All fixed hardware belongs to the wall sector. It stays put as the
// sprung trailer moves and follows the portal in the cutaway cameras.
function dockDoor(frame, index, open) {
  const id=number(index+1)
  const raised=3.05
  const top=raised+doorHeight+.16
  const shutter=group(frame,0,open?raised:0,0)
  shutter.name='Sectional door '+id
  curtain(shutter)

  // Frame origin is x = -17.54 m. Keep the dark fascia 40 mm proud
  // of the cladding so that its ends clear the 25 mm corrugations.
  const back=west-frame.position.x
  const jamb=(3.36-van.opening)/2
  box(frame,0x212c37,back-.04,3.625,0,.16,.75,3.75)
  box(frame,0x1c222a,-.192,3.914,0,.59,.21,3.78)
  box(frame,charcoal,-.055,doorHeight+.1,0,.51,.20,doorWidth+.44)
  for(const side of [-1,1]){
    const z=side*(van.opening+jamb)/2
    box(frame,0x1c222a,-.109,2.08,z,.773,4.16,jamb)
    box(frame,0x334351,.339,1.395,z-.055*side,.124,3.59,.171)
    box(frame,amber,.406,1.395,z-.102*side,.007,2.75,.032)
    // Guide channel and continuous lift cable beside the shutter.
    const rail=side*1.31
    box(frame,steel,.267,top/2,rail,.12,top,.068)
    box(frame,zinc,.339,top/2,rail,.028,top,.045)
    for(const h of [4.29,5.82])
      box(frame,steel,-.082,h,rail,.585,.085,.093)
    const drive=1.38*side
    box(frame,0x293741,.288,4.59,drive,.054,2.96,.092)
    for(const k of [-1,1])box(frame,zinc,.332,4.59,drive+.024*k,.016,2.88,.012)
    box(frame,0x313e49,.344,3.025,drive,.125,.423,.28)
    box(frame,0xe7a132,.37,3.02,drive,.12,.38,.256)
    box(frame,amber,.436,3.182,drive,.017,.032,.26)
    for(const y of [2.884,3.137])for(const k of [-1,1])
      box(frame,steel,.433,y,drive+.086*k,.009,.017,.017)
    // Matched red/green interlocks retain the operating state of the bay.
    const lamp=side*1.74
    box(frame,zinc,.304,2.403,side*1.625,.102,.166,.222)
    box(frame,0x172939,.37,2.405,lamp,.158,.5,.194)
    for(const [y,lit,colour,off] of [[2.52,!open,0xfc3732,0x382228],[2.29,open,0x46f6a0,0x0b483d]]){
      cyl(frame,0x0f151b,.459,y,lamp,.078,.032,'x')
      cyl(frame,lit?colour:off,.48,y,lamp,.063,.018,'x',lit?'lit':'')
      box(frame,0x172939,.472,y+.083,lamp,.093,.015,.164)
    }
    box(frame,steel,.278,top,drive,.268,.256,.218)
    cyl(frame,amber,.284,top,drive,.112,.184,'z')
  }
  cyl(frame,zinc,.284,top,0,.036,3.05,'z')
  cyl(frame,charcoal,.284,top,0,.08,1.25,'z')
  // Rear rack beam. Short boards leave the yellow lift covers visible.
  const face=REAR_X-frame.position.x+.074
  box(frame,0x283442,face,3.27,0,.018,.264,.918)
  const board=decal(frame,sign(id,'#075b65','#fafcff',3.7,'900'),face+.013,3.27,0,.89,.24,pi/2)
  // Keep the decal clear of its backing even on 16-bit depth buffers.
  board.material.polygonOffsetUnits=-2
  board.name='Dock number '+id
}

function dock(g, z, index, open) {
  const frame=group(g,-17.54,0,z)
  const waste = index === 11
  for(const side of [-1,1]) {
    cyl(frame,amber,.31,.53,side*post,.11,1.06)
    cyl(frame,steel,.31,.02,side*post,.172,.04)
    for(const h of [.748,.902]) cyl(frame,charcoal,.31,h,side*post,.112,.063)
  }
  // The compactor has a dedicated control panel and a closed rear wall.
  if (waste) return
  dockDoor(frame,index,open)
  box(frame,0x556975,-.322,1.33,2.13,.177,.5,.36)
  box(frame,0x284055,-.228,1.39,2.13,.019,.16,.28)
  box(frame,0xa0b5c3,-.406,3.08,2.13,.035,3,.038)
  for(const j of [-1,1]) cyl(frame,j<0?0xee4433:0x209357,-.199,1.205,2.13+j*.072,.041,.053,'x')
}

function exit(g,x,z,angle) {
  const d=group(g,x,0,z)
  d.rotation.y=angle
  box(d,charcoal,0,1.15,.06,1.246,2.3,.104)
  box(d,0x50748b,0,1.11,.12,1.098,2.22,.057)
  box(d,charcoal,0,1.621,.151,.436,.505,.023)
  box(d,0x8fa9b7,0,1.623,.167,.362,.438,.012)
  box(d,zinc,0,.995,.185,.89,.065,.071)
  box(d,charcoal,0,2.617,.082,1.06,.42,.129)
  decal(d,sign('EXIT','#0f8359','#ffffff',2.55),0,2.617,.156,1,.389)
}
function wayfinding(g) {
  // A painted depot name with two destination boards on each end wall.
  // From the dock apron, the battery island is opposite door 03.
  for(const [z,s] of [[north,1],[south,-1]]) {
    const p=group(g,-1,0,z)
    if (s<0) p.rotation.y=pi
    const mark = group(p,-7.01,5.54,.145)
    for(const [i,c] of [0xf9a924,0xcdd6db,0x395468].entries()) {
      box(mark,c,i*.627,0,0,.466,2.15,.041).rotation.z=-.406
    }
    // Sit on a continuous panel so wall ribs cannot obscure the vinyl.
    box(p,0xd5dadb,-.11,5.53,.089,16.62,2.74,.08)
    decal(p,sign('REACHWORKS','#d5dadb','#253f55',5.9,'900'),1.01,5.54,.142,12.48,2.18)
    const storage=s===1?'STORAGE   A–O   →':'←   STORAGE   A–O'
    const docks=s===1?'←   DOCKS   01–12':'DOCKS   01–12   →'
    for(const d of [-1,1]) {
      box(p,charcoal,d*s*4.09,3.37,.11,8.09,1.025,.067)
      decal(p,sign(d<0?docks:storage,'#153047','#ffffff',7.8),d*s*4.09,3.37,.157,7.99,.98)
    }
    for(const x of [-11.6,11.6]) exit(g,x,z,s===1?0:pi)
  }
  for (const z of [-10,31,73.6]) exit(g,east,z,-pi/2)
  for (const z of [8.5,15.5]) {
    const board=sign('BATTERY BAY    •    OPPOSITE  03','#163b43','#ffcb4b',8.5)
    const p=group(g,-17.45,3.52,z)
    box(p,charcoal,0,0,0,.077,.325,2.16)
    decal(p,board,.047,0,0,2.12,.279,pi/2)
  }
}

export function steelwork(o) {
  const g=group(o), portals=new Map()
  const cladding=0xd7dcdb, skirt=0x475e6e
  const westPanel=(o,a,b,cut=false) => {
    const mid=(a+b)/2,d=b-a
    const h=cut?4.01:0
    box(o,cladding,west-.12,6.15+h/2,mid,.24,12.3-h,d)
    if(!cut) {
      box(o,skirt,west,1.12,mid,.068,2.24,d)
      box(o,amber,west+.037,2.24,mid,.015,.096,d)
      box(o,charcoal,west+.041,.145,mid,.081,.29,d)
    }
  }
  // Batch each open doorway independently. Only its own surround should
  // disappear if the orbit camera passes through the receiving wall.
  let start=north
  for(const {centre:z} of vans) {
    const portal=group(o)
    portals.set(z,portal)
    westPanel(g,start,z-3.5)
    westPanel(portal,z-3.5,z-1.66)
    westPanel(portal,z+1.66,z+3.5)
    westPanel(portal,z-1.66,z+1.66,true)
    start=z+3.5
  }
  westPanel(g,start,south)
  function surround(z,half=3.51) {
    for(const [centre,portal] of portals) if(Math.abs(z-centre)<half) return portal
    return g
  }
  box(g,cladding,east+.12,6.15,cz,.24,12.3,depth)
  box(g,skirt,east,1.12,cz,.068,2.24,depth)
  box(g,amber,east-.037,2.24,cz,.015,.096,depth)
  box(g,charcoal,east-.041,.145,cz,.081,.29,depth)
  for(const side of [-1,1]) {
    const x=side<0?west:east,z=side<0?north:south
    box(g,cladding,cx,6.15,z+side*.12,width,12.3,.24)
    box(g,skirt,cx,1.12,z,width,2.24,.068)
    box(g,amber,cx,2.24,z-side*.037,width,.096,.015)
    box(g,charcoal,cx,.145,z-side*.041,width,.29,.081)
    for(let i=north+.24;i<south;i+=.469) {
      const bay=side<0 ? surround(i) : g
      const bottom=bay!==g && surround(i,1.66)!==g ? 4.01 : 2.29
      box(bay,0xb8c5c8,x,7.23+bottom/2-1.145,i,.05,12.17-bottom,.047)
    }
    for(let i=west+.24;i<east;i+=.469) box(g,0xb8c5c8,i,7.23,z,.047,9.88,.05)
    for(let i=-12.5;i<79;i+=7) {
      const sector=side<0 ? surround(i) : g
      box(sector,steel,x-side*.147,6.09,i,.299,12.18,.236)
      box(sector,zinc,x-side*.302,6.09,i,.044,12.18,.293)
      box(sector,amber,x-side*.284,.618,i,.14,1.236,.32)
      // The receiving wall is an opaque insulated panel. Brace between
      // the building columns clear of the opening and the door tracks.
      if (side<0) {
        if(i+7>south)continue
        const sign=Math.round((i+12.5)/7)%2?1:-1
        const lo=i+3.5+sign*3.32, hi=i+3.5-sign*3.32
        const f=portals.get(i+3.5) || g
        rod(f,0x3b424a,[x+.12,2.43,lo],[x+.12,12.02,hi],.147)
        for(const [y,v] of [[2.46,lo],[11.99,hi]]) {
          box(f,steel,x+.2,y,v,.029,.383,.38)
          for(const edge of [-1,1])box(f,zinc,x+.22,y+.112*edge,v,.017,.034,.034)
        }
        continue
      }
      box(g,steel,x-side*.083,8.83,i+3.5,.112,1.977,6.51)
      for(let k=0;k<6;k++) {
        box(g,0xe8f7ff,x-side*.164,8.83,i+.846+k*1.064,.061,1.785,.985,'lit')
        box(g,0xcde6f4,x-side*.199,8.13,i+.846+k*1.064,.018,.405,.986,'lit')
      }
    }
    for(let i=west+3;i<east-3;i+=6) {
      if (Math.abs(i+1)>9 && Math.abs(Math.abs(i)-11.6)>.7) box(g,steel,i,6.09,z-side*.144,.24,12.18,.29)
      box(g,steel,i,8.83,z-side*.087,5.61,1.977,.112)
      for(let j=-2;j<=2;j++) box(g,0xeaf9ff,i+j*1.094,8.83,z-side*.161,1.01,1.74,.066,'lit')
    }
    for(const y of [6.89,7.05,10.7]) box(g,zinc,x-side*.32,y,cz,.117,.096,depth)
  }
  box(g,0xc1ccd0,cx,12.3,cz,width,.1,depth)
  for (let z=north+2;z<south;z+=6) {
    for(const y of [11.05,12.06]) box(g,steel,cx,y,z,width,.143,.161)
    for(let j=0;j<60;j++) {
      const x=west+j*width/60
      rod(g,0x88979f,[x,j%2?11.06:12.07,z],[x+width/60,j%2?12.07:11.06,z],.091)
    }
    for(let x=west+3;x<east;x+=7) {
      box(g,0x485c6e,x,10.886,z,2.78,.183,.659)
      for(const s of [-1,1]) box(g,0xfffee9,x,10.773,z+.143*s,2.63,.059,.214,'lit')
    }
  }
  for(let x=west+1;x<east;x+=2) box(g,0x899da6,x,12.157,cz,.09,.147,depth)
  for(let x=west+4;x<east;x+=13) cyl(g,0xab3f32,x,10.574,cz,.052,depth,'z')
  for(const [i,z] of depot.docks.entries()) dock(portals.get(z) || g,z,i,portals.has(z))
  wayfinding(g)
  batch(g,false)
  for(const portal of portals.values()) batch(portal,false)
  return portals
}

// Each set of enamel plates uses one atlas. Repeated beam numbers and
// letters stay legible without hundreds of individual draw calls.
export function plates(parent, cols, rows, cw, ch, paint) {
  const map=texture(cw*cols,ch*rows,(g)=>{
    for(let i=0;i<rows;i++) for(let j=0;j<cols;j++) {
      g.save()
      g.translate(j*cw,i*ch)
      paint(g,i,j,cw,ch)
      g.restore()
    }
  })
  const pos=[],uv=[],indices=[]
  return {
    add(i,j,x,y,z,angle,w,h) {
      const k=pos.length/3,dx=w/2*Math.cos(angle),dz=-w/2*Math.sin(angle)
      const u0=(j+1/cw)/cols,u1=(j+1-1/cw)/cols
      const v0=1-(i+1-1/ch)/rows,v1=1-(i+1/ch)/rows
      pos.push(x-dx,y-h/2,z-dz,x+dx,y-h/2,z+dz,x+dx,y+h/2,z+dz,x-dx,y+h/2,z-dz)
      uv.push(u0,v0,u1,v0,u1,v1,u0,v1)
      indices.push(k,k+1,k+2,k,k+2,k+3)
    },
    finish() {
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
      geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
      geo.setIndex(indices)
      geo.computeVertexNormals()
      parent.add(new T.Mesh(geo,new T.MeshLambertMaterial({map,polygonOffset:true,polygonOffsetFactor:-2})))
    }
  }
}
function aisleLabels(parent) {
  const plate=plates(parent,5,3,248,320,(g,i,j,w,h)=>{
    const n=i*5+j
    g.fillStyle='#11293e'
    g.fillRect(0,0,w,h)
    g.fillStyle=zone(n)
    g.fillRect(0,0,w,65)
    g.fillStyle='#ffffff'
    g.textAlign='center'
    g.font='bold 33px Arial'
    g.fillText('A I S L E',w/2,45)
    g.font='900 247px Arial'
    g.fillText(letter(n),w/2,271)
    g.fillStyle='#ffbf28'
    g.fillRect(0,h-19,w,19)
  })
  const bay=plates(parent,18,15,104,38,(g,i,j,w,h)=>{
    g.fillStyle=zone(i)
    g.fillRect(0,0,w,h)
    g.fillStyle='#fcfdfb'
    g.font='bold 30px Arial'
    g.textAlign='center'
    g.fillText(letter(i)+'  '+number(j+1),w/2,30)
  })
  for (const [i,z] of aisleCentres.entries()) {
    for(const [side,[a,b]] of runs.entries()) {
      for(const s of [-1,1]) {
        const x=s<0?a:b
        plate.add(Math.floor(i/5),i%5,x+s*.115,4.22,z+s*2.35,s*pi/2,1.16,1.49)
        for(let j=0;j<9;j++) bay.add(i,side*9+j,a+(j+.5)*bayWidth,levels[1]-.064,z+s*1.766,s<0?0:pi,.294,.104)
      }
    }
  }
  plate.finish()
  bay.finish()
}

// Ten frames and nine bays on each side of a half aisle. Reuse the same
// batched meshes throughout the building. Slim lips, trim and fasteners
// are split off so they can be culled where they project below one pixel.
function rackSegment() {
  const root=new T.Group(), detail=group(root), basic=group(root)
  const navy=0x1d5080, beam=0xf6771f
  // Punched slot pairs on the roll-formed flanges. A repeating strip
  // preserves the recessed edges without one mesh for every perforation.
  const flange = texture(64,64,(g,w,h)=>{
    const steel=g.createLinearGradient(0,0,w,0)
    for (const [u,c] of [[0,'#163e6a'],[.08,'#5690b6'],[.16,'#2c6199'],
      [.83,'#265789'],[.94,'#437aaa'],[1,'#103461']]) steel.addColorStop(u,c)
    g.fillStyle=steel
    g.fillRect(0,0,w,h)
    for(const x of [20,44]) for(const d of [2,0]) {
      g.fillStyle=d?'#7394b3':'#0b2d49'
      g.beginPath()
      g.arc(x,22+d,6.7,0,2*pi)
      g.fill()
      g.fillRect(x-3.9,22+d,7.8,20)
    }
  })
  flange.wrapT=T.RepeatWrapping
  flange.repeat.y=97
  const perforated=new T.MeshLambertMaterial({map:flange})
  const tag = new T.MeshLambertMaterial({map:texture(128,64,(g,w,h)=>{
    g.fillStyle='#faf7e5'
    g.fillRect(0,0,w,h)
    g.fillStyle='#283e54'
    const rand=rng()
    for(let i=9;i<120;i+=2+rand()*4) g.fillRect(i,11,1+rand()*1.9,30)
    g.fillRect(10,49,72,4)
  })})
  for(const side of [-1,1]) {
    const z=side*2.35
    for(let i=0;i<=9;i++) {
      const x=i*bayWidth
      for(const s of [-1,1]) {
        box(basic,navy,x,3.69,z+s*.54,.096,7.38,.108)
        box(detail,perforated,x,3.69,z+s*.599,.078,7.38,.013)
        box(detail,0xe09e13,x,.216,z+s*.559,.165,.432,.181)
        box(detail,0x434952,x,.035,z+s*.56,.231,.07,.18)
      }
      for(const h of [1,3,5,7]) box(detail,zinc,x,h,z,.061,.061,1.02)
      for(let j=0;j<7;j++) rod(basic,0x768b9d,[x,j+.14,z+j%2-.5],[x,j+1.14,z-j%2+.5],.044)
      if(i===0 || i===9) {
        const out=i===0?-1:1
        box(basic,amber,x+out*.1,.3,z,.14,.56,1.36)
        box(basic,charcoal,x+out*.1,.426,z,.152,.085,1.362)
        for(const j of [-1,1]) box(detail,charcoal,x+out*.177,.205,z+.49*j,.018,.079,.079)
        if(out===side) box(basic,charcoal,x+out*.073,4.22,z,.072,1.51,1.18)
      }
      if(i===9) continue
      const centre=x+bayWidth/2
      for(const y of levels.slice(1)) {
        for(const s of [-1,1]) {
          box(basic,beam,centre,y-.063,z+s*.515,2.817,.126,.082)
          if (s!==side) {
            box(detail,0xffa741,centre,y-.012,z+s*.566,2.765,.024,.018)
            for(const p of [-1,1]) {
              box(detail,tag,centre+p*.68,y-.073,z+s*.56,.17,.078,.012)
              box(detail,0xe45910,centre+p*1.359,y-.067,z+s*.56,.092,.151,.027)
            }
          }
        }
        box(basic,0x91a1ac,centre,y-.024,z,2.74,.048,.96)
      }
    }
  }
  batch(basic)
  batch(detail)
  return root
}
export function racking(o) {
  const template = rackSegment(), sections=[]
  for(const z of aisleCentres) for(const [a,b] of runs) {
    const root=sections.length?template.clone():template
    root.position.set(a,0,z)
    o.add(root)
    const bounds=new T.Box3(new T.Vector3(a-.21,-.04,z-3.08),new T.Vector3(b+.21,7.4,z+3.08))
    sections.push({root,detail:root.children[0],bounds})
  }
  aisleLabels(o)
  return sections
}
