import * as T from "three"
import { basic, MeshBatch, type P } from "./mesh"
import { DISTANCE, roadX, roadY, rng } from "../game/road"
import type { Drive } from "../game/drive"

const white = 0xf5f7f6
const orange = 0xf25835
const navy = 0x174261
const teal = 0x18a59e

// The rim rotates about the axle. Each gondola remains upright on its own suspension.
export class Harbor {
  private root = new T.Group()
  private rotor = new T.Group()
  private gondolas: T.InstancedMesh
  private transform = new T.Object3D()
  private elapsed = 0
  private readonly count = 20
  private readonly radius = 21.4
  private readonly height = 18.8
  constructor(scene: T.Scene) {
    scene.add(this.root)
    const base = new MeshBatch(),
      hoop = new MeshBatch(),
      cab = new MeshBatch()
    const radius = this.radius
    base.box(0, -7.5, 0, 64, 3.5, 21, 0x597884)
    base.box(0, -5.6, 0, 64.7, 0.47, 21.8, 0xe2c5a2)
    base.box(0, -5.05, 0, 45, 1.53, 11, 0x80a5ac)
    for (let i = -7; i <= 7; i++) {
      base.box(i * 4, -3.77, -3.8, 3.65, 2.95, 4.6, i % 2 === 0 ? white : teal)
      base.box(i * 4, -2.09, -3.8, 3.94, 0.39, 5.1, orange)
      base.box(i * 4, -3.39, -1.36, 3.12, 1.32, 0.25, navy)
    }
    for (const side of [-1, 1]) {
      for (const k of [-1, 1]) {
        base.beam([k * 10, -4.16, side * 4.84], [0, this.height, side * 2.68], 1.03, white, 7, 0.48)
        base.beam([k * 6.22, 4.6, side * 4.05], [0, 8.6, side * 3.65], 0.39, orange)
      }
      base.beam([-8.35, -0.33, side * 4.56], [8.35, -0.33, side * 4.56], 0.41, orange, 5)
      base.beam([0, this.height, side * 1.25], [0, this.height, side * 3.25], 2.32, orange, 16)
      base.beam([0, this.height, side * 3.24], [0, this.height, side * 3.4], 1.48, white, 16)
      const point = (i: number, r: number, z: number): P => {
        const angle = (i / this.count) * Math.PI * 2
        return [Math.cos(angle) * r, Math.sin(angle) * r, z * side]
      }
      for (let n = 0; n < this.count; n++) {
        for (const rad of [radius, radius - 1.5])
          hoop.beam(point(n, rad, 1.1), point(n + 1, rad, 1.1), 0.27, rad === radius ? orange : white, 5)
        hoop.beam(point(n, 2, 1.43), point(n, radius, 1.1), 0.105, white, 4)
        hoop.beam(point(n, radius, 1.1), point(n + 1, radius - 1.5, 1.1), 0.103, white, 4)
        hoop.beam(point(n, radius, 1.1), point(n, radius, 0), 0.13, navy, 4)
        hoop.tri(point(n, 2.4, 2.0), point(n + 1, 2.4, 2.0), [0, 0, side * 3.54], n % 2 ? white : orange)
      }
    }
    base.add(this.root, basic())
    hoop.add(this.rotor, basic())
    this.rotor.position.y = this.height
    this.root.add(this.rotor)
    cab.box(0, -1.45, 0, 2.34, 0.94, 2.33, 0xb5e6f9)
    cab.box(0, -0.86, 0, 2.58, 0.32, 2.6, white)
    cab.box(0, -2.16, 0, 2.53, 0.66, 2.52, white)
    for (const side of [-1, 1]) {
      cab.box(side * 0.787, -1.393, 0, 0.112, 1.22, 2.43, 0x19374c)
      cab.beam([0, 0.03, side * 0.28], [side * 0.82, -0.95, side * 0.5], 0.108, navy)
    }
    this.gondolas = new T.InstancedMesh(cab.geometry(), basic(), this.count)
    this.gondolas.frustumCulled = false
    for (let i = 0; i < this.count; i++)
      this.gondolas.setColorAt(i, new T.Color([0xff7452, 0xffb831, 0x22bbb7, 0xffebc1][i % 4]))
    this.root.add(this.gondolas)
    this.root.rotation.y = -0.48
  }
  update(s: number, dt: number) {
    const at = Math.round((s - 162) / DISTANCE) * DISTANCE + 162
    this.root.visible = at - s > -50 && at - s < 400
    if (!this.root.visible) return
    this.root.position.set(roadX(at) + 43, 0, -at)
    this.elapsed += dt
    this.rotor.rotation.z = this.elapsed * 0.083
    for (let i = 0; i < this.count; i++) {
      const a = (i * Math.PI * 2) / this.count + this.rotor.rotation.z
      this.transform.position.set(Math.cos(a) * this.radius, this.height + Math.sin(a) * this.radius, 0)
      this.transform.rotation.z = Math.sin(a * 3 + this.elapsed * 0.7) * 0.034
      this.transform.updateMatrix()
      this.gondolas.setMatrixAt(i, this.transform.matrix)
    }
    this.gondolas.instanceMatrix.needsUpdate = true
  }
}

