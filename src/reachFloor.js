// 7500 universal stance. The forward, straight side of the D is the
// fulcrum. All dimensions below are fitted estimates in millimetres.
// Truck X increases to the driver's right, Z towards the entry.
import * as T from 'three'
import { cyl, decal, group, mesh, pi, rng, roundBox, texture } from './art.js'
import { bakeTrim } from './trim.js'
import { truck } from './spec.js'

const graphite=0x37393c, rubber=0x24262a, seam=0x101216, steel=0x60646a
const xPin=-122, zPin=-12, yPin=328, arc=74, wells=[-92,246], xWell=-26
const mm=(parent)=>{
  const p=group(parent)
  p.scale.setScalar(.001)
  return p
}

// A D-shaped seat with a full semicircle and soft, square front corners.
// The same pattern is used for the opening, the carrier and the cover.
function outline(r, front=0) {
  const a=new T.Shape(), corner=8
  a.moveTo(-r+corner,front)
  a.lineTo(r-corner,front)
  a.quadraticCurveTo(r,front,r,front+corner)
  a.lineTo(r,arc)
  a.absarc(0,arc,r,0,pi,false)
  a.lineTo(-r,front+corner)
  a.quadraticCurveTo(-r,front,-r+corner,front)
  a.closePath()
  return a
}
function slab(p,colour,shape,y,d,b) {
  const geometry=new T.ExtrudeGeometry(shape,{
    depth:d-2*b, bevelEnabled:b>0, bevelSize:b, bevelThickness:b,
    bevelSegments:3, curveSegments:16
  })
  geometry.rotateX(pi/2)
  return mesh(p,geometry,colour,0,y-b,0)
}
function matFloor(p) {
  const body=new T.Shape()
  body.moveTo(-192,-125)
  body.lineTo(215,-125)
  body.quadraticCurveTo(220,-125,220,-116)
  body.lineTo(220,191)
  body.bezierCurveTo(220,245,233,261,249,278)
  body.quadraticCurveTo(256,289,239,289)
  body.lineTo(-257,289)
  body.quadraticCurveTo(-277,289,-275,274)
  body.lineTo(-275,220)
  body.quadraticCurveTo(-275,208,-262,208)
  body.lineTo(-223,208)
  body.quadraticCurveTo(-198,208,-198,183)
  body.lineTo(-198,-116)
  body.quadraticCurveTo(-198,-125,-192,-125)
  body.closePath()
  const hole=new T.Path(outline(75,-13).getPoints(18).map(p=>new T.Vector2(p.x+xPin,p.y+zPin)))
  body.holes.push(hole)
  for(const z of wells) {
    const screw=new T.Path()
    screw.absarc(xWell,z,13,0,2*pi,true)
    body.holes.push(screw)
  }
  // The mat has through openings above its supporting pan. Recess both
  // retainers and leave a shadow gap around the moving shoe.
  slab(p,0x313337,body,334.6,26.6,2)
  for(const z of wells) {
    cyl(p,seam,xWell,316,z,11.5,17)
    cyl(p,0x47494a,xWell,324.5,z,8,1.4,'y','metal')
    mesh(p,new T.CylinderGeometry(5.8,5.8,3,6),steel,xWell,326.4,z,'metal')
    mesh(p,new T.CylinderGeometry(2.9,2.9,.7,6),seam,xWell,327.9,z)
  }
  // Mat foundation stays inboard of the swivel envelope. The rear lip
  // carries the chamfer where boots pass over the threshold.
  roundBox(p,seam,12,299.5,78,422,17,411,4)
  roundBox(p,seam,-10,303,255,535,12,77,4)
  roundBox(p,rubber,-10,316.5,308,558,33,43,7)
  roundBox(p,seam,-10,331,292,541,8,8,3)
  for(let row=0;row<3;row++)
    roundBox(p,graphite,-10,333,300+10*row,522,3,5,1.4)
  for(const x of [-266,246]){
    cyl(p,seam,x,333,308,7.5,1)
    cyl(p,steel,x,333.8,308,5.2,1.1,'y','metal')
    mesh(p,new T.CylinderGeometry(2.6,2.6,1,6),seam,x,334.1,308)
  }
}

