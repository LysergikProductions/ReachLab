// The reference 5500 has a cantilever spindle in the RH wall of the
// control pocket. Keep the 01 plungers and signed travel linkage, with
// the picker's recessed thumb lever on the lift joint.
import * as T from 'three'
import {group,mesh} from './art.js'
import {bakeTrim} from './trim.js'
import {installGrip} from './handle.js'

const mm=.001
const resin=(color,roughness=.32)=>new T.MeshStandardMaterial({color,roughness,metalness:.16})
const nylon=resin(0x1b1d21), ring=resin(0x0c0e11,.46), lip=resin(0x303338,.28)
const point=(x,y,z)=>new T.Vector3(x*mm,y*mm,z*mm)
const neck=24*Math.PI/180
const down=new T.Vector3(Math.cos(neck),-Math.sin(neck),0)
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

// Join a closed sequence of rings, cutting a small rectangular patch
// for a recessed fitting. Form the lip and well in the local tangent
// plane so the bore stays open and follows the curvature of the grip.
function skin(n,rows,section,{row,col,halfRows,halfCols,profile},ends){
  const coords=[],index=[],colors=[]
  const vertex=(p,shade=1)=>{
    colors.push(shade,shade,shade)
    return coords.push(p.x,p.y,p.z)/3-1
  }
  const grid=Array.from({length:rows},(_,i)=>Array.from({length:n},(_,j)=>{
    if(Math.abs(i-row)<halfRows&&Math.abs(j-col)<halfCols)return -1
    return vertex(section(i,j))
  }))
  for(let i=1;i<rows;i++)for(let j=0;j<n;j++){
    const k=(j+1)%n
    const a=grid[i-1][j],b=grid[i-1][k],c=grid[i][j],d=grid[i][k]
    if(Math.min(a,b,c,d)>=0)index.push(a,b,c,b,d,c)
  }
  if(ends){
    const front=vertex(point(0,0,ends[0])),back=vertex(point(0,0,ends[1]))
    for(let j=0;j<n;j++){
      const k=(j+1)%n
      index.push(front,grid[0][k],grid[0][j],back,grid[rows-1][j],grid[rows-1][k])
    }
  }
  let edge=[]
  const i0=row-halfRows,i1=row+halfRows,j0=col-halfCols,j1=col+halfCols
  for(let j=j0;j<j1;j++)edge.push(grid[i0][j])
  for(let i=i0;i<i1;i++)edge.push(grid[i][j1])
  for(let j=j1;j>j0;j--)edge.push(grid[i1][j])
  for(let i=i1;i>i0;i--)edge.push(grid[i][j0])
  const origin=section(row,col)
  const u=section(row,col+1).sub(section(row,col-1)).normalize()
  const v=section(row+1,col).sub(section(row-1,col))
  const normal=new T.Vector3().crossVectors(u,v).normalize()
  v.crossVectors(normal,u)
  const angles=edge.map((_,i)=>2*Math.PI*(i-halfCols)/edge.length-Math.PI/2)
  for(const [r,depth,shade] of profile){
    const loop=angles.map(a=>vertex(origin.clone()
      .addScaledVector(u,r*Math.cos(a)*mm).addScaledVector(v,r*Math.sin(a)*mm)
      .addScaledVector(normal,-depth*mm),shade))
    for(let i=0;i<edge.length;i++){
      const j=(i+1)%edge.length
      index.push(edge[i],edge[j],loop[i],edge[j],loop[j],loop[i])
    }
    edge=loop
  }
  for(let i=1;i<edge.length-1;i++)index.push(edge[0],edge[i],edge[i+1])
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(index)
  geo.computeVertexNormals()
  return geo
}

