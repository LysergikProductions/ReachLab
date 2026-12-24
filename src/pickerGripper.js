// 5500 wide pallet clamp. The two hands share a pattern, but only their
// release stroke is common. Jaw dimensions are in pickerJaw.js.
import * as T from 'three'
import {group,mesh,box,cyl,texture} from './art.js'
import {lip} from './pickerGuide.js'
import {bakeTrim} from './trim.js'
import {pinX,pinZ,springEye,springPost,barEye,slideX,slideZ,travel,
  crest,swing,camAngle} from './pickerJaw.js'

const metal=(color,roughness=.47)=>new T.MeshStandardMaterial({color,roughness,metalness:.43})
const iron=metal(0x36373a),black=metal(0x23262a),plate=metal(0x484747),
  tooth=metal(0x817a70,.42),rim=metal(0x686767),bush=metal(0x93754f),
  springWire=metal(0x777b7d,.35),web=metal(0x474441)
function slab(g,m,points,top,base,r=.75){
  const shape=new T.Shape()
  shape.moveTo(...points[0])
  for(const p of points.slice(1)){
    if(p.length===2)shape.lineTo(...p)
    else if(p.length===4)shape.quadraticCurveTo(...p)
    else shape.bezierCurveTo(...p)
  }
  const geo=new T.ExtrudeGeometry(shape.closePath(),{depth:top-base-2*r,curveSegments:12,
    bevelEnabled:r>0,bevelSegments:3,bevelThickness:r,bevelSize:r})
  geo.rotateX(Math.PI/2)
  return mesh(g,geo,m,0,top-r,0)
}
function tube(g,m,path,r,segments,faces=6){
  return mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p))),
    segments,r,faces),m,0,0,0)
}
// Directional rub marks and a narrow strip of bare metal along the
// inside fold. The pattern stays fixed to the guard while the jaw swings.
let finish
function shoeSteel(){
  if(finish)return finish
  const map=texture(256,512,(ctx,w,h)=>{
    ctx.fillStyle='#424448'
    ctx.fillRect(0,0,w,h)
    let seed=91
    const rand=()=>((seed=1664525*seed+1013904223>>>0)/4294967296)
    for(let i=0;i<4100;i++){
      const x=w*rand()**1.24,y=h*rand()
      ctx.fillStyle=i%5?'#1514130e':'#d5cbc417'
      ctx.fillRect(x,y,rand()*1.5+.4,rand()**5*72+2)
    }
    for(let i=0;i<200;i++){
      ctx.fillStyle=i%3?'#b0a99f55':'#6353445c'
      ctx.fillRect(rand()**4*9,rand()*h,1+rand()*2,2+rand()*10)
    }
  })
  finish=new T.MeshStandardMaterial({map,roughness:.54,metalness:.30})
  return finish
}
function housing(root){
  const lower=group(root), cover=group(root)
  cover.name='Lift-off guide cover'
  // Fork-level top sheet and thinner lower skin. The inside remains
  // open all the way to the sill. The small relief frees the folded toe.
  slab(lower,iron,[[71,-16],[195,-16],[195,270],[195,276,188,276],[139,276],
    [134,276,130,272],[71,213]],-32,-38,1)
  const cap=slab(cover,shoeSteel(),[[71,0],[196,0],[196,269],[196,278,187,278],[138,278],
    [132,278,128,274],[72,217],[72,214],[80,208],[81,203,77,203],[71,205]],0,-6,1)
  const {position,uv}=cap.geometry.attributes
  for(let i=0;i<uv.count;i++)uv.setXY(i,(position.getX(i)-70)/127,position.getZ(i)/279)
  slab(cover,iron,[[191,1],[195,1],[195,267],[195,277,185,277],[137,277],
    [130,277,125,271],[74,219],[79,215],[130,267],[134,271,140,271],[190,271]],-4.4,-34,1.4)
  // Return edge and rolled lip at the diagonal bend.
  const fold=group(cover,lip.x,-5,lip.reach)
  fold.rotation.y=-Math.PI/4
  cyl(fold,iron,0,0,0,lip.radius,lip.length,'x')
  box(fold,iron,0,-12,1,lip.length,25,6)
  cyl(cover,iron,160,-5,274,5,53,'x')
  // Fillet welds run across the back of each shoe.
  box(cover,black,134,4,2,127,11,4)
  const bead=Array.from({length:63},(_,i)=>[73+1.95*i,3+Math.sin(i*8)*.39,4+Math.sin(i*4)*.26])
  tube(cover,iron,bead,3.8,84)
  for(let i=0;i<36;i++){
    const x=74+3.36*i
    tube(cover,plate,[[x,1,7.1],[x+1.1,4.4,7.5],[x,6.2,5]],.53,4,4)
  }
  // Only the under-cover view exposes the studs. No holes on top.
  for(const [x,z,r] of [[pinX,pinZ,9], [...springPost,4.6]]){
    cyl(lower,black,x,-31,z,r+4,3)
    cyl(lower,rim,x,-19,z,r,25)
    cyl(lower,iron,x,-7.7,z,r+1.5,1.9)
    cyl(lower,rim,x,-6.55,z,r-.8,.65)
  }
  bakeTrim(lower)
  bakeTrim(cover)
  return cover
}
// Return a point along the bent rim, with a perpendicular inset at the
// roots of the teeth. The points on the high lands lie on the solver arc.
function flank(t,inset=0){
  const [x,z]=crest(t)
  const [a,b]=crest(t+.0001)
  const k=inset/Math.hypot(a-x,b-z)
  return [x+(b-z)*k,z-(a-x)*k]
}
function knurl(g){
  const vertices=[],count=19
  function point(i,y,depth){
    const [x,z]=flank(.083+.917*i/count,depth)
    return [x,y,z]
  }
  // Truncated diamond teeth, staggered in three rows. A bright flat on
  // each tooth catches the light. Leave the rounded back of the jaw bare.
  for(let row=-1;row<=1;row++)for(let i=0;i<count-Math.abs(row);i++){
    const j=i+.5+.5*Math.abs(row), y=-19+row*4.65
    const ring=(size,d)=>[point(j-size*.5,y,d),point(j,y+size*4.65,d),
      point(j+size*.5,y,d),point(j,y-size*4.65,d)]
    const base=ring(1,1.95),land=ring(.26,0)
    for(let k=0;k<4;k++){
      const n=(k+1)%4
      vertices.push(...base[k],...land[n],...base[n],...base[k],...land[k],...land[n])
    }
    vertices.push(...land[0],...land[2],...land[1],...land[0],...land[3],...land[2])
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.computeVertexNormals()
  mesh(g,geo,tooth,0,0,0)
}
function leaf(g){
  // The bearing end thins down under the cover to clear the pull bar.
  const blank=[[31,66],[19,62,12,71,12,88],...Array.from({length:41},(_,i)=>
    flank((i+1)/41,Math.min(1.46,i*.5)))]
  slab(g,web,[...blank,[144,180],[177,186,175,155],[174,142,161,136]],-14.6,-28.4,0)
  const edge=blank.slice(2).map((_,i)=>flank((i+1)/41,.8+Math.min(1.46,i*.5)))
  slab(g,plate,[[31,66.8],[20,63.1,12.8,72,12.8,88],...edge,
    [79,159],[79,92]],-9,-16,.78)
  knurl(g)
  cyl(g,iron,pinX,-19,pinZ,19.6,21)
  cyl(g,bush,pinX,-19,pinZ,13.7,22)
  cyl(g,black,pinX,-19,pinZ,10.7,22.4)
  for(const [x,z] of [springEye,barEye]){
    cyl(g,black,x,-15,z,6,8)
    cyl(g,rim,x,-11,z,4,8)
    cyl(g,iron,x,-7.2,z,5.4,1.8)
  }
}
function coil(root){
  const wire=group(root)
  wire.name='Jaw return spring'
  const path=[]
  for(let i=0;i<=240;i++){
    const a=i*Math.PI/6
    path.push([Math.cos(a)*3.8,Math.sin(a)*3.8,10+i*48/240])
  }
  tube(wire,springWire,path,1.08,240)
  for(const d of [-1,1]){
    const z=d<0?0:68
    tube(wire,springWire,[[3.8,0,z-d*10],[5.6,0,z],[3.7,0,z+d*4.4],
      [0,0,z+d*5.4],[-4,0,z+d*3.8],[-5.6,0,z],[-4,0,z-d*3.7]],1.1,18)
  }
  return bakeTrim(wire)
}
export function wideClamp(frame){
  const base=group(frame,0,0,.724)
  base.name='Wide stringer clamp'
  base.scale.setScalar(.001)
  const hands=[-1,1].map(sign=>{
    const half=group(base)
    half.scale.x=sign
    const cover=housing(half)
    const pivot=group(half,pinX,0,pinZ)
    pivot.name=sign<0?'Left welded jaw':'Right welded jaw'
    leaf(group(pivot,-pinX,0,-pinZ))
    bakeTrim(pivot)
    const spring=coil(half)
    const bar=group(half)
    bar.name='Pedal pull bar'
    const length=Math.hypot(slideX-barEye[0],slideZ-barEye[1])
    slab(bar,rim,[[-7,0],[-7,-length],[-7,-length-9,7,-length-9,7,-length],
      [7,0],[7,9,-7,9,-7,0]],-9,-13.6,.6)
    bakeTrim(bar)
    let previous
    function update(gap){
      if(gap===previous)return
      previous=gap
      const angle=camAngle(gap)
      pivot.rotation.y=-angle
      const [x,z]=swing(springEye,angle)
      const dx=springPost[0]-x,dz=springPost[1]-z
      spring.position.set(x,-11,z)
      spring.rotation.y=Math.atan2(dx,dz)
      spring.scale.z=Math.hypot(dx,dz)/68
      const [u,v]=swing(barEye,angle)
      bar.position.set(u,0,v)
      bar.rotation.y=-Math.atan2(slideX-u,v-slideZ+travel(angle))
    }
    return {cover,pivot,update}
  })
  return hands
}
