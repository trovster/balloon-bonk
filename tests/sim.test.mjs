import assert from 'node:assert/strict'
import { after, test } from 'node:test'
import { modules } from './harness.mjs'

const { server, result } = await modules(['sim/Balloon', 'sim/Rooms', 'sim/Run'])
const [B, { ROOMS }, { Run, MODES, COOLDOWN }] = result
after(() => server.close())

const empty = { name: 'Empty', items: [], wind: { area: [0, 0, 0, 0], push: [0, 0], off: 6, on: 4 } }
const start = (room = empty, mode = MODES.bonkers) => new Run(room, mode, () => 0.5)
const steps = (run, seconds) => { for (let i = 0; i < seconds / B.STEP && !run.over; i++) run.step() }
const put = (run, x, y, vx = 0, vy = 0) => Object.assign(run.balloons[0], { x, y, vx, vy })

test('a balloon floats down no faster than its terminal speed', () => {
  const b = B.balloon(3, 100)
  for (let i = 0; i < 1200; i++) B.float(b, 1, [0, 0])
  assert.ok(Math.abs(b.vy + 1.4) < 0.01, `${b.vy}`)
})

test('a tap sends it away: up from on or under it, sideways from beside it, down from over it', () => {
  for (const mode of Object.values(MODES)) {
    const hit = (dx, dy, y = 1.5) => {
      const run = start(empty, mode)
      put(run, 3, y)
      run.tap(3 + dx * mode.tapRadius, y + dy * mode.tapRadius)
      return { vx: run.balloons[0].vx, vy: run.balloons[0].vy, score: run.score, bonks: run.bonks }
    }
    for (const dy of [-0.8, 0, 0.4]) assert.ok(hit(0, dy).vy > 5)
    for (const side of [-1, 1]) {
      const { vx, vy } = hit(side * 0.9, 0)
      assert.equal(Math.sign(vx), -side)
      assert.ok(Math.abs(vx) > 2 * Math.abs(vy))
    }
    const down = hit(0, 0.9)
    assert.ok(down.vy < -2)
    assert.deepEqual([down.bonks, down.score], [1, 0])
    // up near the ceiling: sideways and down still work, up doesn't
    assert.ok(hit(0, 0.9, 2.4).vy < -2)
    assert.ok(hit(0.9, 0, 2.4).vx < -3 && hit(0.9, 0, 2.4).vy <= 0)
    assert.equal(hit(0, 0, 2.4).bonks, 0)
    // near the floor every bonk is a save
    for (const [dx, dy] of [[0, 0.9], [0.9, 0], [0, 0]]) assert.ok(hit(dx, dy, 0.4).vy > 2)
  }
})

test('out of reach, too soon or off target does nothing', () => {
  const run = start()
  put(run, 3, 2.2)
  run.tap(3, 2.2)
  assert.deepEqual([run.bonks, run.events.at(-1).high], [0, true])
  put(run, 3, 1)
  run.tap(3, 1) // the miss still costs its cooldown
  assert.equal(run.bonks, 0)
  steps(run, COOLDOWN + 0.02)
  run.tap(run.balloons[0].x, run.balloons[0].y)
  run.tap(run.balloons[0].x, run.balloons[0].y)
  assert.equal(run.bonks, 1)
  steps(run, COOLDOWN + 0.02)
  run.tap(0.5, 0.5)
  assert.deepEqual([run.bonks, run.events.at(-1).type], [1, 'miss'])
})

test('arrow keys bonk the lowest balloon that way', () => {
  for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1]]) {
    const run = start()
    run.balloons.push(B.balloon(4, 2))
    put(run, 3, 1)
    run.key(dx, dy)
    const [{ vx, vy }, other] = run.balloons
    assert.equal(Math.sign(Math.round(vx)), dx)
    if (dy) assert.equal(Math.sign(vy), dy)
    assert.equal(other.vx, 0)
  }
})

test('furniture pops first, then nudges off, and a bonk resets it', () => {
  const drop = (b) => { Object.assign(b, { x: 3, y: 0.55, vx: 0, vy: -1 }); return B.touch(b, [2, 4, 0, 0.4], 'box', 3, 1, 1) }
  const b = B.balloon(3, 1)
  assert.equal(drop(b), 'pop')
  assert.ok(Math.abs(b.vy - 3) < 1e-9)
  assert.equal(drop(b), 'nudge')
  assert.ok(b.vx > 0 && b.vy < 3)
  B.bonk(b, 0, 1)
  assert.equal(drop(b), 'pop')
})

