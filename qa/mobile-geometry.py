"""Count actual WebGL submissions for three reproducible mobile cab views.

Run python qa/mobile-geometry.py after npm ci and Playwright installation.
CHROMIUM optionally selects the browser. To compare source revisions, run
this same script with REACHLAB_ROOT pointing at each installed source tree.
Use a separate worktree or checkout for each revision. This is a geometry
budget check, not a device FPS benchmark.
"""
import os
from pathlib import Path
import subprocess

from playwright.sync_api import sync_playwright


ROOT = Path(os.getenv('REACHLAB_ROOT', Path(__file__).resolve().parents[1])).resolve()
fixture = r"""
import {View} from './src/view.js'
import {Sim} from './src/physics.js'
import {Fleet} from './src/fleet.js'
import {settleStart} from './src/circuit.js'
import {setPhysicsRate} from './src/spec.js'

setPhysicsRate(120)
const view = new View(document.querySelector('#scene'), document.querySelector('#marks'), true, true)
// Count the embedded camera as well if its glass falls in the field of view.
const info = view.ren.info
info.autoReset = false
window.capture = truck => {
  const order = truck === '5500'
  const sim = new Sim({truck, spawn:order ? 'order' : 'open', height:.17, tilt:-.8, mass:order ? 29 : 0})
  settleStart(sim)
  view.fleet = new Fleet(sim)
  view.current = sim
  view.cabPose = null
  view.setMode('Cab')
  view.cabFov = order ? 85 : 72
  info.reset()
  view.draw(sim)
  const {calls, triangles} = info.render
  return {calls, triangles}
}
"""
code = subprocess.run(
    [str(ROOT / 'node_modules/.bin/esbuild'), '--bundle', '--format=iife', '--platform=browser'],
    cwd=ROOT, input=fixture, stdout=subprocess.PIPE, text=True, check=True,
).stdout
template = (ROOT / 'src/template.html').read_text().split('<script>')[0]
style = 'body{margin:0}body>*:not(#scene){display:none}#scene{display:block;width:100vw;height:100vh}'
html = template.replace('/*CSS*/', style) + '</body></html>'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width': 844, 'height': 390})
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.route('**/*', lambda route: route.fulfill(content_type='text/html', body=html))
    page.goto('https://reachlab.test/')
    page.add_script_tag(content=code)
    assert not errors, errors
    for model in ['5500', '7500', '4250']:
        result = page.evaluate('truck => capture(truck)', model)
        assert not errors, errors
        assert result['calls'] > 0 and result['triangles'] > 0, result
        print(model, result['calls'], 'draw calls,', result['triangles'], 'triangles', flush=True)
    browser.close()
