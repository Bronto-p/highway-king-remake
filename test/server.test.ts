import test from "node:test"
import assert from "node:assert/strict"
import { once } from "node:events"
import { WebSocket } from "ws"
import { RaceHub, type Peer } from "../server/rooms"
import { listen, localOrigins } from "../server/service"
import {
  COUNTDOWN,
  REJOIN_MS,
  standings,
  onlineDrive,
  defaults,
  type Request,
  type Response,
  type Rules,
  type Snapshot,
  type Ticket,
} from "../src/online/protocol"
import { neutral, STEP } from "../src/game/drive"

class Probe implements Peer {
  frames: Snapshot[] = []
  errors: string[] = []
  ticket?: Ticket
  slot = 0
  closed = false
  pulses = 0
  send(m: Response) {
    if (m.t === "pulse") {
      this.pulses++
      return
    }
    if (m.t === "welcome") {
      this.ticket = m.ticket
      this.slot = m.slot
    }
    if (m.t === "error") this.errors.push(m.message)
    else this.frames.push(m.state)
  }
  close() {
    this.closed = true
  }
  get latest() {
    return this.frames.at(-1)!
  }
}
const clothes = { car: 0, paint: 1 }
const empty: Rules = { ...defaults(), flow: 0, ramps: 2000 }
const create = { t: "create", ...clothes, rules: empty } as const
const input = (seq: number) => ({ t: "input" as const, ...neutral(), gas: true, seq })
function setup(rules = empty) {
  let now = 200
  const hub = new RaceHub(() => now)
  const move = (ms: number) => {
    const end = now + ms
    while (now < end) {
      now = Math.min(now + 20, end)
      hub.tick()
    }
  }
  const a = new Probe(),
    b = new Probe()
  hub.receive(a, { ...create, rules })
  const join = { t: "join", ...clothes, code: a.latest.code } as const
  hub.receive(b, join)
  const start = () => {
    hub.receive(b, { t: "ready", ready: true })
    hub.receive(a, { t: "go" })
    move(COUNTDOWN + 80)
  }
  return { hub, move, a, b, start, join }
}

test("a private race requires everyone, admits three and migrates the lobby host", () => {
  const { hub, a, b, join } = setup()
  const c = new Probe(),
    d = new Probe()
  hub.receive(c, join)
  hub.receive(d, join)
  assert.equal(c.latest.players.length, 3)
  assert.ok(d.errors[0].includes("满"))
  hub.receive(b, { t: "go" })
  assert.equal(b.errors.length, 1)
  hub.receive(a, { t: "go" })
  assert.equal(a.latest.stage, "lobby")
  hub.disconnect(a, true)
  assert.equal(c.latest.host, b.slot)
  hub.receive(c, { t: "ready", ready: true })
  hub.receive(b, { t: "go" })
  assert.equal(b.latest.stage, "countdown")
  hub.disconnect(c)
  assert.equal(b.latest.stage, "lobby")
  hub.shutdown()
  assert.equal(hub.size, 0)
})
test("public matchmaking pairs two, prevents private entry and releases abandoned seats", () => {
  const a = new Probe(),
    b = new Probe(),
    stranger = new Probe()
  let now = 1000
  const hub = new RaceHub(() => now)
  hub.receive(a, { t: "match", ...clothes })
  hub.receive(stranger, { t: "join", code: a.latest.code, ...clothes })
  assert.equal(stranger.errors.length, 1)
  hub.receive(b, { t: "match", ...clothes })
  assert.equal(a.latest.code, b.latest.code)
  assert.equal(a.latest.stage, "countdown")
  hub.disconnect(b)
  now += REJOIN_MS + 1
  hub.tick()
  assert.equal(a.latest.players.length, 1)
  hub.disconnect(a, true)
  assert.equal(hub.size, 0)
})
test("only authoritative movement counts, stale input expires and rejoining preserves the car", () => {
  const { a, b, start, hub, move } = setup()
  start()
  hub.receive(a, { ...input(5), s: 1599, speed: 500 })
  hub.receive(a, { ...input(6), turn: 2 })
  hub.receive(a, { ...input(4), brake: true })
  move(600)
  const first = a.latest.players[0]
  assert.ok(first.s > 0 && first.s < 9 && first.speed > 2, JSON.stringify([first.s, first.speed]))
  move(1200)
  // Another 1.2 s on the throttle would have added about 8 m/s.
  assert.ok(a.latest.players[0].speed < first.speed + 1)
  const fresh = new Probe()
  hub.disconnect(a)
  hub.receive(fresh, { t: "resume", ...a.ticket!, token: "bad" })
  assert.equal(fresh.errors.length, 1)
  move(300)
  hub.receive(fresh, { t: "resume", ...a.ticket! })
  assert.equal(fresh.slot, a.slot)
  assert.ok(fresh.latest.players[0].s >= first.s)
  assert.equal(b.latest.players[0].on, true)
  hub.disconnect(fresh)
  move(REJOIN_MS + 100)
  const expired = new Probe()
  hub.receive(expired, { t: "resume", ...fresh.ticket! })
  assert.equal(expired.errors.length, 1)
  assert.equal(b.latest.players[0].result, "left")
})
test("two drivers see the same final order and leaving does not erase a finish", () => {
  const { a, b, start, hub, move } = setup()
  start()
  for (let i = 1; i < 700 && b.latest.stage !== "results"; i++) {
    if (!a.latest.players[0].result) hub.receive(a, input(i))
    if (i > 6) hub.receive(b, input(i))
    move(250)
  }
  assert.equal(a.latest.stage, "results")
  assert.deepEqual(a.latest, b.latest)
  assert.equal(standings(a.latest.players, a.latest.rules)[0].slot, a.slot)
  assert.ok(a.latest.players[0].time < a.latest.players[1].time)
  hub.disconnect(a, true)
  assert.equal(b.latest.players[0].result, "finish")
  move(60100)
  assert.equal(hub.active, 0)
  assert.equal(hub.size, 0)
})
test("traffic is the same for every driver, whatever they drive and do", () => {
  const a = onlineDrive(51, defaults(), clothes, 1)
  const b = onlineDrive(51, defaults(), { car: 3, paint: 2 }, 2)
  for (let i = 0; i < 25 / STEP; i++) {
    a.step({ ...neutral(), gas: true })
    b.step({ ...neutral(), gas: i > 200, turn: i < 50 ? 0.2 : 0 })
  }
  // Each driver sees the copy of the looping stream nearest to them.
  const lane = (d: typeof a) =>
    d.traffic.map((v) => [v.kind, v.x, Math.round((((v.s % 1500) + 1500) % 1500) * 100)])
  assert.deepEqual(lane(a), lane(b))
})
test("room rules are enforced by the server and hostile ones are refused", () => {
  const { a, b, start, move, hub } = setup({ ...empty, car: 3, cap: 60, race: false })
  assert.deepEqual(
    a.latest.players.map((p) => p.car),
    [3, 3],
  )
  start()
  for (let i = 1; i < 60; i++) {
    hub.receive(a, input(i))
    move(250)
  }
  assert.ok(a.latest.players[0].speed > 14 && a.latest.players[0].speed < 60 / 3.6 + 0.5)
  hub.receive(a, { t: "cmd", c: "beam" })
  hub.receive(a, { t: "cmd", c: "explode" })
  hub.receive(b, { t: "emote", e: 2 })
  hub.receive(b, { t: "emote", e: 99 })
  move(100)
  assert.equal(b.latest.players[0].beam, true)
  assert.deepEqual(a.latest.players[1].emote, [1, 2])
  for (const bad of [{ ...empty, cap: 9000 }, { ...empty, car: 5 }, { ...empty, flow: 1.5 }, null]) {
    const peer = new Probe()
    hub.receive(peer, { t: "create", ...clothes, rules: bad })
    assert.equal(peer.errors.length, 1)
  }
})
test("a cruise never strands a wrecked driver, and rampage wrecks are shared", () => {
  const cruise = setup({ ...empty, race: false, flow: 3 })
  cruise.start()
  for (let i = 1; i < 500; i++) {
    cruise.hub.receive(cruise.a, input(i))
    cruise.move(250)
  }
  assert.ok(cruise.a.latest.players[0].hits > 0)
  assert.equal(cruise.a.latest.players[0].result, null)
  const rage = setup({ ...empty, race: false, flow: 3, smash: true })
  rage.start()
  let seen = 0
  for (let i = 1; i < 200; i++) {
    rage.hub.receive(rage.a, input(i))
    rage.move(250)
    seen = Math.max(seen, rage.b.latest.knocks.length)
  }
  assert.ok(rage.a.latest.players[0].smashes > 0)
  assert.ok(seen > 0)
  assert.equal(rage.a.latest.players[0].damage, 0)
})
test("random matching also fills an open room", () => {
  const { hub, a } = setup({ ...empty, open: true })
  const guest = new Probe()
  hub.receive(guest, { t: "match", ...clothes })
  assert.equal(guest.latest.code, a.latest.code)
  assert.equal(guest.latest.players.length, 3)
})

