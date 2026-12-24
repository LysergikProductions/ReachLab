"""Exercise the packed HTML in Chromium. Install Playwright and its Chromium build first.
Set CHROMIUM to select an executable and PREVIEWS to save optional diagnostic JPGs.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from launch import start_run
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
    start_run(page, '5500')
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
    assert page.locator('#autoLookQuick').is_checked()
    assert page.locator('#monitor').is_hidden()
    assert page.locator('[data-cam="Forks"]').is_hidden()
    press('4')
    assert txt('wireState')=='Sensed · A',txt('wireState')
    press('k')
    assert txt('wireState')=='Aligning · A',txt('wireState')
    for _ in range(3): tick(.4)
    assert txt('wireState')=='Locked · A',txt('wireState')
    hold('a',.5)
    assert txt('wireState')=='Locked · A'
    capture('wire-cab')
    click('#wireButton')
    assert page.locator('#wireButton').get_attribute('aria-pressed')=='false'
    assert page.locator('[data-cam="Cab"].active').count()==1
    press('3')
    press('c')
    assert page.locator('[data-cam="Blades"].active').count()==1
    press('1')
    capture('cab')
    click('#keys')
    with page.expect_popup() as newtab:
        page.locator('#guide5500').evaluate('a=>a.click()')
    guide=newtab.value
    guide.wait_for_load_state()
    assert guide.locator('a[href^="https://"]').count()==39
    guide.locator('[data-picked="6"]').click()
    assert guide.locator('#gross').text_content()=='117 kg'
    guide.locator('[data-picked="12"]').click()
    assert guide.locator('#gross').text_content()=='185 kg'
    guide.close()
    press('Escape')
    # Test the automatic rack glance without a manual glance first.
    hold('ArrowUp',1.62)
    assert 'gates' in txt('pickCue')
    press('q')
    tick(.48)
    assert page.locator('[data-picker=collect]').is_enabled()
    assert page.locator('#gateState').is_visible() and txt('gateState')=='Gates open'
    tick(.42)
    capture('first-case')
    press('e')
    assert txt('pickCount')=='1 / 12'
    press('e')
    assert txt('pickCount')=='2 / 12'
    press('e')
    assert txt('pickCount')=='2 / 12'
    press('q')
    tick(.43)
    press('End')
    tick(.65)
    capture('load')
    press('6')
    assert page.locator('#modelDetail').is_visible()
    capture('overview')
    for i in range(1,13):
        press('6')
        assert page.locator('#detailMeasure').is_visible()
        assert page.locator(f'[data-detail="{i}"][aria-pressed="true"]').is_visible()
        if i==5:assert '94 mm runner' in txt('detailMeasure') and 'Gripping' in txt('detailMeasure')
        if i==11:assert 'Amber strobe' in txt('detailMeasure')
        if i==12:
            assert 'Pedal 0%' in txt('detailMeasure')
            capture('pedal-up')
            page.keyboard.down('l')
            tick(.2)
            assert 'Pedal 100%' in txt('detailMeasure') and '140 mm gap' in txt('detailMeasure')
            capture('pedal-down')
            page.keyboard.up('l')
            tick(.025)
            assert 'Pedal 100%' not in txt('detailMeasure')
            tick(.1)
            assert 'Pedal 0%' in txt('detailMeasure')
            tick(.22)
            assert '94 mm gap' in txt('detailMeasure')
        if i in (1,3,4,5,6,9,10,11):capture('detail-'+str(i))
        if i==6:
            assert page.locator('#soloPart').is_visible()
            click('#soloPart')
            capture('buttons')
            click('#soloPart')
    press('6')
    assert page.locator('[data-detail="0"][aria-pressed="true"]').is_visible()
    press('5')
    press('r')
    assert 'Fork bending' in txt('strainPanel')
    capture('bending')
    press('r')
    press('1')
    hold('ArrowDown',2.6)
    press('6')
    click('[data-detail="5"]')
    page.keyboard.down('w')
    tick(.41)
    tick(.4)
    assert txt('direction')=='F' and 'Gripping' in txt('detailMeasure')
    assert ' kN' in txt('detailMeasure'),txt('detailMeasure')
    capture('drag')
    page.keyboard.up('w')
    hold('Space',1)
    page.keyboard.down('l')
    tick(.25)
    assert '140 mm gap' in txt('detailMeasure')
    capture('release')
    page.keyboard.up('l')
    tick(.35)
    assert 'Gripping' in txt('detailMeasure')
    press('1')
    page.keyboard.down('l')
    tick(.22)
    assert txt('pickLock')=='Released'
    page.keyboard.up('l')
    tick(.35)
    assert txt('pickLock')=='Gripping'
    pedal=page.locator('[data-picker=release]').bounding_box()
    page.mouse.move(pedal['x']+10,pedal['y']+8)
    page.mouse.down()
    tick(.23)
    assert txt('pickLock')=='Released'
    page.mouse.move(450,320)
    page.mouse.up()
    tick(.4)
    assert txt('pickLock')=='Gripping'
    press('Tab')
    assert 'On foot' in txt('modelTitle')
    press('Tab')
    assert '5500' in txt('modelTitle')
    capture('reboard')
    for truck in ['7500','4250','5500']:
        press('o')
        click('[data-truck="'+truck+'"]')
        assert page.locator('#autoLook').is_checked()==(truck=='5500')
        if truck=='5500':
            click('[data-loc="order"]')
            page.locator('#slide-runnerWidth').evaluate("e=>{e.value=38;e.dispatchEvent(new Event('input'))}")
            assert page.locator('#num-runnerWidth').input_value()=='38'
        else:assert page.locator('#runnerInputs').is_hidden()
        click('#apply')
        tick(.15)
        assert truck in txt('modelTitle')
        assert page.locator('#pickPanel').is_visible()==(truck=='5500')
        capture('switch-'+truck)
        assert page.locator('#autoLookQuick').is_checked()==(truck=='5500')
        assert page.locator('[data-cam="Forks"]').is_hidden()==(truck=='5500')
        assert page.locator('#monitor').is_hidden()==(truck=='5500')
        if truck!='5500':
            press('k')
            press('4')
            assert page.locator('[data-cam="Forks"].active').count()==1
            press('1')
    assert txt('pickCount')=='0 / 12'
    press('6')
    click('[data-detail="5"]')
    assert '38 mm runner' in txt('detailMeasure') and '38 mm gap' in txt('detailMeasure')
    press('1')
    def drive(k,name,direction):
        page.keyboard.down(k)
        for i in range(5):tick(.4)
        capture(name)
        assert txt('direction')==direction,txt('direction')
        page.keyboard.up(k)
        hold('Space',1.1)
    drive('s','pallet-turn','R')
    press('o')
    click('[data-loc="open"]')
    if page.locator('#startEmpty').is_enabled():click('#startEmpty')
    click('#apply')
    tick(.12)
    assert '5500' in txt('modelTitle')
    # At this width the left tine initially fell behind the speed panel.
    page.set_viewport_size({'width':1140,'height':720})
    tick(.1)
    drive('s','bare-tips','R')
    page.set_viewport_size({'width':1440,'height':900})
    tick(.1)
    capture('wide-tips')
    drive('w','truck-first','F')
    press('o')
    click('#autoLook')
    click('#apply')
    assert not page.locator('#autoLookQuick').is_checked()
    drive('s','manual-only','R')
    press('o')
    click('[data-loc="pick"]')
    click('#barePallet')
    assert '29 kg' in txt('lotSummary')
    click('#apply')
    tick(.25)
    press('6')
    click('[data-detail="5"]')
    page.keyboard.down('l')
    tick(.21)
    assert '140 mm gap' in txt('detailMeasure')
    page.keyboard.up('l')
    tick(.4)
    assert '24 mm gap' in txt('detailMeasure')
    capture('bare')
    assert not errors and not remote,(errors,remote)
    browser.close()
print('Offline picker run passed')
