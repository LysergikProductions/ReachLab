// HD trailer interiors. Coordinates match the original salt trailer. The
// sprung body places them in the right bay along with its cargo deck.
import * as T from 'three'
import { box, cyl, mesh, roundBox, texture, batch, rng, pi } from './art.js'
import { van } from './shipment.js'

const { mouth, centre, length, inside, ceiling } = van
const mid = mouth - length/2, nose = mouth - length

// Share the exact fixture centres with the lighting pass. The twin tubes at
// door 07 are in one diffuser housing and share a single photometric centre.
function fixtures(door, color, power, offsets) {
  return offsets.map(d => Object.freeze({door, x:mouth-d, color, power}))
}
export const cabinLamps = Object.freeze([
  ...fixtures(2, 0xeaf4ff, .66, [2,6,10,14]),
  ...fixtures(5, 0xffdcac, .54, [2.5,8,13.5]),
  ...fixtures(7, 0xd4ecff, .82, [2,5,8,11,14]),
  ...fixtures(11,0xffcd90, .40, [4,12]),
])

export function vanRoof(g, door) {
  const lamps = cabinLamps.filter(l => l.door === door)
  const {color, power} = lamps[0]
  const lens = new T.MeshStandardMaterial({
    color:0x676458, emissive:color, emissiveIntensity:power*2.1, roughness:.32
  })
  const top = ceiling + .032
  // Extend the skin slightly below the 21 mm end and side caps so there
  // is no stripe of sky at the seam when sighting along the ceiling.
  box(g,0xd3dbdb,mid,ceiling+.040,centre,length,.042,2.60)
  for (let j=0;j<32;j++) {
    const x = mouth-.25-j*.5
    // Split the rib behind a long housing to avoid intersecting the lens.
    if (door===2 && lamps.some(l=>Math.abs(x-l.x)<.38)) {
      for (const s of [-1,1]) box(g,0x879399,x,top-.009,centre+s*(inside+.20)/4,.045,.018,(inside-.20)/2)
    } else box(g,0x879399,x,top-.009,centre,.045,.018,inside)
  }
  const dome = door===5 || door===11, oval = door===11
  const glass = dome && new T.SphereGeometry(1,24,6,0,2*pi,pi/2,pi/2)
  for (const {x} of lamps) {
    if (dome) {
      const r = oval ? .073 : .099, stretch = oval ? 2.18 : 1
      const base = cyl(g,0x353a40,x,ceiling+.024,centre,r+.024,.016)
      const ring = cyl(g,0xa6b2b4,x,ceiling+.016,centre,r+.009,.009)
      base.scale.x *= stretch
      ring.scale.x *= stretch
      mesh(g,glass,lens,x,ceiling+.014,centre).scale.set(r*stretch,.014,r)
      for (const s of [-1,1])
        cyl(g,0x555759,x+s*(r+.015)*stretch,ceiling+.014,centre,.006,.006)
    } else {
      const twin = door===7, w=twin?.45:.78
      roundBox(g,0x66727c,x,ceiling+.022,centre,w,.020,.19,.009)
      box(g,0x283440,x,ceiling+.012,centre,w-.054,.005,.153)
      for (const o of twin ? [-.037,.037] : [0])
        roundBox(g,lens,x,ceiling+.006,centre+o,w-.067,.012,twin?.063:.137,.005)
      for (const s of [-1,1])
        box(g,0xb4bfc1,x+s*(w/2-.018),ceiling+.013,centre,.024,.010,.154)
    }
  }
  batch(g,false)
}

// Wheel tracks, fork scuffs and fasteners stay put when changing cameras.
function wear(g,w,h,rand,metal) {
  for (const z of [.13,.30,.438,.562,.70,.87]) {
    const y=z*h
    for (let i=0;i<70;i++) {
      g.fillStyle = rand()<.87 ? '#2b252010' : '#dacdbb14'
      g.fillRect(rand()*w-90,y+(rand()+rand()-1)*h*.051,65+rand()*310,.5+rand()*2.6)
    }
  }
  for (let i=0;i<95;i++) {
    const x=rand()*w, y=rand()*h
    g.strokeStyle = rand()<.45 ? '#1c161330' : metal ? '#edeff050' : '#f5d5943a'
    g.lineWidth = .4+rand()*1.6
    g.beginPath()
    g.moveTo(x,y)
    g.lineTo(x+rand()*125+20,y+(rand()-.5)*22)
    g.stroke()
  }
  const edges=g.createLinearGradient(0,0,0,h)
  for (const [at,a] of [[0,.63],[.055,.14],[.16,0],[.84,0],[.945,.14],[1,.63]])
    edges.addColorStop(at,'rgba(23,26,26,'+a+')')
  g.fillStyle=edges
  g.fillRect(0,0,w,h)
}

