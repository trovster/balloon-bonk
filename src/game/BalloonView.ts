import {
  BufferAttribute, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial,
  PlaneGeometry, SphereGeometry, TorusGeometry, type Scene,
} from 'three'
import { RADIUS, type Balloon, type Box } from '../sim/Balloon'
import { picture } from './RoomView'

const COLOURS = [0xff2f45, 0xffc21f, 0x2f9bff]
const ROPE = 9
const ROPE_LENGTH = 0.055

const body = new SphereGeometry(1, 48, 32)
{
  // a balloon is round on top and narrows to the knot
  const p = body.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i), down = Math.max(0, -y)
    const pinch = 1 - 0.22 * down ** 1.6
    p.setXYZ(i, p.getX(i) * pinch, y * (1.04 + 0.1 * down), p.getZ(i) * pinch)
  }
  body.computeVertexNormals()
}
const knot = new ConeGeometry(0.13, 0.17, 16)
const ball = new SphereGeometry(1, 20, 14)
const smile = new TorusGeometry(0.17, 0.035, 8, 20, Math.PI)
const white = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 })
const black = new MeshStandardMaterial({ color: 0x1d1533, roughness: 0.2 })
const string = new MeshBasicMaterial({ color: 0x9a8fb8, side: DoubleSide })
const shade = new MeshBasicMaterial({
  transparent: true, depthWrite: false,
  map: picture(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 4, 32, 32, 32); g.addColorStop(0, 'rgba(30,15,45,.6)'); g.addColorStop(1, 'rgba(30,15,45,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64) }),
})

/** The balloon's looks: squash, googly eyes, a string, and the shadow that shows where it will land. */
export class BalloonView {
  readonly group = new Group()
  readonly balloon: Balloon
  private skin = new Group()
  private eyes: Mesh[] = []
  private grin = new Mesh(smile, black)
  private gasp = new Mesh(ball, black)
  private rope: { x: number; y: number; px: number; py: number }[]
  private ribbon: Mesh<BufferGeometry>
  private shadow = new Mesh(new PlaneGeometry(1, 1), shade.clone())
  private squash = 0
  private bounce = 0
  private shock = 0
  private blink = 2
  /** Seconds since it landed: it whizzes about as it deflates. */
  private flat = -1
  private spin = Math.random() < 0.5 ? -1 : 1

  constructor(balloon: Balloon, index: number) {
    this.balloon = balloon
    const colour = COLOURS[index % COLOURS.length]
    const rubber = new MeshPhysicalMaterial({ color: colour, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 })
    const skin = new Mesh(body, rubber), tie = new Mesh(knot, rubber)
    tie.position.y = -1.2
    skin.castShadow = true
    this.skin.add(skin, tie)
    for (const side of [-1, 1]) {
      const eye = new Mesh(ball, white), pupil = new Mesh(ball, black)
      eye.scale.set(0.23, 0.27, 0.12)
      eye.position.set(side * 0.29, 0.2, 0.9)
      pupil.scale.set(0.5, 0.5, 0.5)
      pupil.position.z = 0.75
      eye.add(pupil)
      this.eyes.push(eye)
      this.skin.add(eye)
    }
    this.grin.rotation.z = Math.PI
    this.grin.position.set(0, -0.16, 0.97)
    this.gasp.position.set(0, -0.27, 0.93)
    this.gasp.scale.set(0.12, 0.16, 0.06)
    this.skin.add(this.grin, this.gasp)
    this.skin.scale.setScalar(RADIUS)
    this.rope = Array.from({ length: ROPE }, (_, i) => { const y = balloon.y - RADIUS * 1.2 - i * ROPE_LENGTH; return { x: balloon.x, y, px: balloon.x, py: y } })
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(ROPE * 6), 3))
    geometry.setIndex(Array.from({ length: ROPE - 1 }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => n + i * 2)).flat())
    this.ribbon = new Mesh(geometry, string)
    this.ribbon.frustumCulled = false
    this.shadow.rotation.x = -Math.PI / 2
    this.group.add(this.skin, this.ribbon, this.shadow)
  }

  /** Squash on impact, then spring back. */
  hit(strength: number, shock = 0) {
    this.bounce -= Math.min(9, 2 + strength * 1.6)
    this.shock = Math.max(this.shock, shock)
  }
  land() { this.flat = 0 }
  get done() { return this.flat > 1.1 }

  update(dt: number, boxes: Box[]) {
    const b = this.balloon
    this.bounce += (-260 * this.squash - 11 * this.bounce) * dt
    this.squash = Math.max(-0.32, Math.min(0.3, this.squash + this.bounce * dt))
    this.shock = Math.max(0, this.shock - dt)
    this.blink -= dt
    let size = RADIUS
    if (this.flat >= 0) {
      const t = (this.flat += dt)
      b.x += Math.cos(t * 17) * 2.6 * dt * this.spin
      b.y = Math.max(RADIUS * 0.5, b.y + (Math.sin(t * 13) * 2 + 0.9) * dt)
      size *= Math.max(0.12, 1 - t * 0.9)
      this.skin.rotation.z += 16 * dt * this.spin
      this.group.visible = !this.done
    } else this.skin.rotation.z = Math.max(-0.35, Math.min(0.35, -b.vx * 0.13))
    this.skin.position.set(b.x, b.y, 0)
    this.skin.scale.set(size * (1 - this.squash * 0.7), size * (1 + this.squash), size * (1 - this.squash * 0.7))

    const scared = this.flat >= 0 || this.shock > 0 || (b.y < 0.75 && b.vy < 0)
    this.grin.visible = !scared
    this.gasp.visible = scared
    if (this.blink < -0.12) this.blink = 1.5 + Math.random() * 3
    for (const eye of this.eyes) {
      eye.scale.y = this.blink < 0 ? 0.03 : scared ? 0.32 : 0.27
      eye.children[0].position.x = Math.max(-0.4, Math.min(0.4, b.vx * 0.25))
      eye.children[0].position.y = Math.max(-0.45, Math.min(0.4, b.vy * 0.3))
    }
    this.string(dt, size)

    // straight down to whatever is underneath
    const under = boxes.filter((q) => b.x > q[0] && b.x < q[1] && q[3] < b.y).reduce((top, q) => Math.max(top, q[3]), 0)
    const far = Math.min(1, (b.y - under) / 2)
    this.shadow.position.set(b.x, under + 0.012, 0.02)
    this.shadow.scale.setScalar(0.32 + 0.3 * far)
    this.shadow.material.opacity = 1 - 0.65 * far
    this.shadow.visible = this.flat < 0
  }

  private string(dt: number, size: number) {
    const b = this.balloon, rope = this.rope, drop = size * 1.27, a = this.skin.rotation.z
    const h = Math.min(dt, 1 / 30)
    for (const p of rope) {
      const vx = (p.x - p.px) * 0.94, vy = (p.y - p.py) * 0.94
      p.px = p.x; p.py = p.y
      p.x += vx; p.y += vy - 4 * h * h
    }
    for (let pass = 0; pass < 6; pass++) {
      rope[0].x = b.x + Math.sin(a) * drop
      rope[0].y = b.y - Math.cos(a) * drop
      for (let i = 1; i < ROPE; i++) {
        const p = rope[i - 1], q = rope[i], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, k = (d - ROPE_LENGTH) / d / (i === 1 ? 1 : 2)
        if (i > 1) { p.x += dx * k; p.y += dy * k }
        q.x -= dx * k; q.y -= dy * k
        if (q.y < 0.01) q.y = 0.01
      }
    }
    const at = this.ribbon.geometry.attributes.position
    for (let i = 0; i < ROPE; i++) {
      const p = rope[Math.max(0, i - 1)], q = rope[Math.min(ROPE - 1, i + 1)], d = Math.hypot(q.x - p.x, q.y - p.y) || 1
      const nx = (-(q.y - p.y) / d) * 0.007, ny = ((q.x - p.x) / d) * 0.007
      at.setXYZ(i * 2, rope[i].x + nx, rope[i].y + ny, 0.01)
      at.setXYZ(i * 2 + 1, rope[i].x - nx, rope[i].y - ny, 0.01)
    }
    at.needsUpdate = true
  }

  dispose() {
    this.ribbon.geometry.dispose()
    ;((this.skin.children[0] as Mesh).material as MeshPhysicalMaterial).dispose()
  }
}

