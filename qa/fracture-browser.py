"""Exercise the single-blade fracture experiment through the offline application's visible controls.

Run from the project root after building. Install Playwright for Python with
Chromium, or set CHROMIUM to a compatible executable. SOFTWARE_GL=1 enables
SwiftShader. LOW=1 selects low graphics. Set QA_DIR for optional visual checks.
The probe reads canvas labels and controls the frame clock. All movement uses keyboard commands.
"""
from pathlib import Path
import os

from playwright.sync_api import sync_playwright


with sync_playwright() as pw:
    gl = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=gl)
    page = browser.new_page(viewport={'width': 1366, 'height': 820})
    page.set_default_timeout(90000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(exc.stack))
    page.on('console', lambda msg: errors.append(msg.text[:320]) if msg.type == 'error' else None)
    page.add_init_script("""
      // Read the Blades instrument via the canvas text it paints.
      window.labels=[]
      const draw=CanvasRenderingContext2D.prototype.fillText
      CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...rest) {
        if(this.canvas.isConnected)labels.push([String(text),x,y])
        return draw.call(this,text,x,y,...rest)
      }
      let frameQueue=[], ms=1000
      window.requestAnimationFrame=cb=>frameQueue.push(cb)
      window.drawNext=dt=>{
        ms+=dt*1000
        let batch=frameQueue.splice(0)
        for(let cb of batch)cb(ms)
        if(!document.querySelector('#error').hidden)throw Error(document.querySelector('#error').textContent)
      }
    """)
    url = Path(os.getenv('SIM_HTML', 'ReachLab.html')).resolve().as_uri()
    page.goto(url + ('#low' if os.getenv('LOW') else ''))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden", polling=100)
    key = page.keyboard.press
    locate = page.locator
    pictures = os.getenv('QA_DIR')

    def click(q):
        locate(q).evaluate('e=>e.click()')

    def frame(dt=0):
        page.evaluate('dt=>drawNext(dt)', dt)
        assert not errors, errors

    def shot(name):
        if pictures:
            folder = Path(pictures)
            folder.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=str(folder / (name + '.jpg')), quality=94)

    def labels():
        return page.evaluate('labels.splice(0)')

    def hold(direction, until, steps=36):
        page.keyboard.down('Shift')
        page.keyboard.down(direction)
        try:
            for _ in range(steps):
                labels()
                frame(.085)
                values = labels()
                if until(values):
                    return values
            raise AssertionError((direction, values[-40:]))
        finally:
            page.keyboard.up(direction)
            page.keyboard.up('Shift')

    frame()
    key('o')
    click('[data-loc=tip]')
    assert locate('#fractureTest').is_visible()
    click('#fractureTest')
    assert locate('#fractureTest').get_attribute('aria-pressed') == 'true'
    assert locate('#num-crackMM').input_value()=='1.8'
    assert locate('#num-mass').input_value()=='3200'
    assert locate('[data-side=right]').get_attribute('aria-pressed')=='true'
    assert locate('#brief').inner_text().find('crack')>=0
    shot('fracture-setup')
    click('#apply')
    labels()
    frame()
    assert locate('[data-cam=Blades]').get_attribute('aria-pressed')=='true'
    def condition():
        return locate('#tipR').inner_text()
    print('Starting right tip',condition(),flush=True)
    assert condition()=='Cracked'
    shot('fracture-start')
    hold('ArrowUp',lambda entries:float(locate('#lift').inner_text().split()[0])>=.184)
    shot('fracture-loaded')
    hold('ArrowUp',lambda entries:condition()=='Broken')
    print('Break at',locate('#lift').inner_text(),flush=True)
    assert locate('#tipL').inner_text()!='Broken'
    shot('fracture-split')
    for i in range(10):
        frame(.1)
    assert condition()=='Broken'
    shot('fracture-landed')
    key('F8')
    frame(.1)
    assert condition()=='Broken'
    shot('fracture-recovery')
    key('Backspace')
    frame(.1)
    assert condition()=='Cracked'
    key('o')
    click('#yieldTest')
    assert locate('#num-crackMM').input_value()=='0'
    click('#apply')
    frame()
    assert condition() not in ('Cracked','Broken')
    assert not errors,errors
    print('PASS · crack, break, recovery, restart and intact control',flush=True)
    browser.close()
