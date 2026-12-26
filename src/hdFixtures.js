// Optional lighting hardware. Positions are metres in the guard frame or
// in the fixed dock frame. Each optical origin is out in the air, with
// +Z facing down the beam. No lights or meshes are allocated in Standard.
import * as T from 'three'
import { group, box, cyl, roundBox, mesh, pi, V } from './art.js'
import { bakeTrim } from './trim.js'
import { vans } from './shipment.js'

const charcoal=0x20252a, recess=0x0e1318, graphite=0x353d43, edge=0x4b555e
const silver=0xc3ccd1, zinc=0x86929c, yellow=0xffbb0b, gold=0xd98a04
const sides=[-1,1]

function cable(g,coords,r=.0033) {
  const path=new T.CatmullRomCurve3(coords.map(p=>new V(...p)))
  mesh(g,new T.TubeGeometry(path,coords.length*3,r,6,false),recess,0,0,0)
}
function electroplated(g,colour,x,y,z,r,t,axis='y') {
  return cyl(g,colour,x,y,z,r,t,axis,'metal')
}
function socket(g,x,y,z,r,axis='y',sign=1) {
  const hub=group(g,x,y,z)
  if(axis==='x')hub.rotation.z=-sign*pi/2
  if(axis==='z')hub.rotation.x=sign*pi/2
  if(axis==='y' && sign<0)hub.rotation.x=pi
  electroplated(hub,zinc,0,0,0,r*1.22,r*.24)
  for(const [radius,height,yPos,colour] of [[r,r*.71,r*.45,silver],[r*.5,.08*r,.82*r,charcoal]]) {
    mesh(hub,new T.CylinderGeometry(radius,radius,height,6),colour,0,yPos,0,'metal')
  }
}
function shell(g,c,contour,n=32) {
  const points=contour.map(p=>new T.Vector2(...p))
  const profile=new T.LatheGeometry(points,n)
  profile.rotateX(pi/2)
  return mesh(g,profile,c,0,0,0)
}
function lock(g,shadow=true) {
  bakeTrim(g,shadow)
  for(const child of g.children.slice()) if(child.isGroup)g.remove(child)
}
function source(color,emissive) {
  return new T.MeshStandardMaterial({color,emissive,roughness:.22,metalness:.16,emissiveIntensity:0})
}

// Small sealed six-die housings below the leading edge. The rail channels
// extend to ±334 mm, so both optical axes pass outboard of the steel.
function floods(root,s,led) {
  const x=s*.432, y=2.036, z=-.823
  const g=group(root,x,y,z)
  g.name=s<0?'Left work light':'Right work light'
  const bracket=group(g)
  roundBox(bracket,graphite,0,.064,0,.121,.012,.058,.004)
  for (const k of sides) {
    roundBox(bracket,graphite,k*.052,.025,0,.006,.077,.039,.003)
    electroplated(bracket,edge,k*.048,0,0,.012,.009,'x')
    socket(bracket,k*.055,0,0,.008,'x',k)
    socket(bracket,k*.032,.058,0,.005,'y',-1)
  }
  const head=group(bracket)
  head.rotation.set(.171,pi+s*.050,0,'YXZ')
  roundBox(head,charcoal,0,0,0,.094,.072,.061,.013)
  for(let j=-4;j<=4;j++)
    roundBox(head,graphite,j*.009,0,-.033,.003,.057,.018,.0012)
  roundBox(head,graphite,0,0,.024,.097,.077,.022,.010)
  roundBox(head,recess,0,0,.034,.091,.071,.009,.004)
  roundBox(head,edge,0,0,.0387,.081,.059,.003,.0014)
  for(const i of sides)for(const j of sides)
    socket(head,i*.041,j*.031,.038,.003,'z')

  const dome=new T.SphereGeometry(1,12,8,0,2*pi,0,pi/2)
  dome.rotateX(pi/2)
  const diodes=new T.InstancedMesh(dome,led,6)
  let n=0
  for(const i of [-1,0,1])for(const j of sides) {
    const u=.026*i, v=.013*j
    cyl(head,recess,u,v,.041,.0128,.002,'z')
    electroplated(head,silver,u,v,.042,.0118,.002,'z')
    diodes.setMatrixAt(n++,new T.Matrix4().makeScale(.0098,.0098,.0042).setPosition(u,v,.043))
  }
  cable(bracket,[[0,-.005,.028],[.018*s,-.008,.060],[.015*s,.026,.085],
    [-.026*s,.082,.103],[-.195*s,.082,.103],[-.406*s,.082,.103]])
  for(const a of [.15,.319])box(bracket,graphite,-s*a,.086,.103,.009,.016,.020)
  // Leave only the optical pose and emitter outside the rigid batch.
  const origin=group(g,...new V(0,0,.050).applyQuaternion(head.quaternion).toArray())
  origin.quaternion.copy(head.quaternion)
  origin.name='Work light • optical axis'
  // Diode centres in head coordinates are 43 mm forward of the pivot.
  diodes.position.z=-.050
  origin.add(diodes)
  lock(bracket)
  return origin
}

