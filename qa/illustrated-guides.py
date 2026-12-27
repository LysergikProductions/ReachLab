"""Exercise all illustrated guides from the offline game in Chromium.

Run python qa/illustrated-guides.py after building. Set CHROMIUM or REACHLAB
to override the Playwright executable or the local HTML file.
"""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright
from launch import start_run


ROOT = Path(__file__).resolve().parents[1]
BUILD = Path(os.getenv('REACHLAB', ROOT / 'ReachLab.html')).resolve()
RATINGS = {
    '7500': (2041, '8.560 m', '0.410 m/s'),
    '4250': (1814, '5.994 m', '0.330 m/s'),
}


def exercise(guide, model):
    if model == '5500':
        guide.locator('[data-picked="0"]').click()
        guide.locator('[data-picked="12"]').click()
        expect(guide.locator('#gross')).to_have_text('185 kg')
        return

    capacity, overall, speed = RATINGS[model]
    for name, output, expected in [('height', 'overall', overall), ('mass', 'raise', speed)]:
        slider = guide.locator('#' + name)
        expect(slider).to_have_attribute('type', 'range')
        low, high = slider.evaluate('s => [Number(s.min), Number(s.max)]')
        assert isinstance(high, int) and high > low, (model, name, low, high)
        if name == 'mass':
            assert (low, high) == (0, capacity), (model, low, high)
        slider.press('Home')
        expect(slider).to_have_value(str(low))
        slider.press('End')
        expect(slider).to_have_value(str(high))
        expect(guide.locator('#' + output)).to_contain_text(expected)
    guide.locator('[data-height="180"]').click()
    if model == '7500':
        expect(guide.locator('#margin')).to_have_text('−487 mm')
        for ext, face, centre in [(0,'−412 mm','+188 mm'),(577,'+165 mm','+765 mm')]:
            guide.locator(f'[data-extension="{ext}"]').click()
            expect(guide.locator('#faceOut')).to_have_text(face)
            expect(guide.locator('#centreOut')).to_have_text(centre)
    else:
        expect(guide.locator('#margin')).to_have_text('+605 mm')
        guide.locator('[data-height="1395"]').click()
        expect(guide.locator('#rail')).to_have_text('2.108 m')
        expect(guide.locator('#overall')).to_have_text('2.614 m')
        for angle, target in [(0,'6.44'), (8,'6.44'), (25,'5.00'), (40,'4.00')]:
            guide.locator(f'[data-turn="{angle}"]').click()
            expect(guide.locator('#pathOut')).to_have_text(target)
        guide.locator('[data-turn="70"]').click()
        assert float(guide.locator('#inside').inner_text()) > 0
        guide.locator('[data-turn="87.1"]').click()
        assert guide.locator('#inside').inner_text().startswith('−')
    guide.locator('button.pin[data-part="3"]').click()
    expect(guide.locator('.part button[data-part="3"]')).to_have_attribute('aria-pressed','true')


def check_layout(guide, model, width):
    dimensions = guide.evaluate("""() => [
        document.documentElement.clientWidth,
        document.documentElement.scrollWidth,
        document.body.scrollWidth
    ]""")
    assert max(dimensions) <= dimensions[0] + 1, (model, width, dimensions)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
        '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    context = browser.new_context(viewport=dict(width=1440, height=900),
                                  offline=True, service_workers='block')
    context.set_default_timeout(120000)
    errors, external = [], []
    context.on('weberror', lambda event: errors.append(str(event.error)))
    context.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    context.on('request', lambda req: external.append(req.url)
               if req.url.startswith(('http:', 'https:')) else None)
    page = context.new_page()
    # Draw the first cab frame only. Leave the popups' own animation clocks intact.
    page.add_init_script("""
        const frames = []
        window.requestAnimationFrame = cb => frames.push(cb)
        window.drawOnce = () => frames.splice(0).forEach(cb => cb(performance.now()))
    """)
    page.goto(BUILD.as_uri() + '#low')
    start_run(page, '7500')
    page.evaluate('drawOnce()')
    expect(page.locator('#boot')).to_be_hidden()
    expect(page.locator('#error')).to_be_hidden()
    page.locator('#keys').click()
    expect(page.locator('#manual')).to_be_visible()
    # A stray text node on either side can disable the entire language switch.
    for lang, lens, inlet in [('fr-CA', 'reste à 87°', 'rebord supérieur'),
                              ('en-CA', 'stays at 87°', 'under the top lip')]:
        page.locator('#docLang').click()
        expect(page.locator('#manual')).to_have_attribute('lang', lang)
        expect(page.locator('#manual #controls')).to_contain_text(lens)
        expect(page.locator('#manual #controls')).to_contain_text(inlet)
    for model in ('7500', '4250', '5500'):
        link = page.locator('#guide' + model)
        expect(link).to_be_visible()
        with page.expect_popup() as popup:
            link.click()
        tab = popup.value
        tab.wait_for_load_state()
        assert tab.url.startswith(('blob:', 'data:')), (model, tab.url[:100])
        frame = tab.wait_for_selector('iframe')
        guide = frame.content_frame()
        guide.wait_for_selector('h1')
        guide.evaluate('document.fonts.ready')
        for width in (1280, 375):
            tab.set_viewport_size(dict(width=width, height=812))
            check_layout(guide, model, width)
            exercise(guide, model)
            check_layout(guide, model, width)
        tab.close()
        assert not errors and not external, (model, errors, external)
        print(model, 'offline guide passed at 1280 and 375 px', flush=True)
    browser.close()
