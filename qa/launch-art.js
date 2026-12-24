// Render the existing vehicle meshes once for the launch buttons. No live
// WebGL resources or extra scenes are needed while choosing a truck.
import * as T from 'three'
import {Vehicle} from '../src/truck.js'
import {View} from '../src/view.js'
import {Sim} from '../src/physics.js'
import {Fleet} from '../src/fleet.js'
import {settleStart} from '../src/circuit.js'
import {aisleCentres} from '../src/spec.js'
const ren=new T.WebGLRenderer({alpha:true,antialias:true})
const scene=new T.Scene(), v=new Vehicle(scene)
scene.add(new T.HemisphereLight(0xf4fbff,0xaab8ce,2.2))
for(const [x,y,z,rgb,power] of [
  [-4,7,-4,0xfff9e8,2.3],[4,4,2,0xe4f4ff,3.4],[1,3,-6,0xffffff,1.1],
]){
  const lamp=new T.DirectionalLight(rgb,power)
  lamp.position.set(x,y,z)
  scene.add(lamp)
}
window.renderVehicle=(truck,az=-2.16)=>{
  const s=new Sim({truck,spawn:'open',mass:0,height:.17,snow:false})
  settleStart(s)
  v.update(s)
  const span=s.picker?4.72:s.dock?3.54:4.14
  const aspect=1.18
  const cam=new T.OrthographicCamera(-span*aspect/2,span*aspect/2,span/2,-span/2,.1,40)
  const target=s.o.clone().add(new T.Vector3(0,s.picker?1.88:s.dock?1.18:1.58,s.dock?-1.01:-.72))
  cam.position.set(Math.sin(az)*10,2.68,Math.cos(az)*10).add(target)
  cam.lookAt(target)
  ren.setSize(648,550)
  ren.render(scene,cam)
  return ren.domElement.toDataURL('image/webp',.96)
}
window.renderWarehouse=()=>{
  const canvas=document.getElementById('scene')
  const sim=new Sim({truck:'7500',spawn:'open',mass:0})
  const view=new View(canvas,document.getElementById('marks'),false,false)
  view.fleet=new Fleet(sim)
  view.current=sim
  view.truck.g.visible=false
  view.w=1600
  view.h=980
  view.ren.setPixelRatio(1)
  view.ren.setSize(view.w,view.h)
  view.walker={camera(cam){
    cam.fov=68
    cam.position.set(14.2,1.45,aisleCentres[5])
    cam.lookAt(34,3.2,aisleCentres[5])
  }}
  view.walkFrame(sim)
  return canvas.toDataURL('image/webp',.75)
}