function timber(g,w,h,rand,door) {
  const ply = door===9, dark = door===11
  const rows = ply ? 2 : dark ? 19 : 14
  const wood = ply ? ['#947456','#a98762','#9a7a59','#977652'] :
    dark ? ['#70543d','#876348','#6b533f','#917558','#776554'] :
      ['#a67c53','#ba946d','#ae8860','#c69f73','#b58960']
  g.fillStyle='#44301f'
  g.fillRect(0,0,w,h)
  for (let j=0;j<rows;j++) {
    const d=h/rows, y=j*d
    for (let x=ply ? 0 : -rand()*360;x<w;) {
      const b=ply ? w/7 : 175+rand()*425
      g.fillStyle=wood[Math.floor(rand()*wood.length)]
      g.fillRect(x,y,b-1.6,d-1.2)
      g.fillStyle='#ffffff26'
      g.fillRect(x,y,b-1.6,.8)
      for (let k=0;k<d*5;k++) {
        const start=rand()*(b-4)
        g.fillStyle=rand()<.57 ? '#462e1b22' : '#e9d6b91c'
        g.fillRect(x+start,y+rand()*(d-2), Math.min(9+rand()*167,b-2-start),.4+rand())
      }
      x+=b
    }
    for (let x=ply ? 6 : 22;x<w;x+=ply ? w/14 : 52)
      for(let off=5;off<d;off+=ply ? 22 : d-10) {
        g.fillStyle='#d4b795'
        g.fillRect(x,y+off,2,2)
        g.fillStyle='#493e33'
        g.fillRect(x,y+off-.55,2,1.9)
      }
  }
}

function aluminium(g,w,h,rand,door) {
  const wide=door===2, tracks=wide?32:54
  for (let j=0;j<tracks;j++) {
    const d=h/tracks, y=j*d
    g.fillStyle = wide ? (j%3 ? '#9b9e9b' : '#a5a5a0') : (j%4 ? '#a1a9b0' : '#919fa9')
    g.fillRect(0,y,w,d+1)
    g.fillStyle=wide?'#555654':'#677178'
    g.fillRect(0,y,w,wide?2.1:1.1)
    g.fillStyle=wide?'#d4d5cd':'#d4dade'
    g.fillRect(0,y+(wide?2.1:1.1),w,.9)
    for (let k=0;k<105;k++) {
      g.fillStyle=rand()<.48 ? '#ffffff24' : '#30333525'
      g.fillRect(rand()*w,y+rand()*d,rand()*120+10,.7)
    }
  }
  for(const y of [5,h-6]) for(let x=16;x<w;x+=44) {
    g.fillStyle='#434a4d'
    g.fillRect(x,y,3,3)
    g.fillStyle='#b6bec3'
    g.fillRect(x+.5,y+.5,2,2)
  }
}

export function deckFinish(door) {
  const metal=door===2 || door===7, rand=rng(1299+door)
  const map=texture(2048,336,(g,w,h)=>{
    if (metal) aluminium(g,w,h,rand,door)
    else timber(g,w,h,rand,door)
    wear(g,w,h,rand,metal)
  })
  return new T.MeshStandardMaterial({map, roughness:metal?.62:.89,
    metalness:metal?.37:.025, bumpMap:map, bumpScale:metal?.0012:.0005})
}

