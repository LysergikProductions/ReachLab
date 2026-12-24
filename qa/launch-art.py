"""Regenerate launch WebPs from the game scene after a truck or warehouse remodel."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, os, subprocess

root = Path(__file__).resolve().parents[1]
bundle = subprocess.check_output(['node_modules/.bin/esbuild','qa/launch-art.js',
                                  '--bundle','--format=iife'],cwd=root)
template = (root/'src/template.html').read_text().split('<script>')[0]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                 args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
    p = browser.new_page(viewport={'width':1600,'height':980})
    p.set_content(template+'</body></html>')
    p.add_script_tag(content=bundle.decode())
    for name in ['7500','4250','5500','warehouse']:
        data = p.evaluate("id=>id==='warehouse'?renderWarehouse():renderVehicle(id)", name)
        assert data.startswith('data:image/webp;base64,')
        dest = root/'src/launch'/(name+'.webp')
        dest.write_bytes(base64.b64decode(data.split(',')[1]))
        print(name,dest.stat().st_size,flush=True)
    browser.close()
