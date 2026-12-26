"""Exercise steering preferences and the rendered spinner in an offline build.

Use CHROMIUM to select a browser. LOW=1 and SOFTWARE_GL=1 work as in
dock-display-browser.py. Set QA_DIR to save screenshots.
"""
import math
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
from launch import start_run


def audit(engine):
    args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = engine.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=args)
    page = browser.new_page(viewport={'width': 1280, 'height': 800})
    page.set_default_timeout(120000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text[:400]) if m.type == 'error' else None)
    # Reproduce a saved preference from 2.6.4. Observe the real overlay
    # drawing commands so a text label alone cannot pass the check.
    page.add_init_script("""(() => {
      localStorage.setItem('reachlab.tillerRatio','3.47')
      const proto=CanvasRenderingContext2D.prototype
      const rotate=proto.rotate
      proto.rotate=function(a) {
        if(this.canvas.id==='disc')window.discTurns=a/(2*Math.PI)
        return rotate.call(this,a)
      }
    })()""")
    page.goto(Path(os.getenv('SIM_HTML', 'ReachLab.html')).resolve().as_uri() + ('#low' if os.getenv('LOW') else ''))
    start_run(page)
    assert page.locator('#projectLicence pre').text_content() == Path('LICENSE').read_text()
    key = page.keyboard.press
    click = lambda sel: page.locator(sel).evaluate("e => e.click()")
    choose = lambda model: click('[data-truck="'+model+'"]')

    def capture(name):
        if os.getenv('QA_DIR'):
            folder=Path(os.environ['QA_DIR'])
            folder.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(folder/(name+'.png')))
        assert not errors, errors
        assert page.locator('#error').is_hidden()

    def ratio(value):
        num=page.locator('#num-tillerRatio')
        assert float(num.input_value()) == value, (value, num.input_value())
        assert float(page.locator('#slide-tillerRatio').input_value()) == value
        assert num.evaluate('e=>e.checkValidity()')
        print(num.evaluate('e=>e.labels[0].textContent'),value,flush=True)

    def apply():
        click('#apply')
        assert not page.locator('#config').evaluate('e=>e.open')

    def grab():
        r=page.locator('#disc').bounding_box()
        page.mouse.move(r['x']+r['width']*182/224, r['y']+r['height']*109/212)
        page.mouse.down()
        page.evaluate('window.dragTurns = 0')

    def spin(turns, expected, degrees, dock=False):
        # Move in a circle on the steering canvas. Supply all samples in
        # order, including crossings of the pointer angle wrap boundary.
        page.evaluate("""turns=>{
          const e=document.getElementById('disc'), r=e.getBoundingClientRect()
          const n=Math.round(Math.abs(turns)*16)
          for(let i=0; i<=n; ++i){
            const a=(window.dragTurns+turns*i/n)*2*Math.PI
            e.dispatchEvent(new PointerEvent('pointermove',{
              pointerId:1, bubbles:true, buttons:1, pointerType:'mouse',
              clientX:r.left+r.width*(112+70*Math.cos(a))/224,
              clientY:r.top+r.height*(109+70*.825*Math.sin(a))/212
            }))
          }
          window.dragTurns += turns
        }""",turns)
        page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
        # The triangular 4250 crank is drawn with a fixed home rotation.
        home = -.19 if dock else 0
        page.wait_for_function("target=>Math.abs(window.discTurns-target)<1e-6", arg=expected+home)
        angle=page.locator('#steer').text_content()
        assert abs(float(angle.rstrip('°').replace('−','-'))-degrees)<.06, angle
        print('Cab',round(page.evaluate('window.discTurns')-home,6),'turns, steering',angle,flush=True)

    key('p')
    key('o')
    choose('4250')
    ratio(3.47)
    choose('7500')
    ratio(6)
    page.locator('#num-tillerRatio').scroll_into_view_if_needed()
    capture('reach-setting')
    page.locator('#num-tillerRatio').fill('5.5')
    choose('4250')
    ratio(3.47)
    choose('7500')
    ratio(5.5)
    page.locator('#num-tillerRatio').fill('6')
    apply()
    assert '7500' in page.locator('#modelTitle').text_content()
    assert page.evaluate("localStorage.getItem('reachlab.tillerRatio')")=='3.47'
    assert abs(float(page.evaluate("localStorage.getItem('reachlab.tillerRatio.7500')"))*1.52-6*3.141592653589793)<1e-10
    grab()
    spin(-3,-3,-87.1)
    spin(3,0,0)
    spin(3,3,87.1)
    spin(-6,-3,-87.1)
    spin(-1,-4,-87.1)
    spin(3,-1,0)
    spin(.25,-.75,7.3)
    page.mouse.up()
    key('p')
    capture('cab-quarter')
    key('6')
    click('[data-detail="5"]')
    click('#soloPart')
    assert page.locator('#soloPart').get_attribute('aria-pressed')=='true'
    capture('console-quarter')
    key('Escape')
    key('o')
    ratio(6)
    choose('4250')
    ratio(3.47)
    apply()
    assert '4250' in page.locator('#modelTitle').text_content()
    grab()
    limit=1.52*3.47/math.tau
    for sign in (1,-1):
        spin(sign*3,sign*limit,sign*87.1,True)
        spin(sign*2,sign*limit,sign*87.1,True)
        spin(-sign*.125,sign*(limit-.125),sign*(math.degrees(1.52)-45/3.47),True)
    page.mouse.up()
    key('p')
    key('o')
    choose('7500')
    ratio(6)
    click('[data-loc="trailer"]')
    ratio(3.47)
    click('#defaults')
    ratio(3.25)  # Keep the selected 4250 and restore its factory ratio.
    assert not errors, errors
    browser.close()
    print('PASS',flush=True)


if __name__=='__main__':
    with sync_playwright() as engine:
        audit(engine)
