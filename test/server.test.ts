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
const create = { t: "create", ...clothes, rain: false, flow: 0 } as const
const input = (seq: number) => ({ t: "input" as const, ...neutral(), gas: true, seq })
function setup() {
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
  hub.receive(a, create)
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
  assert.ok(first.s > 0 && first.s < 5 && first.speed > 2)
  move(1200)
  assert.ok(a.latest.players[0].speed < first.speed)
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
  for (let i = 1; i < 200 && b.latest.stage !== "results"; i++) {
    if (!a.latest.players[0].result) hub.receive(a, input(i))
    if (i > 6) hub.receive(b, input(i))
    move(250)
  }
  assert.equal(a.latest.stage, "results")
  assert.deepEqual(a.latest, b.latest)
  assert.equal(standings(a.latest.players)[0].slot, a.slot)
  assert.ok(a.latest.players[0].time < a.latest.players[1].time)
  hub.disconnect(a, true)
  assert.equal(b.latest.players[0].result, "finish")
  move(60100)
  assert.equal(hub.active, 0)
  assert.equal(hub.size, 0)
})
test("identical traffic and powertrain despite different cosmetics and actions", () => {
  const a = onlineDrive(51, defaults(), clothes, 1)
  const b = onlineDrive(51, defaults(), { car: 3, paint: 2 }, 2)
  for (let i = 0; i < 25 / STEP; i++) {
    a.step({ ...neutral(), gas: true, boost: true })
    b.step({ ...neutral(), gas: i > 200, boost: true, turn: i < 50 ? 0.2 : 0 })
    assert.ok(!b.flying)
  }
  assert.equal(a.config.car.top, b.config.car.top)
  assert.deepEqual(
    a.traffic.map((v) => [v.x, v.s]),
    b.traffic.map((v) => [v.x, v.s]),
  )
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
