import * as T from "three"
import { carById } from "../game/cars"
import { kinds, type Traffic } from "../game/drive"
import { clamp, damp, grade, hash, roadX, roadY, smooth, yaw } from "../game/road"
import type { Melon, Mission } from "../game/story"
import type { Contacts, Effects } from "./effects"
import { Glows, lit, U } from "./light"
import { canvasMap, MeshBatch } from "./mesh"
import {
  build,
  cargo,
  CRATE,
  fanBlades,
  fanWing,
  join,
  melon,
  outfit,
  propeller,
  quadcopter,
  rider,
  tones,
  trafficModel,
  wheelInto,
  type Rig,
} from "./models"

export type Pose = {
  s: number
  x: number
  y: number
  theta: number
  speed: number
  vx: number
  vy: number
  steer: number
  throttle: number
  braking: boolean
  pitch: number
  flying: boolean
  kicking: number
  kickSide: number
  beam: boolean
  flash: number
  hazard: boolean
  blink: number
  elapsed: number
  gear: string
}
const red = new T.Color(0xff2a18),
  white = new T.Color(0xfff1d2),
  amber = new T.Color(0xff9420),
  jet = new T.Color(0x4fd2ff),
  spot = new T.Vector3(),
  o = new T.Object3D()
export const blinkOn = (t: number) => t % 0.72 < 0.38
const paintwork = lit({ coat: true })
const plain = lit()

