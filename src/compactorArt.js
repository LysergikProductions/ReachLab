// Dock 12. The filling throat stays open over a raised lip. The enclosed
// packer behind it is parked, with no powered cycle or disappearing freight.
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { box, cyl, group, mesh, rod, texture, batch, pi, rng } from './art.js'
import { compactor, envelopes } from './compactor.js'
import { FreightLabel, maxLabelRange } from './freightLabel.js'

const paint=0x147264, trim=0x239078, deep=0x0c4f49, dark=0x1b2a30,
  black=0x11191b, steel=0x52616b, zinc=0xb3bec3, amber=0xffba14, red=0xdc3229
const finish={plinth:deep,press:black,sill:paint,hood:paint,tower:paint,
  flashing:dark,post:amber,rail:amber}

// At 90° the large overhead sign fades from 15 to 25 m. The smaller
// panels still fade from 6 to 10 m, all in the same atlas and draw call.
const titleRangeScale=2.5
function decals(root){
  const quads=[]
  const centre=new T.Vector3(.113,2.456,0)
  const map=texture(1024,512,g=>{
    function fill(x,y,w,h,c){
      g.fillStyle=c
      g.fillRect(x,y,w,h)
    }
    function text(t,x,y,size,w,c){
      g.fillStyle=c
      g.font='900 '+size+'px Arial, sans-serif'
      g.textAlign='center'
      g.fillText(t,x,y,w)
    }
    const ink='#14262c', gold='#ffbf17', ivory='#f2f4df', danger='#c73025'
    fill(0,0,1024,512,ink)
    fill(0,0,155,128,gold)
    text('12',77,102,102,142,ink)
    text('TRASH COMPACTOR',592,92,80,806,ivory)
    fill(0,140,1024,86,gold)
    g.fillStyle=ink
    for(let x=-112;x<1024;x+=112){
      g.beginPath()
      g.moveTo(x,140)
      g.lineTo(x+56,140)
      g.lineTo(x+112,226)
      g.lineTo(x+56,226)
      g.fill()
    }
    const random=rng(49)
    for(let i=0;i<530;i++)fill(random()*1024,140+random()*86,random()*9+1,random()*2+1,'#a5b0a963')
    fill(0,240,344,272,ivory)
    fill(6,246,332,78,danger)
    text('DANGER',172,305,62,316,ivory)
    text('KEEP OUT',172,396,65,316,ink)
    text('CRUSH HAZARD',172,452,35,315,ink)
    text('RISQUE D’ÉCRASEMENT',172,490,24,311,ink)
    fill(364,240,312,272,'#e2e6db')
    fill(373,250,294,52,ink)
    text('RW    /    TC–12',520,288,32,274,ivory)
    text('PACKER  •  STANDBY',520,350,25,277,ink)
    text('PRESSE  •  EN ATTENTE',520,388,21,287,ink)
    for(let x=382;x<652;x+=3+random()*6)fill(x,414,1+random()*4,66,ink)
    text('12   007   0492',520,504,19,240,ink)
    fill(698,240,326,55,danger)
    text('EMERGENCY STOP',861,281,32,302,ivory)
    text('GENERAL WASTE',861,378,31,302,ivory)
    text('DÉCHETS',861,423,37,304,ivory)
    fill(698,455,326,57,ink)
    text('READY     •     STOP',861,495,29,296,ivory)
  })
  function tag(x,y,z,w,h,u,v,du,dv,rangeScale=1) {
    const p=new T.PlaneGeometry(w,h), uv=p.attributes.uv
    p.setAttribute('labelRangeScale',new T.BufferAttribute(new Float32Array(uv.count).fill(rangeScale),1))
    for(let i=0;i<4;i++)
      uv.setXY(i,(u+1+(du-2)*uv.getX(i))/1024,1-(v+1+(dv-2)*(1-uv.getY(i)))/512)
    quads.push(p.rotateY(pi/2).translate(x-centre.x,y-centre.y,z-centre.z))
  }
  tag(centre.x,centre.y,centre.z,2.32,.297,0,0,1024,128,titleRangeScale)
  tag(.095,.867,0,1.679,.134,0,140,1024,86)
  tag(.01,1.902,1.024,.285,.225,0,240,344,272)
  tag(.035,.386,-.46,.288,.238,364,240,312,272)
  tag(.168,1.438,-1.03,.261,.046,698,240,326,55)
  tag(.096,.685,0,.447,.157,698,309,326,140)
  tag(.168,1.543,-1.03,.234,.04,698,455,326,57)
  // The title is only 1.5 mm above its backing. Match the freight labels'
  // depth bias and camera-specific fade, measured from the title itself.
  const labels=new T.Mesh(mergeGeometries(quads),new FreightLabel({
    map,roughness:.77,emissiveMap:map,emissive:0x707070,
  }))
  labels.material.defines.USE_LABEL_RANGE_SCALE=1
  labels.position.copy(centre)
  root.add(labels)
  return labels
}

