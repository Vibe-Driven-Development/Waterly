import './debug.css'
import { volume, lagoonThresholds, type LagoonThresholds } from './estimates'

interface DebugOptions {
  change: (liters: number | null, murk: number | null) => void
  replay: () => void
  toggleNight: () => void
}

export function makeDebug(options: DebugOptions) {
  const maxVolume = Number.MAX_SAFE_INTEGER / 4
  const panel = document.createElement('div')
  panel.id = 'water-debug'
  panel.hidden = true
  panel.setAttribute('role', 'dialog')
  panel.setAttribute('aria-labelledby', 'wd-title')
  panel.innerHTML = `
    <div class="wd-frame">
      <div id="wd-title"><img class="duck" src="./pip.png" alt="">Waterly Debug</div>
      <button id="wd-close" aria-label="Close debug menu" title="Close (Esc)">×</button>
    </div>
    <div class="wd-client">
      <div class="wd-status" role="status"><span id="wd-mode"></span><span id="wd-live"></span></div>
      <div class="wd-body">
        <div class="wd-line">
          <label for="wd-liters">Water consumption</label>
          <button id="wd-follow" type="button" title="Follow local Codex usage">Use live</button>
        </div>
        <div class="wd-line">
          <input id="wd-liters" type="number" min="0" max="${maxVolume}" step="any" inputmode="decimal" aria-label="Water consumption in liters" required> L
        </div>
        <div class="wd-line"><input id="wd-volume" type="range" min="0" step="any" aria-label="Adjust liters">
        </div>
        <div id="wd-error" role="alert" hidden>Enter a nonnegative number within the supported range.</div>
        <div class="wd-presets">
          <button data-water="0">Empty</button>
          <button data-water="1.375">5½ cups</button>
          <button data-water="150">Bathtub</button>
          <button data-water="2500000">Pool</button>
        </div>
        <div class="wd-presets wd-weather">
          <button id="wd-clear" data-water="">Clear</button>
          <button id="wd-hazy" data-water="">Hazy</button>
          <button id="wd-storm" data-water="">Storm</button>
        </div>
        <div class="wd-line wd-divider">
          <label for="wd-murk">Murkiness <output id="wd-percent"></output></label>
          <button id="wd-auto">Automatic</button>
        </div>
        <input id="wd-murk" type="range" min="0" max="100" step="1">
        <div class="wd-line wd-ends"><span>Clear</span><span>Murky</span></div>
        <div class="wd-line wd-divider">
          <label class="wd-night"><input type="checkbox" id="wd-dark"> Dark mode</label>
          <button id="wd-replay">Replay refresh</button>
        </div>
      </div>
      <div class="wd-bottom">
        <span>Preview only<br>Logs stay untouched</span>
        <button id="wd-restore">Restore live data</button>
      </div>
    </div>`
  document.body.append(panel)
  const find = <T extends HTMLElement>(id: string) => panel.querySelector<T>('#wd-' + id)!
  const button = (id: string) => find<HTMLButtonElement>(id)
  const input = (id: string) => find<HTMLInputElement>(id)
  const amount = input('liters'), volumeControl = input('volume'), clarity = input('murk')
  let liters: number | null = null, murk: number | null = null
  let live = 0, automatic = 0
  let limits = lagoonThresholds(1)
  let previousFocus: HTMLElement | null = null

  function paint() {
    const preview = liters !== null || murk !== null
    panel.classList.toggle('wd-preview', preview)
    find('mode').textContent = preview ? 'Preview active' : 'Live data'
    find('live').textContent = 'Codex · ' + volume(live) + ' L'
    const water = liters ?? live
    if (document.activeElement !== amount) {
      amount.value = String(+water.toFixed(5))
      find('error').hidden = true
    }
    // Keep the current scale steady throughout a drag. Larger values can
    // always be entered directly, independently of the slider's scale.
    if (document.activeElement !== volumeControl) {
      volumeControl.max = String(Math.max(limits.storm, water))
    }
    volumeControl.value = String(water)
    volumeControl.setAttribute('aria-valuetext', volume(water) + ' L')
    for (const key of ['clear','hazy','storm'] as const) {
      const preset = button(key)
      const value = limits[key]
      if (preset.dataset.water === String(value)) continue
      preset.dataset.water = String(value)
      preset.textContent = key[0].toUpperCase() + key.slice(1)
      const label = document.createElement('span')
      label.textContent = volume(value) + ' L'
      preset.append(label)
    }
    button('auto').title = 'Follow consumption above ' + volume(limits.clear) + ' L for this period'
    const percent = Math.round(100 * (murk ?? automatic))
    clarity.value = String(percent)
    find('percent').textContent = percent + '%'
    button('follow').disabled = liters === null
    button('auto').disabled = murk === null
    button('restore').disabled = !preview
  }
  function publish() {
    options.change(liters, murk)
    paint()
  }
  function setVolume(value: number | null) {
    liters = value
    publish()
  }
  amount.oninput = () => {
    find('error').hidden = amount.validity.valid
    if (amount.validity.valid) setVolume(amount.valueAsNumber)
  }
  amount.onblur = paint
  volumeControl.oninput = () => setVolume(+volumeControl.valueAsNumber.toFixed(5))
  panel.querySelectorAll<HTMLButtonElement>('[data-water]').forEach(b => {
    b.onclick = () => { murk = null; setVolume(Number(b.dataset.water)) }
  })
  button('follow').onclick = () => setVolume(null)
  clarity.oninput = () => { murk = clarity.valueAsNumber / 100; publish() }
  button('auto').onclick = () => { murk = null; publish() }
  button('restore').onclick = () => { murk = null; setVolume(null) }
  input('dark').onchange = () => options.toggleNight()
  button('replay').onclick = () => options.replay()

  function place(x: number, y: number) {
    panel.style.right = 'auto'
    panel.style.left = Math.max(0, Math.min(innerWidth - panel.offsetWidth, x)) + 'px'
    panel.style.top = Math.max(36, Math.min(innerHeight - panel.offsetHeight - 6, y)) + 'px'
  }
  const title = find('title')
  let drag: { dx: number, dy: number } | null = null
  title.onpointerdown = e => {
    if (e.button !== 0) return
    title.setPointerCapture(e.pointerId)
    drag = { dx: e.clientX - panel.offsetLeft, dy: e.clientY - panel.offsetTop }
  }
  title.onpointermove = e => { if (drag) place(e.clientX - drag.dx, e.clientY - drag.dy) }
  title.onlostpointercapture = () => { drag = null }
  function constrain() {
    if (!panel.hidden) place(panel.offsetLeft, panel.offsetTop)
  }
  window.addEventListener('resize', constrain)
  function toggle() {
    if (panel.hidden) document.querySelector<HTMLDialogElement>('dialog[open]')?.close()
    panel.hidden = !panel.hidden
    if (panel.hidden) {
      previousFocus?.focus({ preventScroll: true })
    } else {
      previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null
      paint()
      constrain()
      amount.focus({ preventScroll: true })
      amount.select()
    }
  }
  button('close').onclick = toggle
  window.addEventListener('keydown', e => {
    const shortcut = e.shiftKey && (e.metaKey || e.ctrlKey) && e.code === 'KeyD'
    if (!shortcut && !(e.key === 'Escape' && !panel.hidden)) return
    if (e.key === 'Escape' && document.querySelector('dialog[open]')) return
    e.preventDefault()
    if (!e.repeat) toggle()
  })
  return {
    toggle,
    sync(actualLiters: number, autoMurk: number, dark: boolean, thresholds: LagoonThresholds) {
      live = actualLiters
      automatic = autoMurk
      limits = thresholds
      input('dark').checked = dark
      if (!panel.hidden) paint()
    }
  }
}
