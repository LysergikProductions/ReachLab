"""Smoke check the actual offline simulator with a system Chromium.
Run from source root after npm run build. Set CHROMIUM to the executable.
Optional QA_DIR saves local inspection images for visual review.
"""
from pathlib import Path
import os
from playwright.sync_api import sync_playwright

def audit(engine, low):
    browser=engine.chromium.launch(headless=True, executable_path=os.getenv("CHROMIUM"),
        args=["--use-angle=swiftshader","--enable-unsafe-swiftshader"] if os.getenv("SOFTWARE_GL") else [])
    page=browser.new_page(viewport={"width":1280,"height":800})
    if os.getenv("SOFTWARE_GL"):page.set_default_timeout(150000)
    errors=[]
    page.on("pageerror",lambda error:errors.append(str(error)))
    page.on("console",lambda msg:errors.append(msg.text[:500]) if msg.type=="error" else None)
    page.goto(Path("ReachLab.html").resolve().as_uri()+("#low" if low else ""))
    page.wait_for_function("document.body.dataset.ready||!document.querySelector('#error').hidden")
    key=page.keyboard.press
    click=lambda q:page.locator(q).evaluate("el=>el.click()")
    def field(name,x):
        page.locator("#slide-"+name).evaluate("""(e,n)=>{e.value=n;e.dispatchEvent(new Event('input',{bubbles:true}))}""",x)
    def draw(name,save=True):
        page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))")
        assert not errors,errors
        error=page.locator("#error").text_content()
        assert not error,error
        if os.getenv('QA_DIR') and save:
            out=Path(os.environ['QA_DIR'])
            out.mkdir(exist_ok=True)
            page.screenshot(path=str(out/(name+'.jpg')),type='jpeg',quality=92)
        print(name,flush=True)
    def apply():
        click("#apply")
        if page.locator("#config").evaluate('e=>e.open'):click("#apply")
        key('p')
    key('o')
    click('[data-truck="4250"]')
    apply()
    draw("cab")
    cameras=page.locator("#cameras").bounding_box()
    notice=page.locator("#runNotice").bounding_box()
    if notice:
        assert notice["y"]>=cameras["y"]+cameras["height"] or notice["x"]>=cameras["x"]+cameras["width"]
    assert '4250' in page.locator('#modelTitle').text_content()
    assert page.locator('[data-cam=Cab]').get_attribute("aria-pressed")=='true'
    assert page.locator('#reachAction').text_content()=='Buttons'
    for n in range(10):
        if n==0:
            assert page.locator('#inspectModel').is_visible()
            page.locator('#inspectModel').click()
        else:key('6')
        draw("view"+str(n), not low or n in (0,1,3,5,7,8))
        assert page.locator('[data-detail="'+str(n)+'"]').get_attribute("aria-pressed")=='true'
        if n==8:
            assert page.locator('#soloPart').text_content()=='Operator view'
            click('#soloPart')
            draw('operator')
            assert page.locator('#soloPart').get_attribute('aria-pressed')=='true'
            click('#soloPart')
            assert page.locator('#soloPart').get_attribute('aria-pressed')=='false'
        if n==7:
            click('#removePanels')
            draw("open")
            click("#soloPart")
            draw("internals")
            click("#soloPart")
            assert page.locator("#removePanels").get_attribute('aria-pressed')=='true' 
        if n in (1,2,3,4,5,6):
            click("#soloPart")
            draw("alt"+str(n), n==6)
            if n==6:
                for code in ('e','q'):
                    page.keyboard.down(code)
                    draw('4250-switch-'+code)
                    page.keyboard.up(code)
                    draw('4250-release-'+code,False)
    key("6")
    assert page.locator('[data-detail="0"]').get_attribute("aria-pressed")=='true'
    key("Escape")
    assert page.locator('#modelDetail').is_hidden()
    key("o")
    field("mass",1100)
    field("height",4.775)
    field("shift",.102)
    field("tilt",5)
    apply()
    key("6")
    draw("raised")
    click('[data-detail="5"]')
    key("r")
    draw("stress")
    readings=[page.locator('#strain'+s).text_content() for s in ['Left','Right','UpperPeak','LowerPeak','Hold']]
    print("Stress on 1100 kg load",readings,flush=True)
    assert page.locator('#strainPanel').is_visible()
    assert all('NaN' not in r and r and '—' not in r for r in readings)
    assert page.locator('#strainHold').text_content().endswith('MPa')
    key("r")
    key('Escape')
    for model in ('7500','4250'):
        key("o")
        click('[data-truck="'+model+'"]')
        apply()
        key('6')
        draw("switch"+model,False)
        assert model in page.locator('#modelTitle').text_content()
        assert page.locator('[data-detail="8"]').is_visible()==(model=='4250')
        if model=='7500':
            assert page.locator('#reachAction').text_content()=='Reach'
            for i,label in [(2,'Isolate'),(5,'Operator view'),(6,'Data plate'),(7,None)]:
                click('[data-detail="'+str(i)+'"]')
                draw('7500-'+str(i))
                if label:
                    assert page.locator('#soloPart').text_content()==label
                    click('#soloPart')
                    draw('7500-alt-'+str(i))
                    assert page.locator('#soloPart').get_attribute('aria-pressed')=='true'
                    click('#soloPart')
            key('6')
            assert page.locator('[data-detail="0"]').get_attribute('aria-pressed')=='true'
            key('Escape')
            key('1')
            draw('7500-cab')
        else:
            assert page.locator('#reachAction').text_content()=='Buttons'
            key('Escape')
    for n in '34512':
        key(n)
        draw("camera"+n, False)
    key("o")
    click('[data-loc="trailer"]')
    apply()
    key("2")
    draw("trailer",False)
    assert '4250' in page.locator('#modelTitle').text_content()
    assert page.locator('#dispatchButton').is_visible()
    assert not errors,errors
    print("PASS",flush=True)
    browser.close()
if __name__=='__main__':
    with sync_playwright() as engine:audit(engine, bool(os.getenv('LOW')))
