import { clamp, damp, DISTANCE, EDGE, LANES, RAMPS, rng } from "./road"

import type { Mode } from "./events"

export const STEP = 1 / 120
export const coupe = {
  id: "aurora",
  name: "逐浪 GT",
  color: 0xff4609,
  top: 61,
  power: 11.6,
  grip: 1,
  armor: 1,
}
export type Car = typeof coupe
export type Controls = { gas: boolean; brake: boolean; turn: number; boost: boolean }
export const neutral = (): Controls => ({ gas: false, brake: false, turn: 0, boost: false })
export type Traffic = {
  id: number
  x: number
  s: number
  speed: number
  kind: number
  lane: number
  touched: boolean
  hit: boolean
  passed: boolean
  tossed: number
}
export type Outcome = "finish" | "wreck" | "timeout"
export type DriveEvent =
  Outcome | "smash" | "lift" | "impact" | "jump" | "land" | "pass" | "close" | "boost"
export type Session = {
  mode: Mode | "online"
  chapter: number
  day: number
  limit: number
  seed: number
  rain: boolean
  car: Car
  distance: number
  traffic: number
}
export const standard = (): Session => ({
  mode: "sprint",
  chapter: 0,
  day: 0,
  limit: 0,
  seed: 7862,
  rain: false,
  car: coupe,
  distance: DISTANCE,
  traffic: 1,
})