// A folded sheet with real bevel normals. The interior high points coincide
// with the existing flat contact plane. All recesses run into the wall.
function folded(span,height,count,depth,outer) {
  const pos=[], uv=[], indices=[]
  const pitch = span/count, face = outer ? .003 : 0
  const shape = [[0,0],[.16,0],[.295,1],[.705,1],[.84,0],[1,0]]
  for (let i=0;i<count;i++) for (let j=1;j<shape.length;j++) {
    const n=pos.length/3
    for (const [phase,k] of [shape[j-1],shape[j]]) {
      const x=(i+phase)*pitch-span/2, z=-k*depth-face
      pos.push(x,-height/2,z, x,height/2,z)
      uv.push((i+phase)/8,0, (i+phase)/8,1)
    }
    if (outer) indices.push(n,n+1,n+2,n+2,n+1,n+3)
    else indices.push(n,n+2,n+1,n+2,n+3,n+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return geo
}

function enamel(outer) {
  const rand=rng(outer ? 146 : 641)
  const map=texture(384,512,(g,w,h)=>{
    g.fillStyle=outer ? '#924931' : '#c2bfb1'
    g.fillRect(0,0,w,h)
    for (let i=0;i<8;i++) {
      const x=i*w/8, d=w/8
      const crease=g.createLinearGradient(x,0,x+d,0)
      for (const [p,a] of [[0,0],[.16,.05],[.295,.17],[.5,.065],[.705,.17],[.84,.05],[1,0]])
        crease.addColorStop(p,'rgba(39,28,24,'+(outer?.17-a:a)+')')
      g.fillStyle=crease
      g.fillRect(x,0,d,h)
    }
    for (let j=0;j<400;j++) {
      g.fillStyle=rand()<.65 ? '#462a1c22' : '#ffffff1c'
      const x=rand()*w, y=h*(.56+.44*rand())
      g.fillRect(x,y,2+rand()*38,.4+rand()*1.45)
      if (j%3===0) g.fillRect(x,0,.7+rand(),rand()*h*.4)
    }
    const grime=g.createLinearGradient(0,0,0,h)
    for (const [p,c] of [[0,'#372b2355'],[.08,'#362a2100'],[.80,'#362a2100'],[1,'#34292074']])
      grime.addColorStop(p,c)
    g.fillStyle=grime
    g.fillRect(0,0,w,h)
  })
  map.wrapS=T.RepeatWrapping
  return new T.MeshStandardMaterial({map,roughness:.71,metalness:.17})
}

const oxide=0x86442e, primer=0x653927, cast=0x66413a, iron=0x3e474c
const half=inside/2
function corner(g,x,z,side) {
  for (const y of [-.01,ceiling+.007]) {
    box(g,cast,x,y,z,.17,.128,.104)
    const slot=cyl(g,0x241f1d,x,y,z+side*.052,.024,.004,'z')
    slot.scale.x*=1.82
  }
}

function doorLeaf(g,side,z) {
  const skin=z+side*.084
  const x=mouth-.72
  box(g,oxide,x,ceiling/2,skin,1.268,ceiling-.17,.041)
  for (const y of [.157,ceiling-.157])
    box(g,primer,x,y,skin+side*.029,1.265,.128,.025)
  for (const dx of [-.33,.33]) {
    const rod=skin+side*.049
    cyl(g,0x97a5ac,x+dx,ceiling/2,rod,.017,ceiling-.22)
    for(const y of [.185,1.03,1.83,ceiling-.185])
      box(g,iron,x+dx,y,rod,.082,.072,.045)
    box(g,0xbcc7c9,x+dx-.125,.96,rod+side*.024,.298,.027,.016)
  }
  for(let j=0;j<4;j++) {
    const y=.24+j*.768
    box(g,0x677176,mouth-.144,y,skin+side*.032,.218,.087,.018)
    cyl(g,0x465050,mouth-.044,y,skin+side*.033,.019,.11)
  }
}

export function containerShell({left,right,roof,end}) {
  const innerPaint=enamel(false), outerPaint=enamel(true)
  for (const outer of [false,true]) {
    const paint=outer ? outerPaint : innerPaint
    const sides=folded(length-.27,ceiling-.11,56,.041,outer)
    for (const [side,g] of [[-1,left],[1,right]]) {
      const wall=mesh(g,sides,paint,mid,ceiling/2+.01,centre+side*half)
      wall.rotation.y=side===1 ? pi : 0
      // Preserve independent wall culling in walking and orbit cameras.
      wall.name=outer?'Outer skin':'Inner liner'
    }
    const face=mesh(end,folded(inside,ceiling-.11,9,.043,outer),paint,nose,ceiling/2+.01,centre)
    face.rotation.y=pi/2
    const top=mesh(roof,folded(length,inside+.04,48,.023,outer),paint,mid,ceiling,centre)
    top.rotation.x=pi/2
  }
  for (const [side,g] of [[-1,left],[1,right]]) {
    const z=centre+side*(half+.033)
    for (const y of [.014,ceiling+.006]) box(g,oxide,mid,y,z,length,.105,.066)
    for (const x of [nose+.072,mouth-.072]) {
      box(g,primer,x,ceiling/2,z,.154,ceiling,.065)
      corner(g,x,z+side*.02,side)
    }
    doorLeaf(g,side,z)
    batch(g,false)
  }
  for (const y of [.014,ceiling+.006]) box(end,oxide,nose-.034,y,centre,.068,.105,inside)
  batch(end,false)
  batch(roof,false)
}

// Container floor, paired chassis rails and corner locks. Keep the deck
// height, dock lip seat, running gear and suspension of the original van.
export function containerBed(g) {
  box(g,primer,mid,-.062,centre,length,.050,inside+.007)
  for (const s of [-1,1]) {
    const z=centre+s*.52
    box(g,iron,mid,-.241,z,length,.212,.048)
    for (const y of [-.347,-.135]) box(g,0x354451,mid,y,z,length,.024,.163)
    const edge=centre+s*(half+.031)
    box(g,oxide,mid,-.073,edge,length,.084,.071)
    for (const x of [mouth-.088,nose+.088]) {
      box(g,0xe39f32,x,-.136,edge,.159,.073,.108)
      cyl(g,0x555956,x,-.139,edge+s*.06,.022,.082,'z')
      box(g,0xe39f32,x+.025,-.157,edge+s*.093,.089,.016,.014)
    }
    box(g,0x334553,mid,-.232,centre+s*1.21,length,.082,.063)
    for (let j=0;j<32;j++)
      box(g,j%2?0xdee1dc:0x993a2d,mouth-.25-j*.5,-.232,centre+s*1.244,.46,.049,.004)
  }
  for (const x of [mouth-.088,nose+.088,-20.1,-22.6,-26.1,-29.94])
    box(g,iron,x,-.223,centre,.173,.12,inside+.11)
}
