import {specFor, def} from './spec.js'

const el = id => document.getElementById(id)
const kg = n => n.toLocaleString('en-CA') + ' kg'

// Run before any physics, input listeners or WebGL allocations. Preferences
// edited in Setup are independent of this fresh-launch choice.
export function quickStart(begin, initial = 'standard') {
  const dialog = el('quickStart'), choices = el('startChoose'), options = el('startOptions')
  const look = el('startLook'), snow = el('startSnow'), mass = el('startMass')
  const buttons = [...dialog.querySelectorAll('[data-start-truck]')]
  el('startBrand').append(document.querySelector('header .brand').cloneNode(true))
  let truck, trigger
  let previousMass
  const quality=()=>dialog.querySelector('[name=startGraphics]:checked').value
  el('start'+initial).checked=true
  function showBays(){
    el('startPixelsRow').hidden=quality()!=='hd'
    const visible=truck==='4250' && quality()==='hd'
    el('startBayRow').hidden=el('startLightHint').hidden=!visible
  }
  for (const input of dialog.querySelectorAll('[name=startGraphics]')) input.onchange=showBays
  const order = () => truck === '5500' && mass.valueAsNumber === def.palletKg
  function readout() {
    // Zero is empty forks. The first physical load is the pallet itself.
    // Keep arrow keys and dragging usable across the 0 to 29 kg gap.
    if (mass.valueAsNumber > 0 && mass.valueAsNumber < def.palletKg)
      mass.value = previousMass === def.palletKg ? 0 : def.palletKg
    const amount = previousMass = mass.valueAsNumber
    const text = amount === def.palletKg ? 'Bare pallet · ' + kg(amount) : amount ? kg(amount) : 'Empty forks'
    el('startValue').textContent = text
    mass.setAttribute('aria-valuetext', text)
    mass.style.setProperty('--progress', amount / Number(mass.max) * 100 + '%')
  }
  function step(second) {
    choices.hidden = second
    options.hidden = !second
    dialog.classList.toggle('options', second)
    dialog.setAttribute('aria-labelledby',second ? 'startName' : 'startHeading')
    el('startSteps').setAttribute('aria-label',second ? 'Step 2 of 2' : 'Step 1 of 2')
    dialog.scrollTop = 0
    const focus = second ? el('startName') : trigger
    focus.focus({preventScroll:true})
  }
  for (const button of buttons) button.onclick = () => {
    trigger = button
    truck = button.dataset.startTruck
    const {cap} = specFor({truck})
    el('startName').textContent = button.querySelector('strong').textContent
    el('startPhoto').src = button.querySelector('img').src
    look.checked = true
    snow.checked = false
    mass.max = cap
    mass.value = truck === '5500' ? def.palletKg : 0
    el('startPallet').textContent = truck === '5500' ? 'Order run' : 'Bare pallet'
    el('startMax').textContent = 'Max ' + kg(cap)
    readout()
    showBays()
    step(true)
  }
  mass.oninput = readout
  const preset = value => {
    mass.value = value
    readout()
  }
  el('startNoLoad').onclick = () => preset(0)
  el('startPallet').onclick = () => preset(def.palletKg)
  el('startMax').onclick = () => preset(mass.max)
  el('startBack').onclick = () => step(false)
  dialog.oncancel = e => {
    e.preventDefault()
    if (!options.hidden) step(false)
  }
  el('startRun').onclick = () => {
    if (!dialog.open || options.hidden) return
    const run = {truck, mass:mass.valueAsNumber, spawn:order() ? 'order' : 'open',
      snow:snow.checked, autoLook:look.checked}
    run.graphics=quality()
    run.hdPixels=el("startPixels").value
    if(!el('startBayRow').hidden && +el('startBay').value){
      run.dockDoor=+el('startBay').value
      run.spawn='dock'
    }
    dialog.close()
    dialog.remove()
    begin(run)
  }
  // The first truck is the keyboard default. Show focus cues on key
  // navigation without making a card look selected on first paint.
  dialog.addEventListener('keydown', () => dialog.classList.add('keyboard'))
  dialog.showModal()
}
