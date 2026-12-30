import * as T from "three"
import { hash, rng } from "../game/road"
import { blend, MeshBatch, shade, type P, type Paint } from "./mesh"

// Prototypes for everything beside the road. Each is one geometry, instanced per chunk.
export type Prop = { geometry: T.BufferGeometry; shadow: boolean; sway: boolean; radius: number }
const cache = new Map<string, Prop>()
type Draw = (b: MeshBatch) => void
const makers: Record<string, { draw: Draw; shadow?: boolean; sway?: boolean; radius: number }> = {}
export function prop(name: string): Prop {
  let p = cache.get(name)
  if (!p) {
    const m = makers[name]
    if (!m) throw Error("Unknown prop " + name)
    const b = new MeshBatch()
    m.draw(b)
    p = { geometry: b.geometry(), shadow: m.shadow !== false, sway: !!m.sway, radius: m.radius }
    cache.set(name, p)
  }
  return p
}
const def = (
  name: string,
  radius: number,
  draw: Draw,
  options: { shadow?: boolean; sway?: boolean } = {},
) => (makers[name] = { draw, radius, ...options })

const steel = 0x7f93a6,
  steelDark = 0x4c5d70,
  concrete = 0xa7a8a2,
  dark = 0x242c35,
  glass = 0x31475a,
  cream = 0xe6dcc3

// ---- Trees ---------------------------------------------------------------
type Crown = [number, number, number, number, number][] // x, y, z, radius, flatness
function tree(
  b: MeshBatch,
  height: number,
  trunk: Paint,
  girth: number,
  crown: Crown,
  low: Paint,
  high: Paint,
  seed: number,
  detail: number,
) {
  const lean = (hash(seed, 1) - 0.5) * 0.5
  b.beam([0, -0.6, 0], [lean * 0.5, height * 0.55, 0], girth, trunk, 6, girth * 0.72, false)
  crown.forEach(([x, y, z, r, flat], i) => {
    if (detail && Math.hypot(x, z) > 0.6)
      b.beam(
        [lean * 0.5, height * (0.32 + 0.12 * (i % 3)), 0],
        [x * 0.75, y - r * 0.25, z * 0.75],
        girth * 0.42,
        trunk,
        4,
        girth * 0.18,
        false,
      )
    const k = hash(seed, i + 9)
    b.blob(
      x + lean,
      y,
      z,
      r,
      r * flat,
      r,
      blend(low, 0x1b1410, 0.12),
      blend(high, 0xffffff, k * 0.16),
      detail,
      0.2,
      seed + i * 3,
      0.35,
    )
  })
}
const round = (seed: number, spread: number, y: number, size: number, n: number, flat = 0.8): Crown => {
  const out: Crown = [[0, y + size * 0.55, 0, size, flat]]
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + hash(seed, i) * 0.8,
      r = spread * (0.75 + hash(seed, i + 40) * 0.4)
    out.push([
      Math.cos(a) * r,
      y - size * 0.1 + hash(seed, i + 80) * size * 0.55,
      Math.sin(a) * r,
      size * (0.62 + hash(seed, i + 20) * 0.28),
      flat,
    ])
  }
  return out
}
for (let i = 0; i < 3; i++) {
  const q = 21 + i * 7
  for (const lod of [1, 0]) {
    const tag = lod ? "" : "Far"
    const n = lod ? 6 : 4
    def(
      "sakura" + i + tag,
      3.6,
      (b) =>
        tree(
          b,
          5.4 + i * 0.6,
          0x4a3029,
          0.3,
          round(q, 2.3 + i * 0.3, 5.1 + i * 0.5, 2.15, n, 0.7),
          [0xd97b9b, 0xe08ba6, 0xd46f93][i],
          [0xffd3df, 0xffc3d4, 0xffe3e8][i],
          q,
          lod,
        ),
      { sway: true },
    )
    def(
      "maple" + i + tag,
      3.6,
      (b) =>
        tree(
          b,
          6 + i,
          0x4c3426,
          0.33,
          round(q + 2, 1.9 + i * 0.25, 5.6 + i * 0.9, 2.3, n, 0.95),
          [0x9c2f1c, 0xb8501c, 0xb98422][i],
          [0xe4562f, 0xf08a35, 0xf7c749][i],
          q + 1,
          lod,
        ),
      { sway: true },
    )
    def(
      "leafy" + i + tag,
      3.4,
      (b) =>
        tree(
          b,
          5.4 + i,
          0x4a3a2a,
          0.29,
          round(q + 5, 1.8 + i * 0.2, 4.7 + i * 0.7, 2.05, n, 0.9),
          [0x2f6033, 0x3f6d2c, 0x27583c][i],
          [0x79a848, 0x9ab84c, 0x5f9a55][i],
          q + 2,
          lod,
        ),
      { sway: true },
    )
  }
}
function conifer(
  b: MeshBatch,
  height: number,
  width: number,
  tiers: number,
  low: Paint,
  high: Paint,
  sides: number,
  seed: number,
  snow = false,
  bare = 0.12,
) {
  b.beam([0, -0.8, 0], [0, height * 0.9, 0], height * 0.022 + 0.09, 0x4d3527, 6, 0.05, false)
  const base = height * bare
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers,
      y = base + (height - base) * t * 0.93,
      r = width * (1 - t) ** 0.85 + 0.25,
      h = ((height - base) / tiers) * 1.75
    const turn = hash(seed, i) * 3
    const rim: P[] = [],
      up: P[] = []
    for (let j = 0; j < sides; j++) {
      const a = (j / sides) * Math.PI * 2 + turn,
        k = 0.86 + hash(seed + i, j) * 0.28
      rim.push([Math.cos(a) * r * k, y - 0.12 * r * (j % 2), -Math.sin(a) * r * k])
      up.push([Math.cos(a) * r * k * 0.52, y + h * 0.48, -Math.sin(a) * r * k * 0.52])
    }
    const lit = blend(low, high, 0.25 + t * 0.75)
    for (let j = 0; j < sides; j++) {
      const k = (j + 1) % sides
      const cap = snow ? 0xf4f8fc : lit
      b.quad(rim[j], rim[k], up[k], up[j], shade(lit, 0.8), snow ? blend(lit, 0xffffff, 0.86) : lit)
      b.tri(up[j], up[k], [0, y + h, 0], cap, snow ? 0xffffff : high)
      b.tri(rim[k], rim[j], [0, y + h * 0.16, 0], shade(low, 0.42))
    }
  }
}
for (let i = 0; i < 2; i++)
  for (const lod of [1, 0]) {
    const tag = lod ? "" : "Far",
      sides = lod ? 9 : 6
    def(
      "pine" + i + tag,
      2.6,
      (b) => conifer(b, 9 + i * 3, 2.7, lod ? 6 : 4, 0x1f4a35, 0x4e8a52, sides, 5 + i),
      { sway: true },
    )
    def(
      "snowpine" + i + tag,
      2.6,
      (b) => conifer(b, 9 + i * 3.5, 2.8, lod ? 6 : 4, 0x24463f, 0x4f7f72, sides, 15 + i, true),
      { sway: true },
    )
    def("redwood" + i + tag, 3, (b) => {
      const h = 27 + i * 8
      b.beam([0, -1.5, 0], [0, h * 0.75, 0], 1.05, 0x7a4129, lod ? 9 : 6, 0.36, false)
      if (lod)
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2
          b.beam(
            [Math.cos(a) * 1.5, -0.9, Math.sin(a) * 1.5],
            [Math.cos(a) * 0.62, 2.7, Math.sin(a) * 0.62],
            0.42,
            0x6b3823,
            4,
            0.12,
            false,
          )
        }
      b.part(0, 0, 0, () => conifer(b, h, 4.1, lod ? 8 : 5, 0x23452b, 0x5b8b46, sides, 25 + i, false, 0.36))
    })
  }
