import {
  BoxGeometry, BufferGeometry, CanvasTexture, Color, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, Box3, LineBasicMaterial, LineSegments,
  EdgesGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PlaneGeometry, PointLight, RepeatWrapping, Shape, SphereGeometry, SRGBColorSpace, Vector3, type Material,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HEIGHT, WIDTH } from '../sim/Balloon'
import { ROOMS, type Model, type Room, type RoomId } from '../sim/Rooms'

const SCALE = 1.7 // the whole kit, so nothing is stretched; the collision boxes in Rooms.ts were measured at this size
const WALL = -0.5 // the back wall; the balloon floats at z = 0
const FRONT = 0.7
const CUT = 0.12 // thickness of the cut-away walls
const SOFT = new Set(['sofa', 'bed'])
const LOOK = {
  living: { wall: '#fbead7', stripe: '#f7dfc6', floor: '#dcb98f', plank: '#cfa97c', rug: 0xf3cdb4 },
  bedroom: { wall: '#dfe9fa', stripe: '#cddcf6', floor: '#cfc3b4', plank: '#c0b3a2', rug: 0xc9d6f2 },
} satisfies Record<RoomId, unknown>

export type Models = Map<string, Object3D>
export async function loadModels(): Promise<Models> {
  const loader = new GLTFLoader().setPath(import.meta.env.BASE_URL + 'assets/models/')
  const files = new Set(Object.values(ROOMS).flatMap((r) => r.items.flatMap((i) => i.models.map((m) => m.file))))
  files.add('rugRounded')
  return new Map(await Promise.all([...files].map(async (f) => [f, (await loader.loadAsync(f + '.glb')).scene] as const)))
}

const flat = (color: number | string, extra = {}) => new MeshStandardMaterial({ color, roughness: 0.75, metalness: 0, ...extra })
export function picture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
  draw(canvas.getContext('2d')!)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 4
  return texture
}
function block(w: number, h: number, d: number, x: number, y: number, z: number, material: Material) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material)
  mesh.position.set(x, y, z)
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

/** A kit model in its own colours, standing at its spot in the room. */
function place(models: Models, m: Model, size = SCALE) {
  const obj = models.get(m.file)!.clone(true)
  obj.scale.setScalar(size)
  obj.rotation.y = ((m.turn ?? 0) * Math.PI) / 2
  const paints = new Map<string, MeshStandardMaterial>()
  obj.traverse((o) => {
    if (!(o instanceof Mesh)) return
    o.castShadow = o.receiveShadow = true
    const dye = (old: MeshStandardMaterial) => {
      let paint = paints.get(old.name)
      if (!paint) {
        paint = flat(m.paint[old.name] ?? old.color.getHex())
        if (old.name === 'lamp') Object.assign(paint, { emissive: new Color(0xffb020), emissiveIntensity: 0.55 })
        paints.set((paint.name = old.name), paint)
      }
      return paint
    }
    o.material = Array.isArray(o.material) ? o.material.map(dye) : dye(o.material)
  })
  const box = new Box3().setFromObject(obj)
  const mid = m.spin ? new Vector3() : box.getCenter(new Vector3())
  obj.position.add(new Vector3(m.x - mid.x, (m.y ?? 0) - box.min.y, (m.z ?? 0) - mid.z))
  return { obj, lamp: paints.get('lamp') }
}

