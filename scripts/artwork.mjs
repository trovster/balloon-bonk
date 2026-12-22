// Regenerates the artwork in public/assets/ from brand/ and the running game: node scripts/artwork.mjs [URL] (npm run artwork).
// Needs `npm run dev` running (default http://localhost:5173/), Chrome or Playwright's headless Chromium, and ImageMagick. See docs/artwork.md.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { browser, sleep } from './browser.mjs'

const ROOT = resolve(import.meta.dirname, '..'), RAW = join(ROOT, 'node_modules/.cache/artwork'), OUT = join(ROOT, 'public/assets')
const game = process.argv[2] ?? process.env.ARTWORK_URL ?? 'http://localhost:5173/'
mkdirSync(RAW, { recursive: true })
const magick = (...args) => execFileSync('magick', args)
const page = (svg) => 'data:text/html;base64,' + Buffer.from(`<meta charset="utf-8"><style>body{margin:0}svg{display:block;width:100vw}</style>${readFileSync(join(ROOT, 'brand', svg), 'utf8')}`).toString('base64')
const b = await browser()
try {
  // 1. Logo and app icons, from brand/
  await b.open(page('logo.svg'), 1560, 1110, { transparent: true })
  await b.shot(join(RAW, 'logo.png'))
  magick(join(RAW, 'logo.png'), '-trim', '+repage', '-resize', '1200x', '-quality', '90', join(OUT, 'ui/logo.webp'))
  for (const [name, size] of [['favicon-32', 32], ['apple-touch-icon', 180], ['icon-192', 192], ['icon-512', 512]]) {
    await b.open(page('icon.svg'), size, size)
    await b.shot(join(OUT, `ui/${name}.png`))
  }
  if (!process.argv.includes('--brand')) {
    const ready = () => b.run(`new Promise((ok, no) => { const t = Date.now(), look = () => window.game?.run && !document.getElementById('splash') ? ok() : Date.now() - t > 30000 ? no(new Error('the game did not load')) : setTimeout(look, 100); look() })`)
    // hold a pose: stop the loop, put the balloon where we want it, and draw one frame
    const pose = (x, y, vx, vy, also = '') => b.run(`(() => {
      const g = window.game; g.renderer.setAnimationLoop(null); g.state = 'title'; g.demo = () => {}
      const r = g.run.balloons[0]; Object.assign(r, { x: ${x}, y: ${y}, vx: ${vx}, vy: ${vy} })
      for (let i = 0; i < 40; i++) { g.tick(1 / 120); Object.assign(r, { x: ${x}, y: ${y}, vx: ${vx}, vy: ${vy} }) }
      ${also}
      g.tick(0); g.renderer.render(g.scene, g.camera)
      document.querySelector('.ui').style.display = 'none'
    })()`)
    // 2. Room picker pictures
    for (const [room, x, y] of [['living', 2.95, 1.15], ['bedroom', 1.75, 1.35], ['kitchen', 2.1, 1.2], ['bathroom', 3.3, 1.2]]) {
      await b.open(`${game}?room=${room}`, 1200, 560)
      await ready()
      await pose(x, y, 0.9, 1.2)
      await b.shot(join(RAW, `${room}.png`))
      magick(join(RAW, `${room}.png`), '-gravity', 'center', '-crop', '1010x440+0+20', '+repage', '-resize', '720x', '-quality', '84', join(OUT, `img/${room}.webp`))
    }
    // 3. Social card: the living room with the logo over it
    await b.open(`${game}?room=living`, 1200, 630, { scale: 2 })
    await ready()
    await pose(2.95, 0.95, -0.6, 1.3, 'g.hands.smack(3.05, 0.7, -0.3, 1); g.hands.update(0.06)')
    await sleep(100)
    await b.shot(join(RAW, 'og.png'))
    magick(join(RAW, 'og.png'), '-resize', '1200x630', '(', join(OUT, 'ui/logo.webp'), '-resize', '430x', ')', '-gravity', 'north', '-geometry', '+0+14', '-composite', '-quality', '88', join(OUT, 'img/og-image.jpg'))
  }
  if (b.logs.length) console.warn(b.logs.join('\n'))
} finally {
  await b.close()
}