export class Drive {
  s = 0
  x = 0
  y = 0
  speed = 0
  vx = 0
  vy = 0
  steer = 0
  throttle = 0
  damage = 0
  invulnerable = 0
  boost = 65
  boosting = false
  elapsed = 0
  jumps = 0
  passes = 0
  closeCalls = 0
  impacts = 0
  maxSpeed = 0
  airborne = 0
  smashes = 0
  flying = false
  result: Outcome | null = null
  readonly traffic: Traffic[] = []
  readonly events: DriveEvent[] = []
  private readonly rand: () => number
  private readonly order: Traffic[] = []
  private readonly leader: (Traffic | undefined)[] = []
  private next = 0
  private ramp = 0
  private boostLocked = false
  private idle = true
  constructor(readonly config: Session) {
    if (config.mode === "surge") this.boost = 100
    this.rand = rng(config.seed)
    for (let id = 0; id < (config.traffic > 0 ? 18 : 0); id++) {
      const v = {
        id,
        lane: 0,
        s: 0,
        x: 0,
        speed: 0,
        kind: 0,
        touched: false,
        hit: false,
        passed: false,
        tossed: 0,
      }
      this.place(v)
      this.traffic.push(v)
      this.order.push(v)
    }
  }
  get score() {
    return Math.max(
      0,
      Math.round(
        this.s +
          this.passes * 60 +
          this.closeCalls * 150 +
          this.jumps * 175 +
          this.smashes * 350 +
          (this.result === "finish" && this.config.mode !== "cruise"
            ? Math.max(0, 3500 - this.elapsed * 55) + (100 - this.damage) * 7
            : 0),
      ),
    )
  }
  private place(v: Traffic, recycled = false) {
    // Replacements must start outside both the visible road and the traffic queue.
    let frontier = this.s + 14
    if (recycled) {
      frontier = this.s + 445
      for (const other of this.traffic) frontier = Math.max(frontier, other.s)
    }
    this.next = Math.max(frontier, this.next) + (30 + this.rand() * 34) / this.config.traffic
    v.s = this.next
    v.lane = Math.floor(this.rand() * 3)
    if (v.id === 0 && this.s === 0) v.lane = 2
    v.x = LANES[v.lane]
    v.speed = this.config.mode === "online" ? 16 + v.lane * 2 : 14 + this.rand() * 11
    v.kind = Math.floor(this.rand() * 6)
    v.touched = v.hit = v.passed = false
    v.tossed = 0
  }
  endCruise() {
    if (this.result || this.config.mode !== "cruise" || this.s < 1) return
    this.result = "finish"
    this.events.push("finish")
  }
  resetPosition() {
    this.x = this.vx = this.vy = this.y = this.steer = this.speed = 0
    this.flying = false
    this.invulnerable = 2.5
  }
  private impact(direction: number, barrier: boolean) {
    if (this.invulnerable > 0) return
    this.impacts++
    this.damage = Math.min(100, this.damage + Math.ceil((barrier ? 9 : 20) / this.config.car.armor))
    this.vx = direction * (barrier ? 3 : 5)
    this.speed *= barrier ? 0.79 : 0.54
    this.invulnerable = 1.4
    this.boosting = false
    this.events.push("impact")
  }
  step(input: Controls, dt = STEP) {
    if (this.result) return
    const online = this.config.mode === "online"
    if (!online && this.idle && !input.gas && !input.boost) return
    this.idle = false
    this.elapsed += dt
    if (this.config.limit && this.elapsed > this.config.limit + 1e-8) {
      this.result = "timeout"
      this.events.push("timeout")
      return
    }
    const { car, rain, distance } = this.config
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    if (!input.boost || this.boost >= 20) this.boostLocked = false
    if (this.boost <= 0) this.boostLocked = true
    const burn = input.boost && !this.boostLocked && !input.brake && this.boost > 0
    if (burn && !this.boosting) this.events.push("boost")
    this.boosting = burn
    const surge = this.config.mode === "surge"
    const lift = car.id === "jet" && !surge && !online && burn && this.speed > 16.66
    if (lift && !this.flying) this.events.push("lift")
    this.flying = lift
    this.boost = clamp(this.boost + (burn ? (surge ? -18 : -29) : surge ? 8 : 2.35) * dt, 0, 100)
    this.throttle = damp(this.throttle, (input.gas || burn) && !input.brake ? 1 : 0, 17, dt)
    const drag = 1.15 + 0.001 * this.speed ** 2
    const acceleration = this.throttle * car.power * (1 - (0.54 * this.speed) / car.top)
    const stop = input.brake ? (rain ? 15.5 : 20) : 0
    this.speed = clamp(this.speed + (acceleration + (burn ? 15 : 0) - drag - stop) * dt, 0, car.top * 1.24)
    if (!burn && this.speed > car.top) this.speed = Math.max(car.top, this.speed - 7 * dt)
    this.maxSpeed = Math.max(this.maxSpeed, this.speed)
    this.steer = damp(this.steer, clamp(input.turn, -1, 1), 14, dt)
    const grip = car.grip * (rain ? 0.76 : 1)
    const lateral = this.steer * (7 + this.speed * 0.075) * clamp(this.speed / 7)
    this.vx = damp(this.vx, lateral, (this.y > 0 ? 2 : 9) * grip, dt)
    this.x += this.vx * dt
    if (Math.abs(this.x) > EDGE - 0.98) {
      this.x = Math.sign(this.x) * (EDGE - 0.98)
      if (this.speed > 6) this.impact(-Math.sign(this.x), true)
    }
    this.s = Math.min(distance, this.s + this.speed * dt)
    const baseRamp = RAMPS[this.ramp % RAMPS.length]
    const ramp = { s: baseRamp.s + Math.floor(this.ramp / RAMPS.length) * DISTANCE, lane: baseRamp.lane }
    if (
      !lift &&
      this.s >= ramp.s - 7 &&
      this.s < ramp.s &&
      Math.abs(this.x - ramp.lane) < 1.65 &&
      this.vy === 0
    ) {
      this.y = Math.max(0, (this.s - ramp.s + 7) * 0.14)
    } else {
      if (this.s >= ramp.s) {
        this.ramp++
        if (!lift && this.y <= 1.05 && Math.abs(this.x - ramp.lane) < 1.65 && this.speed > 13) {
          this.vy = 4 + 0.095 * this.speed
          this.y = 1
          this.jumps++
          this.events.push("jump")
        }
      }
      if (lift) {
        this.airborne += dt
        this.vy = damp(this.vy, clamp((3.35 - this.y) * 4, -3, 5), 10, dt)
        this.y = Math.max(0, this.y + this.vy * dt)
      } else if (this.y > 0 || this.vy > 0) {
        this.airborne += dt
        this.vy = Math.max(!online && car.id === "jet" ? -4 : -18, this.vy - 16 * dt)
        this.y = Math.max(0, this.y + this.vy * dt)
        if (this.y === 0) {
          if (this.vy < -5) this.events.push("land")
          this.vy = 0
        }
      }
    }
    // Visit leaders first. A stopped player is also a leader to following traffic.
    this.leader.fill(undefined)
    this.order.sort((a, b) => b.s - a.s)
    for (const v of this.order) {
      if (!online && (v.s < this.s - 35 || v.tossed > 1.7)) {
        this.place(v, true)
        continue
      }
      if (v.tossed > 0) {
        v.tossed += dt
        v.s += dt * v.speed
        continue
      }
      const ahead = this.leader[v.lane]
      const side = Math.abs(v.x - this.x)
      const contact = v.kind === 5 ? 5.35 : 4.4
      let next = v.s + dt * v.speed
      if (ahead) next = Math.min(next, ahead.s - 10)
      if (!online && this.s - v.s >= contact && side < 1.98 && this.y < 1.55) {
        next = Math.min(next, this.s - contact - 1)
      }
      v.s = Math.max(v.s, next)
      this.leader[v.lane] = v
      const gap = v.s - this.s
      if (!v.hit && Math.abs(gap) < contact && side < 1.93 && this.y < 1.55) {
        // Protection prevents damage only. Contact is never a clean pass.
        v.touched = true
        if (surge && burn && this.speed > 10) {
          v.hit = true
          v.tossed = dt
          this.smashes++
          this.boost = Math.min(100, this.boost + 24)
          this.events.push("smash")
          continue
        }
        if (this.invulnerable > 0) continue
        v.hit = true
        const hitSide = this.x < v.x ? -1 : 1
        this.impact(hitSide, false)
        if (!online) v.x = clamp(v.x - hitSide * 1.75, -6.1, 6.1)
      }
      if (!v.passed && gap < -contact) {
        v.passed = true
        if (!v.touched) {
          this.passes++
          const close = side < 2.8
          if (close) this.closeCalls++
          this.boost = Math.min(100, this.boost + (close ? 22 : 6))
          this.events.push(close ? "close" : "pass")
        }
      }
    }
    if (this.damage >= 100) this.result = "wreck"
    else if (this.s >= distance) this.result = "finish"
    if (this.result) this.events.push(this.result)
  }
}