def(
  "shrub",
  0.9,
  (b) => {
    b.blob(0, 0.42, 0, 0.85, 0.6, 0.8, 0x2d5a2c, 0x7fa84a, 1, 0.25, 3)
    b.blob(0.7, 0.3, 0.3, 0.55, 0.42, 0.55, 0x34632f, 0x8bb353, 0, 0.25, 6)
  },
  { shadow: false },
)
def(
  "tuft",
  0.4,
  (b) => {
    b.upright = true
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4,
        r = 0.1 + (i % 3) * 0.12,
        h = 0.34 + hash(i, 3) * 0.35,
        x = Math.cos(a) * r,
        z = Math.sin(a) * r
      b.tri(
        [x - 0.045, -0.05, z],
        [x + 0.045, -0.05, z + 0.02],
        [x + Math.cos(a) * 0.16, h, z + Math.sin(a) * 0.16],
        0xa8ae90,
        0xffffff,
      )
    }
  },
  { shadow: false, sway: false },
)
def(
  "flowers",
  0.7,
  (b) => {
    b.upright = true
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4,
        r = 0.16 * Math.sqrt(i + 0.4),
        x = Math.cos(a) * r,
        z = Math.sin(a) * r,
        h = 0.24 + hash(i, 8) * 0.24
      b.tri([x - 0.015, 0, z], [x + 0.015, 0, z], [x, h, z], 0x9fc46a)
      b.blob(x, h, z, 0.055, 0.045, 0.055, 0xdddddd, 0xffffff, 0, 0)
    }
  },
  { shadow: false },
)
for (let i = 0; i < 3; i++)
  def("rock" + i, 1.6, (b) => {
    b.blob(0, 0.35, 0, 1.25 + i * 0.3, 0.85 + i * 0.2, 1.05, 0x6b6a68, 0xb9b6ac, 1, 0.34, 40 + i * 7, 0)
    if (i) b.blob(1.2, 0.15, 0.5, 0.6, 0.45, 0.55, 0x6b6a68, 0xb9b6ac, 0, 0.3, 45 + i, 0)
  })
def("cactus", 0.8, (b) => {
  b.rod([0, -0.3, 0], [0, 3.1, 0], 0.24, 0x4d7a45, 8, 0.2)
  b.beam([0, 1.3, 0], [0.75, 1.45, 0], 0.15, 0x4d7a45, 7)
  b.rod([0.75, 1.4, 0], [0.78, 2.45, 0], 0.15, 0x568550, 7, 0.12)
  b.beam([0, 1.7, 0], [-0.62, 1.8, 0.1], 0.13, 0x4d7a45, 7)
  b.rod([-0.62, 1.75, 0.1], [-0.64, 2.6, 0.1], 0.13, 0x568550, 7, 0.1)
})
def(
  "mesa",
  34,
  (b) => {
    const rand = rng(8)
    const ring = (r: number, y: number) =>
      Array.from({ length: 13 }, (_, i): P => {
        const a = (i / 13) * Math.PI * 2,
          k = r * (0.8 + hash(i, 5) * 0.4)
        return [Math.cos(a) * k * 1.35, y + rand() * 0.8, -Math.sin(a) * k]
      })
    const levels: [number, number, number][] = [
      [30, -3, 0xb0633f],
      [24, 6, 0xc4703f],
      [18.5, 9.5, 0xa94e31],
      [17.6, 17, 0xd08250],
      [16.8, 18.5, 0x9e452d],
      [16.2, 27, 0xcf7a49],
      [15.2, 28.5, 0xe09a64],
    ]
    const rings = levels.map(([r, y]) => ring(r, y))
    for (let j = 1; j < rings.length; j++)
      for (let i = 0; i < 13; i++) {
        const k = (i + 1) % 13
        b.quad(
          rings[j - 1][i],
          rings[j - 1][k],
          rings[j][k],
          rings[j][i],
          shade(levels[j][2], 0.9 + 0.2 * hash(i, j)),
        )
      }
    const top = rings.at(-1)!
    for (let i = 0; i < 13; i++) b.tri(top[i], top[(i + 1) % 13], [0, 28.8, 0], 0xe3a570)
  },
  { shadow: false },
)

