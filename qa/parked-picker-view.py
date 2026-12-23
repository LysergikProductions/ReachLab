"""Reproduce a 4250 raising P-03 by blade contact, with the real parked meshes.

Run python qa/parked-picker-view.py after npm ci and Playwright installation.
CHROMIUM optionally selects the browser, LOW=1 selects low graphics, and
QA_DIR sets the output directory. The bundled fixture only exists in memory.
"""
import os
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
OUT = Path(os.getenv('QA_DIR', 'parked-picker-view'))
OUT.mkdir(parents=True, exist_ok=True)
fixture = r"""
import {Quaternion, Vector3} from 'three'
import {View} from './src/view.js'
import {Sim} from './src/physics.js'
import {Fleet} from './src/fleet.js'
import {settleStart} from './src/circuit.js'
import {setPhysicsRate} from './src/spec.js'
import {up} from './src/inertia.js'
import {overlap,truckBoxes} from './src/geometry.js'
import {unplug} from './src/charging.js'

setPhysicsRate(60)
const s=new Sim({truck:'4250',spawn:'open',height:.055,tilt:-.8,mass:0})
// Face the trucks towards one another on the open receiving floor.
// Only the start positions are set. All further motion uses Fleet.step.
const x=1.25, z=0
s.o.set(x-4.88,s.o.y,z)
s.q.premultiply(new Quaternion().setFromAxisAngle(up,-Math.PI/2))
s.com=s.world(s.mass.c)
settleStart(s)
const fleet=new Fleet(s), unit=fleet.units.find(u=>u.sim.picker), p=unit.sim
unplug(fleet.chargers[p.chargingBay])
p.o.set(x,p.o.y,z)
p.com=p.world(p.mass.c)
unit.body=null
fleet.refresh()
const pickerShapes=truckBoxes(p)
if(truckBoxes(s).some(a=>pickerShapes.some(b=>overlap(a,b))))throw Error('Initial steel overlap')

const view=new View(document.querySelector('#scene'),document.querySelector('#marks'),window.low)
view.fleet=fleet
view.current=s
view.mode='Orbit'
// Keep both masts in frame throughout the lift. Use the game's normal
// render path, including the compact standby model for the parked picker.
let close=false
view.camera=()=>{
  const cam=view.cam
  if(close){
    cam.position.set(x-5.4,5.98,z+4.20)
    cam.lookAt(x-2.66,5.40,z)
  }else{
    cam.position.set(x-6.40,3.88,z+9.8)
    cam.lookAt(x-2.66,3.48,z)
  }
  cam.aspect=innerWidth/innerHeight
  cam.fov=close?38:46
  cam.updateProjectionMatrix()
}
let i=0, freeLiftForce
window.capture=([tick,detail])=>{
  close=detail
  for(;i<tick;i++){
    fleet.step({lift:i<740?1:0,tilt:i>190&&i<530?1:0})
    if(i===299)freeLiftForce=s.parkedLiftN
  }
  view.draw(s)
  const slot=view.parked.bays[fleet.units.indexOf(unit)]
  const base=slot.pickerBody.root
  const y=name=>base.worldToLocal(base.getObjectByName(name).getWorldPosition(new Vector3())).y
  const runner=y('Carriage runners and chain anchors')
  const inner=y('Inner telescopic and free-lift barrel')
  const outer=y('Outer telescopic and side cylinder rods')
  const head=slot.head.position.y
  return {tick,freeLiftForce,lift:s.h,tilt:s.tilt,contact:s.parkContact?.id,force:s.parkedLiftN,
    forks:p.h,head,runner,inner,outer,railTop:p.spec.collapsed+inner}
}
"""
code = subprocess.run(
    [str(ROOT / 'node_modules/.bin/esbuild'), '--bundle', '--format=iife', '--platform=browser'],
    cwd=ROOT, input=fixture, capture_output=True, text=True, check=True
).stdout
template = (ROOT / 'src/template.html').read_text().split('<script>')[0]
style = 'body{margin:0}body>*:not(#scene){display:none}#scene{display:block;width:100vw;height:100vh}'
html = template.replace('/*CSS*/', style) + '</body></html>'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width': 1344, 'height': 1080})
    page.set_default_timeout(180000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.route('**/*', lambda route: route.fulfill(content_type='text/html', body=html))
    page.goto('https://reachlab.test/')
    page.evaluate('low=>window.low=low', bool(os.getenv('LOW')))
    page.add_script_tag(content=code)
    assert not errors, errors
    for name, tick in [('start', 0), ('handoff', 360), ('raised', 840), ('detail', 840)]:
        pose = page.evaluate('args=>capture(args)', [tick, name == 'detail'])
        print(name, pose, flush=True)
        assert not errors, errors
        page.screenshot(path=str(OUT / ('parked-picker-' + name + '.jpg')), quality=95)
        assert abs(pose['head'] - pose['runner']) < .001, pose
        assert pose['runner'] + .855 <= pose['railTop'], pose
        assert abs(2 * pose['outer'] - pose['inner']) < .001, pose
    assert pose['contact'] == 'P-03', pose
    assert 5300 < pose['freeLiftForce'] < 6100 and 9000 < pose['force'] < 10300, pose
    assert abs(pose['lift'] - 4.775) < .001 and pose['tilt'] == 5, pose
    assert pose['forks'] > 4.75 and pose['inner'] > 1.8, pose
    browser.close()
