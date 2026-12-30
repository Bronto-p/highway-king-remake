import * as T from "three"
import { clamp, hash, mix, smooth, type Biome } from "../game/road"
import { blend, rgb } from "./mesh"
import type { Fall } from "./atmosphere"

export function wave(x: number, y: number, seed = 0) {
  const a = Math.floor(x),
    b = Math.floor(y),
    u = smooth(0, 1, x - a),
    v = smooth(0, 1, y - b),
    h = (i: number, j: number) => hash(a + i + seed * 131, b + j)
  return mix(mix(h(0, 0), h(1, 0), u), mix(h(0, 1), h(1, 1), u), v) * 2 - 1
}
const fractal = (s: number, x: number, size: number, seed: number) =>
  wave(s / size, x / size, seed) * 0.65 + wave((s / size) * 2.3, (x / size) * 2.3, seed + 7) * 0.35
export type Put = (
  name: string,
  s: number,
  x: number,
  options?: {
    scale?: number
    turn?: number
    tint?: number | T.Color
    y?: number
    free?: number
    tall?: number
  },
) => void
export type Site = { start: number; rand: () => number; put: Put; near: (s: number, x: number) => boolean }
export type Look = {
  lamps: number
  fall: Fall
  rail: "steel" | "wall"
  height: (s: number, x: number) => number
  tone: (s: number, x: number, n: number) => T.Color
  ridge: { color: number; height: number; rough: number; city?: boolean }
  dress: (site: Site) => void
}
const both = [-1, 1]
const tones = (a: number, b: number, c: number) => (s: number, x: number, n: number) =>
  Math.abs(x) < 13 ? blend(a, b, 0.25 + n * 0.5) : blend(blend(a, b, n), c, clamp(fractal(s, x, 46, 3)))
// Grass and flowers thin out with distance from the road.
function verge(p: Site, count: number, tuft: number[], flower: number[] = [], shrubs = 0) {
  const { rand } = p
  for (let i = 0; i < count; i++) {
    const side = rand() < 0.5 ? -1 : 1
    p.put("tuft", p.start + rand() * 100, side * (8.9 + rand() ** 2 * 16), {
      scale: 0.7 + rand() * 0.9,
      turn: rand() * 6,
      tint: tuft[Math.floor(rand() * tuft.length)],
    })
  }
  if (flower.length)
    for (let i = 0; i < count / 4; i++)
      p.put("flowers", p.start + rand() * 100, (rand() < 0.5 ? -1 : 1) * (9.4 + rand() ** 2 * 14), {
        scale: 0.9 + rand() * 0.8,
        turn: rand() * 6,
        tint: flower[Math.floor(rand() * flower.length)],
      })
  for (let i = 0; i < shrubs; i++)
    p.put("shrub", p.start + rand() * 100, (rand() < 0.5 ? -1 : 1) * (10.5 + rand() * 30), {
      scale: 0.8 + rand() * 1.1,
      turn: rand() * 6,
    })
}
// Fill a band with trees. Close ones use the detailed model.
function woods(
  p: Site,
  names: string[],
  count: number,
  from: number,
  to: number,
  scale = 1,
  sides = both,
  bias = 1.6,
) {
  const { rand } = p
  for (let i = 0; i < count; i++) {
    const x = sides[Math.floor(rand() * sides.length)] * (from + rand() ** bias * (to - from))
    const name = names[Math.floor(rand() * names.length)] + (Math.abs(x) > 27 ? "Far" : "")
    p.put(name, p.start + rand() * 100, x, {
      scale: scale * (0.75 + rand() * 0.55),
      turn: rand() * 6.3,
      tall: 2.6,
    })
  }
}
const every = (start: number, gap: number, f: (s: number, i: number) => void) => {
  for (let i = Math.ceil(start / gap); i * gap < start + 100; i++) f(i * gap, i + 6000) // patterns stay valid behind the start line
}