// ---- Farmland --------------------------------------------------------------
def("turbine", 2, (b) => {
  b.beam([0, -2, 0], [0, 34, 0], 1.05, 0xe9edf0, 14, 0.55)
  b.bevel(0, 34.6, 0.5, 1.7, 1.7, 4.4, 0.35, 0xeef1f3)
  b.beam([0, 0, 0], [0, 1.6, 0], 1.25, 0xc9ced2, 14, 1.12)
  b.surface(-1.6)
  b.box(0, 35.6, 1.5, 0.22, 0.24, 0.22, 0xe23b30)
})
def("rotor", 1, (b) => {
  b.lathe(
    [
      [0.62, -0.5],
      [0.58, 0.2],
      [0.34, 0.7],
      [0, 0.85],
    ],
    12,
    0xe2e6ea,
  )
  for (let i = 0; i < 3; i++)
    b.part(
      0,
      0,
      0,
      () => {
        const rows: P[][] = []
        for (const [r, w, t] of [
          [0.4, 0.42, 0.3],
          [2.4, 1.05, 0.2],
          [6, 0.85, 0.12],
          [12, 0.55, 0.07],
          [17.4, 0.16, 0.03],
        ])
          rows.push([
            [-w * 0.35, -t, r],
            [w * 0.65, 0, r],
            [-w * 0.35, t, r],
          ])
        b.loft(rows, 0xf1f4f6, true)
      },
      0,
      (i * Math.PI * 2) / 3,
    )
})
def("barn", 9, (b) => {
  const w = 5,
    h = 4.4,
    d = 7.5,
    top = 7.6,
    red = 0xa8402f
  b.box(0, h / 2 - 0.5, 0, w * 2, h + 1, d * 2, red)
  for (const s of [-1, 1]) {
    b.tri([-w, h, s * d], [w, h, s * d], [0, top, s * d], shade(red, 0.92))
    b.quad(
      [s * (w + 0.6), h - 0.4, -d - 0.5],
      [s * (w + 0.6), h - 0.4, d + 0.5],
      [0, top + 0.25, d + 0.5],
      [0, top + 0.25, -d - 0.5],
      0x4b4f55,
      0x666b72,
    )
    for (let i = -5; i <= 5; i++) b.box(s * (w + 0.03), h / 2, i * 1.35, 0.08, h, 0.1, shade(red, 0.75))
    b.box(s * (w + 0.06), 2.3, 3, 0.1, 1.1, 1.2, cream)
    b.surface(0.8, 0.4)
    b.box(s * (w + 0.1), 2.3, 3, 0.08, 0.84, 0.94, glass)
    b.surface()
  }
  for (const s of [-1, 1]) {
    b.box(0, 1.7, s * (d + 0.05), 3.6, 3.4, 0.1, 0xe8dfc9)
    b.box(0, 1.7, s * (d + 0.1), 3.2, 3, 0.08, 0x7d2f24)
    b.beam([-1.6, 0.2, s * (d + 0.16)], [1.6, 3.2, s * (d + 0.16)], 0.09, 0xe8dfc9, 4)
    b.beam([1.6, 0.2, s * (d + 0.16)], [-1.6, 3.2, s * (d + 0.16)], 0.09, 0xe8dfc9, 4)
  }
  b.rod([7.4, -0.5, -4], [7.4, 8, -4], 1.7, 0xc3cad0, 14)
  b.lathe(
    [
      [1.75, 8],
      [1.35, 9.1],
      [0.5, 9.8],
      [0, 9.9],
    ],
    14,
    0x99a3ab,
    7.4,
    -4,
  )
})
def("bale", 1, (b) => b.part(0, 0.72, 0, () => b.rod([-0.62, 0, 0], [0.62, 0, 0], 0.76, 0xd9b45a, 14)))
def("house", 5.5, (b) => {
  const w = 3.6,
    d = 4.6
  b.box(0, 1.4, 0, w * 2, 3.8, d * 2, 0xe9e2d2)
  b.box(0, -0.2, 0, w * 2.08, 0.9, d * 2.06, 0x8f8a82)
  for (const s of [-1, 1]) {
    b.tri([-w, 3.3, s * d], [w, 3.3, s * d], [0, 5.9, s * d], 0xe2dac8)
    b.quad(
      [s * (w + 0.6), 3, -d - 0.5],
      [s * (w + 0.6), 3, d + 0.5],
      [0, 6.1, d + 0.5],
      [0, 6.1, -d - 0.5],
      0x9c4a37,
      0xb65c44,
    )
    b.surface(0.9, 0.5)
    for (const z of [-2.4, 0.2, 2.7]) b.box(s * (w + 0.03), 1.75, z, 0.08, 1.1, 1.1, glass)
    b.box(s * 1.6, 1.75, d + 0.03, 1.2, 1.1, 0.08, glass)
    b.surface()
    for (const z of [-2.4, 0.2, 2.7]) b.box(s * (w + 0.05), 1.14, z, 0.16, 0.1, 1.4, 0xffffff)
  }
  b.box(0, 1.1, d + 0.05, 1, 2.1, 0.1, 0x5b4030)
  b.box(1.7, 5.7, -1.6, 0.7, 1.9, 0.7, 0x8a5644)
})

