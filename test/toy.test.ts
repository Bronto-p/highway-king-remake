import { test } from "node:test"
import assert from "node:assert/strict"
import { ToyBridge, type Toy } from "../src/platform/toy"
import { initial, encode, Profile, storageKey } from "../src/game/profile"

const container = {
  orientation: "portrait" as const,
  immersive: false,
  viewport: { width: 390, height: 420 },
  safeArea: { top: 33, right: 0, bottom: 16, left: 0 },
}
function mock(changes: Partial<Toy> = {}) {
  const messages: string[] = [],
    saved: string[] = []
  let disposed = false
  const api: Toy = {
    isSupport: async () => true,
    getCloudStorage: async () => ({}),
    setCloudStorage: async (items) => {
      saved.push(items[storageKey])
    },
    submitScore: async (req) => ({ score: req.score }),
    getRankList: async () => [],
    getContainerState: async () => container,
    onContainerChange: (cb) => {
      cb(container)
      return () => {
        disposed = true
      }
    },
    setContainerMode: async () => {},
    ...changes,
  }
  const profile = new Profile({ getItem: () => null, setItem: () => {} })
  const bridge = new ToyBridge(profile, {
    notify: (m) => messages.push(m),
    state: () => {},
    save: () => {},
  })
  return { bridge, api, profile, saved, messages, disposed: () => disposed }
}

test("newer local progress is not overwritten while the SDK is loading", async () => {
  let complete!: (v: Record<string, string>) => void
  const cloud = new Promise<Record<string, string>>((r) => {
    complete = r
  })
  const { bridge, api, profile, saved } = mock({ getCloudStorage: () => cloud })
  const boot = bridge.attach(api)
  profile.data.metres = 3200
  profile.data.best[2] = 800
  await bridge.flush()
  assert.equal(saved.length, 0)
  complete({ [storageKey]: encode({ ...initial(), metres: 800, best: [600, 0, 0, 0, 0] }) })
  await boot
  assert.equal(saved.length, 1)
  assert.deepEqual(JSON.parse(saved[0]).best, [600, 0, 800, 0, 0])
  assert.equal(bridge.status, "synced")
  await bridge.flush()
  assert.equal(saved.length, 1)
})

test("save requests serialize and flush the newest available revision", async () => {
  let release!: () => void
  const stalled = new Promise<void>((r) => {
    release = r
  })
  const writes: string[] = []
  const { bridge, profile, api } = mock({
    setCloudStorage: async (data) => {
      writes.push(data[storageKey])
      await stalled
    },
  })
  await bridge.attach(api)
  profile.data.metres = 100
  const first = bridge.flush()
  for (const value of [200, 320, 400]) {
    profile.data.metres = value
    void bridge.flush()
  }
  release()
  await first
  assert.deepEqual(
    writes.map((raw) => JSON.parse(raw).metres),
    [100, 400],
  )
})

test("unreadable cloud data is retained, and a failed write can be retried", async () => {
  const { bridge, api, profile, saved } = mock({
    getCloudStorage: async () => ({ [storageKey]: '{"v":6}' }),
  })
  await bridge.attach(api)
  profile.data.metres = 1000
  await bridge.flush()
  assert.equal(saved.length, 0)
  assert.equal(bridge.status, "pending")
  api.getCloudStorage = async () => ({})
  const write = api.setCloudStorage
  api.setCloudStorage = async () => {
    throw Error("offline")
  }
  await bridge.retry()
  assert.equal(bridge.status, "pending")
  api.setCloudStorage = write
  await bridge.retry()
  assert.equal(saved.length, 1)
  assert.equal(bridge.status, "synced")
})

test("App mode changes are confirmed by observed state with CSS pixel safe areas", async () => {
  let callback!: Parameters<Toy["onContainerChange"]>[0]
  const m = mock()
  const attach = m.api.onContainerChange
  m.api.onContainerChange = (cb) => {
    callback = cb
    return attach(cb)
  }
  await m.bridge.attach(m.api)
  assert.equal(m.bridge.container?.safeArea.top, 33)
  const req = { orientation: "landscape" as const, immersive: true }
  m.api.setContainerMode = async (arg) => {
    assert.deepEqual(arg, req)
    assert.equal(m.messages.length, 0)
    callback({ ...container, ...arg })
  }
  await m.bridge.rotate(req)
  assert.deepEqual(m.messages, ["容器已切换"])
  m.bridge.dispose()
  assert.equal(m.disposed(), true)
})

test("leaderboards use numeric board IDs, daily period and a local cache", async () => {
  let reads = 0
  const { bridge, api } = mock({
    getRankList: async (req) => {
      reads++
      assert.deepEqual(req, { board: 4, period: "day", limit: 20 })
      return []
    },
    submitScore: async (req) => {
      assert.deepEqual(req, { score: 3456, scoreNote: "白沙 RS", board: 4 })
      return { score: 4200 }
    },
  })
  await bridge.attach(api)
  await bridge.scores(4)
  await bridge.scores(4, true)
  assert.equal(reads, 1)
  assert.equal(await bridge.submit(4, 3456, "白沙 RS"), 4200)
  await bridge.scores(4)
  assert.equal(reads, 2)
})

test("no container methods are called on a web host reporting unsupported", async () => {
  const { bridge, api } = mock({
    isSupport: async () => false,
    onContainerChange: () => {
      throw Error("web")
    },
  })
  await bridge.attach(api)
  assert.equal(bridge.canRotate, false)
  assert.equal(bridge.status, "local")
  assert.equal(bridge.container, undefined)
  await assert.rejects(bridge.scores(1))
})

test("flipping between boards shares an in-flight read", async () => {
  let count = 0
  const { bridge, api } = mock({
    getRankList: async () => {
      count++
      return []
    },
  })
  await bridge.attach(api)
  await Promise.all([bridge.scores(1), bridge.scores(2), bridge.scores(1)])
  assert.equal(count, 2)
})

test("a read-only Toy preview loads cloud progress and never attempts writes", async () => {
  const { api, saved, profile, bridge } = mock({
    isSupport: async (name) => name !== "setCloudStorage" && name !== "submitScore",
    getCloudStorage: async () => ({ [storageKey]: encode({ ...initial(), metres: 3200 }) }),
  })
  await bridge.attach(api)
  assert.equal(profile.data.metres, 3200)
  assert.equal(bridge.status, "readonly")
  profile.data.metres = 6400
  await bridge.flush()
  assert.equal(saved.length, 0)
  await assert.rejects(bridge.submit(1, 600, "逐浪 GT"))
})

test("service errors surface a safe status without including URLs or request data", async () => {
  const { serviceStatus } = await import("../src/platform/toy")
  assert.equal(serviceStatus({ type: "unsupported", message: "private contents" }), "当前环境不支持")
  assert.equal(
    serviceStatus({ type: "http_error", code: 307044, message: "private contents" }),
    "平台返回 307044",
  )
  assert.equal(serviceStatus({ type: "http_error", message: "private contents" }), "网络请求失败")
  assert.equal(serviceStatus(Error("private contents")), "未获确认")
})
