// Rigid battery assemblies. Dimensions here are in mm, X across the truck,
// Z towards the operator. Only the leads outside the case change with charging.
import * as T from 'three'
import { box, cyl, decal, group, mesh, pi, rng, roundBox, texture } from './art.js'
import { bakeTrim } from './trim.js'
import { specFor } from './spec.js'
import { batteryOutlet } from './plugSpec.js'

// Faces are measured from the truck centre. Roller crowns set the pack datum.
export const bays = {
  '7500': { z:-375, span:378, width:352, face:496, gate:544, sill:166, high:405,
    crown:230, radius:24, top:834, roof:889, cells:3, fleet:'180101' },
  '4250': { z:-645, span:496, width:476, face:489, gate:529, sill:128, high:402,
    crown:190.5, radius:25.5, top:914, roof:1016, cells:3, fleet:'190215' },
  '5500': { z:-509, span:332, width:314, face:457, gate:501, sill:170, high:300,
    crown:202, radius:17, top:867, roof:972, cells:2, fleet:'170502' },
}
const steel=(color,metalness=.27,roughness=.45)=>new T.MeshStandardMaterial({color,metalness,roughness})
const black=steel(0x121418,.18,.30), edge=steel(0x26292c,.18,.30),
  shadow=steel(0x0c0e10), frame=steel(0x30333a), red=steel(0x921622),
  zinc=steel(0xadaca4,.55,.37), thread=steel(0x67645c,.55,.37),
  roller=steel(0x6b6865,.55,.37), dark=steel(0x313234,.55,.37)
const sides=[-1,1]
const maps=new Map()