// Slightly radiused circular bosses, laid out on a close rectangular grid.
// Shared vertices on the shoulders preserve the rubber's rolled edges
// without separate draw calls or hundreds of high-resolution lathe meshes.
function stipple(p) {
  const pos=[], normal=[], colour=[], idx=[], n=12, random=rng(7500)
  const c=new T.Color()
  for(let z=-110;z<=277;z+=17)for(let x=z>212?-254:-186;x<=209;x+=17){
    if(wells.some(zw=>Math.hypot(x-xWell,z-zw)<21))continue
    if(z>zPin-21 && Math.hypot(x-xPin,Math.max(0,z-zPin-arc))<83)continue
    const start=pos.length/3
    const wear=.92+.12*random()+.085*Math.max(0,1-Math.hypot(85-x,75-z)/150)
    for(const [r,y,nr,ny,col] of [
      [6.35,334.45,1,.06,0x212428],
      [6.08,336.40,.82,.572,0x343639],
      [5.24,337,0,1,0x404246]]){
      c.setHex(col).multiplyScalar(wear)
      for(let k=0;k<n;k++){
        const angle=2*pi*k/n, u=Math.cos(angle),v=Math.sin(angle)
        pos.push(x+r*u,y,z+r*v)
        normal.push(nr*u,ny,nr*v)
        colour.push(c.r,c.g,c.b)
      }
    }
    for(let j=0;j<2;j++)for(let k=0;k<n;k++) {
      const a=start+j*n+k,b=start+j*n+(k+1)%n
      idx.push(a,a+n,b,b,a+n,b+n)
    }
    for(let k=1;k<n-1;k++)idx.push(start+2*n,start+2*n+k+1,start+2*n+k)
  }
  const g=new T.BufferGeometry()
  for(const [key,val] of [['position',pos],['normal',normal],['color',colour]])
    g.setAttribute(key,new T.Float32BufferAttribute(val,3))
  g.setIndex(idx)
  const top=mesh(p,g,new T.MeshStandardMaterial({vertexColors:true,roughness:.85}),0,0,0)
  top.name='Circular non-slip tread'
}

// Through bores carry the hinge pin. The two fixed lugs and the moving
// sleeve share its centreline, with a running clearance inside the sleeve.
function bearing(p,x,fixed) {
  const shape=new T.Shape(), bore=new T.Path()
  if(fixed){
    shape.moveTo(-5.5,-16)
    shape.lineTo(5.5,-16)
    shape.lineTo(5.5,0)
    shape.absarc(0,0,5.5,0,pi,false)
    shape.closePath()
  }else{
    shape.moveTo(-12,-4)
    shape.lineTo(-4,-4)
    shape.absarc(0,0,Math.SQRT2*4,-.75*pi,.75*pi,false)
    shape.lineTo(-12,4)
    shape.closePath()
  }
  bore.absarc(0,0,fixed?3.4:3.65,0,pi*2,true)
  shape.holes.push(bore)
  const span=fixed?10:81
  const geo=new T.ExtrudeGeometry(shape,{depth:span,bevelEnabled:false,curveSegments:12})
  geo.rotateY(pi/2)
  mesh(p,geo,0x45494e,x-span/2,fixed?yPin:0,0,'metal')
}
function presenceSwitch(p) {
  const fixed=group(p,xPin,0,zPin)
  slab(fixed,seam,outline(71,-10),312,4,1)
  const seal=outline(72,-11)
  seal.holes.push(outline(69,-8))
  slab(fixed,seam,seal,336,23.9,1)
  // Recessed pivot cheeks, contact stops and sensor below the tread.
  for(const s of [-1,1]){
    bearing(fixed,s*49,true)
    cyl(fixed,rubber,s*25,317,104,7,10)
  }
  cyl(fixed,steel,0,yPin,0,3.4,115,'x','metal')
  cyl(fixed,0x454c50,0,316.5,90,9,9,'y','metal')
}

