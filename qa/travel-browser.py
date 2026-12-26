"""Check turn limits, fractional angle entry and coasting in the offline build."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from launch import start_run
import os, re

root = Path(__file__).resolve().parents[1]
build = Path(os.getenv('REACHLAB', root / 'ReachLab.html')).resolve()
errors, remote = [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
        '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width':1280,'height':800})
    page.set_default_timeout(150000)
    page.context.set_offline(True)
    page.on('pageerror',lambda exc: errors.append(exc.stack))
    page.on('request',lambda req: remote.append(req.url) if req.url.startswith(('http:','https:')) else None)
    page.add_init_script("""
      let frames=[],ms=1000
      performance.now=()=>ms
      window.requestAnimationFrame=f=>frames.push(f)
      window.next=dt=>{ms+=dt*1000;for(const f of frames.splice(0))f(ms)
        if(!document.querySelector('#error').hidden)throw Error(document.querySelector('#error').textContent)}
    """)
    page.goto(build.as_uri()+'#low')
    start_run(page)
    def tick(dt=.04):
        page.evaluate('dt=>next(dt)',dt)
        assert not errors, errors
    def click(selector):
        page.locator(selector).evaluate('e=>e.click()')
    def text(name):
        return page.locator('#'+name).text_content()
    def setup(truck):
        page.keyboard.press('o')
        click('[data-truck="'+truck+'"]')
        click('[data-loc="open"]')
        if page.locator('#startEmpty').is_enabled():
            click('#startEmpty')
    def apply(truck):
        click('#apply')
        tick(.15)
        assert truck in text('modelTitle')
    def drive_to_six():
        # Start each test at the same speed on each acceleration curve.
        for _ in range(24):
            remaining=6-float(text('speed'))
            if remaining<=0: break
            tick(min(.45,remaining/4.5))
        assert float(text('speed'))==6
    def turn_defaults():
        inputs=page.locator('#num-turnAngle1,#num-turnSpeed1,#num-turnAngle2,#num-turnSpeed2,#num-turnAngle3,#num-turnSpeed3')
        assert inputs.evaluate_all('items=>items.every(e=>e.validity.valid)')
        assert inputs.evaluate_all('items=>items.map(e=>e.valueAsNumber)')==[8,8,25,5,40,4]
        assert '8° → 8 km/h' in text('turnSummary') and '25° → 5 km/h' in text('turnSummary') and '40° → 4 km/h' in text('turnSummary')
    def edit(value):
        page.locator('#num-turnAngle3').evaluate("""(e,v)=>{
          e.value=v;e.dispatchEvent(new Event('input'));e.dispatchEvent(new Event('change'))
        }""",value)
    tick(0)
    tick()
    setup('4250')
    turn_defaults()
    edit(40.5)
    assert '40.5°' in text('turnSummary')
    click('#turnReset')
    turn_defaults()
    apply('4250')
    page.keyboard.press('o')
    turn_defaults()
    print('4250 applied, reopened and reset',text('turnSummary'),flush=True)
    apply('4250')
    page.keyboard.down('d')
    tick(.45)
    tick(.40)
    page.keyboard.up('d')
    for _ in range(6):tick(.42)
    print('4250 sharp turn cap',text('limit'),flush=True)
    assert float(text('limit'))==4
    # 68% of mouse travel is 50% throttle after the progressive curve.
    # With the 4250 at lock, that still requests the whole 4 km/h cap.
    page.mouse.move(640,400)
    page.keyboard.press('j')
    for direction,sign in [('F',1),('R',-1)]:
        page.mouse.move(640,400-sign*136)
        tick(.08)
        assert text('request')==direction+' 50%' and text('setSpeed')=='4.00'
        page.mouse.move(640,400-sign*91)
        tick(.08)
        assert text('request')==direction+' 25%' and 3.1<float(text('setSpeed'))<3.3
    page.keyboard.press('j')
    for key in ['w','s']:
        setup('7500')
        click('#coast [data-coast="medium"]')
        apply('7500')
        if page.locator('#wheelView').get_attribute('aria-expanded')!='true':
            page.keyboard.press('v')
        tick(.15)
        page.keyboard.down(key)
        drive_to_six()
        page.keyboard.up(key)
        tick(.10)
        print('7500',key,'release',text('coastReadout'),flush=True)
        for _ in range(15):tick(.44)
        reading=text('coastReadout')
        print('7500',key,text('coastStatus'),reading,'ground',text('speed'),flush=True)
        speed,distance,elapsed=map(float,re.findall(r'\d+\.?\d*',reading))
        assert abs(speed-6)<=.05 and 5.6<=elapsed<=6.1 and 4.7<distance<5.2
        assert 'Last coast' in text('coastStatus') and 'Medium' in text('coastStatus')
        assert float(text('speed'))==0
    for truck in ('7500','4250','5500'):
        setup(truck)
        click('#coast [data-coast="medium"]')
        apply(truck)
        page.keyboard.down('w')
        drive_to_six()
        initial=float(text('speed'))
        page.keyboard.down('Shift')
        # Allow the filtered travel handle to enter Fine before reading coast.
        tick(.47)
        coast=float(text('speed'))
        assert text('dirtext')=='Coasting' and 2<coast<initial,(truck,initial,coast)
        page.keyboard.up('w')
        page.keyboard.down('s')
        tick(.15)
        light=float(text('speed'))
        assert text('dirtext')=='Plugging' and light<coast,(truck,light)
        page.keyboard.up('Shift')
        tick(.15)
        full=float(text('speed'))
        print(truck,'W, fine, light plug, full plug (km/h)',initial,coast,light,full,flush=True)
        assert light-full>coast-light and full>0
        page.keyboard.up('s')
        page.keyboard.down('Space')
        tick(.08)
        assert text('dirtext') in ('Auto plug','Locked')
        page.keyboard.up('Space')
    assert not errors and not remote,(errors,remote)
    print('Offline travel controls passed')
    browser.close()
