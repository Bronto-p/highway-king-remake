import { cars, finishes } from "./cars"
import { achieved, dayKey, modeOf, tally } from "./modes"
import type { Drive } from "./drive"
import { clamp } from "./road"

export type Prefs = {
  wheel: boolean
  cabin: boolean
  audio: boolean
  light: boolean // shadows and the full light rig
  lefty: boolean
  fps: boolean
  latch: boolean
  tips: boolean
  music: number
  weather: number
  clock: number
  turn: number // 0 follows the screen, 1 forces a landscape picture
}
export const weathers = ["auto", "clear", "rain"] as const
export const clocks = ["auto", "day", "dusk", "night"] as const
export type Progress = {
  v: 1
  metres: number
  story: number
  best: number[]
  day: number
  daily: number
  car: number
  paint: number
  prefs: Prefs
  changed: number
}
export const storageKey = "new_king_v1"
export const initial = (): Progress => ({
  v: 1,
  metres: 0,
  story: 0,
  best: [0, 0, 0, 0, 0],
  day: 0,
  daily: 0,
  car: 0,
  paint: 0,
  prefs: {
    wheel: true,
    cabin: true,
    audio: true,
    light: true,
    lefty: false,
    fps: false,
    latch: false,
    tips: true,
    music: 50,
    weather: 0,
    clock: 0,
    turn: 0,
  },
  changed: 0,
})
export const scoreCap = 16_777_215
export function parseProgress(value: string | undefined) {
  if (!value) return null
  try {
    const raw = JSON.parse(value)
    if (raw?.v !== 1 || !Array.isArray(raw.best)) return null
    const int = (x: unknown, limit = scoreCap) =>
      typeof x === "number" && Number.isSafeInteger(x) ? clamp(x, 0, limit) : 0
    const state = initial()
    state.metres = int(raw.metres, 1e10)
    state.story = int(raw.story, 15)
    state.best = state.best.map((_, i) => int(raw.best[i]))
    state.day = int(raw.day, 99991231)
    state.daily = int(raw.daily)
    state.changed = int(raw.changed, Date.now() + 300000)
    state.car = int(raw.car, cars.length - 1)
    state.paint = int(raw.paint, finishes.length - 1)
    if (cars[state.car].requirement > state.metres) state.car = 0
    if (finishes[state.paint].requirement > state.metres) state.paint = 0
    const prefs = state.prefs as Record<string, boolean | number>
    for (const k of Object.keys(prefs)) {
      const value = raw.prefs?.[k]
      if (typeof value !== typeof prefs[k]) continue
      if (typeof value === "boolean") prefs[k] = value
      else prefs[k] = int(value, k === "music" ? 100 : k === "weather" ? 2 : k === "turn" ? 1 : 3)
    }
    return state
  } catch {
    return null
  }
}
export function combine(a: Progress, b: Progress): Progress {
  const recent = b.changed > a.changed ? b : a
  return {
    ...recent,
    prefs: { ...recent.prefs },
    metres: Math.max(a.metres, b.metres),
    story: a.story | b.story,
    best: a.best.map((value, i) => Math.max(value, b.best[i])),
    day: Math.max(a.day, b.day),
    daily: a.day === b.day ? Math.max(a.daily, b.daily) : a.day > b.day ? a.daily : b.daily,
  }
}
export function picked(p: Progress, i = p.car, paint = p.paint) {
  return { ...cars[i], color: finishes[paint].color || cars[i].color }
}
export function encode(p: Progress) {
  const value = JSON.stringify(p)
  if (new TextEncoder().encode(value).byteLength > 1024) throw Error("存档超过云端单键容量")
  return value
}
export interface LocalStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}
export class Profile {
  data = initial()
  localAvailable = true
  private settled = new WeakSet<Drive>()
  constructor(private disk?: LocalStore) {
    try {
      this.disk ??= window.localStorage
      this.data = parseProgress(this.disk.getItem(storageKey) ?? undefined) ?? initial()
    } catch {
      this.localAvailable = false
    }
  }
  private write() {
    try {
      const existing = parseProgress(this.disk?.getItem(storageKey) ?? undefined)
      if (existing) this.data = combine(this.data, existing)
      this.disk?.setItem(storageKey, encode(this.data))
      this.localAvailable = !!this.disk
    } catch {
      this.localAvailable = false
    }
  }
  merge(other: Progress) {
    this.data = combine(this.data, other)
    this.write()
  }
  saveChoices() {
    this.data.changed = Date.now()
    this.write()
  }
  finish(d: Drive) {
    if (!d.result || this.settled.has(d)) return null
    this.settled.add(d)
    const p = this.data,
      previous = p.metres,
      board = modeOf(d).board,
      ok = achieved(d)
    const mileage = Math.floor(d.trip)
    p.metres = Math.min(1e10, p.metres + mileage)
    const score = Math.min(scoreCap, tally(d))
    const best = ok && score > p.best[board - 1]
    if (best) p.best[board - 1] = score
    if (ok && d.config.mode === "story") p.story |= 1 << d.config.chapter
    if (ok && d.config.mode === "daily" && d.config.day >= p.day) {
      p.daily = d.config.day === p.day ? Math.max(p.daily, score) : score
      p.day = d.config.day
    }
    this.write()
    return {
      score,
      mileage,
      ok,
      best,
      board,
      unlock: cars.filter((c) => c.requirement > previous && c.requirement <= p.metres).map((c) => c.name),
    }
  }
  bestFor(board: number) {
    if (board === 5) return Math.min(scoreCap, this.data.metres)
    return board === 4
      ? this.data.day === dayKey()
        ? this.data.daily
        : 0
      : (this.data.best[board - 1] ?? 0)
  }
}
export type Award = NonNullable<ReturnType<Profile["finish"]>>
