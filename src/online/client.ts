import { neutral, type Command, type Controls } from "../game/drive"
import { REJOIN_MS, type Request, type Response, type Snapshot, type Ticket } from "./protocol"

const ticketKey = "new_king_race_v1"
export function roomEndpoint() {
  const configured = import.meta.env.VITE_ROOM_URL as string | undefined
  if (configured) {
    try {
      const url = new URL(configured)
      if (url.protocol === "wss:" && !url.username && !url.password && !url.search && !url.hash)
        return url.href
    } catch {
      /* An invalid production endpoint leaves solo modes usable. */
    }
  }
  if (import.meta.env.DEV && ["localhost", "127.0.0.1"].includes(location.hostname))
    return "ws://127.0.0.1:54675/race"
  return ""
}
type JoinMessage = Extract<Request, { t: "create" | "join" | "match" | "resume" }>
export class RaceLink {
  state?: Snapshot
  slot = 0
  pending = false
  reconnecting = false
  received = 0
  private ws?: WebSocket
  private ticket?: Ticket
  private retryTimer = 0
  private watch = 0
  private visibleAt = 0
  private expires = 0
  private sent = 0
  private input = neutral()
  private seq = 0
  private started = 0
  constructor(
    readonly endpoint: string,
    private change: () => void,
    private note: (message: string) => void,
  ) {}
  tryResume() {
    if (!this.endpoint) return
    try {
      const raw = sessionStorage.getItem(ticketKey)
      if (!raw) return
      const { code, token, url } = JSON.parse(raw)
      if (url !== this.endpoint || typeof token !== "string" || typeof code !== "string") {
        sessionStorage.removeItem(ticketKey)
        return
      }
      this.ticket = { code, token }
      this.join({ t: "resume", code, token })
    } catch {
      /* Private mode may not expose sessionStorage. */
    }
  }
  join(request: JoinMessage) {
    if (!this.endpoint || this.pending || this.ws) return
    this.pending = true
    this.started = performance.now()
    this.change()
    let socket: WebSocket
    try {
      socket = new WebSocket(this.endpoint)
    } catch {
      this.stop("无法连接房间服务")
      return
    }
    this.ws = socket
    socket.onopen = () => {
      if (this.ws === socket) this.send(request)
    }
    socket.onmessage = (event) => {
      if (this.ws !== socket) return
      let msg: Response
      try {
        msg = JSON.parse(event.data)
      } catch {
        this.stop("房间数据不可用")
        return
      }
      if (msg.t === "pulse") {
        if (this.state?.stage === "lobby") this.received = performance.now()
        return
      }
      if (msg.t === "error") {
        if (this.state?.stage === "results") return
        if (msg.fatal) this.stop(msg.message)
        else this.note(msg.message)
        return
      }
      if (msg.t === "welcome") {
        this.pending = this.reconnecting = false
        this.ticket = msg.ticket
        this.slot = msg.slot
        this.seq = this.sent = 0
        this.input = neutral()
        try {
          sessionStorage.setItem(ticketKey, JSON.stringify({ ...msg.ticket, url: this.endpoint }))
        } catch {
          /* Reconnect in memory still works. */
        }
      }
      const changed = this.state?.stage !== msg.state.stage
      this.state = msg.state
      if (this.state.stage === "results") {
        this.ticket = undefined
        try {
          sessionStorage.removeItem(ticketKey)
        } catch {
          /* Already detached. */
        }
      }
      this.received = performance.now()
      if (changed || msg.t === "welcome" || msg.state.stage === "lobby" || msg.state.stage === "results")
        this.change()
    }
    const disconnected = () => {
      if (this.ws !== socket) return
      window.clearInterval(this.watch)
      this.ws = undefined
      this.pending = false
      if (this.state?.stage === "results") return
      if (!this.ticket) {
        this.stop("房间服务未连接，请检查网络")
        return
      }
      if (!this.reconnecting) this.expires = performance.now() + REJOIN_MS
      if (performance.now() > this.expires) {
        this.stop("重连超时，已离开房间")
        return
      }
      this.reconnecting = true
      this.change()
      const wait = performance.now() - this.started < 1800 ? 1100 : 480
      this.retryTimer = window.setTimeout(() => {
        if (this.ticket) this.join({ t: "resume", ...this.ticket })
      }, wait)
    }
    socket.onclose = disconnected
    // A broken mobile network can stop delivering frames before close is reported.
    this.watch = window.setInterval(() => {
      if (this.ws !== socket || document.hidden) return
      if (this.state?.stage === "results") return
      const deadline = this.pending ? 5800 : this.state?.stage === "lobby" ? 8000 : 3200
      const since = Math.max(this.visibleAt, this.pending ? this.started : this.received)
      if (performance.now() - since < deadline) return
      disconnected()
      socket.close()
    }, 500)
  }
  foreground() {
    this.visibleAt = performance.now()
  }
  send(msg: Request) {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg))
  }
  controls(input: Controls) {
    if (!this.state || this.pending || this.reconnecting || this.ws?.readyState !== WebSocket.OPEN) return
    const prev = this.input
    const now = performance.now()
    if (now - this.sent < 25) return
    if (
      now - this.sent < 120 &&
      prev.gas === input.gas &&
      prev.brake === input.brake &&
      prev.fly === input.fly &&
      prev.front === input.front &&
      prev.rear === input.rear &&
      Math.abs(prev.turn - input.turn) < 0.012
    )
      return
    this.sent = now
    this.input = { ...input }
    this.send({ t: "input", seq: ++this.seq, ...this.input })
  }
  command(c: Command) {
    this.send({ t: "cmd", c })
  }
  clearControls() {
    this.sent = -Infinity
    this.controls(neutral())
  }
  leave() {
    this.send({ t: "leave" })
    this.stop()
  }
  private stop(message?: string) {
    window.clearTimeout(this.retryTimer)
    window.clearInterval(this.watch)
    const current = this.ws
    this.ws = undefined
    current?.close()
    this.pending = this.reconnecting = false
    this.state = undefined
    this.ticket = undefined
    this.slot = 0
    try {
      sessionStorage.removeItem(ticketKey)
    } catch {
      /* local storage unavailable */
    }
    this.change()
    if (message) this.note(message)
  }
}
