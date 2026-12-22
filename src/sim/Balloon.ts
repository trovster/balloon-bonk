/** A balloon is a circle that floats, gets bonked and bounces off boxes. Metres and seconds; x is from the left wall, y up from the floor. */
export const WIDTH = 6
export const HEIGHT = 2.8
export const STEP = 1 / 120
export const RADIUS = 0.18
export const REACH = 1.9 // above this it can't be bonked up, so nobody can pin the balloon to the ceiling
export const LOW = 0.5 // below this every bonk goes up, so a save is always a save
export const BONK = 5.5
const DOWN = 0.5 // how hard a downward bonk is next to an upward one
const LIFT = 0.6 // how far above its middle, in tap radiuses, a tap still sends it up
const GRAVITY = 3
const TERMINAL = 1.4
const BOUNCE = 0.8

/** left, right, bottom, top */
export type Box = [number, number, number, number]
export interface Balloon {
  x: number
  y: number
  vx: number
  vy: number
  /** Seconds until it can be bonked again. */
  cool: number
  /** Items it has touched since the last bonk: the first touch pops, later ones nudge. */
  touched: Set<string>
}

export const balloon = (x: number, y: number, vx = 0): Balloon => ({ x, y, vx, vy: 0, cool: 0, touched: new Set() })

/** One step of floating. `speed` makes the whole fall quicker without changing its shape: gravity by its square, terminal speed by itself. */
export function float(b: Balloon, speed: number, push: readonly [number, number]) {
  const g = GRAVITY * speed * speed
  const drag = (g / (TERMINAL * speed) ** 2) * Math.hypot(b.vx, b.vy)
  b.vx += (push[0] - drag * b.vx) * STEP
  b.vy += (push[1] - g - drag * b.vy) * STEP
  b.x += b.vx * STEP
  b.y += b.vy * STEP
  b.cool = Math.max(0, b.cool - STEP)
}

/**
 * Which way a tap sends the balloon: away from the tap. On it or under it is up, beside it is sideways, over it is down.
 * Null if it's too high to be sent up.
 */
export function aim(b: Balloon, tapX: number, tapY: number, tapRadius: number): [number, number] | null {
  const x = (b.x - tapX) / tapRadius
  const angle = Math.atan2(x, (b.y - tapY) / tapRadius + LIFT * (1 - 0.5 * Math.abs(x)))
  const dx = Math.sin(angle), dy = Math.cos(angle)
  if (b.y >= REACH) return dy > 0.7 ? null : [dx, Math.min(0, dy)]
  return [dx, b.y < LOW ? Math.max(0.55, dy) : dy]
}

export function bonk(b: Balloon, dx: number, dy: number) {
  b.vx = 0.3 * b.vx + BONK * 0.8 * dx
  b.vy = BONK * dy * (dy < 0 ? DOWN : 1)
  b.touched.clear()
}

/** Bounces off the side walls and ceiling. Returns the speed of the knock, or 0. */
export function walls(b: Balloon) {
  let hit = 0
  if (b.x < RADIUS || b.x > WIDTH - RADIUS) {
    const inward = b.x < RADIUS ? 1 : -1
    hit = Math.abs(b.vx)
    b.x = inward > 0 ? RADIUS : WIDTH - RADIUS
    b.vx = inward * hit * BOUNCE
  }
  if (b.y > HEIGHT - RADIUS) {
    hit = Math.max(hit, Math.abs(b.vy))
    b.y = HEIGHT - RADIUS
    b.vy = -Math.abs(b.vy) * BOUNCE
  }
  return hit
}

/** Two balloons push apart and bounce off each other. Returns the speed of the knock, or 0. */
export function bump(a: Balloon, b: Balloon) {
  const x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y)
  if (d >= RADIUS * 2) return 0
  const nx = d ? x / d : 1, ny = d ? y / d : 0
  const gap = RADIUS - d / 2
  a.x -= nx * gap
  a.y -= ny * gap
  b.x += nx * gap
  b.y += ny * gap
  const into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny
  if (into <= 0) return 0
  const kick = (into * (1 + BOUNCE)) / 2 // they weigh the same, so they share it
  a.vx -= nx * kick
  a.vy -= ny * kick
  b.vx += nx * kick
  b.vy += ny * kick
  return into
}

/**
 * Pushes the balloon out of a box and bounces it. The first touch since a bonk pops it away at `pop` or faster, like a pinball
 * bumper; later touches from above hop it towards `off`, so it can never settle on the furniture.
 */
export function touch(b: Balloon, box: Box, name: string, pop: number, off: -1 | 1, speed: number): 'pop' | 'nudge' | null {
  const px = Math.max(box[0], Math.min(box[1], b.x))
  const py = Math.max(box[2], Math.min(box[3], b.y))
  const d = Math.hypot(b.x - px, b.y - py)
  if (d >= RADIUS || d === 0) return null
  const nx = (b.x - px) / d
  const ny = (b.y - py) / d
  b.x = px + nx * RADIUS
  b.y = py + ny * RADIUS
  const into = b.vx * nx + b.vy * ny
  if (into >= 0) return null
  if (b.touched.has(name) && ny > 0.3) {
    b.vx = off * 1.1 * speed
    b.vy = 2.2 * speed
    return 'nudge'
  }
  const first = !b.touched.has(name)
  const out = first ? Math.max(pop * speed, -into * BOUNCE) : -into * BOUNCE
  b.vx += (out - into) * nx
  b.vy += (out - into) * ny
  b.touched.add(name)
  return first ? 'pop' : 'nudge'
}
