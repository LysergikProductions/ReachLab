// ReachWorks 4250 integral sideshifter. Dimensions inside the construction
// helpers are mm relative to the upright fork face. +Z is towards the driver.
// 1,219 mm backrest and 612 mm carriage envelope derived from the 4250-C40TT
// chart. The centred barrel, through rod, sliding frame and bearing layout
// follow the C-series integral unit (Cascade 6020275-R2). Profiles, bore,
// bearing dimensions, port routing and fits are reconstructed estimates.
import * as T from 'three'
import { group, mesh, roundBox, box, decal, texture } from './art.js'
import { bakeTrim } from './trim.js'
import { dockTruck } from './spec.js'
import { mastExtension } from './mast.js'
import { activeStress, stressColour } from './strain.js'

const both = [-1, 1]
const surface = (color, metalness = .26, roughness = .43) =>
  new T.MeshStandardMaterial({ color, metalness, roughness })
const frame = surface(0x20252a), enamel = surface(0x333a41), edge = surface(0x515960)
const rubber = surface(0x11161a), safety = surface(0xffad20), red = surface(0xc72431)
const metal = color => surface(color, .56, .31)
const chrome = metal(0xc9d2d9), steel = metal(0x8d9aa5), iron = metal(0x525e69), bronze = metal(0xc09657)
function part(parent, name, x = 0, y = 0, z = 0) {
  const g = group(parent, x*.001, y*.001, z*.001)
  g.name = name
  return g
}
function block(g, c, x, y, z, w, h, d, r = 0) {
  return r ? roundBox(g, c, x*.001, y*.001, z*.001, w*.001, h*.001, d*.001, r*.001)
    : box(g, c, x*.001, y*.001, z*.001, w*.001, h*.001, d*.001)
}
function spindle(g, c, x, y, z, r, length, axis = 'x', n = 16) {
  const geo = new T.CylinderGeometry(r*.001, r*.001, length*.001, n)
  if (axis === 'x') geo.rotateZ(-Math.PI/2)
  if (axis === 'z') geo.rotateX(Math.PI/2)
  return mesh(g, geo, c, x*.001, y*.001, z*.001)
}
// Revolved sleeve with a real bore around its pin or ram, including the
// machined edge breaks at each mouth. profile entries are [axial, radial].
function sleeve(g, c, x, y, z, profile, n = 24) {
  const points = [...profile, profile[0]].map(([a, r]) => new T.Vector2(r*.001, a*.001))
  const geo = new T.LatheGeometry(points, n)
  geo.rotateZ(-Math.PI/2)
  return mesh(g, geo, c, x*.001, y*.001, z*.001)
}
function plate(g, c, x, width, path, bevel = 1) {
  const shape = new T.Shape(path.map(([z, y]) => new T.Vector2(z, y)))
  const geo = new T.ExtrudeGeometry(shape, {
    depth: width-2*bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1
  })
  geo.translate(0, 0, -width/2+bevel).rotateY(-Math.PI/2).scale(.001,.001,.001)
  return mesh(g, geo, c, x*.001, 0, 0)
}
function head(g, x, y, z, r, direction = -1, axis = 'z') {
  const layer = (c, offset, radius, depth, n) => spindle(g, c,
    x+(axis==='x'?offset*direction:0), y, z+(axis==='z'?offset*direction:0), radius, depth, axis, n)
  layer(iron, 1, r*1.24, 2)
  layer(steel, 4.25, r, 4.5, 6)
  layer(frame, 6.6, r*.47, .3, 6)
}

