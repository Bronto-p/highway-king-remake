// Metres along the route are shared by geometry, driving and network snapshots.
export const LANES = [-4.4, 0, 4.4]
export const EDGE = 7.15
export const LAMP_GAP = 40
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt))
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
export function rng(seed: number) {
  let x = seed >>> 0
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0
    // The low bits of an LCG are weak, so mix them before use.
    let t = x ^ (x >>> 15)
    t = Math.imul(t, 0x2c1b3c6d)
    t ^= t >>> 12
    return (t >>> 0) / 4294967296
  }
}
export function hash(a: number, b = 0) {
  let h = Math.imul(a | 0, 0x45d9f3b) ^ Math.imul((b | 0) + 0x9e37, 0x119de1f3)
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b)
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
// Long, readable highway curves. light.ts repeats roadX in GLSL so lamps follow the road.
export function roadX(s: number) {
  return 34 * Math.sin(s / 268) + 13 * Math.sin(s / 119 + 1.3) + 62 * Math.sin(s / 640)
}
export function roadY(s: number) {
  return 3.4 * Math.sin(s / 178) + 1.5 * Math.sin(s / 87 + 0.6)
}
export function yaw(s: number) {
  return -Math.atan((roadX(s + 1) - roadX(s - 1)) / 2)
}
export function grade(s: number) {
  return Math.atan((roadY(s + 1) - roadY(s - 1)) / 2)
}

// Every stretch is a different landscape. An exit near its end lets the driver choose the next one.
export const SEGMENT = 1800
export const EXIT = {
  open: 1050, // the extra lane starts to appear
  gore: 1260, // the lane separates from the highway
  length: 175,
  lane: 8.9,
}
export type Biome =
  | "wind"
  | "sakura"
  | "industry"
  | "airport"
  | "twin"
  | "causeway"
  | "maple"
  | "redwood"
  | "city"
  | "snow"
  | "desert"
export const biomes: { id: Biome; name: string; en: string }[] = [
  { id: "wind", name: "风车原野", en: "WINDMILL PLAINS" },
  { id: "sakura", name: "樱落长街", en: "SAKURA DRIVE" },
  { id: "industry", name: "旧钢厂环线", en: "STEELWORKS RING" },
  { id: "airport", name: "云港机场路", en: "AIRPORT ROAD" },
  { id: "twin", name: "对向快速路", en: "TWIN EXPRESSWAY" },
  { id: "causeway", name: "跨海长堤", en: "SEA CAUSEWAY" },
  { id: "maple", name: "枫火山谷", en: "MAPLE VALLEY" },
  { id: "redwood", name: "红杉林道", en: "REDWOOD PASS" },
  { id: "city", name: "不夜新城", en: "NEON CITY" },
  { id: "snow", name: "雪岭公路", en: "SNOW RIDGE" },
  { id: "desert", name: "赤岩戈壁", en: "RED ROCK DESERT" },
]
export const biomeIndex = (id: Biome) => biomes.findIndex((b) => b.id === id)
export const segmentOf = (s: number) => Math.floor(s / SEGMENT)
export const localS = (s: number) => s - segmentOf(s) * SEGMENT

export class Route {
  private readonly chosen = new Map<number, number>()
  constructor(
    readonly seed: number,
    private readonly fixed?: Biome,
    private readonly first?: Biome,
  ) {}
  // Neighbouring stretches never repeat, and a full lap of the list visits every landscape.
  at(segment: number): number {
    if (this.fixed) return biomeIndex(this.fixed)
    const chosen = this.chosen.get(segment)
    if (chosen !== undefined) return chosen
    if (segment === 0 && this.first) return biomeIndex(this.first)
    const n = biomes.length
    const lap = Math.floor(segment / n)
    const step = [1, 2, 3, 4, 5, 6, 7, 9, 10][Math.floor(hash(this.seed, 77) * 9)]
    let index = (Math.floor(hash(this.seed, 5) * n) + (segment - lap * n) * step + lap * 3) % n
    index = (index + n) % n
    const before =
      this.chosen.get(segment - 1) ?? (segment === 1 && this.first ? biomeIndex(this.first) : -1)
    return index === before ? (index + 1) % n : index
  }
  exitOf(segment: number): number {
    if (this.fixed) return biomeIndex(this.fixed)
    const next = this.at(segment + 1),
      here = this.at(segment)
    let pick = Math.floor(hash(this.seed ^ 0x51ab, segment) * biomes.length)
    while (pick === next || pick === here) pick = (pick + 1) % biomes.length
    return pick
  }
  take(segment: number) {
    this.chosen.set(segment + 1, this.exitOf(segment))
    return segment + 1
  }
  biome(s: number) {
    return biomes[this.at(segmentOf(s))]
  }
}
// Horizontal centre of the slip road, measured from the highway centre.
export function exitOffset(t: number) {
  return EXIT.lane + (t > 0 ? 0.00205 * t * t : 0)
}
export function exitOpen(s: number, exits: boolean) {
  if (!exits) return 0
  const l = localS(s)
  return l < EXIT.open || l > EXIT.gore ? 0 : smooth(EXIT.open, EXIT.open + 70, l)
}