function castAll(root: T.Object3D) {
  root.traverse((m) => {
    if (m instanceof T.Mesh) m.castShadow = m.receiveShadow = true
  })
}
export class PlayerCar {
  readonly root = new T.Group()
  readonly model = new T.Group()
  private readonly rig: Rig
  private readonly wheels: T.Mesh[] = []
  private readonly shell: T.Mesh
  private readonly base: Float32Array
  private readonly rear = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  private readonly wings: { group: T.Group; blades: T.Mesh }[] = []
  private readonly driver?: { group: T.Group; sit: T.Mesh; kick: T.Mesh }
  private bed?: { box: T.Group; open: T.Group; load: T.InstancedMesh }
  private readonly spec
  private tint = -1
  private spin = 0
  private wing = 0
  private roll = 0
  private lean = 0
  private squat = 0
  constructor(
    private readonly scene: T.Scene,
    readonly id: string,
  ) {
    this.spec = carById(id)
    this.rig = build(id)
    const { shape, wheel, wheels } = this.rig
    this.shell = new T.Mesh(shape.body.geometry(), paintwork)
    // Bodywork shares the plain shader, so drop the marker that traffic uses for tinting.
    const fx = this.shell.geometry.getAttribute("fx") as T.BufferAttribute
    for (let i = 0; i < fx.count; i++) if (fx.getY(i) >= 1.9) fx.setY(i, fx.getY(i) - 2)
    this.base = Float32Array.from(this.shell.geometry.getAttribute("color").array)
    this.model.add(this.shell)
    const rest = [shape.trim, shape.glass, shape.lights].filter((b) => b.size).map((b) => b.geometry())
    this.model.add(new T.Mesh(join(rest), paintwork))
    if (shape.tail.size) this.model.add(new T.Mesh(shape.tail.geometry(), this.rear))
    this.root.add(this.model)
    for (const side of [-1, 1]) {
      const b = new MeshBatch()
      wheelInto(b, 0, 0, 0, wheel.r, wheel.w, side, wheel.rim, 22, wheel.spokes)
      if (id === "moto") wheelInto(b, 0, 0, 0, wheel.r, wheel.w, -side, wheel.rim, 22, wheel.spokes)
      const g = b.geometry()
      wheels.forEach(([x, y, z]) => {
        if ((x < 0 ? -1 : 1) !== side) return
        const m = new T.Mesh(g, plain)
        m.position.set(x, y, z)
        m.rotation.order = "YXZ"
        this.wheels.push(m)
        ;(id === "moto" ? this.model : this.root).add(m)
      })
    }
    if (id === "sky")
      for (const side of [-1, 1]) {
        const group = new T.Group(),
          blades = new T.Mesh(fanBlades(), plain)
        group.add(new T.Mesh(fanWing(side), paintwork), blades)
        blades.position.set(side, 0.58, 0.04)
        group.position.set(side * 0.86, 0.12, 0.15)
        this.model.add(group)
        this.wings.push({ group, blades })
      }
    if (id === "moto") {
      const group = new T.Group(),
        part = (name: "base" | "sit" | "kick") => {
          const m = new T.Mesh(rider(outfit, name).geometry(), plain)
          group.add(m)
          return m
        }
      part("base")
      this.driver = { group, sit: part("sit"), kick: part("kick") }
      this.model.add(group)
    }
    if (id === "truck") {
      const make = (open: boolean) => {
        const v = cargo(open),
          g = new T.Group()
        const parts = [v.trim, v.lights].filter((b) => b.size).map((b) => b.geometry())
        g.add(new T.Mesh(join(parts), plain))
        if (v.body.size) g.add(new T.Mesh(v.body.geometry(), plain))
        this.model.add(g)
        return g
      }
      const load = new T.InstancedMesh(melon(), plain, 40)
      load.frustumCulled = false
      let n = 0
      for (let layer = 0; layer < 2; layer++)
        for (let j = 0; j < (layer ? 4 : 5) && n < 40; j++)
          for (let i = 0; i < (layer ? 4 : 5) && n < 40; i++) {
            o.position.set(
              (i - (layer ? 1.5 : 2)) * 0.46,
              CRATE.y + 0.27 + layer * 0.4,
              CRATE.front + 0.5 + (j + layer * 0.5) * 1.15 + hash(n) * 0.3,
            )
            o.rotation.set(hash(n, 1) * 6, hash(n, 2) * 6, 0)
            o.scale.setScalar(0.92 + hash(n, 3) * 0.3)
            o.updateMatrix()
            load.setMatrixAt(n++, o.matrix)
          }
      this.bed = { box: make(false), open: make(true), load }
      this.model.add(load)
      this.haul(-1)
    }
    castAll(this.root)
    scene.add(this.root)
  }
  // -1 carries the closed box, any other number is melons in the open bed.
  haul(count: number) {
    if (!this.bed) return
    this.bed.box.visible = count < 0
    this.bed.open.visible = this.bed.load.visible = count >= 0
    this.bed.load.count = Math.max(0, count)
  }
  get eye() {
    return this.rig.eye
  }
  paint(color: number) {
    if (color === this.tint) return
    this.tint = color
    const c = new T.Color(color),
      a = this.shell.geometry.getAttribute("color") as T.BufferAttribute
    for (let i = 0; i < a.count; i++)
      a.setXYZ(i, this.base[i * 3] * c.r, this.base[i * 3 + 1] * c.g, this.base[i * 3 + 2] * c.b)
    a.needsUpdate = true
  }
  show(on: boolean) {
    this.root.visible = on
  }
  dispose() {
    this.scene.remove(this.root)
    this.root.traverse((m) => {
      if (m instanceof T.Mesh) m.geometry.dispose()
    })
    this.rear.dispose()
  }
  update(d: Pose, dt: number, glows: Glows, contacts: Contacts, display = false) {
    const ground = roadY(d.s),
      heading = yaw(d.s) - d.theta,
      tilt = grade(d.s) * Math.cos(d.theta)
    this.root.position.set(roadX(d.s) + d.x, ground + d.y, -d.s)
    this.root.rotation.set(tilt + clamp(d.vy * 0.022, -0.17, 0.2) * Number(d.y > 0.15), heading, 0, "YXZ")
    const pace = Math.abs(d.speed),
      moto = this.id === "moto"
    this.roll = damp(
      this.roll,
      moto
        ? -clamp(d.steer * pace * 0.035, -0.62, 0.62)
        : d.steer * clamp(pace / 22) * (d.flying ? -0.3 : this.id === "truck" ? 0.055 : 0.05),
      9,
      dt,
    )
    this.squat = damp(
      this.squat,
      d.braking && pace > 1.5 ? -0.028 : d.throttle * 0.016 * clamp(1.4 - pace / 40),
      7,
      dt,
    )
    this.model.rotation.z = this.roll
    const lift = moto ? d.pitch : 0
    // A motorcycle pivots on whichever wheel is still on the road.
    const pivot = lift > 0 ? 0.7 : -0.72
    this.model.rotation.x = lift + this.squat * (moto ? 0.4 : 1)
    this.model.position.set(
      0,
      moto
        ? pivot * Math.sin(lift) + 0.32 * (1 - Math.cos(lift))
        : Math.sin(d.s * 1.4) * clamp(pace / 30) * 0.007,
      moto ? pivot * (1 - Math.cos(lift)) : 0,
    )
    this.spin = (this.spin - (d.speed * dt) / this.rig.wheel.r) % (Math.PI * 2)
    const steered = display ? 0.35 : -d.steer * (0.42 - clamp(pace / 60) * 0.26)
    this.wheels.forEach((m) => {
      m.rotation.x = this.spin
      if (m.position.z < -0.6 && !(this.id === "truck" && m.position.z > -3)) m.rotation.y = steered
    })
    if (this.driver) {
      const kick = d.kicking > 0 ? Math.sin((d.kicking / 0.5) * Math.PI) : 0
      const g = this.driver.group
      g.scale.x = d.kicking > 0 ? d.kickSide : 1
      this.driver.sit.visible = d.kicking <= 0
      this.driver.kick.visible = d.kicking > 0
      this.driver.kick.scale.x = 0.45 + kick * 0.6
      this.lean = damp(this.lean, clamp(pace / 60) * 0.12, 4, dt)
      g.rotation.x = -this.lean - lift * 0.35
      g.rotation.z = -this.roll * 0.12
    }
    this.wing = damp(this.wing, d.flying || d.y > 1 ? 1 : 0.0, 6, dt)
    this.wings.forEach((w, i) => {
      w.group.scale.setScalar(0.24 + this.wing * 0.76)
      w.group.visible = this.wing > 0.04
      w.blades.rotation.y += dt * (d.flying ? 46 : 9) * (i ? 1 : -1)
    })
    this.rear.color.setScalar(d.braking ? 3.2 : 1 + U.uNight.value * 0.5)
    contacts.add(
      this.root.position.x,
      ground,
      -d.s,
      heading,
      tilt,
      this.spec.width * (moto ? 1.9 : 1.55),
      this.spec.length * 1.32,
      d.y,
    )
    if (!this.root.visible) return
    this.root.updateMatrixWorld()
    const night = U.uNight.value
    const lampOn = night > 0.25 || d.beam || d.flash > 0 || U.uWet.value > 0.4
    const glow = (
      p: readonly [number, number, number],
      size: number,
      tone: T.Color,
      power: number,
      stretch = 1,
    ) => {
      spot.set(...p).applyMatrix4(this.model.matrixWorld)
      glows.add(spot.x, spot.y, spot.z, size, tone, power, stretch)
    }
    for (const p of this.rig.tail)
      glow(p, d.braking ? 0.62 : 0.4, red, d.braking ? 1.35 : lampOn ? 0.55 : 0.0, 0.72)
    if (d.gear === "R") glow(this.rig.tail[0], 0.36, white, 0.8)
    if (lampOn)
      for (const p of this.rig.head) glow(p, d.beam || d.flash % 0.3 > 0.15 ? 0.8 : 0.5, white, 0.75)
    if (blinkOn(d.elapsed)) {
      const half = this.spec.width / 2,
        back = this.spec.length / 2
      for (const side of [-1, 1])
        if (d.hazard || d.blink === side)
          for (const z of [-back, back]) glow([side * half * 0.94, this.rig.tail[0][1], z], 0.4, amber, 1.3)
    }
    if (this.wing > 0.05)
      for (const s of [-1, 1]) {
        if (d.flying) glow([s * 1.86, 0.5, 0.2], 0.5, jet, 0.5, 1)
        glow([s * 0.55, 0.72, 2.52], 0.42 + 0.06 * Math.sin(d.elapsed * 50), jet, d.flying ? 1.6 : 0.4)
      }
    if (night > 0.2 && U.uWet.value > 0.3)
      for (const p of this.rig.tail) glow([p[0], 0.04, p[2] + 1.4], 0.5, red, d.braking ? 0.7 : 0.3, 1.8)
  }
}

