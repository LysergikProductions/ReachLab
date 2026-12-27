"""Compare identical 7500 Inspect frames on either side of the 24 Hz LCD refresh."""
import os
from pathlib import Path
import subprocess
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
fixture = r"""
import * as T from 'three'
import {View} from './src/view.js'
import {Sim} from './src/physics.js'
import {Vehicle} from './src/truck.js'
import {CabMonitor} from './src/cab.js'
import {HDLighting} from './src/hdLighting.js'
import {setDetail, surfaceFinish, updateFinish} from './src/walkaround.js'

const w=640, h=360
const ren=new T.WebGLRenderer({antialias:true})
ren.setSize(w,h)
ren.shadowMap.enabled=true
ren.shadowMap.type=T.PCFSoftShadowMap
const scene=new T.Scene(), cam=new T.PerspectiveCamera(42,w/h,.026,185)
scene.background=new T.Color(0xd3dfe9)
scene.fog=new T.FogExp2(0xd4dfeb,.0095)
const hemi=new T.HemisphereLight(0xe6eeff,0xbfc3bc,1.95)
const sun=new T.DirectionalLight(0xfff5df,2.46)
sun.castShadow=true
sun.shadow.mapSize.set(2048,2048)
sun.shadow.normalBias=.011
sun.shadow.bias=-.00017
Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:1,far:48})
sun.shadow.camera.updateProjectionMatrix()
const fill=new T.DirectionalLight(0xe1edff,.86)
fill.position.set(-5,4,6)
scene.add(hemi,sun,sun.target,fill)
const truck=new Vehicle(scene)
const s=new Sim({truck:'7500',mass:0,height:.17})
// Keep the live chassis, screen, lens and both shadow passes. Omit distant racks.
const depot={floor:new T.Mesh(new T.PlaneGeometry(),new T.MeshStandardMaterial()),
  trailers:[],freezeStatic(){},update(){},frameTrailers(){},visibility(){}}
const view=Object.assign(Object.create(View.prototype),{scene,ren,truck,depot,cam,sun,hemi,fill,
  w:1280,h:720,g:{clearRect(){}},hd:true,hdPixels:'native',mode:'Orbit',detail:-1})
surfaceFinish(view)
updateFinish(view)
view.monitor=new CabMonitor(view)
view.lighting=new HDLighting(view)
view.lighting.enable(true)
const gl=ren.getContext()
let feeds=0, now=100
performance.now=()=>now
const render=ren.render.bind(ren)
ren.render=(world,camera)=>{
  if(camera===view.monitor.cam)feeds++
  render(world,camera)
}
function shot(ms){
  now+=ms
  view.draw(s)
  const pixels=new Uint8Array(w*h*4)
  gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
  if(gl.getError())throw Error('WebGL error')
  return pixels
}
window.check=id=>{
  setDetail(view,id)
  shot(50)
  feeds=0
  const refreshed=shot(50), a=feeds
  const cached=shot(16), b=feeds
  const next=shot(34), c=feeds
  view.monitor.cancelFeed()
  let changed=0,peak=0
  for(let i=0;i<cached.length;i+=4){
    let delta=0
    for(let j=i;j<i+3;j++)delta=Math.max(delta,Math.abs(refreshed[j]-cached[j]),Math.abs(next[j]-cached[j]))
    if(delta>1)changed++
    peak=Math.max(peak,delta)
  }
  return {passes:[a,b-a,c-b],changed,peak}
}
"""
bundle = subprocess.check_output(
    ['node_modules/.bin/esbuild', '--bundle', '--format=iife'], cwd=root, input=fixture, text=True)
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    page = browser.new_page(offline=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.set_content(''.join(f'<span id="{key}"></span>' for key in (
        'monitor', 'telemetry', 'inspector', 'soloPart', 'removePanels', 'detailMeasure', 'inspectModel', 'modelDetail')))
    page.add_script_tag(content=bundle)
    assert not errors, errors
    results = {name: page.evaluate('id => check(id)', i) for name, i in [('Steering', 0), ('Display', 7)]}
    print(results, flush=True)
    assert not errors, errors
    for result in results.values():
        assert result['passes'] == [1, 0, 1], result
        assert result['changed'] == 0, result
    browser.close()
