"""Test optional support in the offline build. Requires Playwright for Python.
Set CHROMIUM and REACHLAB to override the browser executable and local HTML.
"""
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from playwright.sync_api import sync_playwright
from launch import start_run

root = Path(__file__).resolve().parents[1]
build = Path(os.getenv('REACHLAB', root/'ReachLab.html')).resolve()
errors, remote = [], []
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM'),
        args=['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'])
    ctx = browser.new_context(viewport={'width':1280, 'height':800}, service_workers='block')
    ctx.route('**/*', lambda route: route.abort() if route.request.url.startswith(('http:', 'https:')) else route.continue_())
    ctx.on('request', lambda r: remote.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    ctx.set_offline(True)
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.set_default_timeout(120000)
    # No real checkout tab, network or system clipboard. Render the first frame only.
    page.add_init_script("""
        const frames = []
        window.requestAnimationFrame = cb => frames.push(cb)
        window.drawOnce = () => frames.splice(0).forEach(cb => cb(performance.now()))
        window.probe = {opens:[], links:[], copies:[], deny:false, block:false}
        Object.defineProperty(navigator, 'clipboard', {value:{async writeText(url) {
            if (probe.deny) throw new DOMException('Denied', 'NotAllowedError')
            probe.copies.push(url)
        }}})
        document.execCommand = () => false
        window.open = (url, target) => {
            probe.opens.push([url, target])
            if (probe.block) return null
            const tab = {opener:window, document:document.implementation.createHTMLDocument(),
                close() {}, location:{replace(dest) {
                    probe.links.push([dest, tab.opener===null,
                        tab.document.querySelector('meta[name=referrer]')?.content])
                }}}
            return tab
        }
    """)
    page.goto(build.as_uri()+'#low')
    start_run(page)
    page.evaluate('drawOnce()')
    el = page.locator
    def click(selector):
        el(selector).evaluate('e=>e.click()')
    def status():
        return el('#supportStatus').text_content().strip()
    assert el('#error').is_hidden(), el('#error').text_content()
    assert el('#supportDevelopment').is_hidden() and el('#supportDialog').is_hidden()
    assert 'paypal' not in el('body').inner_text().lower()
    el('#headerSupport').click()
    assert el('#supportDialog').is_visible() and el('#manual').is_hidden()
    assert not page.evaluate('probe.opens') and not remote
    page.keyboard.press('Escape')
    assert not el('dialog[open]').count()
    page.keyboard.press('h')
    assert el('#supportDevelopment').is_visible() and el('#supportDialog').is_hidden()
    click('#supportDevelopment')
    assert el('#supportDialog').is_visible() and el('#supportUrl').is_hidden()
    assert el('#supportDialog .exit:focus').count() == 1
    assert 'All features stay free' in el('#supportIntro').inner_text()
    assert el('#supportDomain').text_content() == 'https://www.paypal.com/donate/'
    assert el('#supportStatus').get_attribute('role') == 'status'
    for width, height in [(1280,800),(390,730),(360,530),(760,360)]:
        page.set_viewport_size({'width':width,'height':height})
        assert el('#continuePayPal').evaluate('b=>b.scrollWidth <= b.clientWidth + 1')
        assert el('#supportDialog .body').evaluate('b=>b.scrollWidth <= b.clientWidth + 1')
    page.set_viewport_size({'width':1280,'height':800})
    assert not el('#showSupportUrl').is_checked()
    click('#showSupportUrl')
    assert el('#supportUrl').is_visible()
    url = el('#supportUrl').evaluate("e=>(e.value ?? e.textContent).trim()")
    dest = urlsplit(url)
    assert (dest.scheme, dest.netloc, dest.path, dest.fragment) == ('https', 'www.paypal.com', '/donate/', '')
    params = parse_qs(dest.query, keep_blank_values=True, strict_parsing=True)
    message, = params.pop('item_name')
    assert 'ReachLab' in message
    assert params == {'business':['Q6FZGHZSE6P7S'], 'currency_code':['CAD'], 'no_recurring':['0']}
    click('#copyPayPal')
    assert page.evaluate('probe.copies') == [url] and 'copied' in status().lower()
    click('#showSupportUrl')
    assert el('#supportUrl').is_hidden()
    page.evaluate('probe.deny = true')
    click('#copyPayPal')
    assert page.evaluate('probe.copies') == [url] and status() and 'copied' not in status().lower()
    assert el('#supportUrl').is_visible() and page.evaluate('getSelection().toString()') == url
    assert page.evaluate('probe.opens') == [] and not remote
    page.keyboard.press('Escape')
    assert el('#supportDialog').is_hidden() and el('#manual').is_visible()
    assert page.evaluate("document.activeElement.id") == 'supportDevelopment'
    click('#supportDevelopment')
    page.evaluate('probe.block = true')
    click('#continuePayPal')
    assert not page.evaluate('probe.links') and 'copy' in status().lower()
    assert el('#continuePayPal').is_enabled()
    click('#closeSupport')
    click('#supportDevelopment')
    assert el('#supportUrl').is_hidden() and not status()
    page.evaluate('probe.block = false')
    el('#continuePayPal').evaluate('e=>{e.click(); e.click()}')
    assert page.evaluate('probe.opens') == [['about:blank', '_blank']]*2
    assert page.evaluate('probe.links') == [[url, True, 'no-referrer']]
    assert el('#continuePayPal').is_disabled()
    page.wait_for_function("!document.querySelector('#continuePayPal').disabled", polling=25, timeout=5000)
    click('#closeSupport')
    page.keyboard.press('Escape')
    assert el('dialog[open]').count() == 0
    # Reopen in the touch layout. Its Help menu is the only support entry.
    page.goto('about:blank')
    page.set_viewport_size({'width':390,'height':730})
    page.goto(build.as_uri()+'#touch')
    start_run(page)
    page.evaluate('drawOnce()')
    assert el('body.rlTouch').count() == 1 and el('#headerSupport').is_hidden()
    el('#touchMore').click()
    el('#touchMenu [data-click="help"]').click()
    el('#supportDevelopment').click()
    assert el('#supportDialog').is_visible() and el('#manual').is_visible()
    assert not page.evaluate('probe.opens')
    assert len(ctx.pages)==1 and not errors and not remote, (errors, remote)
    browser.close()
print('Offline support passed. Desktop header, desktop and mobile Help, disclosure, copy, denied clipboard, blocked tab, double click, safe destination and dismissal verified.')
