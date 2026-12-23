"""Exercise the standalone build with Chromium touch input and no network.
Install Python Playwright and Chromium. CHROMIUM, REACHLAB, PREVIEWS optional.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
build = Path(os.getenv('REACHLAB', root / 'ReachLab.html')).resolve()
out = os.getenv('PREVIEWS')
errors, remote = [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
    ctx = browser.new_context(viewport={'width':390,'height':844}, device_scale_factor=2,
        is_mobile=True, has_touch=True, user_agent=pw.devices['Pixel 5']['user_agent'])
    ctx.set_offline(True)
    page = ctx.new_page()
    page.set_default_timeout(120000)
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('request',lambda req:remote.append(req.url) if req.url.startswith(('http:','https:')) else None)
    cdp = ctx.new_cdp_session(page)
    page.add_init_script("""let queue=[], ms=1000
    performance.now=()=>ms
    window.requestAnimationFrame=f=>queue.push(f)
    window.next=dt=>{ms+=dt*1000;for(let f of queue.splice(0))f(ms)
      if(!document.querySelector('#error').hidden)throw Error(document.querySelector('#error').textContent)}
    """)
    page.goto(build.as_uri())
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",polling=100)
    def tick(dt=.04):
        while True:
            page.evaluate('t=>next(t)', min(.45,dt))
            assert not errors,errors
            dt -= .45
            if dt < 1e-6: break
    def txt(id):
        return page.locator('#'+id).text_content().strip()
    def point(sel):
        el = page.locator(sel)
        el.evaluate("b=>b.scrollIntoView({block:'nearest'})")
        box = el.bounding_box()
        assert box,sel
        x,y = box['x']+box['width']/2, box['y']+box['height']/2
        assert el.evaluate('(b,[x,y])=>b.contains(document.elementFromPoint(x,y))',[x,y]),(sel,x,y)
        return {'x':x,'y':y}
    def tap(sel):
        page.touchscreen.tap(**point(sel))
        tick()
    def contact(event,*keys):
        pts = [dict(id=i+1,**point('[data-hold='+key+']')) for i,key in enumerate(keys)]
        cdp.send('Input.dispatchTouchEvent', dict(type='touch'+event,touchPoints=pts))
        # Chromium can acknowledge cancellation before pointercancel runs.
        # Wait for the real input state before advancing the manual clock.
        if event in ('Cancel','End'):
            page.wait_for_function("!document.querySelector('#touchHud [data-hold].pressed')",
                                   polling=20, timeout=5000)
    def hold(sec,*keys,cancel=False):
        contact('Start',*keys)
        assert page.locator('#touchHud .pressed').count()==len(keys),keys
        tick(sec)
        contact('Cancel' if cancel else 'End')
        tick(.39)
        assert page.locator('#touchHud .pressed').count()==0
    def fingers(event,*points):
        data=[dict(id=i+1,x=x,y=y) for i,(x,y) in enumerate(points)]
        cdp.send('Input.dispatchTouchEvent',dict(type='touch'+event,touchPoints=data))
        if event in ('Cancel','End'):
            page.wait_for_function("!document.querySelector('#travelRail.driving')",polling=20,timeout=5000)
    def lever_at(percent):
        # The compositor may coalesce consecutive motion events until
        # the next display refresh. Advance the manual solver only after
        # the new lever position has reached the pointer handler.
        page.wait_for_function("p=>document.querySelector('#leverThumb').textContent===p",
                               arg=str(percent)+'%',polling=15,timeout=5000)
    def check_buttons(selector):
        failed = page.locator(selector+' button').evaluate_all("""bs=>bs.filter(b=>{
            const r=b.getBoundingClientRect()
            return r.width && (r.width<36 || r.height<36 || r.left<0 || r.right>innerWidth+.5 ||
                r.top<0 || r.bottom>innerHeight+.5 || b.scrollWidth>b.clientWidth+2 ||
                !b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
        }).map(b=>[b.id || b.textContent || b.className,b.offsetWidth,b.offsetHeight])""")
        assert not failed, (page.viewport_size,failed)
    def capture(name):
        print(name,*[txt(id) for id in ('touchModel','touchGear','touchSpeed','touchAngle','touchLift','touchCue')],flush=True)
        if out:
            Path(out).mkdir(parents=True,exist_ok=True)
            page.screenshot(path=str(Path(out)/(name+'.png')),scale='css')
    def rotate(w,h):
        page.set_viewport_size(dict(width=w,height=h))
        page.wait_for_timeout(200)
        tick()
        check_buttons('#touchHud')
    def select(model):
        tap('#touchTruck')
        tap('#truckChoice [data-truck="'+model+'"]')
        tap('#scenes [data-loc="open"]')
        if page.locator('#startEmpty:visible:enabled').count(): tap('#startEmpty')
        tap('#apply')
        tick(.18)
        assert txt('touchModel')==model
        assert txt('touchForward')==('Truck' if model=='5500' else 'Forks')
        assert txt('touchReverse')==('Forks' if model=='5500' else 'Truck')

    tick(0)
    tick()
    assert page.locator('body.rlTouch').count() and txt('touchModel')=='5500'
    assert txt('clockButton')=='120 TPS'
    assert page.locator('#disc').is_visible() and page.locator('#travelRail').is_visible()
    tap('#touchWire')
    assert txt('touchWire')=='Align',txt('touchWire')
    tick(1.2)
    assert txt('touchWire')=='Locked',txt('touchWire')
    check_buttons('#touchHud')
    capture('touch-wire')
    tap('#touchWire')
    assert txt('touchWire')=='Wire'
    check_buttons('#touchHud')
    tap('#touchMore')
    check_buttons('#touchMenu')
    tap('#touchMenu [data-sheet=cargo]')
    tap('#dispatchDocks [data-door="5"]')
    tap('#dispatchMap > :first-child')
    assert 'Pallet 01' in txt('dispatchUnit')
    tap('#dispatchDocks [data-door="11"]')
    tap('#dispatchMap > :nth-child(2)')
    assert txt('chepStackName')=='Stack 02'
    tap('#touchMenu .exit')
    tap('#touchMeters')
    for mode in ('wheel','mass','battery'):
        tap('[data-reading='+mode+']')
        assert page.locator('#'+mode+'Data').is_visible()
    tap('#touchMenu .exit')
    tap('#touchCamera')
    check_buttons('#touchMenu')
    assert not page.locator('[data-view=Forks]').is_visible()
    tap('[data-view=Cab]')
    tick()
    hold(1.62,'ArrowUp')
    assert 'gates' in txt('touchCue'),txt('touchCue')
    tap('#touchGate')
    tick(.48)
    assert page.locator('#touchPick').is_enabled(),txt('touchCue')
    tick(.42)
    assert page.locator('#touchGates').is_visible() and txt('touchGates')=='Gates open'
    assert txt('touchCue')=='Tap 2 boxes',txt('touchCue')
    assert txt('leverThumb')=='Locked'
    capture('pick')
    # Aim at the two visible front faces. The right-hand one overlaps the
    # joystick zone. An empty tap and a cancelled contact cannot take a box.
    r=page.locator('#scene').bounding_box()
    def carton(x,y):
        return r['x']+r['width']*x,r['y']+r['height']*y
    page.touchscreen.tap(*carton(.08,.55))
    fingers('Start',carton(.76,.52))
    fingers('Cancel')
    tick()
    assert txt('pickCount')=='0 / 12'
    page.touchscreen.tap(*carton(.76,.52))
    tick()
    assert txt('pickCount')=='1 / 12' and txt('touchCue')=='Tap 1 box',txt('toast')
    page.touchscreen.tap(*carton(.48,.49))
    tick()
    assert txt('pickCount')=='2 / 12'
    tap('#touchGate')
    tick(.43)
    assert page.locator('#touchGates').is_hidden()
    hold(2.6,'ArrowDown')
    tap('#touchMore')
    tap('#touchLayout')
    assert page.locator('#disc').is_hidden() and page.locator('#touchPick').is_visible()
    contact('Start','KeyW')
    tick(.68)
    assert txt('touchGear')=='F' and float(txt('touchSpeed'))>.4
    assert txt('pickLock')=='Gripping'
    contact('End')
    hold(.9,'Space')
    contact('Start','KeyL','KeyW')
    tick(.6)
    assert txt('touchGear')=='F' and float(txt('touchSpeed'))>.4
    assert txt('pickLock')=='Released'
    capture('release')
    contact('Cancel')
    tick(.45)
    assert page.locator('#touchRelease').get_attribute('aria-pressed')=='false'
    assert txt('pickLock')=='Ready'
    print('Order workflow passed',flush=True)
    tap('#touchMore')
    tap('#touchLayout')
    for model in ('5500','7500','4250'):
        select(model)
        rotate(320,568)
        rotate(568,320)
        rotate(667,375)
        rotate(844,390)
        wheel=page.locator('#disc').bounding_box()
        assert wheel and txt('leverThumb')=='Drag'
        def rim(x,y):
            return (wheel['x']+wheel['width']*x,wheel['y']+wheel['height']*y)
        # Steer and operate the analogue handle with separate thumbs.
        # Begin in the unobstructed scene, well outside the visible rail.
        fingers('Start',(596,214),rim(.5,.20))
        fingers('Move',(596,175),rim(.81,.51))
        lever_at(50)
        tick(.44)
        assert txt('leverThumb')=='50%' and txt('touchAngle')!='0°',(txt('leverThumb'),txt('touchAngle'))
        assert txt('touchGear')=='F' and float(txt('touchSpeed'))>0
        capture('wheel-'+model)
        fingers('Move',(596,314),rim(.81,.51))
        lever_at(100)
        tick(.05)
        assert txt('dirtext')=='Plugging',txt('dirtext')
        fingers('Cancel')
        tick(.04)
        assert txt('leverThumb')=='Drag' and txt('dirtext')=='Coasting',txt('dirtext')
        hold(1.5,'Space')
        tap('#touchCentre')
        tick(1.3)
        assert txt('touchAngle')=='0°'
        r=point('#travelRail')
        fingers('Start',(r['x'],r['y']))
        fingers('Move',(r['x'],r['y']+83))
        lever_at(100)
        tick(.4)
        assert txt('touchGear')=='R' and txt('leverThumb')=='100%'
        fingers('End')
        tick(.04)
        assert txt('leverThumb')=='Drag' and txt('dirtext')=='Coasting'
        hold(1.5,'Space')
        # Braking with the other thumb must disarm a held joystick.
        fingers('Start',(596,214))
        fingers('Move',(596,120))
        lever_at(100)
        brake=point('#touchBrake')
        fingers('Start',(596,120),(brake['x'],brake['y']))
        tick(.12)
        assert txt('leverThumb')=='Locked'
        fingers('End')
        tick(.2)
        assert txt('leverThumb')=='Drag' and float(txt('touchSpeed'))<.2
        print(model,'wheel, simultaneous 50% travel, plug, cancel, reverse and release passed',flush=True)
        tap('#touchMore')
        tap('#touchLayout')
        contact('Start','KeyW')
        tick(1.15)
        contact('End')
        tap('#touchFine')
        assert page.locator('#touchFine').get_attribute('aria-pressed')=='true'
        contact('Start','KeyW')
        tick(.1)
        assert txt('dirtext')=='Coasting' and float(txt('touchSpeed'))>2
        contact('End')
        contact('Start','KeyS')
        tick(.1)
        assert txt('dirtext')=='Plugging'
        contact('End')
        tap('#touchFine')
        hold(1.6,'Space')
        assert float(txt('touchSpeed'))<.2
        print(model,'touch Fine roll-down, plug and brake passed',flush=True)
        hold(1.12,'KeyW','KeyD','ArrowUp',cancel=True)
        capture('drive-'+model)
        assert txt('touchGear')=='F' and float(txt('touchSpeed'))>0
        assert txt('touchAngle')!='0°' and float(txt('touchLift').split()[0])>.22
        hold(1.5,'Space')
        assert float(txt('touchSpeed'))<.2
        tap('#touchCentre')
        tick(1.3)
        assert txt('touchAngle')=='0°'
        if model!='5500':
            start = [txt(k) for k in ('shift','tilt','reach')]
            hold(.8,'ArrowRight','KeyZ',*(['KeyE'] if model=='7500' else []))
            end = [txt(k) for k in ('shift','tilt','reach')]
            print('hydraulics',model,start,end,flush=True)
            assert start[0]!=end[0] and start[1]!=end[1]
            assert (start[2]!=end[2])==(model=='7500')
        contact('Start','KeyS','KeyA')
        tick(.68)
        assert txt('touchGear')=='R'
        rotate(390,844)
        assert not page.locator('#touchHud .pressed').count()
        contact('End')
        tap('#touchPause')
        assert page.locator('body.paused').count()
        tap('#touchPause')
        assert not page.locator('body.paused').count()
        tap('#touchMore')
        tap('#touchLayout')
        capture('portrait-'+model)
    assert not remote and not errors,(remote,errors)
    print('Touch driving, order picking, cancellation, rotation and hydraulics passed offline.')
    browser.close()