/** Telly channels, drawn small so they look like pixels. */
const channels = [
  (c: CanvasRenderingContext2D) => ['#fff', '#ffe14d', '#4de3ff', '#53e06a', '#ff5fb3', '#ff4a4a', '#4a63ff', '#222'].forEach((f, i) => { c.fillStyle = f; c.fillRect(i * 5, 0, 5, 30) }),
  (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#7fd0ff'; c.fillRect(0, 0, 40, 30); c.fillStyle = '#ff3b4e'; c.beginPath(); c.ellipse(20, 12, 7, 9, 0, 0, 7); c.fill()
    c.fillStyle = '#fff'; c.fillRect(19, 21, 1, 9); c.fillRect(16, 8, 2, 3)
  },
  (c: CanvasRenderingContext2D) => {
    c.fillStyle = '#1469b8'; c.fillRect(0, 0, 40, 30); c.fillStyle = '#ff9a3a'; c.beginPath(); c.ellipse(19, 15, 9, 6, 0, 0, 7); c.fill()
    c.beginPath(); c.moveTo(26, 15); c.lineTo(34, 9); c.lineTo(34, 21); c.fill(); c.fillStyle = '#fff'; c.fillRect(13, 12, 3, 3); c.fillStyle = '#000'; c.fillRect(13, 13, 2, 2)
  },
  (c: CanvasRenderingContext2D) => { for (let i = 0; i < 1200; i++) { const v = Math.random() * 255; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(i % 40, Math.floor(i / 40), 1, 1) } },
]

interface Thing {
  group: Group
  lamp?: MeshStandardMaterial
  soft: boolean
  hit: number // strength of the last knock
  t: number // seconds since
}

/** One room: a dollhouse cut open at the front, its furniture, and how each thing reacts to being hit. */
export class RoomView {
  readonly group = new Group()
  readonly things = new Map<string, Thing>()
  private room: Room
  private floor: MeshStandardMaterial
  private glow = new PointLight(0xffc070, 0, 4, 1.6)
  private fan?: Object3D
  private spin = 0
  private curtains: Mesh[] = []
  private screen?: MeshBasicMaterial
  private tv = channels.map((draw) => picture(40, 30, draw))
  private channel = 0
  private streaks: InstancedMesh
  private pose = new Object3D()
  private time = 0

