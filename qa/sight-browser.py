"""Capture the actual high-lift view, including the HUD.

Run after npm run build. QA_DIR selects the screenshot folder. Set CHROMIUM
to use a system browser. SOFTWARE_GL=1 and LOW=1 enable the software and
lower detail options used on a machine without a GPU.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright


def audit(engine):
    args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = engine.chromium.launch(headless=True, executable_path=os.getenv('CHROMIUM'), args=args)
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.set_default_timeout(180000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('console', lambda message: errors.append(message.text[:200]) if message.type == 'error' else None)
    out = Path(os.getenv('QA_DIR', 'sight-frames'))
    out.mkdir(exist_ok=True, parents=True)
    page.goto(Path(os.getenv('SIM_HTML', 'ReachLab.html')).resolve().as_uri() + ('#low' if os.getenv('LOW') else ''))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden")

    def click(selector):
        page.locator(selector).evaluate('e => e.click()')

    def field(name, value):
        page.locator('#slide-'+name).evaluate(
            "(e, n) => { e.value = n; e.dispatchEvent(new Event('input', {bubbles:true})) }", value)

    key = page.keyboard.press
    key('p')
    for truck, height in [('4250', 4.775), ('7500', 7.645)]:
        for mass in (0, 1100):
            key('o')
            click('[data-truck="'+truck+'"]')
            field('mass', mass)
            field('height', height)
            click('#apply')
            if page.locator('#config').evaluate('e => e.open'):
                click('#apply')
            key('p')
            # Let the camera settle using the same per-frame stall cap as CabSight.
            page.evaluate("""() => new Promise(resolve => {
                let elapsed=0, prev=null
                function tick(t) {
                    if (prev) elapsed+=Math.min((t-prev)/1000, 1/15)
                    prev=t
                    if (elapsed>2.35) resolve()
                    else requestAnimationFrame(tick)
                }
                requestAnimationFrame(tick)
            })""")
            page.screenshot(path=str(out / f'{truck}-{mass}.png'))
            assert not errors, errors
            assert page.locator('#error').is_hidden()
            assert page.locator('#monitor').get_attribute('data-mode') == 'forced'
            click('#fovButton')
            status = page.locator('#sightStatus').text_content()
            print(truck, mass, status, flush=True)
            assert ('Pallet edge' if mass else 'Fork tips') in status, status
            click('#fovButton')
    browser.close()
    print('PASS', flush=True)


if __name__ == '__main__':
    with sync_playwright() as engine:
        audit(engine)