let padMaterial
function fineRubber(){
  if(padMaterial)return padMaterial
  // Moulded granularity and a softly worn centre, in the part's local UVs.
  const n=256, pixels=new Uint8Array(n*n*4), random=rng(424)
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const d=Math.hypot((x-132)/108,(y-142)/132)
    const shade=53+10*Math.max(0,1-d*d)+14*(random()-.5)
    pixels.set([shade,shade+1,shade+3,255],(x+y*n)*4)
  }
  const map=new T.DataTexture(pixels,n,n)
  map.colorSpace=T.SRGBColorSpace
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.needsUpdate=true
  return padMaterial=new T.MeshStandardMaterial({map,roughness:.81})
}
// The user photograph establishes placement, proportions and the bilingual
// print layout. Values describe the simulator, with no serial or load chart.
function plateFace(c,w,h) {
  const s=truck, mm=x=>Math.round(x*1000), ink='#121417', silver='#dadada'
  c.fillStyle=silver
  c.fillRect(0,0,w,h)
  const random=rng(215)
  for(let y=0;y<h;y++){
    c.fillStyle='rgba(68,65,58,'+(random()*.052)+')'
    c.fillRect(0,y,w,1)
  }
  c.fillStyle=c.strokeStyle=ink
  c.lineWidth=3
  c.textBaseline='middle'
  const write=(text,x,y,width,size=26,align='left',weight=700)=>{
    c.textAlign=align
    c.font=weight+' '+size+'px Arial, sans-serif'
    c.fillText(text,x,y,width)
  }
  const label=(text,x,y,width,size)=>write(text,x+width/2,y,width,size,'center')
  const frame=(x,y,width,height)=>c.strokeRect(x,y,width,height)
  const line=(x,y,X,Y)=>{
    c.beginPath();c.moveTo(x,y);c.lineTo(X,Y);c.stroke()
  }
  // Narrow wordmark in the same black ink as the stamped values.
  c.save()
  c.transform(1,0,-.12,1,16,0)
  write('REACHWORKS',38,95,559,72,'left',900)
  c.font='900 72px Arial, sans-serif'
  c.strokeText('REACHWORKS',38,95,559)
  c.restore()
  write('SIMULATION',636,64,350,35,'left',900)
  write('VIRTUAL TRUCK',636,99,350,24)
  write('CHARIOT VIRTUEL',636,127,350,24)
  label('MODEL / MODÈLE',39,166,435,27)
  label('CONFIGURATION',496,166,488,27)
  frame(39,185,435,52)
  frame(496,185,488,52)
  c.font='bold 39px Arial, sans-serif'
  c.textAlign='left'
  c.fillText(s.name,52,214,402)
  label('REACH / MÂT RÉTRACTABLE',508,213,464,29)
  const title=(en,fr,x,y,width)=>{
    label(en,x,y,width,30)
    label(fr,x,y+30,width,27)
  }
  title('FORK DIMENSIONS','DIMENSIONS DES FOURCHES',39,272,435)
  title('BATTERY','BATTERIE',496,272,488)
  function row(x,y,w,name,value,unit) {
    write(name,x,y+23,w-228,26)
    frame(x+w-211,y,139,45)
    write(String(value),x+w-85,y+25,114,34,'right')
    write(unit,x+w-59,y+23,58,26)
  }
  const blade=[
    ['A   Length / Longueur',s.forkLength],['B   Width / Largeur',s.forkWidth],
    ['C   Thickness / Épaisseur',s.blade]
  ]
  blade.forEach(([name,d],i)=>row(39,330+56*i,435,name,mm(d),'mm'))
  row(496,330,488,'Minimum',s.batteryMin,'kg')
  row(496,386,488,'Maximum',s.batteryMax,'kg')
  row(496,442,488,'Default / Par défaut',s.battery,'kg')
  row(496,498,488,'Capacity / Capacité',s.capacityAh,'Ah')
  title('DEFAULT MASSES','MASSES PAR DÉFAUT',496,590,488)
  row(496,649,488,'Carriage / Tablier',s.carriage,'kg')
  row(496,705,488,'Operator / Cariste',s.operator,'kg')
  row(496,761,488,'Forks / Fourches',s.forks,'kg')

  // Side elevation and plan of a tine. The arrows point to the dimensions
  // used by the fork meshes and identify the corresponding A, B, C fields.
  c.lineWidth=3
  c.beginPath();c.moveTo(83,532);c.lineTo(110,532);c.lineTo(110,627)
  c.quadraticCurveTo(110,642,126,642)
  c.lineTo(329,642);c.lineTo(383,653);c.lineTo(383,662)
  c.lineTo(109,662);c.quadraticCurveTo(83,662,83,635);c.closePath();c.fill()
  c.beginPath();c.moveTo(110,730);c.lineTo(350,730);c.lineTo(383,738)
  c.lineTo(383,772);c.lineTo(350,780);c.lineTo(110,780);c.closePath();c.stroke()
  c.fillRect(83,728,27,54)
  function arrow(x,y,angle) {
    c.save();c.translate(x,y);c.rotate(angle)
    c.beginPath();c.moveTo(0,0);c.lineTo(15,-5);c.lineTo(15,5);c.closePath();c.fill()
    c.restore()
  }
  const callout=(x,y,t)=>{
    c.fillStyle=ink
    c.beginPath();c.arc(x,y,20,0,pi*2);c.fill()
    c.fillStyle=silver;label(t,x-13,y+1,26,27);c.fillStyle=ink
  }
  line(110,598,110,550);line(383,642,383,550)
  line(110,566,383,566)
  arrow(110,566,0);arrow(383,566,pi);callout(247,566,'A')
  line(321,642,447,642);line(383,662,447,662)
  line(425,600,425,642);line(425,662,425,706)
  arrow(425,642,-pi/2);arrow(425,662,pi/2);callout(425,588,'C')
  line(346,730,447,730);line(346,780,447,780)
  line(425,730,425,780)
  arrow(425,730,pi/2);arrow(425,780,-pi/2);callout(425,805,'B')
  line(39,838,984,838)
  label('MAST AND FORK TRAVEL',39,870,945,35)
  label('COURSES DU MÂT ET DES FOURCHES',39,904,945,29)
  const rows=[
    ['Lift height','Hauteur de levée',s.lift],['Free lift','Levée libre',s.free],
    ['Lowered fork height','Hauteur abaissée',s.minLift],['Reach','Extension',s.reach],
    ['Sideshift per side','Déplacement par côté',s.side],['Wheelbase','Empattement',s.wheelbase]
  ]
  frame(39,937,945,rows.length*55)
  line(418,937,418,1267)
  line(777,937,777,1267)
  rows.forEach(([en,fr,d],i)=>{
    const y=937+i*55
    if(i)line(39,y,984,y)
    write(en,51,y+29,355,30)
    write(fr,430,y+29,334,29)
    write(String(mm(d)),914,y+30,108,37,'right',800)
    write('mm',926,y+30,50,27)
  })
  label('SIMULATION ONLY / SIMULATION UNIQUEMENT',39,1321,945,36)
  label('Dimensions refer to the virtual truck with standard forks.',39,1382,945,27)
  label('Dimensions du chariot virtuel avec fourches standard.',39,1413,945,27)
  label('Do not use for load limits on a real truck.',39,1461,945,26)
  label('Ne pas utiliser pour déterminer les limites de charge réelles.',39,1492,945,26)
}
function fitPlate(well) {
  const panel=group(well,0,.516,-.139)
  panel.name='7500 • simulator data plate'
  roundBox(panel,0xa2a4a5,0,0,.0005,.152,.228,.001,.00045,'metal')
  const face=new T.MeshStandardMaterial({
    map:texture(1024,1536,plateFace),metalness:.12,roughness:.57,
    polygonOffset:true,polygonOffsetFactor:-1
  })
  decal(panel,face,0,0,.00106,.151,.227).name='SI • English / Français'
}

