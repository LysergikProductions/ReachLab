"""Drive the real offline interface with keyboard and mouse controls.
Run from the project root after building. Requires Playwright for Python.
Set CHROMIUM to a compatible executable and SOFTWARE_GL=1 for SwiftShader.
Only the browser frame clock is controlled. No simulation state is injected.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    gl = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=gl)
    page = browser.new_page(device_scale_factor=float(os.getenv('QA_DPR','1')), viewport={'width': 1152, 'height': 720})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(exc.stack))
    page.on('console', lambda msg: errors.append(msg.text[:320]) if msg.type=='error' else None)
    page.add_init_script("""
      let frameQueue=[], ms=1000
      window.requestAnimationFrame=cb=>frameQueue.push(cb)
      window.drawNext=dt=>{
        ms+=dt*1000
        let batch=frameQueue.splice(0)
        for(let cb of batch)cb(ms)
        if(!document.querySelector('#error').hidden)throw Error(document.querySelector('#error').textContent)
      }
    """)
    url = Path(os.getenv('SIM_HTML','ReachLab.html')).resolve().as_uri()
    page.goto(url+('#low' if os.getenv('LOW') else ''))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",polling=100)
    key = page.keyboard.press
    def click(q):
        page.locator(q).evaluate('e=>e.click()')
    def frame(dt=0):
        page.evaluate('(dt)=>drawNext(dt)',dt)
        assert not errors,errors
    def shot(label):
        print(label,page.locator('#modelTitle').inner_text(),page.locator('#modelSub').inner_text(),page.locator('#dispatchCount').text_content(),flush=True)
        if os.getenv('QA_DIR'):
            dest=Path(os.getenv('QA_DIR'))
            dest.mkdir(exist_ok=True,parents=True)
            page.screenshot(path=str(dest/(label+'.jpg')),quality=89)
    def hold(keys,seconds):
        for k in keys: page.keyboard.down(k)
        while seconds>1e-6:
            dt=min(.45,seconds)
            frame(dt)
            seconds-=dt
        for k in keys: page.keyboard.up(k)
    frame()

    key('o')
    click('[data-loc=pushback]')
    shot('rack-setup')
    assert float(page.locator('#num-tilt').input_value())==1.4
    click('#apply')
    assert not page.locator('#config').evaluate('e=>e.open')
    frame()
    assert '7500' in page.locator('#modelTitle').inner_text()
    key('F4')
    frame()
    shot('rack-cab')
    panel=page.locator('#pushReadout')
    print(panel.inner_text())
    assert panel.is_visible() and '09-1-C' in panel.inner_text()
    key('2')
    frame()
    shot('rack-orbit')
    key('4')
    frame()
    shot('rack-forks')
    key('F4')
    frame()
    assert not panel.is_visible()
    assert not errors,errors
    browser.close()
