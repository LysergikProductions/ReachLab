// Optional smoke test. Install playwright-core and set CHROMIUM to the executable.
// node test/usb-browser.cjs ReachLab.html
const { chromium } = require('playwright-core')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function testUSB() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
  })
  try {
    const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
    const errors = []
    p.on('pageerror', e => errors.push(e.message))
    await p.addInitScript(() => {
      const fake = (index, n, m) => ({
        index, connected: true, id: 'Test hub ' + index, axes: Array(n).fill(0),
        buttons: Array.from({ length: m }, () => ({ pressed: false })),
      })
      window.pads = [fake(0, 2, 8), fake(1, 1, 0), fake(2, 0, 1)]
      Object.defineProperty(navigator, 'getGamepads', { value: () => window.pads, configurable: true })
    })
    await p.goto(pathToFileURL(process.argv[2] || 'ReachLab.html').href + '#low')
    if (await p.locator('#quickStart').count()) {
      await p.click('[data-start-truck="7500"]')
      await p.click('#startRun')
    }
    await p.waitForFunction(() => document.body.dataset.ready === 'yes' || !document.querySelector('#error').hidden)
    assert.equal(await p.isHidden('#error'), true)
    await p.keyboard.press('F9')
    await p.waitForSelector('#usbDialog[open]')
    assert.equal(await p.locator('#usbSave').isDisabled(), true)
    async function calibrate(i) {
      for (let j = 0; j < 3; ++j) {
        await p.evaluate(([a, b]) => { window.pads[a === 2 ? 1 : 0].axes[a === 2 ? 0 : a] = b - 1 }, [i, j])
        await p.click('#usbMark' + i + j)
      }
      await p.evaluate(a => { window.pads[a === 2 ? 1 : 0].axes[a === 2 ? 0 : a] = 0 }, i)
    }
    await calibrate(0)
    await calibrate(1)
    await p.waitForSelector('#usbSave:enabled')
    await p.click('#usbExtras summary')
    await p.selectOption('#usbSteering', '1')
    await p.selectOption('#usbPedal', '2')
    assert.equal(await p.locator('#usbSave').isDisabled(), true)
    await calibrate(2)
    await p.waitForSelector('#usbSave:enabled')
    await p.click('#usbSave')
    await p.waitForSelector('body.usbOn', { state: 'attached' })
    await p.evaluate(() => {
      window.pads[0].axes = [.85, .5]
      window.pads[1].axes[0] = -.75
      window.pads[2].buttons[0].pressed = true
    })
    await p.waitForFunction(() => document.querySelector('#usbReadout').textContent === 'T +84% · L +47%')
    await p.waitForFunction(() => Math.abs(parseInt(document.querySelector('#steer').textContent.replace(/[^0-9]/g, ''), 10)) >= 1)
    await p.keyboard.press('p')
    await p.waitForSelector('body.paused', { state: 'attached' })
    await p.keyboard.press('p')
    await p.waitForFunction(() => document.querySelector('#usbReadout').textContent === 'Centre controls')
    await p.evaluate(() => {
      window.pads[0].axes = [0, 0]
      window.pads[1].axes[0] = 0
      window.pads[2].buttons[0].pressed = false
    })
    await p.waitForFunction(() => document.querySelector('#usbReadout').textContent === 'T 0% · L 0%')
    await p.evaluate(() => window.pads.pop())
    await p.waitForSelector('body.paused:not(.usbOn)', { state: 'attached' })
    assert.deepEqual(errors, [])
    assert.equal(await p.isHidden('#error'), true)
    console.log('PASS · USB calibration, three simulated devices, steering, neutral interlock and disconnect')
  } finally { await browser.close() }
}
testUSB().catch(e => { console.error(e); process.exitCode = 1 })