for (const [id, room] of Object.entries(ROOMS)) test(`nothing gets stuck: ${id}`, () => {
  const stuck = []
  let starts = 0
  for (let x = B.RADIUS; x <= B.WIDTH - B.RADIUS; x += 0.06) for (let y = 0.3; y <= B.HEIGHT - B.RADIUS; y += 0.12) {
    const inside = ([l, r, b, t]) => x > l - B.RADIUS && x < r + B.RADIUS && y > b - B.RADIUS && y < t + B.RADIUS
    if (room.items.some((i) => i.boxes.some(inside))) continue
    for (const mode of Object.values(MODES)) {
      const run = start(room, mode)
      put(run, x, y)
      steps(run, 30)
      // a lucky idle balloon may finish a tour and drop another one in; the one we placed must still land
      if (!run.events.some((e) => e.type === 'land')) stuck.push([x.toFixed(2), y.toFixed(2)])
      starts++
    }
  }
  assert.ok(starts > 1000)
  assert.deepEqual(stuck, [])
})

test('collecting every item clears the list and adds a balloon', () => {
  const run = start(ROOMS.living)
  const hit = (item) => {
    const [l, r, , top] = item.boxes.at(-1)
    run.balloons[0].touched.clear()
    put(run, (l + r) / 2, top + B.RADIUS + 0.001, 0, -1)
    run.step()
  }
  const items = ROOMS.living.items
  for (const item of items.slice(0, -1)) hit(item)
  hit(items[0])
  assert.deepEqual([run.score, run.tours, run.ticked.size], [25, 0, 5]) // the repeat scored nothing
  hit(items.at(-1))
  assert.deepEqual([run.score, run.tours, run.ticked.size, run.balloons.length], [55, 1, 0, 2])
  assert.deepEqual(run.stars, [false, true, false])
})

test('balloons bounce off each other', () => {
  const run = start()
  run.balloons.push(B.balloon(3.6, 1.5))
  put(run, 3, 1.5, 3)
  let bumps = 0
  for (let i = 0; i < 60; i++) {
    run.step()
    bumps += run.events.splice(0).filter((e) => e.type === 'bump').length
    const [a, b] = run.balloons
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= 2 * B.RADIUS - 1e-9)
  }
  assert.equal(bumps, 1)
  assert.ok(run.balloons[1].vx > 4 * run.balloons[0].vx) // the one that was hit takes most of the speed
  // the exact same spot must not break it
  const [a, b] = [B.balloon(3, 1), B.balloon(3, 1)]
  B.bump(a, b)
  assert.ok(Math.abs(b.x - a.x - 2 * B.RADIUS) < 1e-9)
})

test('three balloons together never get stuck, overlap or end up inside the furniture', () => {
  let seed = 1
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const inside = (b, [l, r, bottom, top]) => b.x > l && b.x < r && b.y > bottom && b.y < top
  for (const room of Object.values(ROOMS)) for (const mode of Object.values(MODES)) for (let n = 0; n < 60; n++) {
    const run = start(room, mode)
    run.balloons.length = 0
    const boxes = room.items.flatMap((i) => i.boxes)
    while (run.balloons.length < 3) {
      const b = B.balloon(0.2 + random() * 5.6, 0.4 + random() * 2.2, random() * 8 - 4)
      const clear = ([l, r, bottom, top]) => Math.hypot(b.x - Math.max(l, Math.min(r, b.x)), b.y - Math.max(bottom, Math.min(top, b.y))) > B.RADIUS
      if (boxes.every(clear) && run.balloons.every((o) => Math.hypot(o.x - b.x, o.y - b.y) > 2 * B.RADIUS)) run.balloons.push(b)
    }
    for (let i = 0; i < 60 / B.STEP && !run.over; i++) {
      run.step()
      for (const b of run.balloons) assert.ok(!boxes.some((box) => inside(b, box)), `${room.name}: inside the furniture at ${b.x.toFixed(2)}, ${b.y.toFixed(2)}`)
    }
    assert.ok(run.over, `${room.name}: still up after a minute at ${run.balloons.map((b) => `${b.x.toFixed(2)}, ${b.y.toFixed(2)}`)}`)
  }
})

test('the run ends only when the last balloon lands, and low saves pay more', () => {
  const run = start()
  run.balloons.push(B.balloon(4, 2.5))
  put(run, 3, 0.4)
  run.tap(3, 0.3)
  assert.equal(run.score, 4)
  put(run, 3, 0.19, 0, -1)
  steps(run, 0.1)
  assert.deepEqual([run.balloons.length, run.over], [1, false])
  steps(run, 10)
  assert.equal(run.over, true)
  assert.deepEqual(run.events.slice(-2).map((e) => e.type), ['land', 'over'])
})
