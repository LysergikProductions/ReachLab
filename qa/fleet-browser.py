"""Drive the real offline interface with keyboard and mouse controls.
Run from the project root after building. Requires Playwright for Python.
Set CHROMIUM to a compatible executable and SOFTWARE_GL=1 for SwiftShader.
Only the browser frame clock is controlled. No simulation state is injected.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
with sync_playwright() as pw:
    gl = ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] if os.getenv('SOFTWARE_GL') else []
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=gl)
    page = browser.new_page(device_scale_factor=float(os.getenv('QA_DPR','1')), viewport={'width': 1152, 'height': 720})
    page.set_default_timeout(180000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(exc.stack))
    page.on('console', lambda msg: errors.append(msg.text[:320]) if msg.type=='error' else None)
    page.add_init_script("""
      let frameQueue=[], ms=1000
      // Use the same clock for the RAF timestamp and the catch-up budget.
      // Software GL and CPU contention should not shorten held inputs.
      performance.now=()=>ms
      window.requestAnimationFrame=cb=>frameQueue.push(cb)
      window.drawNext=dt=>{
        ms+=dt*1000
        let batch=frameQueue.splice(0)
        for(let cb of batch)cb(ms)
        if(!document.querySelector('#error').hidden)throw Error(document.querySelector('#error').textContent)
      }
    """)
    url = Path(os.getenv('SIM_HTML','ReachLab.html')).resolve().as_uri()
    page.goto(url+('#low' if os.getenv('LOW') else ''))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",polling=100)
    key = page.keyboard.press
    def click(q):
        page.locator(q).evaluate('e=>e.click()')
    def frame(dt=0):
        page.evaluate('(dt)=>drawNext(dt)',dt)
        assert not errors,errors
    def shot(label):
        print(label,page.locator('#modelTitle').inner_text(),page.locator('#modelSub').inner_text(),page.locator('#dispatchCount').text_content(),flush=True)
        if os.getenv('QA_DIR'):
            dest=Path(os.getenv('QA_DIR'))
            dest.mkdir(exist_ok=True,parents=True)
            page.screenshot(path=str(dest/(label+'.jpg')),quality=89)
    def hold(keys,seconds):
        for k in keys: page.keyboard.down(k)
        while seconds>1e-6:
            dt=min(.45,seconds)
            frame(dt)
            seconds-=dt
        for k in keys: page.keyboard.up(k)
    frame()
    key('o')
    click('[data-truck="4250"]')
    click('#apply')
    frame()
    shot('starting-cab')
    # The Dockstocker and all five trailers coexist without selecting Trailer.
    def inspect_manifests():
        assert page.locator('#dispatchButton').is_visible()
        click('#dispatchButton')
        assert page.locator('#dispatchDocks button').count()==5
        for dock in (7,9):
            click(f'#dispatchDocks [data-door="{dock}"]')
            assert page.locator('#outboundDeck').is_visible()
            assert page.locator('#dispatchLots').inner_text()=='0 aboard'
            assert page.locator('#dispatchTotal').inner_text()=='0 kg gross'
        click('#dispatchDocks [data-door="11"]')
        assert page.locator('#dispatchInside').inner_text()=='360'
        assert '10,440' in page.locator('#dispatchTotal').inner_text()
        assert page.locator('#dispatchMap button').all_text_contents()==['15']*24
        click('#dispatchMap button:last-child')
        assert page.locator('#chepStackName').text_content()=='Stack 24'
        assert page.locator('#chepLevels span[data-state=inside]').count()==15
        shot('chep-manifest')
        for index,name,total in [(1,'Fine salt','29,592'),(2,'Mixed freight','21,060')]:
            click(f'#dispatchDocks button:nth-child({index})')
            assert page.locator('#dispatchName').inner_text()==name
            assert total in page.locator('#dispatchTotal').inner_text()
            assert page.locator('#dispatchInside').inner_text()=='24'
            assert page.locator('#dispatchMap [data-state=inside]').count()==24
        for k in ['ibc','drums','cartons','crate']:
            assert page.locator(f'#dispatchMap [data-kind={k}]').count()==6
        assert '65%' in page.locator('#dispatchMap span').first.get_attribute('title')
        click('#dispatchButton')
    assert '4250' in page.locator('#modelTitle').inner_text()
    inspect_manifests()
    key('F2')
    frame()
    assert page.locator('#fleetMap').is_visible()
    shot('five-docks')
    key('F2')
    key('o')
    click('[data-loc=trailer]')
    click('#apply')
    assert not page.locator('#config').evaluate('e=>e.open')
    frame()
    assert page.locator('#dispatch').is_visible()
    assert '4250' in page.locator('#modelTitle').inner_text()
    assert '02' in page.locator('#dispatchStatus').inner_text()
    shot('loaded-dock')
    inspect_manifests()
    click('#dispatchButton')
    shot('mixed-manifest')
    click('#dispatchButton')
    key('Tab')
    frame()
    assert page.locator('#walkKeys').is_visible()
    assert page.locator('#boardId').text_content().startswith('D-01')
    key('F2')
    frame()
    assert page.locator('#roster').is_visible()
    shot('floor-plan')
    key('F2')
    key('2')
    assert not page.locator('#cameras').is_visible()
    # Jog past the south end of the north–south bank, turn east into
    # the clear strip behind the trucks, then north to the first step.
    hold(['ArrowRight'],.2)
    hold(['Shift','w'],10.66)
    frame(.4)
    hold(['ArrowLeft'],.55)
    shot('charger-approach')
    hold(['Shift','w'],2.64)
    frame(.4)
    hold(['ArrowLeft'],.805)
    hold(['Shift','w'],.65)
    frame(.4)
    assert page.locator('#boardPrompt').is_visible()
    assert page.locator('#boardId').text_content().startswith('R-02'),page.locator('#boardId').text_content()
    assert '91% charge' in page.locator('#boardPack').text_content()
    shot('ready-to-board')
    key('Tab')
    frame()
    assert page.locator('#dispatch').is_visible()
    assert '7500' in page.locator('#modelTitle').inner_text()
    assert page.locator('#reachMeter').is_visible()
    assert page.locator('#dispatchCount').inner_text().replace(' ','')=='0/24'
    assert page.locator('[data-cam=Cab]').get_attribute('aria-pressed')=='true'
    shot('reach-cab')
    key('2')
    frame()
    shot('reach-at-chargers')
    key('1')
    frame()
    key('Tab')
    frame()
    assert page.locator('#boardId').text_content().startswith('R-02')
    key('Tab')
    frame()
    assert '7500' in page.locator('#modelTitle').inner_text()
    key('Backspace')
    frame()
    assert '4250' in page.locator('#modelTitle').inner_text()
    assert page.locator('#dispatch').is_visible()
    assert not errors, errors
    print('PASS · five trailers, map, walking, boarding, reach, re-entry and restart',flush=True)
    browser.close()
