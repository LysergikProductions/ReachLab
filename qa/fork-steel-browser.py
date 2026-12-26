"""Check the bare fork material offline on all trucks. QA_DIR saves optional frames."""
import os
from pathlib import Path
import re

from playwright.sync_api import sync_playwright


def check(browser, model, touch, low):
    size = dict(width=844, height=390) if touch else dict(width=1776, height=900)
    page = browser.new_page(viewport=size, screen=size, offline=True, has_touch=touch,
                            is_mobile=touch, device_scale_factor=1 if touch else .75)
    page.set_default_timeout(180000)
    errors = []

    def console(message):
        if message.type == 'error' or re.search(
                r'shader error|failed to compile|gl_invalid|invalid_program|context lost|invalid_operation',
                message.text, re.I):
            errors.append(message.text[:500])

    page.on('console', console)
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: errors.append(r.url[:120]) if r.url.startswith(('https:', 'http:')) else None)
    page.add_init_script("""
        let queue = [], ms = 1000
        performance.now = () => ms
        Object.defineProperty(KeyboardEvent.prototype, 'timeStamp', { get: () => ms })
        requestAnimationFrame = cb => queue.push(cb)
        window.next = dt => {
          ms += dt
          for (const cb of queue.splice(0)) cb(ms)
          const error = document.getElementById('error')
          if (!error.hidden) throw Error(error.textContent)
        }
    """)

    def click(selector):
        page.locator(selector).evaluate('e => e.click()')

    def shot(label, stress=False):
        page.evaluate('next(160)')
        assert page.locator('#cameras [data-cam=Blades].active').count()
        assert page.locator('#seeLoad').is_disabled()
        assert page.locator('#strainPanel').evaluate('e => !e.hidden') == stress
        if stress:
            for side in ('Left', 'Right'):
                assert re.match(r'[1-9]\d* MPa', page.locator(f'#strainBlade{side}Peak').text_content())
            assert page.locator('#strainShanks').evaluate('e => e.hidden') == (model == '5500')
        path = None
        if os.getenv('QA_DIR'):
            path = Path(os.environ['QA_DIR']) / f'{model}-{label}.png'
        image = page.screenshot(path=path)
        assert not errors, errors
        return image

    page.goto(Path('ReachLab.html').resolve().as_uri() + ('#touch' if touch else '#low' if low else ''))
    page.wait_for_function("document.querySelector('#quickStart[open]')", polling=100)
    click(f'[data-start-truck="{model}"]')
    click('#startNoLoad')
    click('#startRun')
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden", polling=100)
    page.evaluate('next(0)')
    if touch:
        assert page.locator('body.rlTouch').count()
        click('#touchCamera')
        click('#touchViews [data-view=Blades]')
    else:
        page.keyboard.press('5')
    page.evaluate('next(210)')
    if not touch:
        page.keyboard.press('p')
    shot('initial')
    for enabled in (True, False):
        if touch:
            click('#touchCamera')
            click('#touchMenu [data-click=strainToggle]')
        else:
            page.keyboard.press('r')
        restored = shot('stress' if enabled else 'restored', enabled)
    x, y = size['width'] * .55, size['height'] * .46
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x - 98, y + 88, steps=5)
    page.mouse.up()
    assert shot('angle') != restored
    page.close()
    print(model, 'passed', flush=True)


with sync_playwright() as pw:
    args = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=args)
    for truck in ('4250', '7500', '5500'):
        check(browser, truck, bool(os.getenv('TOUCH')), bool(os.getenv('LOW')))
    browser.close()
