"""Exercise the offline simulator's dialogs with Chromium mobile touch input.

Run python qa/touch-dialogs.py after building. Install Playwright for Python
and Chromium. Set CHROMIUM or REACHLAB to override the executable or HTML.
"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BUILD = Path(os.getenv('REACHLAB', ROOT / 'ReachLab.html')).resolve()


def check_layout(page, selector):
    dialog = page.locator(selector)
    assert dialog.is_visible(), selector
    failures = dialog.evaluate("""d => {
        const issues = [], box = d.getBoundingClientRect()
        if (box.left < -1 || box.top < -1 || box.right > innerWidth+1 || box.bottom > innerHeight+1)
            issues.push('outside viewport')
        if (d.scrollHeight > d.clientHeight+1) issues.push('clipped vertically')
        for (const el of [d, ...d.querySelectorAll(':scope > .dtitle, :scope > .body, :scope > .buttons')])
            if (el.scrollWidth > el.clientWidth+1) issues.push('overflow in '+(el.className || el.id))
        for (const b of d.querySelectorAll('button')) {
            if (!b.getClientRects().length) continue
            if (b.offsetHeight < 36 || b.offsetWidth < 36 ||
                b.scrollWidth > b.clientWidth+2 || b.scrollHeight > b.clientHeight+2)
                issues.push(b.id || b.textContent.trim())
        }
        return issues
    }""")
    assert not failures, (page.viewport_size, selector, failures)


def swipe_setup(page, cdp):
    # Start on the sheet's inner padding so this remains a scroll gesture
    # even if a range control or number field moves into view.
    box = page.locator('#config .body').bounding_box()
    for step in range(7):
        point = dict(x=box['x'] + 6, y=box['y'] + box['height'] * (.85 - .09 * step))
        cdp.send('Input.dispatchTouchEvent',
                 dict(type='touchMove' if step else 'touchStart', touchPoints=[point]))
        page.wait_for_timeout(25)
    page.wait_for_timeout(100)  # Stop the finger before lifting to avoid inertia.
    cdp.send('Input.dispatchTouchEvent', dict(type='touchEnd', touchPoints=[]))
    page.wait_for_function("document.querySelector('#config .body').scrollTop > 0", polling=50)


def exercise(page, cdp):
    el = page.locator

    def tap(selector):
        el(selector).tap()

    assert el('body.rlTouch').count() == 1
    tap('#touchTruck')
    check_layout(page, '#config')
    tap('#scenes [data-loc="order"]')
    assert el('#truckChoice [data-truck="5500"]').get_attribute('aria-pressed') == 'true'
    tap('#scenes [data-loc="trailer"]')
    assert el('#truckChoice [data-truck="4250"]').get_attribute('aria-pressed') == 'true'
    assert el('#saltManifest').is_visible()
    check_layout(page, '#config')
    tap('#truckChoice [data-truck="7500"]')
    tap('#scenes [data-loc="open"]')
    assert el('#scenes [data-loc="open"]').get_attribute('aria-pressed') == 'true'
    swipe_setup(page, cdp)
    tap('#cargoCards [data-kind="crate"]')
    tap('#loads [data-kg="1100"]')
    assert el('#num-mass').input_value() == '1100'
    check_layout(page, '#config')
    tap('#apply')
    assert el('#config').is_hidden(), el('#configNote').text_content()
    assert '7500' in el('#modelTitle').text_content()

    tap('#touchMore')
    tap('#touchMenu [data-click="help"]')
    for chapter in ('handling', 'readings', 'soundPage', 'model', 'controls'):
        tap(f'#chapters [data-page="{chapter}"]')
        assert el('#' + chapter).is_visible()
        check_layout(page, '#manual')
    assert el('#touchHelp').is_visible()
    tap('#supportDevelopment')
    tap('#showSupportUrl')
    assert el('#supportUrl').is_visible()
    check_layout(page, '#supportDialog')
    tap('#closeSupport')
    tap('#manual .dtitle .exit')

    tap('#touchMore')
    tap('#touchClock')
    tap('#compare [data-tps="240"]')
    assert el('#compare [data-tps="240"]').get_attribute('aria-pressed') == 'true'
    check_layout(page, '#compare')
    tap('#compare .dtitle .exit')

    page.keyboard.press('F9')  # Optional USB settings via a connected keyboard.
    check_layout(page, '#usbDialog')
    tap('#usbDialog .dtitle .exit')
    assert not el('dialog[open]').count()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    errors = []
    page = browser.new_page(viewport=dict(width=360, height=780), offline=True,
                            is_mobile=True, has_touch=True, user_agent=pw.devices['Pixel 5']['user_agent'])
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.set_default_timeout(120000)
    # Show the first frame. The driving loop needn't compete with layout checks.
    page.add_init_script("""
        const frames = []
        window.requestAnimationFrame = cb => frames.push(cb)
        window.drawOnce = () => frames.splice(0).forEach(cb => cb(performance.now()))
    """)
    page.goto(BUILD.as_uri() + '#low')
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden", polling=100)
    page.evaluate('document.fonts.ready')
    page.evaluate('drawOnce()')
    assert page.locator('#error').is_hidden(), page.locator('#error').text_content()
    assert page.locator('#boot').is_hidden()
    page.set_default_timeout(15000)
    cdp = page.context.new_cdp_session(page)
    for width, height in [(360, 780), (844, 390), (320, 568)]:
        page.set_viewport_size(dict(width=width, height=height))
        exercise(page, cdp)
        assert not errors, errors
        assert page.locator('#error').is_hidden(), page.locator('#error').text_content()
        print(f'{width} x {height} mobile dialogs passed')
    browser.close()
