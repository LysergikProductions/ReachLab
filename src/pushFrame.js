// The fixed structure over the receiving doors is independent of the
// rolling hardware. +X faces the apron. The tracks climb towards -X.
import * as T from 'three'
import { box, decal, group, texture, batch, pi } from './art.js'
import { plates } from './warehouseArt.js'
import { depot } from './spec.js'
import { FRONT_X, REAR_X, railBase, PB, lanes } from './pushSpec.js'

const front=FRONT_X-.065, rear=REAR_X, length=front-rear
const top=railBase.at(-1)+.83
const postOffset=2.26, opening=2*postOffset-.12
const orange=0xee6717, face=0xf47722, edge=0xff973a, shade=0xc64b10
const yellow=0xffc211, zinc=0x8a9092, dark=0x3a3934

function perforations(){
  // Regular pressed slots on the outside face of each roll-formed post.
  // Modelled in the finish so a long sight line doesn't need a mesh
  // for each of the 150 pairs of perforations on each post.
  const map=texture(240,102,(g,w,h)=>{
    const base=g.createLinearGradient(0,0,w,0)
    for(const [u,col] of [[0,'#be4b13'],[.04,'#fc8d3e'],[.07,'#ed6517'],
      [.7,'#f07122'],[.91,'#f47722'],[.98,'#f99554'],[1,'#d95311']])base.addColorStop(u,col)
    g.fillStyle=base
    g.fillRect(0,0,w,h)
    for (const x of [54,186]) for(const [offset,c] of [[3,'#ffa361'],[0,'#84330e'],[-2,'#552409']]){
      g.fillStyle=c
      g.beginPath()
      g.arc(x,36+offset,16,0,2*pi)
      g.fill()
      g.fillRect(x-10,36+offset,20,27)
      g.beginPath()
      g.arc(x,63+offset,10,0,2*pi)
      g.fill()
    }
  })
  map.wrapT=T.RepeatWrapping
  map.repeat.y=Math.round((top-.46)/.0508)
  return new T.MeshLambertMaterial({map})
}

function post(g,x,z,finish){
  const h=top-.018
  box(g,orange,x,.018+h/2,z,.12,h,.12)
  // The leading face and rolled edges sit inside the guard footprint.
  decal(g,finish,x+.0606,(top+.46)/2,z,.119,top-.46,pi/2)
  for(const s of [-1,1])box(g,shade,x-.038,.018+h/2,z+.0605*s,.014,h,.001)
  box(g,shade,x,top+.001,z,.116,.002,.119)
  box(g,dark,x,top+.0025,z,.100,.001,.103)

  // Anchor shoe and a formed yellow wrap standing off the frame.
  box(g,zinc,x,.009,z,.22,.018,.22,'metal')
  for(const s of [-1,1]){
    box(g,0xf8ac12,x,.239,z+s*.103,.204,.442,.014)
    box(g,dark,x-.084,.029,z+s*.078,.026,.022,.024,'metal')
    box(g,zinc,x+.1065,.104,z+s*.073,.007,.024,.024,'metal')
    box(g,zinc,x+.1065,.371,z+s*.073,.007,.024,.024,'metal')
  }
  box(g,yellow,x+.095,.239,z,.016,.442,.192)
  for(const y of [.042,.429])box(g,0xffd332,x+.106,y,z,.006,.027,.207)
}

function sideFrame(g,z,finish){
  post(g,front,z,finish)
  post(g,rear,z,finish)
  const x=(front+rear)/2
  for(let i=0;i<5;i++){
    const y=.34+(i+.5)*1.46
    const brace=box(g,orange,x,y,z,Math.hypot(length,1.46),.08,.08)
    brace.rotation.z=(i%2?-1:1)*Math.atan2(1.46,length)
  }
}

// The top seat follows the track incline over the 130 mm beam width.
// A horizontal seat would either float below the rail or cut through it
// by up to 4.06 mm. Keep the underside and the web horizontal.
function bearingSeat(reference){
  const geo=new T.BoxGeometry(1,1,1)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    if(p.getY(i)<0)continue
    p.setY(i,.5+(reference-.13*p.getX(i))*PB.grade/.012)
  }
  geo.computeVertexNormals()
  return geo
}
const frontSeat=bearingSeat(.065), rearSeat=bearingSeat(0)

