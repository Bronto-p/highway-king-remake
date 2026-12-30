import {
  clamp,
  damp,
  EDGE,
  EXIT,
  exitOffset,
  exitOpen,
  hash,
  LANES,
  localS,
  rng,
  Route,
  SEGMENT,
  segmentOf,
  smooth,
  type Biome,
} from "./road"
import { cars, type Car } from "./cars"
import type { Mode } from "./modes"
import type { Mission } from "./story"

export type { Car } from "./cars"
export const STEP = 1 / 120
export type Gear = "P" | "R" | "N" | "D"
export type Controls = {
  gas: boolean
  brake: boolean
  turn: number
  fly: boolean
  front: boolean // lift the front wheel
  rear: boolean // lift the rear wheel
}
export const neutral = (): Controls => ({
  gas: false,
  brake: false,
  turn: 0,
  fly: false,
  front: false,
  rear: false,
})
export type Command =
  | "P"
  | "R"
  | "N"
  | "D"
  | "uturn"
  | "spin"
  | "kick"
  | "horn"
  | "flash"
  | "beam"
  | "hazard"
  | "left"
  | "right"
  | "reset"
export const commands: Command[] = [
  "P",
  "R",
  "N",
  "D",
  "uturn",
  "spin",
  "kick",
  "horn",
  "flash",
  "beam",
  "hazard",
  "left",
  "right",
  "reset",
]

// width, length, roof height, mass, relative frequency
export const kinds = [
  { name: "sedan", w: 1.8, l: 4.4, h: 1.5, m: 1, freq: 5 },
  { name: "hatch", w: 1.74, l: 3.8, h: 1.55, m: 0.9, freq: 4 },
  { name: "suv", w: 1.94, l: 4.6, h: 1.8, m: 1.4, freq: 3 },
  { name: "van", w: 2, l: 5.2, h: 2.2, m: 1.8, freq: 2 },
  { name: "box", w: 2.3, l: 7, h: 3.3, m: 4, freq: 2.2 },
  { name: "tanker", w: 2.45, l: 10.4, h: 3.5, m: 8, freq: 0.9 },
  { name: "bus", w: 2.5, l: 10.6, h: 3.2, m: 7, freq: 0.7 },
  { name: "ramp", w: 2.6, l: 11, h: 3, m: 7, freq: 0 },
  { name: "super", w: 4.3, l: 34, h: 6.4, m: 999, freq: 0 },
  { name: "rider", w: 0.8, l: 2.1, h: 1.6, m: 0.3, freq: 0 },
]
export const RAMP = 7,
  SUPER = 8,
  RIDER = 9
// The slope of a ramp runs from the tail to this fraction of its length.
export const rampReach = (kind: number) => (kind === SUPER ? 1 : 0.74)
const totalFreq = kinds.reduce((n, k) => n + k.freq, 0)
function pickKind(r: number) {
  let x = r * totalFreq
  for (let i = 0; i < kinds.length; i++) if ((x -= kinds[i].freq) < 0) return i
  return 0
}
export type Traffic = {
  id: number
  image: number
  kind: number
  tone: number
  x: number
  s: number
  lane: number
  speed: number
  cruise: number
  brake: boolean
  blink: number
  wait: number
  stun: number
  touched: boolean
  passed: boolean
  hit: number // seconds since launched, 0 while still driving
  dir: number
  power: number
}
export type Knock = { t: number; dir: number; power: number }
export type Outcome = "finish" | "wreck" | "timeout"
export type DriveEvent =
  | Outcome
  | "smash"
  | "impact"
  | "scrape"
  | "jump"
  | "land"
  | "bounce"
  | "pass"
  | "close"
  | "lift"
  | "exit"
  | "enter"
  | "uturn"
  | "spin"
  | "kick"
  | "hitkick"
  | "horn"
  | "gear"
  | "refuse"
  | "fall"
  | "pickup"
  | "alert"
  | "melon"
  | "ring"
  | "wake"
export type Session = {
  mode: Mode | "online"
  chapter: number
  day: number
  limit: number
  seed: number
  car: Car
  distance: number
  traffic: number
  smash: boolean // rampage rules
  cap: number // km/h, 0 for none
  ramps: number // metres between ramp trucks
  exits: boolean
  weather: "auto" | "clear" | "rain"
  clock: "auto" | "day" | "dusk" | "night"
  hour: number
  biome?: Biome
  only?: Biome
}
export const standard = (): Session => ({
  mode: "normal",
  chapter: 0,
  day: 0,
  limit: 0,
  seed: 7862,
  car: cars[0],
  distance: Infinity,
  traffic: 1,
  smash: false,
  cap: 0,
  ramps: 1000,
  exits: true,
  weather: "auto",
  clock: "auto",
  hour: 9,
})
// One full day takes ten minutes. Weather fronts drift over the route on the same clock.
export function skyAt(config: Session, elapsed: number) {
  const hour =
    config.clock === "day"
      ? 11
      : config.clock === "dusk"
        ? 18.4
        : config.clock === "night"
          ? 22
          : (config.hour + elapsed * 0.04) % 24
  let wet = 0
  if (config.weather === "rain") wet = 1
  else if (config.weather === "auto") {
    const block = 95,
      n = Math.floor(elapsed / block)
    const level = (i: number) => (i > 0 && hash(config.seed ^ 0x3c1, i) < 0.3 ? 1 : 0)
    wet = level(n) + (level(n + 1) - level(n)) * smooth(0.72, 1, elapsed / block - n)
  }
  return { hour, wet }
}

