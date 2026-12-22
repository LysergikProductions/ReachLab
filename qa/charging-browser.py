"""Exercise charging through the offline application's visible controls.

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
    page = browser.new_page(viewport={'width': 1152, 'height': 720})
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

    def hold(keys, seconds, stop=None):
        for k in keys:
            page.keyboard.down(k)
        while seconds > 1e-6:
            dt = min(.45, seconds)
            frame(dt)
            seconds -= dt
            if stop and stop():
                break
        for k in keys:
            page.keyboard.up(k)
        if stop:
            assert stop(), locate('#parkCue').text_content()

    def roster():
        key('F2')
        frame()
        assert locate('#roster').is_visible()
        assert locate('#unitRows > div').count() == 5

    def soc():
        return float(first.locator('.unitSOC').text_content().rstrip('%'))

    def standby():
        assert '05' in locate('#freeBays').text_content()
        assert 'standby' in locate('#freeBays').text_content().lower()
        assert 'In cab' in station.text_content()
        assert locate('.unitCharger[data-connected]').count() == 4

    frame()
    key('o')
    click('[data-truck="4250"]')
    click('[data-loc=charging]')
    click('#apply')
    frame()
    assert '4250' in locate('#modelTitle').inner_text()
    cue = locate('#parkCue')
    assert cue.is_visible() and 'Bay 05' in cue.text_content()
    first = locate('#unitRows > div').first
    station = first.locator('.unitCharger')
    roster()
    standby()
    assert 36.9 < soc() <= 37
    shot('charging-ready')
    key('F2')

    # Follow the parking cue instead of assuming that a slow browser
    # finishes every physics tick in a requested animation frame.
    hold(['Shift', 's'], 25, lambda: cue.get_attribute('data-ready') is not None)
    hold(['Space'], 4, lambda: 'Tab' in cue.text_content())
    roster()
    standby()
    key('F2')
    print('Bay 05 remains on standby while occupied by a driver', flush=True)
    key('Tab')
    frame()
    assert locate('#walkKeys').is_visible()
    assert locate('#boardId').text_content().startswith('D-01')
    assert 'Charging' in locate('#boardCharge').text_content()
    roster()
    assert locate('.unitCharger[data-connected]').count() == 5
    assert 'All connected' in locate('#freeBays').text_content()
    assert 'Bay 05' in station.text_content() and 'Charging' in station.text_content()
    assert re.search(r'[1-9][0-9]* A .*left', station.text_content())
    before = soc()
    hold([], 4)
    after = soc()
    assert before < after < before + .04, (before, after)
    print('On foot', before, '→', after, station.inner_text(), flush=True)
    shot('charging-fleet')
    key('p')
    frame()
    paused = locate('#boardCharge').text_content()
    hold([], 3)
    assert paused == locate('#boardCharge').text_content() and after == soc()
    key('p')
    frame()
    key('F2')

    if pictures:
        # Face the actual cabinet from the rear step, then look down
        # the left flank at the paired leads. The player stays in reach.
        key('u')
        hold(['ArrowLeft'], .85)
        shot('charging-cabinet')
        hold(['d'], .9)
        frame(.4)
        hold(['ArrowLeft'], 1.4)
        hold(['ArrowDown'], .31)
        shot('charging-connector')
        hold(['d'], .8)
        frame(.4)
        key('u')
        frame()
        assert locate('#boardId').text_content().startswith('D-01')

    key('Tab')
    frame()
    assert 'D-01' in locate('#modelSub').text_content()
    assert locate('[data-cam=Cab]').get_attribute('aria-pressed') == 'true'
    roster()
    standby()
    assert soc() >= after
    shot('charging-disconnected')
    key('F2')
    hold(['Shift', 'w'], 12, lambda: cue.get_attribute('data-ready') is None)
    assert float(locate('#speed').text_content()) > 0
    assert not errors, errors
    print('PASS · standby, park, charge, pause, disconnect, drive away', flush=True)
    browser.close()