/** A cartoon glove that pops up, smacks and drops away. A few, so two fingers can bonk at once. */
export class Hands {
  private hands: { group: Group; t: number; x: number; y: number; tilt: number }[] = []
  private next = 0

  constructor(scene: Scene) {
    const glove = new MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), cuff = new MeshStandardMaterial({ color: 0xffc21f, roughness: 0.6 })
    for (let n = 0; n < 3; n++) {
      const group = new Group()
      const part = (geometry: BufferGeometry, x: number, y: number, z: number, turn = 0, material = glove) => {
        const mesh = new Mesh(geometry, material)
        mesh.position.set(x, y, z)
        mesh.rotation.z = turn
        mesh.castShadow = true
        group.add(mesh)
        return mesh
      }
      part(ball, 0, -0.1, 0).scale.set(0.1, 0.1, 0.05)
      for (let i = 0; i < 4; i++) part(new CapsuleGeometry(0.026, 0.07, 6, 12), -0.07 + i * 0.047, 0.01 - Math.abs(i - 1.4) * 0.012, 0, (1.5 - i) * 0.13)
      part(new CapsuleGeometry(0.028, 0.055, 6, 12), 0.115, -0.1, 0.01, -0.85)
      part(new CylinderGeometry(0.075, 0.085, 0.07, 20), 0, -0.22, 0, 0, cuff)
      group.visible = false
      group.renderOrder = 2
      scene.add(group)
      this.hands.push({ group, t: 9, x: 0, y: 0, tilt: 0 })
    }
  }

  /** `dx` and `dy` are which way it pushes. */
  smack(x: number, y: number, dx: number, dy: number) {
    Object.assign(this.hands[this.next++ % this.hands.length], { t: 0, x, y, tilt: Math.atan2(-dx, dy) })
  }

  update(dt: number) {
    for (const h of this.hands) {
      h.t += dt
      h.group.visible = h.t < 0.34
      if (!h.group.visible) continue
      const away = h.t < 0.05 ? 1 - h.t / 0.05 : Math.max(0, (h.t - 0.12) / 0.22) ** 1.6
      const reach = 0.05 - away * 0.5
      h.group.position.set(h.x - Math.sin(h.tilt) * reach, h.y + Math.cos(h.tilt) * reach, 0.24)
      h.group.rotation.z = h.tilt
      h.group.scale.setScalar(1.25 * (1 - 0.5 * away))
    }
  }
}
