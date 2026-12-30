import { Drive, standard, type Car, type Session } from "./drive"
import { chapterCar, chapters } from "./story"
import { cars } from "./cars"
import { hash } from "./road"

export const modes = [
  { id: "normal", title: "正常模式", board: 1, desc: "自由驾驶，一路换景，别撞坏车" },
  { id: "rampage", title: "狂暴模式", board: 2, desc: "贴上去，把前面的车统统撞飞" },
  { id: "story", title: "剧情模式", board: 3, desc: "困到冒烟 / 满载西瓜 / 外卖大盗 / 夜航信号" },
  { id: "daily", title: "每日一程", board: 4, desc: "三公里，全站同一条路、同一辆车" },
] as const
export type Mode = (typeof modes)[number]["id"]
export const boards = ["最远一程", "狂暴得分", "剧情", "每日", "总里程"]
export const DAILY = 3000

export function dayKey(time = Date.now()) {
  // Leaderboard day and daily seed use China Standard Time.
  return Number(new Date(time + 8 * 3600_000).toISOString().slice(0, 10).replaceAll("-", ""))
}
export type Choice = { weather: Session["weather"]; clock: Session["clock"] }
export function entry(
  mode: Mode,
  chapter: number,
  car: Car,
  choice: Choice,
  seed: number,
  day = dayKey(),
): Session {
  const config: Session = { ...standard(), mode, chapter, day, car, seed, ...choice }
  if (mode === "rampage")
    return { ...config, smash: true, traffic: 1.45, ramps: 700, hour: 7 + hash(seed, 3) * 12 }
  if (mode === "story") {
    const c = chapters[chapter]
    return {
      ...config,
      car: { ...chapterCar(chapter), color: chapterCar(chapter).color },
      seed: 4100 + chapter,
      only: c.biome,
      clock: c.clock,
      weather: c.weather,
      traffic: c.traffic,
      ramps: c.ramps,
      distance: c.distance,
      limit: c.limit,
      exits: false,
    }
  }
  if (mode === "daily")
    return {
      ...config,
      car: cars[0],
      seed: Math.floor(hash(day, 11) * 1e9),
      distance: DAILY,
      weather: hash(day, 12) < 0.35 ? "rain" : "clear",
      clock: (["day", "dusk", "night"] as const)[Math.floor(hash(day, 13) * 3)],
      ramps: 800,
      exits: false,
    }
  return { ...config, hour: 7 + hash(seed, 3) * 12 }
}
export function begin(config: Session) {
  const d = new Drive(config)
  if (config.mode === "story") d.mission = chapters[config.chapter].make()
  return d
}
export function achieved(d: Drive) {
  if (d.config.mode === "story") return !!d.mission?.done
  if (d.config.mode === "daily") return d.result === "finish"
  return true
}
export const modeOf = (d: Drive) => modes.find((m) => m.id === d.config.mode) ?? modes[0]
// What each leaderboard ranks.
export const tally = (d: Drive) => (d.config.mode === "normal" ? Math.floor(d.trip) : d.score)
