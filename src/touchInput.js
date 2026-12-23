// Decide once, before creating the renderer. Resizing a desktop window or
// plugging a touchscreen into a laptop must not replace the desktop HUD.
export function touchDevice(nav, media, screen, hash = '') {
  if (hash === '#desktop') return false
  if (hash === '#touch') return true
  const ua = nav.userAgent || ''
  if (/iPhone|iPod|iPad|Android|Windows Phone|IEMobile|Mobile Safari/i.test(ua)) return true
  if (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1) return true // iPadOS desktop UA
  if (nav.userAgentData?.mobile) return true
  if (/Windows NT|CrOS|Macintosh|X11/.test(ua)) return false
  return nav.maxTouchPoints > 0 && Math.min(screen.width,screen.height) <= 600 &&
    media('(pointer: coarse)').matches && media('(hover: none)').matches && !media('(any-pointer: fine)').matches
}

// A held command belongs to a contact, never to the currently hovered pad.
// Pointer capture keeps releases reliable when a thumb drifts off a button.
export class TouchHolds {
  constructor(send) {
    this.pointers = new Map()
    this.send = send
  }
  has(code) {
    for (const item of this.pointers.values()) if (item.code === code) return true
    return false
  }
  press(id, code, button) {
    if (this.pointers.has(id)) return
    if (code === 'Space') {
      for (const [pointer, held] of this.pointers)
        if (held.code === 'KeyW' || held.code === 'KeyS') this.release(pointer)
    }
    if (this.has('Space') && (code === 'KeyW' || code === 'KeyS')) return
    const first = !this.has(code)
    this.pointers.set(id, {code,button})
    button.classList.add('pressed')
    if (first) this.send(code, true)
  }
  release(id) {
    const held = this.pointers.get(id)
    if (!held) return
    this.pointers.delete(id)
    if (!this.has(held.code)) {
      held.button.classList.remove('pressed')
      this.send(held.code,false)
    }
  }
  clear() {
    for (const id of this.pointers.keys()) this.release(id)
  }
}
