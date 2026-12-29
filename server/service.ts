import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { WebSocketServer, WebSocket } from "ws"
import { RaceHub, type Peer } from "./rooms"

export const localOrigins = [
  "http://localhost:54673",
  "http://127.0.0.1:54673",
  "http://localhost:54674",
  "http://127.0.0.1:54674",
]
type Options = { port: number; host: string; origins: string[] }
export async function listen(options: Options) {
  const hub = new RaceHub()
  const http = createServer((req, res) => {
    res.setHeader("cache-control", "no-store")
    if (req.url !== "/healthz" || req.method !== "GET") {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { "content-type": "application/json" })
    res.end(JSON.stringify({ ok: true, rooms: hub.size, players: hub.active }))
  })
  const server = new WebSocketServer({ noServer: true, perMessageDeflate: false, maxPayload: 1024 })
  const allowed = new Set(options.origins)
  http.on("upgrade", (req, socket, head) => {
    if (req.url !== "/race" || !allowed.has(req.headers.origin ?? "") || server.clients.size >= 480) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n")
      return
    }
    server.handleUpgrade(req, socket, head, (ws) => server.emit("connection", ws, req))
  })
  const pulse = new Set<WebSocket>()
  server.on("connection", (ws) => {
    let count = 0,
      windowStart = Date.now(),
      welcomed = false
    const peer: Peer = {
      send(data) {
        if (ws.readyState !== WebSocket.OPEN) return
        if (ws.bufferedAmount > 131072) {
          ws.terminate()
          return
        }
        if (data.t === "welcome") welcomed = true
        ws.send(JSON.stringify(data))
        if (data.t === "error" && data.fatal) ws.close(1008, "room unavailable")
      },
      close() {
        ws.close(1000)
      },
    }
    const hello = setTimeout(() => {
      if (!welcomed) ws.close(1008, "join timeout")
    }, 8000)
    ws.on("message", (bytes, binary) => {
      if (binary) {
        ws.close(1003)
        return
      }
      const now = Date.now()
      if (now - windowStart > 1000) {
        windowStart = now
        count = 0
      }
      if (++count > 75) {
        ws.close(1008, "rate limit")
        return
      }
      let data: unknown
      try {
        data = JSON.parse(bytes.toString())
      } catch {
        ws.close(1007)
        return
      }
      hub.receive(peer, data)
      if (welcomed) clearTimeout(hello)
    })
    ws.on("pong", () => pulse.delete(ws))
    ws.on("error", () => ws.terminate())
    ws.on("close", () => {
      clearTimeout(hello)
      pulse.delete(ws)
      hub.disconnect(peer)
    })
  })
  await new Promise<void>((resolve, reject) => {
    http.once("error", reject)
    http.listen(options.port, options.host, () => {
      http.off("error", reject)
      resolve()
    })
  })
  const ticker = setInterval(() => hub.tick(), 1000 / 60)
  const keepAlive = setInterval(() => {
    for (const ws of server.clients) {
      if (pulse.has(ws)) {
        ws.terminate()
        continue
      }
      if (ws.readyState === WebSocket.OPEN) {
        pulse.add(ws)
        ws.ping()
      }
    }
  }, 5000)
  return {
    port: (http.address() as AddressInfo).port,
    async close() {
      clearInterval(ticker)
      clearInterval(keepAlive)
      hub.shutdown()
      for (const client of server.clients) client.terminate()
      server.close()
      await new Promise<void>((resolve) => http.close(() => resolve()))
    },
  }
}