// Lift yoke stays on the mast centreline. The chains bear on the two
// adjustable threaded clevis blocks. Upper and lower rollers run against
// opposite faces of the guide channels under the forward fork moment.
function liftYoke(g) {
  for (const hand of both) {
    const x = 144*hand
    plate(g, frame, x, 26, [[125,82],[183,82],[202,89],[213,103],[213,120],[203,136],
      [166,162],[155,223],[155,368],[164,433],[205,472],[213,486],[213,501],
      [201,519],[177,527],[125,527]])
    block(g, enamel, x, 277, 127, 32, 395, 6, 1.5)
    for (const [y,z] of [[110,188],[494,188]]) {
      spindle(g, iron, 163*hand, y, z, 12, 60)
      spindle(g, iron, 162*hand, y, z, 19, 9)
      spindle(g, steel, 130*hand, y, z, 15, 2)
      head(g, 129*hand, y, z, 8, -hand, 'x')
    }
    // At x ±100 the chain in dockMast ends on the top of this shoe.
    block(g, enamel, 100*hand, 388, 154, 32, 40, 60, 3)
    block(g, frame, 122*hand, 388, 140, 22, 40, 24, 1)
    spindle(g, steel, 100*hand, 366, 168, 13, 4, 'y')
    for (const y of [359,350]) spindle(g, iron, 100*hand, y, 168, 12, 8.8, 'y', 6)
    spindle(g, steel, 100*hand, 340, 168, 7, 15, 'y')
    for (let y = 335; y <= 345; y += 2)
      spindle(g, iron, 100*hand, y, 168, 7.55, .7, 'y')
  }
  // Undercut top rail carries the fork weight. The lower under-hook
  // captures the slide during braking and lift reversal.
  for (const high of [false,true]) {
    const h = high ? 407 : 116, d = high ? -1 : 1
    block(g, frame, 0,h+18*d,103,508,36,18)
    block(g, enamel, 0,h+29*d,118.5,476,14,13)
    for (const hand of both) {
      // Leave 0.1 mm nominal running clearance at the three lands.
      for (const x of [91,193]) {
        block(g, bronze, hand*x,h+15*d,92.05,98,30,3.9)
        block(g, bronze, hand*x,h+8*d,113.45,98,16,2.9)
        block(g, bronze, hand*x,h-1.45*d,104.45,98,2.9,20.9)
      }
      head(g, 223*hand,h+29*d,122,8,1)
    }
  }
  block(g, frame, 0,500,115,328,32,22,3)
  for (const hand of both) {
    block(g, enamel, 88*hand, 530, 109, 28, 84, 20, 3)
    plate(g, edge, 88*hand, 25, [[91,537],[101,510],[110,510],[110,571],[91,571]], 1)
    head(g, 88*hand,553,119,7,1)
  }
}

function follower(g, y, z) {
  const pair = part(g, (y > 300 ? 'Upper' : 'Lower') + ' carriage rollers', 0, y, z)
  for (const hand of both) {
    const x = 180*hand
    sleeve(pair, steel, x, 0, 0, [[-12,35],[-10,38],[10,38],[12,35],[12,17],[-12,17]], 32)
    sleeve(pair, iron, x, 0, 0, [[-12,17],[12,17],[12,12.1],[-12,12.1]], 24)
    for (const i of both) {
      sleeve(pair, frame, x+12.4*i,0,0,[[-.4,28],[.4,28],[.4,18],[-.4,18]])
      spindle(pair, bronze,x+13*i,23,0,2.5,.6)
    }
  }
  bakeTrim(pair)
  return pair
}

