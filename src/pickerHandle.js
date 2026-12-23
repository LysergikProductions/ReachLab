// The reference 5500 has a cantilever spindle in the RH wall of the
// control pocket. Keep the 01 roller, plungers and signed travel linkage.
// Only the bearing, grip moulding and switch locations are picker-specific.
import * as T from 'three'
import {group,mesh} from './art.js'
import {bakeTrim} from './trim.js'
import {installGrip} from './handle.js'

const mm=.001
const resin=(color,roughness=.32)=>new T.MeshStandardMaterial({color,roughness,metalness:.16})
const nylon=resin(0x1b1d21), ring=resin(0x0c0e11,.46), lip=resin(0x303338,.28)
const point=(x,y,z)=>new T.Vector3(x*mm,y*mm,z*mm)
const down=new T.Vector3(.68,-Math.sqrt(1-.68**2),0)
const rear=new T.Vector3(0,0,-1)
const across=new T.Vector3().crossVectors(down,rear)
const rollerSeat=point(-171,94,13)
function turn(parent,c,position,axis,section){
  const profile=section.map(([r,y])=>new T.Vector2(r*mm,y*mm))
  const item=mesh(parent,new T.LatheGeometry(profile,40),c,...position.toArray())
  item.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis)
}
const right=new T.Vector3(1,0,0)
function pivot(){
  const hub=new T.Group()
  hub.name='Side bearing'
  const p=new T.Vector3()
  turn(hub,ring,p,right,[[0,-10],[20,-10],[21,-9],[21,-7],[24,-7],[25,-6],[25,8],[0,8]])
  turn(hub,lip,p,right,[[21,-7],[23,-7.1],[24,-6],[24,-5],[23,-5]])
  turn(hub,nylon,p,right,[[0,-15],[14,-15],[14,-9],[0,-9]])
  return bakeTrim(hub)
}

// Elliptical sections traced from the thumb wheel down the palm swell,
// around the heel and outboard to the seal. Angle is the tangent in XY.
function moulding(){
  const shell=new T.Group()
  shell.name='Angled palm grip'
  const corners=[
    [-171,94,13,47,17,17],[-170,93,13,47,17.7,17.7],
    [-164,87,13,47,18,18],[-156,78,13,49,18.3,18.2],
    [-149,69,12,54,18,17.7],[-142,58,11,57,17.4,17],
    [-132,42,8,61,17.8,17.5],[-121,21,4,61,18.9,19.2],
    [-118.6,16.5,3,60,19.4,19.8],[-115.3,11.8,2,50,20.1,20.5],
    [-111.2,7.7,1,40,20.7,21],[-106.5,4.4,.5,30,21.2,21.4],
    [-101.3,2,.2,20,21.6,21.7],[-95.7,.5,0,10,21.7,21.8],
    [-90,0,0,0,21.8,21.8],[-81,0,0,0,21.8,21.8],
    [-61,0,0,0,21.2,21.2],[-27,0,0,0,21.1,21.1],
    [-15,0,0,0,21.5,21.5],[-13,0,0,0,21,21],[-12,0,0,0,19,19],
    [-12,0,0,0,13,13]
  ]
  const coords=[],index=[],n=48
  for(const [i,[x,y,z,angle,r,h]] of corners.entries()){
    const a=angle*Math.PI/180
    for(let j=0;j<n;j++){
      const t=2*Math.PI*j/n
      const d=Math.cos(t)*r
      coords.push((x+Math.sin(a)*d)*mm,(y+Math.cos(a)*d)*mm,(z+Math.sin(t)*h)*mm)
      if(!i)continue
      const b=(i-1)*n+j,c=(i-1)*n+(j+1)%n
      index.push(b,c,b+n,c,c+n,b+n)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  mesh(shell,geo,nylon,0,0,0)
  turn(shell,ring,rollerSeat,down,[[0,-2],[16.8,-2],[17.9,-1],[17.9,1],[17.5,2],[0,2]])
  turn(shell,ring,new T.Vector3(),right,[[20,-14],[21.5,-13],[21,-12],[20,-11],[0,-11]])
  return shell
}

// Button stems point along local Y. Keep the two red finger switches on
// the mast side and place the horn where the fingers wrap under the heel.
const keys=[
  [point(-147,65,-6.2),new T.Vector3(-.1,-.12,-1).normalize()],
  [point(-134,44,-9.4),new T.Vector3(-.1,-.12,-1).normalize()],
  [point(-133.5,3.1,2),new T.Vector3(-.85,-.52,0).normalize()]
]
export function pickerHandle(parent){
  const root=group(parent,.337,1.016,.213)
  root.name='5500 • single-axis control'
  const grip=installGrip(root),socket=pivot(),shell=moulding()
  for(const [position,axis] of keys){
    turn(shell,ring,position,axis,[[7.5,-5],[9,-5],[9,.1],[8.6,.7],[7.5,.7],[7.5,-5]])
  }
  bakeTrim(shell)
  const wheelFrame=new T.Matrix4().makeBasis(rear,across,down)
  for(const [mount,travel,lift,hat,...buttons] of grip.levels){
    // All three detail levels share the new casting and bearing. Replace
    // this instance's shells only, leaving the 4250 and 7500 assets intact.
    mount.clear().add(socket.clone())
    travel.remove(travel.children[0])
    travel.add(shell.clone())
    lift.parent.position.copy(rollerSeat)
    lift.parent.quaternion.setFromRotationMatrix(wheelFrame)
    hat.clear()
    for(const [i,button] of buttons.entries()){
      const [position,axis]=keys[i]
      button.parent.position.copy(position)
      button.parent.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis)
    }
  }
  return grip
}
