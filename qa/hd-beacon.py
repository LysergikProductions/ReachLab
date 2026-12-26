"""Compare paired 5500 HD WebGL frames. Run with Python Playwright after npm ci.
CHROMIUM optionally selects a browser. The bundle and framebuffer stay in memory.
"""
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
fixture = r"""
import * as T from 'three'
import {Sim} from './src/physics.js'
import {Vehicle} from './src/truck.js'
import {HDLighting} from './src/hdLighting.js'
import {pickerTravel} from './src/cabTurn.js'
import {placeInCab} from './src/cab.js'
import {mastExtension} from './src/mast.js'

const width=480, height=300
const ren=new T.WebGLRenderer({antialias:true})
ren.setSize(width,height)
const scene=new T.Scene(), cam=new T.PerspectiveCamera(78,width/height,.026,110)
scene.fog=new T.FogExp2(0xb9c1ce,.002)
const sun=new T.DirectionalLight(), fill=new T.DirectionalLight(), hemi=new T.HemisphereLight()
scene.add(sun,sun.target,hemi,fill)
const truck=new Vehicle(scene)
const s=new Sim({truck:'5500',spawn:'order',height:.083,mass:0})
s.o.set(9.87,0,3.12)
s.q.setFromEuler(new T.Euler(.04,-1.13,.032,'YXZ'))
s.clock=.42
truck.update(s)
truck.inspection.visible=false
const depot={floor:new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial()),trailers:[],freezeStatic(){}}
const view={scene,ren,truck,depot,cam,mode:'Cab',detail:-1,sun,hemi,fill}
const hd=new HDLighting(view)
hd.enable(true)
const card=new T.Mesh(new T.BoxGeometry(.025,.67,.58),new T.MeshStandardMaterial({color:0x929ca1}))
card.position.set(-.705,1.21,-.302)
truck.g.add(card)
const gl=ren.getContext()
function shot(clock,spill=true){
  // Freeze the display, camera, controls and actual truck pose across the pair.
  s.clock=clock
  truck.pickerBody.update(s,mastExtension(s))
  hd.update(s)
  if(!spill)hd.uniforms.rlBeacon.value.w=0
  ren.render(scene,cam)
  const out=new Uint8Array(width*height*4)
  gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,out)
  if(gl.getError())throw Error('WebGL error')
  return out
}
window.check=outside=>{
  card.visible=outside
  cam.up.set(0,1,0).applyQuaternion(s.q)
  if(outside){
    view.mode='Orbit'
    cam.position.copy(s.world(new T.Vector3(.931,1.903,.501)))
    cam.lookAt(s.world(new T.Vector3(-.07,1.188,-.462)))
    cam.fov=42
    cam.updateProjectionMatrix()
  }else{
    const {eye,look}=pickerTravel(s.h)
    const d=new T.Vector3(0,0,-1).applyEuler(new T.Euler(-.76,look,0,'YXZ')).applyQuaternion(s.q)
    cam.position.copy(s.world(placeInCab(eye,s)))
    cam.lookAt(cam.position.clone().add(d))
  }
  const off=shot(.42), on=shot(.35), lens=outside?shot(.35,false):null
  let changed=0, peak=0
  for(let i=0;i<on.length;i+=4){
    const d=on[i]-off[i]
    peak=Math.max(peak,d)
    // In the cab, exclude the window where the lamp itself is visible.
    // Outside, measure just the illumination of the card at left.
    if(outside ? i/4%width<.39*width && on[i]-lens[i]>=4
               : i/4<width*height*.50 && Math.abs(d)>1)changed++
  }
  return {changed,peak}
}
"""
bundle = subprocess.check_output(
    ['node_modules/.bin/esbuild', '--bundle', '--format=iife'], cwd=root, input=fixture, text=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.add_script_tag(content=bundle)
    assert not errors, errors
    cab = page.evaluate('check(false)')
    exterior = page.evaluate('check(true)')
    assert not errors, errors
    print('Cab', cab, 'Exterior', exterior)
    assert cab['changed'] == 0, cab
    assert exterior['peak'] > 80 and exterior['changed'] > 500, exterior
    browser.close()
