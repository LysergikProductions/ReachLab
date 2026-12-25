"""Exercise fresh launches of the offline game with desktop and touch controls.

Run python qa/quick-start.py after building. Requires Playwright and Chromium.
Set CHROMIUM or REACHLAB for a custom executable or build. PREVIEWS saves views.
"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
BUILD = Path(os.getenv('REACHLAB', ROOT / 'ReachLab.html')).resolve()
CAPACITY = {'7500': 2041, '4250': 1814, '5500': 1361}


def check_layout(page, stage):
    issues = page.locator('#quickStart').evaluate("""dialog => {
        const errors = []
        const r = dialog.getBoundingClientRect()
        if (r.left < -1 || r.top < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1)
            errors.push('outside viewport')
        if (dialog.scrollWidth > dialog.clientWidth+1) errors.push('horizontal overflow')
        if (dialog.scrollHeight > dialog.clientHeight+1) errors.push('vertical overflow')
        for (const b of dialog.querySelectorAll('button')) {
            if (!b.getClientRects().length) continue
            if (b.offsetHeight < 36 || b.offsetWidth < 36 ||
                b.scrollWidth > b.clientWidth+2 || b.scrollHeight > b.clientHeight+2)
                errors.push(b.id || b.innerText)
        }
        return errors
    }""")
    assert not issues, (stage, page.viewport_size, issues)
    if os.getenv('PREVIEWS'):
        size = page.viewport_size
        out = Path(os.environ['PREVIEWS'])
        out.mkdir(exist_ok=True, parents=True)
        page.screenshot(path=out / f"{stage}-{size['width']}x{size['height']}.png", scale='css')


def exercise(browser, mobile=None):
    options = dict(is_mobile=True, has_touch=True, user_agent=mobile['user_agent']) if mobile else {}
    sizes = [(390, 844), (320, 568), (568, 320), (844, 390)] if mobile else [(1366, 768), (800, 600)]
    page = browser.new_page(viewport=dict(zip(('width', 'height'), sizes[0])), offline=True, **options)
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    # Advance only the normal animation loop, including the first live frame.
    page.add_init_script("""
        let frames=[], ms=1000
        performance.now=()=>ms
        window.requestAnimationFrame=f=>frames.push(f)
        window.advance=()=>{
            ms+=100
            for (const f of frames.splice(0)) f(ms)
            const error=document.getElementById('error')
            if (!error.hidden) throw Error(error.textContent)
        }
    """)
    el = page.locator

    def press(selector):
        if mobile:
            el(selector).tap()
        else:
            el(selector).click()

    def stage_one():
        assert el('#quickStart').is_visible()
        choices = el('#quickStart button:visible')
        assert choices.evaluate_all('bs=>bs.map(b=>b.dataset.startTruck)') == list(CAPACITY)
        assert not el('#quickStart input:visible, #quickStart select:visible').count()
        assert not el('#quickStart [aria-pressed=true]:visible, #quickStart [aria-selected=true]:visible').count()
        assert not el('#config').is_visible()

    def choose(model, keyboard=False):
        button = f'[data-start-truck="{model}"]'
        if keyboard:
            assert el(button + ':focus').count() == 1
            page.keyboard.press('Enter')
        else:
            press(button)
        assert not el('[data-start-truck]:visible').count()
        assert el('#startLook').is_checked() and not el('#startSnow').is_checked()
        assert el('#startRun').is_visible() and 'Setup' in el('#quickStart').inner_text()
        assert f'{CAPACITY[model]:,} kg' in el('#startMax').text_content()
        assert el('#startMass').evaluate('e=>[+e.min,+e.max,e.valueAsNumber]') == [
            0, CAPACITY[model], 29 if model == '5500' else 0]

    def check_pallet_controls(model):
        slider = el('#startMass')
        assert el('#startPallet').text_content() == ('Order run' if model == '5500' else 'Bare pallet')
        for preset, kg in [('startMax', CAPACITY[model]), ('startPallet', 29), ('startNoLoad', 0)]:
            press('#' + preset)
            assert int(slider.input_value()) == kg
            assert (f'{kg:,} kg' if kg else 'Empty') in el('#startValue').text_content()
        if not mobile:
            for key, kg in [('ArrowRight', 29), ('ArrowRight', 30), ('ArrowLeft', 29), ('ArrowLeft', 0)]:
                slider.press(key)
                assert int(slider.input_value()) == kg

    def set_endpoint(kg):
        slider = el('#startMass')
        if mobile:
            box = slider.bounding_box()
            slider.tap(position=dict(x=box['width'] - 3 if kg else 3, y=box['height'] / 2))
        else:
            slider.press('End' if kg else 'Home')
        assert int(slider.input_value()) == kg

    def check_run(model, kg, changed):
        assert not el('#quickStart').is_visible()
        assert model in el('#modelTitle').text_content()
        lens = '98' if model == '7500' else '90'
        assert el('#fovQuick').input_value() == lens
        assert el('#fovQuickValue').text_content() == lens + '°'
        assert el('#autoLookQuick').is_checked() == (not changed)
        assert el('#speed').text_content() == '0.0'
        reading = el('#kg').text_content()
        assert reading == (f'{kg:,} kg' if kg else 'Empty'), (model, kg, reading)
        if mobile:
            assert el('#touchModel').text_content() == model
        press('#touchTruck' if mobile else '#setup')
        assert el('#config').is_visible()
        assert el('#truckChoice [aria-pressed=true]').get_attribute('data-truck') == model
        assert el('#snow').is_checked() == changed
        assert el('#autoLook').is_checked() == (not changed)
        assert int(el('#num-mass').input_value()) == kg
        scene = 'order' if model == '5500' and kg == 29 else 'open'
        assert el('#scenes [aria-pressed=true]').get_attribute('data-loc') == scene
        page.keyboard.press('Escape')
        assert not el('dialog[open]').count()
        assert not errors, errors

    runs = [('5500', 1361, True), ('5500', 29, False), ('5500', 0, False)] if mobile else [
        ('7500', 2041, True), ('7500', 0, False), ('4250', 1814, False)]
    for i, (model, kg, changed) in enumerate(runs):
        pref = 'reachlab.autoLook.' + model
        saved = None
        if i:
            # Launch defaults are per run. A saved cab preference must survive.
            saved = 'false'
            page.evaluate('([k,v])=>localStorage.setItem(k,v)', [pref, saved])
            page.reload()
        else:
            page.goto(BUILD.as_uri() + '#low')
        page.wait_for_function("document.querySelector('#quickStart[open]') || !document.querySelector('#error').hidden",
                               polling=100)
        page.evaluate('document.fonts.ready')
        stage_one()
        if not i:
            for w, h in sizes:
                page.set_viewport_size(dict(width=w, height=h))
                if not mobile:
                    page.mouse.move(0, 0)
                check_layout(page, 'trucks')
                choose('4250')
                check_layout(page, 'options')
                press('#startBack')
                stage_one()
            for key in ('o', 'w', 'Backspace', 'Escape'):
                page.keyboard.press(key)
                stage_one()
        choose(model, keyboard=(model == '7500' and i == 1))
        if changed:
            press('label[for=startLook]')
            press('label[for=startSnow]')
        if kg == CAPACITY[model]:
            check_pallet_controls(model)
            set_endpoint(kg)
        elif model == '5500' and not kg:
            set_endpoint(0)
        assert (f'{kg:,} kg' if kg else 'Empty') in el('#startValue').text_content()
        press('#startRun')
        page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden", polling=100)
        page.evaluate('advance()')
        check_run(model, kg, changed)
        if not i:
            page.keyboard.press('Backspace')
            page.evaluate('advance()')
            check_run(model, kg, changed)
        assert page.evaluate('key=>localStorage.getItem(key)', pref) == saved
        print('touch' if mobile else 'desktop', model, kg, 'kg', 'snow' if changed else 'dry', 'passed', flush=True)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
        '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    exercise(browser)
    exercise(browser, mobile=pw.devices['iPhone 13'])
    browser.close()
