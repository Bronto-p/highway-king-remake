import * as T from "three"
import { rng } from "../game/road"

export type P = [number, number, number]
export type Paint = number | T.Color
const dyes = new Map<number, T.Color>()
const unit = new T.Vector3(1, 1, 1)
export function rgb(c: Paint) {
  if (typeof c !== "number") return c
  let color = dyes.get(c)
  if (!color) dyes.set(c, (color = new T.Color(c)))
  return color
}
export function shade(c: Paint, factor: number) {
  return rgb(c).clone().multiplyScalar(factor)
}
export function blend(a: Paint, b: Paint, t: number) {
  return rgb(a).clone().lerp(rgb(b), t)
}
const A = new T.Vector3(),
  B = new T.Vector3(),
  C = new T.Vector3(),
  Q = new T.Quaternion(),
  E = new T.Euler()
// Unit icosphere, shared by foliage, rocks and clouds of smoke.
const spheres = [0, 1, 2].map((n) => {
  const g = new T.IcosahedronGeometry(1, n)
  return Array.from(g.getAttribute("position").array)
})

// Collects facets for one draw. `glow` lights a face: 0..1 is a warm window after dark, above 1 is the
// face's own colour after dark, below 0 is always lit. `gloss` reflects the sky. PAINT marks bodywork.
export const PAINT = 2
export class MeshBatch {
  private xyz: number[] = []
  private nrm: number[] = []
  private colors: number[] = []
  private uv: number[] = []
  private fx: number[] = []
  private faces: number[] = []
  private glow = 0
  private gloss = 0
  only?: number // force one colour
  upright = false // light blades of grass like the ground they grow from
  private readonly stack: T.Matrix4[] = []
  get size() {
    return this.faces.length / 3
  }
  surface(glow = 0, gloss = 0) {
    this.glow = glow
    this.gloss = gloss
    return this
  }
  // Draw a part in its own frame.
  part(x: number, y: number, z: number, draw: () => void, rx = 0, ry = 0, rz = 0, scale = 1) {
    const m = new T.Matrix4().compose(
      A.set(x, y, z),
      Q.setFromEuler(E.set(rx, ry, rz, "YXZ")),
      B.setScalar(scale),
    )
    const top = this.stack.at(-1)
    this.stack.push(top ? m.premultiply(top) : m)
    draw()
    this.stack.pop()
    return this
  }
  private point(p: P, n: T.Vector3, color: Paint, u: number, v: number) {
    const c = rgb(this.only ?? color),
      m = this.stack.at(-1)
    if (m) {
      const e = m.elements
      this.xyz.push(
        e[0] * p[0] + e[4] * p[1] + e[8] * p[2] + e[12],
        e[1] * p[0] + e[5] * p[1] + e[9] * p[2] + e[13],
        e[2] * p[0] + e[6] * p[1] + e[10] * p[2] + e[14],
      )
      C.copy(n).transformDirection(m)
      this.nrm.push(C.x, C.y, C.z)
    } else {
      this.xyz.push(p[0], p[1], p[2])
      this.upright ? this.nrm.push(0, 1, 0) : this.nrm.push(n.x, n.y, n.z)
    }
    this.colors.push(c.r, c.g, c.b)
    this.uv.push(u, v)
    this.fx.push(this.glow, this.gloss)
  }
  private normal(a: P, b: P, c: P, d: P) {
    A.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    B.set(d[0] - b[0], d[1] - b[1], d[2] - b[2])
    return new T.Vector3().crossVectors(A, B).normalize()
  }
  quad(a: P, b: P, c: P, d: P, color: Paint, upper = color, u = 1, v = 1, u0 = 0, v0 = 0) {
    const i = this.xyz.length / 3,
      n = this.normal(a, b, c, d)
    this.point(a, n, color, u0, v0)
    this.point(b, n, color, u, v0)
    this.point(c, n, upper, u, v)
    this.point(d, n, upper, u0, v)
    this.faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  // A quad with its own texture coordinates at every corner.
  mapped(corners: [P, P, P, P], uv: [number, number][], color: Paint) {
    const i = this.xyz.length / 3,
      n = this.normal(...corners)
    corners.forEach((p, k) => this.point(p, n, color, uv[k][0], uv[k][1]))
    this.faces.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  tri(a: P, b: P, c: P, color: Paint, tip = color) {
    const i = this.xyz.length / 3
    A.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])
    B.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])
    const n = new T.Vector3().crossVectors(A, B).normalize()
    this.point(a, n, color, 0, 0)
    this.point(b, n, color, 1, 0)
    this.point(c, n, tip, 0.5, 1)
    this.faces.push(i, i + 1, i + 2)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Paint, top: Paint = col) {
    const l = x - w / 2,
      r = x + w / 2,
      f = z + d / 2,
      b = z - d / 2,
      t = y + h / 2,
      g = y - h / 2
    this.quad([l, g, f], [r, g, f], [r, t, f], [l, t, f], col)
    this.quad([r, g, b], [l, g, b], [l, t, b], [r, t, b], col)
    this.quad([r, g, f], [r, g, b], [r, t, b], [r, t, f], col)
    this.quad([l, g, b], [l, g, f], [l, t, f], [l, t, b], col)
    this.quad([l, t, f], [r, t, f], [r, t, b], [l, t, b], top)
    this.quad([l, g, b], [r, g, b], [r, g, f], [l, g, f], col)
  }
  // A box with chamfered edges, which catches a highlight along every edge.
  bevel(x: number, y: number, z: number, w: number, h: number, d: number, r: number, col: Paint) {
    const W = w / 2,
      H = h / 2,
      D = d / 2
    const p = (sx: number, sy: number, sz: number, axis: 0 | 1 | 2): P => [
      x + sx * (axis === 0 ? W : W - r),
      y + sy * (axis === 1 ? H : H - r),
      z + sz * (axis === 2 ? D : D - r),
    ]
    for (const s of [-1, 1]) {
      const q = (a: P, b: P, c: P, e: P, flip = false) =>
        s > 0 !== flip ? this.quad(a, b, c, e, col) : this.quad(e, c, b, a, col)
      q(p(s, -1, 1, 0), p(s, -1, -1, 0), p(s, 1, -1, 0), p(s, 1, 1, 0))
      q(p(-1, s, 1, 1), p(1, s, 1, 1), p(1, s, -1, 1), p(-1, s, -1, 1))
      q(p(-1, -1, s, 2), p(1, -1, s, 2), p(1, 1, s, 2), p(-1, 1, s, 2))
      for (const k of [-1, 1]) {
        const f = k < 0
        q(p(s, k, 1, 0), p(s, k, -1, 0), p(s, k, -1, 1), p(s, k, 1, 1), f)
        q(p(s, 1, k, 0), p(s, -1, k, 0), p(s, -1, k, 2), p(s, 1, k, 2), !f)
        q(p(-1, k, s, 2), p(1, k, s, 2), p(1, k, s, 1), p(-1, k, s, 1), f)
        for (const j of [-1, 1]) {
          const a = p(s, k, j, 0),
            b = p(s, k, j, 1),
            c = p(s, k, j, 2)
          if (s * k * j > 0) this.tri(a, b, c, col)
          else this.tri(c, b, a, col)
        }
      }
    }
  }
  beam(a: P, b: P, radius: number, color: Paint, sides = 6, end = radius, smooth = true) {
    const n = new T.Vector3(...b).sub(A.set(...a)).normalize()
    const u = new T.Vector3().crossVectors(n, Math.abs(n.y) > 0.95 ? unit : B.set(0, 1, 0)).normalize()
    const v = new T.Vector3().crossVectors(n, u)
    const at = (i: number) => {
      const t = (i * Math.PI * 2) / sides
      return new T.Vector3().addScaledVector(u, Math.cos(t)).addScaledVector(v, Math.sin(t))
    }
    for (let i = 0; i < sides; i++) {
      const e = at(i),
        f = at(i + 1),
        o = this.xyz.length / 3,
        mid = smooth ? null : e.clone().add(f).normalize()
      const on = (p: P, d: T.Vector3, r: number): P => [p[0] + d.x * r, p[1] + d.y * r, p[2] + d.z * r]
      this.point(on(a, e, radius), mid ?? e, color, 0, 0)
      this.point(on(a, f, radius), mid ?? f, color, 1, 0)
      this.point(on(b, f, end), mid ?? f, color, 1, 1)
      this.point(on(b, e, end), mid ?? e, color, 0, 1)
      this.faces.push(o, o + 1, o + 2, o, o + 2, o + 3)
    }
  }
  // A capped cylinder between two points.
  rod(a: P, b: P, radius: number, color: Paint, sides = 8, end = radius) {
    this.beam(a, b, radius, color, sides, end, sides > 6)
    const n = new T.Vector3(...b).sub(A.set(...a)).normalize()
    const u = new T.Vector3().crossVectors(n, Math.abs(n.y) > 0.95 ? unit : B.set(0, 1, 0)).normalize()
    const v = new T.Vector3().crossVectors(n, u)
    const cap = (p: P, r: number, flip: boolean) => {
      const at = (i: number): P => {
        const t = (i * Math.PI * 2) / sides,
          c = Math.cos(t) * r,
          s = Math.sin(t) * r
        return [p[0] + u.x * c + v.x * s, p[1] + u.y * c + v.y * s, p[2] + u.z * c + v.z * s]
      }
      for (let i = 0; i < sides; i++) this.tri(at(flip ? i + 1 : i), at(flip ? i : i + 1), p, color)
    }
    if (radius > 0.001) cap(a, radius, true)
    if (end > 0.001) cap(b, end, false)
  }
  // Irregular rounded mass. Low detail keeps the crisp facets of the original look.
  blob(
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    low: Paint,
    high: Paint,
    detail = 1,
    rough = 0.16,
    seed = 1,
    soft = 0.45,
  ) {
    const src = spheres[detail]
    const wobble = (i: number) => {
      const a = src[i],
        b = src[i + 1],
        c = src[i + 2]
      return (
        1 +
        rough *
          (Math.sin(a * 5.1 + seed * 2.3) * Math.cos(b * 4.7 - seed) + 0.6 * Math.sin(c * 6.3 + seed * 5.1))
      )
    }
    const lo = rgb(low),
      hi = rgb(high)
    for (let i = 0; i < src.length; i += 9) {
      const p: P[] = []
      for (let j = 0; j < 9; j += 3) {
        const k = wobble(i + j)
        p.push([x + src[i + j] * rx * k, y + src[i + j + 1] * ry * k, z + src[i + j + 2] * rz * k])
      }
      const n = this.normal(p[0], p[1], p[2], p[0]).clone()
      A.set(p[1][0] - p[0][0], p[1][1] - p[0][1], p[1][2] - p[0][2])
      B.set(p[2][0] - p[0][0], p[2][1] - p[0][1], p[2][2] - p[0][2])
      n.crossVectors(A, B).normalize()
      const o = this.xyz.length / 3
      p.forEach((q, j) => {
        const m = new T.Vector3(src[i + j * 3], src[i + j * 3 + 1], src[i + j * 3 + 2])
          .lerp(n, 1 - soft)
          .normalize()
        const t = 0.5 + src[i + j * 3 + 1] * 0.5
        this.point(
          q,
          m,
          new T.Color(lo.r + (hi.r - lo.r) * t, lo.g + (hi.g - lo.g) * t, lo.b + (hi.b - lo.b) * t),
          0,
          0,
        )
      })
      this.faces.push(o, o + 1, o + 2)
    }
  }
  // Solid of revolution around y from [radius, height] pairs.
  lathe(profile: [number, number][], sides: number, color: Paint | ((i: number) => Paint), x = 0, z = 0) {
    for (let j = 1; j < profile.length; j++) {
      const [r0, y0] = profile[j - 1],
        [r1, y1] = profile[j]
      const col = typeof color === "function" ? color(j - 1) : color
      const slope = Math.atan2(r0 - r1, y1 - y0)
      for (let i = 0; i < sides; i++) {
        const t0 = (i / sides) * Math.PI * 2,
          t1 = ((i + 1) / sides) * Math.PI * 2
        const at = (r: number, y: number, t: number): P => [x + Math.cos(t) * r, y, z - Math.sin(t) * r]
        const n = (t: number) =>
          new T.Vector3(Math.cos(t) * Math.cos(slope), Math.sin(slope), -Math.sin(t) * Math.cos(slope))
        const o = this.xyz.length / 3,
          m = sides > 9 ? null : n((t0 + t1) / 2)
        this.point(at(r0, y0, t0), m ?? n(t0), col, 0, 0)
        this.point(at(r0, y0, t1), m ?? n(t1), col, 1, 0)
        this.point(at(r1, y1, t1), m ?? n(t1), col, 1, 1)
        this.point(at(r1, y1, t0), m ?? n(t0), col, 0, 1)
        this.faces.push(o, o + 1, o + 2, o, o + 2, o + 3)
      }
    }
  }
  // Skin a body through matching cross-sections.
  loft(rows: P[][], color: Paint | ((i: number) => Paint), closed = false) {
    for (let j = 1; j < rows.length; j++)
      for (let i = 0; i < rows[j].length - (closed ? 0 : 1); i++) {
        const k = (i + 1) % rows[j].length
        this.quad(
          rows[j - 1][i],
          rows[j - 1][k],
          rows[j][k],
          rows[j][i],
          typeof color === "function" ? color(i) : color,
        )
      }
  }
  geometry() {
    const geom = new T.BufferGeometry()
    geom.setAttribute("position", new T.Float32BufferAttribute(this.xyz, 3))
    geom.setAttribute("normal", new T.Float32BufferAttribute(this.nrm, 3))
    geom.setAttribute("color", new T.Float32BufferAttribute(this.colors, 3))
    geom.setAttribute("uv", new T.Float32BufferAttribute(this.uv, 2))
    geom.setAttribute("fx", new T.Float32BufferAttribute(this.fx, 2))
    geom.setIndex(this.faces)
    geom.computeBoundingSphere()
    return geom
  }
  add(parent: T.Object3D, material: T.Material) {
    const mesh = new T.Mesh(this.geometry(), material)
    parent.add(mesh)
    return mesh
  }
}
export function canvasMap(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  paint(canvas.getContext("2d")!)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
// Tiling value noise. R holds broad shapes, G mid detail, B fine grain.
export function noiseMap() {
  const size = 256,
    rand = rng(321),
    data = new Uint8Array(size * size * 4)
  const add = (channel: number, octaves: [number, number][]) => {
    const sum = new Float32Array(size * size)
    for (const [n, amp] of octaves) {
      const grid = Array.from({ length: n * n }, () => rand())
      const get = (x: number, y: number) => grid[(y % n) * n + (x % n)]
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) {
          const u = (x * n) / size,
            v = (y * n) / size,
            a = Math.floor(u),
            b = Math.floor(v)
          const e = (t: number) => t * t * (3 - 2 * t)
          const dx = e(u - a),
            dy = e(v - b)
          const p = get(a, b) + (get(a + 1, b) - get(a, b)) * dx,
            q = get(a, b + 1) + (get(a + 1, b + 1) - get(a, b + 1)) * dx
          sum[y * size + x] += (p + (q - p) * dy) * amp
        }
    }
    for (let i = 0; i < sum.length; i++) data[i * 4 + channel] = Math.min(255, sum[i] * 255)
  }
  add(0, [
    [4, 0.46],
    [8, 0.27],
    [16, 0.15],
    [32, 0.08],
    [64, 0.04],
  ])
  add(1, [
    [16, 0.4],
    [32, 0.3],
    [64, 0.2],
    [128, 0.1],
  ])
  add(2, [
    [128, 0.35],
    [256, 0.65],
  ])
  for (let i = 3; i < data.length; i += 4) data[i] = 255
  const texture = new T.DataTexture(data, size, size)
  texture.wrapS = texture.wrapT = T.RepeatWrapping
  texture.magFilter = T.LinearFilter
  texture.minFilter = T.LinearMipmapLinearFilter
  texture.generateMipmaps = true
  texture.anisotropy = 4
  texture.needsUpdate = true
  return texture
}
export function softSpot() {
  return canvasMap(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, "rgba(255,255,255,1)")
    g.addColorStop(0.42, "rgba(255,255,255,.73)")
    g.addColorStop(1, "rgba(255,255,255,0)")
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })
}
