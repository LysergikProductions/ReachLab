"""Test the 7500's camera using the actual offline file and normal operator controls.

Run after npm run build with Playwright for Python. CHROMIUM overrides the
browser executable. Optional SOFTWARE_GL=1, LOW=1 and QA_DIR work as in
dock-browser.py. To test a distribution copy, set SIM_HTML to its file path.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from launch import start_run


def audit(engine):
    args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = engine.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=args)
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, has_touch=True)
    page.set_default_timeout(150000 if os.getenv('SOFTWARE_GL') else 30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:400])
            if m.type == 'error' or 'feedback loop' in m.text.lower() else None)
    path = Path(os.getenv('SIM_HTML', 'ReachLab.html')).resolve()
    page.goto(path.as_uri() + ('#low' if os.getenv('LOW') else ''))
    start_run(page)
    key = page.keyboard.press
    tap = page.touchscreen.tap
    click = lambda selector: page.locator(selector).evaluate('e => e.click()')
    button = page.locator('#monitor')

    def check(mode, name, save=False):
        # Wait for a draw even if the desired state was also the previous state.
        page.evaluate('() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1))))')
        assert not errors, errors
        error = page.locator('#error').text_content()
        assert not error, error
        got = button.get_attribute('data-mode')
        assert got == mode, (name, got, mode, button.get_attribute('title'))
        if save and os.getenv('QA_DIR'):
            out = Path(os.environ['QA_DIR'])
            out.mkdir(parents=True, exist_ok=True)
            page.screenshot(path=str(out / (name + '.png')))
        print(name, mode, flush=True)

    def start(truck, height):
        key('o')
        click('[data-truck="' + truck + '"]')
        page.locator('#slide-height').evaluate(
            "(e, h) => { e.value = h; e.dispatchEvent(new Event('input', {bubbles:true})) }", height)
        click('#apply')
        if page.locator('#config').evaluate('e => e.open'):
            click('#apply')
        assert truck in page.locator('#modelTitle').text_content()
        key('p')
        assert page.evaluate("document.body.classList.contains('paused')")

    def inspect():
        key('6')
        click('[data-detail="7"]')
        key('u')  # Clean 1280×800 framing centres the LCD at (640, 388).

    def leave_inspection():
        key('u')
        key('Escape')
        key('1')

    def run_until(control, condition):
        # Press and release while paused so all state changes come from physics.
        page.keyboard.down(control)
        key('p')
        try:
            page.wait_for_function("() => !document.querySelector('#error').hidden || (" + condition + ")")
        finally:
            key('p')
            page.keyboard.up(control)

    key('p')
    check('preview', 'dock-start')
    start('7500', 0.17)
    check('preview', 'cab-preview', True)
    assert page.locator('#forkPreviewLimit').input_value() == '3'
    # Look up at the overhead LCD from the downward-facing travel view.
    page.mouse.move(750, 460)
    page.mouse.down()
    page.mouse.move(750, 385)
    page.mouse.up()
    check('preview', 'cab-lcd', True)
    tap(515, 229)
    check('full', 'cab-touch', True)
    page.mouse.click(489, 243)
    check('preview', 'cab-mouse')
    key('Home')
    key('k')
    check('full', 'cab-key')
    click('#monitor')
    check('preview', 'cab-button')

    inspect()
    check('preview', 'inspect-preview', True)
    tap(471, 345)
    check('preview', 'readouts-ignore-tap')
    tap(803, 307)
    check('full', 'inspect-touch', True)
    tap(472, 399)
    check('preview', 'inspect-collapse')
    key('k')
    check('full', 'inspect-key')

    for control, direction in [('w', 'F'), ('s', 'R')]:
        run_until(control, "document.querySelector('#monitor').dataset.mode === 'data' && "
                  "+document.querySelector('#speed').textContent >= 3")
        check('data', 'driving-' + direction, True)
        assert page.locator('#direction').text_content() == direction
        key('k')
        tap(803, 307)
        check('data', 'video-locked-' + direction)
        run_until('Space', "+document.querySelector('#speed').textContent === 0")
        check('preview', 'stopped-' + direction)
    leave_inspection()

    start('7500', 2.06)
    inspect()
    check('preview', 'free-lift')
    run_until('ArrowUp', "document.querySelector('#monitor').dataset.mode === 'forced'")
    check('forced', 'mast-handoff', True)
    key('k')
    tap(803, 307)
    check('forced', 'mast-locked')
    run_until('ArrowDown', "document.querySelector('#monitor').dataset.mode === 'preview'")
    check('preview', 'mast-lowered')
    leave_inspection()

    start('7500', 2.6)
    check('forced', 'raised-start')
    click('#fovButton')
    page.locator('#separateForkMonitorQuick').check()
    check('separate', 'dual-raised')
    assert page.locator('#separateForkMonitor').is_checked()
    assert page.locator('#forkPreviewLimit').is_disabled()
    page.locator('#separateForkMonitorQuick').uncheck()
    check('forced', 'single-raised')
    click('#fovButton')

    start('7500', .17)
    key('o')
    click('#separateForkMonitor')
    click('#apply')
    if page.locator('#config').evaluate('e => e.open'):
        click('#apply')
    key('p')
    check('separate', 'dual', True)
    first = button.get_attribute('title')
    key('k')
    check('separate', 'dual-large', True)
    assert button.get_attribute('title') != first
    key('k')
    assert button.get_attribute('aria-pressed') == 'false'
    key('k')
    check('separate', 'dual-restored')
    assert button.get_attribute('title') == first
    start('4250', .17)
    check('separate', 'dock-return', True)
    click('#fovButton')
    assert page.locator('#separateForkMonitorQuick').is_checked()
    click('#fovButton')
    key('k')
    check('separate', 'dock-large')
    assert button.get_attribute('title') != first
    assert not errors, errors
    browser.close()
    print('PASS', flush=True)


if __name__ == '__main__':
    with sync_playwright() as engine:
        audit(engine)