// ---- Industry --------------------------------------------------------------
function windows(
  b: MeshBatch,
  axis: "x" | "z",
  face: number,
  y0: number,
  y1: number,
  from: number,
  to: number,
  rows: number,
  cols: number,
  seed: number,
  lit = 0.5,
  w = 0.62,
  h = 0.6,
) {
  const dy = (y1 - y0) / rows,
    dx = (to - from) / cols
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < cols; j++) {
      const k = hash(seed + i * 31, j)
      b.surface(k < lit ? 0.35 + hash(j, i + seed) * 0.75 : 0, 0.75)
      const y = y0 + (i + 0.5) * dy,
        c = from + (j + 0.5) * dx,
        a = (dx * w) / 2,
        e = (dy * h) / 2
      const col = shade(glass, 0.8 + k * 0.5)
      if (axis === "z") {
        if (face > 0)
          b.quad(
            [c - a, y - e, face],
            [c + a, y - e, face],
            [c + a, y + e, face],
            [c - a, y + e, face],
            col,
          )
        else
          b.quad(
            [c + a, y - e, face],
            [c - a, y - e, face],
            [c - a, y + e, face],
            [c + a, y + e, face],
            col,
          )
      } else if (face > 0)
        b.quad([face, y - e, c + a], [face, y - e, c - a], [face, y + e, c - a], [face, y + e, c + a], col)
      else
        b.quad([face, y - e, c - a], [face, y - e, c + a], [face, y + e, c + a], [face, y + e, c - a], col)
    }
  b.surface()
}
for (let i = 0; i < 2; i++)
  def("factory" + i, 15, (b) => {
    const w = 9,
      d = 13,
      h = 7 + i * 2,
      wall = [0x55677a, 0x7b5748][i]
    b.box(0, h / 2 - 0.5, 0, w * 2, h + 1, d * 2, wall)
    b.box(0, 0.5, 0, w * 2.02, 2, d * 2.02, shade(wall, 0.62))
    // Saw-tooth roof lights
    for (let j = 0; j < 5; j++) {
      const z = -d + j * (d * 0.4),
        e = z + d * 0.4
      b.quad([-w, h, z], [w, h, z], [w, h + 2.3, z + 0.5], [-w, h + 2.3, z + 0.5], shade(wall, 0.7))
      b.quad([w, h, e], [-w, h, e], [-w, h + 2.3, z + 0.5], [w, h + 2.3, z + 0.5], 0x475562, 0x5b6a77)
      for (const s of [-1, 1])
        b.tri([s * w, h, z], [s * w, h, e], [s * w, h + 2.3, z + 0.5], shade(wall, 0.85))
    }
    for (const s of [-1, 1]) {
      windows(
        b,
        "x",
        s * (w + 0.05),
        h * 0.45,
        h * 0.86,
        -d + 0.6,
        d - 0.6,
        1,
        9,
        3 + i + s,
        0.75,
        0.74,
        0.8,
      )
      for (let j = -4; j <= 4; j++) b.box(s * (w + 0.1), h / 2, j * 3, 0.26, h, 0.34, shade(wall, 0.72))
      b.box(s * (w + 0.12), 1.9, -5.6, 0.2, 3.7, 4, 0x9aa3a8)
      for (let j = 0; j < 7; j++) b.box(s * (w + 0.2), 0.4 + j * 0.5, -5.6, 0.12, 0.08, 3.9, 0x6f797f)
      b.rod([s * (w - 1), h, 6], [s * (w - 1), h + 3.4, 6], 0.55, 0x8b969d, 10)
      windows(b, "z", s * (d + 0.05), h * 0.45, h * 0.86, -w + 1, w - 1, 1, 6, 13 + s, 0.7, 0.72, 0.8)
    }
  })