// Control station with positive stop, pilot lamps and conduit.
function cabinet(g) {
  const z=-1.03
  box(g,steel,.081,1.445,z,.164,.647,.321)
  box(g,0xe1e5dc,.164,1.445,z,.005,.616,.298)
  for(const side of [-1,1]){
    for(const y of [1.158,1.735])cyl(g,steel,.168,y,z+side*.128,.009,.01,'x')
    const at=z+side*.067
    cyl(g,dark,.178,1.645,at,.041,.028,'x')
    cyl(g,side>0?0x35cd83:red,.2,1.645,at,.032,.025,'x')
  }
  cyl(g,amber,.173,1.287,z,.095,.014,'x')
  cyl(g,black,.204,1.287,z,.036,.056,'x')
  cyl(g,red,.235,1.287,z,.069,.038,'x')
  cyl(g,0xff4131,.255,1.287,z,.061,.006,'x')
  for(const side of [-1,1]) {
    cyl(g,dark,.076,1.098,z+side*.062,.024,.061)
    cyl(g,steel,.076,1.104,z+side*.062,.027,.023)
    rod(g,black,[.076,1.08,z+side*.062],[0,.836,z+side*.062],.032,true)
  }
  box(g,deep,.083,1.788,z,.226,.029,.382)
  cyl(g,dark,.068,2.027,z,.081,.068,'x')
  cyl(g,0xffac19,.112,2.027,z,.059,.039,'x','lit')
  box(g,dark,.09,2.113,z,.092,.015,.19)
}

function ram(g) {
  // The gate lift cylinder's pivot, gland and piston rod are separate.
  const z=1.025
  for(const y of [.79,1.715]) {
    box(g,deep,.052,y,z,.106,.133,.204)
    cyl(g,steel,.103,y,z,.054,.236,'z')
    for(const k of [-1,1])cyl(g,zinc,.103,y,z+k*.12,.027,.018,'z')
  }
  cyl(g,zinc,.103,1.527,z,.036,.337)
  cyl(g,dark,.103,1.101,z,.077,.521)
  for (const y of [.86,1.346]) {
    cyl(g,steel,.103,y,z,.085,.057)
    cyl(g,zinc,.103,y,z,.088,.015)
    cyl(g,zinc,.103,y,z+.096,.018,.06,'z')
  }
  for(const j of [0,1]){
    const y=j?1.346:.86, r=1.17+j*.023
    const path=new T.CatmullRomCurve3([
      [.103,y,z+.126],[.118,y-.024,r],[.121,y-.114,r+.012],
      [.11,.598-j*.047,r+.012],[.078,.552-j*.046,r],[-.012,.552-j*.046,r-.041],
    ].map(p=>new T.Vector3(...p)))
    mesh(g,new T.TubeGeometry(path,24,.013,6,false),black,0,0,0)
  }
}

export function createCompactor(scene) {
  const root=group(scene,compactor.face,0,compactor.centre)
  root.name='Dock 12 • Trash compactor'
  for (const [part,x0,x1,y0,y1,z0,z1] of envelopes){
    if(!(part in finish))continue // Cabinet and ram are detailed separately.
    box(root,finish[part],(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0)
  }

  // Original jambs and lintel surround the sealed transfer into the bin.
  box(root,steel,-1.5,3.24,0,.72,.8,2.55)
  box(root,dark,.098,2.456,0,.027,.328,2.357)
  box(root,trim,.039,2.695,0,.127,.055,2.486)
  box(root,deep,.087,2.211,0,.031,.1,2.44)
  box(root,dark,-.74,2.148,0,1.47,.024,1.668)
  // Ribbed backstop, wear strips and the lower channel of the feed throat.
  box(root,steel,-.738,.571,0,1.361,.004,1.68)
  for(let i=-4;i<=4;i++) {
    box(root,0x2e4146,-1.415,1.357,i*.184,.011,1.557,.159)
    box(root,steel,-1.405,1.357,i*.184+.067,.014,1.557,.014)
  }
  for (const y of [.747,1.754,2.061])box(root,dark,-1.393,y,0,.029,.073,1.675)
  box(root,steel,.088,.857,0,.011,.185,1.687)
  box(root,zinc,.014,.969,0,.16,.026,1.702)
  box(root,dark,.023,.08,0,.062,.137,2.43)
  for(const side of [-1,1]){
    box(root,steel,-1.5,1.55,side*1.38,.72,3.1,.21)
    box(root,zinc,-1.134,1.546,side*1.385,.016,3.09,.063)
    box(root,deep,-.737,1.373,.837*side,1.363,1.576,.01)
    for(let j=0;j<7;j++)box(root,0x28403d,-.16-j*.182,1.396,.828*side,.037,1.493,.011)
    box(root,dark,.021,1.555,.852*side,.042,1.188,.034)
    box(root,trim,.024,1.414,side*1.209,.051,2.476,.042)
    for(let j=0;j<5;j++){
      const x=-1.64+j*.373
      box(root,deep,x,1.309,side*1.243,.055,2.593,.045)
      box(root,trim,x+.023,1.309,side*1.263,.009,2.593,.015)
    }
    box(root,dark,.01,.355,side*.583,.022,.388,1.074)
    box(root,paint,.025,.353,side*.583,.018,.349,1.038)
    for(const y of [.235,.477]) {
      cyl(root,zinc,.037,y,side*1.082,.012,.011,'x')
      cyl(root,steel,.046,y,side*.073,.017,.068)
    }
    if(side>0)for(let i=0;i<5;i++) {
      box(root,dark,.036,.237+i*.057,.584,.006,.027,.69)
      box(root,trim,.047,.252+i*.057,.584,.026,.012,.707)
    }
    for(const x of [-.55,.77]){
      const z=side*1.56
      box(root,steel,x,.022,z,.233,.044,.233)
      for(const a of [-1,1])for(const b of [-1,1])cyl(root,zinc,x+.086*a,.052,z+.086*b,.015,.017)
      box(root,dark,x,1.093,z,.122,.012,.122)
      for(const y of [.755,.889])box(root,dark,x,y,z,.124,.068,.124)
    }
  }
  cabinet(root)
  ram(root)
  root.labels=decals(root)
  root.labelCentre=root.labels.getWorldPosition(new T.Vector3())
  root.labelRange=maxLabelRange*titleRangeScale
  return batch(root)
}
