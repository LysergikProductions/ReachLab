// One fixed public checkout destination. Never include a run, a controller
// identifier, an amount, or a value supplied by a URL or a saved preference.
export const payPalPage = 'https://www.paypal.com/donate/'
export const payPalUrl = payPalPage + '?' + new URLSearchParams({
  business: 'Q6FZGHZSE6P7S',
  no_recurring: '0',
  item_name: 'Your support helps me keep building ReachLab, a free, open-source forklift simulator. Thank you!',
  currency_code: 'CAD',
})

// A blank tab lets us detect blocked popups and detach the opener before
// the browser navigates. Launching a tab says nothing about a payment.
export function openPayPal(browser = window) {
  let tab
  try {
    tab = browser.open('about:blank', '_blank')
    if (!tab || tab.closed) return false
    tab.opener = null
    const policy = tab.document.createElement('meta')
    policy.name = 'referrer'
    policy.content = 'no-referrer'
    tab.document.head.append(policy)
    tab.location.replace(payPalUrl)
    return true
  } catch {
    try { tab?.close() } catch {}
    return false
  }
}

export function wireSupport(beforeOpen = () => {}) {
  const dialog = document.getElementById('supportDialog')
  const show = document.getElementById('showSupportUrl')
  const destination = document.getElementById('supportUrl')
  const status = document.getElementById('supportStatus')
  const launch = document.getElementById('continuePayPal')
  let action = 0
  document.getElementById('supportDomain').textContent = payPalPage
  destination.textContent = payPalUrl
  show.onchange = () => { destination.hidden = !show.checked }

  for (const trigger of document.querySelectorAll('#supportDevelopment, #headerSupport')) trigger.onclick = () => {
    beforeOpen()
    ++action
    status.textContent = ''
    show.checked = false
    destination.hidden = true
    // Give the native dialog a return target even on touch or programmatic activation.
    trigger.focus({preventScroll: true})
    dialog.showModal()
    dialog.querySelector('.body').scrollTop = 0
  }
  launch.onclick = () => {
    if (launch.disabled || !dialog.open) return
    ++action
    if (openPayPal()) {
      launch.disabled = true
      setTimeout(() => { launch.disabled = false }, 900)
      status.textContent = 'Continue in the PayPal tab.'
    } else {
      status.textContent = 'Couldn’t open PayPal. Use Copy link instead.'
    }
  }
  document.getElementById('copyPayPal').onclick = async () => {
    if (!dialog.open) return
    const request = ++action
    try {
      await navigator.clipboard.writeText(payPalUrl)
      if (request === action && dialog.open) status.textContent = 'PayPal link copied.'
    } catch {
      // Local-file tabs can lack clipboard access. Keep manual copy available.
      if (request !== action || !dialog.open) return
      show.checked = true
      destination.hidden = false
      destination.focus()
      const range = document.createRange()
      range.selectNodeContents(destination)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
      status.textContent = 'Automatic copy is unavailable. Copy the selected link manually.'
    }
  }
  document.getElementById('closeSupport').onclick = () => dialog.close()
}