test(
  "loopback WebSocket accepts only allowed origins and shares a real private room",
  { timeout: 9000 },
  async (t) => {
    const svc = await listen({ host: "127.0.0.1", port: 0, origins: [localOrigins[0]] })
    t.after(() => svc.close())
    const url = "ws://127.0.0.1:" + svc.port + "/race"
    const wrong = new WebSocket(url, { origin: "http://localhost:1" })
    const rejected = await once(wrong, "error")
    assert.match(String(rejected[0]), /403/)
    const connect = async () => {
      const ws = new WebSocket(url, { origin: localOrigins[0] })
      await once(ws, "open")
      return ws
    }
    const send = (ws: WebSocket, r: Request) => ws.send(JSON.stringify(r))
    const read = async (ws: WebSocket) => JSON.parse((await once(ws, "message"))[0].toString()) as Response
    const a = await connect(),
      b = await connect()
    send(a, create)
    const hello = await read(a)
    assert.ok(hello.t === "welcome")
    send(b, { t: "join", code: hello.state.code, ...clothes })
    const second = await read(b)
    assert.ok(second.t === "welcome")
    assert.equal(second.state.players.length, 2)
    assert.notEqual(second.ticket.token, hello.ticket.token)
    assert.ok(!JSON.stringify(second.state).includes(hello.ticket.token))
    a.close()
    b.close()
  },
)

test("an expired match reservation reunites the two remaining waiters", () => {
  let now = 200
  const hub = new RaceHub(() => now)
  const a = new Probe(),
    missing = new Probe(),
    later = new Probe()
  for (const peer of [a, missing]) hub.receive(peer, { t: "match", ...clothes })
  hub.disconnect(missing)
  hub.receive(later, { t: "match", ...clothes })
  assert.equal(hub.size, 2)
  now += REJOIN_MS + 100
  hub.tick()
  assert.equal(hub.size, 1)
  assert.equal(a.latest.stage, "countdown")
  assert.equal(a.latest.code, later.latest.code)
  assert.equal(a.latest.players.length, 2)
  assert.equal(hub.active, 2)
})

test("an idle lobby stays observable without re-sending player frames or postponing cleanup", () => {
  const { a, hub, move } = setup()
  const before = a.frames.length
  move(9500)
  assert.equal(a.pulses, 3)
  assert.equal(a.frames.length, before)
  move(300000)
  assert.equal(hub.size, 0)
})