const capacity = 34
export class TrafficView {
  private readonly meshes: T.InstancedMesh[]
  private readonly material = lit({ painted: true, coat: true })
  private readonly count = new Array(kinds.length).fill(0)
  private time = 0
  constructor(scene: T.Scene) {
    this.meshes = kinds.map((_, kind) => {
      const m = new T.InstancedMesh(trafficModel(kind), this.material, kind === 8 ? 2 : capacity)
      m.setColorAt(0, tones[0])
      m.count = 0
      m.frustumCulled = false
      m.castShadow = true
      m.receiveShadow = kind === 7 || kind === 8
      m.instanceMatrix.setUsage(T.DynamicDrawUsage)
      scene.add(m)
      return m
    })
  }
  private put(kind: number, tone: number) {
    const m = this.meshes[kind],
      i = this.count[kind]
    if (i >= m.instanceMatrix.count) return
    o.updateMatrix()
    m.setMatrixAt(i, o.matrix)
    m.setColorAt(i, tones[tone % tones.length])
    this.count[kind]++
  }
  update(
    cars: readonly Traffic[],
    s: number,
    dt: number,
    glows: Glows,
    contacts: Contacts,
    clock: number,
    twin: (s: number) => boolean,
  ) {
    this.time += dt
    this.count.fill(0)
    const night = U.uNight.value,
      dim = Math.max(night, U.uWet.value * 0.6)
    o.rotation.order = "YXZ"
    for (const v of cars) {
      const gap = v.s - s
      if (gap > 440 || gap < -170 || v.hit > 2.4) continue
      const k = kinds[v.kind],
        t = v.hit,
        slope = grade(v.s),
        x = roadX(v.s) + v.x
      const ground = roadY(v.s)
      if (t) {
        // Tumbling arc with one bounce.
        const p = v.power,
          air = 1.15 * p
        const height =
          t < air
            ? 8.2 * p * t * (1 - t / air) * 1.25
            : 1.4 * Math.abs(Math.sin((t - air) * 4)) * Math.max(0, 1 - (t - air))
        o.position.set(
          x + v.dir * p * t * (10 - 1.6 * t),
          ground + height + k.h * 0.15 * Math.min(1, t * 3),
          -v.s,
        )
        o.rotation.set(slope + t * 3.3 * p, yaw(v.s) - v.dir * t * 2.7, -v.dir * t * 4.6 * p)
        o.scale.setScalar(1 - smooth(2, 2.4, t))
      } else {
        const steer = v.kind === 9 ? clamp(v.dir * 0.07, -0.5, 0.5) : 0
        const drift =
          v.blink && Math.abs(v.x - [-4.4, 0, 4.4][v.lane]) > 0.1
            ? Math.sign([-4.4, 0, 4.4][v.lane] - v.x) * 0.05
            : 0
        o.position.set(x, ground, -v.s)
        o.rotation.set(slope - (v.brake ? 0.012 : 0), yaw(v.s) - drift, -steer)
        o.scale.setScalar(1)
      }
      this.put(v.kind, v.tone)
      if (v.kind === 8) continue
      contacts.add(
        o.position.x,
        ground,
        -v.s,
        o.rotation.y,
        slope,
        k.w * 1.5,
        k.l * 1.28,
        t ? o.position.y - ground : 0,
      )
      if (t > 0.6) continue
      const tail = [0.76, 0.78, 0.92, 1, 0.82, 0.82, 1.2, 0.35, 0, 0.86][v.kind],
        half = v.kind === 9 ? 0 : k.w / 2 - 0.2
      const c = Math.cos(o.rotation.y),
        sn = Math.sin(o.rotation.y)
      const lamp = (
        side: number,
        y: number,
        z: number,
        size: number,
        tone: T.Color,
        power: number,
        stretch = 1,
      ) =>
        glows.add(
          o.position.x + side * c + z * sn,
          ground + y,
          o.position.z - side * sn + z * c,
          size,
          tone,
          power,
          stretch,
        )
      const back = k.l / 2 + 0.06
      if (gap > -8 && (v.brake || dim > 0.2))
        for (const side of half ? [-half, half] : [0]) {
          lamp(side, tail, back, v.brake ? 0.55 : 0.36, red, v.brake ? 1.2 : 0.55 * dim, 0.75)
          if (U.uWet.value > 0.4) lamp(side, 0.05, back + 1.2, 0.42, red, 0.35, 1.9)
        }
      if (gap < 12 && dim > 0.2)
        for (const side of half ? [-half, half] : [0]) lamp(side, 0.75, -back, 0.75, white, 0.95 * dim)
      if (v.blink && blinkOn(this.time + v.id * 0.13))
        for (const z of [-back, back]) lamp(v.blink * (k.w / 2), tail, z, 0.4, amber, 1.3)
    }
    // The opposite carriageway is scenery, so it only needs a clock.
    for (let i = 0; i < 20; i++) {
      const speed = 27 + (i % 3) * 3,
        span = 640
      const at = s - 120 + ((((i * 137.3 + 40 * hash(i) - speed * clock - (s - 120)) % span) + span) % span)
      if (!twin(at)) continue
      const kind = [0, 1, 2, 4, 0, 3, 5, 1, 6, 2][i % 10],
        lane = -16.1 - (i % 3) * 4.1
      o.position.set(roadX(at) + lane, roadY(at), -at)
      o.rotation.set(-grade(at), yaw(at) + Math.PI, 0)
      o.scale.setScalar(1)
      this.put(kind, i * 5)
      contacts.add(o.position.x, roadY(at), -at, o.rotation.y, 0, kinds[kind].w * 1.5, kinds[kind].l * 1.25)
      if (dim > 0.2 && at > s - 10)
        for (const side of [-0.7, 0.7])
          glows.add(
            o.position.x + side,
            roadY(at) + 0.78,
            -at + kinds[kind].l / 2 + 0.1,
            0.9,
            white,
            1.05 * dim,
          )
    }
    o.rotation.order = "XYZ"
    o.scale.setScalar(1)
    this.meshes.forEach((m, i) => {
      m.count = this.count[i]
      m.visible = m.count > 0
      if (!m.visible) return
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    })
  }
}
// Loose melons, the drone and its rings.
export class StoryProps {
  private readonly melons: T.InstancedMesh
  private readonly rings: T.InstancedMesh<T.TorusGeometry, T.MeshBasicMaterial>
  readonly drone = new T.Group()
  private readonly blades: T.Mesh[] = []
  private readonly tone = new T.Color()
  private bank = 0
  constructor(scene: T.Scene) {
    this.melons = new T.InstancedMesh(melon(), plain, 40)
    this.melons.castShadow = true
    this.rings = new T.InstancedMesh(
      new T.TorusGeometry(1.75, 0.13, 8, 36),
      new T.MeshBasicMaterial({ color: 0xffffff }),
      22,
    )
    this.rings.setColorAt(0, this.tone)
    for (const m of [this.melons, this.rings]) {
      m.frustumCulled = false
      m.count = 0
      scene.add(m)
    }
    this.drone.add(new T.Mesh(quadcopter(), plain))
    const p = propeller()
    for (const x of [-1, 1])
      for (const z of [-1, 1]) {
        const m = new T.Mesh(p, plain)
        m.position.set(x * 0.62, 0, z * 0.56)
        this.drone.add(m)
        this.blades.push(m)
      }
    castAll(this.drone)
    this.drone.visible = false
    scene.add(this.drone)
  }
  update(
    mission: Mission | undefined,
    s: number,
    dt: number,
    glows: Glows,
    contacts: Contacts,
    fx: Effects,
  ) {
    const loose: Melon[] = mission?.melons ?? []
    this.melons.count = Math.min(40, loose.length)
    loose.slice(0, 40).forEach((m, i) => {
      o.position.set(roadX(m.s) + m.x, roadY(m.s) + m.y, -m.s)
      o.rotation.set(-m.s * 3, m.age, m.x * 3)
      o.scale.setScalar(1.05)
      o.updateMatrix()
      this.melons.setMatrixAt(i, o.matrix)
    })
    this.melons.instanceMatrix.needsUpdate = true
    const p = mission?.drone
    this.drone.visible = !!p?.on
    this.rings.count = 0
    if (!p?.on) return
    const at = s + p.ahead
    this.bank = damp(this.bank, p.tilt, 8, dt)
    this.drone.position.set(roadX(at) + p.x, roadY(at) + p.h, -at)
    this.drone.rotation.set(-0.16, yaw(at), -this.bank * 0.42, "YXZ")
    this.blades.forEach((b, i) => (b.rotation.y += dt * 52 * (i % 3 ? 1 : -1)))
    contacts.add(this.drone.position.x, roadY(at), -at, 0, 0, 1.5, 1.5, p.h * 0.4)
    glows.add(this.drone.position.x, this.drone.position.y, -at + 0.5, 0.3, red, 0.9)
    let n = 0
    for (const r of mission?.rings ?? []) {
      if (r.s < s - 6 || r.s > s + 330) continue
      o.position.set(roadX(r.s) + r.x, roadY(r.s) + r.h, -r.s)
      o.rotation.set(0, yaw(r.s), 0)
      o.scale.setScalar(r.state === 1 ? 1.12 : 1)
      o.updateMatrix()
      this.rings.setMatrixAt(n, o.matrix)
      this.rings.setColorAt(
        n++,
        this.tone.setHex(r.state === 1 ? 0x66ffb0 : r.state === 2 ? 0x55617a : 0xffc25a),
      )
      if (!r.state) glows.add(o.position.x, o.position.y, o.position.z, 2.7, amber, 0.35)
    }
    this.rings.count = n
    this.rings.instanceMatrix.needsUpdate = true
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true
    void fx
  }
}
export class Bubble {
  private readonly sprite: T.Sprite
  private life = 0
  constructor(scene: T.Scene) {
    this.sprite = new T.Sprite(
      new T.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }),
    )
    this.sprite.visible = false
    this.sprite.renderOrder = 9
    scene.add(this.sprite)
  }
  say(text: string) {
    this.sprite.material.map?.dispose()
    this.sprite.material.map = canvasMap(128, 144, (c) => {
      c.fillStyle = "#f6ecd2"
      c.beginPath()
      c.roundRect(8, 8, 112, 104, 34)
      c.fill()
      c.beginPath()
      c.moveTo(50, 108)
      c.lineTo(64, 136)
      c.lineTo(80, 108)
      c.fill()
      c.font = "68px 'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif"
      c.textAlign = "center"
      c.fillText(text, 64, 85)
    })
    this.sprite.material.needsUpdate = true
    this.life = 2.6
  }
  update(p: T.Vector3, height: number, dt: number) {
    this.life = Math.max(0, this.life - dt)
    this.sprite.visible = this.life > 0
    if (!this.life) return
    const pop = Math.min(1, (2.6 - this.life) * 6) * Math.min(1, this.life * 5)
    this.sprite.position.set(p.x, p.y + height + 0.8 + Math.sin(this.life * 5) * 0.05, p.z)
    this.sprite.scale.set(1.25 * pop, 1.4 * pop, 1)
  }
  dispose(scene: T.Scene) {
    scene.remove(this.sprite)
    this.sprite.material.map?.dispose()
    this.sprite.material.dispose()
  }
}