function switchAssembly(root) {
  // Mount the sealed switch just below the centre spar, facing the operator.
  const boxMount=group(root,0,2.075,-.702)
  boxMount.name='4250 • work-light switch'
  const fixed=group(boxMount)
  roundBox(fixed,charcoal,0,.042,-.008,.044,.046,.046,.003)
  const panel=group(fixed)
  panel.rotation.x=.35
  roundBox(panel,graphite,0,0,-.006,.080,.083,.048,.007)
  roundBox(panel,recess,0,0,.017,.058,.074,.012,.005)
  for(const i of sides)for(const j of sides)
    socket(panel,i*.034,j*.029,.018,.003,'z')
  for(const s of sides) for(let j=0;j<3;j++)
    cyl(panel,edge,s*(.022+j*.001),0,.022-j*.001,.002,.051)
  lock(fixed)

  const hinge=group(boxMount)
  hinge.rotation.x=.35
  const rocker=group(hinge,0,0,.021)
  rocker.name='Work lamps • rocker'
  const button=group(rocker)
  roundBox(button,charcoal,0,0,0,.040,.057,.012,.004)
  // Shallow concave thumb surfaces, white dipped-beam symbol and ridges.
  for(const i of sides) {
    const face=group(button,0,i*.0135,.006)
    face.rotation.x=i*.13
    roundBox(face,graphite,0,0,0,.038,.029,.006,.002)
    if(i<0) {
      for(let j=-1;j<=1;j++)box(face,edge,0,.004*j,.0032,.026,.001,.001)
    } else {
      const outline=[]
      for(let j=0;j<=12;j++) {
        const u=pi*(j/12-.5)
        outline.push([.002+.009*Math.cos(u),.006*Math.sin(u),.0035])
      }
      outline.push([.001,0,.0035],outline[0])
      cableSymbol(face,outline)
      for(const k of [-1,0,1]) {
        const b=box(face,0xf2f4e8,-.006,.0038*k-.001,.0035,.009,.0013,.0005)
        b.rotation.z=.24
      }
    }
  }
  lock(button,false)
  const pilot=source(0x244f3d,0x58ffc6)
  const bar=box(rocker,pilot,0,-.022,.011,.020,.0028,.001)
  bar.castShadow=false
  return {rocker,pilot}
}
function cableSymbol(face,outline) {
  const path=new T.CatmullRomCurve3(outline.map(p=>new V(...p)))
  mesh(face,new T.TubeGeometry(path,24,.00073,5,false),0xf2f4e8,0,0,0)
}

export function workKit(guard) {
  const root=group(guard)
  root.name='4250 • forward lighting kit'
  const led=source(0x9caeb7,0xebf6ff)
  const left=floods(root,-1,led), right=floods(root,1,led)
  const {rocker,pilot}=switchAssembly(root)
  function set(on,powered=true) {
    rocker.rotation.x=on?-.21:.21
    led.emissiveIntensity=on&&powered?3.4:0
    pilot.emissiveIntensity=on&&powered?1.7:0
  }
  set(false)
  return {root,left,right,rocker,set}
}

// The two-link task lamp is independent of the sprung floor and cutaway
// roof. Its mounting plate bolts to the jamb opposite the control box.
const yaw=-pi/2+.116, pitch=.170
const X=-16.415, Y=2.677, Z=-1.099
function armBetween(g,ax,az,bx,bz,h) {
  const length=Math.hypot(bx-ax,bz-az)
  const arm=group(g,(ax+bx)/2,h,(az+bz)/2)
  arm.rotation.y=Math.atan2(bx-ax,bz-az)
  box(arm,yellow,0,0,0,.048,.051,length)
  box(arm,gold,.024,0,0,.0015,.022,length-.067)
}
function housing(g) {
  // Stamped cone with a rolled lip and inner matte-black cutoff baffle.
  shell(g,yellow,[[.002,-.172],[.051,-.172],[.060,-.163],[.061,-.106],
    [.089,-.075],[.103,.014],[.117,.13],[.118,.14],[.115,.144],
    [.110,.144],[.108,.135],[.100,.09],[.085,-.025],[.002,-.026]])
  shell(g,gold,[[.060,-.150],[.065,-.149],[.065,-.138],[.060,-.134]])
  shell(g,yellow,[[.099,-.003],[.109,-.002],[.110,.013],[.102,.016]])
  shell(g,recess,[[.112,.143],[.111,.131],[.098,.058],[.094,.024]])
  shell(g,silver,[[.095,.031],[.090,.024],[.071,.020],[.052,-.004],[.002,-.006]])
  for(const k of sides) {
    cyl(g,gold,k*.103,0,0,.032,.019,'x')
    electroplated(g,edge,k*.114,0,0,.026,.010,'x')
    socket(g,k*.128,0,0,.015,'x',k)
  }
  // Cable gland and cooling slots on the rear of the lamp.
  cyl(g,charcoal,0,0,-.180,.021,.019,'z')
  for(let k=0;k<8;k++){
    const rib=group(g)
    rib.rotation.z=k*pi/4
    box(rib,gold,0,.042,-.172,.008,.022,.002)
  }
  cable(g,[[0,0,-.181],[0,-.006,-.207],[-.076,.015,-.223],[-.14,.019,-.044],
    [-.137,.005,.002]],.006)
}

