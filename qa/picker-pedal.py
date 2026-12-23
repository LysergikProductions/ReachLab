"""Exercise the packed HTML in Chromium. Install Playwright and its Chromium build first.
Set CHROMIUM to select an executable and PREVIEWS to save optional diagnostic JPGs.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os

root=Path(__file__).resolve().parents[1]
build=Path(os.getenv('REACHLAB',root/'ReachLab.html')).resolve()
out=os.getenv('PREVIEWS')
errors=[]
remote=[]
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    page=browser.new_page(viewport={'width':1440,'height':900})
    page.set_default_timeout(180000)
    page.on('pageerror',lambda e:errors.append(e.stack))
    page.on('request',lambda req:remote.append(req.url) if req.url.startswith(('http:','https:')) else None)
    # Deterministic wall time and render steps even on software WebGL.
    page.add_init_script("""
      let queue=[],ms=1000
      performance.now=()=>ms
      window.requestAnimationFrame=f=>queue.push(f)
      window.next=dt=>{ms+=dt*1000;for(let f of queue.splice(0))f(ms)
        if(!document.querySelector('#error').hidden)throw Error(document.querySelector('#error').textContent)}
    """)
    page.goto(build.as_uri()+os.getenv('GRAPHICS','#low'))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",polling=100)
    def tick(dt=.04):
        page.evaluate('dt=>next(dt)',dt)
        assert not errors,errors
    def press(k):
        page.keyboard.press(k)
        tick()
    def click(q):
        page.locator(q).evaluate('e=>e.click()')
        tick()
    def txt(i):
        return page.locator('#'+i).text_content()
    def capture(name):
        print(name,txt('modelTitle'),txt('pickCue'),txt('lift'),flush=True)
        if out and (not os.getenv('CAPTURES') or name in os.getenv('CAPTURES').split(',')):
            Path(out).mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(Path(out)/(name+'.jpg')),quality=92)
    def hold(k,sec):
        page.keyboard.down(k)
        while sec>1e-5:
            dt=min(.45,sec)
            tick(dt)
            sec-=dt
        page.keyboard.up(k)
        tick(.39)
    tick(0)
    tick()
    assert '5500' in txt('modelTitle') and txt('pickCount')=='0 / 12'
    assert txt('pickLock')=='Gripping'
    assert '2.9.8' in page.title()
    capture('cab')
    press('6')
    click('[data-detail="6"]')
    capture('handle')
    click('#soloPart')
    capture('switches')
    click('#soloPart')
    page.keyboard.down('ArrowUp')
    tick(.16)
    capture('roller')
    page.keyboard.up('ArrowUp')
    tick(.2)
    click('[data-detail="12"]')
    capture('pedal')
    page.keyboard.down('l')
    tick(.22)
    capture('down')
    assert '140 mm gap' in txt('detailMeasure')
    page.keyboard.up('l')
    tick(.025)
    print('25 ms after keyup',txt('detailMeasure'))
    assert 'Pedal 100%' not in txt('detailMeasure')
    tick(.1)
    assert 'Pedal 0%' in txt('detailMeasure')
    tick(.17)
    assert '94 mm gap' in txt('detailMeasure')
    press('1')
    press('o')
    click('[data-loc="pick"]')
    click('#barePallet')
    page.locator('#slide-runnerWidth').evaluate("e=>{e.value=110;e.dispatchEvent(new Event('input'))}")
    assert '29 kg' in txt('lotSummary')
    click('#apply')
    tick(.25)
    press('6')
    click('[data-detail="5"]')
    capture('grippers')
    assert page.locator('#soloPart').is_visible()
    click('#soloPart')
    assert page.locator('#soloPart').get_attribute('aria-pressed')=='true'
    capture('under-cover')
    page.keyboard.down('l')
    tick(.08)
    capture('part-way')
    tick(.13)
    assert '140 mm gap' in txt('detailMeasure')
    capture('retracted')
    page.keyboard.up('l')
    tick(.34)
    assert '24 mm gap' in txt('detailMeasure')
    click('#soloPart')
    assert page.locator('#soloPart').get_attribute('aria-pressed')=='false'
    page.keyboard.down('Shift')
    page.keyboard.down('s')
    for _ in range(6):tick(.45)
    print('Entry with springs',txt('detailMeasure'))
    assert 'Pushing' in txt('detailMeasure')
    capture('pushing')
    page.keyboard.up('s')
    hold('Space',.8)
    page.keyboard.down('l')
    tick(.24)
    assert '140 mm gap' in txt('detailMeasure')
    page.keyboard.down('s')
    tick(.43)
    page.keyboard.up('s')
    hold('Space',.8)
    print('Held while moving in',txt('detailMeasure'))
    capture('release')
    page.keyboard.up('l')
    tick(.35)
    print('Regripped',txt('detailMeasure'))
    assert 'Gripping' in txt('detailMeasure')
    page.keyboard.down('w')
    tick(.42)
    tick(.42)
    print('Drag',txt('detailMeasure'))
    assert 'Gripping' in txt('detailMeasure') and 'kN' in txt('detailMeasure')
    capture('drag')
    page.keyboard.up('w')
    page.keyboard.up('Shift')
    assert not errors and not remote,(errors,remote)
    browser.close()
    print('Browser pedal, handle, empty pallet, push and pull passed')
