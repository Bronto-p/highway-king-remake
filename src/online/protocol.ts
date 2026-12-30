import { cars, finishes } from "../game/cars"
import {
  Drive,
  neutral,
  standard,
  type Command,
  type Controls,
  type Gear,
  type Knock,
  type Outcome,
} from "../game/drive"
import { LANES } from "../game/road"

export const REJOIN_MS = 18000
export const COUNTDOWN = 3000
export const MAX_DRIVERS = 3
export const RACE = 3000
export const RACE_MS = 200_000
export const CRUISE_MS = 480_000
export const flowNames = ["无车", "稀疏", "正常", "拥挤"]
export const weatherNames = ["晴天", "下雨", "随机"]
export const clockNames = ["自动", "白天", "黄昏", "夜晚"]
export const emotes = ["😀", "😎", "😭", "😡", "👍", "🙏"]
export type Rules = {
  smash: boolean
  race: boolean // first over the line, or a free drive together
  car: number // -1 lets everyone choose
  flow: number
  cap: number // km/h
  ramps: number // metres between ramp trucks
  weather: number
  clock: number
  open: boolean
}
export type Outfit = { car: number; paint: number }
export type Ticket = { code: string; token: string }
export type Request =
  | ({ t: "create"; rules: Rules } & Outfit)
  | ({ t: "join"; code: string } & Outfit)
  | ({ t: "match" } & Outfit)
  | ({ t: "resume" } & Ticket)
  | { t: "ready"; ready: boolean }
  | { t: "go" }
  | { t: "leave" }
  | { t: "cmd"; c: Command }
  | { t: "emote"; e: number }
  | ({ t: "input"; seq: number } & Controls)
export type Member = Outfit & {
  slot: number
  on: boolean
  ready: boolean
  result: Outcome | "left" | null
  s: number
  x: number
  y: number
  theta: number
  speed: number
  vx: number
  vy: number
  steer: number
  pitch: number
  throttle: number
  brake: boolean
  gear: Gear
  facing: number
  flying: boolean
  beam: boolean
  hazard: boolean
  blink: number
  flash: number
  kick: number // signed by side
  energy: number
  damage: number
  time: number
  trip: number
  score: number
  hits: number
  jumps: number
  smashes: number
  combo: number
  passes: number
  close: number
  emote: [number, number] // sequence, index
}
export type Snapshot = {
  code: string
  rules: Rules
  seed: number
  host: number
  quick: boolean
  stage: "lobby" | "countdown" | "racing" | "results"
  left: number
  players: Member[]
  knocks: [string, Knock][]
}
export type Response =
  | { t: "pulse" }
  | { t: "welcome"; slot: number; ticket: Ticket; state: Snapshot }
  | { t: "frame"; state: Snapshot }
  | { t: "error"; message: string; fatal: boolean }

export const defaults = (): Rules => ({
  smash: false,
  race: true,
  car: -1,
  flow: 2,
  cap: 300,
  ramps: 1000,
  weather: 0,
  clock: 0,
  open: false,
})
const whole = (n: unknown, min: number, max: number) =>
  typeof n === "number" && Number.isInteger(n) && n >= min && n <= max
export function legalRules(r: unknown): r is Rules {
  const x = r as Rules
  return (
    !!x &&
    typeof x === "object" &&
    [x.smash, x.race, x.open].every((b) => typeof b === "boolean") &&
    whole(x.car, -1, 3) &&
    whole(x.flow, 0, 3) &&
    whole(x.cap, 60, 500) &&
    whole(x.ramps, 200, 2000) &&
    whole(x.weather, 0, 2) &&
    whole(x.clock, 0, 3)
  )
}
export const legalControls = (m: Controls) =>
  Number.isFinite(m.turn) &&
  Math.abs(m.turn) <= 1 &&
  [m.gas, m.brake, m.fly, m.front, m.rear].every((b) => typeof b === "boolean")
export const copyControls = (m: Controls): Controls => ({
  ...neutral(),
  gas: m.gas,
  brake: m.brake,
  turn: m.turn,
  fly: m.fly,
  front: m.front,
  rear: m.rear,
})

export function onlineDrive(seed: number, rules: Rules, driver: Outfit, slot: number) {
  const base = cars[driver.car]
  const d = new Drive({
    ...standard(),
    mode: "online",
    car: { ...base, color: finishes[driver.paint].color || base.color },
    seed,
    smash: rules.smash,
    distance: rules.race ? RACE : Infinity,
    traffic: [0, 0.6, 1, 1.5][rules.flow],
    cap: rules.cap,
    ramps: rules.ramps,
    exits: false,
    weather: (["clear", "rain", "auto"] as const)[rules.weather],
    clock: (["auto", "day", "dusk", "night"] as const)[rules.clock],
    hour: 8 + (seed % 9),
  })
  d.x = LANES[[0, 2, 1][slot - 1]]
  return d
}
export function standings(players: Member[], rules: Rules) {
  const order = (p: Member) =>
    p.result === "finish" ? 0 : p.result === "left" ? 3 : p.result === "wreck" ? 2 : 1
  return [...players].sort((a, b) => {
    if (rules.smash && !rules.race) return b.score - a.score || a.slot - b.slot
    if (!rules.race) return b.trip - a.trip || a.slot - b.slot
    return order(a) - order(b) || (a.result === "finish" ? a.time - b.time : b.s - a.s) || a.slot - b.slot
  })
}