// Elliptical sections traced from the thumb wheel down the palm swell,
// around the heel and outboard to the seal. Angle is the tangent in XY.
function moulding(){
  const shell=new T.Group()
  shell.name='Angled palm grip'
  const corners=[
    [-171,94,13,24,17,17],[-171,94,13,24,18.8,18.8],[-169.9,93.5,13,25,19.7,19.7],
    [-167,92,13,29,20,20],[-161,88,13,38,20,19.7],
    [-156,83.5,13,46,19.6,19.3],[-152,78.3,12.8,53,18.9,18.8],
    [-148,71.6,12.2,58,18.2,18],[-142,58,11,61,17.4,17],
    [-132,42,8,61,17.8,17.5],[-121,21,4,61,18.9,19.2],
    [-118.6,16.5,3,60,19.4,19.8],[-115.3,11.8,2,50,20.1,20.5],
    [-111.2,7.7,1,40,20.7,21],[-106.5,4.4,.5,30,21.2,21.4],
    [-101.3,2,.2,20,21.6,21.7],[-95.7,.5,0,10,21.7,21.8],
    [-90,0,0,0,21.8,21.8],[-81,0,0,0,21.8,21.8],
    [-61,0,0,0,21.2,21.2],[-27,0,0,0,21.1,21.1],
    [-15,0,0,0,21.5,21.5],[-13,0,0,0,21,21],[-12,0,0,0,19,19],
    [-12,0,0,0,13,13]
  ]
  // A recessed black screw sits just under the heel. Its head is below
  // the rounded rim with a narrow dark clearance around the head.
  const screw={row:14,col:15,halfRows:1,halfCols:2,profile:[
    [4.4,.32,1],[3.8,.23,1],[3.35,.51,.7],[3.2,1.1,.18],[3.2,3.9,.08],
    [2.65,3.9,.08],[2.65,2,.23],[2.3,1.7,.4],[1.25,1.7,.4],[1.1,1.9,.15],[1.1,3.2,.04]
  ]}
  const n=48
  const geo=skin(n,corners.length,(i,j)=>{
    const [x,y,z,angle,r,h]=corners[i]
    const a=angle*Math.PI/180,t=2*Math.PI*j/n,d=Math.cos(t)*r
    return point(x+Math.sin(a)*d,y+Math.cos(a)*d,z+Math.sin(t)*h)
  },screw)
  const finish=nylon.clone()
  finish.vertexColors=true
  mesh(shell,geo,finish,0,0,0)
  turn(shell,ring,rollerSeat,down,[[0,-2.8],[17.8,-2.8],[18.4,-2.4],[18.4,.3],[0,.3]])
  turn(shell,ring,new T.Vector3(),right,[[20,-14],[21.5,-13],[21,-12],[20,-11],[0,-11]])
  return shell
}

// Rounded end and lower barrel with two raised shoulders either side
// of the thumb. Local Z runs from the end cap back to the bearing seam.
function thumbCap(n){
  const stations=[
    [-29,5],[-28.6,10],[-27.8,14.5],[-26.5,17.3],[-25,18.8],
    [-23,19.7],[-21,20],[-19,20.1],[-17,20.2],[-15,20.2],
    [-13,20.2],[-11,20.2],[-9,20.2],[-7,20.2],[-5,20.2],
    [-4,20.15],[-3.1,19.95],[-2.4,19.3],[-2.1,18.5],[-2.1,16]
  ]
  const pin={row:7,col:n*17/32,halfRows:2,halfCols:n/32,profile:[
    [2.75,.14,1],[2.35,.2,1],[2.15,.4,.35],[2.1,1,.11],[2.1,5,.04],[1.8,5,.04]
  ]}
  const geo=skin(n,stations.length,(i,j)=>{
    const [z,r]=stations[i]
    const a=2*Math.PI*j/n,c=Math.cos(a),s=Math.sin(a)
    const f=s>0?1/Math.pow(Math.abs(c)**3.6+s**3.6,1/3.6):1
    const x=c*f
    const crown=Math.max(s,0)*Math.min(1,r/19)
    const dish=8.1*Math.exp(-((x/.51)**2+((z+15)/13)**2))
    return point(x*r,s*f*r+crown*(3.2-dish),z)
  },pin,[-29.1,-2.1])
  geo.rotateZ(Math.PI/12) // Neutral cradle faces slightly toward the operator.
  return geo
}

const thumb=resin(0x202226,.38)
thumb.vertexColors=true
const caps=[96,64,32].map(thumbCap)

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
  for(const [i,[mount,travel,lift,hat,...buttons]] of grip.levels.entries()){
    // All three detail levels share the new casting and bearing. Replace
    // this instance's shells only, leaving the 4250 and 7500 assets intact.
    mount.clear().add(socket.clone())
    travel.remove(travel.children[0])
    travel.add(shell.clone())
    lift.parent.position.copy(rollerSeat)
    lift.parent.quaternion.setFromRotationMatrix(wheelFrame)
    lift.clear()
    mesh(lift,caps[i],thumb,0,0,0).name='5500 • recessed thumb lever'
    hat.clear()
    for(const [i,button] of buttons.entries()){
      const [position,axis]=keys[i]
      button.parent.position.copy(position)
      button.parent.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis)
    }
  }
  return grip
}
