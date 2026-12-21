// Parked tri-axle van. Open the wall for the camera only.
// All truck, door, cargo and trailer contacts live in the physics world.
import * as T from 'three'
import { group, box, cyl, decal, sign, texture, batch, rng, pi } from './art.js'
import { van, vans } from './shipment.js'
import { warehouse } from './spec.js'
import { REAR_X } from './pushSpec.js'
import { joint, bedAt } from './dockSurface.js'

const {mouth, centre, length:depth, inside, opening:rearClear, ceiling:headroom} = van
const length = 16.1544
const mid = mouth - depth / 2, nose = mouth - depth
const zinc = 0x94a3af, dark = 0x283442, rubber = 0x1c222a, yellow = 0xfdb928
const paint = map => new T.MeshStandardMaterial({map, roughness: 0.91, metalness: 0.04})
const number = i => String(i).padStart(2, '0')

// The two banks flank a working lane. A 3.7 m break across both rows
// leaves the straight approach from the trailer open after staging.
function bank(o, row, half) {
  const n = 6, pitch = 1.38, w = pitch*n, d = 1.55
  const markings = texture(1920, 208, (g,width,height)=>{
    g.scale(width / w, height / 1.8)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.font = '700 0.275px Arial'
    const bg = '#324e58', line = '#fff5c6'
    for (let i=0;i<n;i++) {
      g.save()
      g.translate((i+0.5)*pitch,0)
      g.fillStyle = '#526673'
      g.globalAlpha = 0.28
      g.fillRect(-pitch/2,0,pitch,d)
      g.globalAlpha = 0.92
      g.lineWidth = 0.045
      g.strokeStyle = line
      g.beginPath()
      g.moveTo(-pitch/2+0.22,d-0.03)
      g.lineTo(-pitch/2+0.014,d-0.03)
      g.lineTo(-pitch/2+0.014,0.03)
      g.lineTo(pitch/2-0.014,0.03)
      g.lineTo(pitch/2-0.014,d-0.03)
      g.lineTo(pitch/2-0.22,d-0.03)
      g.stroke()
      g.fillStyle = bg
      g.fillRect(-0.315,d-0.135,0.63,0.365)
      g.fillStyle = '#fffadc'
      g.fillText(number(half*n+(row ? 13+i : 6-i)), 0, d+0.07)
      g.restore()
    }
  })
  const material = new T.MeshBasicMaterial({map:markings, transparent:true, depthWrite:false,
    polygonOffset:true, polygonOffsetFactor:-1})
  decal(o,material,row ? .998 : -4.4,.002,centre+(half ? 1 : -1)*(w/2+1.85),w,1.8,row ? -pi/2 : pi/2,-pi/2)
}

function woodFloor(g,w,h) {
  const rand = rng(537), plank = h / 15
  g.fillStyle = '#674f3a'
  g.fillRect(0,0,w,h)
  for (let k=0;k<15;k++) {
    const y = k*plank, planks = ['#b99975','#bb996f','#b28d62','#c1a37e','#bc9a71']
    for (let x=-rand()*380;x<w;) {
      const size = 235 + rand()*430
      g.fillStyle = planks[Math.floor(rand()*planks.length)]
      g.fillRect(x,y,size-1.5,plank-1.6)
      for(let i=0;i<140;i++) {
        g.fillStyle = rand()<0.5 ? '#784c2522' : '#fff2dc1f'
        const pos = x+rand()*size
        g.fillRect(pos,y+rand()*(plank-1.6),Math.min(20+220*rand(),x+size-pos),0.8+rand())
      }
      x+=size
    }
    for (let x=20;x<w;x+=52) {
      g.fillStyle = '#644b3d'
      for(const dz of [-5,5]) {
        g.beginPath()
        g.arc(x,y+plank/2+dz,0.82,0,pi*2)
        g.fill()
      }
    }
  }
  for(const z of [0.24,0.42,0.58,0.76]) {
    const y=h*z
    for(let i=0;i<90;i++) {
      g.fillStyle='#513b2c10'
      g.fillRect(rand()*w, y+18*(rand()-0.5), 400*rand(),2)
    }
  }
  // Junction shading against side rails, visible also in low graphics.
  const edge=g.createLinearGradient(0,0,0,h)
  for(const [at,alpha] of [[0,0.72],[0.065,0.15],[0.16,0],[0.84,0],[0.935,0.15],[1,0.72]])
    edge.addColorStop(at,'rgba(24,30,33,'+alpha+')')
  g.fillStyle=edge
  g.fillRect(0,0,w,h)
}

