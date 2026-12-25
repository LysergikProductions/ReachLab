// ReachWorks 4250 — cantilever overhead guard. The production truck in
// Purple Wave EV1838 (C, F, G, Z, ZS) has one raked and one straight
// upright on the LEFT, with the opposite side of the cab entirely open.
// 2.235 m at the crown. Profiles, post sections and fasteners estimated.
import * as T from 'three'
import { group, mesh, roundBox, cyl, decal, texture, V, pi } from './art.js'
import { bakeTrim } from './trim.js'
import { dockTruck } from './spec.js'

const mat=(color,metalness=.28,roughness=.43)=>new T.MeshStandardMaterial({color,metalness,roughness})
const black=mat(0x22272d), side=mat(0x292f35), edge=mat(0x383f45),
  shade=mat(0x12161a), steel=mat(0x64717a,.57,.32), zinc=mat(0x929ca3,.57,.32)
const postX=-.449, slope=.385/.971, rake=Math.atan(slope)
const named=(g,n,...v)=>Object.assign(group(g,...v),{name:n})
const hex=new T.CylinderGeometry(1,1,1,6)
function bolt(g,x,y,z,r=.006,axis='y',dir=1){
  const mount=group(g,x,y,z)
  if(axis==='x')mount.rotation.z=-dir*pi/2
  else if(axis==='z')mount.rotation.x=dir*pi/2
  else if(dir<0)mount.rotation.x=pi
  cyl(mount,shade,0,r*.10,0,r*1.33,r*.22)
  cyl(mount,steel,0,r*.22,0,r*1.24,r*.12)
  mesh(mount,hex,steel,0,r*.56,0).scale.set(r,r*.56,r)
  mesh(mount,hex,shade,0,r*.848,0).scale.set(r*.48,.03*r,r*.48)
}
function finish(g){
  bakeTrim(g)
  const clean=p=>{
    for(const c of p.children.slice()) if(c.isGroup) {
      clean(c)
      if(!c.children.length) p.remove(c)
    }
  }
  clean(g)
}

function notice(rating=false){
  const map=texture(300,672,(ctx,w,h)=>{
    ctx.fillStyle=rating?'#c3c7c2':'#1b1f22'
    ctx.fillRect(0,0,w,h)
    ctx.fillStyle=rating?'#22282e':'#e15637'
    ctx.fillRect(5,5,290,74)
    ctx.font='900 39px Arial'
    ctx.fillStyle=rating?'#ffffff':'#15181a'
    ctx.fillText(rating?'REACHWORKS':'▲ WARNING',16,55,267)
    const lines=rating ? [
      ['MODEL','4250-C40TT'],['NOMINAL','1 814 kg'],['LOAD CENTRE','610 mm'],
      ['BATTERY','36 V'],['MODEL DATA','Simulation only']
    ]:[
      ['OPERATOR','Read the manual'],['CAPACITY','Check the plate'],
      ['MAST','Keep clear'],['OVERHEAD','Check clearance'],['COMPARTMENT','Stay inside']
    ]
    for(const [i,[a,b]] of lines.entries()){
      const y=127+114*i
      ctx.fillStyle=rating?'#333940':'#f5b22e'
      ctx.font='700 25px Arial';ctx.fillText(a,19,y,264)
      ctx.fillStyle=rating?'#171c20':'#eceeec'
      ctx.font='700 35px Arial';ctx.fillText(b,19,y+40,262)
      ctx.fillStyle=rating?'#676e74':'#515457';ctx.fillRect(18,y+60,264,3)
    }
  })
  return new T.MeshStandardMaterial({map,roughness:.55})
}

