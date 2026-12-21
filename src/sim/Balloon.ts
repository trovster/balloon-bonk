/** A balloon is a circle that floats, gets bonked and bounces off boxes. Metres and seconds; x is from the left wall, y up from the floor. */
export const WIDTH = 6
export const HEIGHT = 2.8
export const STEP = 1 / 120
export const RADIUS = 0.18
export const REACH = 1.9 // a bonk only connects below this, so nobody can pin the balloon to the ceiling
export const BONK = 5.5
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

/** Where the tap landed decides the direction: tap the left side and it goes right. Never downwards. */
export function bonk(b: Balloon, tapX: number, tapRadius: number) {
  const a = Math.max(-1, Math.min(1, (b.x - tapX) / tapRadius))
  b.vx = 0.3 * b.vx + BONK * 0.8 * a
  b.vy = BONK * Math.sqrt(1 - 0.7 * a * a)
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