function liner(g,w,h) {
  const shade=g.createLinearGradient(0,0,0,h)
  shade.addColorStop(0,'#728492')
  shade.addColorStop(0.045,'#c0ced6')
  shade.addColorStop(0.35,'#d6dfe3')
  shade.addColorStop(0.87,'#b5c0c6')
  shade.addColorStop(1,'#879297')
  g.fillStyle=shade
  g.fillRect(0,0,w,h)
  const rand=rng(502)
  for(let i=0;i<190;i++) {
    g.fillStyle='#58657520'
    g.fillRect(rand()*w,h*(0.53+0.46*rand()),rand()*w/2,rand()*1.8+0.5)
  }
  g.fillStyle='#7f9099'
  g.fillRect(0,0,14,h)
  g.fillStyle='#e2e8ea'
  g.fillRect(13,0,1.25,h)
  for(let i=0;i<22;i++) {
    g.fillStyle='#394750'
    g.fillRect(5,6+i*23,5,11)
    g.fillStyle='#a1afb6'
    g.fillRect(2,6+i*23,1,2)
  }
}

function ceiling(o) {
  box(o,0xe5ecee,mid,headroom+0.042,centre,depth,0.042,2.60)
  for(let j=0;j<32;j++)
    box(o,zinc,mouth-0.25-j*0.5,headroom+0.009,centre,0.04,0.018,inside)
  for(let j=0;j<6;j++){
    box(o,0x728493,mouth-0.91-j*2.72,headroom+0.013,centre,0.86,0.015,0.198)
    box(o,0xf9fcff,mouth-0.91-j*2.72,headroom+0.005,centre,0.75,0.01,0.132,'lit')
  }
  batch(o,false)
}

function sideWall(g, side, mat) {
  const z=centre+side*inside/2
  const skin=centre+side*1.295
  box(g,0xeff2f3,mid,headroom/2,skin,depth,headroom,0.01)
  decal(g,mat,mid,headroom/2,z,depth,headroom,side===1?pi:0)
  box(g,zinc,mid,0.157,z,depth,0.307,0.014)
  box(g,0x586772,mid,0.305,z,depth,0.014,0.021)
  box(g,0xdfe8e9,mid,0.319,z,depth,0.009,0.025)
  box(g,0x889ca9,mid,headroom-0.042,skin,depth,0.084,0.047)
  box(g,dark,mid,headroom-0.09,z,depth,0.011,0.02)
  for(let j=0;j<16;j++) {
    const x=mouth-j-0.45
    box(g,0xc5d1d8,x,1.36,skin+side*0.007,0.018,2.6,0.01)
    box(g,0xe6ebf0,x,0.21,z-side*0.008,0.026,0.026,0.003)
    for(const y of [0.05,2.65]) box(g,zinc,x,y,skin+side*0.008,0.025,0.025,0.01)
    if (j%4===1) box(g,0xffc34b,x,2.742,skin+side*0.025,0.091,0.04,0.01,'lit')
  }
  // The rear swing doors are folded back along the outside.
  box(g,0xbac5cc,mouth-0.695,1.394,skin+side*0.06,1.27,2.79,0.047)
  for(const y of [0.1,2.68]) box(g,dark,mouth-0.695,y,skin+side*0.09,1.27,0.04,0.038)
  for (let k=0;k<4;k++) box(g,0x647787,mouth-0.125,0.245+0.747*k,skin+side*0.057,0.1,0.087,0.168)
  batch(g,false)
}

