import { encode, parseProgress, Profile, storageKey, scoreCap } from "../game/profile"
import { dayKey } from "../game/events"
import { clamp } from "../game/road"

type SafeArea = Record<"top" | "right" | "bottom" | "left", number>
type Orientation = "portrait" | "landscape" | "auto"
type Container = {
  safeArea: SafeArea
  viewport: { width: number; height: number }
  orientation: Orientation
  immersive: boolean
}
type ModeRequest = { orientation: Orientation; immersive: boolean }
export type Rank = { rank: number; nickname: string; score: number }
export interface Toy {
  isSupport(name: string): Promise<boolean>
  setCloudStorage(items: Record<string, string>): Promise<void>
  getCloudStorage(keys: string[]): Promise<Record<string, string>>
  submitScore(req: { score: number; board: number; scoreNote: string }): Promise<{ score: number }>
  getRankList(req: { board: number; period: "all" | "day"; limit: number }): Promise<Rank[]>
  onContainerChange(listener: (value: Container) => void): () => void
  getContainerState(): Promise<Container>
  setContainerMode(request: ModeRequest): Promise<void>
}
declare global {
  interface Window {
    toy?: Toy
  }
}
const timeout = <T>(promise: Promise<T>, ms = 4200) =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(Error("平台响应超时")), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
// Show only a short, allow-listed service status. Host errors can contain private request data.
export function serviceStatus(error: unknown) {
  const x = error as { message?: unknown; code?: unknown; name?: unknown; type?: unknown }
  const detail = [x?.type, x?.code, x?.message, x?.name].join(" ")
  if (/read.only|预览.*只读|preview.*write/i.test(detail)) return "预览只读"
  if (/未发布|not.published|无效.*toy|没有.*toy/i.test(detail)) return "暂无正式作品"
  if (/存档版本/i.test(detail)) return "存档版本不兼容"
  if (/invalid.param|参数.*误/i.test(detail)) return "平台参数无效"
  if (/user.denied|拒绝授权/i.test(detail)) return "未授权"
  if (/unsupported|不支持/i.test(detail)) return "当前环境不支持"
  if (/unauthorized|not.logged|未登录/i.test(detail)) return "需登录"
  if (/timeout|超时/i.test(detail)) return "请求超时"
  if (/unavailable|未开通/i.test(detail)) return "服务不可用"
  if (/not.found|不存在/i.test(detail)) return "暂无数据源"
  const code = String(x?.code ?? "")
  if (/^-?\d{1,9}$/.test(code)) return "平台返回 " + code
  if (/http.error|network|网络/i.test(detail)) return "网络请求失败"
  if (/jsb.error|bridge|channel/i.test(detail)) return "宿主未响应"
  if (/not.allow|权限|forbidden|denied|blocked/i.test(detail)) return "未开放"
  if (/internal.error|server.error|服务异常/i.test(detail)) return "服务异常"
  return x?.name === "ToyError" ? "平台未确认" : "未获确认"
}
type WriteState = "readonly" | "local" | "syncing" | "synced" | "pending"
type Signals = {
  save: (status: WriteState) => void
  state: (v: Container) => void
  notify: (msg: string) => void
}

