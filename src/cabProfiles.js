// The 5500 faces the power unit in forward gear. The other two trucks
// face the forks. Thresholds follow those gear labels, in km/h.
export function cabDefaults(truck) {
  const picker = truck === '5500'
  return {
    cabFov: truck === '7500' ? 98 : 90,
    autoLook: picker,
    turnForwardSpeed: picker ? 0.3 : 1.5,
    turnReverseSpeed: picker ? 1.5 : 3,
    turnCooldown: 0.8,
  }
}

const key = (truck, field) => 'reachlab.' + field + '.' + truck

// Keep preferences in memory as well, including in offline browsers
// that deny local storage. Never write through to the old shared keys.
export class CabProfiles {
  profiles = new Map()
  get(truck) {
    if (this.profiles.has(truck)) return this.profiles.get(truck)
    const profile = cabDefaults(truck)
    for (const field of Object.keys(profile)) {
      let saved
      try {
        saved = localStorage.getItem(key(truck, field))
        // The 5500 has new framing and switch speeds. Preserve an explicit
        // on/off choice and the unchanged cooldown across the upgrade.
        if (saved === null && (truck !== '5500' || field === 'autoLook' || field === 'turnCooldown'))
          saved = localStorage.getItem('reachlab.' + field)
      } catch {}
      if (!saved?.trim()) continue
      if (field === 'autoLook') {
        if (saved === 'true' || saved === 'false') profile.autoLook = saved === 'true'
      } else {
        const value = Number(saved)
        const [min,max] = field === 'cabFov' ? [40,105] : field === 'turnCooldown' ? [0,2] : [.1,6]
        if (value >= min && value <= max)
          profile[field] = field === 'cabFov' ? Math.round(value) : +value.toFixed(1)
      }
    }
    this.profiles.set(truck, profile)
    return profile
  }
  save(truck, field, value) {
    this.get(truck)[field] = value
    try { localStorage.setItem(key(truck, field), String(value)) } catch {}
  }
}

// Setup can be editing a different truck from the one on screen. The
// toolbar, touch controls and running camera always follow the active cab.
export function wireCabProfiles(view) {
  const profiles = new CabProfiles()
  const el = id => document.getElementById(id)
  const tuning = ['turnForwardSpeed', 'turnReverseSpeed', 'turnCooldown']
  let active, editing
  function showLens(truck, quick) {
    const id = quick ? 'fovQuick' : 'cabFov'
    const value = profiles.get(truck).cabFov
    el(id).value = value
    el(quick ? 'fovQuickValue' : 'fovValue').textContent = value + '°'
    const reset = el(quick ? 'fovPanel' : 'displayOptions').querySelector('.resetFov')
    reset.title = 'Reset to ' + cabDefaults(truck).cabFov + '°'
  }
  function showSetup(truck) {
    editing = truck
    const profile = profiles.get(truck)
    showLens(truck, false)
    el('autoLook').checked = profile.autoLook
    for (const field of tuning) {
      el(field).value = profile[field]
      const label = profile[field].toFixed(1) + (field === 'turnCooldown' ? ' s' : ' km/h')
      el(field + 'Value').textContent = label
      el(field).setAttribute('aria-valuetext', label)
    }
  }
  function applyTurn() {
    const p = profiles.get(active)
    view.cabTurn.configure(p.turnForwardSpeed, p.turnReverseSpeed, p.turnCooldown)
  }
  function activate(truck) {
    active = truck
    const profile = profiles.get(truck)
    view.autoLook = el('autoLookQuick').checked = profile.autoLook
    view.setCabFov(profile.cabFov)
    applyTurn()
    showLens(truck, true)
    showSetup(truck)
  }
  function edit(truck, field, value) {
    profiles.save(truck, field, value)
    if (truck === editing) showSetup(truck)
    if (truck !== active) return
    if (field === 'cabFov') {
      view.setCabFov(value)
      showLens(active, true)
    } else if (field === 'autoLook') {
      view.autoLook = el('autoLookQuick').checked = value
      const cab = view.mode === 'Cab' ? view : view.cabPose
      const facing = cab && Math.cos(cab.look) < 0 ? -1 : 1
      view.cabTurn.reset(value ? view.current?.speed : 0, value ? facing : 1, view.current)
      view.dirty = true
    } else applyTurn()
  }
  for (const id of [...tuning, 'cabFov'])
    el(id).oninput = e => edit(editing, id, e.target.valueAsNumber)
  el('fovQuick').oninput = e => edit(active, 'cabFov', e.target.valueAsNumber)
  el('autoLook').onchange = e => edit(editing, 'autoLook', e.target.checked)
  el('autoLookQuick').onchange = e => edit(active, 'autoLook', e.target.checked)
  for (const button of document.querySelectorAll('.resetFov')) button.onclick = () => {
    const truck = button.closest('#config') ? editing : active
    edit(truck, 'cabFov', cabDefaults(truck).cabFov)
  }
  el('config').addEventListener('close', () => {
    if (!el('config').open) showSetup(active)
  })
  activate('5500')
  // This session's quick-start choice must not overwrite saved cab settings.
  function setLaunchLook(truck, value) { profiles.get(truck).autoLook = value }
  return { activate, showSetup, setLaunchLook }
}