export function reachFloor(deck) {
  const well=deck.footwell=group(deck.root), fixed=mm(well)
  well.name='7500 • standing platform'
  fixed.name='Suspension mat and switch pocket'
  matFloor(fixed)
  stipple(fixed)
  presenceSwitch(fixed)
  bakeTrim(fixed)
  fitPlate(well)

  const pedal=deck.pedal=group(well,xPin*.001,yPin*.001,zPin*.001)
  pedal.name='7500 • D-shaped deadman pedal'
  const shoe=mm(pedal)
  slab(shoe,0x1b1c20,outline(63.5,9),.5,6.5,1.5)
  slab(shoe,seam,outline(65,9),9,8.5,2)
  const cover=slab(shoe,fineRubber(),outline(61.5,5),15,7,3)
  cover.name='Moulded cover'
  const {position,uv}=cover.geometry.attributes
  for(let i=0;i<position.count;i++)uv.setXY(i,(position.getX(i)+68)/136,position.getZ(i)/144)
  bearing(shoe,0,false)
  bakeTrim(shoe)
}

export function updateReachFloor(deck,s) {
  // Space lifts the operator's foot. The released round end rises about
  // 11 mm. Shaft braking and emergency power loss do not lift the pad.
  deck.pedal.rotation.x=s.deadmanTime>0?-.078:0
}