def("chimney", 3, (b) => {
  const h = 34
  const p: [number, number][] = [],
    c: number[] = []
  for (let i = 0; i <= 8; i++) {
    p.push([2.5 - (i / 8) * 1.1, -1 + ((h + 1) * i) / 8])
    c.push(i > 4 ? (i % 2 ? 0xc6473a : 0xe9e4da) : 0x9b8f86)
  }
  b.lathe(p, 14, (i) => c[i])
  b.lathe(
    [
      [1.4, h],
      [1.65, h + 0.3],
      [1.65, h + 1],
      [1.1, h + 1],
      [1, h - 1],
    ],
    14,
    0x3c4148,
  )
  b.surface(-1.5)
  for (let i = 0; i < 4; i++)
    b.box(Math.cos(i * 1.57) * 1.8, h + 0.6, Math.sin(i * 1.57) * 1.8, 0.24, 0.24, 0.24, 0xff4030)
})
def("tank", 5, (b) => {
  b.rod([0, -0.5, 0], [0, 7, 0], 4.4, 0xc9cfd2, 18)
  b.lathe(
    [
      [4.5, 7],
      [3.2, 7.8],
      [0, 8.2],
    ],
    18,
    0xaeb6bb,
  )
  b.lathe(
    [
      [4.46, 4.8],
      [4.46, 5.6],
    ],
    18,
    0x3e7ea6,
  )
  for (let i = 0; i < 18; i++) b.beam([4.7, i * 0.4, 0], [4.7, i * 0.4, 0.7], 0.035, 0x5b666d, 4)
  for (const z of [0, 0.7]) b.beam([4.7, 0, z], [4.7, 7.9, z], 0.05, 0x5b666d, 4)
})
def("pipes", 6, (b) => {
  for (let i = -1; i <= 1; i++) {
    b.box(i * 8, 2.4, 0, 0.4, 5.8, 0.4, steelDark)
    b.box(i * 8, 2.4, 3, 0.4, 5.8, 0.4, steelDark)
    b.box(i * 8, 5.2, 1.5, 0.4, 0.35, 3.6, steelDark)
  }
  for (const [z, r, c] of [
    [0.3, 0.42, 0xb9c0c4],
    [1.4, 0.3, 0xc58a3a],
    [2.4, 0.5, 0x8d989f],
  ])
    b.beam([-10, 5.8, z], [10, 5.8, z], r, c, 9)
})
def("containers", 7, (b) => {
  const cols = [0xb5533c, 0x2f6f8f, 0xd0a23c, 0x4b7c5a, 0x8a8f96]
  let n = 0
  for (let i = -1; i <= 1; i++)
    for (let y = 0; y < 3 - Math.abs(i); y++) {
      const col = cols[n++ % 5],
        z = i * 2.7
      b.box(0, 1.3 + y * 2.62, z, 12, 2.55, 2.42, col)
      for (let j = -9; j <= 9; j++)
        for (const s of [-1, 1])
          b.box(j * 0.62, 1.3 + y * 2.62, z + s * 1.23, 0.22, 2.2, 0.08, shade(col, 0.8))
    }
})
def("crane", 5, (b) => {
  for (const x of [-7, 7])
    for (const z of [-4, 4]) {
      b.beam([x, -0.5, z], [x * 0.8, 24, z], 0.5, 0xd86b2f, 6)
      b.box(x, 0.4, z, 1.4, 1.4, 2.6, dark)
    }
  for (const z of [-4, 4]) {
    b.beam([-5.6, 24, z], [5.6, 24, z], 0.55, 0xd86b2f, 6)
    b.beam([-6.6, 10, z], [6.6, 10, z], 0.4, 0xd86b2f, 6)
    b.beam([-6.6, 10, z], [5.6, 24, z], 0.28, 0xe07f45, 5)
    b.beam([-16, 25, z * 0.4], [22, 25, z * 0.4], 0.5, 0xe8e2d4, 6)
    b.beam([0, 33, 0], [21, 25.4, z * 0.4], 0.16, 0xd8dde0, 4)
    b.beam([0, 33, 0], [-15, 25.4, z * 0.4], 0.16, 0xd8dde0, 4)
    b.beam([0, 24, z], [0, 33, 0], 0.36, 0xd86b2f, 5)
  }
  b.bevel(9, 23.6, 0, 2.6, 2.2, 2.6, 0.3, 0xe8e2d4)
  b.surface(-1.3)
  b.box(0, 33.4, 0, 0.4, 0.4, 0.4, 0xff4030)
})
// ---- City --------------------------------------------------------------------
for (let i = 0; i < 4; i++)
  def("tower" + i, 11, (b) => {
    const w = [7, 8.5, 6.4, 9][i],
      d = [8, 7, 7, 9][i],
      floors = [13, 9, 18, 7][i],
      h = floors * 3.2 + 4
    const wall = [0xb9c2cc, 0xc9b79f, 0x5f7288, 0x9aa7a6][i]
    b.box(0, h / 2 - 1, 0, w * 2, h + 2, d * 2, wall)
    b.box(0, 1.6, 0, w * 2.08, 5.2, d * 2.06, shade(wall, 0.55))
    b.surface(0.9, 0.6)
    for (const s of [-1, 1]) {
      b.box(s * (w + 0.36), 2, 0, 0.1, 2.6, d * 1.7, 0x4b5a63)
      b.box(0, 2, s * (d + 0.3), w * 1.7, 2.6, 0.1, 0x4b5a63)
    }
    b.surface()
    for (const s of [-1, 1]) {
      windows(
        b,
        "x",
        s * (w + 0.06),
        5,
        h - 0.8,
        -d + 0.5,
        d - 0.5,
        floors,
        i === 2 ? 5 : 4,
        17 * i + s,
        0.45,
        i === 2 ? 0.86 : 0.66,
        0.62,
      )
      windows(
        b,
        "z",
        s * (d + 0.06),
        5,
        h - 0.8,
        -w + 0.5,
        w - 0.5,
        floors,
        4,
        27 * i + s,
        0.45,
        i === 2 ? 0.86 : 0.66,
        0.62,
      )
      if (i !== 2)
        for (let f = 0; f < floors; f++) {
          const y = 5.05 + f * ((h - 5.8) / floors)
          b.box(s * (w + 0.18), y, 0, 0.42, 0.24, d * 2.04, shade(wall, 1.12))
        }
      b.box(s * (w + 0.1), h / 2 + 2, 0, 0.3, h - 4, 0.7, shade(wall, 0.8))
      b.box(0, h / 2 + 2, s * (d + 0.1), 0.7, h - 4, 0.3, shade(wall, 0.8))
    }
    b.box(0, h + 0.5, 0, w * 2.06, 1, d * 2.06, shade(wall, 0.85))
    b.box(0, h + 0.95, 0, w * 1.86, 0.3, d * 1.86, 0x5e666c)
    b.box(w * 0.3, h + 2.2, -d * 0.2, 4, 2.6, 4, shade(wall, 0.7))
    b.rod([-w * 0.5, h + 0.8, d * 0.4], [-w * 0.5, h + 3.4, d * 0.4], 1.1, 0x9aa4ab, 10)
    if (i === 2) b.beam([0, h, 0], [0, h + 9, 0], 0.16, steel, 5, 0.05)
    b.surface(-1.7)
    if (i === 2 || i === 0) b.box(0, i === 2 ? h + 9 : h + 3.8, 0, 0.35, 0.35, 0.35, 0xff3a2c)
  })
for (let i = 0; i < 3; i++)
  def("shop" + i, 8, (b) => {
    const wall = [0xd8c8a8, 0xb06a52, 0x86a29c][i],
      sign = [0xff5a3c, 0x2fb6c9, 0xf2b631][i]
    const h = 6.5 + i
    b.box(0, h / 2 - 0.5, 0, 12, h + 1, 15, wall)
    b.box(0, h + 0.3, 0, 12.5, 0.6, 15.5, shade(wall, 0.75))
    for (const s of [-1, 1]) {
      b.surface(1, 0.6)
      b.box(s * 6.05, 1.6, 0, 0.1, 2.5, 13.6, 0x54646c)
      b.surface(2.4)
      b.box(s * 6.3, 3.6, 0, 0.35, 0.9, 13.8, sign)
      b.surface()
      b.quad([s * 6, 3.2, -7], [s * 6, 3.2, 7], [s * 7.5, 2.7, 7], [s * 7.5, 2.7, -7], shade(sign, 0.8))
      for (let j = -3; j <= 3; j++) b.box(s * 6.12, 1.6, j * 2.2, 0.14, 2.6, 0.16, dark)
      windows(b, "x", s * 6.06, 4.4, h, -7, 7, 1, 6, 71 + i, 0.6)
    }
  })