export const looks: Record<Biome, Look> = {
  wind: {
    lamps: 1,
    fall: "none",
    rail: "steel",
    height: (s, x) =>
      fractal(s, x, 90, 1) * 6 * smooth(26, 120, Math.abs(x)) + 1.5 * smooth(20, 60, Math.abs(x)),
    tone: (s, x, n) => {
      if (Math.abs(x) < 14) return blend(0x77a03e, 0x96b84e, n)
      const field = hash(
        Math.floor((Math.abs(x) + wave(s / 60, 0) * 5) / 19) + (x > 0 ? 50 : 0),
        Math.floor(s / 130),
      )
      const base = field < 0.3 ? 0xe9cc4b : field < 0.55 ? 0x86ac45 : field < 0.78 ? 0xc9b567 : 0x5f9445
      return blend(base, 0xffffff, n * 0.08)
    },
    ridge: { color: 0x6f9a68, height: 26, rough: 0.6 },
    dress(p) {
      verge(p, 120, [0x9cc04c, 0xbdd062, 0x86ab42], [0xffd84a, 0xffffff, 0xff7a5c], 4)
      every(p.start, 5, (s) => both.forEach((k) => p.put("fence", s, k * 14.5, { free: 1 })))
      every(p.start, 74, (s, i) => {
        const x = (i % 2 ? 1 : -1) * (42 + hash(i, 1) * 34)
        p.put("turbine", s, x, { tall: 40 })
        p.put("turbine", s + 30, -x * 1.9, { scale: 0.92, tall: 40 })
      })
      every(p.start, 210, (s, i) => p.put("barn", s + 34, (i % 2 ? 1 : -1) * 34, { turn: 0.3 }))
      for (let i = 0; i < 9; i++)
        p.put("bale", p.start + p.rand() * 100, (p.rand() < 0.5 ? -1 : 1) * (18 + p.rand() * 50), {
          turn: p.rand() * 3,
        })
      woods(p, ["leafy0", "leafy1", "leafy2"], 7, 24, 110, 0.95)
    },
  },
  sakura: {
    lamps: 1,
    fall: "petal",
    rail: "steel",
    height: (s, x) => smooth(24, 110, Math.abs(x)) * (7 + fractal(s, x, 70, 2) * 9),
    tone: (s, x, n) => {
      const petals = clamp(fractal(s, x, 11, 9) * 1.4 - 0.05) * (Math.abs(x) < 40 ? 0.75 : 0.3)
      return blend(blend(0x6f9f45, 0x9dbf5b, n), 0xf6b9c9, petals)
    },
    ridge: { color: 0x7d9a86, height: 52, rough: 0.8 },
    dress(p) {
      verge(p, 100, [0x9cc04c, 0xb5cd62], [0xffc4d4, 0xffffff, 0xffe37a], 3)
      every(p.start, 12.5, (s, i) =>
        both.forEach((k) =>
          p.put("sakura" + (i % 3), s + hash(i, k) * 3, k * (13.4 + hash(i, k + 2) * 1.6), {
            scale: 1.02 + hash(i, k + 5) * 0.3,
            turn: i,
            tall: 3,
          }),
        ),
      )
      woods(p, ["sakura0", "sakura1", "sakura2"], 16, 21, 90, 1.05)
      woods(p, ["leafy0", "leafy2"], 5, 40, 120, 1.1)
      every(p.start, 66, (s, i) =>
        p.put("house", s, (i % 2 ? 1 : -1) * (36 + hash(i, 4) * 26), { turn: hash(i, 6) * 2 }),
      )
    },
  },
  industry: {
    lamps: 1,
    fall: "none",
    rail: "steel",
    height: () => -0.12,
    tone: (s, x, n) =>
      blend(blend(0x8b8d88, 0x9c9b92, n), 0x6f7b52, clamp(fractal(s, x, 24, 4) * 1.5 - 0.2) * 0.7),
    ridge: { color: 0x6b7683, height: 40, rough: 1.4, city: true },
    dress(p) {
      verge(p, 40, [0x9b9c62, 0xaaa86e], [], 3)
      every(p.start, 50, (s, i) =>
        both.forEach((k) => {
          const pick = hash(i, k + 3)
          if (pick < 0.56)
            p.put("factory" + (i % 2), s + 25, k * (26 + hash(i, k) * 5), { turn: 0, tall: 8 })
          else if (pick < 0.7) {
            p.put("tank", s + 14, k * 22, {})
            p.put("tank", s + 26, k * 24, { scale: 0.85 })
          } else if (pick < 0.86) p.put("containers", s + 24, k * 22, { turn: Math.PI / 2 })
          else p.put("crane", s + 24, k * 30, { tall: 26 })
        }),
      )
      every(p.start, 74, (s, i) =>
        p.put("chimney", s, (i % 2 ? 1 : -1) * (48 + hash(i, 2) * 14), { tall: 34 }),
      )
      every(p.start, 21, (s, i) =>
        p.put("pipes", s, 15.5 * (Math.floor(i / 9) % 2 ? 1 : -1), { turn: Math.PI / 2 }),
      )
      woods(p, ["leafy1"], 3, 12, 20, 0.7)
    },
  },
  airport: {
    lamps: 1,
    fall: "none",
    rail: "steel",
    height: (_, x) => -0.1 - 0.4 * smooth(12, 24, Math.abs(x)),
    tone: (_, x, n) => {
      if (x < -52 && x > -92) return blend(0x4a4f54, 0x565b60, n)
      if (x > 30 && x < 150) return blend(0x9b9f9f, 0xacafac, n)
      return blend(0x84a552, 0xa4bb68, n)
    },
    ridge: { color: 0x7f97a5, height: 24, rough: 0.7 },
    dress(p) {
      verge(p, 90, [0xa4c05c, 0xb9ca70], [0xffffff, 0xffe37a], 2)
      every(p.start, 5, (s) => both.forEach((k) => p.put("wire", s, k * 15, { free: 1 })))
      every(p.start, 25, (s) => [-53.5, -90.5].forEach((x) => p.put("marker", s, x, { scale: 1.2 })))
      every(p.start, 300, (s) => {
        p.put("terminal", s + 90, 66, { turn: Math.PI, tall: 14 })
        p.put("control", s + 170, 48, { tall: 30 })
        p.put("hangar", s + 230, 62, { turn: -Math.PI / 2 })
      })
      every(p.start, 75, (s, i) => {
        if (i % 4 < 2) p.put("plane", s + 6, 108, { turn: -Math.PI / 2 - 0.2, tall: 10 })
        if (i % 4 === 3) p.put("plane", s, 36, { turn: Math.PI / 2 + 0.3, scale: 0.8, tall: 10 })
        if (i % 3 === 0) p.put("plane", s, -72, { turn: 0, tall: 10 })
      })
      woods(p, ["leafy0", "leafy2"], 5, 100, 190, 1.2, [-1])
    },
  },
  twin: {
    lamps: 1,
    fall: "none",
    rail: "steel",
    height: (s, x) => {
      if (x < 0 && x > -34) return -0.06
      const a = x < 0 ? -x - 34 : x - 12
      return smooth(4, 90, a) * (15 + fractal(s, x, 80, 5) * 15)
    },
    tone: tones(0x5f9440, 0x88b14e, 0x3f7a42),
    ridge: { color: 0x5f8f74, height: 66, rough: 1 },
    dress(p) {
      verge(p, 90, [0x8fb84a, 0xaac85a], [0xffffff, 0xffd84a], 6)
      every(p.start, 6, (s, i) =>
        p.put("shrub", s, -10.1, { scale: 0.75 + hash(i) * 0.25, turn: i, free: 1 }),
      )
      woods(p, ["leafy0", "leafy1", "leafy2"], 13, 14, 110, 1.05, [1])
      woods(p, ["leafy0", "leafy1", "leafy2"], 11, 38, 130, 1.1, [-1])
      woods(p, ["pine0", "pine1"], 8, 50, 140, 1)
      every(p.start, 100, (s) => p.put("pylon", s, 46, { tall: 24 }))
      every(p.start, 130, (s, i) => p.put("house", s, 30 + hash(i) * 14, { turn: hash(i, 3) * 3 }))
    },
  },
  causeway: {
    lamps: 1,
    fall: "none",
    rail: "wall",
    height: (_, x) => -0.1 - 26 * smooth(8.6, 26, Math.abs(x)),
    tone: (_, x, n) => (Math.abs(x) < 9 ? rgb(0xb2ada0) : blend(0x6c706c, 0x969588, n)),
    ridge: { color: 0x5f8f94, height: 30, rough: 1.5 },
    dress(p) {
      every(p.start, 8, (s, i) =>
        both.forEach((k) => p.put("seawall", s, k * 13.4, { turn: i, y: -7.4, tall: -1 })),
      )
      every(p.start, 170, (s, i) =>
        p.put("islet", s, (i % 2 ? 1 : -1) * (70 + hash(i, 5) * 80), { y: -7.5, turn: i, tall: -1 }),
      )
      every(p.start, 390, (s, i) => p.put("lighthouse", s + 40, (i % 2 ? -1 : 1) * 40, { y: -7, tall: -1 }))
      every(p.start, 62, (s, i) =>
        p.put("sailboat", s, (hash(i, 1) < 0.5 ? 1 : -1) * (30 + hash(i, 2) * 110), {
          y: -7.2,
          turn: hash(i, 3) * 6,
          scale: 0.9 + hash(i, 6) * 0.6,
          tall: -1,
        }),
      )
    },
  },
  maple: {
    lamps: 1,
    fall: "leaf",
    rail: "steel",
    height: (s, x) => smooth(16, 150, Math.abs(x)) * (46 + fractal(s, x, 60, 6) * 26),
    tone: (s, x, n) => {
      const leaves = clamp(fractal(s, x, 9, 8) * 1.8)
      return blend(blend(0x6f8a3c, 0x9aa147, n), leaves > 0.55 ? 0xd9762c : 0xe0a63c, leaves * 0.75)
    },
    ridge: { color: 0xa7603c, height: 105, rough: 1.2 },
    dress(p) {
      verge(p, 90, [0xc9a94a, 0xd98a3a, 0xa8b04c], [0xffb13c], 5)
      every(p.start, 16.5, (s, i) =>
        both.forEach((k) =>
          p.put(
            "maple" + ((i + (k > 0 ? 1 : 0)) % 3),
            s + hash(i, k) * 5,
            k * (13.6 + hash(i, k + 2) * 4),
            { scale: 1 + hash(i, k + 5) * 0.35, turn: i, tall: 3 },
          ),
        ),
      )
      woods(p, ["maple0", "maple1", "maple2"], 34, 20, 130, 1.1, both, 1.2)
      for (let i = 0; i < 6; i++)
        p.put("rock" + (i % 3), p.start + p.rand() * 100, (i % 2 ? 1 : -1) * (12 + p.rand() * 30), {
          scale: 0.7 + p.rand() * 1.2,
          turn: i,
        })
    },
  },
  redwood: {
    lamps: 0.35,
    fall: "none",
    rail: "steel",
    height: (s, x) =>
      smooth(12, 100, Math.abs(x)) * (13 + fractal(s, x, 40, 7) * 9) + 0.3 * smooth(9, 14, Math.abs(x)),
    tone: tones(0x4d6a35, 0x748747, 0x6b5a3c),
    ridge: { color: 0x4d7461, height: 85, rough: 1 },
    dress(p) {
      verge(p, 90, [0x7fa24a, 0x93b257, 0x688c44], [], 16)
      every(p.start, 14, (s, i) =>
        both.forEach(
          (k) =>
            hash(i, k + 9) < 0.8 &&
            p.put("redwood" + (i % 2), s + hash(i, k) * 6, k * (14.5 + hash(i, k + 2) * 6), {
              scale: 0.8 + hash(i, k + 5) * 0.35,
              turn: i,
              tall: 5,
            }),
        ),
      )
      woods(p, ["redwood0", "redwood1"], 20, 23, 100, 0.95, both, 1.2)
      woods(p, ["pine0", "leafy2"], 10, 12, 50, 0.6)
      for (let i = 0; i < 7; i++)
        p.put("rock" + (i % 3), p.start + p.rand() * 100, (i % 2 ? 1 : -1) * (11 + p.rand() * 26), {
          scale: 0.6 + p.rand(),
          turn: i,
          tint: 0xa9b496,
        })
    },
  },
  city: {
    lamps: 1,
    fall: "none",
    rail: "steel",
    height: () => -0.1,
    tone: (_, x, n) => (Math.abs(x) < 16 ? blend(0xaaa79e, 0xb9b5a9, n) : blend(0x757a7d, 0x868a8a, n)),
    ridge: { color: 0x71839a, height: 90, rough: 2.4, city: true },
    dress(p) {
      every(p.start, 12.5, (s, i) =>
        both.forEach((k) =>
          p.put("leafy" + (i % 3), s + 6, k * 11.4, { scale: 0.55 + hash(i, k) * 0.12, turn: i, tall: 2 }),
        ),
      )
      every(p.start, 25, (s, i) =>
        both.forEach((k) => {
          if (hash(i, k + 7) < 0.36) p.put("shop" + (i % 3), s + 12, k * 22, { scale: 1, tall: 6 })
          else
            p.put("tower" + Math.floor(hash(i, k) * 4), s + 12, k * (24.5 + hash(i, k + 1) * 3), {
              tall: 20,
            })
          p.put("tower" + Math.floor(hash(i, k + 4) * 4), s + 6, k * (50 + hash(i, k + 2) * 16), {
            turn: Math.PI / 2,
            scale: 1.1 + hash(i, k + 8) * 0.4,
            tall: 20,
          })
        }),
      )
      every(p.start, 90, (s, i) =>
        p.put("billboard", s + 3, (i % 2 ? 1 : -1) * 14.8, { turn: Math.PI / 2, scale: 0.72, tall: 8 }),
      )
    },
  },
  snow: {
    lamps: 0.7,
    fall: "snow",
    rail: "steel",
    height: (s, x) =>
      x > 0
        ? smooth(11, 95, x) * (52 + fractal(s, x, 50, 11) * 24)
        : -smooth(12, 60, -x) * 19 +
          smooth(120, 260, -x) * 75 +
          fractal(s, x, 26, 12) * 2 * smooth(14, 40, -x),
    tone: (s, x, n) =>
      blend(
        blend(0xdfe8f1, 0xffffff, n),
        0x8a94a2,
        clamp(fractal(s, x, 22, 13) * 1.6 - 0.35) * smooth(16, 40, Math.abs(x)) * 0.85,
      ),
    ridge: { color: 0xa9bdd2, height: 170, rough: 1.9 },
    dress(p) {
      verge(p, 34, [0xc9d3c0, 0xe6ecec], [], 0)
      woods(p, ["snowpine0", "snowpine1"], 26, 13, 90, 1, [1], 1.3)
      woods(p, ["snowpine0", "snowpine1"], 14, 13, 60, 0.95, [-1], 1.4)
      for (let i = 0; i < 9; i++)
        p.put(
          "rock" + (i % 3),
          p.start + p.rand() * 100,
          (p.rand() < 0.7 ? 1 : -1) * (11 + p.rand() * 40),
          { scale: 0.8 + p.rand() * 1.6, turn: i, tint: 0xe3edf7 },
        )
      every(p.start, 25, (s) => p.put("arrowboard", s, 9.6, { turn: 0 }))
      every(p.start, 240, (s) => p.put("house", s, 19, { turn: 0.4, tint: 0xf2f5fa }))
    },
  },
  desert: {
    lamps: 0,
    fall: "none",
    rail: "steel",
    height: (s, x) =>
      fractal(s, x, 60, 14) * 5 * smooth(14, 70, Math.abs(x)) + 2 * smooth(30, 90, Math.abs(x)),
    tone: tones(0xcb8a55, 0xe0a868, 0xb56a42),
    ridge: { color: 0xb87a55, height: 62, rough: 1.7 },
    dress(p) {
      verge(p, 60, [0xc7a35a, 0xd9b873, 0xa99a55], [], 0)
      for (let i = 0; i < 12; i++)
        p.put("cactus", p.start + p.rand() * 100, (i % 2 ? 1 : -1) * (12 + p.rand() * 60), {
          scale: 0.7 + p.rand() * 0.8,
          turn: p.rand() * 6,
        })
      for (let i = 0; i < 16; i++)
        p.put("rock" + (i % 3), p.start + p.rand() * 100, (i % 2 ? 1 : -1) * (11 + p.rand() * 60), {
          scale: 0.6 + p.rand() * 1.8,
          turn: i,
          tint: 0xe59a68,
        })
      for (let i = 0; i < 9; i++)
        p.put("shrub", p.start + p.rand() * 100, (i % 2 ? 1 : -1) * (10.5 + p.rand() * 30), {
          scale: 0.7 + p.rand() * 0.5,
          turn: i,
          tint: 0xe8d28a,
        })
      every(p.start, 130, (s, i) =>
        p.put("mesa", s, (i % 2 ? 1 : -1) * (105 + hash(i, 1) * 60), {
          scale: 0.8 + hash(i, 2) * 0.9,
          turn: i,
          tall: 20,
        }),
      )
      every(p.start, 100, (s) => p.put("pylon", s, -27, { tall: 24 }))
    },
  },
}
