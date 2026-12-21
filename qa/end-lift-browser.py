"""Exercise End lift through the offline application's visible controls.

Run from the project root after building. Install Playwright for Python with
Chromium, or set CHROMIUM to a compatible executable. SOFTWARE_GL=1 enables
SwiftShader. LOW=1 selects low graphics. Set QA_DIR for optional visual checks.
Only the frame clock is controlled. All movement uses keyboard commands.
"""
from pathlib import Path
import os
import re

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

    frame()
    key('o')
    click('[data-loc=endLift]')
    preset = locate('[data-loc=endLift]')
    assert preset.is_visible() and preset.get_attribute('aria-pressed') == 'true'
    assert locate('[data-truck="7500"]').get_attribute('aria-pressed') == 'true'
    assert 'D-05' in locate('#brief').inner_text()
    assert locate('#num-height').input_value() == '0.055'
    assert locate('#num-extension').input_value() == '0.577'
    assert locate('#num-mass').input_value() == '0'
    shot('end-lift-setup')
    click('#apply')
    frame()
    assert '7500' in locate('#modelTitle').inner_text()
    contact = locate('#parkContact')
    assert not locate('#parkCue').is_visible()
    assert not contact.is_visible()
    key('5')
    frame()
    assert locate('[data-cam=Blades]').get_attribute('aria-pressed') == 'true'
    print('End lift · D-05 · 7500 with extended, level forks', flush=True)
    shot('end-lift-start')

    def reading():
        if not contact.is_visible():
            return None
        assert 'D-05' in contact.inner_text()
        text = contact.locator('span').inner_text()
        values = re.search(r'(\d+) wheels? clear · (\d+) mm · Lift ([\d.]+) kN', text)
        assert values, text
        return int(values[1]), int(values[2]), float(values[3])

    def move(direction, stop):
        # A busy browser can finish only part of a frame's physics budget.
        # Use the displayed wheel state to decide when to release the key.
        page.keyboard.down('Shift')
        page.keyboard.down(direction)
        try:
            for _ in range(50):
                frame(.15)
                report = reading()
                if stop(report):
                    return report
            raise AssertionError((direction, report))
        finally:
            page.keyboard.up(direction)
            page.keyboard.up('Shift')

    move('ArrowUp', lambda r: r and r[0] >= 1 and r[1] >= 105 and r[2] > 0)
    print('Raised', contact.inner_text(), flush=True)
    shot('end-lift-raised')
    key('2')
    frame()
    shot('end-lift-orbit')
    key('5')
    frame()
    move('ArrowDown', lambda r: r is None and float(locate('#lift').inner_text().split()[0]) <= .06)
    frame(.2)
    assert not contact.is_visible()
    shot('end-lift-lowered')
    assert not errors, errors
    print('PASS · setup, raise D-05, wheel clearance and force, lower and release', flush=True)
    browser.close()
