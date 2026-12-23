"""Exercise mobile camera gestures, walking and picker visibility offline.

Run python qa/touch-camera.py with Playwright for Python and Chromium.
Set CHROMIUM or REACHLAB to change executable or build. Set PREVIEWS to
save reverse.jpg for a visual check of the unloaded 5500's fork tips.
"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright


ROOT = Path(__file__).resolve().parents[1]
BUILD = Path(os.getenv('REACHLAB', ROOT / 'ReachLab.html')).resolve()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    screen = dict(width=844, height=390)
    page = browser.new_page(viewport=screen, screen=screen, has_touch=True, is_mobile=True,
                            user_agent=pw.devices['iPhone 13']['user_agent'], offline=True)
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    # Drive the real solver one rendered frame at a time on software WebGL.
    page.add_init_script("""
        let frames=[], ms=1000
        performance.now=()=>ms
        window.requestAnimationFrame=f=>frames.push(f)
        window.advance=dt=>{
            ms+=dt*1000
            for (const f of frames.splice(0)) f(ms)
            const error=document.querySelector('#error')
            if (!error.hidden) throw Error(error.textContent)
        }
    """)
    page.goto(BUILD.as_uri())
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",
                           polling=100)
    page.evaluate('document.fonts.ready')
    cdp = page.context.new_cdp_session(page)
    el = page.locator

    def tick(seconds=0):
        page.evaluate('dt=>advance(dt)', seconds)
        assert not errors, errors

    def tap(selector):
        el(selector).tap(timeout=15000)

    def touch(event, *positions):
        points = [dict(x=x, y=y, id=i+1) for i,(x,y) in enumerate(positions)]
        cdp.send('Input.dispatchTouchEvent', dict(type=event, touchPoints=points))

    def hold(selector, *steps):
        box = el(selector).bounding_box()
        assert box, selector
        touch('touchStart', (box['x'] + box['width']/2, box['y'] + box['height']/2))
        assert el(selector + '.pressed').count(), selector
        for dt in steps:
            tick(dt)
        touch('touchEnd')
        assert not el(selector + '.pressed').count(), selector

    def camera(view):
        tap('#touchCamera')
        assert el('#touchViews [data-view="Forks"]').is_hidden()
        tap(f'#touchViews [data-view="{view}"]')
        tick()
        assert el(f'#cameras [data-cam="{view}"].active').count()

    def image():
        # Clip away all UI. At zero simulation time a static Orbit scene
        # only changes if the gestures actually moved the camera.
        return page.screenshot(clip=dict(x=272, y=110, width=300, height=180))

    tick()
    assert el('body.rlTouch').count() and el('#touchModel').inner_text() == '5500'
    camera('Orbit')
    start = image()
    touch('touchStart', (422, 192))
    touch('touchMove', (520, 226))
    touch('touchEnd')
    tick()
    turned = image()
    assert turned != start, 'Drag did not move the Orbit view'
    touch('touchStart', (372, 190), (472, 190))
    touch('touchMove', (322, 190), (522, 190))
    touch('touchEnd')
    tick()
    assert image() != turned, 'Pinch did not zoom the Orbit view'
    assert page.evaluate('visualViewport.scale') == 1
    camera('Cab')
    print('Touch camera selection, drag and pinch passed', flush=True)

    tap('#touchTruck')
    tap('#scenes [data-loc="open"]')
    if float(el('#num-mass').input_value()):
        tap('#loads [data-kg="0"]')
    tap('#apply')
    tick(.1)
    assert el('#config').is_hidden() and el('#touchModel').inner_text() == '5500'
    assert el('#autoLookQuick').is_checked() and el('#touchReverse').inner_text() == 'Forks'
    touch('touchStart',(594,165))
    touch('touchMove',(594,247))
    for _ in range(4): tick(.5)
    touch('touchEnd')
    assert el('#touchGear').inner_text() == 'R'
    if os.getenv('PREVIEWS'):
        out = Path(os.environ['PREVIEWS'])
        out.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(out / 'reverse.jpg'), quality=94)
    hold('#touchBrake', .5, .5, .5)
    tick(.25)
    assert float(el('#touchSpeed').inner_text()) < .2
    print('5500 forks-first travel and brake passed', flush=True)

    hold('#touchRight [data-hold="ArrowDown"]', .5, .5)
    tick(.4)
    tap('#touchMore')
    tap('#touchExit')
    tick(.15)
    assert el('body.walking').count(), el('#toast').text_content()
    assert el('#touchFine').inner_text() == 'Jog'
    tap('#touchHud [data-click="planToggle"]')
    tick()
    assert el('#fleetMap.fullPlan #floorPlan').is_visible()
    tap('#planClose')
    assert el('#fleetMap').is_hidden()
    hold('#touchRight [data-hold="KeyW"]', .18)
    pace = float(el('#touchSpeed').inner_text())
    tap('#touchFine')
    hold('#touchRight [data-hold="KeyW"]', .18)
    assert 0 < pace < float(el('#touchSpeed').inner_text())
    hold('#touchRight [data-hold="KeyS"]', .31)
    tick(.3)
    tap('#touchBoard')
    tick()
    assert not el('body.walking').count(), el('#toast').text_content()
    assert el('#touchModel').inner_text() == '5500'
    assert el('#touchFine').get_attribute('aria-pressed') == 'false'
    print('Walking, jogging, map and reboarding passed')
    browser.close()
