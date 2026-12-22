"""Check the Dockstocker display and steering speed cap in the offline build.

After npm run build, use Python Playwright with Chromium. Set CHROMIUM for a
system browser, LOW=1 for low graphics, SOFTWARE_GL=1 to allow SwiftShader,
QA_DIR for screenshots, and SIM_HTML to test a distribution copy.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def audit(engine):
    software = bool(os.getenv('SOFTWARE_GL'))
    browser = engine.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if software else [])
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, has_touch=True)
    page.set_default_timeout(180000 if software else 30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:400])
            if m.type == 'error' or 'feedback loop' in m.text.lower() else None)
    path = Path(os.getenv('SIM_HTML', 'ReachLab.html')).resolve()
    page.goto(path.as_uri() + ('#low' if os.getenv('LOW') else ''))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden")

    key = page.keyboard.press
    tap = page.touchscreen.tap
    click = lambda selector: page.locator(selector).evaluate('e => e.click()')
    read = lambda field: page.locator('#' + field).text_content()
    monitor = page.locator('#monitor')
    mode = "document.querySelector('#monitor').dataset.mode"
    speed = "+document.querySelector('#speed').textContent"
    limit = "+document.querySelector('#limit').textContent"
    steer = "parseFloat(document.querySelector('#steer').textContent)"

    def check(expected, name, save=False):
        page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))')
        assert not errors, errors
        assert not read('error'), read('error')
        actual = monitor.get_attribute('data-mode')
        assert actual == expected, (name, actual, expected, monitor.get_attribute('title'))
        if save and os.getenv('QA_DIR'):
            folder = Path(os.environ['QA_DIR'])
            folder.mkdir(exist_ok=True, parents=True)
            page.screenshot(path=str(folder / (name + '.png')))
        print(name, actual, 'ground', read('speed'), 'drive', read('wheelSpeed'),
              'steer', read('steer'), 'cap', read('limit'), 'lift', read('lift'), flush=True)

    def start(model, height):
        key('o')
        click('[data-truck="' + model + '"]')
        page.locator('#slide-height').evaluate(
            "(e, h) => { e.value = h; e.dispatchEvent(new Event('input', {bubbles:true})) }", height)
        click('#apply')
        if page.locator('#config').evaluate('e => e.open'):
            click('#apply')
        assert model in read('modelTitle')
        key('p')
        assert page.evaluate("document.body.classList.contains('paused')")

    def run_until(control, condition):
        # Use real simulation motion and the readings visible to an operator.
        page.keyboard.down(control)
        key('p')
        try:
            page.wait_for_function("() => !document.querySelector('#error').hidden || (" + condition + ")")
        finally:
            key('p')
            page.keyboard.up(control)

    def inspect():
        key('6')
        click('[data-detail="9"]')
        assert page.locator('[data-detail="9"]').get_attribute('aria-pressed') == 'true'
        key('u')

    def leave_inspection():
        key('u')
        key('Escape')
        key('1')

    start('4250', .17)
    assert '4250' in read('modelTitle')
    check('preview', 'dock-cab', True)
    assert read('limit') == '12.9'
    assert page.locator('#forkPreviewLimit').input_value() == '3'
    key('k')
    check('full', 'dock-cab-large', True)
    click('#monitor')
    check('preview', 'dock-cab-restore')
    tap(295, 301)
    check('full', 'dock-cab-tap')
    tap(244, 318)
    check('preview', 'dock-cab-tap-collapse')
    inspect()
    check('preview', 'dock-preview', True)
    # The 1280 × 800 clean inspection frame centres the active glass.
    tap(512, 352)
    check('preview', 'dock-instruments')
    tap(775, 330)
    check('full', 'dock-touch', True)
    tap(554, 402)
    check('preview', 'dock-touch-restore')
    key('k')
    check('full', 'dock-key')

    for control, direction in [('w','F'),('s','R')]:
        run_until(control, f"{mode} === 'data' && {speed} >= 3")
        check('data', 'dock-driving-' + direction, True)
        assert read('direction') == direction
        key('k')
        tap(775, 330)
        check('data', 'dock-locked-' + direction)
        run_until('Space', f'{speed} === 0')
        check('preview', 'dock-stopped-' + direction)

    # The low-height straight cap returns after centring the rear tyres.
    run_until('d', f'{steer} > 86 && {limit} === 4')
    check('preview', 'dock-lock', True)
    assert read('limit') == '4.0'
    run_until('f', f'{steer} === 0 && {limit} === 12.9')
    check('preview', 'dock-centred')
    assert read('limit') == '12.9'
    leave_inspection()

    # The 4250 free clearance is lower than its 1.395 m rail transfer.
    start('4250', 1.37)
    inspect()
    check('preview', 'dock-before-changeover')
    run_until('ArrowUp', f"{mode} === 'forced'")
    check('forced', 'dock-changeover', True)
    key('k')
    tap(775, 330)
    check('forced', 'dock-override-ignored')
    run_until('ArrowDown', f"{mode} === 'preview'")
    check('preview', 'dock-lowered')
    leave_inspection()

    # Same starting height, different active rail stage on the two trucks.
    start('7500', 1.65)
    check('preview', 'reach-below-changeover')
    start('4250', 1.65)
    check('forced', 'dock-above-changeover')
    click('#fovButton')
    separate = page.locator('#separateForkMonitorQuick')
    assert separate.is_visible()
    separate.check()
    check('separate', 'dock-dual')
    assert page.locator('#separateForkMonitor').is_checked()
    assert page.locator('#forkPreviewLimit').is_disabled()
    click('#fovButton')
    check('separate', 'dock-dual-normal', True)
    initial = monitor.get_attribute('title')
    key('k')
    check('separate', 'dock-dual-large', True)
    assert monitor.get_attribute('title') != initial
    key('k')
    assert monitor.get_attribute('aria-pressed') == 'false'
    key('k')
    assert monitor.get_attribute('title') == initial
    click('#fovButton')
    separate.uncheck()
    click('#fovButton')
    check('forced', 'dock-single-again')
    start('4250', .17)
    check('preview', 'dock-reset')
    browser.close()
    print('PASS', flush=True)


if __name__ == '__main__':
    with sync_playwright() as engine:
        audit(engine)