// Cylinder end caps and both hydraulic ports stay on the lift yoke. The
// double-ended piston rod and its two thrust seats translate with the forks.
function cylinder(g) {
  sleeve(g, frame, 0,0,0, [[-143,21],[-141,23],[141,23],[143,21],[143,17],[-143,17]], 32)
  for (const i of both) {
    sleeve(g, iron,i*149,0,0,[[-6,23],[6,23],[6,11.2],[-6,11.2]])
    sleeve(g, bronze,i*156,0,0,[[-1,18],[1,18],[1,11.1],[-1,11.1]])
    sleeve(g, rubber,i*158,0,0,[[-1,14],[1,14],[1,11.1],[-1,11.1]],32)
    for(let j=0; j<4; ++j)
      spindle(g, rubber,i*155.2,20*Math.cos(j*Math.PI/2),20*Math.sin(j*Math.PI/2),1.5,.7)
    // Port blocks and bent steel tubes return to the two hose unions on
    // the back of the yoke at x ±50, y 536, z 112 in fork-face space.
    spindle(g, iron, i*123,24,0,9,8,'y')
    spindle(g, steel, i*123,31,0,8,7,'y',6)
    spindle(g, bronze,i*123,35,0,6,2,'y')
    const route = [[123,36,0],[123,41,0],[118,44,2],[99,44,9],[77,41,19],[66,33,27],
      [64,18,30],[64,-15,30],[62,-28,31],[55,-31,37],[50,-31,44]]
    const curve = new T.CatmullRomCurve3(route.map(([x,y,z]) => new T.Vector3(i*x*.001,y*.001,z*.001)))
    mesh(g,new T.TubeGeometry(curve,44,.0042,8,false),iron,0,0,0)
    block(g, iron,i*50,-31,45,17,14,17,2)
    spindle(g,steel,i*50,-21,45,8,6,'y',6)
  }
  block(g,safety,0,19,16,7,9,10)
  block(g,red,0,0,-23,54,9,.7)
  block(g,chrome,0,0,-23.5,31,1,.4)
}
function rod(g) {
  spindle(g, chrome,0,0,0,11,754,'x',28)
  sleeve(g,iron,0,0,0,[[-10,15],[-8,16.8],[8,16.8],[10,15],[10,11],[-10,11]])
  for(const hand of both) {
    spindle(g,iron,hand*367,0,0,16,10)
    spindle(g,steel,hand*377,0,0,17,8)
    spindle(g,iron,hand*386,0,0,14,10,'x',6)
    spindle(g,steel,hand*393,0,0,9,4)
  }
}

// Ligaments between the slots are modelled individually so the indexing
// plungers actually drop into the upper edge of the fork bar.
function hookBars(g) {
  for (const hand of both) {
    let edgeX = 9
    for (const x of [55,109,163,217,271,325,379]) {
      const width = x-8-edgeX
      block(g, iron, hand*(edgeX+width/2),460,58,width,12,28,1.4)
      edgeX = x+8
    }
    block(g,iron, hand*394.5,460,58,15,12,28,1.4)
    block(g,iron, hand*110,61,43.9,216,4,.3)
    block(g,iron, hand*344,61,43.9,40,4,.3)
  }
  // Moving front lands. Carrier wear strips project forward to z=90.
  block(g, iron,0,399.5,118.5,744,21,7)
  for (const hand of both) {
    const x = hand*115
    block(g, iron,x,106,106,70,14,32)
    block(g, iron,x,123.5,118.5,70,21,7)
    for (const j of both) head(g,x+j*20,111,44,8)
    block(g, enamel, hand*385,318,68,36,508,48,4)
    block(g, frame, hand*403,293,73,9,490,40,2)
    plate(g, frame, hand*362, 15, [[47,451],[87,451],[91,558],[86,572],[75,578],[55,578],[45,566]])
    head(g,hand*385,336,44,9)
    head(g,hand*385,221,44,9)
    // Fork stops, separate from the backrest bolts.
    spindle(g, iron, hand*351,474,59,8,16,'y')
    spindle(g, steel, hand*351,484,59,9,6,'y',6)
  }
}
function hook(g) {
  // Contact faces 407 mm apart. The original 44 mm forged shanks remain
  // common to both trucks, including the nested sleeve and clamp options.
  plate(g, iron,0,86,[[45,467],[74,467],[74,432],[87,432],[87,480],
    [79,490],[54,494],[45,487]],1)
  plate(g,iron,0,86,[[45,58],[74,58],[74,97],[87,97],[87,44],[78,36],[45,36]],1)
  for(const i of both) {
    block(g,steel,i*44,480,45,3,21,4,1)
    block(g,steel,i*44,47,45,3,18,4,1)
  }
  spindle(g,steel,0,480,60,6,50,'y')
  spindle(g,frame,0,495,60,13,7,'y')
  spindle(g,steel,0,499,60,10,2,'y')
  for (let i=0;i<4;++i) spindle(g,iron,0,501+i*2,60,8,.95,'y')
  spindle(g,steel,0,510,60,6,13,'y')
  block(g, safety,11,517,60,39,7,15,3)
  block(g, rubber,20,517,60,24,8,16,3)
}

