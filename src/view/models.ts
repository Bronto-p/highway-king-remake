import * as T from "three"
import { mix } from "../game/road"
import { shell, utility } from "./bodies"
import { blend, MeshBatch, PAINT, shade, type P, type Paint } from "./mesh"

const rubber = 0x15181c,
  graphite = 0x2a3038,
  chrome = 0xd5dbe0,
  glassTone = 0x20282e,
  lamp = 0xfff3d6,
  red = 0xd8261c,
  amber = 0xf08a22
// Bodywork is modelled in white and tinted later, so one shape serves every colour.
export class Shape {
  body = new MeshBatch().surface(0, PAINT + 0.62)
  trim = new MeshBatch().surface(0, 0.16)
  glass = new MeshBatch().surface(0, 1)
  lights = new MeshBatch().surface(-0.75, 0.5)
  tail = new MeshBatch().surface(-0.55, 0.3)
  // One geometry for the complete vehicle, tail lamps optional.
  merge(tail = true) {
    return join(
      [this.body, this.trim, this.glass, this.lights, ...(tail ? [this.tail] : [])]
        .filter((b) => b.size)
        .map((b) => b.geometry()),
    )
  }
}
export function join(parts: T.BufferGeometry[]) {
  const out = new T.BufferGeometry()
  for (const [name, size] of [
    ["position", 3],
    ["normal", 3],
    ["color", 3],
    ["uv", 2],
    ["fx", 2],
  ] as const) {
    const all = new Float32Array(parts.reduce((n, p) => n + p.getAttribute(name).array.length, 0))
    let o = 0
    for (const p of parts) {
      all.set(p.getAttribute(name).array, o)
      o += p.getAttribute(name).array.length
    }
    out.setAttribute(name, new T.BufferAttribute(all, size))
  }
  const index: number[] = []
  let base = 0
  for (const p of parts) {
    for (const i of p.index!.array) index.push(i + base)
    base += p.getAttribute("position").count
  }
  out.setIndex(index)
  out.computeBoundingSphere()
  return out
}
export function wheelInto(
  b: MeshBatch,
  x: number,
  y: number,
  z: number,
  r: number,
  w: number,
  side: number,
  rim: Paint = 0xb9c2c8,
  sides = 16,
  spokes = 5,
) {
  b.part(x, y, z, () => {
    const p = (i: number, k: number, d: number): P => [
      side * d,
      Math.cos((i / sides) * Math.PI * 2) * k,
      Math.sin((i / sides) * Math.PI * 2) * k,
    ]
    const f = w / 2
    b.surface(0, 0.05)
    for (let i = 0; i < sides; i++) {
      b.quad(
        p(i, r, -f * 0.8),
        p(i + 1, r, -f * 0.8),
        p(i + 1, r, f * 0.8),
        p(i, r, f * 0.8),
        i % 2 ? rubber : 0x1c2025,
      )
      b.quad(p(i, r, f * 0.8), p(i + 1, r, f * 0.8), p(i + 1, r * 0.93, f), p(i, r * 0.93, f), 0x23282e)
      b.quad(p(i, r * 0.93, f), p(i + 1, r * 0.93, f), p(i + 1, r * 0.68, f), p(i, r * 0.68, f), rubber)
      b.quad(p(i, r, -f * 0.8), p(i + 1, r, -f * 0.8), p(i + 1, r * 0.3, -f), p(i, r * 0.3, -f), rubber)
      b.tri(p(i, r * 0.66, f * 0.55), p(i + 1, r * 0.66, f * 0.55), [side * f * 0.55, 0, 0], 0x20262c)
    }
    b.surface(0, 0.55)
    for (let i = 0; i < sides; i++) {
      b.quad(
        p(i, r * 0.68, f),
        p(i + 1, r * 0.68, f),
        p(i + 1, r * 0.6, f * 0.72),
        p(i, r * 0.6, f * 0.72),
        rim,
      )
      b.tri(p(i, r * 0.2, f * 0.96), p(i + 1, r * 0.2, f * 0.96), [side * f * 1.04, 0, 0], chrome)
    }
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * sides,
        t = sides * 0.035
      b.quad(
        p(a - t, r * 0.64, f * 0.8),
        p(a + t, r * 0.64, f * 0.8),
        p(a + t * 2.4, r * 0.17, f * 0.92),
        p(a - t * 2.4, r * 0.17, f * 0.92),
        rim,
      )
    }
    b.surface(0, 0.16)
  })
}
export type Saloon = {
  length: number
  half: number
  hood: number
  belt: number
  roof: number
  screen: [number, number] // windscreen base and top
  back: [number, number] // rear glass top and base
  deck: number // height at the tail
  front: number
  rear: number
  wheel: number
  floor?: number
  retro?: boolean
}
// A three-box shape with real arches, chamfers, pillars, glass, lamps and trim.
export function saloon(v: Shape, o: Saloon) {
  const { half: w, length } = o,
    L = length / 2,
    floor = o.floor ?? 0.24,
    R = o.wheel + 0.075
  const top = (z: number) => {
    if (z < o.screen[0]) return mix(o.hood - 0.09, o.hood, Math.min(1, (z + L) / 0.55)) + 0.02
    if (z > o.back[1]) return mix(o.deck, o.deck - 0.03, (z - o.back[1]) / Math.max(0.1, L - o.back[1]))
    return o.belt
  }
  const zs = new Set<number>([-L, -L + 0.1, -L + 0.3, o.screen[0], 0, o.back[1], L - 0.28, L - 0.1, L])
  const arch = (z: number) => {
    let y = floor
    for (const c of [o.front, o.rear])
      if (Math.abs(z - c) < R) y = Math.max(y, o.wheel + Math.sqrt(R * R - (z - c) ** 2))
    return y
  }
  for (const c of [o.front, o.rear])
    for (let i = 0; i <= 10; i++) zs.add(c - R * Math.cos((i / 10) * Math.PI) * 0.9999)
  for (const c of [o.front, o.rear]) for (const s of [-1, 1]) zs.add(c + s * (R + 0.002))
  const rows = [...zs].sort((a, b) => a - b)
  const taper = (z: number) => w - 0.11 * Math.max(0, (Math.abs(z) - L + 0.5) / 0.5) ** 2
  for (const s of [-1, 1]) {
    const ring = (z: number): P[] => {
      const t = top(z),
        a = arch(z),
        k = taper(z)
      return [
        [s * (k - 0.05), Math.min(a, t - 0.2), z],
        [s * k, Math.min(a + 0.09, t - 0.16), z],
        [s * k, Math.max(t - 0.26, Math.min(a + 0.1, t - 0.15)), z],
        [s * (k - 0.03), t - 0.09, z],
        [s * (k - 0.11), t, z],
        [0, t + 0.025, z],
      ]
    }
    const rings = rows.map(ring)
    v.body.loft(s > 0 ? rings : rings.map((r) => r).reverse(), 0xffffff)
    for (const c of [o.front, o.rear])
      for (let i = 0; i < 10; i++) {
        const p = (j: number, r: number, x: number): P => [
          s * x,
          o.wheel + Math.sin((j / 10) * Math.PI) * r,
          c + Math.cos((j / 10) * Math.PI) * r,
        ]
        v.trim.quad(
          p(i, R, w - 0.02),
          p(i + 1, R, w - 0.02),
          p(i + 1, R, w - 0.5),
          p(i, R, w - 0.5),
          0x14181c,
        )
        v.trim.quad(
          p(i, R, w + 0.012),
          p(i + 1, R, w + 0.012),
          p(i + 1, R + 0.045, w + 0.008),
          p(i, R + 0.045, w + 0.008),
          graphite,
        )
      }
    // Side details
    v.trim.box(
      s * (w + 0.008),
      floor + 0.24,
      (o.front + o.rear) / 2,
      0.03,
      0.07,
      o.rear - o.front - R * 2,
      0x23292f,
    )
    v.trim.box(
      s * (w - 0.04),
      floor + 0.02,
      (o.front + o.rear) / 2,
      0.09,
      0.1,
      o.rear - o.front - R * 2,
      0x181c20,
    )
    const mid = (o.screen[1] + o.back[0]) / 2 + 0.05
    for (const z of [o.screen[0] + 0.12, mid, o.back[0] + 0.1]) {
      if (z > o.rear - R && z < o.rear + R) continue
      v.trim.box(
        s * (w + 0.002),
        (floor + 0.12 + o.belt - 0.12) / 2,
        z,
        0.008,
        o.belt - floor - 0.24,
        0.014,
        0x22282e,
      )
    }
    v.trim.surface(0, 0.7)
    for (const z of [mid - 0.2, o.back[0] - 0.05])
      v.trim.bevel(s * (w + 0.018), o.belt - 0.17, z, 0.04, 0.045, 0.2, 0.012, chrome)
    v.trim.surface(0, 0.16)
    // Mirrors
    v.trim.beam(
      [s * (w - 0.06), o.belt + 0.05, o.screen[0] + 0.33],
      [s * (w + 0.12), o.belt + 0.13, o.screen[0] + 0.33],
      0.02,
      graphite,
      5,
    )
    v.body.bevel(s * (w + 0.15), o.belt + 0.14, o.screen[0] + 0.33, 0.2, 0.14, 0.1, 0.03, 0xffffff)
    v.glass.box(s * (w + 0.15), o.belt + 0.14, o.screen[0] + 0.385, 0.16, 0.1, 0.008, 0x9fb2c0)
  }
  v.trim.box(0, floor + 0.02, 0, w * 1.75, 0.1, length * 0.94, 0x101316)
  // End caps
  for (const s of [-1, 1]) {
    const z = s * L,
      t = top(z),
      k = taper(z)
    v.body.quad(
      [-(k - 0.05) * s, floor, z],
      [(k - 0.05) * s, floor, z],
      [(k - 0.04) * s, t - 0.05, z],
      [-(k - 0.04) * s, t - 0.05, z],
      0xffffff,
    )
    v.trim.surface(0, o.retro ? 0.8 : 0.16)
    v.trim.bevel(0, floor + 0.13, z + s * 0.055, k * 2.04, 0.17, 0.17, 0.045, o.retro ? chrome : 0x252b31)
    v.trim.surface(0, 0.16)
    v.trim.box(0, floor - 0.02, z - s * 0.05, k * 1.7, 0.14, 0.16, 0x15191d)
  }
  // Greenhouse
  const gw = w - 0.13,
    rw = w - 0.27,
    y0 = o.belt + 0.01,
    y1 = o.roof - 0.06
  const A = (s: number): P => [s * gw, y0, o.screen[0]],
    B = (s: number): P => [s * rw, y1, o.screen[1]],
    C = (s: number): P => [s * rw, y1, o.back[0]],
    D = (s: number): P => [s * gw, Math.max(y0, o.deck), o.back[1]]
  v.glass.quad(A(-1), A(1), B(1), B(-1), glassTone, 0x36444e)
  v.glass.quad(D(1), D(-1), C(-1), C(1), glassTone, 0x36444e)
  for (const s of [-1, 1]) {
    s > 0
      ? v.glass.quad(D(s), C(s), B(s), A(s), glassTone)
      : v.glass.quad(A(s), B(s), C(s), D(s), glassTone)
    v.body.beam(A(s), B(s), 0.05, 0xffffff, 6, 0.045, false)
    v.body.beam(D(s), C(s), o.back[1] - o.back[0] < 0.4 ? 0.1 : 0.075, 0xffffff, 6, 0.06, false)
    const mid = (o.screen[1] + o.back[0]) / 2 + 0.05
    v.trim.beam([s * (gw + 0.005), y0, mid], [s * (rw + 0.005), y1, mid], 0.042, 0x1c2228, 5)
    if (o.back[0] - o.screen[1] > 1.75)
      v.trim.beam(
        [s * (gw + 0.005), y0, mid + 0.95],
        [s * (rw + 0.005), y1, mid + 0.95],
        0.042,
        0x1c2228,
        5,
      )
    v.trim.surface(0, 0.7)
    v.trim.beam(
      [s * (gw + 0.015), y0, o.screen[0] + 0.06],
      [s * (gw + 0.015), Math.max(y0, o.deck), o.back[1] - 0.06],
      0.02,
      o.retro ? chrome : 0x2a3036,
      5,
    )
    v.trim.surface(0, 0.16)
  }
  const roof = (z: number, d: number): P[] => [
    [-rw - 0.02, y1 - 0.02, z],
    [-rw + 0.02, y1 + 0.045 - d, z],
    [-rw * 0.62, y1 + 0.085 - d, z],
    [rw * 0.62, y1 + 0.085 - d, z],
    [rw - 0.02, y1 + 0.045 - d, z],
    [rw + 0.02, y1 - 0.02, z],
  ]
  v.body.loft(
    [
      roof(o.back[0] + 0.1, 0.05),
      roof(o.back[0] - 0.12, 0),
      roof(o.screen[1] + 0.12, 0),
      roof(o.screen[1] - 0.1, 0.05),
    ],
    0xffffff,
  )
  // Wipers, plate, exhaust
  for (const s of [-0.2, 0.42])
    v.trim.beam(
      [s, o.belt + 0.045, o.screen[0] - 0.02],
      [s + 0.42, o.belt + 0.09, o.screen[0] + 0.03],
      0.011,
      0x101316,
      4,
    )
  v.trim.surface(-0.12)
  v.trim.box(0, floor + 0.36, L + 0.022, 0.5, 0.15, 0.02, 0x1d5da8)
  v.trim.box(0, floor + 0.36, L + 0.034, 0.36, 0.05, 0.01, 0xf0f3f5)
  v.trim.surface(0, 0.5)
  v.trim.rod([w * 0.55, floor - 0.02, L - 0.12], [w * 0.55, floor - 0.02, L + 0.09], 0.04, 0x8d969d, 8)
  v.trim.surface(0, 0.16)
}
function faces(v: Shape, L: number, w: number, y: number, round: boolean, tall: number) {
  for (const s of [-1, 1]) {
    if (round) {
      v.trim.surface(0, 0.85)
      v.trim.rod([s * (w - 0.28), y, -L - 0.035], [s * (w - 0.28), y, -L + 0.05], 0.145, chrome, 16)
      v.trim.surface(0, 0.16)
      v.lights.rod([s * (w - 0.28), y, -L - 0.055], [s * (w - 0.28), y, -L], 0.112, lamp, 14)
      v.lights.rod([s * (w - 0.55), y, -L - 0.045], [s * (w - 0.55), y, -L], 0.075, lamp, 12)
    } else {
      v.trim.bevel(s * (w - 0.3), y, -L - 0.005, 0.46, 0.19, 0.06, 0.02, 0x171b1f)
      v.lights.bevel(s * (w - 0.3), y, -L - 0.025, 0.4, 0.13, 0.05, 0.02, lamp)
    }
    v.lights.box(s * (w - 0.055), y - 0.02, -L + 0.06, 0.05, 0.1, 0.14, amber)
    v.trim.bevel(s * (w - 0.24), tall, L + 0.005, 0.4, 0.25, 0.05, 0.02, 0x171b1f)
    v.tail.bevel(s * (w - 0.18), tall, L + 0.025, 0.23, 0.2, 0.05, 0.015, red)
    v.lights.box(s * (w - 0.37), tall + 0.05, L + 0.03, 0.1, 0.09, 0.03, amber)
    v.trim.box(s * (w - 0.37), tall - 0.055, L + 0.03, 0.1, 0.09, 0.03, 0xdfe5e8)
  }
  v.trim.bevel(0, y - 0.01, -L - 0.01, (w - 0.62) * 2, 0.2, 0.05, 0.02, 0x14181b)
  for (let i = 0; i < 4; i++)
    v.trim.box(0, y - 0.075 + i * 0.045, -L - 0.04, (w - 0.66) * 2, 0.014, 0.012, 0x7d878e)
}
export type Rig = {
  shape: Shape
  wheels: [number, number, number][] // x, y, z; the first two steer
  wheel: { r: number; w: number; rim: number; spokes: number }
  tail: [number, number, number][] // glow points
  head: [number, number, number][]
  eye: [number, number, number]
}
export function build(id: string): Rig {
  const v = new Shape()
  const four = (x: number, r: number, a: number, b: number): [number, number, number][] => [
    [-x, r, a],
    [x, r, a],
    [-x, r, b],
    [x, r, b],
  ]
  if (id === "sedan") {
    saloon(v, {
      length: 4.44,
      half: 0.89,
      hood: 0.94,
      belt: 0.99,
      roof: 1.5,
      screen: [-0.98, -0.42],
      back: [0.78, 1.18],
      deck: 0.98,
      front: -1.38,
      rear: 1.3,
      wheel: 0.33,
      retro: true,
    })
    faces(v, 2.22, 0.89, 0.72, true, 0.73)
    // Roof rack with a bag strapped on, a spare antenna and mud flaps.
    v.trim.surface(0, 0.6)
    for (const s of [-1, 1]) {
      v.trim.beam([s * 0.52, 1.6, -0.3], [s * 0.52, 1.6, 0.72], 0.02, chrome, 6)
      for (const z of [-0.26, 0.2, 0.68])
        v.trim.beam([s * 0.52, 1.5, z], [s * 0.52, 1.6, z], 0.016, chrome, 5)
      v.trim.surface(0, 0.05)
      v.trim.box(s * 0.76, 0.3, 1.72, 0.22, 0.28, 0.02, 0x1a1e22)
      v.trim.surface(0, 0.6)
    }
    for (let i = 0; i < 6; i++)
      v.trim.beam([-0.52, 1.6, -0.26 + i * 0.19], [0.52, 1.6, -0.26 + i * 0.19], 0.014, chrome, 5)
    v.trim.surface(0, 0.08)
    v.trim.bevel(-0.12, 1.72, 0.26, 0.66, 0.22, 0.44, 0.06, 0xa65f38)
    v.trim.box(-0.3, 1.73, 0.26, 0.05, 0.235, 0.455, 0x5a3320)
    v.trim.box(0.06, 1.73, 0.26, 0.05, 0.235, 0.455, 0x5a3320)
    v.trim.beam([0.72, 0.98, 1.36], [0.76, 1.72, 1.6], 0.008, 0x202529, 4)
    v.trim.box(0, 0.985, 1.86, 0.24, 0.03, 0.03, chrome)
    return {
      shape: v,
      wheels: four(0.8, 0.33, -1.38, 1.3),
      wheel: { r: 0.33, w: 0.21, rim: 0xd5dbe0, spokes: 8 },
      tail: [
        [-0.71, 0.73, 2.28],
        [0.71, 0.73, 2.28],
      ],
      head: [
        [-0.61, 0.72, -2.3],
        [0.61, 0.72, -2.3],
      ],
      eye: [-0.36, 1.3, 0.1],
    }
  }
  if (id === "sky") {
    const w = 0.94,
      row = (z: number, k: number, b: number, m: number, t: number): P[] => {
        const side = (s: number): P[] => [
          [s * (k - 0.16), b, z],
          [s * k, b + 0.13, z],
          [s * k, m, z],
          [s * (k - 0.13), t, z],
        ]
        return [...side(1), [0, t + 0.04, z], ...side(-1).reverse()]
      }
    v.body.loft(
      [
        row(-2.22, 0.5, 0.42, 0.5, 0.56),
        row(-2.05, 0.74, 0.32, 0.55, 0.64),
        row(-1.6, 0.9, 0.27, 0.62, 0.76),
        row(-0.9, w, 0.26, 0.7, 0.88),
        row(0, w + 0.02, 0.26, 0.74, 0.95),
        row(1, w + 0.02, 0.27, 0.78, 0.98),
        row(1.75, 0.9, 0.34, 0.78, 0.94),
        row(2.12, 0.78, 0.45, 0.74, 0.86),
      ].reverse(),
      0xffffff,
      true,
    )
    v.body.quad([0.62, 0.45, 2.12], [0.65, 0.86, 2.12], [-0.65, 0.86, 2.12], [-0.62, 0.45, 2.12], 0xffffff)
    // Bubble canopy
    const dome = (z: number, k: number, h: number): P[] =>
      Array.from({ length: 9 }, (_, i) => [
        -Math.cos((i / 8) * Math.PI) * k,
        0.86 + Math.sin((i / 8) * Math.PI) * h,
        z,
      ])
    v.glass.loft(
      [
        dome(1.28, 0.42, 0.13),
        dome(0.95, 0.62, 0.42),
        dome(0.45, 0.72, 0.6),
        dome(-0.2, 0.72, 0.58),
        dome(-0.72, 0.62, 0.34),
        dome(-1.12, 0.36, 0.04),
      ],
      glassTone,
    )
    v.trim.surface(0, 0.6)
    for (const z of [0.45]) {
      const a = dome(z, 0.735, 0.615)
      for (let i = 0; i < 8; i++) v.trim.beam(a[i], a[i + 1], 0.026, 0x3a444d, 5)
    }
    v.body.beam([0, 1.48, 0.5], [0, 1.02, 1.5], 0.07, 0xffffff, 6, 0.04)
    for (const s of [-1, 1]) {
      // Tail booms with fins and a jet each
      v.trim.surface(0, 0.5)
      v.trim.rod([s * 0.55, 0.72, 1.5], [s * 0.55, 0.72, 2.42], 0.17, 0x5a6670, 12, 0.14)
      v.trim.surface(-1.2)
      v.trim.rod([s * 0.55, 0.72, 2.3], [s * 0.55, 0.72, 2.43], 0.1, 0x7de3ff, 12)
      v.trim.surface(0, 0.16)
      v.body.quad(
        [s * 0.86, 0.85, 1.35],
        [s * 0.82, 0.85, 2.1],
        [s * 1.02, 1.36, 2.32],
        [s * 1.03, 1.36, 2.02],
        0xffffff,
      )
      v.trim.quad(
        [s * 1.03, 1.36, 2.02],
        [s * 1.02, 1.36, 2.32],
        [s * 1.035, 1.42, 2.34],
        [s * 1.045, 1.42, 2.03],
        0xe85a3a,
      )
      v.trim.surface(-1)
      v.trim.box(s * 0.955, 0.7, 0, 0.012, 0.035, 2.5, 0x58d6f0)
      v.trim.surface(0, 0.16)
      v.lights.bevel(s * 0.5, 0.55, -2.13, 0.42, 0.055, 0.1, 0.018, 0xe8f7ff)
      v.tail.bevel(s * 0.4, 0.79, 2.13, 0.5, 0.05, 0.05, 0.015, red)
      for (const z of [-1.36, 1.3])
        for (let i = 0; i < 10; i++) {
          const p = (j: number, r: number, x: number): P => [
            s * x,
            0.33 + Math.sin((j / 10) * Math.PI) * r,
            z + Math.cos((j / 10) * Math.PI) * r,
          ]
          v.trim.quad(
            p(i, 0.4, 0.99),
            p(i + 1, 0.4, 0.99),
            p(i + 1, 0.46, 0.97),
            p(i, 0.46, 0.97),
            0x333c45,
          )
          v.trim.quad(p(i, 0.4, 0.965), p(i + 1, 0.4, 0.965), p(i + 1, 0, 0.963), p(i, 0, 0.963), 0x121619)
        }
    }
    v.trim.bevel(0, 0.36, -2.12, 1.05, 0.13, 0.2, 0.03, 0x20262c)
    v.trim.box(0, 0.24, 0, 1.45, 0.08, 3.9, 0x14181b)
    v.trim.surface(-0.12)
    v.trim.box(0, 0.6, 2.14, 0.46, 0.13, 0.02, 0x1d8a5a)
    return {
      shape: v,
      wheels: four(0.88, 0.33, -1.36, 1.3),
      wheel: { r: 0.33, w: 0.24, rim: 0x55616b, spokes: 6 },
      tail: [
        [-0.45, 0.79, 2.2],
        [0.45, 0.79, 2.2],
      ],
      head: [
        [-0.5, 0.55, -2.25],
        [0.5, 0.55, -2.25],
      ],
      eye: [-0.02, 1.16, 0.1],
    }
  }
  if (id === "truck") {
    lorry(v)
    return {
      shape: v,
      wheels: [
        [-1.02, 0.52, -3.5],
        [1.02, 0.52, -3.5],
        [-0.98, 0.52, 1.9],
        [0.98, 0.52, 1.9],
        [-0.98, 0.52, 3.15],
        [0.98, 0.52, 3.15],
      ],
      wheel: { r: 0.52, w: 0.42, rim: 0xc9ced2, spokes: 10 },
      tail: [
        [-0.95, 0.82, 4.9],
        [0.95, 0.82, 4.9],
      ],
      head: [
        [-0.9, 0.86, -4.9],
        [0.9, 0.86, -4.9],
      ],
      eye: [-0.5, 2.5, -3.7],
    }
  }
  if (id === "moto") {
    bike(v)
    return {
      shape: v,
      wheels: [
        [0, 0.32, -0.72],
        [0, 0.32, 0.7],
      ],
      wheel: { r: 0.32, w: 0.15, rim: 0xe39a34, spokes: 7 },
      tail: [[0, 0.88, 1.0]],
      head: [[0, 0.94, -0.72]],
      eye: [0, 1.52, 0.12],
    }
  }
  const { body, trim, glass, lights, tail } = v
  glass.only = glassTone
  if (id === "aurora") shell(body, trim, glass, lights, tail)
  else utility(body, trim, glass, lights, tail, id === "haul")
  const big = id === "haul"
  const x = big ? 0.965 : id === "rally" ? 0.896 : 0.919,
    r = big ? 0.42 : 0.355
  return {
    shape: v,
    wheels: four(x, r, -1.335, 1.33),
    wheel: { r, w: 0.29, rim: id === "rally" ? 0xf2f2ea : 0xb7c0c6, spokes: big ? 6 : 5 },
    tail: [
      [-0.72, big ? 0.96 : 0.74, 2.38],
      [0.72, big ? 0.96 : 0.74, 2.38],
    ],
    head: [
      [-0.68, big ? 0.8 : 0.58, -2.34],
      [0.68, big ? 0.8 : 0.58, -2.34],
    ],
    eye: [-0.36, big ? 1.6 : 1.12, 0.05],
  }
}
export const CRATE = { x: 1.12, y: 1.32, front: -1.9, back: 4.55 }
function lorry(v: Shape) {
  const { body, trim, glass, lights, tail } = v
  // Cab
  const s0 = -4.78
  const sec = (z: number, k: number, y0: number, y1: number): P[] => [
    [-(k - 0.06), y0, z],
    [-k, y0 + 0.08, z],
    [-k, 1.72, z],
    [-(k - 0.03), y1 - 0.12, z],
    [-(k - 0.16), y1, z],
    [k - 0.16, y1, z],
    [k - 0.03, y1 - 0.12, z],
    [k, 1.72, z],
    [k, y0 + 0.08, z],
    [k - 0.06, y0, z],
  ]
  body.loft(
    [
      sec(-2.52, 1.2, 0.72, 3.02),
      sec(-2.7, 1.22, 0.72, 3.08),
      sec(-4.1, 1.22, 1.1, 3.08),
      sec(-4.42, 1.21, 0.62, 3.0),
    ],
    0xffffff,
  )
  body.quad([-1.2, 0.72, -2.52], [1.2, 0.72, -2.52], [1.05, 3.02, -2.52], [-1.05, 3.02, -2.52], 0xffffff)
  body.quad([1.15, 0.62, -4.42], [-1.15, 0.62, -4.42], [-1.19, 1.66, s0], [1.19, 1.66, s0], 0xffffff)
  body.bevel(0, 1.2, -4.62, 2.38, 1.06, 0.36, 0.08, 0xffffff)
  glass.quad(
    [1.12, 1.74, s0 + 0.02],
    [-1.12, 1.74, s0 + 0.02],
    [-1.03, 2.86, -4.47],
    [1.03, 2.86, -4.47],
    glassTone,
    0x36444e,
  )
  body.quad([1.17, 2.84, -4.48], [-1.17, 2.84, -4.48], [-1.05, 3.02, -4.4], [1.05, 3.02, -4.4], 0xffffff)
  for (const s of [-1, 1]) {
    body.beam([s * 1.17, 1.7, s0 + 0.03], [s * 1.08, 2.92, -4.45], 0.07, 0xffffff, 6)
    const q: P[] = [
      [s * 1.226, 1.78, -4.35],
      [s * 1.226, 1.78, -3.3],
      [s * 1.205, 2.78, -3.3],
      [s * 1.205, 2.78, -4.3],
    ]
    s > 0 ? glass.quad(q[0], q[1], q[2], q[3], glassTone) : glass.quad(q[3], q[2], q[1], q[0], glassTone)
    trim.box(s * 1.226, 1.5, -3.23, 0.012, 1.7, 0.02, 0x20262b)
    trim.surface(0, 0.7)
    trim.bevel(s * 1.24, 1.62, -3.42, 0.05, 0.06, 0.24, 0.015, chrome)
    trim.surface(0, 0.16)
    // Mirrors, steps, tank, flaps
    trim.beam([s * 1.2, 2.75, -4.4], [s * 1.5, 2.7, -4.62], 0.022, graphite, 5)
    trim.beam([s * 1.2, 1.95, -4.4], [s * 1.5, 2.05, -4.62], 0.022, graphite, 5)
    trim.bevel(s * 1.52, 2.38, -4.62, 0.24, 0.62, 0.1, 0.03, 0x20262b)
    glass.box(s * 1.52, 2.38, -4.565, 0.19, 0.55, 0.01, 0x9fb2c0)
    for (const y of [0.55, 0.92]) trim.bevel(s * 1.1, y, -4.18, 0.3, 0.06, 0.5, 0.015, 0x59636b)
    for (let i = 0; i <= 10; i++) {
      const p = (j: number, r: number, x: number): P => [
        s * x,
        0.52 + Math.sin((j / 10) * Math.PI) * r,
        -3.5 + Math.cos((j / 10) * Math.PI) * r,
      ]
      if (i < 10)
        trim.quad(p(i, 0.62, 1.24), p(i + 1, 0.62, 1.24), p(i + 1, 0.62, 0.7), p(i, 0.62, 0.7), 0x1a1f24)
    }
    trim.surface(0, 0.6)
    trim.rod([s * 0.98, 0.72, -1.9], [s * 0.98, 0.72, -0.4], 0.32, 0xb7c0c6, 14)
    for (const z of [-1.55, -0.75])
      trim.rod([s * 0.98, 0.72, z - 0.03], [s * 0.98, 0.72, z + 0.03], 0.335, 0x5a646c, 14)
    trim.surface(0, 0.16)
    for (const z of [2.52])
      trim.quad(
        [s * 0.72, 1.12, z - 1.3],
        [s * 1.22, 1.12, z - 1.3],
        [s * 1.22, 1.12, z + 1.35],
        [s * 0.72, 1.12, z + 1.35],
        0x1a1f24,
      )
    trim.box(s * 0.97, 0.48, 3.88, 0.5, 0.7, 0.03, 0x15191d)
    trim.box(s * 0.45, 0.86, 1, 0.16, 0.28, 7.4, 0x2a3138)
    trim.box(s * 1.18, 0.62, 0.55, 0.05, 0.42, 1.5, 0xaab3b9)
    // Lamps
    trim.bevel(s * 0.9, 0.86, -4.8, 0.5, 0.3, 0.1, 0.03, 0x1a1f24)
    lights.bevel(s * 0.98, 0.88, -4.84, 0.24, 0.2, 0.08, 0.03, lamp)
    lights.bevel(s * 0.74, 0.88, -4.84, 0.16, 0.16, 0.08, 0.03, lamp)
    lights.box(s * 1.17, 0.88, -4.74, 0.08, 0.14, 0.14, amber)
    lights.box(s * 0.85, 3.12, -4.35, 0.16, 0.07, 0.07, amber)
    for (const z of [-1, 1, 3]) lights.box(s * 1.262, 1.22, z, 0.02, 0.07, 0.14, amber)
    trim.box(s * 0.95, 0.82, 4.76, 0.5, 0.26, 0.08, 0x1a1f24)
    tail.bevel(s * 1.02, 0.82, 4.82, 0.26, 0.17, 0.05, 0.02, red)
    lights.box(s * 0.82, 0.82, 4.82, 0.1, 0.15, 0.04, amber)
  }
  // Grille, bumper, visor, deflector
  trim.surface(0, 0.5)
  trim.bevel(0, 1.24, -4.81, 1.5, 0.52, 0.05, 0.02, 0x171b1f)
  for (let i = 0; i < 5; i++) trim.box(0, 1.05 + i * 0.095, -4.845, 1.42, 0.028, 0.02, chrome)
  trim.bevel(0, 0.6, -4.76, 2.42, 0.34, 0.26, 0.06, 0xdfe4e7)
  trim.box(0, 1.58, -4.81, 0.5, 0.09, 0.02, chrome)
  trim.surface(0, 0.16)
  trim.bevel(0, 2.98, -4.6, 2.2, 0.06, 0.34, 0.02, 0x1c2329)
  body.loft(
    [
      sec(-2.6, 1.1, 3.04, 3.1),
      [
        [-1.05, 3.05, -2.6],
        [-1.02, 3.3, -2.6],
        [-0.95, 3.62, -2.6],
        [-0.86, 3.68, -2.6],
        [-0.7, 3.7, -2.6],
        [0.7, 3.7, -2.6],
        [0.86, 3.68, -2.6],
        [0.95, 3.62, -2.6],
        [1.02, 3.3, -2.6],
        [1.05, 3.05, -2.6],
      ],
      sec(-4.05, 1.0, 3.04, 3.12),
    ],
    0xffffff,
  )
  trim.box(0, 0.9, 1, 1, 0.12, 7.6, 0x20262b)
  for (const z of [1.9, 3.15]) trim.beam([-0.9, 0.52, z], [0.9, 0.52, z], 0.1, 0x2a3138, 7)
  trim.beam([-1.1, 0.44, 4.74], [1.1, 0.44, 4.74], 0.055, 0xc9ced2, 6)
  trim.surface(-0.12)
  trim.box(0, 0.8, 4.82, 0.56, 0.17, 0.02, 0xe0b23a)
  trim.surface(0, 0.3)
  trim.rod([1.0, 1, -2.3], [1.0, 3.5, -2.3], 0.08, 0xc2cacf, 10)
}
// Load area: a panelled box, or an open bed for the melons.
export function cargo(open: boolean) {
  const v = new Shape(),
    { trim, body } = v,
    { y, front, back } = CRATE,
    mid = (front + back) / 2,
    len = back - front
  trim.bevel(0, y - 0.12, mid - 0.05, 2.52, 0.18, len + 0.1, 0.04, 0x59636b)
  if (open) {
    for (let i = 0; i < 9; i++)
      trim.box(-1.1 + i * 0.275, y - 0.01, mid, 0.25, 0.04, len, i % 2 ? 0x9a7448 : 0x8a663e)
    for (const s of [-1, 1]) {
      for (let j = 0; j < 3; j++) body.box(s * 1.23, y + 0.15 + j * 0.27, mid, 0.05, 0.2, len, 0xffffff)
      for (let i = 0; i <= 5; i++)
        trim.box(s * 1.265, y + 0.36, front + (i / 5) * len, 0.05, 0.95, 0.09, 0x39434b)
      for (let j = 0; j < 3; j++)
        body.box(0, y + 0.15 + j * 0.27, s > 0 ? back : front, 2.46, 0.2, 0.05, 0xffffff)
    }
    return v
  }
  const h = 2.62
  trim.surface(0, 0.3)
  trim.bevel(0, y + h / 2, mid, 2.5, h, len, 0.05, 0xe9e6dc)
  for (const s of [-1, 1]) {
    for (let i = 0; i < 26; i++)
      trim.box(s * 1.262, y + h / 2, front + 0.18 + (i / 25) * (len - 0.36), 0.026, h - 0.3, 0.09, 0xd8d5ca)
    trim.box(s * 1.272, y + 0.98, mid, 0.02, 0.62, len - 0.1, 0x2f7a8c)
    trim.box(s * 1.274, y + 1.42, mid, 0.02, 0.1, len - 0.1, 0xe9a23b)
    // Doors
    trim.box(s * 0.62, y + h / 2, back + 0.02, 1.16, h - 0.2, 0.04, 0xdedbd0)
    for (const q of [0.28, 0.96])
      trim.beam([s * q, y + 0.1, back + 0.07], [s * q, y + h - 0.1, back + 0.07], 0.022, 0x7d878e, 6)
    trim.box(s * 0.62, y + 0.9, back + 0.075, 0.4, 0.05, 0.04, 0x59636b)
    v.lights.box(s * 1.05, y + h - 0.06, back + 0.02, 0.2, 0.06, 0.04, 0xff5a3c)
    trim.surface(-0.35)
    for (let i = 0; i < 4; i++)
      trim.box(s * (0.2 + i * 0.3), y + 0.06, back + 0.045, 0.15, 0.09, 0.02, i % 2 ? 0xf2f2ea : 0xe0352a)
    trim.surface(0, 0.3)
  }
  return v
}
function bike(v: Shape, box = false) {
  const { body, trim, glass, lights, tail } = v
  // Tank, seat, tail
  const tank = (z: number, k: number, a: number, b: number): P[] => [
    [-k * 0.7, a, z],
    [-k, (a + b) / 2, z],
    [-k * 0.55, b, z],
    [k * 0.55, b, z],
    [k, (a + b) / 2, z],
    [k * 0.7, a, z],
  ]
  body.loft(
    [
      tank(0.12, 0.12, 0.72, 0.86),
      tank(-0.02, 0.2, 0.7, 0.95),
      tank(-0.26, 0.23, 0.72, 1.0),
      tank(-0.46, 0.14, 0.76, 0.93),
    ],
    0xffffff,
  )
  trim.bevel(0, 0.83, 0.34, 0.28, 0.09, 0.62, 0.035, 0x23201f)
  trim.bevel(0, 0.92, 0.66, 0.24, 0.1, 0.26, 0.04, 0x23201f)
  body.loft(
    [
      [
        [-0.05, 0.86, 1.02],
        [0, 0.95, 1.03],
        [0.05, 0.86, 1.02],
      ],
      [
        [-0.13, 0.74, 0.55],
        [0, 0.9, 0.55],
        [0.13, 0.74, 0.55],
      ],
    ],
    0xffffff,
  )
  tail.bevel(0, 0.86, 1.02, 0.15, 0.07, 0.05, 0.015, red)
  // Frame, engine, exhaust
  trim.surface(0, 0.4)
  for (const s of [-1, 1]) {
    trim.beam([s * 0.09, 0.86, -0.44], [s * 0.13, 0.36, -0.12], 0.028, 0x4a545c, 6)
    trim.beam([s * 0.13, 0.36, -0.12], [s * 0.1, 0.36, 0.34], 0.026, 0x4a545c, 6)
    trim.beam([s * 0.09, 0.32, 0.7], [s * 0.12, 0.42, 0.24], 0.032, 0x89949c, 6)
    trim.beam([s * 0.1, 0.36, 0.34], [s * 0.1, 0.78, 0.5], 0.022, 0x4a545c, 6)
    trim.beam([s * 0.12, 0.3, -0.72], [s * 0.1, 0.98, -0.47], 0.03, 0xc3ccd2, 8)
    trim.beam([s * 0.1, 0.98, -0.47], [s * 0.37, 1.06, -0.32], 0.017, 0x2b3238, 6)
    trim.beam([s * 0.32, 1.045, -0.35], [s * 0.43, 1.07, -0.28], 0.026, 0x16191c, 7)
    trim.beam([s * 0.3, 1.05, -0.37], [s * 0.38, 1.22, -0.42], 0.009, 0x2b3238, 4)
    trim.bevel(s * 0.41, 1.25, -0.42, 0.13, 0.08, 0.03, 0.012, 0x1d2227)
    trim.beam([s * 0.13, 0.36, 0.2], [s * 0.26, 0.35, 0.2], 0.018, 0x4a545c, 5)
    lights.box(s * 0.2, 0.86, -0.56, 0.06, 0.035, 0.04, amber)
    lights.box(s * 0.15, 0.82, 0.94, 0.06, 0.035, 0.04, amber)
  }
  trim.bevel(0, 0.46, 0.02, 0.3, 0.3, 0.38, 0.05, 0x6e7880)
  for (let i = 0; i < 5; i++) trim.box(0, 0.6 + i * 0.03, -0.12, 0.26, 0.012, 0.26, 0xb6bfc5)
  trim.beam([0.16, 0.36, -0.2], [0.17, 0.3, 0.2], 0.035, 0xb6bfc5, 8)
  trim.rod([0.17, 0.32, 0.25], [0.23, 0.5, 0.9], 0.055, 0x9fa9b0, 10, 0.065)
  trim.surface(0, 0.16)
  // Nose fairing and mudguards
  body.loft(
    [
      [
        [-0.14, 0.82, -0.52],
        [0, 1.08, -0.5],
        [0.14, 0.82, -0.52],
      ],
      [
        [-0.09, 0.84, -0.74],
        [0, 1.0, -0.72],
        [0.09, 0.84, -0.74],
      ],
    ],
    0xffffff,
  )
  glass.quad([-0.12, 1.04, -0.55], [0.12, 1.04, -0.55], [0.09, 1.24, -0.42], [-0.09, 1.24, -0.42], 0x37505f)
  lights.rod([0, 0.92, -0.73], [0, 0.92, -0.78], 0.075, lamp, 12)
  for (const [z, a, b] of [
    [-0.72, 0.3, 2.3],
    [0.7, 0.4, 1.7],
  ] as const)
    for (let i = 0; i < 6; i++) {
      const p = (j: number, x: number): P => [
        x,
        0.32 + Math.sin(mix(a, b, j / 6)) * 0.365,
        z + Math.cos(mix(a, b, j / 6)) * 0.365,
      ]
      body.quad(p(i, -0.09), p(i, 0.09), p(i + 1, 0.09), p(i + 1, -0.09), 0xffffff)
    }
  if (box) {
    trim.surface(0, 0.3)
    trim.bevel(0, 1.22, 0.78, 0.56, 0.52, 0.5, 0.05, 0xf2c230)
    trim.box(0, 1.24, 1.035, 0.42, 0.2, 0.01, 0x2a3138)
    trim.box(0, 1.49, 0.78, 0.5, 0.03, 0.44, 0xcf9d1c)
    trim.surface(0, 0.16)
  }
}
export type Outfit = { jacket: Paint; pants: Paint; helmet: Paint; visor: Paint }
// Seated rider. The right leg is separate so that it can kick.
export function rider(o: Outfit, part: "whole" | "base" | "sit" | "kick" = "whole") {
  const b = new MeshBatch().surface(0, 0.05)
  const limb = (s: number, out = false) => {
    if (out) {
      b.beam([s * 0.1, 0.94, 0.3], [s * 0.52, 0.92, 0.1], 0.085, o.pants, 7, 0.07)
      b.beam([s * 0.52, 0.92, 0.1], [s * 0.98, 0.86, 0.02], 0.07, o.pants, 7, 0.055)
      b.bevel(s * 1.05, 0.88, -0.02, 0.1, 0.12, 0.28, 0.03, 0x1b1d20)
      return
    }
    b.beam([s * 0.1, 0.93, 0.32], [s * 0.25, 0.8, -0.1], 0.088, o.pants, 7, 0.072)
    b.beam([s * 0.25, 0.8, -0.1], [s * 0.23, 0.42, 0.18], 0.07, o.pants, 7, 0.055)
    b.bevel(s * 0.24, 0.36, 0.12, 0.1, 0.11, 0.29, 0.03, 0x1b1d20)
  }
  if (part === "kick" || part === "sit") {
    limb(1, part === "kick")
    return b
  }
  limb(-1)
  if (part === "whole") limb(1)
  const torso = (y: number, z: number, w: number, d: number): P[] => [
    [-w, y, z - d * 0.5],
    [-w, y, z + d * 0.5],
    [-w * 0.6, y, z + d],
    [w * 0.6, y, z + d],
    [w, y, z + d * 0.5],
    [w, y, z - d * 0.5],
    [w * 0.6, y, z - d],
    [-w * 0.6, y, z - d],
  ]
  b.loft(
    [
      torso(0.86, 0.38, 0.16, 0.13),
      torso(1.05, 0.33, 0.17, 0.12),
      torso(1.3, 0.2, 0.22, 0.13),
      torso(1.42, 0.13, 0.19, 0.11),
      torso(1.47, 0.11, 0.09, 0.07),
    ],
    o.jacket,
    true,
  )
  b.loft([torso(1.12, 0.302, 0.198, 0.137), torso(1.18, 0.272, 0.205, 0.139)], shade(o.jacket, 1.7), true)
  for (const s of [-1, 1]) {
    b.blob(s * 0.21, 1.37, 0.14, 0.085, 0.08, 0.085, o.jacket, o.jacket, 1, 0)
    b.beam([s * 0.22, 1.36, 0.13], [s * 0.36, 1.13, 0.02], 0.062, o.jacket, 7, 0.052)
    b.beam([s * 0.36, 1.13, 0.02], [s * 0.37, 1.08, -0.27], 0.052, o.jacket, 7, 0.043)
    b.bevel(s * 0.37, 1.075, -0.3, 0.09, 0.08, 0.11, 0.025, 0x26221f)
  }
  b.surface(0, 0.55)
  b.blob(0, 1.6, 0.05, 0.142, 0.155, 0.17, shade(o.helmet, 0.85), o.helmet, 2, 0, 1, 1)
  b.surface(0, 1)
  b.blob(0, 1.6, -0.018, 0.12, 0.075, 0.125, o.visor, shade(o.visor, 1.6), 2, 0, 1, 1)
  b.surface()
  return b
}
export const outfit: Outfit = { jacket: 0x2f6d8a, pants: 0x2b3440, helmet: 0xf0ede2, visor: 0x18222c }