const blankKnock = 2.6
const PERIOD = 1500
export class Drive {
  s = 0
  x = 0
  y = 0
  theta = 0 // yaw relative to the road, 0 faces forward and PI faces back
  speed = 0 // along the vehicle, negative in reverse
  vx = 0
  vy = 0
  steer = 0
  throttle = 0
  braking = false
  gear: Gear = "D"
  facing = 1
  trick: { kind: "uturn" | "spin"; t: number; from: number; v: number; dir: number } | null = null
  pitch = 0 // motorcycle balance, positive with the front wheel up
  kicking = 0
  kickSide = 1
  energy = 100
  flying = false
  beam = false
  flash = 0
  hazard = false
  blink = 0
  horn = 0
  damage = 0
  invulnerable = 0
  elapsed = 0
  trip = 0
  jumps = 0
  passes = 0
  closeCalls = 0
  impacts = 0
  smashes = 0
  combo = 0
  comboTime = 0
  bestCombo = 0
  bonus = 0
  exits = 0
  maxSpeed = 0
  airborne = 0
  wheelie = 0
  wet = 0
  hour = 9
  branch = false
  offset = 0
  started = false
  autopilot = false
  result: Outcome | null = null
  mission?: Mission
  readonly route: Route
  readonly traffic: Traffic[] = []
  readonly events: DriveEvent[] = []
  // Shared by every driver in one online room.
  knocks: Map<string, Knock> = new Map()
  private readonly rand: () => number
  private nextRamp: number
  private skyClock = 0
  private readonly order: Traffic[] = []
  constructor(readonly config: Session) {
    this.rand = rng(config.seed)
    this.route = new Route(config.seed, config.only, config.biome)
    this.nextRamp = config.ramps * (0.35 + this.rand() * 0.3)
    this.syncSky()
    if (this.online) this.scripted()
    else {
      const count = Math.round(24 * config.traffic)
      for (let id = 0; id < count; id++) {
        const v = this.blank(id)
        this.traffic.push(v)
        this.place(v, 22 + (id / count) * 440, true)
      }
    }
    for (const v of this.traffic) this.order.push(v)
  }
  get online() {
    return this.config.mode === "online"
  }
  get score() {
    return Math.max(
      0,
      Math.round(
        this.trip * 0.5 +
          this.passes * 20 +
          this.closeCalls * 80 +
          this.jumps * 150 +
          this.exits * 100 +
          this.wheelie * 4 +
          this.bonus +
          (this.result === "finish" && Number.isFinite(this.config.distance)
            ? Math.max(0, 6000 - this.elapsed * 30) + (100 - this.damage) * 10
            : 0),
      ),
    )
  }
  get top() {
    const top = this.config.car.top * (this.config.smash ? 1.2 : 1)
    return this.config.cap ? Math.min(top, this.config.cap / 3.6) : top
  }
  private blank(id: number): Traffic {
    return {
      id,
      image: 0,
      kind: 0,
      tone: 0,
      x: 0,
      s: 0,
      lane: 0,
      speed: 0,
      cruise: 0,
      brake: false,
      blink: 0,
      wait: 0,
      stun: 0,
      touched: false,
      passed: false,
      hit: 0,
      dir: 0,
      power: 1,
    }
  }
  private syncSky() {
    const sky = skyAt(this.config, this.elapsed)
    this.wet = sky.wet
    this.hour = sky.hour
  }
  // ---- Traffic -----------------------------------------------------------
  private scripted() {
    // Online traffic is a pure function of the race clock, so nobody has to transmit it.
    const perLane = Math.round(15 * this.config.traffic)
    for (let lane = 0; lane < 3; lane++) {
      for (let i = 0; i < perLane; i++) {
        const v = this.blank(this.traffic.length)
        v.lane = lane
        v.x = LANES[lane]
        v.kind = pickKind(this.rand())
        v.tone = Math.floor(this.rand() * 12)
        v.cruise = v.speed = [23, 19, 15.5][lane]
        v.wait = 45 + ((i + 0.15 + this.rand() * 0.5) * PERIOD) / perLane
        this.traffic.push(v)
      }
    }
    for (let i = 0; i < (this.config.ramps ? Math.round(PERIOD / this.config.ramps) : 0); i++) {
      const v = this.blank(this.traffic.length)
      v.kind = RAMP
      v.lane = 2
      v.x = LANES[2]
      v.cruise = v.speed = 15.5
      v.wait = 260 + i * this.config.ramps
      this.traffic.push(v)
      // Clear its lane instead of letting the scripted queue overlap it.
      for (const o of this.traffic)
        if (
          o !== v &&
          o.lane === 2 &&
          Math.abs(((o.wait - v.wait + PERIOD * 1.5) % PERIOD) - PERIOD / 2) < 17
        )
          o.wait = -9999
    }
    for (let i = this.traffic.length; i--;) if (this.traffic[i].wait === -9999) this.traffic.splice(i, 1)
    this.runScript()
  }
  runScript() {
    for (const v of this.traffic) {
      const base = v.wait + v.cruise * this.elapsed
      const image = Math.round((this.s + 260 - base) / PERIOD)
      if (image !== v.image) {
        v.image = image
        v.touched = v.passed = false
        v.stun = 0
      }
      v.s = base + image * PERIOD
      const knock = this.knocks.get(v.id + ":" + v.image)
      v.hit = knock ? Math.max(0.001, this.elapsed - knock.t) : 0
      if (knock) {
        v.dir = knock.dir
        v.power = knock.power
        v.s += v.hit * 6 * knock.power
      }
    }
  }
  private place(v: Traffic, at: number, start = false) {
    v.kind = pickKind(this.rand())
    v.tone = Math.floor(this.rand() * 12)
    v.lane = Math.floor(this.rand() * 3)
    if (start && at < 60) v.lane = v.id % 2 ? 0 : 2
    v.s = at
    for (let tries = 0; tries < 24; tries++) {
      const clash = this.traffic.find(
        (o) =>
          o !== v &&
          o.lane === v.lane &&
          Math.abs(o.s - v.s) < (kinds[o.kind].l + kinds[v.kind].l) / 2 + 13,
      )
      if (!clash) break
      if (tries % 3 === 2) v.s += at < this.s ? -16 : 16
      v.lane = (v.lane + 1) % 3
    }
    v.x = LANES[v.lane]
    v.cruise = [25, 21, 17][v.lane] + this.rand() * 5 - (v.kind >= 4 ? 3 : 0)
    v.speed = v.cruise
    v.touched = v.passed = v.brake = false
    v.hit = v.stun = v.blink = 0
    v.wait = 1 + this.rand() * 4
  }
  spawn(kind: number, s: number, lane: number, speed: number) {
    const v = this.blank(1000 + this.traffic.length + Math.floor(this.elapsed * 100))
    v.kind = kind
    v.s = s
    v.lane = lane
    v.x = LANES[lane]
    v.speed = v.cruise = speed
    v.tone = Math.floor(this.rand() * 12)
    this.traffic.push(v)
    this.order.push(v)
    return v
  }
  private despawn(v: Traffic) {
    this.traffic.splice(this.traffic.indexOf(v), 1)
    this.order.splice(this.order.indexOf(v), 1)
  }
  private free(v: Traffic, lane: number) {
    const half = kinds[v.kind].l / 2
    for (const o of this.traffic) {
      if (o === v || o.hit || Math.abs(o.x - LANES[lane]) > 2.6) continue
      const gap = o.s - v.s,
        room = half + kinds[o.kind].l / 2
      if (
        gap > -room - 7 - Math.max(0, o.speed - v.speed) * 1.6 &&
        gap < room + 9 + Math.max(0, v.speed - o.speed) * 2
      )
        return false
    }
    const gap = this.s - v.s,
      room = half + this.config.car.length / 2
    return !(Math.abs(this.x - LANES[lane]) < 2.7 && gap > -room - 12 && gap < room + 9)
  }
  private stepTraffic(dt: number) {
    if (this.online) {
      this.runScript()
      return
    }
    const player = this.config.car
    this.order.sort((a, b) => b.s - a.s)
    const slow = Math.abs(this.speed) < 17 || this.facing < 0
    for (let i = 0; i < this.order.length; i++) {
      const v = this.order[i]
      const gone = v.hit > blankKnock || v.s < this.s - 210 || v.s > this.s + 520
      if (gone) {
        if (v.kind >= RAMP) {
          if (v.kind !== RIDER) {
            this.despawn(v)
            i--
          }
          continue
        }
        const behind = slow && this.facing > 0 && this.rand() < 0.45
        this.place(v, behind ? this.s - 175 - this.rand() * 25 : this.s + 400 + this.rand() * 95)
        if (behind) {
          v.cruise = v.speed = 23 + this.rand() * 6
          // Do not feed fast cars into a queue that is waiting behind the player.
          if (Math.abs(v.x - this.x) < 2.6 && Math.abs(this.speed) < 10) v.s = this.s - 1000
        }
        continue
      }
      if (v.hit) {
        v.hit += dt
        v.s += v.speed * dt * Math.max(0, 1 - v.hit * 0.5)
        continue
      }
      if (v.kind === RIDER) continue // moved by the story
      const half = kinds[v.kind].l / 2
      let gap = 260,
        lead = 40
      for (let j = i - 1; j >= 0; j--) {
        const o = this.order[j]
        if (o.hit || Math.abs(o.x - v.x) > (kinds[o.kind].w + kinds[v.kind].w) / 2 + 0.25) continue
        gap = o.s - v.s - half - kinds[o.kind].l / 2
        lead = o.speed
        break
      }
      const ahead = this.s - v.s
      if (
        !this.branch &&
        ahead > 0 &&
        this.y < 1.4 &&
        Math.abs(this.x - v.x) < (player.width + kinds[v.kind].w) / 2 + 0.2
      ) {
        const g = ahead - half - player.length / 2
        if (g < gap) {
          gap = g
          lead = this.speed * Math.cos(this.theta)
        }
      }
      if (v.kind === SUPER) continue
      const want = v.stun > 0 ? 0 : v.cruise
      const desired = 3 + Math.max(0, v.speed * 1.15 + (v.speed * (v.speed - lead)) / 9)
      let a = 2.4 * (1 - (want ? (v.speed / want) ** 4 : 3)) - 2.4 * (desired / Math.max(0.6, gap)) ** 2
      a = clamp(a, -9, 2.4)
      v.brake = a < -0.9
      v.speed = Math.max(0, v.speed + a * dt)
      v.s += v.speed * dt
      if (v.stun > 0) v.stun -= dt
      // Look for a way past slower vehicles, signalling first.
      v.wait -= dt
      const target = LANES[v.lane]
      if (Math.abs(v.x - target) > 0.04) v.x += clamp((target - v.x) * 2, -1.7, 1.7) * dt
      else if (v.blink && v.wait > 0) v.blink = 0
      if (v.wait <= 0) {
        v.wait = 0.8 + this.rand() * 1.4
        if (v.blink) {
          const lane = v.lane + v.blink
          if (this.free(v, lane)) {
            v.lane = lane
            v.wait = 3 + this.rand() * 5
          } else v.blink = 0
        } else if (v.kind !== RAMP && gap < 42 && lead < v.cruise - 2 && v.stun <= 0) {
          const options = [v.lane - 1, v.lane + 1].filter((l) => l >= 0 && l < 3 && this.free(v, l))
          if (options.length) {
            v.blink = options[0] - v.lane
            v.wait = 0.9
          }
        }
      }
    }
    // Car-carrier ramps roll in at a fixed spacing. The flying car also meets static mega ramps.
    if (this.config.ramps && this.trip > this.nextRamp && this.facing > 0) {
      this.nextRamp = this.trip + this.config.ramps * (0.85 + this.rand() * 0.3)
      const mega = player.fly && this.rand() < 0.4
      const local = localS(this.s + 360)
      if (mega && local > 120 && local < EXIT.open - 120) this.spawn(SUPER, this.s + 380, 2, 0)
      else {
        const v = this.spawn(RAMP, this.s + 300, Math.floor(this.rand() * 3), 13)
        for (
          let i = 0;
          i < 12 && this.traffic.some((o) => o !== v && o.lane === v.lane && Math.abs(o.s - v.s) < 22);
          i++
        )
          v.s += 9
      }
    }
  }
  // ---- Commands ----------------------------------------------------------
  command(c: Command) {
    if (this.result) return
    const v = Math.abs(this.speed)
    switch (c) {
      case "P":
      case "R":
      case "N":
      case "D":
        if (c === this.gear) return
        if ((c === "P" && v > 1.2) || (c === "R" && this.speed > 2.2) || (c === "D" && this.speed < -2.2)) {
          this.events.push("refuse")
          return
        }
        this.gear = c
        this.events.push("gear")
        return
      case "uturn":
        if (!this.canTurn) return
        this.trick = {
          kind: "uturn",
          t: 0,
          from: this.theta,
          v: this.speed,
          dir: this.x * this.facing > 0 ? -1 : 1,
        }
        this.started = true
        this.events.push("uturn")
        return
      case "spin":
        if (!this.canSpin) return
        this.trick = { kind: "spin", t: 0, from: this.theta, v: this.speed, dir: this.steer < 0 ? -1 : 1 }
        this.bonus += 50
        this.events.push("spin")
        return
      case "kick":
        if (this.config.car.kind !== "moto" || this.kicking > 0) return
        this.kick()
        return
      case "horn":
        this.horn = 0.45
        this.events.push("horn")
        this.warn()
        return
      case "flash":
        this.flash = 0.62
        this.warn()
        return
      case "beam":
        this.beam = !this.beam
        return
      case "hazard":
        this.hazard = !this.hazard
        return
      case "left":
        this.blink = this.blink === -1 ? 0 : -1
        return
      case "right":
        this.blink = this.blink === 1 ? 0 : 1
        return
      case "reset":
        this.resetPosition()
        return
    }
  }
  get canTurn() {
    return (
      !this.trick &&
      !this.branch &&
      this.y < 0.1 &&
      Math.abs(this.speed) < 13 &&
      !this.result &&
      !this.autopilot
    )
  }
  get canSpin() {
    return !this.trick && !this.branch && this.speed > 9 && !this.result && !this.autopilot
  }
  // A horn or a flash asks the vehicle ahead to move over.
  private warn() {
    this.mission?.noise?.()
    if (this.online) return
    for (const v of this.traffic) {
      const gap = (v.s - this.s) * this.facing
      if (gap < 0 || gap > 52 || Math.abs(v.x - this.x) > 2.3 || v.kind >= RAMP || v.hit) continue
      const options = [v.lane + 1, v.lane - 1].filter((l) => l >= 0 && l < 3 && this.free(v, l))
      if (options.length) {
        v.blink = options[0] - v.lane
        v.wait = Math.min(v.wait, 0.35)
      } else v.cruise = Math.min(34, v.cruise + 4)
    }
  }
  private kick() {
    this.kicking = 0.5
    let best: Traffic | undefined,
      near = 9
    for (const v of this.traffic) {
      if (v.hit) continue
      const ds = Math.abs(v.s - this.s) - kinds[v.kind].l / 2,
        dx = Math.abs(v.x - this.x) - kinds[v.kind].w / 2
      if (ds < 1.6 && dx < 1.9 && dx < near) {
        near = dx
        best = v
      }
    }
    this.kickSide = best ? Math.sign(best.x - this.x) || 1 : this.steer < 0 ? -1 : 1
    this.events.push("kick")
    if (!best) return
    if (best.kind === RIDER) {
      this.knock(best, this.kickSide, 0.8)
      this.events.push("hitkick")
    } else if (this.config.smash) {
      this.knock(best, this.kickSide, 1)
      this.addSmash()
    }
  }
  private knock(v: Traffic, dir: number, power: number) {
    v.hit = 0.001
    v.dir = dir
    v.power = power
    if (this.online) this.knocks.set(v.id + ":" + v.image, { t: this.elapsed, dir, power })
  }
  private addSmash() {
    this.combo = this.comboTime > 0 ? this.combo + 1 : 1
    this.comboTime = 4
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.smashes++
    this.bonus += 100 * Math.min(this.combo, 10)
    this.events.push("smash")
  }
  endTrip() {
    if (this.result || this.trip < 1) return
    this.result = "finish"
    this.events.push("finish")
  }
  resetPosition() {
    this.x = this.branch ? exitOffset(this.offset) : 0
    this.vx = this.vy = this.y = this.steer = this.speed = this.pitch = 0
    this.trick = null
    this.theta = 0
    this.facing = 1
    this.gear = "D"
    this.flying = false
    this.invulnerable = 2.5
    if (this.online) return
    this.s -= 8
    for (const v of this.traffic)
      if (Math.abs(v.s - this.s) < 24 && v.kind !== RIDER) this.place(v, this.s + 420 + this.rand() * 70)
  }
  private hurt(amount: number) {
    if (this.config.smash || this.config.mode === "story") return // stories have their own stakes
    this.damage = Math.min(100, this.damage + clamp(Math.round(amount / this.config.car.armor), 1, 45))
  }
  // ---- Simulation --------------------------------------------------------
  step(raw: Controls, dt = STEP) {
    if (this.result) return
    const { car, distance } = this.config
    let input = raw
    this.mission?.input?.(raw, dt)
    if (this.autopilot)
      input = {
        ...neutral(),
        gas: this.speed < 23,
        brake: this.speed > 26,
        turn: clamp((LANES[1] - this.x) * 0.35 - this.theta * 1.5, -1, 1),
      }
    if (input.gas || Math.abs(this.speed) > 0.5) this.started = true
    if (this.started || this.online) this.elapsed += dt
    if ((this.skyClock -= dt) <= 0) {
      this.skyClock = 0.1
      this.syncSky()
    }
    if (this.config.limit && this.elapsed > this.config.limit) {
      this.result = "timeout"
      this.events.push("timeout")
      return
    }
    this.invulnerable = Math.max(0, this.invulnerable - dt)
    this.comboTime = Math.max(0, this.comboTime - dt)
    if (!this.comboTime) this.combo = 0
    this.flash = Math.max(0, this.flash - dt)
    this.horn = Math.max(0, this.horn - dt)
    this.kicking = Math.max(0, this.kicking - dt)
    this.braking = input.brake || this.gear === "P"
    const snow = this.route.biome(this.s).id === "snow"
    const slick = clamp(this.wet + (snow ? 0.5 : 0))
    const grip = car.grip * (1 - 0.28 * slick * (car.id === "rally" ? 0.2 : 1))
    const ground = this.y <= 0.02

    // Longitudinal
    const drive = this.gear === "D" ? 1 : this.gear === "R" ? -1 : 0
    this.throttle = damp(this.throttle, input.gas && !input.brake ? 1 : 0, 12, dt)
    const top = drive < 0 ? 9 : this.top
    const pace = Math.abs(this.speed) / top
    const boost = this.config.smash ? 1.45 : 1
    let a = 0
    if (drive && pace < 1)
      a =
        drive *
        this.throttle *
        car.power *
        boost *
        Math.pow(1 - pace, 0.62) *
        (1 + 0.5 * smooth(6, 0, Math.abs(this.speed)))
    const roll = (0.32 + 0.0011 * this.speed ** 2) * (ground ? 1 : 0.4)
    const stopping = this.braking && ground ? car.brake * Math.min(1, 0.6 + grip * 0.4) : 0
    const resist = (roll + stopping + (pace > 1 ? 6 : 0)) * dt
    this.speed += a * dt
    if (!(drive && this.throttle > 0.02 && !this.braking) || pace > 1)
      this.speed = Math.sign(this.speed) * Math.max(0, Math.abs(this.speed) - resist)
    // Hills are gentle, but a stationary car must not roll.
    this.maxSpeed = Math.max(this.maxSpeed, this.speed)

    // Heading. The road frame bends for the driver, so steering is a deviation from it.
    this.steer = damp(this.steer, clamp(input.turn, -1, 1), 11, dt)
    const speed = Math.abs(this.speed)
    const base = this.facing > 0 ? 0 : Math.PI
    let along: number, across: number
    if (this.trick) {
      const k = this.trick,
        length = k.kind === "uturn" ? 1.15 : 0.95
      k.t += dt
      const u = clamp(k.t / length),
        ease = u * u * (3 - 2 * u)
      this.theta = k.from + k.dir * ease * (k.kind === "uturn" ? Math.PI : 2 * Math.PI)
      const keep = k.kind === "uturn" ? 1 - smooth(0, 0.8, u) : 1 - 0.12 * u
      along = Math.cos(k.from) * k.v * keep
      across =
        this.steer * (k.kind === "spin" ? 3.2 : 0.5) +
        (k.kind === "uturn" ? -Math.sign(this.x || 1) * 1.4 * Math.sin(u * Math.PI) : 0)
      this.speed = k.v * keep
      if (u >= 1) {
        if (k.kind === "uturn") {
          this.facing *= -1
          this.speed = 2.5
          this.gear = "D"
        }
        this.theta = this.facing > 0 ? 0 : Math.PI
        this.trick = null
      }
    } else {
      const limit = 0.52 / (1 + speed * 0.095) + 0.052
      const goal = this.steer * limit * (0.82 + 0.18 * car.grip) * (this.speed < 0 ? -1 : 1)
      const bite = ground ? (4.2 + 2.2 * grip) * clamp(speed / 5) : 1.5
      this.theta = base + damp(this.theta - base, ground ? goal : goal * 0.8, bite, dt)
      along = this.speed * Math.cos(this.theta)
      across = this.speed * Math.sin(this.theta)
    }
    this.vx = damp(this.vx, across, ground ? 14 * grip : 3, dt)
    const before = this.s
    this.s += along * dt
    this.x += this.vx * dt
    this.trip += Math.abs(along) * dt
    if (this.s < -700) this.s = -700
    this.borders(before, dt)
    this.vertical(input, dt)
    if (car.kind === "moto") this.balance(input, dt)
    this.stepTraffic(dt)
    if (!this.branch) this.collide(dt)
    this.mission?.step(this, dt)
    if (this.damage >= 100 && !this.result) this.result = "wreck"
    else if (this.trip >= distance && !this.result) this.result = "finish"
    if (this.result) this.events.push(this.result)
  }
  private borders(before: number, dt: number) {
    const half = this.config.car.width / 2
    const exits = this.config.exits
    if (this.branch) {
      const seg = segmentOf(before)
      const gore = seg * SEGMENT + EXIT.gore
      const last = exitOffset(this.offset)
      this.offset = this.s - gore
      if (this.offset < 0) {
        this.branch = false
        return
      }
      const centre = exitOffset(this.offset)
      this.x += centre - last
      const room = Math.max(0.5, 2.75 - half)
      const over = this.x - centre
      if (Math.abs(over) > room) {
        this.x = centre + Math.sign(over) * room
        this.rail(-Math.sign(over), dt)
      }
      if (this.offset >= EXIT.length) {
        const next = this.route.take(seg)
        this.s = next * SEGMENT + 34
        this.x = 0
        this.theta = this.vx = this.offset = 0
        this.branch = false
        this.exits++
        for (const v of [...this.traffic]) {
          if (v.kind === RIDER) v.s = this.s + 40
          else if (v.kind >= RAMP) this.despawn(v)
          else this.place(v, this.s + 30 + this.rand() * 420)
        }
        this.events.push("exit")
      }
      return
    }
    if (exits && this.facing > 0) {
      const gore = segmentOf(before) * SEGMENT + EXIT.gore
      if (before < gore && this.s >= gore && this.x > 6.7) {
        this.branch = true
        this.offset = this.s - gore
        this.blink = 0
        this.events.push("enter")
        return
      }
    }
    const open = exitOpen(this.s, exits)
    const right = EDGE + open * 4.15 - half
    const left = -EDGE + half
    if (this.x > right || this.x < left) {
      const side = this.x > right ? 1 : -1
      const depth = side > 0 ? this.x - right : left - this.x
      // The gore closes the extra lane. Slide late drivers back instead of teleporting them.
      this.x = side > 0 && depth > 0.6 ? this.x - Math.min(depth, 9 * dt) : side > 0 ? right : left
      if (this.y < 1.3) this.rail(-side, dt)
    }
  }
  private rail(push: number, dt: number) {
    const speed = Math.abs(this.speed)
    const attack = Math.abs(this.vx)
    this.vx = push * Math.min(1.6, attack * 0.35)
    if (!this.trick) this.theta = (this.facing > 0 ? 0 : Math.PI) + push * 0.02 * this.facing
    this.speed *= 1 - dt * 0.35
    if (this.invulnerable > 0 || speed < 5) return
    if (attack > 1.1) {
      this.impacts++
      this.invulnerable = 0.55
      this.speed *= 0.9
      this.hurt(attack * 1.5 + speed * 0.09)
      this.events.push("scrape")
      if (this.config.car.kind === "moto" && attack > 3.4 && speed > 26) this.fall()
    }
  }
  private fall() {
    this.pitch = 0
    this.speed *= 0.32
    this.hurt(13)
    this.invulnerable = 1.6
    this.events.push("fall")
  }
  private vertical(input: Controls, dt: number) {
    const { car } = this.config
    this.flying = false
    if (car.fly && input.fly && this.energy > 0 && this.speed > 7 && !this.branch && !this.trick) {
      if (this.y < 0.1) this.events.push("lift")
      this.flying = true
      this.energy = Math.max(0, this.energy - 19 * dt)
      this.vy = damp(this.vy, clamp((7.6 - this.y) * 1.6, -2, 6.2), 5, dt)
    } else if (this.y < 0.05 && !input.fly) this.energy = Math.min(100, this.energy + 11 * dt)
    // Ramps are surfaces that move. Riding one is judged relative to the truck.
    let floor = 0
    if (!this.branch)
      for (const v of this.traffic) {
        if ((v.kind !== RAMP && v.kind !== SUPER) || v.hit) continue
        const k = kinds[v.kind],
          reach = k.l * rampReach(v.kind),
          at = this.s - (v.s - k.l / 2)
        if (at < -0.4 || at > reach + 0.8 || Math.abs(this.x - v.x) > k.w / 2 + 0.2) continue
        const height = clamp(at / reach) * k.h
        if (this.y < height - 0.95) continue
        if (at >= reach) {
          if (this.y <= k.h + 0.12 && this.vy <= 0.1) {
            const rel = this.speed * Math.cos(this.theta) - v.speed
            if (rel > 2.5) {
              this.vy = clamp(rel * (k.h / reach) * 0.95, 2.4, v.kind === SUPER ? 12.5 : 9.5)
              this.y = k.h + 0.13
              this.jumps++
              this.events.push("jump")
              v.touched = true
            }
          }
          floor = Math.max(floor, k.h * 0.98)
        } else floor = Math.max(floor, height)
      }
    if (this.y > floor || this.vy > 0 || this.flying) {
      this.airborne += dt
      if (!this.flying)
        this.vy = Math.max(car.fly ? -2.7 : -26, this.vy - (car.fly && this.vy < 0 ? 5 : 15) * dt)
      this.y += this.vy * dt
      if (this.y <= floor) {
        this.y = floor
        if (this.vy < -4) {
          this.events.push("land")
          if (this.vy < -13) this.hurt(4)
        }
        this.vy = 0
      }
    } else {
      this.y = floor
      this.vy = 0
    }
  }
  private balance(input: Controls, dt: number) {
    const speed = Math.abs(this.speed)
    if (input.front && speed > 5 && this.y < 0.05 && this.pitch > -0.05) {
      this.pitch += (this.pitch < 0.42 ? 1.15 : 0.34) * dt
      if (this.pitch > 0.25) this.wheelie += speed * dt
    } else if (input.rear && speed > 4 && this.y < 0.05 && this.pitch < 0.05) {
      this.pitch -= (this.pitch > -0.38 ? 1.3 : 0.36) * dt
      this.speed -= Math.min(speed, 3.5 * dt)
      if (this.pitch < -0.25) this.wheelie += speed * dt
    } else
      this.pitch = this.pitch > 0 ? Math.max(0, this.pitch - 1.7 * dt) : Math.min(0, this.pitch + 1.7 * dt)
    if (this.pitch > 1.02 || this.pitch < -0.86) this.fall()
  }
  private collide(dt: number) {
    const { car, smash } = this.config
    const spinning = !!this.trick
    const halfW = car.width / 2 + (spinning ? 0.8 : 0),
      halfL = car.length / 2
    for (const v of this.traffic) {
      if (v.hit) continue
      const k = kinds[v.kind]
      const gap = v.s - this.s,
        dx = v.x - this.x
      const reachS = halfL + k.l / 2,
        reachX = halfW + k.w / 2
      if (Math.abs(gap) < reachS && Math.abs(dx) < reachX && this.y < k.h) {
        if (v.kind === SUPER || v.kind === RAMP) {
          // Already on the slope, or entering from its open tail.
          const at = -gap + k.l / 2
          const height = clamp(at / (k.l * rampReach(v.kind))) * k.h
          if (this.y >= height - 0.95 && Math.abs(dx) < k.w / 2 + 0.2) continue
        }
        if (this.y > k.h - 0.75 && this.vy < 0) {
          this.y = k.h
          this.vy = 5.4
          this.bonus += 120
          v.touched = true
          this.events.push("bounce")
          continue
        }
        v.touched = true
        const world = this.speed * Math.cos(this.theta)
        const rel = world - v.speed
        const side = reachX - Math.abs(dx) < Math.min(0.75, reachS - Math.abs(gap))
        const dir = Math.sign(dx) || 1
        const lateral = Math.abs(this.vx)
        if (smash && v.kind !== SUPER && (Math.abs(rel) > 1.5 || lateral > 0.5 || spinning)) {
          this.knock(v, dir, clamp(0.75 + Math.abs(rel) / 40 + lateral / 14, 0.75, 1.7))
          this.speed *=
            1 - 0.09 * Math.min(2.4, k.m) * (1 / (0.6 + car.mass)) * (Math.abs(rel) > 5 ? 1 : 0.3)
          this.addSmash()
          continue
        }
        if (side) {
          this.x = v.x - dir * reachX
          this.vx = -dir * Math.min(2.6, 0.8 + lateral * 0.6)
          if (!this.online && k.m < 20)
            v.x = clamp(v.x + dir * 0.25 * Math.min(1.5, car.mass / k.m), -6.1, 6.1)
          if (this.invulnerable <= 0 && (lateral > 0.7 || Math.abs(rel) > 5)) {
            this.impacts++
            this.invulnerable = 0.7
            this.hurt(3 + lateral * 1.6 + Math.abs(rel) * 0.35)
            v.stun = this.online ? 0 : 1.2
            this.events.push("impact")
            if (car.kind === "moto" && Math.abs(rel) > 14) this.fall()
          }
          continue
        }
        // Head to tail. Exchange momentum and keep the bodies apart.
        const front = gap > 0
        this.s = v.s - (front ? 1 : -1) * (reachS + 0.02)
        if ((front && rel > 0) || (!front && rel < 0)) {
          const total = car.mass + k.m
          const shared = (car.mass * world + k.m * v.speed) / total
          const mine = shared - 0.18 * (k.m / total) * rel
          if (!this.online) v.speed = Math.max(0, shared + 0.18 * (car.mass / total) * rel)
          this.speed =
            mine * Math.cos(this.theta) > 0 || Math.abs(mine) > 1
              ? mine * Math.sign(Math.cos(this.theta))
              : 0
          if (this.invulnerable <= 0 && Math.abs(rel) > 1.6) {
            this.impacts++
            this.invulnerable = 0.8
            // Being struck from behind is the other driver's fault and costs less.
            this.hurt(Math.min(70, Math.abs(rel) * 1.9 + 1.5) * (front ? 1 : 0.35))
            v.stun = this.online ? 0 : 2 + Math.abs(rel) * 0.06
            this.events.push("impact")
            if (car.kind === "moto" && Math.abs(rel) > 8) this.fall()
          }
        }
        continue
      }
      if (
        !v.passed &&
        v.kind < RAMP &&
        gap < -reachS &&
        gap > -reachS - 12 &&
        this.speed > v.speed &&
        this.facing > 0
      ) {
        v.passed = true
        if (!v.touched && this.y < 2) {
          this.passes++
          const close = Math.abs(dx) < reachX + 0.75 && this.speed - v.speed > 4
          if (close) this.closeCalls++
          this.events.push(close ? "close" : "pass")
        }
      } else if (v.passed && gap > 25) {
        v.passed = v.touched = false
      }
    }
    void dt
  }
}
