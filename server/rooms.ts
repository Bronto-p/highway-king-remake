import { randomBytes, randomInt } from "node:crypto"
import { neutral, STEP, type Controls, type Drive } from "../src/game/drive"
import { cars, finishes } from "../src/game/events"
import {
  COUNTDOWN,
  MAX_DRIVERS,
  RACE_MS,
  REJOIN_MS,
  defaults,
  onlineDrive,
  type Member,
  type Outfit,
  type Request,
  type Response,
  type Rules,
  type Snapshot,
} from "../src/online/protocol"

export type Peer = { send: (data: Response) => void; close: () => void }
type Pilot = Outfit & {
  slot: number
  link?: Peer
  token: string
  ready: boolean
  left: boolean
  offlineAt: number
  controls: Controls
  seq: number
  inputAt: number
  drive: Drive
}
type Room = {
  code: string
  rules: Rules
  seed: number
  quick: boolean
  host: number
  stage: Snapshot["stage"]
  drivers: Pilot[]
  startAt: number
  lastUse: number
  deadline: number
  ticks: number
  sent: number
}
type Binding = { room: Room; pilot: Pilot }
const inputTTL = 650
const lobbyTTL = 5 * 60_000
const resultsTTL = 60_000
const round = (x: number) => Math.round(x * 1000) / 1000
const validIndex = (n: number, length: number) => Number.isInteger(n) && n >= 0 && n < length
const legalOutfit = (m: Outfit) => validIndex(m.car, cars.length) && validIndex(m.paint, finishes.length)
const connected = (p: Pilot) => !!p.link && !p.left
const done = (p: Pilot) => p.left || !!p.drive.result

