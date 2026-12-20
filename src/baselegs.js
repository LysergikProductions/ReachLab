// Load end. Profiles are in millimetres (forward, up), looking in from +X.
// Roller diameters, widths, spacing and the support land follow the solver.
// The cast blends, rocker travel limit, finish and retainers are photographic
// estimates. The two contacts still share a single equivalent wheel per leg.
import * as T from 'three'
import { group, mesh, roundBox, rng } from './art.js'
import { truck as t, clamp } from './spec.js'
import { wheelTerrain, floorHeight } from './dockSurface.js'
import { bakeTrim } from './trim.js'

const halfPitch = 66.5, radius = 63.5, level = radius - 3
const axle = t.wheelbase * 1000
const iron = 0x33383f, shoulder = 0x393e45, inset = 0x242930
const deep = 0x11151a, pin = 0x555a5d
const sides = [-1, 1]
const surfaces = new Map()
function finish(color, metalness = .22, roughness = .46) {
  const key = color + ':' + metalness + ':' + roughness
  if (!surfaces.has(key)) surfaces.set(key, new T.MeshStandardMaterial({ color, metalness, roughness }))
  return surfaces.get(key)
}
function outline(points) {
  const s = new T.Shape()
  s.moveTo(...points[0])
  for (let i = 1; i < points.length; i++) {
    const p = points[i]
    if (p.length === 2) s.lineTo(...p)
    else if (p.length === 4) s.quadraticCurveTo(...p)
    else s.bezierCurveTo(...p)
  }
  s.closePath()
  return s
}
function bore(f,y,r) {
  const p = new T.Path()
  p.absarc(f,y,r,0,Math.PI * 2,false)
  return p
}
// Extrusions run along the axle. The profile describes the tangent line
// at the start of the radius on each broad face, before adding the roll.
function casting(g, colour, x, width, points, bevel = 2, holes = [], bend = null) {
  const shape = outline(points)
  shape.holes.push(...holes)
  const depth = width - 2 * bevel
  const geo = new T.ExtrudeGeometry(shape, {depth, bevelSize: bevel,
    bevelThickness: bevel, bevelSegments: 3, curveSegments: 9})
  geo.translate(0,0,-depth/2)
  geo.rotateY(Math.PI / 2)
  // Blend the facets of the small casting radii before sweeping the neck.
  // Its differential maps the shading normals onto the curved side face.
  const {position:v, normal:n}=geo.attributes, shared=new Map()
  const coords=[], normals=[], indices=[]
  for (let i=0;i<v.count;i++) {
    const x=v.getX(i), y=v.getY(i), z=v.getZ(i)
    // Shared bevel grid, 0.01 mm precision. Preserve source positions.
    const key=Math.round(x*100)+65536*(Math.round(y*100)+65536*Math.round(z*100))
    let id=shared.get(key)
    if (id===undefined) {
      id=coords.length/3
      coords.push(x,y,z)
      normals.push(0,0,0)
      shared.set(key,id)
    }
    indices.push(id)
    normals[id*3]+=n.getX(i)
    normals[id*3+1]+=n.getY(i)
    normals[id*3+2]+=n.getZ(i)
  }
  const a=new T.Vector3()
  for (let i=0; i<coords.length; i+=3) {
    const x=coords[i]
    if (Math.abs(Math.abs(x)-width/2)<.001) a.set(Math.sign(x),0,0)
    else {
      a.fromArray(normals,i)
      if (Math.abs(Math.abs(x)-depth/2)<.001) a.x=0
    }
    if(bend){
      const f=-coords[i+2]
      coords[i]+=bend(f)
      a.z+=a.x*(bend(f+.5)-bend(f-.5))
    }
    a.normalize().toArray(normals,i)
  }
  const solid=new T.BufferGeometry()
  solid.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  solid.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  solid.setIndex(indices)
  return mesh(g,solid,finish(colour),x,0,0)
}
function disc(g, colour, x, y, f, r, width, segments = 24) {
  const geo = new T.CylinderGeometry(r,r,width,segments)
  geo.rotateZ(Math.PI/2)
  return mesh(g,geo,finish(colour,.48,.4),x,y,-f)
}
function plug(g,k,x,y,f,r) {
  disc(g,deep,k*(x-3),y,f,r,7)
  disc(g,pin,k*(x+.45),y,f,.77*r,.8)
  const head = disc(g,0x32373d,k*(x+1),y,f,.68*r,1.35,6)
  head.rotation.x = .21
  disc(g,0x14191c,k*(x+1.72),y,f,.32*r,.2,6)
}
function saddle(g,side) {
  // Curved neck returns inboard to meet the battery cradle.
  casting(g, shoulder, 0, 137, [
    [552,113],[619,208],[625,218,641,218],
    [706,218,799,149,833,128],[840,124,851,124],
    [930,124],[930,44],[801,44],
    [786,44,780,53],[723,118,673,113,552,113]
  ],4,[], f => { const u=clamp((920-f)/363,0,1); return -side * 99 * u*u*(3-2*u) })
  // Bolted pad behind the flare, with a short return under the mast rail.
  casting(g,iron,-side*122,155,[
    [575,50],[575,249],[575,262,590,262],[775,262],[788,262,795,249],
    [831,165],[831,50]
  ],5)
  roundBox(g,finish(inset),-side*151,103,-685,134,122,254,8)
  for (const f of [610,695]) plug(g,side,-44.5,70,f,16)
  roundBox(g,finish(deep),0,84,-934,131,80,18,4)
}
function castingAndYokes(g) {
  // Solid spar between the ribs, ending before the first tyre.
  casting(g, iron,0,116,[
    [940,42],[1289,42],[1320,42,1350,34],[1403,20],[1438,20],
    [1438,118],[1428,126],[940,126]
  ])
  // The chamfered bumper bridges the cheeks just ahead of both rollers.
  casting(g,iron,0,115,[
    [1714,45],[1720,50],[1720,80],[1713,86],[1713,46]
  ],1.8)
  for (const k of sides) {
    // A real open socket and independent rocker behind each window.
    // The broad, flat upper edge carries a pallet at 128 mm.
    const window = outline([
      [1475,45],[1475,34,1485,33],[1667,33],[1678,33,1678,45],
      [1678,78],[1678,90,1667,90],[1486,90],[1475,90,1475,80]
    ])
    casting(g,iron,k*63,14,[
      [939,42],[1275,42],[1326,42,1360,31],[1403,17,1425,14],
      [1657,14],[1670,14,1684,22],[1716,40],[1720,42,1720,47],
      [1720,77],[1720,82,1716,85],[1675,120],[1668,126,1658,126],
      [939,126]
    ],2,[window,bore(1050,83,17),bore(1191,83,17),bore(1578,113,10),bore(1697,60,12)])
    // Inset fixed bearing webs bridge the aperture between both lands.
    // The rocker plates straddle the web and pivot on short trunnions.
    casting(g,deep,k*58.75,5.8,[
      [1545,98],[1559,85],[1559,41],[1545,24],[1611,24],[1597,41],
      [1597,85],[1611,98]
    ],1)
    disc(g,pin,k*57,level+1.25,axle,8,17)
    for (const f of [1050,1191]) {
      disc(g,deep,k*58,83,f,16.4,5)
      disc(g,0x36393d,k*61,83,f,12.6,2)
    }
    plug(g,k,66.5,113,1578,8.5)
    plug(g,k,67,60,1697,10.9)
  }
}
function rocker(g) {
  // Split trunnions keep the centre gap between the tyres clear.
  for (const k of sides) {
    casting(g,inset,k*51.5,7.7,[
      [-94,-14],[-94,-20,-86,-20],[86,-20],[94,-20,94,-14],
      [94,13],[94,20,86,20],[-86,20],[-94,20,-94,13]
    ],1.4)
    casting(g,0x30353b,k*64.1,4.2,[
      [-91,-10],[-91,-18,-83,-18],[83,-18],[91,-18,91,-10],
      [91,11],[91,18,83,18],[-83,18],[-91,18,-91,10]
    ],1.35)
    disc(g,0x22272d,k*64.5,0,0,13,4.1)
    disc(g,0x3c4148,k*66.5,0,0,10,1)
    for (const f of [-halfPitch,halfPitch]) {
      disc(g,pin,k*47,0,f,18,2.4)
      disc(g,0x181d24,k*64.85,0,f,10.5,4.6)
      disc(g,0x51575b,k*67.2,0,f,7.2,.65)
      disc(g,deep,k*67.59,0,f,3.8,.4,6)
    }
  }
  for (const f of [-halfPitch,halfPitch]) disc(g,pin,0,0,f,9.8,127)
  bakeTrim(g)
}
function roller(g) {
  // Meridian of the polyurethane bond and rounded shoulders. A narrow
  // rubbed strip follows the tread around instead of a painted flat disc.
  const lathe = (points, n, colour) => {
    const shape = new T.LatheGeometry(points.map(p => new T.Vector2(...p)),n)
    shape.rotateZ(-Math.PI/2)
    return mesh(g,shape,finish(colour,.12,.54),0,0,0)
  }
  const tire=lathe([
    [40,-46],[53,-46],[59,-46],[61.1,-45.5],[62.6,-44.2],[63.3,-42.4],[radius,-39],
    [radius,-35],[radius,-31],[radius,0],[radius,31],[radius,35],[radius,39],
    [63.3,42.4],[62.6,44.2],[61.1,45.5],[59,46],[53,46],[40,46]
  ],48,0x7d352d)
  // The metal core and tyre are a single moving draw call. Vertex colours
  // give the narrow worn bands slight circumferential variation as they roll.
  lathe([[10,-45],[21,-45],[25,-44],[26,-41],[35,-41],[37,-45],
    [40.3,-46],[40.3,46],[37,45],[35,41],[26,41],[25,44],[21,45],[10,45]],28,0x55565a)
  bakeTrim(g)
  const {position, color}=g.children[0].geometry.attributes
  const c = new T.Color(), tread = new T.Color(0x945448)
  for(let i=0;i<tire.geometry.attributes.position.count;i++) {
    const x=Math.abs(position.getX(i)), phi=Math.atan2(position.getZ(i),position.getY(i))
    const s=.96 + .05*Math.cos(7*phi+x*.085)+.035*Math.sin(13*phi-.15*x)
    c.fromBufferAttribute(color,i).lerp(tread,clamp((42-x)/10,0,1)).multiplyScalar(s)
    color.setXYZ(i,c.r,c.g,c.b)
  }
}
function wear(g,side) {
  // Small traces of exposed iron along the lower outboard contact edge.
  const random = rng(side+91)
  const v=[]
  for(let i=0;i<32;i++){
    const f=(i<19 ? 1610+random()*58 : 1442+random()*172)
    const y=19+random()*11, h=.2+random()*.75, l=2+random()*16
    const x=side*70.09
    const a=[x,y,-f], b=[x,y+h,-f+l*.16], c=[x,y+h*.4,-f+l]
    if (side>0) v.push(...a,...b,...c)
    else v.push(...a,...c,...b)
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3))
  geo.computeVertexNormals()
  mesh(g,geo,finish(0x747475,.48,.4),0,0,0)
}
export function baselegs(g) {
  const fixed = group(g)
  fixed.name='Cast baselegs and load wheel yokes'
  fixed.scale.setScalar(.001)
  const rockers = [], pairs=[]
  // Share baked moving geometry while retaining one transform per joint.
  const wheel = new T.Group(), bogie = new T.Group(), nose = new T.Group()
  roller(wheel)
  rocker(bogie)
  castingAndYokes(nose)
  for(const side of sides) {
    const leg = group(fixed,side*t.front*1000)
    saddle(leg,side)
    leg.add(nose.clone())
    wear(leg,side)
    const yoke=bogie.clone()
    g.add(yoke)
    yoke.position.set(side*t.front,level*.001,-t.wheelbase)
    yoke.name = side < 0 ? 'Left tandem bogie' : 'Right tandem bogie'
    yoke.scale.setScalar(.001)
    const pair = sides.map(k => {
      const p = wheel.clone()
      p.position.z = k*halfPitch
      p.name = k < 0 ? 'Leading roller' : 'Trailing roller'
      yoke.add(p)
      return p
    })
    pairs.push(pair)
    rockers.push(yoke)
  }
  bakeTrim(fixed)
  const front=new T.Vector3(), back=new T.Vector3(), normal=new T.Vector3()
  function clearance(s,v,x,z) {
    v.set(x,-.003,z).applyQuaternion(s.q).add(s.o)
    if(v.x < -12.87 && s.cfg.dockJoints!==false)
      return v.y - wheelTerrain(s,v.x,v.z,normal,.0635)
    return v.y-floorHeight(s,v.x,v.z)
  }
  return function update(s) {
    for(let i=0;i<2;i++) {
      const w=s.wheels[i], pivot=rockers[i]
      let pitch=0, compression=-(w.gap || 0)
      if (s.o && s.q && s.cfg && !s.tip && w.gap<.006) {
        const dz=halfPitch*.001
        const a=clearance(s,front,w.x,-t.wheelbase-dz)
        const b=clearance(s,back,w.x,-t.wheelbase+dz)
        pitch=clamp(Math.atan2(b-a,2*dz),-.056,.056)
        // At reset the static pose is already solved, but each gap is
        // populated only on the next tick. Read the current pose directly.
        compression=-(a+b)*.5
      }
      pivot.rotation.x=pitch
      pivot.position.y=level*.001+clamp(compression,0,.003)
      for(const p of pairs[i]) p.rotation.x= -w.spin - pitch
    }
  }
}
