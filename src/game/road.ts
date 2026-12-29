// Metres along the route are shared by geometry, driving and network snapshots.
export const LANES = [-4.4, 0, 4.4]
export const EDGE = 7.15
export const DISTANCE = 1600
export const RAMPS = [
  { s: 220, lane: 0 },
  { s: 555, lane: -4.4 },
  { s: 895, lane: 4.4 },
  { s: 1200, lane: 0 },
  { s: 1480, lane: -4.4 },
]
export const PLACES = [
  { start: 0, name: "朝汐湾", code: "01" },
  { start: 380, name: "南浦大桥", code: "02" },
  { start: 820, name: "东港货栈", code: "03" },
  { start: 1190, name: "天际大道", code: "04" },
]
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const damp = (a: number, b: number, k: number, dt: number) => mix(a, b, 1 - Math.exp(-k * dt))
export function rng(seed: number) {
  let x = seed >>> 0
  return () => {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0
    return x / 4294967296
  }
}
export function roadX(s: number) {
  return 20 * Math.sin(s / 111 - 1.65) + 12 * Math.sin(s / 65 + 1.35) + 27 * Math.sin(s / 181)
}
export function roadY(s: number) {
  return 1.25 * Math.sin(s / 54) + 1.5 * Math.sin(s / 109) + 6 * Math.exp(-(((s - 550) / 170) ** 2))
}
export function yaw(s: number) {
  return -Math.atan((roadX(s + 1) - roadX(s - 1)) / 2)
}
export function grade(s: number) {
  return Math.atan((roadY(s + 1) - roadY(s - 1)) / 2)
}
export function district(s: number) {
  let index = 0
  while (index + 1 < PLACES.length && s >= PLACES[index + 1].start) index++
  return PLACES[index]
}
