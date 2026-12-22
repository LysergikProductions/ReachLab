// This 4250 has the same ReachLab Joystick 01 as the 7500. The diagonal
// panel defines travel direction. The adapter beneath its bearings is an
// estimate. All grip dimensions and switch pivots come from the shared rig.
import * as T from 'three'
import { group, mesh, roundBox, cyl } from './art.js'
import { installGrip } from './handle.js'
import { bakeTrim } from './trim.js'

const surface=(color,metalness=.13,roughness=.47)=>new T.MeshStandardMaterial({color,metalness,roughness})
const resin=surface(0x363d44), rubber=surface(0x15191d,.025,.63), lip=surface(0x272e35),
  recess=surface(0x0c1014), zinc=surface(0x87919b,.54,.39)
export function mountingSeat(root,model='4250') {
  const seat=group(root)
  seat.name=model+' • bearing cradle and mounting flange'
  // Contoured flange, perimeter seal and dust tray. The top of the tray
  // sits 42 mm below the pin, clear of the moving lower shell at both stops.
  const section=(material,x,y,z,w,h,d,r)=>roundBox(seat,material,x*.001,y*.001,z*.001,
    w*.001,h*.001,d*.001,r*.001)
  function flange(c,w,d,r,y,h,roll) {
    const x=-w/2+9, z=-d/2
    const path=new T.Shape()
    path.moveTo(x+r,z)
    path.lineTo(x+w-r,z)
    path.quadraticCurveTo(x+w,z,x+w,z+r)
    path.lineTo(x+w,z+d-r)
    path.quadraticCurveTo(x+w,z+d,x+w-r,z+d)
    path.lineTo(x+r,z+d)
    path.quadraticCurveTo(x,z+d,x,z+d-r)
    path.lineTo(x,z+r)
    path.quadraticCurveTo(x,z,x+r,z)
    path.closePath()
    const geo=new T.ExtrudeGeometry(path,{depth:h-2*roll,bevelThickness:roll,
      bevelSize:roll,bevelSegments:5,curveSegments:12})
    geo.rotateX(Math.PI/2)
    geo.scale(.001,.001,.001)
    mesh(seat,geo,c,0,(y-roll)*.001,0)
  }
  flange(rubber,193,200,29,-54.5,4.2,1.25)
  flange(resin,187,196,27,-45.8,9.3,3.7)
  flange(lip,148,168,26,-43.5,3.6,1.6)
  flange(recess,133,154,24,-42,2,.8)
  // The inboard cap finishes at −63.4 mm. The cast flange of the
  // outboard bearing finishes at +89.65 mm in the travel-pin frame.
  section(resin,-73.4,-16.6,0,20,70,116,9.8)
  section(lip,-72,-25,0,16,49,145,7.5)
  section(resin,97.65,-12,0,16,77,151,7.6)
  section(lip,97.65,-36,0,16,26,162,7.2)
  // Flush retaining screws on the tray shoulders.
  for(const x of [-.065,.082])for(const z of [-.084,.084]) {
    cyl(seat,recess,x,-.0456,z,.006,.001,'y')
    cyl(seat,zinc,x,-.0448,z,.0047,.001,'y')
    mesh(seat,new T.CylinderGeometry(.0023,.0023,.0005,6),recess,x,-.04415,z)
  }
  bakeTrim(seat)
  for(const surface of seat.children)surface.name='Cradle • '+(surface.material===zinc?'fasteners':'fixed trim')
  return seat
}

export function dockHandle(parent) {
  // Keep the centre of the palm at the original angled console, accounting
  // for the offset between the grip's travel pin and the thumb controls.
  const root=group(parent,-.008,.052,.053)
  root.name='4250 • single-axis control'
  const seat=mountingSeat(root)
  return {...installGrip(root),seat}
}