function dockPrototype() {
  const g=new T.Group(), fixed=group(g)
  // Attach to the unpainted part of the jamb above the bollard.
  const mount=group(fixed,-17.130,2.706,-1.441)
  roundBox(mount,yellow,0,0,0,.023,.287,.157,.004)
  for (const i of sides)for(const k of sides)
    socket(mount,.012,i*.116,k*.055,.010,'x')
  for (const i of sides) {
    box(mount,gold,.053,i*.063,0,.105,.014,.100)
    box(mount,yellow,.052,i*.072,0,.103,.009,.098)
  }
  const a=[-17.044,-1.441], b=[-16.438,-1.799]
  const c=[X-Math.cos(yaw)*.124,Z+Math.sin(yaw)*.124]
  armBetween(fixed,...a,...b,2.709)
  armBetween(fixed,...b,...c,2.654)
  for(const [x,z] of [a,b]) {
    const y=x===a[0]?2.704:2.682
    cyl(fixed,gold,x,y,z,.041,.099)
    for(const i of sides){
      electroplated(fixed,edge,x,y+.051*i,z,.033,.008)
      socket(fixed,x,y+.055*i,z,.015,'y',i)
    }
  }
  cable(fixed,[[-17.143,2.625,-1.487],[-17.010,2.572,-1.538],[-16.784,2.650,-1.588],
    [-16.437,2.646,-1.833],[-16.388,2.591,-1.799],[-16.414,2.609,-1.516],
    [c[0],2.622,c[1]-.070],[c[0],Y,c[1]]],.006)
  for(const u of [.28,.69]) {
    const clip=group(fixed,a[0]+u*(b[0]-a[0]),2.708,a[1]+u*(b[1]-a[1]))
    clip.rotation.y=Math.atan2(b[0]-a[0],b[1]-a[1])
    box(clip,edge,0,-.006,0,.054,.069,.013)
  }
  const yoke=group(fixed,X,Y,Z)
  yoke.rotation.y=yaw
  for(const k of sides) {
    box(yoke,yellow,k*.123,.047,0,.010,.123,.036)
    cyl(yoke,yellow,k*.123,0,0,.024,.010,'x')
  }
  box(yoke,yellow,0,.112,0,.255,.013,.036)
  lock(fixed,false)
  const az=group(g,X,Y,Z)
  az.name='Dock lamp • swivel'
  az.rotation.y=yaw
  const tilt=group(az)
  tilt.name='Dock lamp • trunnion'
  const shroud=group(tilt)
  housing(shroud)
  lock(shroud,false)
  const bulb=source(0xebe4cb,0xffe7bb)
  const lens=cyl(tilt,bulb,0,0,.012,.068,.013,'z')
  lens.name='Dock lamp • lens'
  lens.castShadow=false
  group(tilt,0,0,.149).name='Dock lamp • optical axis'
  return g
}
export function dockKit(scene) {
  const root=group(scene)
  root.name='Apron • articulated dock lights'
  const template=dockPrototype()
  const lamps=vans.map(({door,centre})=>{
    const instance=template.clone()
    root.add(instance)
    instance.position.z=centre
    instance.name='Articulated dock lamp '+String(door).padStart(2,'0')
    const tilt=instance.getObjectByName('Dock lamp • trunnion')
    const head=instance.getObjectByName('Dock lamp • optical axis')
    const lens=instance.getObjectByName('Dock lamp • lens')
    const bulb=lens.material=lens.material.clone()
    function aim(angle=0) {
      tilt.rotation.x=pitch-T.MathUtils.clamp(angle,-.34,.34)
    }
    function set(on) {bulb.emissiveIntensity=on?2.4:0}
    aim()
    set(true)
    return {door,head,aim,set}
  })
  return {root,lamps}
}
