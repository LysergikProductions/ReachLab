"""Check per-truck cab controls in the standalone HTML with offline Chromium.

Set CHROMIUM to a custom executable or REACHLAB to a different build.
"""
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
build = Path(os.getenv('REACHLAB', root / 'ReachLab.html')).resolve()
fields = ['cabFov', 'turnForwardSpeed', 'turnReverseSpeed', 'turnCooldown']
defaults = {'5500': [85, 0.3, 1.5, 0.8], '7500': [77, 1.5, 3, 0.8], '4250': [77, 1.5, 3, 0.8]}
custom = {'5500': [91, 0.4, 1.1, 0], '7500': [79, 2.2, 3.1, 0.9], '4250': [72, 1.8, 2.6, 1.2]}
turn = {'5500': True, '7500': False, '4250': False}
errors, remote = [], []

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'), args=[
        '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    page = browser.new_page(viewport={'width': 1152, 'height': 720}, offline=True)
    page.set_default_timeout(150000)
    page.on('pageerror', lambda exc: errors.append(exc.stack))
    page.on('request', lambda req: remote.append(req.url) if req.url.startswith(('http:', 'https:')) else None)
    page.add_init_script("""
        let frames=[], ms=1000
        performance.now=()=>ms
        window.requestAnimationFrame=f=>frames.push(f)
        window.next=dt=>{
            ms+=dt*1000
            for (const f of frames.splice(0)) f(ms)
            const error=document.getElementById('error')
            if (!error.hidden) throw Error(error.textContent)
        }
    """)
    el = page.locator

    def tick():
        page.evaluate('next(.04)')
        assert not errors, errors

    def ready():
        page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",
                               polling=100)
        tick()

    def click(selector):
        el(selector).evaluate('e=>e.click()')

    def edit(name, value):
        el('#' + name).evaluate("""(e, v)=>{
            e.value=v
            e.dispatchEvent(new Event('input',{bubbles:true}))
            e.dispatchEvent(new Event('change',{bubbles:true}))
        }""", value)

    def live(model, fov):
        assert model in el('#modelTitle').text_content()
        assert el('#autoLookQuick').is_checked() == turn[model], model
        assert el('#fovQuick').input_value() == str(fov)
        assert el('#fovQuickValue').text_content() == f'{fov}°'

    def setup():
        click('#setup')
        assert el('#config').is_visible()

    def select(model, expected):
        click(f'[data-truck="{model}"]')
        assert model in el('#setupModel').text_content()
        values = page.evaluate("ids=>ids.map(id=>document.getElementById(id).valueAsNumber)", fields)
        assert values == expected, (model, values, expected)
        labels = page.evaluate("ids=>ids.map(id=>document.getElementById(id).labels[0].textContent)", fields[1:3])
        assert labels == (['Toward tractor', 'Toward forks'] if model == '5500'
                          else ['Rear → forward', 'Forward → rear']), labels
        assert el('#autoLook').is_checked() == turn[model], model
        outputs = page.evaluate("ids=>ids.map(id=>document.getElementById(id).textContent)",
                                ['fovValue'] + [name + 'Value' for name in fields[1:]])
        fov, forward, reverse, cooldown = expected
        assert outputs == [f'{fov}°', f'{forward:.1f} km/h', f'{reverse:.1f} km/h', f'{cooldown:.1f} s'], outputs

    def apply(model, fov):
        click('[data-loc="open"]')
        if el('#startEmpty').is_enabled():
            click('#startEmpty')
        click('#apply')
        tick()
        assert el('#config').is_hidden()
        live(model, fov)

    page.goto(build.as_uri() + '#low')
    ready()
    live('5500', 85)
    setup()
    for model, expected in defaults.items():
        select(model, expected)
        live('5500', 85)
    click('#config .buttons .exit')
    tick()
    live('5500', 85)
    print('Default FOV, auto-turn settings, direction labels and Cancel passed', flush=True)

    for model, profile in custom.items():
        setup()
        select(model, defaults[model])
        if model != '4250':
            click('#autoLook')
            turn[model] = not turn[model]
        for name, value in zip(fields, profile):
            edit(name, value)
        select(model, profile)
        apply(model, profile[0])
        print(model, 'custom FOV, forward, reverse and cooldown', *profile, flush=True)

    page.reload()
    ready()
    live('5500', custom['5500'][0])
    setup()
    for model, profile in custom.items():
        select(model, profile)
    apply('4250', custom['4250'][0])
    click('#fovButton')
    click('#fovPanel .resetFov')
    live('4250', 77)
    click('#autoLookQuick')
    turn['4250'] = True
    edit('fovQuick', 74)
    live('4250', 74)
    click('#fovButton')
    setup()
    select('4250', [74, *custom['4250'][1:]])
    select('7500', custom['7500'])
    select('5500', custom['5500'])
    click('#config .resetFov')
    select('5500', [85, *custom['5500'][1:]])
    live('4250', 74)
    click('#config .buttons .exit')
    tick()
    live('4250', 74)
    setup()
    select('5500', [85, *custom['5500'][1:]])
    apply('5500', 85)
    print('Reload, independent quick edits and both FOV reset buttons passed', flush=True)

    # Simulate a user upgrading from a build with one shared camera preference.
    legacy = [81, 1.6, 3.4, 1.1]
    page.evaluate("""prefs=>{
        localStorage.clear()
        for (const [key,value] of Object.entries(prefs)) localStorage.setItem('reachlab.'+key,value)
    }""", dict(zip(fields, legacy), autoLook=False))
    turn = dict.fromkeys(defaults, False)
    page.reload()
    ready()
    live('5500', 85)
    setup()
    select('5500', [*defaults['5500'][:3], legacy[3]])
    select('7500', legacy)
    select('4250', legacy)
    apply('4250', legacy[0])
    assert not remote and not errors, (remote, errors)
    print('Legacy settings preserved on 7500 and 4250. 5500 keeps the toggle and cooldown with its own FOV and speeds.')
    browser.close()