// A satin black end sheet with rubbed paint, data sticker and stencilled
// maker's panel. The wired end leaves room for the U of the flexible pair.
function finish(model,side,gate=false) {
  const key=model+'/'+side+'/'+gate
  if(maps.has(key))return maps.get(key)
  const b=bays[model], spec=specFor({truck:model})
  const w=gate?b.span:b.width, h=gate?b.high-b.sill:b.top-b.crown
  const rand=rng(Number(model)+10*side+Number(gate))
  const map=texture(Math.round(w*1.6),Math.round(h*1.6),(c,W,H)=>{
    c.scale(W/w,H/h)
    c.fillStyle=gate?'#383b40':'#0e1012'
    c.fillRect(0,0,w,h)
    // Subtle roll and edge darkening. No painted-in reflections.
    for(let i=0;i<75;i++){
      c.fillStyle=rand()>.5?'#bbc2c401':'#08080804'
      c.fillRect(rand()*w,0,1+rand()*14,h)
    }
    for(let j=0;j<16;j++){
      c.fillStyle='#0504050b'
      c.fillRect(0,j,w,1);c.fillRect(j,0,1,h);c.fillRect(w-j-1,0,1,h)
    }
    if(gate) {
      // Rub-through along the top edge and inside of the punched grip.
      const {p}=gateProfile(model,b)
      for(const path of [p,...p.holes]){
        const points=path.getSpacedPoints(path===p?280:125)
        for(let j=1;j<points.length;j++) {
          const a=points[j-1],d=points[j]
          if(a.y<b.sill+20 || rand()<.29)continue
          c.strokeStyle=rand()>.6?'#d8c6a87a':'#d0cbbb42'
          c.lineWidth=1.5+rand()*2.3
          c.beginPath();c.moveTo(w/2-a.x,b.high-a.y);c.lineTo(w/2-d.x,b.high-d.y);c.stroke()
        }
      }
    } else {
      const wired=side===(model==='5500'?-1:1), picker=model==='5500', reach=model==='7500'
      const mw=reach?(wired?145:240):picker?189:227, mh=mw*.56
      const y=b.top-(reach?(wired?569:554):picker?502:561)-mh/2
      c.save()
      c.translate((w-mw)/2,y)
      c.rotate((rand()-.5)*.033)
      c.scale(mw/240,mw/240)
      c.fillStyle='#c4b8a5';c.fillRect(-1,-1,242,136)
      c.fillStyle='#1b1d20';c.fillRect(0,0,240,134)
      for(let i=0;i<11;i++){
        c.fillStyle='#b48844';c.fillRect(6,8+5*i,228,.65)
      }
      c.fillStyle='#efa926';c.beginPath();c.moveTo(61,0);c.lineTo(120,24);c.lineTo(179,0);c.fill()
      c.fillRect(5,106,230,23)
      c.fillStyle='#151719';c.fillRect(10,34,220,26)
      c.textAlign='center';c.font='900 italic 28px Arial';c.fillStyle='#f2f0ec'
      c.fillText('REACHWORKS',120,58,214)
      c.fillStyle='#ffcc79';c.font='bold 13px Arial'
      c.fillText('M O T I V E   P O W E R',120,79)
      c.fillStyle='#efeee4';c.font='10px monospace'
      c.fillText(b.cells*6+' CELL    •    Pb    •    TRACTION',120,97)
      c.fillStyle='#191b1c';c.font='900 17px Arial'
      c.fillText((spec.volts??36)+' V     /     '+spec.capacityAh+' Ah',120,124)
      c.restore()
      const u=w*.5-55, v=y-42
      c.fillStyle='#e1e1d7';c.fillRect(u,v,110,36)
      c.fillStyle='#191a18';c.font='bold 8px monospace'
      c.fillText('RW '+b.fleet+'  '+(spec.volts??36)+'V  '+spec.capacityAh+'Ah',u+5,v+11)
      for(let x=6;x<104;x+=1.6+rand()*2.7)
        c.fillRect(u+x,v+14,.6+rand()*1.8,17)
      // Paint marker numerals. Each is drawn as a separate pen stroke.
      const strokes={
        0:[5,1,2,3,0,11,2,16,6,15,9,8,8,2,5,0,3,1],
        1:[1,5,6,0,4,16], 2:[0,5,3,1,7,0,9,4,1,15,9,14],
        5:[9,0,2,1,1,7,6,6,9,9,7,14,3,16,0,14],
        7:[1,0,10,0,3,17], 8:[7,7,9,4,8,1,4,0,1,3,4,8,8,12,7,16,2,16,0,13,3,9,7,6],
        9:[7,6,3,8,1,6,2,2,5,0,9,2,6,16]
      }
      c.save()
      const sc=wired?1.9:2.57
      c.translate(w*.5-35*sc,wired?y+mh+(reach?54:12):v-59)
      c.rotate(-.025)
      c.scale(sc,sc);c.lineCap='round';c.lineJoin='round'
      for(const digit of b.fleet) {
        const p=strokes[digit]
        c.save();c.translate(.8*rand(),2*rand());c.rotate(rand()*.14-.07)
        c.strokeStyle='#ebeee0df';c.lineWidth=1.35+rand()*.6;c.beginPath()
        for(let j=0;j<p.length;j+=2)c.lineTo(p[j]+rand()*.5,p[j+1])
        c.stroke();c.restore();c.translate(12,0)
      }
      c.restore()
      c.fillStyle='#ddbb3c';c.beginPath();c.arc(38,48,9,0,2*pi);c.fill()
    }
    // Local clusters of scuff marks from handling, biased to the edges.
    c.lineCap='round'
    for(let i=0;i<(gate?31:19);i++) {
      const x=rand()*w, y=rand()**2*h*(rand()<.65?.32:1)
      const a=rand()*.84-.42
      for(let j=0;j<4;j++) {
        const start=x+12*rand(), height=y+(rand()-.5)*9, len=rand()**2*46
        c.lineWidth=.35+rand()*1.1;c.strokeStyle=gate?'#c9c3af44':'#b6b4a626'
        c.beginPath();c.moveTo(start,height);c.lineTo(start+len,height+a*len);c.stroke()
      }
    }
    for(let i=0;i<2300;i++){
      c.fillStyle=rand()<.6?'#d9ceaf18':'#18151234'
      c.fillRect(rand()*w,rand()*h,.35+rand()*1.25,.6+rand())
    }
  })
  const material=new T.MeshStandardMaterial({map,roughness:gate?.5:.33,metalness:gate?.26:.16})
  material.userData.bayPaint=true
  if(!gate){
    material.polygonOffset=true
    material.polygonOffsetFactor=-1
    material.polygonOffsetUnits=-1
  }
  maps.set(key,material)
  return material
}