// SDK support varies by capability. A missing or late bridge must never block driving.
export class ToyBridge {
  status: WriteState = "local"
  container?: Container
  canRank = false
  rankRead = false
  cloudRead = false
  rankStatus = ""
  cloudStatus = ""
  readonly preview = typeof location !== "undefined" && /^\/toy\/preview(?:\/|$)/.test(location.pathname)
  private mayWrite = false
  canSubmit = false
  canRotate = false
  private sdk?: Toy
  private off?: () => void
  private initialized = false
  private writable = false
  private writing = false
  private dirty = false
  private lastSaved = ""
  private pendingMode?: ModeRequest
  private boardCache = new Map<number, { time: number; rows: Rank[] }>()
  private loading = new Map<number, Promise<Rank[]>>()
  constructor(
    readonly profile: Profile,
    private ui: Signals,
  ) {}
  private statusTo(status: WriteState) {
    this.status = status
    this.ui.save(status)
  }
  async attach(sdk: Toy) {
    if (this.initialized) return
    this.initialized = true
    this.sdk = sdk
    const supports = async (key: keyof Toy) => {
      if (typeof sdk[key] !== "function") return false
      try {
        return await timeout(sdk.isSupport(key), 2000)
      } catch {
        return false
      }
    }
    const capabilities = await Promise.all(
      (
        [
          "onContainerChange",
          "getContainerState",
          "setContainerMode",
          "getRankList",
          "submitScore",
          "getCloudStorage",
          "setCloudStorage",
        ] as const
      ).map(supports),
    )
    const [listen, read, rotate, rank, submit, load, save] = capabilities
    this.canRank = rank
    this.canSubmit = submit && !this.preview
    this.mayWrite = save && !this.preview
    if (listen) {
      try {
        this.off = sdk.onContainerChange((state) => this.accept(state))
      } catch {
        this.off = undefined
      }
    }
    this.canRotate = rotate && !!this.off
    if (read) {
      try {
        const state = await timeout(sdk.getContainerState())
        if (!this.container) this.accept(state)
      } catch {
        /* Web has no App container. */
      }
    }
    if (!load) {
      this.statusTo("local")
      return
    }
    await this.restore()
  }
  private accept(value: Container) {
    if (!value?.safeArea) return
    this.container = value
    this.ui.state(value)
    const pending = this.pendingMode
    if (
      pending &&
      value.immersive === pending.immersive &&
      (pending.orientation === "auto" || value.orientation === pending.orientation)
    ) {
      this.pendingMode = undefined
      this.ui.notify("容器已切换")
    }
  }
  async rotate(mode: ModeRequest) {
    if (!this.sdk || !this.canRotate) {
      this.ui.notify("请在 B 站 App 中切换方向")
      return
    }
    this.pendingMode = mode
    try {
      await timeout(this.sdk.setContainerMode(mode))
      if (this.pendingMode === mode)
        setTimeout(() => {
          if (this.pendingMode === mode) {
            this.pendingMode = undefined
            this.ui.notify("未收到容器切换确认")
          }
        }, 2300)
    } catch {
      if (this.pendingMode === mode) {
        this.pendingMode = undefined
        this.ui.notify("当前容器不能切换方向")
      }
    }
  }
  private async restore() {
    if (!this.sdk) return
    this.statusTo("syncing")
    try {
      const data = await timeout(this.sdk.getCloudStorage([storageKey]))
      this.cloudRead = true
      this.cloudStatus = ""
      const raw = data[storageKey]
      const cloud = parseProgress(raw)
      if (raw && !cloud) throw Error("存档版本不兼容")
      if (cloud) this.profile.merge(cloud)
      if (!this.mayWrite) {
        this.statusTo("readonly")
        return
      }
      this.writable = true
      this.lastSaved = raw ?? encode(this.profile.data)
      if (!raw && (this.profile.data.metres || this.profile.data.changed)) this.lastSaved = ""
      if (this.lastSaved !== encode(this.profile.data)) {
        await this.flush()
        return
      }
      this.statusTo(raw ? "synced" : "local")
    } catch (error) {
      this.cloudStatus = serviceStatus(error)
      this.statusTo("pending")
    }
  }
  async retry() {
    if (!this.sdk || this.status === "syncing") return
    if (!this.writable && this.status === "pending") return this.restore()
    if (this.writable) return this.flush()
  }
  async flush() {
    this.dirty = true
    if (!this.sdk || !this.writable || this.writing) return
    this.writing = true
    try {
      while (this.dirty) {
        this.dirty = false
        const value = encode(this.profile.data)
        if (value === this.lastSaved) continue
        this.statusTo("syncing")
        await timeout(this.sdk.setCloudStorage({ [storageKey]: value }))
        this.lastSaved = value
        this.statusTo("synced")
      }
    } catch {
      this.dirty = true
      this.statusTo("pending")
    } finally {
      this.writing = false
    }
  }
  async scores(board: number, refresh = false): Promise<Rank[]> {
    if (!this.sdk || !this.canRank) throw Error("请从 B 站 Toy 进入，查看平台排行")
    const cache = this.boardCache.get(board)
    if (
      cache &&
      (board !== 4 || dayKey(cache.time) === dayKey()) &&
      Date.now() - cache.time < (refresh ? 4000 : 45000)
    )
      return cache.rows
    const current = this.loading.get(board)
    if (current) return current
    const request = timeout(this.sdk.getRankList({ board, period: board === 4 ? "day" : "all", limit: 20 }))
    this.loading.set(board, request)
    try {
      const rows = await request
      if (!Array.isArray(rows)) throw Error("暂时无法读取榜单")
      this.rankRead = true
      this.rankStatus = ""
      if (this.loading.get(board) === request) this.boardCache.set(board, { time: Date.now(), rows })
      return rows
    } catch (error) {
      this.rankStatus = serviceStatus(error)
      throw error
    } finally {
      if (this.loading.get(board) === request) this.loading.delete(board)
    }
  }
  async submit(board: number, score: number, car: string) {
    if (!this.sdk || !this.canSubmit) throw Error("当前平台不支持上榜")
    const value = await timeout(
      this.sdk.submitScore({ board, score: clamp(Math.round(score), 0, scoreCap), scoreNote: car }),
      30000,
    )
    if (!Number.isInteger(value?.score)) throw Error("上榜未确认")
    this.loading.delete(board)
    this.boardCache.delete(board)
    return value.score
  }
  dispose() {
    this.off?.()
    this.off = undefined
  }
}

export function connect(bridge: ToyBridge) {
  const attach = () => {
    if (
      window.toy &&
      (window.top !== window || /(^|\.)(bilibilitoy|bilibili)\.com$/.test(location.hostname))
    )
      void bridge.attach(window.toy)
  }
  const script = document.querySelector<HTMLScriptElement>("script[src*='toy-sdk.js']")
  script?.addEventListener("load", attach, { once: true })
  attach()
  window.addEventListener("pagehide", (e) => {
    if (!e.persisted) bridge.dispose()
  })
}
