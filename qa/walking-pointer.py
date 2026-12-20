"""Test pointer capture transfer through the walking and cab controls."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    gl=['--use-angle=swiftshader','--enable-unsafe-swiftshader'] if os.getenv('SOFTWARE_GL') else []
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=gl)
    page=b.new_page(viewport={'width':1000,'height':640})
    errors=[]
    page.on('pageerror',lambda e:errors.append(e.stack))
    page.set_default_timeout(125000)
    page.add_init_script('let queue=[]; window.requestAnimationFrame=cb=>queue.push(cb)')
    page.goto(Path('ReachLab.html').resolve().as_uri()+'#low')
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",polling=100)
    def check(cond):
        page.wait_for_function(cond,polling=50,timeout=10000)
        assert not errors,errors
    key=page.keyboard.press
    page.locator('#captureMouse').evaluate('el=>el.checked=true')
    key('j')
    check("document.pointerLockElement===document.querySelector('#scene')")
    key('Tab')
    check("document.body.classList.contains('walking') && document.pointerLockElement===document.querySelector('#scene')")
    assert page.locator('#mouseDrive').get_attribute('aria-pressed')=='false'
    print('PASS mouse travel to walk with capture')
    key('h')
    check("!document.pointerLockElement && document.querySelector('#manual').open")
    key('Escape')
    check("!document.querySelector('#manual').open")
    print('PASS field guide and capture released')
    key('Tab')
    check("!document.body.classList.contains('walking')")
    key('Tab')
    check("document.body.classList.contains('walking')")
    key('Backspace')
    check("!document.body.classList.contains('walking') && !document.pointerLockElement")
    print('PASS re-entry, exit, restart, no browser errors')
    b.close()
