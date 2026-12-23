"""Compare two offline builds in the same Chromium installation.

Usage: python qa/desktop-parity.py path/to/previous.html [path/to/current.html]
Install Playwright for Python and Chromium. Set CHROMIUM for a custom executable
and optionally PREVIEWS to retain both sets of diagnostic PNGs.
"""
import os
import sys
from hashlib import sha256
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PROFILES = [
    # label, viewport, touch, low graphics
    ('desktop', 1366, 768, False, False),
    ('narrow', 720, 540, False, True),
    ('touch-laptop', 1440, 900, True, False),
]

# Keep browser input real, but advance exactly the same number of simulation
# ticks for each build. Wait for the bundled fonts before taking any captures.
CLOCK = """
    let queue = [], ms = 1000
    performance.now = () => ms
    window.requestAnimationFrame = f => queue.push(f)
    window.tick = dt => {
        ms += dt * 1000
        for (const f of queue.splice(0)) f(ms)
        if (!document.querySelector('#error').hidden)
            throw Error(document.querySelector('#error').textContent)
    }
"""

# Check visible hit targets as well as the rendered scene. Include backing
# buffer sizes, which catch accidental high-DPI or low-graphics changes.
LAYOUT = """
    () => Array.from(document.querySelectorAll(
      'canvas, header, footer, button, input, select, #drive, #telemetry, #pickPanel, dialog'
    )).filter(e => e.getClientRects().length && getComputedStyle(e).visibility === 'visible')
      .map(e => {
        const {x,y,width,height} = e.getBoundingClientRect()
        return [e.tagName, e.id || e.dataset.cam || e.dataset.page || '',
                e.getAttribute('aria-label'), e.getAttribute('aria-pressed'),
                x, y, width, height, e.width, e.height, e.disabled, e.checked]
      })
"""


def run(browser, build, profile, label):
    name, width, height, touch, low = profile
    errors, result = [], {}
    page = browser.new_page(viewport=dict(width=width, height=height),
                            is_mobile=False, has_touch=touch, offline=True)
    page.set_default_timeout(180000)
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.add_init_script(CLOCK)
    page.goto(build.resolve().as_uri() + ('#low' if low else ''))
    page.wait_for_function("document.body.dataset.ready || !document.querySelector('#error').hidden",
                           polling=100)

    def tick(dt=.04):
        page.evaluate('dt => tick(dt)', dt)
        assert not errors, errors

    def snapshot(stage, pixels=False):
        assert not page.locator('body.rlTouch').count(), (name, stage, 'mobile UI activated')
        result[stage] = page.evaluate(LAYOUT)
        if pixels:
            image = page.screenshot(animations='disabled')
            result[stage+'-pixels'] = sha256(image).hexdigest()
            if os.getenv('PREVIEWS'):
                out = Path(os.environ['PREVIEWS'])
                out.mkdir(exist_ok=True, parents=True)
                (out / f'{label}-{name}-{stage}.png').write_bytes(image)

    try:
        tick(0)
        assert page.locator('#touchHud, #touchMenu, #touchHelp').count() == 0, name
        result['viewport'] = page.locator('meta[name=viewport]').get_attribute('content')
        page.evaluate('document.fonts.ready')
        # Poll at zero simulation time until the first worker result is visible.
        page.wait_for_function("""() => {
            tick(0)
            return !document.querySelector('#forecast').classList.contains('computing')
        }""", polling=100)
        assert page.evaluate('navigator.maxTouchPoints > 0') == touch
        assert page.locator('#boot').is_hidden()
        assert page.locator('#modelTitle').text_content().startswith('ReachWorks 5500')
        snapshot('cab', True)
        page.keyboard.press('h')
        assert page.locator('#manual').is_visible()
        snapshot('help')
        page.keyboard.press('Escape')
        page.keyboard.press('o')
        assert page.locator('#config').is_visible()
        assert page.locator('#low').is_checked() == low
        snapshot('setup')
        page.keyboard.press('Escape')
        tick()
        page.keyboard.press('2')
        tick()
        assert page.locator('[data-cam="Orbit"].active').count()
        snapshot('orbit')
        if name == 'desktop':
            page.mouse.move(width // 2, height // 2)
            page.mouse.down()
            page.mouse.move(width // 2 + 60, height // 2 - 35)
            page.mouse.up()
            tick()
            snapshot('drag', True)
            page.keyboard.press('1')
            tick()
            page.keyboard.down('w')
            page.keyboard.down('d')
            page.keyboard.down('ArrowUp')
            for _ in range(3):
                tick(.35)
            state = page.evaluate("""() => ['direction','speed','steer','lift','timer']
                .map(id => document.getElementById(id).textContent)""")
            assert state[0] == 'F' and float(state[1]) > 0, state
            assert float(state[2].rstrip('°')) != 0 and float(state[3].split()[0]) > .17, state
            result['drive'] = state
            for key in ('w','d','ArrowUp'):
                page.keyboard.up(key)
            page.keyboard.down('Space')
            for _ in range(4):
                tick(.4)
            page.keyboard.up('Space')
            assert page.locator('#direction').text_content() == 'N'
        assert not errors, errors
        print(label, name, f'{width}×{height}', result['cab-pixels'][:16],
              result.get('drive',''), flush=True)
        return result
    finally:
        page.close()


def check(previous, current):
    with sync_playwright() as pw:
        # Use a single raster thread for both builds. Parallel painting can
        # round the same tiny scaled edges differently on repeated loads.
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
            args=['--num-raster-threads=1','--disable-partial-raster','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader'])
        for profile in PROFILES:
            reference = run(browser, previous, profile, 'reference')
            candidate = run(browser, current, profile, 'candidate')
            changed = [key for key in reference if reference[key] != candidate.get(key)]
            if changed and all(key.endswith('-pixels') for key in changed):
                # Chromium can round an edge on a scaled keycap differently
                # even when loading the same file twice. Resample once and
                # require a byte-identical screenshot pair. No fuzzy match.
                print(profile[0], 'checking raster reproducibility', flush=True)
                repeat = run(browser, previous, profile, 'reference-repeat')
                if candidate == repeat:
                    continue
                again = run(browser, current, profile, 'candidate-repeat')
                if again in (reference, repeat):
                    continue
            assert not changed, (profile[0], changed)
        browser.close()
    print('Desktop parity passed. Initial cab images, control positions, dialogs, mouse and keyboard matched.')


if __name__ == '__main__':
    if len(sys.argv) not in (2,3):
        raise SystemExit(__doc__)
    check(Path(sys.argv[1]), Path(sys.argv[2]) if len(sys.argv)==3 else ROOT/'ReachLab.html')
