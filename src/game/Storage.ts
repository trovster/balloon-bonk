import type { ModeId } from '../sim/Run'
import type { RoomId } from '../sim/Rooms'

const NS = 'bb'
function read(key: string): unknown {
  try {
    return JSON.parse(localStorage.getItem(`${NS}:${key}`) ?? 'null')
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(`${NS}:${key}`, JSON.stringify(value))
  } catch {
    // private mode or full: nothing to save to
  }
}

export const loadMuted = () => read('muted') === true
export const saveMuted = (muted: boolean) => write('muted', muted)
export const loadMode = (): ModeId => (read('mode') === 'bonkers' ? 'bonkers' : 'gentle')
export const saveMode = (mode: ModeId) => write('mode', mode)
export function loadBest(room: RoomId, mode: ModeId) {
  const best = read(`best:${room}:${mode}`)
  return typeof best === 'number' && best > 0 ? best : 0
}
/** Stars are kept for good, whichever mode they were won in. */
export function loadStars(room: RoomId) {
  const stars = read(`stars:${room}`)
  return [0, 1, 2].map((i) => Array.isArray(stars) && stars[i] === true)
}
/** Records a finished run. Returns the new best and stars, and what is new. */
export function saveRun(room: RoomId, mode: ModeId, score: number, won: boolean[]) {
  const old = loadBest(room, mode), had = loadStars(room)
  const best = Math.max(old, score), stars = had.map((h, i) => h || won[i])
  write(`best:${room}:${mode}`, best)
  write(`stars:${room}`, stars)
  return { best, record: score > old, stars, fresh: stars.map((s, i) => s && !had[i]) }
}
