import { loadBest, loadStars } from '../game/Storage'
import type { ModeId, Run } from '../sim/Run'
import { ROOMS, type RoomId } from '../sim/Rooms'

const BASE = import.meta.env.BASE_URL
const paths = {
  speaker: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 9a4.5 4.5 0 0 1 0 6m2.7-8.7a8.5 8.5 0 0 1 0 11.4"/>',
  muted: '<path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="m17 9.5 5 5m0-5-5 5"/>',
  pause: '<path stroke-width="4.5" d="M8.5 6v12M15.5 6v12"/>',
  star: '<path fill="currentColor" stroke-width="1.5" d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/>',
}
const icon = (name: keyof typeof paths) => `<svg aria-hidden="true" viewBox="0 0 24 24">${paths[name]}</svg>`
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
const GOALS = ['Stay up for 30 seconds', 'Collect all items', 'Score 100 points']
const LAST_WORDS = ['The floor was not an option.', 'Gravity wins this one.', 'So close to the ceiling. So close.', 'It had a good innings.', 'Bonk responsibly next time.']

export interface Actions {
  start(room: RoomId): void
  again(): void
  resume(): void
  home(): void
  pause(): void
  mute(): void
  mode(mode: ModeId): void
}
type Screen = 'title' | 'play' | 'paused' | 'over'

/** Title, HUD, pause and results: plain DOM over the canvas. */
export class UI {
  private root: HTMLElement
  private q = <T extends HTMLElement>(sel: string) => this.root.querySelector<T>(sel)!
  private shown = { score: -1, time: '' }

