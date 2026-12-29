import { listen, localOrigins } from "./service"

const host = process.env.HOST ?? "127.0.0.1"
const port = Number(process.env.PORT ?? 54675)
const allowed = process.env.ALLOWED_ORIGINS?.split(",")
  .map((x) => x.trim())
  .filter(Boolean)
if (!allowed?.length && host !== "127.0.0.1" && host !== "localhost" && host !== "::1")
  throw Error("Set ALLOWED_ORIGINS for non-loopback hosting")
const server = await listen({ host, port, origins: allowed?.length ? allowed : localOrigins })
console.log("潮汐公路 · WebSocket " + host + ":" + server.port + "/race")
let stopping = false
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, () => {
    if (!stopping) {
      stopping = true
      void server.close()
    }
  })