function landing(g, yard) {
  const floor = paint(texture(2048,336,woodFloor))
  // Leave a seat below the lip. With a high trailer and continuous mode,
  // the top of the steel may be slightly below the plane of the boards.
  const seat = mouth - joint.toe
  decal(g,floor,mid-seat/2,0,centre,depth-seat,inside,0,-pi/2)
  box(g,0x3b4b5b,mouth-length/2,-0.154,centre,length,0.216,2.6)
  // The axles and feet stay on the apron while the sprung box heaves.
  for(const sign of [-1,1]) {
    const z=centre+sign*1.29
    box(g,zinc,mouth-seat/2,-0.028,centre+sign*(inside+2.44)/4,seat,0.056,(inside-2.44)/2)
    for(const x of [-20.1,-21.35,-22.6]) {
      for (const offset of [0.188,0.49])
        cyl(yard,rubber,x,-0.86,z-offset*sign,0.476,0.29,'z')
      cyl(yard,zinc,x,-0.86,z-0.035*sign,0.28,0.060,'z')
      cyl(yard,dark,x,-0.86,z-0.013*sign,0.21,0.047,'z')
      cyl(yard,zinc,x,-0.86,z+0.016*sign,0.09,0.03,'z')
      for (let i=0;i<8;i++)
        cyl(yard,0xbfccd1,x+Math.cos(i*pi/4)*0.15,-0.86+Math.sin(i*pi/4)*0.15,z+sign*0.014,0.018,0.022,'z')
      cyl(yard,dark,x,-0.62,z-0.81*sign,0.127,0.38)
      cyl(g,rubber,x,-0.435,z-0.81*sign,0.161,0.38)
    }
    box(g,dark,-29.94,-0.55,z-0.34*sign,0.21,0.65,0.205)
    box(yard,0x657682,-29.94,-0.97,z-0.34*sign,0.168,0.65,0.164)
    box(yard,rubber,-29.94,-1.316,z-0.34*sign,0.39,0.057,0.36)
    box(g,zinc,mid,-0.074,z,depth,0.148,0.035)
    box(g,0xb3bec6,mid,0.023,z,depth,0.046,0.025)
    for (let j=0;j<32;j++)
      box(g,j%2?0xf1eff1:0xb92e27,mouth-0.25-j*0.5,-0.057,z+sign*0.019,0.46,0.05,0.004)
  }
  for (const x of [-20.1,-21.35,-22.6]) cyl(yard,dark,x,-0.86,centre,0.15,2.238,'z')
  box(g,0x6a7882,mouth-0.018,-0.079,centre,0.038,0.091,inside)
  batch(yard,false)
  batch(g,false)
}

function facade(g, sill) {
  // The shelter surrounds the real opening at the rear sill. Keep the
  // rubber skirt outside the clear width used by the collision model.
  const jamb=(3.36-rearClear)/2
  // Overlapping shelter flaps bridge the moving rear door and fixed lintel.
  box(g,0x212c37,mouth-0.06,3.635,centre,0.12,0.77,3.78)
  box(sill,0x26333e,mouth-0.20,headroom+0.435,centre,0.07,0.87,3.36)
  box(g,rubber,-17.6,3.914,centre,0.81,0.21,3.78)
  for(const side of [-1,1]) {
    const z=centre+side*(rearClear+jamb)/2
    box(g,rubber,-17.649,1.635,z,0.773,4.16,jamb)
    box(g,zinc,-17.223,2.08,centre+side*1.618,0.08,4.16,0.066)
    box(g,0x334351,-17.201,1.395,z-0.055*side,0.124,3.59,0.171)
    box(g,yellow,-17.134,1.395,z-0.102*side,0.007,2.75,0.032)
    box(g,0x172939,-17.17,2.405,centre+side*1.74,.158,.5,.194)
    box(g,zinc,-17.236,2.403,centre+side*1.625,.102,.166,.222)
    cyl(g,0x26443e,-17.06,2.52,centre+side*1.74,0.065,0.08,'x')
    cyl(g,0x46f6a0,-17.06,2.29,centre+side*1.74,0.065,0.08,'x','lit')
    box(g,0xe7a132,-17.17,3.02,centre+side*1.38,0.12,0.38,0.24)
  }
  // Bolt the cargo board to the rear push-back beam above the opening.
  box(g,dark,REAR_X+.074,3.27,centre,.018,.264,2.304)
  const header=texture(1088,182,(ctx,w,h)=>{
    ctx.fillStyle='#ffc245'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle='#191e22'
    for (const edge of [0, w-172]) for(let n=0;n<3;n++){
      const a=edge+52*n+14
      ctx.beginPath()
      ctx.moveTo(a+19,0);ctx.lineTo(a+45,0);ctx.lineTo(a+2,h);ctx.lineTo(a-24,h)
      ctx.fill()
    }
    ctx.font='700 56px Arial'
    ctx.textAlign='center'
    ctx.fillText('LOW CLEARANCE',w/2,75)
    ctx.font='bold 74px Arial'
    ctx.fillText('2.79 m',w/2,154)
  })
  // Mount the warning on the raised door above the collapsed mast sightline.
  decal(g,paint(header),-17.11,3.59,centre,2.46,0.41,pi/2)
  box(sill,yellow,mouth-0.147,3.12,centre,0.039,0.072,2.484)
  box(g,0x465661,-17.181,3.59,centre,0.064,0.445,3.218)
  for(let i=0;i<3;i++) box(g,0x94a4ac,-17.14,3.42+0.145*i,centre,0.023,0.127,3.151)
  box(sill,0x8f9ca7,mouth-0.08,headroom+0.018,centre,0.18,0.036,2.624)
  box(sill,0xfdf8e9,mouth-0.13,2.877,centre,0.08,0.032,1.72,'lit')
  for (let side of [-1,1]) box(sill,zinc,-18.06,headroom/2,centre+side*(inside+rearClear)/4,0.12,headroom,(inside-rearClear)/2)
  batch(g,false)
  batch(sill,false)
}