function beam(g,x,y,z){
  // Channel with its web on the front face and both return flanges
  // underneath the rails. The lowest point is exactly y - 180 mm.
  box(g,face,x+.059,y-.09,z,.012,.156,opening)
  box(g,edge,x,y-.006,z,.13,.012,opening).geometry=x===front?frontSeat:rearSeat
  box(g,orange,x,y-.174,z,.13,.012,opening)
  for(const side of [-1,1]){
    const p=z+side*postOffset
    box(g,shade,x+.063,y-.099,p,.006,.215,.115)
    box(g,orange,x+.067,y-.099,p,.005,.215,.098)
    for(const h of [.044,.158]){
      box(g,0x9e431b,x+.071,y-h,p,.005,.034,.033)
      box(g,zinc,x+.076,y-h,p,.006,.021,.021,'metal').rotation.x=pi/4
    }
  }
}

function laneLabels(root){
  return plates(root,9,depot.docks.length,196,58,(g,i,j,w,h)=>{
    g.fillStyle='#f5f3e8'
    g.fillRect(0,0,w,h)
    g.fillStyle='#202a2c'
    g.font='900 40px Arial'
    g.textAlign='center'
    g.fillText(lanes[i*9+j].label,w/2,44)
  })
}

function clearance(g,z){
  const map=texture(896,106,(c,w,h)=>{
    c.fillStyle='#ffd33f'
    c.fillRect(0,0,w,h)
    c.fillStyle='#1a2021'
    for(const start of [0,w-121])for(let j=0;j<2;j++){
      const x=start+58*j
      c.beginPath()
      c.moveTo(x+31,0)
      c.lineTo(x+59,0)
      c.lineTo(x+28,h)
      c.lineTo(x,h)
      c.fill()
    }
    c.textAlign='center'
    c.font='900 80px Arial'
    c.fillText('RACK   '+(railBase[0]-.18).toFixed(2)+' m',w/2,81,w-260)
  })
  const label=new T.MeshLambertMaterial({map})
  for(const k of [-1,1])decal(g,label,FRONT_X+.002,railBase[0]-.091,z+.7*k,1.003,.118,pi/2)
}

function stopPanel(g,z){
  // The photographed sign hangs over the passage between 09 and 10.
  const y=4.44
  const paint=texture(384,384,(c,w,h)=>{
    c.fillStyle='#f2f0e2'
    c.fillRect(0,0,w,h)
    for(const [radius,colour] of [[192,'#be251a'],[187,'#fffced'],[180,'#c92d1c']]){
      c.fillStyle=colour
      c.beginPath()
      for(let j=0;j<8;j++){
        const a=pi/8+j*pi/4
        c.lineTo(w/2+radius*Math.cos(a),h/2+radius*Math.sin(a))
      }
      c.closePath()
      c.fill()
    }
    c.fillStyle='#fffcf2'
    c.textAlign='center'
    c.font='900 119px Arial'
    c.fillText('STOP',w/2,235,w*.786)
    c.fillStyle='#66625e'
    for(const a of [16,w-16])for(const b of [16,h-16]){
      c.beginPath()
      c.arc(a,b,4,0,pi*2)
      c.fill()
    }
  })
  const span=depot.docks[9]-depot.docks[8]-2*postOffset-.12
  box(g,orange,front,railBase[1]-.068,z,.080,.08,span)
  for(const d of [-.4,.4])box(g,zinc,front,y+.626,z+d,.026,.102,.043,'metal')
  box(g,0xaaa99e,FRONT_X-.035,y,z,.070,1.15,1.15)
  decal(g,new T.MeshLambertMaterial({map:paint}),FRONT_X+.001,y,z,1.15,1.15,pi/2)
}

export function pushFrame(parent){
  const root=group(parent), finish=perforations(), labels=laneLabels(root)
  root.name='Over-door push-back structure'
  for(const z of depot.docks){
    for(const s of [-1,1])sideFrame(root,z+s*postOffset,finish)
    for(const y of railBase){
      beam(root,front,y,z)
      beam(root,rear,y+(FRONT_X-rear)*PB.grade,z)
    }
  }
  for(const [i,l] of lanes.entries())
    labels.add(l.door-1,i%9,FRONT_X+.002,l.y-.11,l.z,pi/2,.247,.073)
  clearance(root,depot.docks[1])
  stopPanel(root,(depot.docks[8]+depot.docks[9])/2)
  batch(root)
  labels.finish()
  return root
}