type Particle = {
  x: number
  y: number
  s: number
  vx: number
  vy: number
  ds: number
  life: number
  age: number
  hot: boolean
}
export class TireFx {
  private readonly pieces: Particle[] = []
  private spray = 0
  private spark = 0
  private fraction = 0
  private readonly rand = rng(1345)
  private lines: T.LineSegments<T.BufferGeometry, T.LineBasicMaterial>
  private coords = new T.BufferAttribute(new Float32Array(6 * 112), 3).setUsage(T.DynamicDrawUsage)
  private tones = new T.BufferAttribute(new Float32Array(6 * 112), 3).setUsage(T.DynamicDrawUsage)
  constructor(scene: T.Scene) {
    for (let i = 0; i < 112; i++)
      this.pieces.push({ x: 0, y: 0, s: 0, vx: 0, vy: 0, ds: 0, life: 0, age: 0, hot: false })
    const g = new T.BufferGeometry()
    g.setAttribute("position", this.coords)
    g.setAttribute("color", this.tones)
    this.lines = new T.LineSegments(
      g,
      new T.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: T.AdditiveBlending,
        depthWrite: false,
        opacity: 0.74,
      }),
    )
    this.lines.frustumCulled = false
    scene.add(this.lines)
  }
  private emit(d: Drive, hot: boolean, side: number) {
    // Keep sparks alive even when both tires throw up a wall of spray.
    const p = hot ? this.pieces[this.spark] : this.pieces[40 + this.spray]
    if (hot) this.spark = (this.spark + 1) % 40
    else this.spray = (this.spray + 1) % (this.pieces.length - 40)
    p.hot = hot
    p.x = d.x + side * 0.923
    p.s = d.s + (hot ? 0.79 : -1.53)
    p.y = d.y + (hot ? 0.41 : 0.081)
    p.vx = side * (0.6 + this.rand() * (hot ? 8 : 2.3))
    p.vy = 1 + this.rand() * (hot ? 5.2 : 1.3)
    p.ds = d.speed * (hot ? 0.78 : 0.52) - this.rand() * 4
    p.age = 0
    p.life = (hot ? 0.28 : 0.113) + this.rand() * (hot ? 0.42 : 0.15)
  }
  burst(d: Drive) {
    for (let i = 0; i < 37; i++) this.emit(d, true, d.vx > 0 ? -1 : 1)
  }
  update(d: Drive, dt: number, garage: boolean) {
    if (garage) {
      if (this.lines.visible) for (const p of this.pieces) p.life = 0
      this.lines.visible = false
      return
    }
    if (d.config.rain && d.speed > 6 && d.y < 0.15) {
      this.fraction += dt * Math.min(350, d.speed * 6.2)
      while (this.fraction >= 1) {
        this.fraction--
        this.emit(d, false, this.rand() > 0.5 ? 1 : -1)
      }
    }
    let count = 0
    for (const p of this.pieces) {
      if (p.age >= p.life) continue
      p.age += dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.s += p.ds * dt
      p.vy -= dt * 18
      if (p.y < 0.025) {
        if (!p.hot) {
          p.life = 0
          continue
        }
        p.y = 0.025
        p.vy *= -0.37
      }
      const fade = Math.max(0, 1 - p.age / p.life)
      const x = roadX(p.s) + p.x,
        y = roadY(p.s) + p.y,
        vel = p.hot ? 0.036 : 0.024
      this.coords.setXYZ(count, x, y, -p.s)
      this.coords.setXYZ(count + 1, x - p.vx * vel, y - p.vy * vel, -p.s + (p.ds - d.speed) * vel)
      if (p.hot) this.tones.setXYZ(count, 1.7 * fade, 0.75 * fade, 0.16 * fade)
      else this.tones.setXYZ(count, 0.15 * fade, 0.29 * fade, 0.39 * fade)
      this.tones.setXYZ(count + 1, 0, 0, 0)
      count += 2
    }
    this.lines.visible = count > 0
    if (!count) return
    this.lines.geometry.setDrawRange(0, count)
    this.coords.needsUpdate = true
    this.tones.needsUpdate = true
  }
}
