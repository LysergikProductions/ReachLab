"""Exercise Quick Start, saved coasting and Setup → Defaults in the built game."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

game = Path(os.environ.get('SIM_HTML', 'ReachLab.html')).resolve().as_uri()


def check(browser, truck, saved=None):
    context = browser.new_context(offline=True)
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    # Hold the render loop so the test can read the live truck before it moves.
    page.add_init_script('window.requestAnimationFrame = () => 0')
    page.goto(game)

    def click(selector):
        page.locator(selector).evaluate('e => e.click()')

    def active(group, key):
        return page.locator(f'#{group} [aria-pressed=true]').get_attribute('data-' + key)

    def inspect(custom=False, coast='medium'):
        assert page.locator('#cameras').get_attribute('data-cab-model') == truck
        click('#setup')
        assert page.locator('#config').is_visible()
        assert active('truckChoice', 'truck') == truck
        assert page.locator('#liquidMotion').is_checked() == (not custom)
        assert page.locator('#setupAccelerationRow').is_visible()
        assert active('acceleration', 'acceleration') == ('hard' if custom and truck != '5500' else 'medium')
        assert page.locator('#acceleration [data-acceleration=hard]').is_disabled() == (truck == '5500')
        assert active('coast', 'coast') == active('liveCoast', 'coast') == coast
        assert active('deadman', 'mode') == ('immediate' if custom else 'standard')
        for control in ['num', 'slide']:
            assert float(page.locator(f'#{control}-deadmanDelay').input_value()) == (9 if custom else 25)
        assert not errors, errors

    try:
        if saved:
            page.evaluate("v => localStorage.setItem('reachlab.coast', v)", saved)
        click(f'[data-start-truck="{truck}"]')
        click('#startRun')
        page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",
                               polling=100, timeout=90000)
        assert page.locator('#error').is_hidden(), page.locator('#error').text_content()
        inspect(coast='long' if saved == 'long' else 'medium')
        if saved:
            return
        click('#liquidMotion')
        click('#acceleration [data-acceleration=hard]')
        click('#coast [data-coast=long]')
        click('#deadman [data-mode=immediate]')
        page.locator('#num-deadmanDelay').evaluate("""e => {
            e.value = '9'
            e.dispatchEvent(new Event('input'))
            e.dispatchEvent(new Event('change'))
        }""")
        click('#apply')
        inspect(custom=True, coast='long')
        click('#defaults')
        click('#apply')
        inspect()
        assert page.evaluate("localStorage.getItem('reachlab.coast')") == 'medium'
    finally:
        context.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
                                     args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
        for model in ['7500', '4250', '5500']:
            check(browser, model)
            print(model, 'launch and reset passed', flush=True)
        check(browser, '4250', 'long')
        check(browser, '5500', 'invalid')
        print('Saved and invalid coast preferences passed')
        browser.close()
