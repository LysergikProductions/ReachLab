// ReachWorks 5500 • high-lift OPC30TT. Layout follows the 5000 Series
// dimensional sheet (76 in tractor, tandem front rollers, 56 in legs).
// Dimensions below in mm. References and estimated geometry are recorded
// in PICKER-CHASSIS.md. The carriage and the forks use the same head pose.
import * as T from 'three'
import { box, cyl, decal, group, mesh, pi, roundBox, sign, texture } from './art.js'
import { logo } from './coachwork.js'
import { beaconOutput } from './pickerBeacon.js'
import { bakeTrim } from './trim.js'
import { floorHeight, wheelTerrain } from './dockSurface.js'

const red=0xcf152b, lip=0xde2731, ruby=0x931523, black=0x101419, ink=0x191d22,
  iron=0x30353c, panel=0x272d33, rim=0x464d53, pin=0x6a757d, edge=0x91999d,
  bright=0xc8ced2, amber=0xf2ae1c, poly=0x893838, metal='metal'
const both=[-1,1], axle=1524-178/2, track=660, pitch=178, centre=850
const up=new T.Vector3()
const plate=new T.CylinderGeometry(1,1,1,6)
function hex(g,x,y,z,r,d,axis='x',col=pin) {
  const m=mesh(g,plate,col,x,y,z,metal)
  m.scale.set(r,d,r)
  if(axis==='x')m.rotation.z=pi/2
  if(axis==='z')m.rotation.x=pi/2
  return m
}
function bolt(g,x,y,z,r=8) {
  const k=Math.sign(x)
  cyl(g,ink,x,y,z,1.36*r,3,'x')
  cyl(g,edge,x+k*1.5,y,z,1.15*r,2,'x',metal)
  hex(g,x+k*4,y,z,r,4)
  hex(g,x+k*6.2,y,z,r*.44,.8,'x',black)
}
function pipe(g,c,r,pts) {
  const path=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)))
  mesh(g,new T.TubeGeometry(path,22,r,7,false),c,0,0,0)
}
function outline(a) {
  const p=new T.Shape()
  p.moveTo(...a[0])
  for (let i=1;i<a.length;i++) {
    if(a[i].length===4)p.quadraticCurveTo(...a[i])
    else p.lineTo(...a[i])
  }
  p.closePath()
  return p
}
// Outline is in the YZ elevation with the load end to the right.
function profile(g,c,x,w,pts,b=1.5,holes=[]) {
  const path=outline(pts)
  path.holes.push(...holes)
  const depth=w-2*b
  const geo=new T.ExtrudeGeometry(path,{depth,bevelSize:b,bevelThickness:b,bevelSegments:2,curveSegments:5})
  geo.translate(0,0,-depth*.5).rotateY(pi/2)
  return mesh(g,geo,c,x,0,0)
}
// Horizontal contours of the power unit. Separate radii wrap the two
// leading corners whilst the battery opening keeps a square return.
function pressing(g,c,stations,open=false) {
  const vertices=[],indices=[],steps=8,count=4*(steps+1)
  for(const [i,[y,a,b,z,r,k=9]] of stations.entries()) {
    let j=0
    for(const [cx,cz,cr] of [[a-k,b+k,k],[a-r,z-r,r],[-a+r,z-r,r],[-a+k,b+k,k]]) {
      for(let n=0;n<=steps;n++){
        const p=(j-1+n/steps)*pi/2
        vertices.push(cx+cr*Math.cos(p),y,cz+cr*Math.sin(p))
      }
      j++
    }
    if(i)for(let n=0;n<count;n++){
      const a=(i-1)*count+n,b=(i-1)*count+(n+1)%count
      indices.push(a,a+count,b,b,a+count,b+count)
    }
  }
  const top=vertices.length/3-count
  for(let j=1;j<count-1;j++){
    if(!open)indices.push(0,j,j+1)
    if(!open)indices.push(top,top+j+1,top+j)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  return mesh(g,geo,c,0,0,0)
}

let plaque
function packLabel() {
  if(plaque)return plaque
  plaque=new T.MeshStandardMaterial({map:texture(680,300,(c,w,h)=>{
    c.fillStyle='#24282e'
    c.fillRect(0,0,w,h)
    c.fillStyle='#f8b621'
    c.fillRect(0,0,w,70)
    c.fillStyle='#151719'
    c.font='900 47px Arial'
    c.fillText('24 V   /   TRACTION',20,54)
    c.fillStyle='#f5f2df'
    c.font='bold 34px Arial'
    c.fillText('RW  5500     •     SB–350',20,120)
    c.font='26px monospace'
    c.fillText('DC   +    /    −          12 CELLS',20,162)
    c.fillRect(20,190,415,92)
    c.fillStyle='#222528'
    for(let x=27;x<423;x+=5+(x%11))c.fillRect(x,198,1+(x%7),76)
    c.fillStyle='#f5f2df'
    c.font='900 57px Arial'
    c.fillText('Pb',492,255)
    c.strokeStyle='#f5f2df'
    c.lineWidth=5
    c.strokeRect(466,198,134,74)
  }),roughness:.66})
  return plaque
}
// Hood dimensions are in tractor coordinates. The cap has a real opening
// so low viewing angles show the guard disappearing into the well.
export const strobeZ=-548
function hood(g,compact) {
  const skin=0x24272b
  // Side skirts bridge the battery tray and turn down around the access lid.
  for(const k of both){
    roundBox(g,red,k*454,1112,-500,83,123,370,9)
    roundBox(g,ruby,k*494,1053,-502,4,7,353,2)
    for(let row=0;row<3;row++)for(let j=0;j<9;j++)
      box(g,ink,k*495.5,1084+row*12,-592+j*19+row*6,2,4,11).rotation.x=.62
  }
  roundBox(g,red,0,1161,-485,921,25,405,10)
  pressing(g,black,[[1171,413,-686,143,112,18],[1177,410,-685,140,110,17]])
  const side=pressing(g,skin,[[1176,409,-684,139,109,17],[1185,402,-677,133,106,16],
    [1191,393,-670,127,101,15],[1194,380,-662,117,94,14]],true)
  const pos=side.geometry.attributes.position, contour=[]
  for(let i=0;i<pos.count;i++)if(pos.getY(i)===1194)
    contour.push(new T.Vector2(pos.getX(i),-pos.getZ(i)))
  const top=new T.Shape(contour), aperture=new T.Path()
  aperture.absarc(0,-strobeZ,102,0,2*pi,false)
  top.holes.push(aperture)
  mesh(g,new T.ShapeGeometry(top,24).rotateX(-pi/2),skin,0,1194,0)
  for(const z of [-253,-175,-97]){
    const w=668
    roundBox(g,black,0,1194,z,w+6,4,27,2)
    roundBox(g,skin,0,1195,z-3,w,13,23,6)
    for(const k of both) {
      roundBox(g,0x0a0c0e,k*(w*.5-54),1197,z+7,88,5,6,2)
      if(!compact)box(g,ruby,k*(w*.5-54),1199.6,z+8,78,.7,1.4)
    }
  }
  const base=group(g,0,1177,strobeZ)
  const lathe=(points,colour)=>mesh(base,new T.LatheGeometry(points.map(p=>new T.Vector2(...p)),48),colour,0,0,0)
  lathe([[104,16.9],[101,17],[98,16.6],[94,15],[86,8],[81,2],[79,0]],ink)
  cyl(base,black,0,1,0,83,3)
  cyl(base,rim,0,3,0,72,2,'y',metal)
  cyl(base,black,0,12,0,56,17)
  cyl(base,iron,0,21,0,53,4)
  for(let j=0;j<3;j++){
    const a=(j+.5)*pi*2/3
    hex(base,62*Math.cos(a),7,62*Math.sin(a),4.8,7,'y',edge)
  }
  // Three continuous wire bails and welded hoops leave a clear window
  // around the lens on all six sides.
  const wire=0x18191a
  for(const y of [13,50,87]){
    mesh(base,new T.TorusGeometry(66,2.1,6,36),wire,0,y,0,metal).rotation.x=pi/2
  }
  for(let i=0;i<3;i++){
    const bail=group(base)
    bail.rotation.y=i*pi/3+.17
    pipe(bail,wire,2.25,[[-66,4,0],[-66,73,0],[-66,89,0],[-63,94,0],[-57,96,0],
      [0,96,0],[57,96,0],[63,94,0],[66,89,0],[66,73,0],[66,4,0]])
  }
}
function beacon(chassis,compact) {
  const node=group(chassis,0,1177,strobeZ)
  node.name='5500 • guarded amber tractor strobe'
  const plastic=new T.MeshStandardMaterial({color:0xcf5809,roughness:.28,vertexColors:true,
    emissive:0xffffff,emissiveIntensity:0})
  const section=[[47,22],[48,25],[48,29]]
  for(let j=0;j<11;j++)section.push([47,30+j*4],[48.6,32+j*4])
  section.push([47,74],[45,78],[41,80],[35,80.5],[31,79],[28,80],[12,81],[0,81])
  const glass=new T.LatheGeometry(section.map(p=>new T.Vector2(...p)),compact?24:48)
  const rgb=[]
  for(let i=0;i<glass.attributes.position.count;i++){
    const j=i%section.length
    const k=j<3?.55:j>24?.76:j%2?.53:1
    rgb.push(k,k,k)
  }
  glass.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  const lens=mesh(node,glass,plastic,0,0,0)
  lens.name='Amber lens'
  if(compact)return null
  // The horizontal flutes on the amber lens catch the central flash tube.
  // Use the section index along the lathe UV so the glow wraps seamlessly.
  plastic.emissiveMap=texture(16,512,(c,w,h)=>{
    const band=c.createLinearGradient(0,h,0,0)
    for(const [j,[,y]] of section.entries()){
      const distance=Math.abs(y-51)
      const bright=1/(1+(distance/9)**2)
      const ridge=j%2 || j>24 ? .74 : 1
      const channel=x=>Math.round(x*ridge)
      band.addColorStop(j/(section.length-1),
        'rgb('+channel(131+124*bright)+','+channel(43+147*bright)+','+channel(2+119*bright**2)+')')
    }
    c.fillStyle=band
    c.fillRect(0,0,w,h)
  })
  // The shallow reflection follows the bevel. Keep it local to the cover
  // rather than changing shader light counts for the entire warehouse.
  const reflection=[[79,.4,.11],[81,2.4,.14],[86,8.4,.17],[94,15.4,.12],
    [98,17,.09],[101,17.4,.065],[104,17.4,.04],[113,17.4,.015],[125,17.4,0]]
  const geo=new T.LatheGeometry(reflection.map(([x,y])=>new T.Vector2(x,y)),48)
  const colours=[]
  for(let j=0;j<geo.attributes.position.count;j++){
    const k=reflection[j%reflection.length][2]
    colours.push(k,k*.21,k*.006)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colours,3))
  const spill=new T.Mesh(geo,new T.MeshBasicMaterial({vertexColors:true,transparent:true,
    depthWrite:false,blending:T.AdditiveBlending}))
  spill.visible=false
  // A depth-tested shell feathers the bloom over the guard. A flat sprite
  // through the lens would slice across the cap and the sloping recess.
  const halo=new T.Mesh(new T.SphereGeometry(1,32,20),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      varying float strength;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.0);
        strength=max(0.0,dot(normalize(normalMatrix*normal),normalize(-p.xyz)));
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        gl_FragColor=vec4(1.0,0.49,0.045,0.39*pow(strength,5.0));
      }`
  }))
  halo.scale.set(149,120,149)
  halo.position.y=56
  halo.visible=false
  halo.name='Amber bloom'
  node.add(spill,halo)
  return output=>{
    plastic.emissiveIntensity=output*3.1
    halo.visible=spill.visible=output>0
    spill.material.opacity=output*.58
  }
}
function power(g,compact) {
  // The wheels turn within the bottom of the shroud. The bumper and
  // service door are open below rather than crossing the tyre's swept arc.
  pressing(g,panel,[[51,462,-289,186,170],[51,495,-315,218,179],[56,508,-319,226,185],
    [127,508,-319,226,185],[135,504,-318,223,183],[135,478,-302,201,160]],true)
  pressing(g,black,[[129,493,-314,211,172],[153,493,-314,211,172]],true)
  pressing(g,red,[[141,481,-303,200,167],[141,493,-313,211,175],[148,501,-318,216,175],
    [183,501,-318,216,175],[199,495,-316,209,173],[207,495,-316,209,173],
    [217,501,-318,216,175],[276,501,-318,216,175],[283,497,-317,213,174],
    [995,497,-317,213,174],[1003,492,-313,210,174]],true)
  // Clear the complete swept circle of the drive tyre and reduction box.
  const pan=outline([[-481,-302],[481,-302],[481,32],[481,201,316,201],
    [-316,201],[-481,201,-481,32]])
  const well=new T.Path()
  well.absarc(0,0,178,0,2*pi,false)
  pan.holes.push(well)
  const tray=new T.ExtrudeGeometry(pan,{depth:15,bevelEnabled:false,curveSegments:15})
  mesh(g,tray.rotateX(pi/2),ink,0,67,0)
  // Inward-facing wheel well. A full turn of the geared head remains
  // inside this bore, including the bolt heads on the reduction box.
  const liner=new T.CylinderGeometry(178,178,310,40,1,true)
  for(let i=0;i<liner.index.count;i+=3){
    const a=liner.index.getX(i)
    liner.index.setX(i,liner.index.getX(i+1))
    liner.index.setX(i+1,a)
  }
  liner.computeVertexNormals()
  mesh(g,liner,ink,0,222,0)
  box(g,iron,0,386,-46,696,37,472,metal)
  cyl(g,iron,0,376,0,124,13,'y',metal)
  pressing(g,ink,[[1001,489,-307,207,165],[1024,489,-307,207,165]])
  pressing(g,red,[[1010,493,-317,210,176],[1020,500,-319,214,176],
    [1088,500,-319,214,176],[1115,495,-319,208,167],
    [1142,482,-318,191,155],[1160,461,-312,171,142],
    [1170,437,-291,147,125],[1174,402,-272,133,111]])
  hood(g,compact)
  // Removable centre shroud with step, grouped intake slots and two locks.
  roundBox(g,ruby,0,639,209,480,692,17,8)
  roundBox(g,red,0,637,214,468,688,11,5)
  decal(g,logo(),0,618,220,421,48)
  decal(g,sign('5500',null,'#fbfaf4',2.6,'900'),0,527,220,122,46)
  for(const k of both) {
    // The plug and parking saddle occupy the upper part of the left cheek.
    const short=k<0
    decal(g,logo(),k*498,short?457:639,short?-183:-210,short?255:547,short?32:64,k*pi/2).rotateZ(pi/2)
    decal(g,sign('5500',null,'#f9faf6',2.7,'900'),k*498,920,-70,135,51,k*pi/2)
    box(g,ruby,k*497,643,-295,2,702,6)
    box(g,ruby,k*497,635,-139,2,680,4)
    box(g,red,k*488,659,-307,15,672,23)
    for(const z of [-55,-19]) {
      box(g,ruby,497*k,572,z,3,264,14)
      box(g,lip,499*k,572,z+6,3,264,4)
    }
    for(let i=0;i<4;i++){
      const y=360+26*i
      box(g,ink,k*135,y,220,147,15,2)
      box(g,lip,k*135,y+8,221,153,4,4)
    }
    if(compact)continue
    for(const y of [335,947]){
      cyl(g,ruby,k*207,y,220,14,2,'z')
      cyl(g,pin,k*207,y,222,9,3,'z',metal)
      box(g,black,k*207,y,224,13,2,1).rotation.z=k*.38
      bolt(g,k*497,y,-284,6)
    }
    for(let i=0;i<5;i++){
      const y=791+i*22
      roundBox(g,ruby,k*497,y,-64,4,17,116,2)
      box(g,ink,k*500,y,-64,3,9,106)
      box(g,lip,k*500,y+6,-64,5,5,107).rotation.z=k*.45
    }
    for(const y of [58,84,108]) {
      box(g,ink,k*508,y,-197,2,7,180)
      box(g,rim,k*508,y+4,-197,2,2,180)
    }
    box(g,ink,k*499,1068,-179,4,36,166)
    roundBox(g,rim,k*503,1069,-179,9,19,146,4)
    for(const z of [-242,-116])bolt(g,k*505,1068,z,5)
    for(const z of [-240,-218,-196,-174,-152,-130]){
      box(g,ink,k*444,1157,z,59,5,7).rotation.z=-k*.41
    }
  }
  if(!compact){
    roundBox(g,ink,0,916,218,211,79,13,6)
    roundBox(g,lip,0,924,221,203,62,8,4)
    roundBox(g,ruby,0,915,224,172,29,4,2)
    for(let i=0;i<4;i++){
      const y=776+i*23
      box(g,ruby,0,y,220,317,16,2)
      box(g,ink,0,y-1,221,301,11,2)
      box(g,lip,0,y+6,222,318,5,6).rotation.x=-.37
    }
  }
}
function battery(g,compact) {
  // Roller deck supports the removable 24 V tray between the tractor
  // bulkhead and mast. 12 cell lids, links and vent plugs sit under a
  // protected top, visible in the gap with the lift raised.
  box(g,iron,0,105,-519,992,106,412)
  box(g,black,0,155,-515,948,12,384)
  box(g,panel,0,626,-703,993,1119,27)
  box(g,ink,0,613,-327,981,1082,22)
  roundBox(g,ink,0,514,-514,914,672,350,6)
  box(g,black,0,846,-514,907,12,336)
  roundBox(g,panel,0,1011,-512,989,73,391,14)
  box(g,iron,0,1049,-512,984,9,359)
  for(const s of both) {
    roundBox(g,red,485*s,652,-697,44,1060,41,7)
    box(g,red,497*s,137,-520,18,65,412)
    box(g,ruby,503*s,138,-514,7,21,315)
    box(g,rim,456*s,506,-512,6,627,331)
    box(g,panel,460*s,510,-512,4,609,311)
    roundBox(g,iron,472*s,279,-514,22,208,315,5)
    box(g,pin,s*482,362,-514,4,23,313)
    decal(g,packLabel(),s*463,623,-509,204,90,s*pi/2)
    if(compact)continue
    // Captive packing bars and the hinged battery latch.
    for(const z of [-646,-382]){
      roundBox(g,ink,490*s,264,z,34,174,44,7)
      cyl(g,pin,503*s,339,z,13,11,'x',metal)
      hex(g,508*s,339,z,8,4)
      bolt(g,502*s,206,z)
    }
    roundBox(g,red,497*s,280,-514,20,53,132,5)
    roundBox(g,ruby,506*s,281,-514,7,25,100,3)
    for(const y of [243,918,1109])bolt(g,506*s,y,-698)
    for(const z of [-571,-456]){
      box(g,black,s*478,966,z,39,31,81)
      box(g,pin,s*478,979,z,39,5,81,metal)
    }
    box(g,panel,s*441,985,-512,28,115,313)
    box(g,ink,s*462,914,-512,10,38,245)
    box(g,rim,s*469,914,-512,6,11,221)
    box(g,rim,s*464,868,-514,10,57,342)
    for(const z of [-646,-382]){
      cyl(g,pin,s*471,874,z,9,5,'x',metal)
      hex(g,s*474,874,z,4,2,'x',ink)
    }
    for(let n=0;n<6;n++){
      const x=(n-2.5)*147, z=-514+s*83
      box(g,iron,x,864,z,143,19,160)
      cyl(g,ink,x,882,z,23,20)
      cyl(g,amber,x,895,z,18,7)
      for(const k of both){
        cyl(g,edge,x+k*51,882,z,11,20,'y',metal)
        cyl(g,black,x+k*51,895,z,18,17)
      }
      if(n<5)box(g,ink,x+73,896,z,41,15,26)
    }
  }
  // Supply-side clip and the resting cap are mounted on a return along
  // the vertical bulkhead. The flexible leads themselves live in BatteryLeads.
  box(g,rim,-478,706,-340,42,326,34,metal)
  box(g,ink,-485,812,-350,27,97,63)
  box(g,ink,-487,574,-326,31,76,37)
  if(!compact){
    for(let i=-5;i<=5;i++)cyl(g,pin,85*i,167,-514,11,337,'z',metal)
    for(const s of both)pipe(g,s>0?ruby:ink,11,[[-441,810+16*s,-565],[-408,868,-565],
      [-402,917+12*s,-551],[-419,917+12*s,-514+s*83],[-419,896,-514+s*83]])
    box(g,ink,426,897,-514,30,16,171)
    for(let i=0;i<8;i++)box(g,ink,0,1054,-638+i*36,753,3,8)
    for(const s of both)for(const z of [-638,-361])hex(g,s*459,1055,z,9,5,'y')
  }
}

// The wheelbase dimension reaches the leading roller. The rocker beam
// pivots halfway between this roller and the second, 178 mm behind.
function trackLeg(g,k,compact) {
  const arm=group(g,k*track,0,0)
  const pivot=group(g,k*track,76,-axle)
  pivot.name=(k<0?'Left':'Right')+' load wheel compensator'
  // Flared frame cheek sits outside the travelling floor at all heights.
  const weld=outline([[435,-463],[496,-463],[669,-655],[706,-679],
    [706,-818],[613,-818],[613,-724],[462,-653],[435,-646]])
  const joint=new T.ExtrudeGeometry(weld,{depth:120,bevelSize:3,bevelThickness:3,bevelSegments:2})
  joint.rotateX(pi/2)
  mesh(g,joint,iron,0,176,0,metal).scale.x=k
  profile(arm,panel,0,91,[[743,55],[1257,55],[1257,160],[1391,161],
    [1562,161],[1581,160],[1558,180],[1531,182],[743,182]],2)
  // Inner and outer covers leave the top and bottom arcs of the tyres
  // open around each axle. Caps are separate from the tilting bogie.
  for(const j of both) {
    const bearing=outline([[1306,62],[1306,51,1318,51],[1552,51],
      [1564,51,1564,62],[1564,97],[1564,109,1552,109],[1318,109],[1306,109,1306,97]])
    if(compact)box(arm,panel,49*j,114,-1445,4,107,359)
    else profile(arm,iron,49*j,4,[[687,59],[700,55],[1253,55],[1277,48],
      [1294,33],[1579,33],[1631,62],[1631,123],[1566,181],
      [693,181],[687,177]],1,[bearing])
    box(pivot,ink,j*47.1,0,0,2.1,51,253)
    cyl(pivot,rim,48.6*j,0,0,23,1.7,'x',metal)
    cyl(pivot,black,49.5*j,0,0,13,1,'x')
    if(compact)continue
    hex(pivot,50.4*j,0,0,10,1.2)
    for(const z of [-1524,-1346]) {
      cyl(pivot,pin,j*48,0,z+axle,15,2.8,'x',metal)
      hex(pivot,j*49.7,0,z+axle,11,1.3,'x',ink)
      hex(pivot,j*50.6,0,z+axle,5,.8)
    }
    for(const f of [748,845,1185,1609]) {
      cyl(arm,ink,j*50.3,92,-f,12,1.6,'x')
      hex(arm,j*50.7,92,-f,8,1)
    }
    box(arm,rim,j*50,167,-1060,2,4,748)
    box(arm,ink,j*49.6,132,-1435,3.1,12,116)
    for(const z of [-1476,-1394])hex(arm,j*50.8,132,z,6,1)
  }
  box(arm,iron,0,91,-1621,100,65,23,metal)
  if(!compact){
    const toe=profile(arm,rim,0,96,[[1611,58],[1632,61],[1632,117],
      [1611,128],[1606,85]],1.5)
    toe.name='Chamfered end stop'
    for(const z of [-709,-748,-787])hex(arm,-44*k,181,z,10,6,'y')
    box(arm,rim,0,179,-1017,63,6,380)
    box(arm,iron,0,183,-1017,49,3,347)
    for(const z of [-1176,-856])hex(arm,0,185,z,7,4,'y')
    box(arm,amber,k*50.05,91,-1017,2.0,22,138)
    box(arm,ink,k*50.58,91,-1017,1.16,14,131)
    for(let i=-2;i<=2;i++)box(arm,amber,k*51,91,-1017+i*24,.48,19,10).rotation.x=-.5
  }
  bakeTrim(pivot)
  return pivot
}

// Crown, bonded shoulder, centre sleeve, grease cap and inspection mark
// all roll together. The drive hub and its reduction box steer as a unit.
function tyre(drive,compact) {
  const g=new T.Group()
  const r=drive?152.5:76, a=drive?63.5:46, b=drive?111:49
  if(compact){
    cyl(g,poly,0,0,0,r,a*2,'x')
    cyl(g,iron,0,0,0,b,a*2+1,'x')
  }else{
    const meridian=(c,line,n=drive?48:32)=>{
      const geo=new T.LatheGeometry(line.map(p=>new T.Vector2(...p)),n)
      geo.rotateZ(-pi/2)
      mesh(g,geo,c,0,0,0,c===poly||c===0x9c5344?'':metal)
    }
    meridian(poly,[[b,-a],[r-7,-a],[r-3,-a+1],[r-1,-a+3],[r,-a+7],[r,-a+10]])
    meridian(poly,[[r,a-10],[r,a-7],[r-1,a-3],[r-3,a-1],[r-7,a],[b,a]])
    meridian(0x9c5344,[[r,-a+10],[r,a-10]])
    meridian(iron,[[0,-a+8],[b-14,-a+8],[b-8,-a+1],[b,-a],
      [b,a],[b-8,a-1],[b-14,a-8],[0,a-8]])
    for(const k of both){
      if(drive&&k>0)continue
      cyl(g,rim,(a-5)*k,0,0,b*.49,8,'x',metal)
      for(let i=0;i<(drive?8:6);i++){
        const q=i*2*pi/(drive?8:6)
        hex(g,(a-5)*k,b*.704*Math.cos(q),b*.704*Math.sin(q),drive?8:4,6)
      }
      box(g,amber,k*(a+.3),b+5,0,1,9,4)
    }
  }
  return bakeTrim(g)
}
function runningGear(g,fixed,compact) {
  const roller=tyre(false,compact)
  const trucks=both.map(k=>{
    const pivot=trackLeg(fixed,k,compact)
    // Keep the moving joints out of the fixed trim batch.
    g.add(pivot)
    const pair=both.map(dir=>{
      const p=roller.clone()
      p.name=dir<0?'Leading load roller':'Trailing load roller'
      pivot.add(p)
      p.position.z=dir*pitch/2
      return p
    })
    return {pivot,pair}
  })
  const steer=group(g),roll=tyre(true,compact)
  steer.name='AC traction • powered steer head'
  roll.name='305 × 127 drive tyre'
  if(!compact){
    cyl(steer,iron,83,152,0,82,44,'x',metal)
    cyl(steer,rim,107,152,0,67,8,'x',metal)
    cyl(steer,pin,112,152,0,38,6,'x',metal)
    for(let i=0;i<8;i++)hex(steer,112,152+53*Math.cos(i*pi/4),53*Math.sin(i*pi/4),6,10)
    roundBox(steer,panel,96,254,0,54,172,92,17)
    box(steer,iron,66,327,0,97,35,123)
    for(const [y,r,c] of [[335,107,iron],[348,119,black],[359,114,edge],[368,112,iron]])
      cyl(steer,c,0,y,0,r,13,'y',metal)
    for(let i=0;i<10;i++)hex(steer,94*Math.cos(i*pi/5),325,94*Math.sin(i*pi/5),7,9,'y')
    bakeTrim(steer)
  }
  steer.add(roll)
  roll.position.y=152.5
  const world=new T.Vector3()
  function gap(s,x,z) {
    world.set(x,0,z).applyQuaternion(s.q).add(s.o)
    const p=world
    return p.y-(p.x < -12.87 && s.cfg.dockJoints!==false?
      wheelTerrain(s,p.x,p.z,up,.076):floorHeight(s,p.x,p.z))
  }
  return s=>{
    steer.rotation.y=s.wheels[3].steer
    roll.rotation.x=-s.wheels[3].spin
    for(let i=0;i<2;i++) {
      const w=s.wheels[i], {pivot,pair}=trucks[i]
      let tilt=0
      if(!s.tip && !compact && w.gap<.006) {
        const a=gap(s,w.x,-1.524),b=gap(s,w.x,-1.346)
        tilt=T.MathUtils.clamp(Math.atan2(b-a,.178),-.06,.06)
      }
      pivot.rotation.x=tilt
      for(const wheel of pair)wheel.rotation.x=-w.spin-tilt
    }
  }
}

const railX=[444,388,332], railZ=[-827,-842,-864], bottom=[59,81,100],top=3886
function rails(g,j,compact) {
  const x=railX[j], z=railZ[j], lo=bottom[j], y=(top+lo)*.5, h=top-lo
  const colour=[panel,iron,rim][j]
  for(const s of both) {
    // C-section webs open inwards. The bright edges continue around the
    // roller track where contact polishes the paint off the guide.
    box(g,colour,(x+19)*s,y,z,11,h,162,metal)
    for(const k of both) {
      box(g,colour,s*x,y,z+k*77,50,h,14,metal)
      box(g,pin,s*(x-9),y,z+k*84,16,h-12,2,metal)
    }
    if(compact)continue
    box(g,ink,(x+24)*s,y,z,3,h-8,99)
    for(const k of both)box(g,rim,(x+26)*s,y,z+k*60,3,h-10,5,metal)
    if(j<2)for(const h1 of [lo+77,lo+193,top-189,top-76]){
      cyl(g,black,s*x,h1,z,56,30,'x')
      cyl(g,pin,s*(x-14),h1,z,46,13,'x',metal)
      cyl(g,iron,s*(x-20),h1,z,34,8,'x',metal)
      cyl(g,ink,s*(x-23),h1,z,21,6,'x')
      hex(g,s*(x-26),h1,z,15,5)
    }
    if(j===0){
      for(const yy of [207,331,1165,1956,2825,3686,3805])bolt(g,s*468,yy,z-36,9)
      for(const yy of [245,515,762,1013]){
        box(g,panel,s*441,yy,-731,58,109,34)
        bolt(g,s*467,yy,-729)
      }
      for(const yy of [1485,2977]){
        box(g,ink,s*471,yy,z,4,131,97)
        decal(g,sign('!','#fac03a','#1b1d22',1,'900'),s*474,yy+20,z,84,84,s*pi/2)
        decal(g,sign('LIFT',null,'#fff4dd',3,'bold'),s*474,yy-40,z,77,23,s*pi/2)
      }
      // The seam, hinge and three clamps secure a rigid service conduit.
      cyl(g,ink,s*443,2290,-920,13,3168)
      for(const yy of [1227,2310,3628]){
        box(g,rim,s*443,yy,-918,38,28,39)
        bolt(g,s*463,yy,-916,6)
      }
    }
  }
  // Crown ties occupy separate lanes. No fixed transverse member cuts
  // through the path of the moving runners, rods or free-lift ram.
  const rear=[-726,-749,-961][j]
  box(g,colour,0,top-70-j*9,rear,x*2+43,131,17,metal)
  box(g,ink,0,top-129-j*9,rear,x*2+47,14,20)
  box(g,colour,0,lo+48,rear,2*x+32,92,15,metal)
  for(const s of both){
    box(g,colour,s*(x-1),top-66-j*9,z,45,122,2*Math.abs(rear-z),metal)
    box(g,colour,s*(x-1),lo+37,z,39,71,2*Math.abs(rear-z),metal)
    if(!compact){
      for(const y of [lo+53,top-56-j*9])for(const xx of [x-29,x-89]){
        cyl(g,ink,s*xx,y,rear+8,12,2,'z')
        hex(g,s*xx,y,rear+10,9,3,'z')
      }
      for(let n=0;n<3;n++) {
        const xx=s*(85+n*75)
        box(g,iron,xx,top-70-j*9,rear+9,55,39,3)
        box(g,ink,xx,top-70-j*9,rear+11,50,35,3)
      }
    }
  }
}
function carriage(g,compact) {
  // Lower channel and side guide rollers follow the fork top, including
  // through free lift. Their upper centres remain inside the inner rails
  // at the maximum fork height with 224 mm of rail above the upper axle.
  box(g,iron,0,77,-999,860,81,53,metal)
  box(g,panel,0,132,-992,736,55,41)
  for(const k of both) {
    box(g,iron,k*310,455,-997,67,808,53,metal)
    box(g,rim,k*310,455,-978,56,808,14,metal)
    for(const y of [136,800]){
      box(g,iron,k*294,y,-922,20,86,148,metal)
      cyl(g,ink,k*322,y,-864,55,30,'x')
      if(!compact){
        cyl(g,pin,k*306,y,-864,31,12,'x',metal)
        hex(g,k*287,y,-864,16,10)
        for (const yy of [y-28,y+28])bolt(g,k*302,yy,-937,6)
      }
    }
    box(g,iron,k*43,152,-944,29,61,83,metal)
    cyl(g,pin,k*43,144,-914,16,45,'x',metal)
  }
}

// Steel leaf-chain atlas. The outer plates and pin ends use the second
// half of the image. Distances along both straight runs and the sheave
// are mapped in mm so the 25 mm pitch does not stretch as the mast rises.
let chainSkin
function steelChain() {
  if(chainSkin)return chainSkin
  const map=texture(256,128,c=>{
    c.fillStyle='#24292d';c.fillRect(0,0,256,128)
    for(let j=0;j<5;j++){
      c.fillStyle='#535b60';c.fillRect(26*j,0,19,128)
      c.fillStyle='#8a9297';c.fillRect(26*j,0,5,128)
      c.fillStyle='#252b30';c.fillRect(26*j,(j%2)*64,19,5)
    }
    c.fillStyle='#414a50';c.fillRect(137,0,111,128)
    for(const [r,colour] of [[48,'#788188'],[37,'#2e3339'],[23,'#b6bdc2'],[15,'#727d85']]){
      c.fillStyle=colour
      c.beginPath()
      c.arc(192,64,r,0,2*pi)
      c.fill()
    }
  })
  map.wrapT=T.RepeatWrapping
  return chainSkin=new T.MeshStandardMaterial({map,metalness:.38,roughness:.55})
}

// Pair of continuous U-shaped runs. Only two boundary rings change
// length. Changing the UV origin on the crown follows the anchored end.
// Both side chains always share one draw call, as do the free-lift pair.
function reeving(g,station,r,z,compact,umbilical=false) {
  const n=compact?5:15, rings=n+3, width=umbilical?7:13, depth=umbilical?6:9
  const geo=new T.BufferGeometry(),idx=[]
  const a=new T.BufferAttribute(new Float32Array(rings*16*3),3)
  const normal=new T.BufferAttribute(new Float32Array(rings*16*3),3)
  const uv=new T.BufferAttribute(new Float32Array(rings*16*2),2)
  geo.setAttribute('position',a)
  geo.setAttribute('normal',normal)
  geo.setAttribute('uv',uv)
  for(let j=0;j<2;j++){
    const x=(j===0?-1:1)*station
    for(let k=0;k<rings;k++){
      const phi=Math.max(0,Math.min(n,k-1))*pi/n, s=Math.sin(phi), c=Math.cos(phi)
      for(let f=0;f<8;f++){
        const i=(j*rings+k)*8+f
        const side=(f===1||f===2||f===3||f===4)?1:-1
        const radius=r+((f===3||f===4||f===5||f===6)?-depth:depth)
        a.setXYZ(i,x+side*width,s*radius,z+c*radius)
        if(f===2||f===3||f===6||f===7)normal.setXYZ(i,side,0,0)
        else normal.setXYZ(i,0,s*(f<2?1:-1),c*(f<2?1:-1))
        uv.setXY(i,((f>>1)%2)*.5+(f%2?.488:.012),r*phi/25)
        if(k<rings-1 && !(f%2))idx.push(i,i+1,i+8,i+8,i+1,i+9)
      }
    }
  }
  geo.setIndex(idx)
  const skin=mesh(g,geo,compact||umbilical?ink:steelChain(),0,0,0)
  skin.name=umbilical?'Travelling service lines':'Reeved lift chains'
  skin.frustumCulled=false
  const baseline=a.array.slice()
  return (anchor,crown,load)=>{
    for(let j=0;j<2;j++)for(let k=0;k<rings;k++){
      const end=k===rings-1, y=k===0?anchor:end?load:crown
      const length=k===0?0:crown-anchor+r*pi*Math.min(k-1,n)/n+(end?crown-load:0)
      for(let f=0;f<8;f++){
        const i=(j*rings+k)*8+f
        a.setY(i,baseline[i*3+1]+y)
        uv.setY(i,length/25)
      }
    }
    a.needsUpdate=uv.needsUpdate=true
    geo.boundingBox=geo.boundingSphere=null
  }
}

function block(g,x,z,r,compact) {
  cyl(g,black,x,0,z,r-7,33,'x')
  for(const k of both) {
    cyl(g,iron,x+19*k,0,z,r+3,6,'x',metal)
    cyl(g,pin,x+22*k,0,z,r-17,3,'x',metal)
    cyl(g,ink,x+25*k,0,z,r-27,6,'x')
    if(!compact){
      for(let n=0;n<6;n++) {
        const phi=n*pi/3
        cyl(g,black,x+24*k,(r-13)*Math.sin(phi),z+(r-13)*Math.cos(phi),5,3,'x')
      }
      box(g,amber,x+24*k,r-16,z,2,8,3)
    }
  }
}
function cylinder(g,x,z,low,head,r,compact) {
  cyl(g,ink,x,(head+low)/2,z,r,head-low,'y',metal)
  box(g,iron,x,low+15,z,2*r+28,61,2*r+10,metal)
  for(const y of [head-10,low+59]){
    cyl(g,panel,x,y,z,r+6,32,'y',metal)
    cyl(g,pin,x,y+9,z,r+7,5,'y',metal)
  }
  if(!compact){
    cyl(g,iron,x,head+8,z,r-2,15,'y',metal)
    cyl(g,black,x,head+17,z,r-5,5)
    for(const y of [low+115,head-66]){
      cyl(g,pin,x,y,z+r,11,14,'z',metal)
      hex(g,x,y,z+r+10,9,12,'z')
    }
    pipe(g,ink,7,[[x,low+115,z+r+15],[x,low+117,z+r+27],
      [x,low+162,z+r+28],[x,head-107,z+r+28],[x,head-69,z+r+27],[x,head-66,z+r+15]])
  }
}
function hoist(parent,compact) {
  const pivot=group(parent,0,0,-centre), frame=group(pivot,0,0,centre)
  const main=group(frame), outer=group(frame), inner=group(frame), cab=group(frame)
  const free=group(frame), liftSheaves=group(outer,0,3732),freeSheaves=group(free)
  pivot.name='5500 • three stage mast'
  main.name='Main frame and side cylinder barrels'
  outer.name='Outer telescopic and side cylinder rods'
  inner.name='Inner telescopic and free-lift barrel'
  cab.name='Carriage runners and chain anchors'
  free.name='Free lift crosshead'
  for(const [j,obj] of [main,outer,inner].entries())rails(obj,j,compact)
  carriage(cab,compact)
  // The side pistons raise the outer telescopic at half the inner speed.
  // The opposite chain end is pinned to the foot of the inner frame.
  for(const k of both){
    const x=k*237
    cylinder(main,x,-838,141,3592,35,compact)
    box(main,iron,k*205,76,-795,162,42,141,metal)
    box(main,panel,x,113,-838,91,58,92,metal)
    box(main,iron,k*177,98,-788,47,78,42,metal)
    cyl(main,pin,k*177,127,-771,14,48,'x',metal)
    box(inner,iron,k*177,173,-936,56,122,63,metal)
    cyl(inner,pin,k*177,220,-905,13,41,'x',metal)
    cyl(outer,bright,x,1996,-838,24,3408,'y',metal)
    box(outer,iron,x,3727,-838,51,111,93,metal)
    box(outer,panel,k*320,3753,-781,176,71,63,metal)
    cyl(outer,pin,k*201,3732,-838,16,141,'x',metal)
    block(liftSheaves,k*177,0,67,compact)
    if(!compact) {
      cyl(liftSheaves,black,k*141,0,0,58,21,'x')
      cyl(liftSheaves,rim,k*129,0,0,65,5,'x',metal)
      box(main,iron,k*141,86,-788,32,49,35,metal)
      box(inner,iron,k*141,173,-930,32,90,69,metal)
    }
  }
  liftSheaves.position.z=-838
  // The central ram is carried by the innermost section. Only the visible
  // rod leaves the barrel. Its paired chains terminate at the cab yoke.
  cylinder(inner,0,-845,154,1703,46,compact)
  box(inner,iron,0,161,-892,145,100,148,metal)
  for(const k of both){
    box(inner,iron,k*43,242,-790,36,187,34,metal)
    box(inner,iron,k*43,145,-801,36,42,58,metal)
    cyl(inner,pin,k*43,303,-776,12,43,'x',metal)
    block(freeSheaves,k*43,0,69,compact)
  }
  cyl(free,bright,0,-844,-845,31,1552,'y',metal)
  box(free,iron,0,-31,-845,38,105,66,metal)
  cyl(free,edge,0,0,-845,15,159,'x',metal)
  for(const k of both)hex(free,k*82,0,-845,15,10)
  freeSheaves.position.z=-845
  // Batch rigid subassemblies independently so no hinge is baked shut.
  for(const m of [liftSheaves,freeSheaves])m.removeFromParent()
  for(const m of [main,outer,inner,cab,free,liftSheaves,freeSheaves])bakeTrim(m)
  outer.add(liftSheaves)
  free.add(freeSheaves)
  const side=reeving(frame,177,67,-838,compact)
  const centreLift=reeving(frame,43,69,-845,compact)
  const lines=compact?null:reeving(frame,141,62,-838,compact,true)
  let lastH,lastE
  return (s,e)=>{
    const arm=Math.max(.8,s.h+.37)
    pivot.rotation.set(Math.atan2(s.mastDZ||0,arm),0,-Math.atan2(s.mastDX||0,arm))
    const h=s.h*1000
    if(h===lastH&&e===lastE)return
    lastH=h
    lastE=e
    const ext=e*1000, offset=(h-83-ext)/2
    outer.position.y=ext*.5
    inner.position.y=ext
    cab.position.y=h
    free.position.y=ext+1818+offset
    liftSheaves.rotation.x=ext/(2*67)
    freeSheaves.rotation.x=offset/69
    side(127,3732+ext/2,220+ext)
    lines?.(103,3732+ext/2,204+ext)
    centreLift(303+ext,free.position.y,h+144)
  }
}

export class PickerChassis {
  constructor(parent,compact=false) {
    const root=this.root=group(parent)
    root.name='5500 • power unit, running gear and lift'
    const chassis=group(root)
    chassis.scale.setScalar(.001)
    const fixed=group(chassis)
    fixed.name='Tractor, battery tray and flared baselegs'
    power(fixed,compact)
    battery(fixed,compact)
    this.wheels=runningGear(chassis,fixed,compact)
    bakeTrim(fixed)
    this.beacon=beacon(chassis,compact)
    this.lift=hoist(chassis,compact)
  }
  update(s,extension,parked=false) {
    this.beacon?.(parked ? 0 : beaconOutput(s))
    this.wheels(s)
    this.lift(s,extension)
  }
}