// Sweep the rolled cross-section vertically. The z skew keeps the end
// cuts level with the shoe and roof rather than cutting a rotated block
// through the lid. The normal depth of the raked post is 68 mm.
function upright(g,front) {
  const z=front?-.792:.099, y=front?1.154:1.094, k=front?slope:0
  const width=front?.092:.072, depth=front?.068:.066
  const cap=front?2.125:2.132
  const foot=named(g,front?'Front socket':'Aft socket',postX,y,z)
  const base=front?.138:.122, long=front?.160:.143
  roundBox(foot,shade,0,.002,0,base,.004,long,.002)
  roundBox(foot,black,0,.010,0,base-.001,.013,long-.001,.004)
  for(const i of [-1,1])for(const j of [-1,1])
    bolt(foot,i*(base/2-.015),.016,j*(long/2-.015),.008)
  for(const [a,b,w,d,r,c] of [
    [.016,.032,width+.019,depth+.018,.006,edge],
    [.032,cap-y,width,depth,.005,black],
    [cap-y-.041,cap-y+.023,width+.009,depth+.01,.005,side]
  ]){
    const R=4*9, pos=[], indices=[]
    for(const h of [a,b])for(let i=0;i<4;i++)for(let j=0;j<=8;j++) {
      const angle=(i-1+j/8)*pi/2
      const x=(i<2?1:-1)*(w/2-r)+r*Math.cos(angle)
      const t=((i===0||i===3)?-1:1)*(d/2-r)+r*Math.sin(angle)
      pos.push(x,h,h*k+t*Math.hypot(1,k))
    }
    for(let i=0;i<R;i++) {
      const j=(i+1)%R
      indices.push(i,i+R,j,j,i+R,j+R)
    }
    // Cap a raised socket and the offset shoulder. A dedicated vertex
    // ring gives the horizontal shoulders their own planar normals.
    pos.push(...pos)
    for(let i=1;i<R-1;i++){
      indices.push(2*R,2*R+i,2*R+i+1)
      indices.push(3*R,3*R+i+1,3*R+i)
    }
    const geom=new T.BufferGeometry()
    geom.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geom.setIndex(indices);geom.computeVertexNormals()
    mesh(foot,geom,c,0,0,0)
  }
  // Label flat against the inboard face. The controller-side monitor
  // attaches below the upper warning panel, separately from the guard.
  const h=(front?1.962:1.415)-y
  const plate=group(foot,width/2,h,k*h)
  if(front)plate.rotation.x=rake
  roundBox(plate,shade,.0007,0,0,.0015,.139,.056,.00065)
  decal(plate,notice(!front),.0017,0,0,.054,.121,pi/2)
  for(const j of [-1,1])cyl(plate,steel,.00175,.065*j,0,.0019,.001,'x')
  for(const j of [-1,1])bolt(foot,width/2+.004,cap-y-.018,k*(cap-y-.018)+j*.019,.006,'x')
}

// Crown as a continuous curved side profile on the two outside edges
// and a slimmer central longitudinal web. A long shallow arch turns
// down more sharply at the unsupported front lip.
const crown=z=>2.235-.072*Math.max(0,(-z-.255)/.610)**2-.012*Math.max(0,(z+.142)/.326)**2
function arch(parent,x,w,colour,drop){
  const side=new T.Shape()
  const steps=56
  for(let i=0;i<=steps;i++) {
    const z=-.863+1.045*i/steps
    if(i===0)side.moveTo(z*1000,1000*crown(z)-1.5)
    else side.lineTo(z*1000,1000*crown(z)-1.5)
  }
  for(let i=steps;i>=0;i--){
    const z=-.863+1.045*i/steps
    side.lineTo(z*1000,1000*(crown(z)-drop(z))+1.5)
  }
  side.closePath()
  const d=w*1000
  const geo=new T.ExtrudeGeometry(side,{depth:d-3,bevelThickness:1.5,bevelSize:1.5,bevelSegments:3})
  geo.translate(0,0,1.5-d/2)
  geo.rotateY(-pi/2)
  geo.scale(.001,.001,.001)
  mesh(parent,geo,colour,x,0,0)
}
function lattice(g){
  const loadZ=z=>Math.max(0,Math.min(1,(z+.75)/.27))
  arch(g,-.450,.088,black,z=>.068+.042*loadZ(z))
  arch(g,.481,.026,side,z=>.064+.024*loadZ(z))
  arch(g,.000,.018,black,z=>.055+.009*loadZ(z))
  // The ribs are welded edgewise on each side of the centre web.
  // Pressings neck down where they join the forward rounded frame.
  const span=[[-.406,-.009],[.009,.468]]
  for(const [i,z] of [-.841,-.723,-.598,-.472,-.345,-.218,-.091,.036,.159].entries()){
    const end=(i===0||i===8), t=end?.042:.013
    const h=end?.069:.049, y=crown(z)
    const pitch=Math.atan((crown(z+.001)-crown(z-.001))/.002)
    for(const [l,r] of span){
      const rib=group(g,(l+r)*.5,y,z)
      rib.rotation.x=-pitch
      roundBox(rib,end?black:side,0,-h/2,0,r-l,h,t,end?.004:.0018)
      for(const j of [-1,1]){
        const x=j*((r-l)*.5-.003)
        roundBox(rib,edge,x,-h*.54,0,.006,h*.75,t+.003,.0015)
      }
    }
  }
  // Close the outboard corners and both column pockets.
  for(const [y,z] of [[2.126,-.405],[2.130,.098]]){
    roundBox(g,black,postX,y,z,.101,.025,.127,.006)
    for(const k of [-1,1]){
      const x=-.397
      roundBox(g,edge,x,y+.018,z+.044*k,.009,.044,.017,.003)
      bolt(g,x+.004,y+.021,z+.044*k,.0055,'x')
    }
  }
}

