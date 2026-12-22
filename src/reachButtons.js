// The three trucks share the same spring-loaded finger switches. The
// Dockstocker has no reach valve, so its switches only affect the mesh.
export class ReachButtons {
  constructor(keys) {
    this.keys = keys
    this.reset()
  }
  reset() { this.tap = this.until = 0 }
  pulse(s,axis){
    this.tap=axis
    this.until=s.clock+.115
  }
  axis(usb) {
    return usb?.extend || +this.keys.has('KeyE') - this.keys.has('KeyQ')
  }
  command(s, usb) {
    return s.dock || s.picker ? 0 : this.axis(usb)
  }
  // A purely visual input may not cancel a scripted drive. Keep one
  // frame of button travel if both key events arrive between draws.
  press(s, code, repeat) {
    if ((!s.dock && !s.picker) || (code !== 'KeyE' && code !== 'KeyQ')) return false
    if (!repeat) {
      this.keys.add(code)
      this.tap = this.axis()
    }
    return true
  }
  display(s, usb) {
    if (!s.dock && !s.picker) return
    const extend = this.axis(usb) || this.tap
    if(!s.picker || s.clock>=this.until)this.tap = 0
    // The same request object can also be held by the forecast or
    // recorder. Overlay the switch position on a separate visual copy.
    if ((s.operatorInput?.extend || 0) !== extend)
      s.operatorInput = { ...s.operatorInput, extend }
  }
}