def("billboard", 3, (b) => {
  for (const s of [-1, 1]) b.beam([0, -1, s * 3], [0, 9, s * 3], 0.24, steelDark, 6)
  b.box(0, 11.2, 0, 0.7, 6.4, 13, dark)
  const cols = [0xef6f4a, 0xf4c95d, 0x2f8f9d]
  b.surface(-0.35)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.box(s * 0.4, 9.3 + i * 1.9, 0, 0.06, 1.9, 12.4, cols[i])
    b.part(s * 0.46, 11.3, 0, () => b.rod([-0.02, 0, 0], [0.02, 0, 0], 2, 0xfff1cf, 20))
  }
})
// ---- Airport -----------------------------------------------------------------
def("terminal", 30, (b) => {
  const roof: P[][] = []
  for (let i = 0; i <= 10; i++) {
    const t = i / 10,
      x = -14 + t * 28,
      y = 9 + Math.sin(t * Math.PI) * 5 + t * 2
    roof.push([
      [x, y, -32],
      [x, y, 32],
    ])
  }
  b.loft(roof, 0xdde3e6)
  b.loft(
    roof.map((r) => r.map(([x, y, z]): P => [x, y - 0.6, z])),
    0x9aa6ad,
  )
  b.box(1, 4, 0, 24, 9, 60, 0x8fa0aa)
  for (const s of [-1, 1]) {
    windows(b, "x", 1 + s * 12.06, 0.5, 8.3, -29.5, 29.5, 2, 20, 5, 0.85, 0.92, 0.86)
    for (let i = -5; i <= 5; i++)
      b.beam(
        [s * 13 + 1, 0, i * 6],
        [s * 13 + (s > 0 ? 0 : 0.6), 9.5 + (s > 0 ? 1.4 : 0), i * 6],
        0.3,
        0xf0f3f4,
        8,
      )
  }
  for (let i = -2; i <= 2; i++) {
    b.box(-21, 4.6, i * 12 + 4, 17, 2.4, 2.4, 0xc7d0d5)
    b.surface(0.7, 0.6)
    b.box(-21, 4.8, i * 12 + 5.25, 15, 1, 0.06, glass)
    b.surface()
    b.box(-28, 1.6, i * 12 + 4, 1, 5, 1, steelDark)
  }
})
def("control", 5, (b) => {
  b.lathe(
    [
      [3.2, -1],
      [2.2, 4],
      [1.9, 20],
      [3.6, 23],
    ],
    14,
    0xdfe3e4,
  )
  b.surface(0.7, 0.9)
  b.lathe(
    [
      [3.9, 23.2],
      [4.9, 26.4],
    ],
    14,
    0x3a5668,
  )
  b.surface()
  b.lathe(
    [
      [3.6, 22.8],
      [4.1, 23.2],
    ],
    14,
    0x8c9aa3,
  )
  b.lathe(
    [
      [5.2, 26.4],
      [5.2, 27],
      [2, 27.8],
      [0, 27.9],
    ],
    14,
    0xe9ecec,
  )
  b.beam([0, 27, 0], [0, 33, 0], 0.13, steelDark, 5)
  b.surface(-1.8)
  b.box(0, 33.1, 0, 0.4, 0.4, 0.4, 0xff4030)
})
def("plane", 18, (b) => {
  const white = 0xeef2f4,
    tail = 0x2f8aa8
  const ring = (z: number, r: number, y: number): P[] =>
    Array.from({ length: 13 }, (_, i) => [
      Math.cos((i / 12) * Math.PI * 2) * r,
      y + Math.sin((i / 12) * Math.PI * 2) * r,
      z,
    ])
  b.surface(0, 0.35)
  b.loft(
    [
      ring(-17, 0.1, 3.5),
      ring(-16, 0.95, 3.6),
      ring(-14, 1.65, 3.8),
      ring(-11, 2, 4),
      ring(9, 2, 4),
      ring(14, 1.3, 4.6),
      ring(18, 0.3, 5.2),
    ],
    (i) => (i > 7 && i < 11 ? 0xc7d2d8 : white),
  )
  for (const s of [-1, 1]) {
    const wing = (y: number): P[] => [
      [s * 1.6, 3.2 + y, -4],
      [s * 16, 4.6 + y * 0.4, 4.4],
      [s * 16, 4.6 + y * 0.4, 6.2],
      [s * 1.6, 3.2 + y, 3],
    ]
    const [a, c, d, e] = wing(0.2),
      [f, g, h, k] = wing(-0.2)
    b.quad(a, c, d, e, 0xd9e0e4)
    b.quad(k, h, g, f, 0xaab6bd)
    b.quad([s * 0.8, 5.2, 13.4], [s * 5.6, 5.6, 16.6], [s * 5.6, 5.6, 17.8], [s * 0.8, 5.2, 16.6], 0xd9e0e4)
    b.rod([s * 5.4, 2.5, -3.8], [s * 5.4, 2.5, 0.2], 0.95, tail, 12, 0.7)
    b.box(s * 5.4, 3.3, -0.4, 0.3, 1, 2.4, white)
    b.rod([s * 1.9, 0.5, 1.4], [s * 2.4, 0.5, 1.4], 0.55, dark, 10)
    b.surface(0.6, 0.4)
    for (let i = -9; i < 9; i++) b.box(s * 1.96, 4.5, i * 1.1, 0.08, 0.42, 0.5, glass)
    b.surface(0, 0.35)
  }
  b.quad([0, 5.8, 11.4], [0, 5.4, 17], [0, 11, 19], [0, 11, 16.6], tail)
  b.surface(0, 0.9)
  b.box(0, 4.5, -15.1, 1.9, 0.5, 0.9, 0x22313c)
  b.surface(-2)
  b.box(0, 6.1, 0, 0.3, 0.2, 0.3, 0xff3c30)
})
def("hangar", 18, (b) => {
  const arc = (z: number): P[] =>
    Array.from({ length: 13 }, (_, i) => [
      Math.cos((i / 12) * Math.PI) * 13,
      Math.sin((i / 12) * Math.PI) * 9.4,
      z,
    ])
  b.loft([arc(16), arc(-16)], (i) => (i % 2 ? 0xa9b6bd : 0x9aa8b0))
  for (const z of [16, -16]) {
    const a = arc(z)
    for (let i = 0; i < 12; i++) b.tri(a[i], a[i + 1], [0, 0, z], 0x6d7b84)
  }
  b.box(0, 3.2, 16.1, 17, 6.4, 0.2, 0x4d5a63)
  b.surface(0.5)
  b.box(0, 7.3, 16.15, 9, 0.7, 0.2, 0xf2dc9a)
})
// ---- Coast ---------------------------------------------------------------------
def("lighthouse", 6, (b) => {
  b.blob(0, -1, 0, 11, 4, 9, 0x4f5a55, 0x9a9f8c, 1, 0.3, 4, 0)
  b.lathe(
    [
      [2.4, 1],
      [2.1, 5],
      [1.95, 9],
      [1.8, 13],
      [1.65, 16],
    ],
    14,
    (i) => (i % 2 ? 0xd04a3a : 0xf2efe6),
  )
  b.lathe(
    [
      [2.4, 16],
      [2.4, 16.5],
      [1.3, 16.5],
    ],
    14,
    0x3b444b,
  )
  b.surface(-1.6, 0.5)
  b.lathe(
    [
      [1.2, 16.5],
      [1.2, 18.6],
    ],
    12,
    0xffe6a0,
  )
  b.surface()
  b.lathe(
    [
      [1.6, 18.6],
      [0.9, 19.8],
      [0, 20.3],
    ],
    12,
    0xd04a3a,
  )
  b.box(4.4, 3.4, 1, 4, 3, 3.4, 0xf2efe6)
  b.box(4.4, 5.1, 1, 4.5, 0.5, 4, 0xb04a38)
})
def(
  "islet",
  16,
  (b) => {
    b.blob(0, -1.5, 0, 16, 6, 12, 0x6d6a5c, 0x7f9c58, 1, 0.3, 12, 0.1)
    b.blob(11, -1.6, 5, 7, 3.5, 6, 0x6d6a5c, 0x8aa55e, 1, 0.3, 5, 0.1)
    b.part(-2, 4, 1, () => makers.leafy0Far.draw(b), 0, 0, 0, 0.9)
    b.part(4, 3.6, -3, () => makers.leafy1Far.draw(b), 0, 1, 0, 0.8)
    b.part(-7, 2.6, -2, () => makers.leafy2Far.draw(b), 0, 2, 0, 0.7)
  },
  { shadow: false },
)
def(
  "sailboat",
  5,
  (b) => {
    b.loft(
      [
        [
          [0, 0, -4],
          [0, 1, -4.6],
        ],
        [
          [1, -0.3, -1.5],
          [1.3, 1, -1.5],
        ],
        [
          [1, -0.3, 2.6],
          [1.2, 1, 3],
        ],
      ],
      0xf4f1ea,
    )
    b.loft(
      [
        [
          [0, 0, -4],
          [0, 1, -4.6],
        ],
        [
          [-1, -0.3, -1.5],
          [-1.3, 1, -1.5],
        ],
        [
          [-1, -0.3, 2.6],
          [-1.2, 1, 3],
        ],
      ],
      0xf4f1ea,
    )
    b.quad([-1.2, 1, 3], [1.2, 1, 3], [1.3, 1, -1.5], [-1.3, 1, -1.5], 0xb98a56)
    b.tri([-1.3, 1, -1.5], [1.3, 1, -1.5], [0, 1, -4.6], 0xb98a56)
    b.quad([-1.2, 1, 3], [1.2, 1, 3], [1, -0.3, 2.6], [-1, -0.3, 2.6], 0xd9553d)
    b.beam([0, 1, -0.6], [0, 11, -0.6], 0.09, 0xd8dde0, 5)
    b.tri([0, 2, -0.4], [0.7, 2, 3.4], [0, 10.6, -0.4], 0xfdfbf4)
    b.tri([0, 1.6, -4.2], [0.3, 1.8, -0.8], [0, 9.4, -0.7], 0xf06a48)
  },
  { shadow: false },
)
def(
  "seawall",
  3,
  (b) => {
    for (let i = 0; i < 9; i++)
      b.blob(
        (hash(i, 2) - 0.5) * 6,
        hash(i, 3) * 0.7,
        (hash(i, 4) - 0.5) * 9,
        0.9 + hash(i, 5) * 0.7,
        0.8,
        0.9,
        0x5d6463,
        0xa7aaa0,
        0,
        0.3,
        i,
        0,
      )
  },
  { shadow: false },
)
// ---- Roadside --------------------------------------------------------------------
def("lamp", 0.4, (b) => {
  const c = 0x5d7489
  b.rod([0, -0.4, 0], [0, 0.55, 0], 0.19, 0x4b5f73, 8)
  b.beam([0, 0.5, 0], [0, 8.05, 0], 0.115, c, 8, 0.075)
  b.beam([0, 8.05, 0], [-0.55, 8.72, 0], 0.07, c, 6)
  b.beam([-0.55, 8.72, 0], [-2.2, 8.86, 0], 0.06, c, 6)
  b.bevel(-2.75, 8.86, 0, 1.25, 0.13, 0.34, 0.05, 0x44576a)
  b.surface(3.2, 0.3)
  b.box(-2.8, 8.78, 0, 1, 0.05, 0.25, 0xfff0cc)
  b.surface()
  b.box(0.14, 1.5, 0, 0.05, 0.5, 0.2, 0x3b4c5d)
})
def(
  "post",
  0.2,
  (b) => {
    b.box(0.13, 0.24, 0, 0.09, 1, 0.14, 0x586e84)
    b.box(0.06, 0.58, 0, 0.12, 0.2, 0.2, 0x6c8298)
  },
  { shadow: false },
)
def(
  "marker",
  0.2,
  (b) => {
    b.box(0, 0.45, 0, 0.12, 1.1, 0.05, 0xe9ecec)
    b.box(0, 0.9, 0, 0.125, 0.2, 0.055, 0x222a31)
    b.surface(3)
    b.box(0, 0.9, 0.03, 0.09, 0.13, 0.02, 0xffa62b)
  },
  { shadow: false },
)
def(
  "fence",
  2,
  (b) => {
    b.box(0, 0.5, 0, 0.16, 1.4, 0.16, 0x6a4a32)
    for (const y of [0.45, 0.9]) b.box(0, y, 2.5, 0.07, 0.13, 5, 0x7d5a3e)
  },
  { shadow: false },
)
def(
  "wire",
  2,
  (b) => {
    b.beam([0, -0.3, 0], [0, 2.1, 0], 0.045, 0x8a99a5, 5)
    b.beam([0, 2.1, 0], [0.3, 2.45, 0], 0.035, 0x8a99a5, 4)
    for (let i = 0; i < 6; i++) b.box(0, 0.25 + i * 0.36, 2.5, 0.012, 0.02, 5, 0x9dabb5)
    for (let i = 1; i < 6; i++) b.box(0, 1.1, i * 0.83, 0.012, 1.9, 0.02, 0x9dabb5)
  },
  { shadow: false },
)
def("pylon", 3, (b) => {
  const c = 0x7d8890
  for (const x of [-1, 1])
    for (const z of [-1, 1]) {
      b.beam([x * 2.4, -1, z * 2.4], [x * 0.5, 20, z * 0.5], 0.13, c, 4)
      b.beam([x * 0.5, 20, z * 0.5], [0, 27, 0], 0.1, c, 4)
      for (let i = 0; i < 4; i++) {
        const y = i * 5,
          k = 2.4 - (y / 20) * 1.9,
          q = 2.4 - ((y + 5) / 20) * 1.9
        b.beam([x * k, y, z * k], [-x * q, y + 5, z * q], 0.06, c, 3)
        b.beam([x * k, y, z * k], [x * q, y + 5, -z * q], 0.06, c, 3)
      }
    }
  for (const y of [17.5, 21, 24.4]) {
    b.beam([-5.4, y, 0], [5.4, y, 0], 0.12, c, 4)
    for (const s of [-1, 1]) {
      b.beam([s * 5.2, y, 0], [0, y + 1.6, 0], 0.07, c, 3)
      b.beam([s * 5.2, y, 0], [s * 5.2, y - 1.3, 0], 0.09, 0x9fc0c8, 5)
    }
  }
})
def("cushion", 0.8, (b) => {
  for (let i = 0; i < 4; i++)
    b.rod([0, 0, i * 0.85], [0, 1.05, i * 0.85], 0.42 + i * 0.03, i % 2 ? 0x2a3138 : 0xf0bd2f, 12)
})
def("arrowboard", 0.6, (b) => {
  b.beam([0, 0, 0], [0, 2.4, 0], 0.06, steel, 5)
  b.box(0, 1.9, 0, 1.3, 1.3, 0.06, 0xd9442f)
  b.surface(-0.4)
  for (let i = 0; i < 2; i++) {
    const x = -0.28 + i * 0.42
    b.quad(
      [x - 0.12, 1.45, 0.05],
      [x + 0.08, 1.45, 0.05],
      [x + 0.3, 1.9, 0.05],
      [x + 0.1, 1.9, 0.05],
      0xffffff,
    )
    b.quad(
      [x + 0.1, 1.9, 0.05],
      [x + 0.3, 1.9, 0.05],
      [x + 0.08, 2.35, 0.05],
      [x - 0.12, 2.35, 0.05],
      0xffffff,
    )
  }
})
def("toll", 10, (b) => {
  for (const x of [-9, -2.2, 2.2, 9]) {
    b.box(x, 0.35, 0, 1.1, 0.9, 13, 0xc8c4b8)
    b.box(x, 3.6, 0, 0.5, 6.6, 0.7, 0x5d7489)
    b.box(x, 0.6, 6.6, 1.12, 0.6, 0.2, 0xf0bd2f)
    if (Math.abs(x) < 8) {
      b.bevel(x, 1.9, -0.5, 1, 2.3, 2.4, 0.12, 0xe6dcc3)
      b.surface(1, 0.5)
      b.box(x, 2.2, -0.5, 1.04, 0.9, 2, glass)
      b.surface()
    }
  }
  b.bevel(0, 7.4, 0, 21, 1.5, 8, 0.3, 0x24505a)
  b.box(0, 6.5, 0, 20.4, 0.3, 7.4, 0xdcd9cc)
  b.surface(-1.4)
  for (const x of [-4.4, 0, 4.4]) b.box(x, 6.3, 0, 2.2, 0.1, 3, 0xfff4d6)
})
def("service", 16, (b) => {
  b.box(0, 2.4, 0, 14, 5.8, 26, 0xe6dcc3)
  b.box(0, 5.6, 0, 16, 0.9, 28, 0x24505a)
  b.surface(1, 0.5)
  b.box(-7.05, 2.2, 0, 0.1, 3, 23, glass)
  b.surface(2.6)
  b.box(-7.9, 5.6, 0, 0.2, 0.5, 12, 0xffd27a)
  b.surface()
  for (const z of [-24, -36]) {
    b.box(-6, 5.6, z, 11, 0.7, 8, 0xe85c38)
    b.box(-6, 2.6, z, 0.6, 5.6, 0.6, concrete)
    b.bevel(-4, 1.1, z, 0.9, 1.9, 1.2, 0.12, 0xf0ede2)
    b.bevel(-8, 1.1, z, 0.9, 1.9, 1.2, 0.12, 0xf0ede2)
    b.surface(-1.4)
    b.box(-6, 5.2, z, 9, 0.08, 1.2, 0xfff2d0)
    b.surface()
  }
})
def("puff", 1, (b) => b.blob(0, 0, 0, 1, 0.9, 1, 0x9a9ea3, 0xe6e6e3, 1, 0.22, 3, 0.7), { shadow: false })
def(
  "bird",
  0.5,
  (b) => {
    for (const s of [-1, 1]) {
      b.tri([0, 0, -0.25], [0, 0, 0.3], [s * 0.6, 0.22, 0.05], 0x2c343c)
      b.tri([s * 0.6, 0.22, 0.05], [s * 0.45, 0.17, 0.25], [s * 1.25, 0.02, 0.3], 0x2c343c)
    }
  },
  { shadow: false },
)