export class RaceHub {
  private readonly rooms = new Map<string, Room>()
  private readonly clients = new Map<Peer, Binding>()
  constructor(
    private now: () => number = Date.now,
    private capacity = 150,
  ) {}
  get size() {
    return this.rooms.size
  }
  get active() {
    return this.clients.size
  }
  private fail(peer: Peer, message: string, fatal = false) {
    peer.send({ t: "error", message, fatal })
  }
  private snapshot(r: Room, now = this.now()): Snapshot {
    const left =
      r.stage === "countdown"
        ? Math.max(0, r.startAt - now)
        : r.stage === "racing"
          ? Math.max(0, r.deadline - now)
          : 0
    return {
      code: r.code,
      rules: r.rules,
      seed: r.seed,
      host: r.host,
      stage: r.stage,
      quick: r.quick,
      left,
      players: r.drivers.map((p): Member => {
        const d = p.drive
        return {
          slot: p.slot,
          on: connected(p),
          ready: p.ready,
          car: p.car,
          paint: p.paint,
          result: d.result ?? (p.left ? "left" : null),
          s: round(d.s),
          x: round(d.x),
          y: round(d.y),
          speed: round(d.speed),
          vx: round(d.vx),
          vy: round(d.vy),
          steer: round(d.steer),
          boost: round(d.boost),
          boosting: d.boosting,
          brake: p.controls.brake,
          throttle: round(d.throttle),
          damage: d.damage,
          time: round(d.elapsed),
          hits: d.impacts,
          jumps: d.jumps,
          passes: d.passes,
        }
      }),
    }
  }
  private broadcast(r: Room) {
    const msg: Response = { t: "frame", state: this.snapshot(r) }
    r.sent = this.now()
    for (const p of r.drivers) p.link?.send(msg)
  }
  private room(quick: boolean, rules: Rules) {
    if (this.rooms.size >= this.capacity) return
    let code: string
    do {
      code = String(randomInt(100000, 1000000))
    } while (this.rooms.has(code))
    const room: Room = {
      code,
      rules,
      quick,
      seed: randomInt(1, 2147483647),
      host: 1,
      stage: "lobby",
      drivers: [],
      startAt: 0,
      lastUse: this.now(),
      deadline: 0,
      ticks: 0,
      sent: 0,
    }
    this.rooms.set(code, room)
    return room
  }
  private enter(peer: Peer, r: Room, p: Pilot) {
    p.link = peer
    p.seq = -1
    p.inputAt = 0
    p.controls = neutral()
    this.clients.set(peer, { pilot: p, room: r })
    r.lastUse = this.now()
    if (r.quick && r.stage === "lobby" && r.drivers.length >= 2 && r.drivers.every(connected)) {
      r.stage = "countdown"
      r.startAt = this.now() + COUNTDOWN
    }
    if (r.stage === "countdown" && r.ticks === 0) this.grid(r)
    peer.send({
      t: "welcome",
      slot: p.slot,
      ticket: { code: r.code, token: p.token },
      state: this.snapshot(r),
    })
    this.broadcast(r)
  }
  private grid(r: Room) {
    r.drivers.forEach((p, i) => {
      p.drive.x = r.drivers.length === 2 ? (i ? 1.33 : -1.33) : (i - 1) * 3.38
      p.controls = neutral()
    })
  }
  private match(peer: Peer, m: Extract<Request, { t: "join" | "create" | "match" }>) {
    if (!legalOutfit(m)) return this.fail(peer, "车辆参数无效", true)
    let r: Room | undefined
    if (m.t === "join") {
      if (typeof m.code !== "string" || !/^\d{6}$/.test(m.code))
        return this.fail(peer, "请输入六位房间号", true)
      r = this.rooms.get(m.code)
      if (!r || r.quick) return this.fail(peer, "未找到这间好友房", true)
      if (r.stage !== "lobby") return this.fail(peer, "本局已经开始", true)
    } else if (m.t === "match") {
      r = [...this.rooms.values()].find(
        (item) =>
          item.quick &&
          item.stage === "lobby" &&
          item.drivers.length === 1 &&
          item.drivers.every(connected),
      )
      r ??= this.room(true, defaults())
    } else {
      if (!validIndex(m.flow, 3) || typeof m.rain !== "boolean")
        return this.fail(peer, "错误的房间规则", true)
      r = this.room(false, { rain: m.rain, flow: m.flow })
    }
    if (!r) return this.fail(peer, "房间已满，请稍后再试", true)
    if (r.drivers.length >= MAX_DRIVERS) return this.fail(peer, "这间房已满", true)
    const slot = [1, 2, 3].find((n) => !r!.drivers.some((p) => p.slot === n))!
    const p: Pilot = {
      slot,
      link: peer,
      token: randomBytes(24).toString("base64url"),
      ready: r.quick || slot === r.host,
      car: m.car,
      paint: m.paint,
      left: false,
      offlineAt: 0,
      inputAt: 0,
      seq: -1,
      controls: neutral(),
      drive: onlineDrive(r.seed, r.rules, m, slot),
    }
    r.drivers.push(p)
    this.enter(peer, r, p)
  }
  receive(peer: Peer, value: unknown) {
    if (!value || typeof value !== "object") return this.fail(peer, "消息格式错误")
    const m = value as Request
    const binding = this.clients.get(peer)
    if (!binding) {
      if (m.t === "create" || m.t === "join" || m.t === "match") return this.match(peer, m)
      if (m.t === "resume") {
        const r = this.rooms.get(m.code)
        const p = r?.drivers.find((p) => p.token === m.token && !p.left)
        if (!r || !p || (!p.link && this.now() - p.offlineAt > REJOIN_MS))
          return this.fail(peer, "房间已结束或重连已过期", true)
        if (p.link) {
          const old = p.link
          this.clients.delete(old)
          old.send({ t: "error", message: "已在另一个窗口恢复驾驶", fatal: true })
          old.close()
        }
        return this.enter(peer, r, p)
      }
      return this.fail(peer, "请先加入房间", true)
    }
    const { room: r, pilot: p } = binding
    switch (m.t) {
      case "leave":
        this.disconnect(peer, true)
        return
      case "ready":
        if (r.stage !== "lobby" || r.quick || p.slot === r.host || typeof m.ready !== "boolean") return
        p.ready = m.ready
        r.lastUse = this.now()
        this.broadcast(r)
        return
      case "go":
        if (r.host !== p.slot || r.quick || r.stage !== "lobby") return this.fail(peer, "请等待房主发车")
        if (r.drivers.length < 2 || !r.drivers.every((q) => connected(q) && q.ready))
          return this.fail(peer, "请等所有车手准备")
        r.stage = "countdown"
        r.startAt = this.now() + COUNTDOWN
        this.grid(r)
        this.broadcast(r)
        return
      case "input":
        if ((r.stage !== "racing" && r.stage !== "countdown") || done(p)) return
        if (
          !Number.isSafeInteger(m.seq) ||
          m.seq <= p.seq ||
          !Number.isFinite(m.turn) ||
          Math.abs(m.turn) > 1 ||
          typeof m.gas !== "boolean" ||
          typeof m.brake !== "boolean" ||
          typeof m.boost !== "boolean"
        )
          return
        p.seq = m.seq
        p.inputAt = this.now()
        p.controls = { gas: m.gas, brake: m.brake, turn: m.turn, boost: m.boost }
        return
      default:
        return this.fail(peer, "已在比赛房间中")
    }
  }
  disconnect(peer: Peer, intentional = false) {
    const binding = this.clients.get(peer)
    if (!binding) return
    const { room: r, pilot: p } = binding
    this.clients.delete(peer)
    p.link = undefined
    p.controls = neutral()
    p.offlineAt = this.now()
    if (r.stage === "countdown") {
      r.stage = "lobby"
      r.startAt = 0
    }
    if (intentional) this.remove(r, p)
    if (this.rooms.has(r.code)) this.broadcast(r)
  }
  private remove(r: Room, p: Pilot) {
    p.left = true
    if (r.stage === "lobby") {
      r.drivers = r.drivers.filter((q) => q !== p)
      if (r.host === p.slot && r.drivers.length) {
        const next = r.drivers.find(connected) ?? r.drivers[0]
        r.host = next.slot
        next.ready = true
      }
    }
    if (r.drivers.every((q) => q.left)) this.close(r)
  }
  private close(r: Room) {
    this.rooms.delete(r.code)
    for (const p of r.drivers) {
      if (!p.link) continue
      this.clients.delete(p.link)
      p.link.send({ t: "error", message: "房间已关闭", fatal: true })
      p.link.close()
      p.link = undefined
    }
  }
  tick() {
    const now = this.now()
    let waiting: Room | undefined
    for (const r of this.rooms.values()) {
      for (const p of r.drivers)
        if (!p.link && !p.left && now - p.offlineAt > REJOIN_MS) {
          this.remove(r, p)
          if (this.rooms.has(r.code)) this.broadcast(r)
        }
      if (!this.rooms.has(r.code)) continue
      if (r.stage === "lobby" && now - r.sent >= 3000) {
        for (const p of r.drivers) p.link?.send({ t: "pulse" })
        r.sent = now
      }
      if (r.stage === "lobby" || r.stage === "results") {
        if (now - r.lastUse > (r.stage === "lobby" ? lobbyTTL : resultsTTL)) this.close(r)
        // A reservation expiring or a player coming back can leave two independent queues.
        else if (r.quick && r.stage === "lobby" && r.drivers.length === 1 && connected(r.drivers[0])) {
          if (!waiting) waiting = r
          else {
            const pilot = r.drivers[0]
            const peer = pilot.link!
            this.rooms.delete(r.code)
            this.clients.delete(peer)
            this.match(peer, { t: "match", car: pilot.car, paint: pilot.paint })
            waiting = undefined
          }
        }
        continue
      }
      if (r.stage === "countdown" && now >= r.startAt) {
        r.stage = "racing"
        r.deadline = r.startAt + RACE_MS
      }
      if (r.stage === "racing") {
        const endTick = Math.floor(Math.min(now - r.startAt, r.deadline - r.startAt) / (STEP * 1000))
        // Bound one turn's work and retain remaining fixed steps after an event loop stall.
        const target = Math.min(endTick, r.ticks + 120)
        while (r.ticks < target) {
          r.ticks++
          for (const p of r.drivers) {
            if (done(p)) continue
            if (now - p.inputAt > inputTTL) p.controls = neutral()
            p.drive.step(p.controls)
            p.drive.events.length = 0
            if (p.drive.result === "finish")
              r.deadline = Math.min(r.deadline, r.startAt + Math.round(r.ticks * STEP * 1000) + 30000)
          }
        }
        if (now >= r.deadline && r.ticks >= endTick)
          for (const p of r.drivers) if (!done(p)) p.drive.result = "timeout"
        if (r.drivers.every(done)) {
          r.stage = "results"
          r.lastUse = now
          this.broadcast(r)
          continue
        }
      }
      if (now - r.sent >= 46) this.broadcast(r)
    }
  }
  shutdown() {
    for (const room of this.rooms.values()) this.close(room)
  }
}
