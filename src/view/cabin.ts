import * as T from "three"
import { clamp, damp } from "../game/road"
import { lit, U } from "./light"
import { blend, MeshBatch, shade, type P } from "./mesh"
import type { Pose } from "./vehicle"

const dash = 0x4a5764,
  dashTop = 0x3a4550,
  soft = 0x5d6b78,
  silver = 0xa9b4bb,
  skin = 0xe0ac84,
  sleeve = 0x2f6d8a
type Style = "car" | "truck" | "moto" | "sky"
// Everything within arm's reach. It rides with the camera, in metres from the driver's eye.
class Cockpit {
  readonly root = new T.Group()
  readonly wheel = new T.Group()
  private readonly needles: T.Mesh[] = []
  private readonly wipers: T.Mesh[] = []
  private readonly paint: T.Mesh
  private readonly base: Float32Array
  private readonly handles: T.Object3D[] = []
  private turn = 0
  private sweep = 0
  private tint = -1
  constructor(
    readonly style: Style,
    material: T.Material,
  ) {
    const b = new MeshBatch().surface(0, 0.06),
      body = new MeshBatch().surface(0, 0.6)
    const needle = (x: number, y: number, z: number, size: number) => {
      const n = new MeshBatch().surface(-1.3)
      n.quad(
        [-0.002, -size * 0.15, 0],
        [0.002, -size * 0.15, 0],
        [0.001, size, 0],
        [-0.001, size, 0],
        0xff6a3a,
      )
      const m = n.add(this.root, material)
      m.position.set(x, y, z)
      this.needles.push(m)
    }
    const gauge = (x: number, y: number, z: number, r: number) => {
      const ring = (k: number, d: number, i: number): P => [
        x + Math.cos((i / 28) * Math.PI * 2) * k,
        y + Math.sin((i / 28) * Math.PI * 2) * k,
        z + d,
      ]
      b.surface(0, 0.5)
      for (let i = 0; i < 28; i++)
        b.quad(
          ring(r * 1.1, 0.012, i),
          ring(r * 1.1, 0.012, i + 1),
          ring(r, 0, i + 1),
          ring(r, 0, i),
          silver,
        )
      b.surface(-0.35, 0.1)
      for (let i = 0; i < 28; i++) b.tri(ring(r, 0, i), ring(r, 0, i + 1), [x, y, z], 0x12202b)
      b.surface(-0.9)
      for (let i = 0; i <= 12; i++) {
        const a = ((225 - i * 22.5) * Math.PI) / 180,
          k = i % 3 ? 0.88 : 0.78
        const c = Math.cos(a),
          s = Math.sin(a),
          w = 0.0016
        b.quad(
          [x + c * r * k - s * w, y + s * r * k + c * w, z + 0.003],
          [x + c * r * k + s * w, y + s * r * k - c * w, z + 0.003],
          [x + c * r * 0.95 + s * w, y + s * r * 0.95 - c * w, z + 0.003],
          [x + c * r * 0.95 - s * w, y + s * r * 0.95 + c * w, z + 0.003],
          i > 9 ? 0xff6a4a : 0xdff2f2,
        )
      }
      b.surface(0, 0.06)
      needle(x, y, z + 0.006, r * 0.76)
    }
    if (style === "moto") {
      const bars = new MeshBatch().surface(0, 0.45)
      for (const s of [-1, 1]) {
        bars.beam([0, -0.33, -0.56], [s * 0.2, -0.3, -0.52], 0.013, 0x2b3238, 7)
        bars.beam([s * 0.2, -0.3, -0.52], [s * 0.4, -0.31, -0.42], 0.012, 0x2b3238, 7)
        bars.rod([s * 0.29, -0.302, -0.475], [s * 0.42, -0.312, -0.41], 0.019, 0x15181b, 9)
        bars.beam([s * 0.24, -0.29, -0.53], [s * 0.42, -0.3, -0.47], 0.006, silver, 5)
        bars.beam([s * 0.2, -0.29, -0.53], [s * 0.34, -0.12, -0.6], 0.007, 0x2b3238, 5)
        bars.surface(0, 0.9)
        bars.bevel(s * 0.36, -0.09, -0.6, 0.15, 0.085, 0.02, 0.012, 0x3d5262)
        bars.surface(0, 0.05)
        // Gloves and forearms
        bars.bevel(s * 0.35, -0.295, -0.45, 0.1, 0.055, 0.085, 0.02, 0x3a2c24)
        for (let i = 0; i < 4; i++)
          bars.beam(
            [s * (0.312 + i * 0.024), -0.28, -0.485],
            [s * (0.312 + i * 0.024), -0.322, -0.47],
            0.012,
            0x47362c,
            6,
          )
        bars.beam([s * 0.36, -0.31, -0.41], [s * 0.4, -0.5, -0.05], 0.045, sleeve, 9, 0.065)
        bars.surface(0, 0.45)
      }
      bars.bevel(0, -0.32, -0.6, 0.2, 0.05, 0.1, 0.02, 0x20262b)
      this.wheel.add(new T.Mesh(bars.geometry(), material))
      this.wheel.rotation.order = "YXZ"
      gauge(0, -0.235, -0.66, 0.05)
      b.bevel(0, -0.24, -0.68, 0.15, 0.13, 0.03, 0.02, 0x1c2227)
      // Screen, cowl and tank
      const arc = (z: number, k: number, y: number, h: number): P[] =>
        Array.from({ length: 9 }, (_, i) => [
          Math.cos(Math.PI - (i / 8) * Math.PI) * k,
          y + Math.sin((i / 8) * Math.PI) * h,
          z,
        ])
      body.loft(
        [arc(-0.72, 0.2, -0.36, 0.12), arc(-0.95, 0.16, -0.42, 0.1), arc(-1.12, 0.07, -0.5, 0.05)],
        0xffffff,
      )
      body.loft([arc(-0.28, 0.13, -0.62, 0.09), arc(-0.5, 0.15, -0.6, 0.12)], 0xffffff)
      this.root.add(this.wheel)
    } else {
      const truck = style === "truck",
        sky = style === "sky"
      const top = truck ? -0.33 : -0.265,
        wx = 0,
        far = truck ? -0.86 : -0.98
      // Dash runs from the driver's door to the passenger side.
      const L = sky ? -0.95 : -0.92,
        R = sky ? 0.95 : truck ? 1.75 : 1.2
      const row = (x: number): P[] => {
        const hood = Math.exp(-(((x - wx) / 0.2) ** 4)) * (truck ? 0.045 : 0.052)
        return [
          [x, top - 0.02, far - 0.2],
          [x, top + 0.004 + hood * 0.3, far + 0.02],
          [x, top + hood, -0.74],
          [x, top + hood - 0.012, -0.665],
          [x, top - 0.05, -0.66 - hood * 1.4],
          [x, top - 0.13, -0.64],
          [x, top - 0.17, -0.58],
          [x, top - 0.55, -0.55],
        ]
      }
      const rows: P[][] = []
      for (let i = 0; i <= 30; i++) rows.push(row(L + ((R - L) * i) / 30))
      const cols = [dashTop, dashTop, shade(dashTop, 1.15), dash, soft, dash, shade(dash, 0.8)]
      b.loft(rows, (i) => cols[i])
      b.surface(0, 0.4)
      b.box((L + R) / 2, top - 0.105, -0.628, R - L, 0.008, 0.006, silver)
      b.surface(0, 0.06)
      gauge(wx - 0.082, top - 0.025, -0.7, 0.056)
      gauge(wx + 0.082, top - 0.025, -0.7, 0.056)
      // Vents and centre screen
      const vents = sky ? [-0.45, 0.45] : [-0.36, 0.3, truck ? 1.1 : 0.98]
      for (const x of vents) {
        b.bevel(x, top - 0.062, -0.64, 0.15, 0.058, 0.02, 0.01, 0x171c21)
        for (let i = 0; i < 4; i++) b.box(x, top - 0.082 + i * 0.013, -0.627, 0.135, 0.004, 0.008, 0x4a555f)
      }
      const sx = sky ? 0 : 0.52
      if (!sky) {
        b.bevel(sx, top - 0.02, -0.66, 0.25, 0.15, 0.025, 0.012, 0x14191d)
        b.surface(-0.65)
        b.box(sx, top - 0.02, -0.645, 0.225, 0.125, 0.002, 0x173440)
        // Map: a road ribbon, side streets and the car marker.
        for (let i = 0; i < 9; i++)
          b.box(
            sx + Math.sin(i * 0.6) * 0.022,
            top - 0.076 + i * 0.0135,
            -0.643,
            0.014,
            0.0145,
            0.002,
            0x5fd0b8,
          )
        for (let i = 0; i < 3; i++)
          b.box(sx + (i % 2 ? 0.05 : -0.055), top - 0.06 + i * 0.035, -0.6435, 0.09, 0.004, 0.001, 0x3e7282)
        b.tri(
          [sx - 0.012, top - 0.07, -0.641],
          [sx + 0.012, top - 0.07, -0.641],
          [sx, top - 0.042, -0.641],
          0xffc25a,
        )
        b.surface(0, 0.3)
        for (let i = 0; i < 3; i++)
          b.rod(
            [sx - 0.07 + i * 0.07, top - 0.115, -0.63],
            [sx - 0.07 + i * 0.07, top - 0.115, -0.605],
            0.017,
            0x59656f,
            12,
          )
        b.surface(0, 0.06)
      }
      // Pillars, header rail and bonnet
      const px = sky ? 0.92 : 0.66,
        ph = truck ? 0.72 : 0.5
      if (!sky) {
        b.beam([-px, top - 0.06, -1.0], [-px + 0.1, ph, -0.5], 0.034, 0x56636f, 9, 0.04)
        b.beam([R + 0.12, top - 0.06, -1.02], [R + 0.02, ph, -0.5], 0.034, 0x56636f, 9, 0.04)
        // Light roof lining with a dark glass edge and two folded sun visors.
        const mid = (R - px) / 2,
          wide = R + px + 0.3
        b.box(mid, ph + 0.013, -0.607, wide, 0.014, 0.016, 0x20272d)
        b.surface(0.12)
        b.box(mid, ph + 0.07, -0.49, wide, 0.1, 0.22, 0xb9b09c)
        for (const x of [mid - wide * 0.24, mid + wide * 0.24]) {
          b.box(x, ph + 0.012, -0.535, wide * 0.4, 0.018, 0.09, 0xd2c8b2)
          b.box(x, ph + 0.003, -0.572, wide * 0.38, 0.002, 0.004, 0x8d836f)
        }
        b.surface(0, 0.06)
      }
      const hoodRow = (z: number, k: number, y: number): P[] =>
        [-1, -0.82, -0.4, 0, 0.4, 0.82, 1].map((t) => [
          (R - px) / 2 + t * k,
          y - 0.05 * t * t - (Math.abs(t) === 1 ? 0.06 : 0),
          z,
        ])
      if (!truck) {
        const drop = sky ? -0.42 : -0.38
        body.loft(
          [
            hoodRow(-1.12, 0.86, drop + 0.03),
            hoodRow(-1.5, 0.86, drop),
            hoodRow(-2.0, 0.82, drop - 0.05),
            hoodRow(-2.3, 0.74, drop - 0.15),
          ].reverse(),
          (i) => (i === 2 || i === 3 ? 0xffffff : 0xf0f0f0),
        )
        b.surface(0, 0.03)
        b.box((R - px) / 2, drop + 0.028, -1.13, 1.7, 0.012, 0.12, 0x14181c)
        b.surface(0, 0.06)
      } else
        for (const s of [-1, 1]) {
          const x = s < 0 ? -1.0 : R + 0.5
          b.beam([x + s * -0.2, 0.42, -0.98], [x, 0.36, -1.0], 0.012, 0x20262b, 6)
          b.bevel(x, 0.1, -1.0, 0.18, 0.5, 0.05, 0.02, 0x20262b)
          b.surface(0, 1)
          b.box(x, 0.1, -0.972, 0.15, 0.45, 0.004, 0x9fb2c0)
          b.surface(0, 0.06)
        }
      for (const x of sky ? [0] : [-0.12, 0.62]) {
        const w = new MeshBatch()
        w.beam([0, 0, 0], [0.0, 0.42, 0.13], 0.005, 0x101418, 4)
        w.box(0.008, 0.26, 0.085, 0.006, 0.38, 0.006, 0x0b0e11)
        const m = w.add(this.root, material)
        m.position.set(x, top - 0.035, -1.05)
        this.wipers.push(m)
      }
      // Steering wheel with both hands on it
      const r = truck ? 0.195 : 0.158,
        g = new MeshBatch().surface(0, 0.14)
      const rim = (i: number, k = r): P => [
        Math.cos((i / 40) * Math.PI * 2) * k,
        Math.sin((i / 40) * Math.PI * 2) * k,
        0,
      ]
      if (sky) {
        for (const s of [-1, 1]) {
          g.beam([s * 0.16, -0.075, 0], [s * 0.17, 0.08, 0.005], 0.019, 0x20272d, 9)
          g.beam([0, -0.02, -0.02], [s * 0.16, -0.05, 0], 0.013, 0x59656f, 7)
        }
        g.bevel(0, -0.01, -0.02, 0.16, 0.075, 0.03, 0.015, 0x20272d)
        g.surface(-1)
        g.box(0, -0.01, -0.002, 0.08, 0.012, 0.004, 0x5fe0f0)
        g.surface(0, 0.14)
      } else {
        for (let i = 0; i < 40; i++) g.beam(rim(i), rim(i + 1), 0.0145, 0x1d2329, 8)
        g.surface(0, 0.55)
        for (const a of [0.12, Math.PI - 0.12, -Math.PI / 2]) {
          const c = Math.cos(a),
            s = Math.sin(a)
          g.quad(
            [c * 0.04 - s * 0.018, s * 0.04 + c * 0.018, 0.004],
            [c * 0.04 + s * 0.018, s * 0.04 - c * 0.018, 0.004],
            [c * r + s * 0.011, s * r - c * 0.011, 0.004],
            [c * r - s * 0.011, s * r + c * 0.011, 0.004],
            0x9aa5ad,
          )
        }
        g.surface(0, 0.14)
        g.lathe(
          [
            [0.056, 0],
            [0.05, 0.016],
            [0.026, 0.024],
            [0, 0.026],
          ],
          24,
          0x2a323a,
        )
        g.box(0, 0.158 * (r / 0.158), 0.013, 0.012, 0.022, 0.012, 0xe85c38)
      }
      const inner = new T.Group()
      const mesh = new T.Mesh(g.geometry(), material)
      // The hub is turned around y, so lay it flat against the wheel plane.
      inner.add(mesh)
      for (const s of [-1, 1]) {
        const h = new MeshBatch().surface(0, 0.05),
          x = s * (sky ? 0.165 : r * 0.985),
          y = sky ? 0.0 : r * 0.16
        h.bevel(x + s * 0.008, y, 0.012, 0.036, 0.082, 0.05, 0.014, skin)
        for (let i = 0; i < 4; i++)
          h.beam(
            [x + s * 0.012, y + 0.031 - i * 0.02, 0.02],
            [x - s * 0.02, y + 0.031 - i * 0.02, 0.022],
            0.0095,
            blend(skin, 0xffffff, 0.08),
            6,
          )
        h.beam([x - s * 0.004, y + 0.036, 0.022], [x - s * 0.03, y + 0.062, 0.018], 0.0105, skin, 6)
        h.beam([x + s * 0.012, y - 0.025, 0.03], [x + s * 0.03, y - 0.09, 0.09], 0.027, skin, 8, 0.03)
        h.beam([x + s * 0.028, y - 0.085, 0.085], [x + s * 0.09, y - 0.27, 0.3], 0.041, sleeve, 9, 0.062)
        inner.add(new T.Mesh(h.geometry(), material))
      }
      this.wheel.add(inner)
      this.wheel.position.set(wx, top - (truck ? 0.115 : 0.085), -0.545)
      this.wheel.rotation.x = truck ? -0.62 : -0.34
      b.beam([wx, top - 0.13, -0.56], [wx, top - 0.2, -0.75], 0.035, 0x20262b, 9)
      this.root.add(this.wheel)
      this.handles.push(inner)
    }
    b.add(this.root, material)
    this.paint = body.add(this.root, material)
    this.base = Float32Array.from(this.paint.geometry.getAttribute("color").array)
    this.root.traverse((m) => {
      m.frustumCulled = false
    })
  }
  update(d: Pose, dt: number, color: number, wheel: boolean) {
    if (color !== this.tint) {
      this.tint = color
      const c = new T.Color(color),
        a = this.paint.geometry.getAttribute("color") as T.BufferAttribute
      for (let i = 0; i < a.count; i++)
        a.setXYZ(i, this.base[i * 3] * c.r, this.base[i * 3 + 1] * c.g, this.base[i * 3 + 2] * c.b)
      a.needsUpdate = true
    }
    this.turn = damp(this.turn, d.steer, 14, dt)
    this.wheel.visible = wheel || this.style === "moto"
    if (this.style === "moto") {
      this.wheel.rotation.y = -this.turn * 0.2
      this.root.rotation.x = d.pitch * 0.25
    } else this.handles[0].rotation.z = -this.turn * (this.style === "sky" ? 0.7 : 1.55)
    const speed = clamp((Math.abs(d.speed) * 3.6) / 280),
      rev = clamp(
        0.16 + d.throttle * 0.35 + ((Math.abs(d.speed) % 13) / 13) * 0.4 * Number(Math.abs(d.speed) > 1),
      )
    const angle = (t: number) => ((135 - t * 270) * Math.PI) / 180
    this.needles.forEach((n, i) => {
      n.rotation.z = angle(this.needles.length > 1 && i === 0 ? rev : speed)
    })
    const rain = U.uWet.value > 0.15
    this.sweep = rain
      ? (this.sweep + dt * 4.4) % (Math.PI * 2)
      : this.sweep > 0.05 && this.sweep < 6.2
        ? this.sweep + dt * 4.4
        : 0
    const s = 0.5 - Math.cos(this.sweep) * 0.5
    this.wipers.forEach((w) => (w.rotation.z = -1.42 + s * 1.75))
  }
}
export class Cabins {
  private readonly made = new Map<Style, Cockpit>()
  private readonly material = lit({ coat: true })
  constructor(private readonly camera: T.Camera) {}
  update(id: string, d: Pose | null, dt: number, color: number, wheel: boolean) {
    const style: Style = id === "moto" || id === "truck" || id === "sky" ? id : "car"
    for (const [key, c] of this.made) c.root.visible = !!d && key === style
    if (!d) return
    let c = this.made.get(style)
    if (!c) {
      c = new Cockpit(style, this.material)
      this.made.set(style, c)
      this.camera.add(c.root)
    }
    c.update(d, dt, color, wheel)
  }
  hide(on: boolean) {
    for (const c of this.made.values()) c.root.visible = !on && c.root.visible
  }
}