  constructor(app: HTMLElement, actions: Actions) {
    app.insertAdjacentHTML('beforeend', `
      <div class="ui" data-screen="title">
        <div class="hud">
          <div class="score"><b>0</b><span class="time">0:00</span></div>
          <ol class="list" aria-label="Items to collect"></ol>
          <div class="tools">
            <button class="round mute"></button>
            <button class="round pause" aria-label="Pause">${icon('pause')}</button>
          </div>
        </div>
        <div class="floats" aria-hidden="true"></div>
        <p class="hint">Tap the balloon!</p>
        <section class="panel title" aria-label="Balloon Bonk!">
          <h1><img src="${BASE}assets/ui/logo.webp" alt="Balloon Bonk!" draggable="false"></h1>
          <div class="rooms">${(Object.keys(ROOMS) as RoomId[]).map((id) => `
            <button class="room" data-room="${id}"><img src="${BASE}assets/img/${id}.webp" alt="" draggable="false">
              <b>${ROOMS[id].name}</b><span class="stars"></span><small></small></button>`).join('')}
          </div>
          <div class="modes" role="group" aria-label="How hard?">
            <button data-mode="gentle">Gentle<small>Slow and easy to hit</small></button><button data-mode="bonkers">Bonkers<small>Fast, and speeding up</small></button>
          </div>
        </section>
        <section class="panel card paused" role="dialog" aria-label="Paused">
          <h2>Paused</h2><p>The balloon is holding its breath.</p>
          <button class="big resume">Keep bonking</button>
          <div class="row"><button class="again">Start again</button><button class="home">Rooms</button></div>
        </section>
        <section class="panel card over" role="dialog" aria-label="Results">
          <h2></h2><p class="words"></p>
          <div class="result"><strong></strong><span></span></div>
          <ul class="goals">${GOALS.map((g) => `<li>${icon('star')}<span>${g}</span></li>`).join('')}</ul>
          <button class="big again">Again!</button>
          <div class="row"><button class="home">Rooms</button></div>
        </section>
        <div class="rotate"><img src="${BASE}assets/ui/logo.webp" alt=""><i></i><p>Turn your device sideways to bonk.</p></div>
      </div>`)
    this.root = app.querySelector('.ui')!
    const on = (sel: string, act: (el: HTMLButtonElement) => void) => this.root.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => { b.onclick = () => { b.blur(); act(b) } })
    on('.room', (b) => actions.start(b.dataset.room as RoomId))
    on('.again', () => actions.again())
    on('.resume', () => actions.resume())
    on('.home', () => actions.home())
    on('.pause', () => actions.pause())
    on('.mute', () => actions.mute())
    on('[data-mode]', (b) => actions.mode(b.dataset.mode as ModeId))
  }

  screen(name: Screen) {
    this.root.dataset.screen = name
    if (name !== 'play' && name !== 'title') setTimeout(() => this.q(`.${name} .big`).focus({ preventScroll: true }), 50)
  }
  muted(muted: boolean) {
    const b = this.q('.mute')
    b.innerHTML = icon(muted ? 'muted' : 'speaker')
    b.setAttribute('aria-label', muted ? 'Turn sound on' : 'Mute sound')
  }
  title(mode: ModeId) {
    this.root.querySelectorAll<HTMLElement>('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)))
    this.root.querySelectorAll<HTMLElement>('.room').forEach((b) => {
      const id = b.dataset.room as RoomId, stars = loadStars(id), best = loadBest(id, mode)
      b.querySelector('.stars')!.innerHTML = stars.map((s) => `<i class="${s ? 'on' : ''}">${icon('star')}</i>`).join('')
      b.querySelector('.stars')!.setAttribute('aria-label', `${stars.filter(Boolean).length} of 3 stars`)
      b.querySelector('small')!.textContent = best ? `Best ${best}` : 'New!'
    })
  }

  start(room: RoomId, icons: Map<string, string>, hint: boolean) {
    this.q('.list').innerHTML = ROOMS[room].items.map((i) => `<li data-item="${i.name}" aria-label="${i.label}"><img src="${icons.get(i.name)}" alt="" draggable="false"></li>`).join('')
    this.q('.floats').textContent = ''
    this.q('.hint').hidden = !hint
    this.shown = { score: -1, time: '' }
  }
  hint(show: boolean) { this.q('.hint').hidden = !show }
  update(run: Run) {
    const time = clock(run.time)
    if (time !== this.shown.time) this.q('.time').textContent = this.shown.time = time
    if (run.score !== this.shown.score) this.q('.score b').textContent = String((this.shown.score = run.score))
  }
  tick(ticked: Set<string>, now?: string) {
    this.root.querySelectorAll<HTMLElement>('.list li').forEach((li) => {
      li.classList.toggle('on', ticked.has(li.dataset.item!))
      if (li.dataset.item === now) li.animate([{ scale: 1 }, { scale: 1.5 }, { scale: 1 }], { duration: 350, easing: 'ease-out' })
    })
  }
  tour() {
    const list = this.q('.list')
    list.classList.remove('tour')
    void list.offsetWidth // restart the animation
    list.classList.add('tour')
  }
  /** A word that pops up in the room and drifts away. */
  float(text: string, x: number, y: number, kind = '') {
    const el = document.createElement('span')
    el.textContent = text
    el.className = kind
    el.style.cssText = `left:${x}px;top:${y}px;--tilt:${(Math.random() * 24 - 12).toFixed(0)}deg`
    this.q('.floats').append(el)
    setTimeout(() => el.remove(), 1100)
  }

  over(run: Run, saved: { best: number; record: boolean; stars: boolean[]; fresh: boolean[] }) {
    this.q('.over h2').textContent = saved.record ? 'New best!' : 'Pffft!'
    this.q('.words').textContent = LAST_WORDS[Math.floor(Math.random() * LAST_WORDS.length)]
    this.q('.result strong').textContent = String(run.score)
    this.q('.result span').innerHTML = `${clock(run.time)} in the air<br>${run.bonks} ${run.bonks === 1 ? 'bonk' : 'bonks'}<br>Best ${saved.best}`
    this.root.querySelectorAll('.goals li').forEach((li, i) => {
      li.className = `${saved.stars[i] ? 'on' : ''} ${saved.fresh[i] ? 'fresh' : ''}`
      li.setAttribute('aria-label', `${GOALS[i]}: ${saved.stars[i] ? 'done' : 'not yet'}`)
    })
  }
}