// Side plates are drawn in Z,Y. Their rounded edges and apertures have
// thickness, including when seen through the bay from the opposite side.
function pressing(g,shape,coat,x,depth,bevel,uv) {
  const geo=new T.ExtrudeGeometry(shape,{depth:depth-2*bevel,bevelThickness:bevel,
    bevelSize:bevel,bevelSegments:2,curveSegments:5})
  if(uv){
    const {position:p,uv:a}=geo.attributes
    for(let i=0;i<p.count;i++)
      a.setXY(i,.5-p.getX(i)/uv.span,(p.getY(i)-uv.sill)/(uv.high-uv.sill))
  }
  geo.translate(0,0,bevel).rotateY(-pi/2)
  return mesh(g,geo,coat,x,0,0)
}
function hole(shape,z,y,r){
  const p=new T.Path()
  p.absarc(z,y,r,0,2*pi,true)
  shape.holes.push(p)
}
function slot(shape,z,y,w,h,r,slant=0){
  const a=z-w/2,b=z+w/2,l=y-h/2,t=y+h/2
  const p=new T.Path()
  p.moveTo(a+r,l);p.lineTo(b-r,l);p.quadraticCurveTo(b,l,b,l+r)
  p.lineTo(b,t-r);p.quadraticCurveTo(b,t,b-r,t)
  p.lineTo(a+r,t-slant);p.quadraticCurveTo(a,t-slant,a,t-slant-r)
  p.lineTo(a,l+r);p.quadraticCurveTo(a,l,a+r,l)
  shape.holes.push(p)
}
function gateProfile(model,b){
  const p=new T.Shape(),r=b.span/2-7,y=b.high-2,l=b.sill+2
  const picker=model==='5500',dock=model==='4250'
  const screw=picker?91:dock?72:44, height=picker?237:dock?227:259
  p.moveTo(-r+6,l);p.lineTo(r-6,l);p.quadraticCurveTo(r,l,r,l+7)
  p.lineTo(r,y-9);p.quadraticCurveTo(r,y,r-9,y)
  if(picker){
    p.lineTo(-r+6,y);p.quadraticCurveTo(-r,y,-r,y-6)
    for(const z of [-91,91])slot(p,z,height,74,45,5)
  }else{
    p.bezierCurveTo(-r*.53,y,-r*.42,y-3,-r+22,y-(dock?33:62))
    p.quadraticCurveTo(-r,y-(dock?41:72),-r,y-(dock?42:76))
    slot(p,dock?-7:10,y-(dock?64:62),dock?274:205,dock?41:51,12,dock?9:14)
    if(dock)for(const z of [163,188]){
      const cut=new T.Path()
      cut.moveTo(z,y-85);cut.lineTo(z+11,y-85);cut.lineTo(z-4,y-49);cut.lineTo(z-15,y-49)
      cut.closePath();p.holes.push(cut)
    }
    hole(p,screw,height,18.5)
  }
  p.lineTo(-r,l+6);p.quadraticCurveTo(-r,l,-r+6,l)
  return {p,screw,height}
}

