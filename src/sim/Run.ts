import { aim, balloon, bonk, bump, float, HEIGHT, LOW, RADIUS, STEP, touch, walls, WIDTH, type Balloon } from './Balloon'
import type { Item, Room } from './Rooms'

export const COOLDOWN = 0.25
export const MAX_BALLOONS = 3
const STILL = [0, 0] as const

export type ModeId = 'gentle' | 'bonkers'
export interface Mode {
  name: string
  tapRadius: number
  /** Speed at the start, and how much is added each minute. */
  speed: number
  ramp: number
}
export const MODES: Record<ModeId, Mode> = {
  gentle: { name: 'Gentle', tapRadius: 0.6, speed: 0.85, ramp: 0 },
  bonkers: { name: 'Bonkers', tapRadius: 0.4, speed: 1, ramp: 0.4 },
}

/** What just happened, for the graphics and sound to act on. */
export type Event =
  | { type: 'bonk'; balloon: Balloon; dx: number; dy: number; low: boolean }
  | { type: 'miss'; x: number; y: number; high: boolean }
  | { type: 'item'; balloon: Balloon; item: Item; ticked: boolean; count: number }
  | { type: 'wall'; speed: number }
  | { type: 'bump'; pair: [Balloon, Balloon]; speed: number }
  | { type: 'tour'; added: boolean }
  | { type: 'land'; balloon: Balloon }
  | { type: 'over' }

/** One go: balloons, score, the item checklist and the wind. No graphics, so tests can play it. */
export class Run {
  readonly room: Room
  readonly mode: Mode
  readonly balloons: Balloon[]
  readonly ticked = new Set<string>()
  events: Event[] = []
  time = 0
  score = 0
  bonks = 0
  tours = 0
  over = false
  private hand = 0

  constructor(room: Room, mode: Mode, random = Math.random) {
    this.room = room
    this.mode = mode
    this.balloons = [balloon(WIDTH / 2, HEIGHT - 0.6, random() - 0.5)]
  }

  get speed() {
    return this.mode.speed + (this.mode.ramp * this.time) / 60
  }
  /** 0 = still, 1 = blowing; in between just before it starts, as a warning. */
  get wind() {
    const { off, on } = this.room.wind
    const t = this.time % (off + on)
    return t >= off ? 1 : Math.max(0, (t - off + 0.6) / 0.6) * 0.99
  }
  /** Up for 30 seconds, all items collected, 100 points. */
  get stars() {
    return [this.time >= 30, this.tours > 0, this.score >= 100]
  }

  step() {
    if (this.over) return
    this.time += STEP
    this.hand = Math.max(0, this.hand - STEP)
    const { items, wind } = this.room
    const speed = this.speed
    const blowing = this.wind === 1
    for (const b of [...this.balloons]) {
      const [l, r, bottom, top] = wind.area
      float(b, speed, blowing && b.x > l && b.x < r && b.y > bottom && b.y < top ? wind.push : STILL)
      const knock = walls(b)
      if (knock > 0.4) this.events.push({ type: 'wall', speed: knock })
      for (const item of items) for (const box of item.boxes) {
        const hit = touch(b, box, item.name, item.pop, item.off, speed)
        if (hit) this.tick(b, item, hit === 'pop')
      }
      if (b.y <= RADIUS) {
        this.balloons.splice(this.balloons.indexOf(b), 1)
        this.events.push({ type: 'land', balloon: b })
      }
    }
    this.balloons.forEach((a, i) => {
      for (const b of this.balloons.slice(i + 1)) {
        const knock = bump(a, b)
        if (knock > 0.4) this.events.push({ type: 'bump', pair: [a, b], speed: knock })
      }
    })
    if (!this.balloons.length) {
      this.over = true
      this.events.push({ type: 'over' })
    }
  }

  private tick(b: Balloon, item: Item, pop: boolean) {
    const ticked = pop && !this.ticked.has(item.name)
    if (ticked) {
      this.ticked.add(item.name)
      this.score += 5
    }
    this.events.push({ type: 'item', balloon: b, item, ticked, count: this.ticked.size })
    if (this.ticked.size < this.room.items.length) return
    this.ticked.clear()
    this.tours++
    this.score += 25
    const added = this.balloons.length < MAX_BALLOONS
    if (added) {
      // a balloon can block two of these at most, and there are two at most, so one is always clear
      const y = HEIGHT - RADIUS, x = [0, 0.5, -0.5, 1, -1].map((o) => WIDTH / 2 + o).find((x) => this.balloons.every((o) => Math.hypot(o.x - x, o.y - y) >= RADIUS * 2))!
      this.balloons.push(balloon(x, y, b.x < WIDTH / 2 ? 0.5 : -0.5))
    }
    this.events.push({ type: 'tour', added })
  }

  /** A tap at a point in the room. Hits the nearest balloon in range; a miss costs a moment before the next go. */
  tap(x: number, y: number) {
    if (this.over || this.hand > 0) return
    const reach = this.mode.tapRadius
    const near = this.balloons
      .map((b) => ({ b, d: Math.hypot(b.x - x, b.y - y) }))
      .filter((n) => n.d < reach)
      .sort((p, q) => p.d - q.d)[0]?.b
    if (near && near.cool > 0) return
    const push = near && aim(near, x, y, reach)
    if (!push) {
      this.hand = COOLDOWN
      this.events.push({ type: 'miss', x, y, high: !!near })
      return
    }
    const low = near.y < LOW
    const [dx, dy] = push
    bonk(near, dx, dy)
    near.cool = COOLDOWN
    this.bonks++
    this.score += low ? 4 : dy > 0 ? 1 : 0 // no points for down, or patting it up and down would beat playing
    this.events.push({ type: 'bonk', balloon: near, dx, dy, low })
  }

  /** Keyboard: bonk the lowest balloon left, right, up or down. */
  key(dx: number, dy: number) {
    const b = [...this.balloons].sort((p, q) => p.y - q.y)[0]
    if (b) this.tap(b.x - dx * 0.9 * this.mode.tapRadius, b.y - dy * 0.9 * this.mode.tapRadius)
  }
}
