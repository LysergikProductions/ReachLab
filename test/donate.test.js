import test from 'node:test'
import assert from 'node:assert/strict'
import { openPayPal, payPalPage, payPalUrl } from '../src/donate.js'

test('Support uses the fixed CAD destination and leaves amount and frequency to PayPal', () => {
  const url = new URL(payPalUrl)
  assert.equal(payPalPage, 'https://www.paypal.com/donate/')
  assert.equal(url.origin + url.pathname, payPalPage)
  assert.equal(url.username + url.password + url.hash, '')
  assert.deepEqual([...url.searchParams.keys()].sort(), ['business','currency_code','item_name','no_recurring'])
  assert.equal(url.searchParams.get('currency_code'), 'CAD')
  assert.equal(url.searchParams.get('business'), 'Q6FZGHZSE6P7S')
  assert.equal(url.searchParams.get('no_recurring'), '0')
  assert.match(url.searchParams.get('item_name'), /ReachLab/)
})

test('A new tab has no opener or referrer when checkout begins', () => {
  let target, policy
  const tab = {
    opener: {},
    document: {
      createElement(tag) { return {tag} },
      head: { append(meta) { policy = meta } }
    },
    location: {
      replace(url) {
        assert.equal(tab.opener, null)
        assert.deepEqual(policy, {tag:'meta', name:'referrer', content:'no-referrer'})
        target = url
      }
    },
  }
  assert.equal(openPayPal({open(url, name) {
    assert.equal(url, 'about:blank')
    assert.equal(name, '_blank')
    return tab
  }}), true)
  assert.equal(target, payPalUrl)
})

test('Blocked popups and failed navigations leave the original simulator intact', () => {
  assert.equal(openPayPal({open: () => null}), false)
  assert.equal(openPayPal({open: () => { throw new Error('blocked') }}), false)
  let closed = false
  const tab = {
    get document() { throw new Error('tab unavailable') },
    close() { closed = true },
  }
  assert.equal(openPayPal({open: () => tab}), false)
  assert.ok(closed)
})
