import { Drive, coupe, standard, type Controls, type Outcome } from "../game/drive"
import { cars, finishes } from "../game/events"
import { LANES } from "../game/road"

export const REJOIN_MS = 18000
export const COUNTDOWN = 3000
export const MAX_DRIVERS = 3
export const RACE_MS = 105000
export const flowNames = ["无车流", "轻车流", "繁忙"]
export type Rules = { rain: boolean; flow: number }
export type Outfit = { car: number; paint: number }
export type Ticket = { code: string; token: string }
export type Request =
  | ({ t: "create" } & Rules & Outfit)
  | ({ t: "join"; code: string } & Outfit)
  | ({ t: "match" } & Outfit)
  | ({ t: "resume" } & Ticket)
  | { t: "ready"; ready: boolean }
  | { t: "go" }
  | { t: "leave" }
  | ({ t: "input"; seq: number } & Controls)
export type Member = Outfit & {
  slot: number
  on: boolean
  ready: boolean
  result: Outcome | "left" | null
  s: number
  x: number
  y: number
  speed: number
  vx: number
  vy: number
  steer: number
  boost: number
  boosting: boolean
  damage: number
  brake: boolean
  throttle: number
  time: number
  hits: number
  jumps: number
  passes: number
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
}
export type Response =
  | { t: "pulse" }
  | { t: "welcome"; slot: number; ticket: Ticket; state: Snapshot }
  | { t: "frame"; state: Snapshot }
  | { t: "error"; message: string; fatal: boolean }

export const defaults = (): Rules => ({ rain: false, flow: 1 })
export function onlineDrive(seed: number, rules: Rules, driver: Outfit, slot: number) {
  const skin = cars[driver.car]
  // Fixed handling and no flight in online racing. Cosmetic choices never affect the grid.
  const car = { ...coupe, id: skin.id, name: skin.name, color: finishes[driver.paint].color || skin.color }
  const d = new Drive({
    ...standard(),
    mode: "online",
    car,
    seed,
    rain: rules.rain,
    traffic: [0, 0.62, 0.95][rules.flow],
  })
  d.x = LANES[[0, 2, 1][slot - 1]]
  return d
}
export function standings(players: Member[]) {
  const order = (p: Member) => (p.result === "finish" ? 0 : p.result === null ? 1 : 2)
  return [...players].sort(
    (a, b) =>
      order(a) - order(b) || (a.result === "finish" ? a.time - b.time : b.s - a.s) || a.slot - b.slot,
  )
}
