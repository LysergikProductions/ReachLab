// The charger reel feeds two flexible conductors through a common fairlead.
// Use the two actual centres on the mated connector, even on a truck parked
// off-centre, and a short straight length behind the moulded strain relief.
import { Vector3 as V, Quaternion, CatmullRomCurve3, TubeGeometry, Color, BufferAttribute } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { chargeSocket, polePitch, cableRadius } from './plugSpec.js'

export const guideX=-.836, guideY=1.433, guideZ=16.195
export const restX=-.65, restY=1.004, restZ=16.232
const gap=polePitch/2
const up=new V(0,1,0), guideAxis=new V(1,0,0)
const centre=(x,y,z)=>new V(x,y,z)
const sides=10
// The longer 36 V return loop needs extra rings around the rear bend.
const segmentCount=s=>s&&!s.picker ? 80 : 52

// Centre line runs from the truck or holster to the guide on the reel.
// A lead can turn towards a displaced charger only once clear of the
// rear corner. The reel takes up the remainder of the flexible length.
function path(x,s){
  const end=centre(x+guideX,guideY,guideZ)
  if(!s)return [
    centre(x+restX,restY,restZ),centre(x-.728,restY,restZ),
    centre(x-.881,1.012,16.214),centre(x-.97,1.074,16.17),
    centre(x-.975,1.202,16.16),centre(x-.914,1.25,16.151),
    centre(x+guideX,1.316,guideZ),end
  ]
  const start=chargeSocket(s)
  const d=new V(0,0,1).applyQuaternion(s.q)
  const right=new V(1,0,0).applyQuaternion(s.q)
  const slide=(z,side=0)=>start.clone().addScaledVector(d,z).addScaledVector(right,side)
  const rear=s.dock ? .222 : .372
  const length=rear-start.clone().sub(s.o).dot(d)
  const a=slide(.09)
  if(!s.picker){
    // The 36 V disconnect is on +X. Route in the truck frame until clear
    // of the corner, then hang the longer return run across the rear.
    const corner=slide(length+.070,-.089)
    const drop=Math.min(.325,.153+.066*Math.hypot(end.x-corner.x,end.z-corner.z))
    const sidePoint=(z,side,f)=>{
      const p=slide(z,side)
      p.y-=drop*f
      return p
    }
    corner.y-=drop
    const points=[start,a,sidePoint(.245,.027,.19),sidePoint(length*.77,.035,.67),
      sidePoint(length-.032,.025,.87),sidePoint(length+.041,-.01,.956),corner]
    const tail=end.clone()
    tail.y-=.164
    for(const t of [.18,.35,.51,.66,.80,.94]){
      const p=corner.clone().lerp(tail,t)
      p.y=corner.y+(tail.y-corner.y)*t*t
      // A skewed truck may put the reel beyond its other rear corner.
      // Keep the crossover aft of the body and in front of the holster.
      const offset=p.clone().sub(s.o)
      if(offset.dot(right)>-.85)p.addScaledVector(d,Math.max(0,rear+.059-offset.dot(d)))
      if(p.x>end.x+.22)p.z=Math.min(p.z,16.074)
      points.push(p)
    }
    points.push(tail,end)
    return points
  }
  // The rack face starts at 16.1 m. In the tightest legal park, pull the
  // bend in towards the corner so the line stays in front of the fairlead.
  const edge=slide(length,-.05)
  const available=Math.max(.02,16.164-edge.z)
  const extra=Math.min(.09,available*.48)
  const bend=slide(length+extra,-.05)
  const cross=Math.max(0,end.clone().sub(bend).dot(right))
  const slack=Math.min(.362,.105+Math.max(0,end.z-bend.z)*.305)
  const b=slide(.22,-.028)
  b.y-=slack*.28
  const c=slide(length*.78,-.066)
  c.y-=slack*.91
  bend.y-=slack
  const tail=end.clone()
  tail.y-=.158
  const points=[start,a,b,c,bend]
  if(cross>.12) {
    const corner=slide(length+extra+.043,Math.min(.142,cross*.52))
    corner.y=bend.y+.057
    corner.z=Math.min(corner.z,16.166)
    points.push(corner)
  }
  const last=points.at(-1)
  const mid=last.clone().lerp(tail,.707)
  mid.y-=.117
  points.push(mid,tail,end)
  return points
}

// Parallel-transport the pair through the trough. Simply offsetting in
// world Y makes the two jackets intersect where the free end hangs steeply.
export function cordPair(x,s){
  const pathPoints=path(x,s), segments=segmentCount(s)
  const smooth=[pathPoints[0]]
  for(let i=0;i<pathPoints.length-1;i++){
    const a=pathPoints[i], b=pathPoints[i+1]
    smooth.push(a.clone().lerp(b,.25),a.clone().lerp(b,.75))
  }
  smooth.push(pathPoints.at(-1))
  // Smooth the changes of direction to give the rubber some bend radius.
  for(let pass=0;pass<3;pass++){
    const old=smooth.slice()
    for(let i=2;i<old.length-2;i++)smooth[i]=old[i].clone()
      .multiplyScalar(.5).addScaledVector(old[i-1],.25).addScaledVector(old[i+1],.25)
  }
  const curve=new CatmullRomCurve3(smooth)
  const axis=curve.getSpacedPoints(segments)
  const tan=axis.map((_,i)=>axis[Math.min(i+1,segments)].clone().sub(axis[Math.max(0,i-1)]).normalize())
  const q=new Quaternion()
  const initial=s?chargeSocket(s,1).sub(chargeSocket(s,-1)).normalize():up
  const across=[initial]
  for(let i=1;i<=segments;i++){
    q.setFromUnitVectors(tan[i-1],tan[i])
    across.push(across[i-1].clone().applyQuaternion(q))
  }
  const t=tan[segments], n=across[segments]
  const twist=Math.atan2(n.clone().cross(guideAxis).dot(t),n.dot(guideAxis))
  const pair=[]
  for(const side of [-1,1]){
    const points=axis.map((p,i)=>{
      const v=across[i].clone().applyAxisAngle(tan[i],twist*i/segments)
      return p.clone().addScaledVector(v,side*gap)
    })
    if(s)points[0]=chargeSocket(s,side)
    points[segments]=axis[segments].clone().addScaledVector(guideAxis,side*gap)
    pair.push(points)
  }
  return pair
}

const black=new Color(0x191d21), red=new Color(0xc42b24)
// Both jackets share a single draw call. Regenerate on a plug transfer.
export function cordGeometry(x,s){
  const wires=cordPair(x,s).map((points,index)=>{
    const curve=new CatmullRomCurve3(points)
    const tube=new TubeGeometry(curve,points.length-1,cableRadius,sides,false)
    const colours=new Float32Array(tube.attributes.position.count*3)
    const shade=index?red:black
    for(let i=0;i<tube.attributes.position.count;i++)shade.toArray(colours,i*3)
    tube.setAttribute('color',new BufferAttribute(colours,3))
    return tube
  })
  return mergeGeometries(wires)
}