function backrest(g) {
  // Form the radiused outer channel in one extrusion, with open notches
  // at the feet. Top surface at +1219, heel guard at −8.
  const outer = new T.Shape()
  outer.moveTo(-448,-6).lineTo(-448,1167).quadraticCurveTo(-448,1217,-398,1217)
  outer.lineTo(398,1217).quadraticCurveTo(448,1217,448,1167)
  outer.lineTo(448,-6).lineTo(412,-6).lineTo(412,1167)
  outer.quadraticCurveTo(412,1181,398,1181).lineTo(-398,1181)
  outer.quadraticCurveTo(-412,1181,-412,1167).lineTo(-412,-6).closePath()
  const profile = new T.ExtrudeGeometry(outer, {depth:34, bevelThickness:2, bevelSize:2,
    bevelSegments:2, curveSegments:9}).translate(0,0,9).scale(.001,.001,.001)
  mesh(g,profile,frame,0,0,0)
  block(g,frame,0,589,24,822,30,34,2)
  block(g,frame,0,891.5,25,14,575,28,1.7)
  for (const hand of both) {
    for (const pos of [106,212,318]) {
      const x = hand*pos
      block(g,frame,x,891.5,25,14,575,28,1.7)
      for(const y of [606,1177]) block(g,edge,x,y,25,17,4,30,1.5)
    }
    // Outboard gussets are cut on a bias to meet the curved upright.
    const web = new T.Shape([[325,604],[411,604],[411,817],[325,692]]
      .map(([x,y])=>new T.Vector2(hand*x,y)))
    const gusset = new T.ExtrudeGeometry(web,{depth:9,bevelSize:1,bevelThickness:1,bevelSegments:1})
      .translate(0,0,20).scale(.001,.001,.001)
    mesh(g,gusset,frame,0,0,0)
    // Tapered shoes tie the removable guard to the sliding frame.
    const x = 429*hand
    plate(g,frame,hand*421,30,[[45,22],[88,78],[88,489],[45,546]])
    for(const y of [96,150,401,455]) {
      head(g,x,y,7,10)
      spindle(g,iron,x,y,89,12,3,'z')
      spindle(g,steel,x,y,95,9,10,'z',6)
      spindle(g,iron,x,y,101,6,3,'z')
    }
    block(g, safety,x,1037,45.4,21,107,.9)
    for (const z of [46.1]) for (const y of [1003,1037,1071])
      block(g,frame,x,y,z,24,9,.6).rotation.z=hand*.44
    // Wear indicators help resolve carriage displacement in the cab view.
    block(g,steel,x,211,6.6,22,44,1)
    for (const y of [200,211,222]) block(g,iron,x,y,6,18,2,.5)
  }
  // The two halves line up at zero stroke. Only this half moves.
  block(g,safety,0,589,41.5,7,26,1.5)
  if(typeof document !== 'undefined' && document.createElement('canvas').getContext('2d')) {
    const map=texture(620,144,(p,w,h)=>{
      p.fillStyle='#11181e'; p.fillRect(0,0,w,h)
      p.fillStyle='#eba32a'; p.fillRect(0,0,16,h)
      p.fillStyle='#efefeb'; p.font='900 62px Arial'; p.fillText('REACHWORKS',39,66)
      p.fillStyle='#c7cbce'; p.font='bold 43px Arial'; p.fillText('4250    /    SIDE SHIFT    204 mm',40,122,555)
    })
    return decal(g,new T.MeshStandardMaterial({map, roughness:.52}),0,.417,.0436,.168,.039,Math.PI)
  }
}

