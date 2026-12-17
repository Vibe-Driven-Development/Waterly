import './splash.css'

const messages = [
  'Getting our ducks in a row…',
  'Turning prompts into puddles…',
  'Checking the code for leaks…',
  'Putting the duck on lifeguard duty…',
  'Asking the ocean for a measuring cup…',
  'Warming up the bathtub…',
  'Waiting for Pip to finish preening…',
  'Teaching the pixels to swim…',
]

const mascot = `
  <div class="splash-pond"><img class="duck" src="./pip.png" alt=""><i></i><i></i><i></i><i></i></div>
  <strong>Waterly</strong>
  <div class="loader-rim"><div></div></div>
  <p aria-hidden="true"></p>`

export function showSplash(): () => void {
  const splash = document.createElement('div')
  splash.className = 'waterly-splash'
  splash.setAttribute('role', 'status')
  splash.setAttribute('aria-label', 'Loading local Codex activity')
  splash.innerHTML = mascot
  const caption = splash.querySelector('p')!
  let index = Math.floor(Math.random() * messages.length)
  caption.textContent = messages[index]
  document.body.append(splash)

  const rotation = window.setInterval(() => {
    index = (index + 1) % messages.length
    caption.textContent = messages[index]
  }, 2200)

  let ready = false
  return () => {
    if (ready) return
    ready = true
    window.clearInterval(rotation)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      splash.remove()
      return
    }
    splash.classList.add('is-ready')
    window.setTimeout(() => splash.remove(), 340)
  }
}
