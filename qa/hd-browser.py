"""Offline lighting and preset checks for the private build.

Run after npm run build with Python Playwright and Chromium installed.
CHROMIUM and REACHLAB can override the executable and standalone file.
This checks WebGL and UI state, not frame rate on the player's hardware.
"""
import os
import re
from pathlib import Path
from playwright.sync_api import sync_playwright


def check(browser):
    page = browser.new_page(viewport=dict(width=1280, height=720), offline=True)
    page.set_default_timeout(285000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:480]) if m.type == 'error' or
            re.search(r'GL_INVALID|shader error|failed to compile|context lost', m.text, re.I) else None)
    build = Path(os.getenv('REACHLAB', Path(__file__).resolve().parents[1]/'ReachLab.html'))
    page.goto(build.resolve().as_uri())

    def click(selector):
        page.locator(selector).evaluate('el=>el.click()')

    def verify(quality, truck):
        page.wait_for_function("document.querySelector('#boot').hidden || !document.querySelector('#error').hidden", polling=100)
        if not page.evaluate("document.body.classList.contains('paused')"):
            click('#pause')
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        result = page.evaluate("""()=>[
          document.querySelector('#error').textContent,
          document.querySelector('#scene').getContext('webgl2').getError(),
          document.querySelector('#lampPanel').hidden,
          document.querySelector('#workLamp').hidden
        ]""")
        assert result == ['', 0, quality!='hd', quality!='hd' or truck!=4250], (result, errors)
        if quality=='hd':
            assert page.locator('#hdScale').text_content()=='HD 100%'
            assert page.locator('#scene').evaluate('c=>c.width===innerWidth && c.height===innerHeight')
        assert not errors, errors
        print(truck, quality, 'OK', flush=True)

    click('[data-start-truck="7500"]')
    assert page.locator('#startstandard').is_checked()
    assert page.locator('#startPixels').input_value()=='native'
    click('#startRun')
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden")
    verify('standard', 7500)
    # Changing back to HD can re-use a cached program with a new uniform table.
    for quality, truck in [('hd',7500), ('hd',5500), ('low',4250), ('standard',4250), ('hd',4250)]:
        click('#setup')
        click(f'[data-truck="{truck}"]')
        click('#'+quality)
        if truck==4250 and quality=='hd':
            click('#scenes [data-loc="dock"]')
            page.select_option('#bayDoor','7')
        click('#apply')
        if page.locator('#config').is_visible():
            click('#apply')
        verify(quality, truck)

    page.keyboard.press('F7')
    page.keyboard.press('Backslash')
    page.keyboard.press('BracketRight')
    verify('hd', 4250)
    assert page.locator('#workLamp').get_attribute('aria-pressed')=='true'
    page.keyboard.press('F6')
    assert '240 TPS' in page.locator('#rateExplain').text_content()
    click('#dockRoute')
    click('#runVisual')
    page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
    assert page.locator('#replayShade').is_visible()
    page.keyboard.press('Escape')
    assert page.locator('#compare').is_visible()
    click('#compare .buttons .exit')
    assert page.evaluate("document.body.classList.contains('paused')")
    verify('hd', 4250)
    assert page.locator('#workLamp').get_attribute('aria-pressed')=='true'
    click('#dispatchButton')
    for door, power, angle in [(7,'false','+1°'),(9,'true','0°')]:
        click(f'#dispatchDocks [data-door="{door}"]')
        assert page.locator('#dockPower').get_attribute('aria-pressed')==power
        assert page.locator('#dockAngle').text_content()==angle
    print('Independent lamps and replay restoration OK')


if __name__=='__main__':
    with sync_playwright() as p:
        chromium = p.chromium.launch(executable_path=os.getenv('CHROMIUM'), headless=True,
                                     args=['--enable-unsafe-swiftshader'])
        try:
            check(chromium)
        finally:
            chromium.close()
