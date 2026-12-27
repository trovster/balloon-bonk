import './style.css'
import { Game } from './game/Game'
import { ROOMS, type RoomId } from './sim/Rooms'

// iOS home-screen apps under the translucent status bar can lay out one status bar short of the screen, leaving a strip at the
// bottom, and report it inconsistently. A full-screen app is the size of the screen, so when the window is full width, size the
// game from the screen (--app-h) instead of the viewport.
if ((navigator as Navigator & { standalone?: boolean }).standalone) {
  const root = document.documentElement
  const fit = () => {
    const short = Math.min(screen.width, screen.height), long = Math.max(screen.width, screen.height), w = root.clientWidth
    root.style.setProperty('--app-h', w === short ? `${long}px` : w === long ? `${short}px` : '100%')
  }
  new ResizeObserver(fit).observe(root)
  addEventListener('load', fit)
}

const app = document.querySelector<HTMLDivElement>('#app')!
const splash = document.getElementById('splash')
app.innerHTML = '<div class="field"><canvas role="img" aria-label="A balloon floating in a room"></canvas></div>'
const params = new URLSearchParams(location.search)
try {
  const game = new Game(app.querySelector('canvas')!, app)
  if (import.meta.env.DEV) Object.assign(window, { game })
  await game.load(params.has('boxes'))
  const room = params.get('room')
  if (room && Object.hasOwn(ROOMS, room)) game.start(room as RoomId)
  splash?.classList.add('done')
  setTimeout(() => splash?.remove(), 500)
} catch (error) {
  splash?.remove()
  app.innerHTML = '<div class="boot"><b>The balloon won’t inflate.</b>Check your connection and that graphics acceleration is on, then reload.</div>'
  console.error(error)
}

// Offline: sw.js (emitted by the build) precaches the whole game. Needs https or localhost.
if (import.meta.env.PROD && 'serviceWorker' in navigator) void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)