export const tones = [
  0xe9e4d4, 0xc0392f, 0x2f6d9e, 0x3a4148, 0xd9a52f, 0x7d8a93, 0x2f7a5f, 0x8f3f55, 0xf0f1ee, 0x4a5fa8,
  0xd9713a, 0x9fb7c4,
].map((c) => new T.Color(c))
// Traffic vehicles face down the road, -z forward.
export function trafficModel(kind: number): T.BufferGeometry {
  const v = new Shape(),
    { body, trim, glass, lights, tail } = v
  const wheels = (x: number, r: number, zs: number[], w = 0.2) => {
    for (const z of zs) for (const s of [-1, 1]) wheelInto(trim, s * x, r, z, r, w, s, 0xaeb7bd, 12, 5)
  }
  if (kind === 0) {
    saloon(v, {
      length: 4.4,
      half: 0.88,
      hood: 0.92,
      belt: 0.98,
      roof: 1.45,
      screen: [-0.95, -0.3],
      back: [0.62, 1.2],
      deck: 1,
      front: -1.35,
      rear: 1.32,
      wheel: 0.32,
    })
    faces(v, 2.2, 0.88, 0.7, false, 0.76)
    wheels(0.79, 0.32, [-1.35, 1.32])
  } else if (kind === 1) {
    saloon(v, {
      length: 3.8,
      half: 0.85,
      hood: 0.92,
      belt: 0.98,
      roof: 1.52,
      screen: [-0.95, -0.42],
      back: [1.28, 1.72],
      deck: 1,
      front: -1.2,
      rear: 1.18,
      wheel: 0.31,
    })
    faces(v, 1.9, 0.85, 0.7, true, 0.78)
    wheels(0.76, 0.31, [-1.2, 1.18])
  } else if (kind === 2) {
    saloon(v, {
      length: 4.6,
      half: 0.95,
      hood: 1.08,
      belt: 1.14,
      roof: 1.78,
      screen: [-1, -0.42],
      back: [1.7, 2.12],
      deck: 1.15,
      front: -1.42,
      rear: 1.4,
      wheel: 0.38,
      floor: 0.32,
    })
    faces(v, 2.3, 0.95, 0.86, false, 0.92)
    wheels(0.85, 0.38, [-1.42, 1.4], 0.24)
    for (const s of [-1, 1]) trim.beam([s * 0.62, 1.83, -0.3], [s * 0.62, 1.83, 1.6], 0.025, 0x8f999f, 5)
  } else if (kind === 3) {
    saloon(v, {
      length: 5.2,
      half: 0.98,
      hood: 1.12,
      belt: 1.24,
      roof: 2.16,
      screen: [-1.95, -1.25],
      back: [2.36, 2.5],
      deck: 1.24,
      front: -1.75,
      rear: 1.6,
      wheel: 0.36,
      floor: 0.32,
    })
    faces(v, 2.6, 0.98, 0.84, false, 1.0)
    wheels(0.88, 0.36, [-1.75, 1.6], 0.22)
    body.box(0, 1.68, 1.0, 1.76, 0.8, 2.6, 0xffffff)
  } else if (kind === 4 || kind === 5 || kind === 7) {
    const L = [7, 10.4, 11][kind === 4 ? 0 : kind === 5 ? 1 : 2] / 2,
      cab = -L + 1.05
    body.bevel(0, 1.5, cab, 2.16, 1.9, 1.95, 0.14, 0xffffff)
    glass.quad(
      [0.98, 1.6, cab - 1],
      [-0.98, 1.6, cab - 1],
      [-0.9, 2.3, cab - 0.93],
      [0.9, 2.3, cab - 0.93],
      glassTone,
    )
    for (const s of [-1, 1]) {
      glass.box(s * 1.085, 1.95, cab - 0.25, 0.02, 0.62, 1.1, glassTone)
      trim.bevel(s * 1.28, 1.95, cab - 0.95, 0.16, 0.42, 0.08, 0.02, 0x20262b)
      lights.bevel(s * 0.8, 0.85, cab - 1, 0.32, 0.18, 0.06, 0.02, lamp)
      trim.box(s * 0.75, 0.82, L + 0.01, 0.55, 0.26, 0.06, 0x1a1f24)
      tail.box(s * 0.88, 0.82, L + 0.05, 0.24, 0.18, 0.03, red)
      lights.box(s * 0.64, 0.82, L + 0.05, 0.14, 0.18, 0.03, amber)
      trim.box(s * 0.42, 0.72, 0.4, 0.14, 0.2, L * 2 - 1.2, 0x2a3138)
    }
    trim.bevel(0, 0.6, cab - 0.95, 2.18, 0.3, 0.22, 0.05, 0x363f47)
    trim.bevel(0, 1.12, cab - 0.98, 1.3, 0.3, 0.05, 0.02, 0x171b1f)
    wheels(0.92, 0.45, kind === 4 ? [cab, L - 1.5] : [cab, L - 3, L - 1.7], 0.32)
    trim.beam([-1, 0.42, L], [1, 0.42, L], 0.05, 0xc9ced2, 5)
    if (kind === 4) {
      const z = 1.05,
        d = L * 2 - 2.15
      trim.surface(0, 0.2)
      trim.bevel(0, 2.05, z, 2.3, 2.45, d, 0.06, 0xe4e2d8)
      body.box(0, 1.62, z, 2.32, 0.4, d - 0.1, 0xffffff)
      for (const s of [-1, 1]) {
        trim.box(s * 0.56, 2.05, L + 0.01, 1.06, 2.2, 0.05, 0xd8d6cb)
        trim.beam([s * 0.24, 1, L + 0.06], [s * 0.24, 3.1, L + 0.06], 0.02, 0x7d878e, 5)
        trim.surface(-0.3)
        trim.box(s * 0.7, 0.98, L + 0.045, 0.7, 0.07, 0.02, 0xe0452f)
        trim.surface(0, 0.2)
      }
    } else if (kind === 5) {
      trim.surface(0, 0.75)
      trim.rod([0, 2.25, -L + 2.4], [0, 2.25, L - 0.1], 1.12, 0xcdd4d9, 18)
      trim.surface(0, 0.2)
      body.rod([0, 2.25, 0.2], [0, 2.25, 1.6], 1.135, 0xffffff, 18)
      for (const z of [-2.6, -0.9, 2.6, 4.4])
        trim.rod([0, 2.25, z], [0, 2.25, z + 0.07], 1.145, 0x7f8a92, 18)
      trim.box(0, 3.4, 1, 0.6, 0.06, 6, 0x59636b)
      for (const z of [-1, 2.4]) trim.rod([0, 3.35, z], [0, 3.55, z], 0.3, 0x89949c, 10)
      trim.surface(-0.35)
      trim.part(0, 2.25, L - 0.08, () => trim.box(0, 0, 0, 0.62, 0.62, 0.04, 0xe8712c), 0, 0, Math.PI / 4)
      trim.surface(0, 0.2)
    } else {
      // Ramp truck: tail at road level, crest at 74% of its length, then a clear drop onto the cab roof.
      const end = L,
        crest = -L + 11 * (1 - 0.74),
        W = 1.3,
        H = 3
      const slope = (z: number) => ((end - z) / (end - crest)) * H
      for (let i = 0; i < 9; i++) {
        const a = end - ((end - crest) * i) / 9,
          b = end - ((end - crest) * (i + 1)) / 9
        trim.surface(0, 0.3)
        trim.quad(
          [-W, slope(a), a],
          [W, slope(a), a],
          [W, slope(b), b],
          [-W, slope(b), b],
          i % 2 ? 0x59646d : 0x515c65,
        )
        trim.surface(-0.55)
        for (const s of [-1, 1]) {
          trim.quad(
            [s * W, slope(a) + 0.012, a],
            [s * (W - 0.2), slope(a) + 0.012, a],
            [s * (W - 0.2), slope(b) + 0.012, b],
            [s * W, slope(b) + 0.012, b],
            i % 2 ? 0xf2c230 : 0x23282d,
          )
          const m = (a + b) / 2
          trim.quad(
            [s * 0.05, slope(m) + 0.02, m + 0.3],
            [s * 0.62, slope(m) + 0.02, m + 0.3 + 0.42],
            [s * 0.62, slope(m) + 0.02, m + 0.55 + 0.42],
            [s * 0.05, slope(m) + 0.02, m + 0.55],
            0xfff3d0,
          )
        }
      }
      trim.surface(0, 0.2)
      for (const s of [-1, 1]) {
        trim.tri([s * W, 0.05, end], [s * W, 0.05, crest], [s * W, H, crest], 0xd9a52f)
        for (let i = 1; i < 6; i++) {
          const z = end - ((end - crest) * i) / 6
          trim.beam([s * (W + 0.03), 0.4, z], [s * (W + 0.03), slope(z), z], 0.05, 0x3a4249, 5)
        }
        trim.beam([s * (W + 0.03), 0.05, end], [s * (W + 0.03), H, crest], 0.075, 0x3a4249, 6)
        tail.box(s * 1.1, 0.35, end - 0.2, 0.2, 0.16, 0.5, red)
      }
      trim.quad([-W, 0.4, crest], [W, 0.4, crest], [W, H, crest], [-W, H, crest], 0x3a4249)
      lights.box(0, 2.62, cab, 1.3, 0.16, 0.26, amber)
    }
  } else if (kind === 6) {
    const L = 5.3
    body.bevel(0, 1.75, 0, 2.5, 2.6, L * 2, 0.16, 0xffffff)
    trim.box(0, 0.62, 0, 2.46, 0.4, L * 2 - 0.2, 0x252b31)
    for (const s of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        glass.surface(0.7, 1)
        glass.box(s * 1.252, 2.15, -4 + i * 1.36, 0.02, 0.92, 1.2, glassTone)
        glass.surface(0, 1)
      }
      trim.box(s * 1.258, 1.32, 0, 0.02, 0.28, L * 2 - 0.4, 0xf0ede2)
      lights.bevel(s * 0.9, 0.85, -L - 0.01, 0.42, 0.2, 0.06, 0.02, lamp)
      tail.box(s * 1.02, 1.2, L + 0.02, 0.18, 0.5, 0.04, red)
      lights.box(s * 1.02, 0.86, L + 0.02, 0.18, 0.14, 0.04, amber)
      trim.bevel(s * 1.38, 2.2, -L - 0.12, 0.16, 0.5, 0.1, 0.03, 0x20262b)
    }
    glass.box(0, 2.05, -L - 0.005, 2.24, 1.3, 0.03, glassTone)
    glass.box(0, 2.25, L + 0.005, 1.9, 0.8, 0.03, glassTone)
    lights.box(0, 2.86, -L - 0.02, 1.5, 0.2, 0.03, 0xffb84a)
    trim.bevel(0, 3.12, 1, 1.6, 0.24, 2.6, 0.08, 0xd9d9d0)
    trim.box(0, 0.95, L + 0.02, 0.5, 0.15, 0.03, 0xe0b23a)
    wheels(1.06, 0.46, [-3.4, 3], 0.3)
  } else if (kind === 8) {
    // Mega ramp: a braced scaffold the width of a lane and a half.
    const L = 17,
      W = 2.15,
      H = 6.4,
      h = (z: number) => ((L - z) / (2 * L)) * H
    for (let i = 0; i < 17; i++) {
      const a = L - i * 2,
        b = a - 2
      trim.surface(0, 0.25)
      trim.quad([-W, h(a), a], [W, h(a), a], [W, h(b), b], [-W, h(b), b], i % 2 ? 0x4c5862 : 0x566370)
      trim.surface(-0.8)
      for (const s of [-1, 1]) {
        trim.quad(
          [s * W, h(a) + 0.015, a],
          [s * (W - 0.3), h(a) + 0.015, a],
          [s * (W - 0.3), h(b) + 0.015, b],
          [s * W, h(b) + 0.015, b],
          i % 2 ? 0xff7a35 : 0xfff3d0,
        )
        const m = (a + b) / 2
        trim.quad(
          [s * 0.06, h(m) + 0.02, m - 0.4],
          [s * 1, h(m) + 0.02, m + 0.4],
          [s * 1, h(m) + 0.02, m + 0.9],
          [s * 0.06, h(m) + 0.02, m + 0.1],
          0x5fe0f0,
        )
      }
      trim.surface(0, 0.2)
      for (const s of [-1, 1]) {
        if (h(b) > 0.6) {
          trim.beam([s * W, 0, b], [s * W, h(b), b], 0.09, 0xe07a3a, 6)
          trim.beam([s * W, 0, b], [s * W, h(a), a], 0.05, 0xe9e2d2, 4)
        }
        trim.beam([s * W, h(a), a], [s * W, h(b), b], 0.11, 0xe07a3a, 6)
      }
    }
    for (let i = 0; i < 4; i++) {
      const y = 1.5 + i * 1.5
      trim.beam([-W, y, -L], [W, y, -L], 0.08, 0xe9e2d2, 5)
    }
  } else {
    bike(v, true)
    for (const z of [-0.72, 0.7]) wheelInto(trim, 0, 0.32, z, 0.32, 0.14, 1, 0x8f999f, 14, 6)
    const r = rider({ jacket: 0xe8b52a, pants: 0x24282e, helmet: 0x24282e, visor: 0xc23a2a })
    return join([v.merge(), r.geometry()])
  }
  return v.merge()
}
export function melon() {
  const b = new MeshBatch().surface(0, 0.35)
  const n = 12
  for (let j = 0; j < 7; j++)
    for (let i = 0; i < n; i++) {
      const p = (a: number, t: number): P => {
        const u = (t / 7) * Math.PI,
          k = (a / n) * Math.PI * 2
        return [Math.sin(u) * Math.cos(k) * 0.25, Math.cos(u) * 0.27, Math.sin(u) * Math.sin(k) * 0.25]
      }
      b.quad(p(i + 1, j), p(i, j), p(i, j + 1), p(i + 1, j + 1), i % 2 ? 0x1f5a2c : 0x6fa844)
    }
  return b.geometry()
}
export function quadcopter() {
  const b = new MeshBatch().surface(0, 0.4)
  b.bevel(0, 0, 0, 0.42, 0.2, 0.62, 0.06, 0xf0ede2)
  b.bevel(0, 0.12, 0.05, 0.3, 0.1, 0.36, 0.04, 0xe85c38)
  b.surface(0, 1)
  b.blob(0, -0.12, -0.24, 0.1, 0.1, 0.1, 0x16202a, 0x3a5668, 1, 0, 1, 1)
  b.surface(0, 0.3)
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      b.beam([x * 0.12, 0.02, z * 0.2], [x * 0.62, 0.06, z * 0.56], 0.04, 0x39434b, 6)
      b.rod([x * 0.62, -0.04, z * 0.56], [x * 0.62, 0.13, z * 0.56], 0.07, 0x20262b, 9)
      for (let i = 0; i < 16; i++) {
        const p = (j: number): P => [
          x * 0.62 + Math.cos((j / 16) * Math.PI * 2) * 0.36,
          0.09,
          z * 0.56 + Math.sin((j / 16) * Math.PI * 2) * 0.36,
        ]
        b.beam(p(i), p(i + 1), 0.018, 0x39434b, 4)
      }
      b.surface(-2)
      b.box(x * 0.62, -0.06, z * 0.56, 0.07, 0.05, 0.07, z < 0 ? 0x7dffb0 : 0xff4a3a)
      b.surface(0, 0.3)
    }
    b.beam([x * 0.2, -0.1, -0.22], [x * 0.24, -0.3, -0.26], 0.02, 0x39434b, 5)
    b.beam([x * 0.24, -0.3, -0.34], [x * 0.24, -0.3, 0.34], 0.02, 0x39434b, 5)
    b.beam([x * 0.2, -0.1, 0.22], [x * 0.24, -0.3, 0.26], 0.02, 0x39434b, 5)
  }
  return b.geometry()
}
export const propeller = () => {
  const b = new MeshBatch()
  for (const s of [-1, 1])
    b.quad(
      [0, 0.12, -0.03],
      [s * 0.33, 0.13, -0.02],
      [s * 0.33, 0.13, 0.02],
      [0, 0.12, 0.03],
      blend(0x39434b, 0xffffff, 0.2),
    )
  return b.geometry()
}
// A ducted fan on a short wing. The flying car unfolds one on each side.
export function fanWing(side: number) {
  const b = new MeshBatch().surface(0, 0.5)
  b.quad([0, 0.55, -0.55], [side * 0.55, 0.6, -0.42], [side * 0.55, 0.6, 0.5], [0, 0.55, 0.62], 0xd9dee0)
  b.quad([side * 0.55, 0.52, -0.42], [0, 0.47, -0.55], [0, 0.47, 0.62], [side * 0.55, 0.52, 0.5], 0x8f999f)
  b.lathe(
    [
      [0.5, 0.46],
      [0.56, 0.5],
      [0.57, 0.62],
      [0.52, 0.69],
      [0.46, 0.66],
      [0.45, 0.48],
      [0.5, 0.46],
    ],
    20,
    (i) => (i === 2 ? 0xe85a3a : 0xd9dee0),
    side * 1,
    0.04,
  )
  b.rod([side * 1, 0.5, 0.04], [side * 1, 0.66, 0.04], 0.09, 0x3a444d, 10)
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2
    b.beam(
      [side * 1, 0.5, 0.04],
      [side * 1 + Math.cos(a) * 0.47, 0.5, 0.04 + Math.sin(a) * 0.47],
      0.02,
      0x3a444d,
      4,
    )
  }
  return b.geometry()
}
export function fanBlades() {
  const b = new MeshBatch().surface(0, 0.3)
  for (let i = 0; i < 6; i++)
    b.part(
      0,
      0,
      0,
      () =>
        b.quad(
          [0.05, 0.02, -0.07],
          [0.43, 0.02, -0.06],
          [0.43, -0.03, 0.06],
          [0.05, -0.03, 0.07],
          0x46515a,
        ),
      0,
      (i * Math.PI) / 3,
    )
  return b.geometry()
}
