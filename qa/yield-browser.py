"""Exercise the one-blade yield test through the offline application's visible controls.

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
    assert locate('#yieldTest').is_visible()
    click('#yieldTest')
    assert locate('#yieldTest').get_attribute('aria-pressed') == 'true'
    assert locate('#num-mass').input_value() == '3200'
    assert locate('[data-side=right]').get_attribute('aria-pressed') == 'true'
    assert locate('[data-truck="4250"]').get_attribute('aria-pressed') == 'true'
    shot('yield-setup')
    click('#apply')
    labels()
    frame()
    assert locate('[data-cam=Blades]').get_attribute('aria-pressed') == 'true'
    print('4250 tip test, 3,200 kg on the right tip',flush=True)
    shot('yield-start')
    def height():
        return float(locate('#lift').inner_text().split()[0])
    readings=hold('ArrowUp',lambda entries:height()>=.235)
    print('At height',height(),readings[-25:],flush=True)
    assert any('Permanent set' in item[0] for item in readings),readings[-50:]
    shot('yield-lifted')
    hold('ArrowDown',lambda entries:height()<=.10)
    for i in range(10):
        labels()
        frame(.1)
    readings=labels()
    print('Released',readings[-25:],flush=True)
    assert any(item[0]=='Set' for item in readings)
    assert any(item[0]=='Elastic' for item in readings)
    shot('yield-released')
    labels()
    key('F8')
    frame(.1)
    assert any(item[0]=='Set' for item in labels())
    labels()
    key('Backspace')
    frame(.1)
    assert not any(item[0]=='Set' for item in labels())
    assert locate('[data-cam=Blades]').get_attribute('aria-pressed') == 'true'
    assert not errors, errors
    print('PASS · one blade yielded, unloaded, retained set after recovery, straight after restart',flush=True)
    browser.close()