// Build and batch one shell. All vans share the same geometries, timber
// floor, liners and lighting materials. Each keeps its own transform.
function shell() {
  const template=new T.Group(), yard=group(template), entrance=group(template)
  const sill=group(template), deck=group(template), roof=group(template), end=group(template)
  const left=group(template), right=group(template)
  landing(deck,yard)
  facade(entrance,sill)
  ceiling(roof)
  const map=texture(96,512,liner)
  map.wrapS=T.RepeatWrapping
  map.repeat.x=32
  const linerMaterial=paint(map)
  sideWall(left,-1,linerMaterial)
  sideWall(right,1,linerMaterial)
  box(end,0xb5c4cd,nose-0.076,headroom/2,centre,0.152,headroom,2.60)
  box(end,0x647787,nose+0.002,0.201,centre,0.011,0.402,inside)
  for(let i=-2;i<=2;i++) box(end,zinc,nose,1.588,centre+0.491*i,0.009,2.37,0.044)
  batch(end,false)
  return {entrance,yard,sill,deck,roof,end,left,right}
}

const bayLabels = {
  2: ['SALT', '#075b65'],
  5: ['MIXED FREIGHT', '#254778'],
  7: ['OUTBOUND', '#176047'],
  9: ['OUTBOUND', '#176047'],
  11: ['CHEP PALLETS', '#154d99'],
}
class TrailerArt {
  constructor(scene, spec, portal, model) {
    // Mesh coordinates are relative to the original salt bay. Only the
    // local shell and running gear are repeated, never the staging lanes.
    const root=this.root=group(scene,0,0,spec.centre-centre)
    this.centre=spec.centre
    this.portal=portal
    const {entrance,yard,sill,deck,roof,end,left,right}=model
    this.entrance=entrance
    this.yard=yard
    this.body=group(root)
    root.add(entrance,yard)
    this.body.add(sill,deck,roof,end,left,right)
    this.sill=sill
    this.roof=roof
    this.nose=end
    this.side=[left,right]
    const door=number(spec.door)
    const [name, colour]=bayLabels[spec.door]
    const label=door+'   /   '+name
    root.name='Dock '+label
    const board=sign(label,colour,'#fafcff',9.4,'900')
    decal(this.entrance,board,REAR_X+.085,3.27,centre,2.256,.24,pi/2)
    decal(end,sign('53   /   0'+door,'#2c3b49','#fafcff',3.6),nose+0.008,2.254,centre,1.06,0.292,pi/2)
  }
  update(s) {
    // Pitch about this van's rear sill to match its moving floor contact.
    const { y, slope } = bedAt(s, this.centre)
    const angle = Math.atan(slope)
    this.yard.position.y = (s.cfg.trailerHeight || 0) * 0.001
    this.body.rotation.z = angle
    this.body.position.set(mouth * (1 - Math.cos(angle)), y - mouth * Math.sin(angle), 0)
  }
  frame(mode, eye, target) {
    const top = mode === 'Overhead'
    const outside = top || ((mode === 'Blades' || mode === 'Orbit') &&
      target.x < -12 && Math.abs(target.z-this.centre)<3.2)
    const atDoor = outside && !top &&
      ((target.x < -16.05 && eye.x > -19.3) || (eye.x < -17 && target.x > -19.3))
    this.portal.visible = this.sill.visible = this.entrance.visible = !top && !atDoor
    this.roof.visible = !outside || (!top && !atDoor && target.x > -15.5)
    this.nose.visible = !outside || (!top && eye.x > nose+0.05)
    for (let i=0;i<2;i++) {
      const side=i===0?-1:1
      this.side[i].visible = !outside ||
        (!top && (eye.z-this.centre)*side < 1.21)
    }
  }
}
export function trailers(scene, portals) {
  const model=shell()
  // Clone before fitting the unique signs. Keep one apron and one set of
  // numbered staging markings for the whole receiving floor.
  const models=vans.map((_,i)=>i===0 ? model :
    Object.fromEntries(Object.entries(model).map(([key,g])=>[key,g.clone()])))
  box(model.yard,0x808990,-38,-1.39,(warehouse.north+warehouse.south)/2,40,.09,warehouse.south-warehouse.north).castShadow=false
  for(const row of [0,1]) for(const half of [0,1]) bank(scene,row,half)
  return vans.map((spec,i)=>new TrailerArt(scene,spec,portals.get(spec.centre),models[i]))
}