// Colour the hanger bars and their moving bearing lands with the solved
// section values. The fixed frame and the forks keep their own materials.
// Map the flange vertices separately because the lands are shorter than
// the full 804 mm width of the bars.
export function dockBarSurface(parent,label) {
  const display = new T.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false})
  const bars = ['upper','lower'].map((key, i) => {
    const g = part(parent, '4250 ' + key + ' hook bar')
    const segment = (material, width, height, depth, y, z) =>
      mesh(g,new T.BoxGeometry(width*.001,height*.001,depth*.001,32),material,0,y*.001,z*.001)
    segment(enamel,804,i?99:84,28,i?108.5:412,58)
    if (i) segment(frame,744,58,18,129,81)
    else {
      segment(frame,744,58,18,399,81)
      segment(frame,744,14,32,417,106)
    }
    bakeTrim(g)
    const m=g.children[0], cold=m.material
    const {position,color}=m.geometry.attributes
    const original=color.array.slice()
    const stations=Float32Array.from({length:position.count},(_,n)=>
      Math.max(0,Math.min(32,16+position.getX(n)/.025125)))
    color.setUsage(T.DynamicDrawUsage)
    return {key,m,cold,color,original,stations}
  })
  const shade = new T.Color()
  let last = null
  return field => {
    const revision = field ? field.revision : null
    if (last === revision) return
    last = revision
    if (label) label.visible = !field
    for (const {key,m,cold,color,original,stations} of bars) {
      m.material = field ? display : cold
      if (field) {
        const values=field[key]
        for (let n=0; n<stations.length; ++n) {
          const t=stations[n], j=Math.min(31,t|0), u=t-j
          shade.setHex(stressColour(values[j]*(1-u)+values[j+1]*u))
          color.setXYZ(n,shade.r,shade.g,shade.b)
        }
      } else color.array.set(original)
      color.needsUpdate=true
    }
  }
}

export function dockCarriage(rails, s) {
  const slide = part(rails, '4250 • lifting carriage', 0,0,-(s.spec || dockTruck).head*1000)
  const support = part(slide, 'Lift chain anchors and carrier bearings')
  liftYoke(support)
  bakeTrim(support)
  const barrel = part(slide,'Integral sideshift cylinder',0,554,67)
  cylinder(barrel)
  bakeTrim(barrel)
  const lower = follower(slide,110,188), upper = follower(slide,494,188)
  const rest = new T.Group()
  rest.name='4250 • shifting fork frame'
  const railsOut = part(rest,'Slotted hanger bars and lower keepers')
  hookBars(railsOut)
  bakeTrim(railsOut)
  const piston = part(rest,'Sideshift through rod',0,554,67)
  rod(piston)
  bakeTrim(piston)
  const guard = part(rest,'Bolt-on load backrest')
  const label = backrest(guard)
  bakeTrim(guard)
  const colour = dockBarSurface(rest,label)
  for(const hand of both) {
    const latch=part(rest, (hand < 0 ? 'Left' : 'Right')+' fork hooks and locking pin',
      hand*dockTruck.forkOffset*1000)
    hook(latch)
    bakeTrim(latch)
  }
  function update(state) {
    slide.position.y = state.h
    colour(activeStress(state))
    // Roll only over the distance travelled relative to the moving
    // inner channel. The two loaded races contact opposite flanges.
    const travel = state.h - mastExtension(state) - dockTruck.minLift
    upper.rotation.x = -travel/.038
    lower.rotation.x = travel/.038
  }
  update(s)
  return { slide, rest, update }
}