// Aim the offset yoke at the truck centreline 3.4 m behind the bumper
// on level ground. The projected spot follows the lenses' actual +Z axis.
function workLight(g){
  const a=named(g,'Rear blue lamp',-.331,2.087,.107)
  const dx=-a.position.x, dz=dockTruck.rearEdge+3.4-a.position.z
  a.rotation.y=Math.atan2(dx,dz)
  roundBox(a,side,0,.064,.024,.095,.012,.049,.004)
  for(const sign of [-1,1]){
    const x=sign*.036
    roundBox(a,steel,x,.026,.004,.006,.071,.033,.003)
    cyl(a,black,sign*.032,0,.001,.009,.012,'x')
    bolt(a,x*1.09,0,.001,.007,'x',sign)
    bolt(a,x*.58,.058,.026,.006,'y',-1)
  }
  const head=group(a)
  head.rotation.x=Math.atan2(a.position.y,Math.hypot(dx,dz))
  roundBox(head,black,0,0,0,.067,.102,.065,.027)
  for(let j=-3;j<=3;j++)roundBox(head,edge,.007*j,0,-.032,.0036,.068,.017,.0017)
  roundBox(head,shade,0,0,.027,.065,.102,.019,.009)
  roundBox(head,steel,0,0,.037,.054,.093,.006,.003)
  roundBox(head,black,0,0,.04,.051,.09,.004,.002)
  const optics=named(head,'Blue spot optics',0,0,.046)
  const lens=new T.MeshStandardMaterial({color:0x152963,emissive:0x276aff,emissiveIntensity:0,metalness:.21,roughness:.18})
  optics.setActive=on=>{lens.emissiveIntensity=on?2.4:0}
  const glass=new T.SphereGeometry(1,24,14)
  for(const k of [-1,1]){
    const y=.021*k
    cyl(head,steel,0,y,.042,.022,.005,'z')
    cyl(head,shade,0,y,.045,.0205,.003,'z')
    mesh(optics,glass,lens,0,y,0).scale.set(.019,.019,.008)
    for(const j of [-1,1])bolt(head,.021*j,.039*k,.041,.0021,'z')
  }
  const wiring=new T.CatmullRomCurve3([[.014,.011,-.031],[.024,.018,-.069],[.072,.007,-.075],
    [.108,.024,-.067],[.113,.055,-.046],[.113,.076,-.043]].map(v=>new V(...v)))
  mesh(a,new T.TubeGeometry(wiring,28,.0042,9),shade,0,0,0)
  roundBox(a,black,.114,.082,-.054,.061,.028,.059,.006)
  cyl(a,shade,.113,.067,-.043,.010,.006)
  for(const i of [-1,1])bolt(a,.114+i*.022,.068,-.045,.003,'y',-1)
  return optics
}

export function dockCab(parent){
  const guard=named(parent,'4250 • side-supported overhead guard')
  const uprights=named(guard,'Sloping front and straight rear posts')
  const rails=named(guard,'Cantilever rails, open ribs and central spine')
  const fittings=named(guard,'Light, wiring and brackets')
  upright(uprights,true)
  upright(uprights,false)
  lattice(rails)
  guard.blueSpot=workLight(fittings)
  for(const section of [uprights,rails,fittings]) finish(section)
  return guard
}