// The near gate carries a captive adjuster. The other end of the tray
// bears on a fixed stop. X increases outward in either mirrored end group.
function retainer(g,b,model,side,compact) {
  const {p,screw:z,height:y}=gateProfile(model,b)
  const x=b.gate, back=x-11, a=b.face
  pressing(g,p,compact?frame:finish(model,side,true),x,11,1.6,b)
  const screwSide=model==='5500'?side>0:side<0
  if(screwSide)cyl(g,shadow,back-.75,y,z,22,1.5,'x')
  if(screwSide) {
    cyl(g,thread,x-7,y,z,14.2,6,'x')
    cyl(g,zinc,x-3.4,y,z,13,.99,'x')
    box(g,dark,x-2.78,y,z,.6,3,23).rotation.x=.78
  }
  if(compact)return
  for(const k of sides) {
    const j=k*(b.span/2-6)
    // Two cheeks and a return on the channel take the gate ends.
    box(g,shadow,back-4,b.sill+72,j,7,144,18)
    roundBox(g,frame,x+2,b.sill+73,j,5,146,16,1.6)
    box(g,frame,x-5,b.sill+72,j+9*k,17,144,5)
    if(model==='4250'){
      cyl(g,dark,x+.6,167,k*195,9,2,'x')
      cyl(g,thread,x+2,167,k*195,6,2,'x')
    }
  }
  if(screwSide) {
    // Threaded bush, locknut and short exposed screw behind the slot head.
    cyl(g,dark,back-5,y,z,24,10,'x')
    mesh(g,new T.CylinderGeometry(17,17,6,6),thread,back-12,y,z).rotation.z=pi/2
    cyl(g,thread,(a+back)/2,y,z,9,back-a,'x')
    const length=back-15-a-6
    if(length>1) {
      const curve=[]
      for(let i=0;i<=length*6;i++){
        const t=i/6
        curve.push(new T.Vector3(a+6+t,y+9*Math.cos(t*2.5),z+9*Math.sin(t*2.5)))
      }
      mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(curve),curve.length,1,5,false),zinc,0,0,0)
    }
    roundBox(g,dark,a+3,y,z,6,56,76,2)
  } else {
    cyl(g,shadow,back-1.5,y,z,22,3,'x')
    roundBox(g,frame,(a+2+back-3)/2,y,z,back-a-5,58,model==='5500'?93:162,3)
    box(g,shadow,a+1,y,z,2,48,model==='5500'?78:149)
  }
}

function rollerBed(g,b,model){
  const {face,span,crown,radius:r}=b, y=crown-r
  box(g,model==='7500'?red:frame,0,crown-2*r-5,0,face*2+33,8,span)
  for(const k of sides) {
    box(g,frame,0,y-1,k*(span/2-9),face*2,2*r-4,17)
    // Inboard wear strips on the two compartment walls.
    roundBox(g,thread,0,585,k*(span/2-2),face*2-48,39,5,2)
    for(const x of [-.84,-.28,.28,.84])
      cyl(g,dark,x*face,585,k*(span/2-5),5.5,2,'z')
  }
  const count=model==='5500'?10:11, step=2*(face-49)/(count-1)
  for(let i=0;i<count;i++){
    const x=(i-(count-1)/2)*step
    cyl(g,dark,x,y,0,10,span,'z')
    cyl(g,roller,x,y,0,r*.81,span-60,'z')
    for(const k of sides){
      cyl(g,thread,x,y,k*(span/2-57),r,37,'z')
      cyl(g,zinc,x,y,k*(span/2-37),r-1,3,'z')
      cyl(g,dark,x,y,k*(span/2-27),r-3,16,'z')
    }
  }
}

