import {
  Color, DirectionalLight, DynamicDrawUsage, HemisphereLight, InstancedMesh, Box3, Mesh, MeshBasicMaterial, Object3D, OrthographicCamera, PCFShadowMap, PerspectiveCamera, Plane,
  PlaneGeometry, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer, DoubleSide,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { Haptics, type Pattern } from '../Haptics'
import { HEIGHT, RADIUS, STEP, WIDTH } from '../sim/Balloon'
import { ROOMS, type RoomId } from '../sim/Rooms'
import { MODES, Run, type Event, type ModeId } from '../sim/Run'
import { UI } from '../ui/UI'
import { BalloonView, Hands } from './BalloonView'
import { loadModels, picture, RoomView } from './RoomView'
import { Sound } from './Sound'
import { loadMode, loadMuted, saveMode, saveMuted, saveRun } from './Storage'

const FOV = 22
const VIEW = { width: WIDTH + 0.75, height: HEIGHT + 0.62 } // the room, its walls and a little air
const CONFETTI = [0xff2f45, 0xffc21f, 0x2f9bff, 0x14a89d, 0x7d5fe0, 0xffffff]
/** Vibration: milliseconds on, off, on… */
const FEEL = { bonk: [30], save: [45, 40, 45], miss: [12], tick: [35, 40, 35], tour: [60, 50, 60, 50, 160], land: [140, 60, 70] }
/** A knock on the furniture, a wall or another balloon: longer when it's faster. */
const knock = (speed: number) => [Math.round(10 + Math.min(1, speed / 4) * 25)]

export class Game {
  run!: Run
  private canvas: HTMLCanvasElement
  private renderer: WebGLRenderer
  private scene = new Scene()
  private camera = new PerspectiveCamera(FOV, 2, 1, 60)
  private rooms = {} as Record<RoomId, RoomView>
  private icons = {} as Record<RoomId, Map<string, string>>
  private balloons: BalloonView[] = []
  private made = 0
  private hands: Hands
  private confetti: InstancedMesh
  private bits: { x: number; y: number; z: number; vx: number; vy: number; spin: number; age: number }[] = []
  private ui: UI
  private sound?: Sound
  private haptics: Haptics
  private state: 'title' | 'play' | 'paused' | 'over' = 'title'
  private room: RoomId = 'living'
  private mode: ModeId = loadMode()
  private muted = loadMuted()
  private calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  private last = 0
  private owed = 0
  private ending = 0
  private blowing = false
  private taught = false
  private ray = new Raycaster()
  private plane = new Plane(new Vector3(0, 0, 1), 0)
  private at = new Vector3()

  constructor(canvas: HTMLCanvasElement, app: HTMLElement) {
    this.canvas = canvas
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = PCFShadowMap
    const pmrem = new PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = 0.3
    pmrem.dispose()
    this.scene.add(new HemisphereLight(0xffffff, 0xffe2c4, 1.05))
    const sun = new DirectionalLight(0xfff3e0, 1.65)
    sun.position.set(1.4, 5.4, 7)
    sun.target.position.set(WIDTH / 2, 1.2, 0)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 1024)
    Object.assign(sun.shadow.camera, { left: -3.6, right: 3.6, top: 2.6, bottom: -2.2, near: 1, far: 14 })
    sun.shadow.radius = 5
    sun.shadow.normalBias = 0.02
    this.scene.add(sun, sun.target)
    // a soft shadow under the whole house, so it doesn't float
    const under = new Mesh(new PlaneGeometry(WIDTH * 1.35, 0.8), new MeshBasicMaterial({
      transparent: true, depthWrite: false,
      map: picture(256, 64, (c) => { c.scale(4, 1); const g = c.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(20,60,110,.42)'); g.addColorStop(1, 'rgba(20,60,110,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64) }),
    }))
    under.position.set(WIDTH / 2, -0.2, -0.55)
    this.scene.add(under)
    this.hands = new Hands(this.scene)
    this.confetti = new InstancedMesh(new PlaneGeometry(0.05, 0.08), new MeshBasicMaterial({ side: DoubleSide }), 90)
    this.confetti.instanceMatrix.setUsage(DynamicDrawUsage)
    this.confetti.frustumCulled = false
    this.confetti.visible = false
    for (let i = 0; i < this.confetti.count; i++) this.confetti.setColorAt(i, new Color(CONFETTI[i % CONFETTI.length]))
    this.scene.add(this.confetti)
    this.ui = new UI(app, {
      start: (room) => this.start(room),
      again: () => this.start(this.room),
      resume: () => this.resume(),
      home: () => this.home(),
      pause: () => this.pause(),
      mute: () => this.mute(),
      mode: (mode) => { saveMode((this.mode = mode)); this.sound?.click(); this.ui.title(mode) },
    })
    this.haptics = new Haptics(canvas.parentElement!)
    for (const b of app.querySelectorAll<HTMLElement>('.room, .big')) this.haptics.button(b)
    this.ui.muted(this.muted)
    this.ui.title(this.mode)
    this.listen()
  }

  async load(boxes: boolean) {
    const models = await loadModels()
    for (const id of Object.keys(ROOMS) as RoomId[]) {
      const view = (this.rooms[id] = new RoomView(id, models, this.calm))
      this.icons[id] = this.portraits(view)
      if (boxes) view.outline()
      view.group.visible = false
      this.scene.add(view.group)
    }
    this.home()
    new ResizeObserver(() => this.resize()).observe(this.canvas)
    this.resize()
    await this.renderer.compileAsync(this.scene, this.camera)
    this.renderer.setAnimationLoop((now) => this.frame(now))
  }

  /** Checklist icons: a little portrait of each thing exactly as it looks in the room. */
  private portraits(view: RoomView) {
    const size = 128, icons = new Map<string, string>()
    const studio = new Scene(), camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 40)
    studio.add(new HemisphereLight(0xffffff, 0xffe2c4, 3))
    const key = new DirectionalLight(0xffffff, 2)
    key.position.set(-2, 4, 5)
    studio.add(key)
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size, size, false)
    for (const [name, { group }] of view.things) {
      const parent = group.parent!
      studio.add(group)
      const box = new Box3().setFromObject(group)
      if (['fan', 'ceilingLamp', 'shower'].includes(name)) box.max.y = Math.min(box.max.y, 2.55) // not the whole rod
      const mid = box.getCenter(new Vector3()), span = box.getSize(new Vector3())
      const half = Math.max(span.x, span.y) * 0.56 + 0.03
      Object.assign(camera, { left: -half, right: half, top: half, bottom: -half }).updateProjectionMatrix()
      camera.position.set(mid.x - 3, mid.y + 3, mid.z + 10)
      camera.lookAt(mid)
      this.renderer.render(studio, camera)
      const copy = Object.assign(document.createElement('canvas'), { width: size, height: size })
      copy.getContext('2d')!.drawImage(this.canvas, 0, 0)
      icons.set(name, copy.toDataURL())
      parent.add(group)
    }
    return icons
  }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight
    if (!w || !h) return
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.frameRoom(0)
  }
  /** Fits the whole room at any landscape shape; tall screens also see the roof. */
  private frameRoom(sway: number) {
    const slope = Math.tan((FOV * Math.PI) / 360), { aspect } = this.camera
    const away = Math.max(VIEW.height / 2 / slope, VIEW.width / 2 / slope / aspect)
    const spare = Math.max(0, away * slope * 2 - VIEW.height)
    const y = HEIGHT / 2 + 0.06 + Math.min(0.42, spare * 0.24)
    this.camera.position.set(WIDTH / 2 + sway, y + 0.95, away + 0.7)
    this.camera.lookAt(WIDTH / 2 + sway * 0.4, y, 0)
  }

  private listen() {
    // on the parent, because each finger's vibration switch covers the canvas
    this.canvas.parentElement!.addEventListener('pointerdown', (e) => {
      if (this.state !== 'play') return
      e.preventDefault()
      const r = this.canvas.getBoundingClientRect()
      this.ray.setFromCamera(new Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera)
      const p = this.ray.ray.intersectPlane(this.plane, this.at)
      if (p) this.run.tap(p.x, p.y)
    })
    // browsers only let audio start from a finished gesture
    for (const type of ['click', 'pointerup', 'keydown']) addEventListener(type, () => {
      this.sound ??= new Sound(this.muted)
      if (this.state !== 'paused') this.sound.wake()
    }, true)
    addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if (e.code === 'KeyM') this.mute()
      else if (e.code === 'KeyP' || e.code === 'Escape') this.state === 'paused' ? this.resume() : this.pause()
      else if (this.state === 'play') {
        const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.code]
        if (!dir) return
        e.preventDefault()
        this.run.key(dir[0], dir[1])
      }
    })
    addEventListener('blur', () => this.pause())
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this.pause(); this.sound?.sleep() } })
    const sideways = matchMedia('(orientation: portrait)')
    sideways.addEventListener('change', () => { if (sideways.matches) this.pause() })
    for (const type of ['gesturestart', 'contextmenu', 'dragstart']) document.addEventListener(type, (e) => e.preventDefault())
  }

  private enter(room: RoomId, mode: ModeId) {
    this.room = room
    for (const [id, view] of Object.entries(this.rooms)) view.group.visible = id === room
    for (const b of this.balloons) { this.scene.remove(b.group); b.dispose() }
    this.balloons = []
    this.made = 0
    this.run = new Run(ROOMS[room], MODES[mode])
    this.owed = this.ending = 0
  }
  start(room: RoomId) {
    this.enter(room, this.mode)
    this.state = 'play'
    this.ui.start(room, this.icons[room], !this.taught)
    this.ui.screen('play')
    this.sound?.wake() // it sleeps while paused
    this.sound?.click()
  }
  private home() {
    this.enter(this.room, 'gentle')
    this.state = 'title'
    this.ui.title(this.mode)
    this.ui.screen('title')
    this.sound?.wake()
    this.sound?.click()
  }
  private pause() {
    if (this.state !== 'play' || this.run.over) return
    this.state = 'paused'
    this.ui.screen('paused')
    this.haptics.stop()
    this.sound?.sleep()
  }
  private resume() {
    if (this.state !== 'paused') return
    this.state = 'play'
    this.ui.screen('play')
    this.sound?.wake()
  }
  private mute() {
    saveMuted((this.muted = !this.muted))
    this.sound?.setMuted(this.muted)
    this.ui.muted(this.muted)
  }

  private frame(now: number) {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.tick(dt)
    this.renderer.render(this.scene, this.camera)
  }

  /** Moves everything on by `dt` seconds. */
  tick(dt: number) {
    const { run } = this
    if (this.state !== 'paused') {
      if (this.state === 'title') this.demo()
      this.owed += dt
      for (; this.owed >= STEP; this.owed -= STEP) run.step()
      for (const e of run.events.splice(0)) this.react(e)
      for (const b of run.balloons) if (!this.balloons.some((v) => v.balloon === b)) {
        const view = new BalloonView(b, this.made++)
        this.balloons.push(view)
        this.scene.add(view.group)
      }
      const boxes = run.room.items.flatMap((i) => i.boxes)
      for (const b of this.balloons) b.update(dt, boxes)
      this.balloons = this.balloons.filter((b) => { if (b.done) { this.scene.remove(b.group); b.dispose() } return !b.done })
      this.hands.update(dt)
      const low = Math.min(3, ...run.balloons.map((b) => b.y))
      this.rooms[this.room].update(dt, run.over ? 0 : run.wind, this.state === 'play' ? Math.max(0, Math.min(1, (0.75 - low + RADIUS) / 0.6)) : 0)
      if (this.blowing !== (run.wind > 0 && !run.over) && (this.blowing = !this.blowing) && this.state === 'play') this.sound?.wind(this.room === 'bathroom')
      this.flutter(dt)
      if (this.state === 'play') this.ui.update(run)
      if (run.over && (this.ending += dt) > 1.15) this.finish()
    }
    const lead = run.balloons[0]
    const sway = this.calm || !lead ? 0 : (lead.x - WIDTH / 2) * 0.09
    this.frameRoom(this.camera.position.x - WIDTH / 2 + (sway - (this.camera.position.x - WIDTH / 2)) * Math.min(1, dt * 1.5))
  }

  /** The title screen plays itself. */
  private demo() {
    for (const b of this.run.balloons) if (b.vy < 0 && b.y < 0.95) this.run.tap(b.x + (b.x - WIDTH / 2) * 0.08 + Math.random() * 0.5 - 0.25, b.y - 0.1)
  }
  private finish() {
    if (this.state === 'title') return this.enter(this.room, 'gentle')
    if (this.state !== 'play') return
    this.state = 'over'
    const saved = saveRun(this.room, this.mode, this.run.score, this.run.stars)
    this.ui.over(this.run, saved)
    this.ui.screen('over')
    saved.fresh.forEach((fresh, i) => { if (fresh) setTimeout(() => this.sound?.star(i), 250 + i * 180) })
  }

  private react(e: Event) {
    const playing = this.state === 'play'
    const sound = playing ? this.sound : undefined
    const feel = (pattern: Pattern) => { if (playing) this.haptics.play(pattern) }
    const view = 'balloon' in e ? this.balloons.find((v) => v.balloon === e.balloon) : undefined
    const say = (text: string, x: number, y: number, kind = '') => {
      if (!playing) return
      const p = this.at.set(x, y, 0.1).project(this.camera)
      this.ui.float(text, ((p.x + 1) / 2) * this.canvas.clientWidth, ((1 - p.y) / 2) * this.canvas.clientHeight, kind)
    }
    switch (e.type) {
      case 'bonk': {
        this.hands.smack(e.balloon.x - e.dx * 0.24, e.balloon.y - e.dy * 0.24, e.dx, e.dy)
        view?.hit(4, 0.25)
        sound?.bonk(e.low)
        feel(e.low ? FEEL.save : FEEL.bonk)
        say(e.low ? 'Phew! +4' : 'Bonk!', e.balloon.x, e.balloon.y - 0.1, e.low ? 'low' : 'bonk')
        if (playing && !this.taught) { this.taught = true; this.ui.hint(false) }
        break
      }
      case 'miss':
        this.hands.smack(e.x, e.y, 0, 1)
        sound?.miss()
        feel(FEEL.miss)
        if (e.high) say('Too high!', e.x, e.y, 'high')
        break
      case 'item': {
        const speed = Math.hypot(e.balloon.vx, e.balloon.vy)
        this.rooms[this.room].hit(e.item.name, speed)
        view?.hit(speed)
        sound?.item(e.item.name)
        feel(e.ticked ? FEEL.tick : knock(speed))
        if (!e.ticked) break
        sound?.tick(e.count)
        say('+5', e.balloon.x, e.balloon.y, 'tick')
        if (playing) this.ui.tick(this.run.ticked, e.item.name)
        break
      }
      case 'wall':
        sound?.wall(e.speed)
        feel(knock(e.speed))
        break
      case 'bump':
        for (const b of e.pair) this.balloons.find((v) => v.balloon === b)?.hit(e.speed, 0.2)
        sound?.bump(e.speed)
        feel(knock(e.speed))
        break
      case 'tour':
        sound?.tour()
        feel(FEEL.tour)
        say('All items collected! +25', WIDTH / 2, 1.75, 'tour')
        if (e.added) say('Another balloon!', WIDTH / 2, 1.4, 'extra')
        if (playing) { this.ui.tick(this.run.ticked); this.ui.tour(); this.party() }
        break
      case 'land':
        view?.land()
        sound?.land()
        feel(FEEL.land)
        break
    }
  }

  private party() {
    if (this.calm) return
    this.bits = Array.from({ length: this.confetti.count }, () => ({ x: Math.random() * WIDTH, y: HEIGHT + Math.random() * 0.5, z: Math.random() * 0.8 - 0.3, vx: Math.random() - 0.5, vy: -Math.random(), spin: Math.random() * 9, age: 0 }))
  }
  private pose = new Object3D()
  private flutter(dt: number) {
    this.confetti.visible = this.bits.length > 0
    if (!this.bits.length) return
    this.bits.forEach((b, i) => {
      b.age += dt
      b.vy += (-0.9 - b.vy) * dt * 2
      b.x += (b.vx + Math.sin(b.age * 5 + b.spin) * 0.4) * dt
      b.y += b.vy * dt
      this.pose.position.set(b.x, Math.max(0.01, b.y), b.z)
      this.pose.rotation.set(b.age * 5 + b.spin, b.age * 3, b.spin)
      this.pose.scale.setScalar(b.y < 0.02 ? 0 : 1)
      this.pose.updateMatrix()
      this.confetti.setMatrixAt(i, this.pose.matrix)
    })
    this.confetti.instanceMatrix.needsUpdate = true
    if (this.bits.every((b) => b.y < 0.02)) this.bits = []
  }
}
