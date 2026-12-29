import test from "node:test"
import assert from "node:assert/strict"
import { RaceLink } from "../src/online/client"

test("an active session can resume after a long lobby and a stalled socket is replaced without waiting for close", (t) => {
  let now = 0
  const sockets: Socket[] = []
  class Socket {
    static OPEN = 1
    readyState = 1
    closed = false
    sent: string[] = []
    onopen?: () => void
    onclose?: () => void
    onmessage?: (event: { data: string }) => void
    constructor() {
      sockets.push(this)
    }
    send(data: string) {
      this.sent.push(data)
    }
    close() {
      this.closed = true
    }
  }
  let tick = () => {},
    retry = () => {}
  const site = "ws://localhost/race"
  const env = {
    window: {
      setInterval: (cb: () => void) => {
        tick = cb
        return 1
      },
      clearInterval: () => {},
      setTimeout: (cb: () => void) => {
        retry = cb
        return 2
      },
      clearTimeout: () => {},
    },
    document: { hidden: false },
    sessionStorage: {
      getItem: () => JSON.stringify({ url: site, code: "123456", token: "fixture", time: 1 }),
      setItem: () => {},
      removeItem: () => {},
    },
    WebSocket: Socket,
  }
  const before = Object.getOwnPropertyDescriptors(globalThis)
  for (const [key, value] of Object.entries(env))
    Object.defineProperty(globalThis, key, { value, configurable: true })
  t.after(() => {
    for (const key of Object.keys(env)) {
      if (before[key]) Object.defineProperty(globalThis, key, before[key])
      else Reflect.deleteProperty(globalThis, key)
    }
  })
  t.mock.method(performance, "now", () => now)
  const client = new RaceLink(
    site,
    () => {},
    () => {},
  )
  client.tryResume()
  assert.equal(sockets.length, 1)
  const first = sockets[0]
  first.onopen!()
  assert.equal(JSON.parse(first.sent[0]).t, "resume")
  const welcome = {
    t: "welcome",
    ticket: { code: "123456", token: "fixture" },
    slot: 1,
    state: { stage: "racing" },
  }
  first.onmessage!({ data: JSON.stringify(welcome) })
  now += 4500
  env.document.hidden = true
  tick()
  assert.ok(!first.closed)
  env.document.hidden = false
  client.foreground()
  tick()
  assert.ok(!first.closed)
  now += 3500
  tick()
  assert.ok(first.closed && client.reconnecting)
  retry()
  assert.equal(sockets.length, 2)
  sockets[1].onopen!()
  sockets[1].onmessage!({ data: JSON.stringify(welcome) })
  first.onclose!()
  assert.equal(client.reconnecting, false)
  assert.equal(client.state?.stage, "racing")
  client.leave()
})