// Six cells per row. Reverse each successive row and bring both poles
// back to the matched glands on the wired face.
function lid(g,b,model){
  const pitch=(2*b.face-47)/6, row=(b.width-18)/b.cells
  const h=b.top, z0=row*(b.cells-1)/2, x0=pitch*2.5, offset=pitch*.31
  const cap=model==='7500'? .65:1
  const top=group(g,0,h,0)
  top.scale.y=cap
  for(let i=0;i<b.cells;i++)for(let j=0;j<6;j++){
    const x=(j-2.5)*pitch,z=i*row-z0,dir=i===1?-1:1
    box(top,frame,x,5,z,pitch-2,9,row-2)
    cyl(top,shadow,x,15,z,24,14)
    cyl(top,0xcf8e22,x,23,z,19,7)
    for(const k of sides){
      cyl(top,thread,x+k*offset,17,z,14,17)
      cyl(top,zinc,x+k*offset,30,z,9,11)
    }
    if(j<5)box(top,edge,x+pitch/2,26,z,pitch-2*offset+18,10,24)
    else if(i<b.cells-1)box(top,edge,(x+offset)*dir,26,z+row/2,24,10,row+18)
  }
  for(const sign of sides){
    const pole=batteryOutlet(model==='4250',model==='5500',sign).multiplyScalar(1000)
    const end=pole.z-b.z,x=(sign>0 && b.cells===3?1:-1)*(x0+offset)
    const points=[[x,h+31*cap,sign*z0],[x,h+47*cap,sign*z0]]
    const side=Math.sign(pole.x), outer=side*(b.face-32)
    if(x*side<0)points.push([x+side*47,h+59*cap,sign*z0],[0,h+59*cap,sign*z0],[outer-side*53,h+59*cap,sign*z0])
    points.push([outer,h+48*cap,sign*z0],[outer,h+39*cap,end],
      [outer,pole.y+19,end],[pole.x-side*20,pole.y,end],[pole.x,pole.y,end])
    const wire=sign>0?red:shadow
    mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))),38,8,8,false),wire,0,0,0)
    roundBox(g,wire,x,h+32*cap,sign*z0,34,19*cap,33,4)
  }
}
function pack(g,b,model,compact){
  const {face,top,crown,width}=b, h=top-crown
  roundBox(g,black,0,crown+h/2,0,face*2-16,h,width,5)
  for(const k of sides) {
    const end=group(g);end.scale.x=k
    // Welded cheeks extend past the lid to form two lifting eyes.
    roundBox(end,black,face-5,crown+h/2,0,10,h,width,4)
    decal(g,finish(model,k),k*(face+.23),crown+h/2,0,width-8,h-7,k*pi/2)
    box(end,edge,face-3,top-3,0,7,5,width-10)
    if(compact)continue
    const p=new T.Shape(),rise=model==='7500'?45:60
    p.moveTo(-55,-1);p.lineTo(-36,rise-10);p.quadraticCurveTo(-32,rise,-22,rise)
    p.lineTo(22,rise);p.quadraticCurveTo(32,rise,36,rise-10);p.lineTo(55,-1)
    p.closePath();hole(p,0,rise-23,15)
    pressing(group(end,0,top,0),p,black,face-1,11,1.4)
    box(g,black,0,top+9,k*(width/2-4),2*face-18,20,8)
    box(g,edge,0,top+19,k*(width/2-4),2*face-20,4,10)
  }
  if(!compact)lid(g,b,model)
}
function unit(root,b){
  const g=group(root,0,0,b.z*.001)
  g.scale.setScalar(.001)
  return g
}
export function parkedBattery(root,model){
  const b=bays[model],g=unit(root,b)
  pack(g,b,model,true)
  for(const side of sides){
    const end=group(g);end.scale.x=side
    retainer(end,b,model,side,true)
  }
  return g
}
export function batteryBay(root,model){
  const b=bays[model]
  // Bake each rigid assembly independently. Inspection can then remove
  // only the tray without losing the frame, gates or roller bearings.
  const tray=unit(root,b),bed=unit(root,b),gates=unit(root,b)
  tray.name=model+' • black traction battery'
  tray.userData.batteryPack=tray.userData.serviceUnit=true
  bed.name=model+' • roller bed'
  bed.userData.serviceUnit=true
  gates.name=model+' • battery retainers'
  gates.userData.servicePanel=true
  pack(tray,b,model,false)
  rollerBed(bed,b,model)
  for(const side of sides){
    const end=group(gates);end.scale.x=side
    retainer(end,b,model,side,false)
  }
  for(const part of [tray,bed,gates])bakeTrim(part)
  return tray
}
