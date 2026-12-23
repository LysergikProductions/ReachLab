// Wide-clamp weldment, based on the proportions of Raymond fig. 8-1B.
// One flat pattern for both the tooth crests and the contact solver.
// Coordinates are millimetres from the centre of the fork heel. Mirror X
// for the other hand. Positive Z runs out along the blades.
export const pinX=152, pinZ=160, rest=.012, open=.070
export const springEye=[105,164], springPost=[116,233], barEye=[94,113]
export function swing([x,z],angle){
  const c=Math.cos(angle),s=Math.sin(angle)
  return [pinX+c*(x-pinX)-s*(z-pinZ),pinZ+s*(x-pinX)+c*(z-pinZ)]
}
// A rounded inboard heel, a long convex lead-in, then a tang running
// out to the bearing. Only the convex face carries the cross-cut teeth.
const curve=(a,b,c,d,t)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3
export function crest(t){
  return [curve(12,12,34,68,t),curve(88,123,151,157,t)]
}
const points=[]
for(let i=0;i<8;i++){
  const t=i/8
  points.push([curve(31,19,12,12,t),curve(66,62,71,88,t)])
}
for(let i=0;i<=80;i++)points.push(crest(i/80))
points.push([144,181])
// Rotate the jaw into the runner's frame. Find the support point of
// the flank, then clip the leading face at the near corner of the wood.
// This also handles the small yaw errors allowed by the fork pockets.
function support(angle,skew=0,edge=Infinity){
  const c=Math.cos(angle-skew),s=Math.sin(angle-skew)
  const x0=pinX*Math.cos(skew)+pinZ*Math.sin(skew)
  const z0=pinZ*Math.cos(skew)-pinX*Math.sin(skew)
  const x=i=>x0+c*(points[i][0]-pinX)-s*(points[i][1]-pinZ)
  const z=i=>z0+s*(points[i][0]-pinX)+c*(points[i][1]-pinZ)
  let l=0,h=points.length-1
  while(l<h){
    const m=(l+h)>>1
    if(x(m)<x(m+1))h=m
    else l=m+1
  }
  const gap=x(l),depth=z(l)
  if(gap>=edge||edge===Infinity)return {gap,depth,front:depth}
  h=points.length-1
  while(h-l>1){
    const m=(l+h)>>1
    if(x(m)<edge)l=m
    else h=m
  }
  const dx=x(h)-x(l), dz=z(h)-z(l)
  const front=z(l)+dz*Math.min(1,(edge-x(l))/dx)
  // Virtual work at the corner. A unit of axial advance produces
  // this much opening at the inboard tangent of the swinging jaw.
  const leverage=Math.max(0,(z0-depth)*dx/Math.max(.001,(z0-front)*dz+(x0-edge)*dx))
  return {gap,depth,front,leverage}
}
function sweep(target,skew,edge,distance,limit){
  let lo=0,hi=limit
  for(let k=0;k<16;k++){
    const angle=(lo+hi)/2
    const p=support(angle,skew,edge)
    if(p.gap<target && p.front>distance)lo=angle
    else hi=angle
  }
  return (lo+hi)/2
}
const full=sweep(open*1000,0,Infinity,-Infinity,1.1)
// Cache the inverse relation between the support point and jaw angle.
// This avoids solving for the tangent on every animation update.
const steps=256
const table=Array.from({length:steps+1},(_,i)=>support(i*full/steps))
export function camAngle(gap){
  const mm=gap*1000
  if(gap<=rest)return 0
  if(gap>=open)return full
  let l=0,h=steps
  while(h-l>1){
    const m=(l+h)>>1
    if(table[m].gap<mm)l=m
    else h=m
  }
  return full/steps*(l+(mm-table[l].gap)/(table[h].gap-table[l].gap))
}
export function opening(angle){
  if(angle<=0)return rest
  if(angle>=full)return open
  return support(angle).gap*.001
}
// Connector runs from the moving jaw eye to a pin on the pedal slide.
// Project the fixed bar length onto the slide axis to relate cable pull
// to jaw rotation. A runner can push the eye ahead of the slack cable.
export const slideX=162, slideZ=-68
const length2=(slideX-barEye[0])**2+(slideZ-barEye[1])**2
export function travel(angle){
  const [x,z]=swing(barEye,angle)
  return slideZ-z+Math.sqrt(length2-(slideX-x)**2)
}
const stroke=travel(full)
export function cableGap(u){
  if(u<=0)return rest
  if(u>=1)return open
  const pull=stroke*u*u*(3-2*u)
  let lo=0,hi=full
  for(let i=0;i<14;i++){
    const a=(lo+hi)/2
    if(travel(a)<pull)lo=a
    else hi=a
  }
  return opening((lo+hi)/2)
}
export function contactJaw(edgeM,distanceM,skew=0){
  const edge=edgeM*1000, distance=distanceM*1000
  const start=support(0,skew,edge)
  const fits=edge>=start.gap && edge<=support(full,skew).gap+.002
  if(edge<=start.gap || distance>=start.front)
    return {gap:rest, fits, reach:start.front*.001, overlap:0, leverage:0}
  const angle=skew?sweep(edge,skew,Infinity,-Infinity,full):camAngle(edgeM)
  const at=support(angle,skew)
  const seated=distance<=at.depth
  const a=seated?angle:sweep(edge,skew,edge,distance,angle)
  const gap=seated&&!skew?Math.min(edgeM,open):opening(a)
  const z=seated?at.depth:distance
  return {gap,fits,reach:(z*Math.cos(skew)+edge*Math.sin(skew))*.001,
    overlap:(at.depth-distance)*.001,leverage:seated?0:support(a,skew,edge).leverage||0}
}