  constructor(id: RoomId, models: Models, calm: boolean) {
    this.room = ROOMS[id]
    const look = LOOK[id]
    this.floor = this.shell(look)
    const rug = place(models, { file: 'rugRounded', x: id === 'living' ? 2.75 : 2.9, z: 0.28, paint: {} }, 0.72).obj
    rug.traverse((o) => { if (o instanceof Mesh) o.material = flat(look.rug) })
    this.group.add(rug)
    for (const item of this.room.items) {
      const parts = item.models.map((m) => place(models, m))
      const fixed = Math.min(...item.boxes.map((b) => b[2])) > 0.6 && item.name !== 'lamp'
      const pivot = new Vector3((item.boxes[0][0] + item.boxes.at(-1)![1]) / 2, fixed ? (item.boxes[0][3] > 2 ? HEIGHT : item.boxes[0][3]) : 0, 0)
      const group = new Group()
      group.position.copy(pivot)
      for (const { obj } of parts) group.add(obj)
      if (item.name === 'fan') this.fan = parts[0].obj
      this.extras(item.name, group)
      for (const child of group.children) child.position.sub(pivot)
      this.things.set(item.name, { group, lamp: parts.find((p) => p.lamp)?.lamp, soft: SOFT.has(item.name), hit: 0, t: 9 })
      this.group.add(group)
    }
    this.glow.position.set(id === 'living' ? 2.48 : 0.6, id === 'living' ? 1.6 : 1, 0.3)
    this.group.add(this.glow)
    this.decorate(id)
    this.streaks = new InstancedMesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ color: 0x5fb4ee, transparent: true, opacity: 0, depthWrite: false }), calm ? 0 : 20)
    this.streaks.frustumCulled = false
    this.group.add(this.streaks)
  }

  private shell(look: (typeof LOOK)[RoomId]) {
    const paper = picture(64, 64, (c) => { c.fillStyle = look.wall; c.fillRect(0, 0, 64, 64); c.fillStyle = look.stripe; c.fillRect(0, 0, 32, 64) })
    paper.wrapS = paper.wrapT = RepeatWrapping
    paper.repeat.set(12, 1)
    const boards = picture(256, 256, (c) => {
      c.fillStyle = look.floor; c.fillRect(0, 0, 256, 256); c.fillStyle = look.plank
      for (let r = 0; r < 4; r++) { c.fillRect(0, r * 64, 256, 3); c.fillRect((r * 97) % 256, r * 64, 3, 64) }
    })
    boards.wrapS = boards.wrapT = RepeatWrapping
    boards.repeat.set(3, 1)
    const depth = FRONT - WALL, z = (FRONT + WALL) / 2
    const wall = new Mesh(new PlaneGeometry(WIDTH, HEIGHT), flat('#ffffff', { map: paper }))
    wall.position.set(WIDTH / 2, HEIGHT / 2, WALL)
    const floor = new Mesh(new PlaneGeometry(WIDTH, depth), flat('#ffffff', { map: boards, emissive: new Color(0xff2030), emissiveIntensity: 0 }))
    floor.rotation.x = -Math.PI / 2
    floor.position.set(WIDTH / 2, 0, z)
    wall.receiveShadow = floor.receiveShadow = true
    this.group.add(wall, floor)
    const white = flat(0xffffff), side = flat(look.stripe), W = WIDTH + CUT * 2
    // the inside of each side wall is papered, and the cut edges are white
    for (const x of [-CUT / 2, WIDTH + CUT / 2]) this.group.add(new Mesh(new BoxGeometry(CUT, HEIGHT + CUT * 2, depth + 0.02), [side, side, white, white, white, white]).translateX(x).translateY(HEIGHT / 2).translateZ(z))
    this.group.add(new Mesh(new BoxGeometry(W, CUT, depth + 0.04), white).translateX(WIDTH / 2).translateY(-CUT / 2 - 0.001).translateZ(z))
    this.group.add(new Mesh(new BoxGeometry(W, CUT, depth + 0.04), white).translateX(WIDTH / 2).translateY(HEIGHT + CUT / 2).translateZ(z))
    const skirting = block(WIDTH, 0.1, 0.03, WIDTH / 2, 0.05, WALL + 0.015, white)
    skirting.castShadow = false
    this.group.add(skirting)
    // the roof, for tall screens
    const gable = new Shape().moveTo(-0.35, 0).lineTo(WIDTH + 0.35, 0).lineTo(WIDTH / 2 + 1.1, 1.15).lineTo(WIDTH / 2 - 1.1, 1.15)
    const roof = new Mesh(new ExtrudeGeometry(gable, { depth: depth + 0.2, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3 }), flat(0xff6b57))
    roof.position.set(0, HEIGHT + CUT + 0.05, WALL - 0.1)
    this.group.add(roof, block(0.45, 0.7, 0.4, 4.6, HEIGHT + 1.25, 0, flat(0xffffff)))
    const porthole = new Mesh(new CylinderGeometry(0.3, 0.3, 0.06, 40), white)
    const glass = new Mesh(new CylinderGeometry(0.23, 0.23, 0.08, 40), flat(0xbfeaff, { roughness: 0.2 }))
    for (const m of [porthole, glass]) { m.rotation.x = Math.PI / 2; m.position.set(WIDTH / 2, HEIGHT + 0.7, FRONT + 0.16); this.group.add(m) }
    return floor.material as MeshStandardMaterial
  }

  /** Bits the kit doesn't have, which move with their item. */
  private extras(name: string, group: Group) {
    const rod = (x: number, from: number) => group.add(block(0.025, HEIGHT - from, 0.025, x, (HEIGHT + from) / 2, 0, flat(0x8f97a8)))
    if (name === 'fan') rod(1.2, 2.42)
    if (name === 'ceilingLamp') rod(2.5, 2.46)
    if (name === 'shelf') group.add(block(0.56, 0.035, 0.62, 3.85, 1.513, -0.19, flat(0x14a89d)))
    if (name === 'bear') for (const side of [-1, 1]) {
      const ear = new Mesh(new SphereGeometry(0.085, 20, 14), flat(0xa8623a)), inside = new Mesh(new SphereGeometry(0.05, 16, 12), flat(0xf0b58a))
      ear.scale.z = inside.scale.z = 0.6
      ear.position.set(3.72 + side * 0.2, 1.9, -0.24)
      inside.position.set(3.72 + side * 0.2, 1.895, -0.205)
      ear.castShadow = true
      group.add(ear, inside)
    }
    if (name === 'telly') {
      this.screen = new MeshBasicMaterial({ map: this.tv[0] })
      const screen = new Mesh(new PlaneGeometry(0.4, 0.3), this.screen)
      screen.position.set(5.24, 0.77, 0.236)
      group.add(screen)
    }
  }

  /** Pale things on the back wall that the balloon floats past. */
  private decorate(id: RoomId) {
    const frame = (x: number, y: number, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
      this.group.add(block(w + 0.08, h + 0.08, 0.03, x, y, WALL + 0.015, flat(0xffffff)))
      const art = new Mesh(new PlaneGeometry(w, h), flat('#ffffff', { map: picture(160, 110, draw) }))
      art.position.set(x, y, WALL + 0.032)
      art.receiveShadow = true
      this.group.add(art)
    }
    if (id === 'living') {
      frame(0.85, 1.42, 0.78, 0.5, (c) => {
        c.fillStyle = '#e9f1ee'; c.fillRect(0, 0, 160, 110); c.fillStyle = '#c9dcd8'; c.beginPath(); c.moveTo(0, 110); c.lineTo(50, 40); c.lineTo(100, 110); c.fill()
        c.fillStyle = '#b8d0cc'; c.beginPath(); c.moveTo(60, 110); c.lineTo(110, 55); c.lineTo(160, 110); c.fill(); c.fillStyle = '#f6dfb0'; c.beginPath(); c.arc(122, 30, 12, 0, 7); c.fill()
      })
      frame(5.3, 1.72, 0.5, 0.4, (c) => {
        c.fillStyle = '#f6e4ea'; c.fillRect(0, 0, 160, 110); c.fillStyle = '#e8c3d0'; c.beginPath(); c.arc(80, 60, 30, 0, 7); c.fill()
        c.fillRect(54, 22, 14, 30); c.fillRect(92, 22, 14, 30); c.fillStyle = '#fff'; c.fillRect(66, 52, 8, 8); c.fillRect(88, 52, 8, 8)
      })
    } else {
      frame(2.93, 1.38, 0.62, 0.86, (c) => { c.fillStyle = '#c4e8ff'; c.fillRect(0, 0, 160, 110); c.fillStyle = '#fff'; for (const [x, y] of [[40, 30], [58, 26], [74, 32], [112, 70], [128, 66]]) { c.beginPath(); c.arc(x, y, 13, 0, 7); c.fill() } })
      this.group.add(block(0.03, 0.86, 0.04, 2.93, 1.38, WALL + 0.03, flat(0xffffff)), block(0.62, 0.03, 0.04, 2.93, 1.38, WALL + 0.03, flat(0xffffff)))
      for (const side of [-1, 1]) {
        const cloth = new PlaneGeometry(0.22, 1.02, 6, 8).translate(0, -0.51, 0)
        const curtain = new Mesh(cloth, flat(0xffffff, { side: DoubleSide }))
        curtain.position.set(2.93 + side * 0.33, 1.9, WALL + 0.09)
        curtain.castShadow = true
        curtain.userData.rest = cloth.attributes.position.array.slice()
        this.curtains.push(curtain)
        this.group.add(curtain)
      }
      this.group.add(block(0.95, 0.03, 0.03, 2.93, 1.91, WALL + 0.09, flat(0xe7d9c6)))
      frame(5.4, 1.62, 0.5, 0.36, (c) => { c.fillStyle = '#eef0fb'; c.fillRect(0, 0, 160, 110); c.fillStyle = '#c3cdf0'; c.beginPath(); c.arc(80, 55, 32, 0, 7); c.fill(); c.fillStyle = '#eef0fb'; c.beginPath(); c.arc(94, 47, 28, 0, 7); c.fill() })
    }
  }

  /** The collision boxes, for ?boxes. */
  outline() {
    const line = new LineBasicMaterial({ color: 0xff00ff, depthTest: false })
    for (const [l, r, b, t] of this.room.items.flatMap((i) => i.boxes)) {
      const edges: BufferGeometry = new EdgesGeometry(new PlaneGeometry(r - l, t - b))
      const box = new LineSegments(edges, line)
      box.position.set((l + r) / 2, (b + t) / 2, 0)
      box.renderOrder = 9
      this.group.add(box)
    }
  }

  hit(name: string, speed: number) {
    const thing = this.things.get(name)!
    thing.hit = Math.min(1, 0.45 + speed * 0.12)
    thing.t = 0
    if (name === 'telly' && this.screen) this.screen.map = this.tv[(this.channel = (this.channel + 1) % this.tv.length)]
  }

  /** `wind` is 0–1; `danger` is how close the lowest balloon is to the floor. */
  update(dt: number, wind: number, danger: number) {
    this.time += dt
    let flicker = 1
    for (const thing of this.things.values()) {
      thing.t += dt
      const sway = thing.hit * Math.exp(-5 * thing.t)
      const squash = sway * Math.cos(thing.t * 20) * (thing.soft ? 0.2 : 0.06)
      thing.group.scale.set(1 + squash * 0.35, 1 - squash, 1)
      thing.group.rotation.z = thing.soft ? 0 : sway * Math.sin(thing.t * 17) * 0.13
      if (thing.lamp) {
        const on = thing.t < 0.6 ? 1 - 0.75 * Math.sin((thing.t / 0.6) * Math.PI * 2) ** 2 : 1 // two soft dips: never a fast flash
        thing.lamp.emissiveIntensity = 0.55 * on
        flicker = Math.min(flicker, on)
      }
    }
    this.glow.intensity = 0.9 * flicker
    this.floor.emissiveIntensity = danger * (0.75 + 0.25 * Math.sin(this.time * 14))
    this.spin += (3 + 30 * wind - this.spin) * Math.min(1, dt * 3)
    if (this.fan) this.fan.rotation.y += this.spin * dt
    for (const c of this.curtains) {
      const p = c.geometry.attributes.position, rest = c.userData.rest as Float32Array
      for (let i = 0; i < p.count; i++) {
        const down = -rest[i * 3 + 1]
        p.setX(i, rest[i * 3] + down * wind * (0.3 + 0.08 * Math.sin(this.time * 9 + down * 5)))
        p.setZ(i, 0.025 * Math.sin(rest[i * 3] * 60) + down * wind * 0.2)
      }
      p.needsUpdate = true
      c.geometry.computeVertexNormals()
    }
    this.blow(wind)
  }

  private blow(wind: number) {
    const { area: [l, r, b, t], push } = this.room.wind
    ;(this.streaks.material as MeshBasicMaterial).opacity = wind * 0.75
    this.streaks.visible = wind > 0
    if (!wind) return
    const down = push[1] !== 0
    for (let i = 0; i < this.streaks.count; i++) {
      const lane = ((i * 0.618) % 1) * 0.92 + 0.04
      const along = (this.time * (0.7 + (i % 5) * 0.09) + i * 0.37) % 1
      const fade = Math.sin(along * Math.PI)
      this.pose.position.set(down ? l + (r - l) * lane : l + (r - l) * along, down ? t - (t - b) * along : b + (t - b) * lane, 0.25)
      this.pose.scale.set(down ? 0.016 : 0.38 * fade + 0.001, down ? 0.38 * fade + 0.001 : 0.016, 1)
      this.pose.updateMatrix()
      this.streaks.setMatrixAt(i, this.pose.matrix)
    }
    this.streaks.instanceMatrix.needsUpdate = true
  }
}
