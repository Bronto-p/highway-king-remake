// Two real browsers in one room: node tools/duo.mjs out.jpg [smash]
import { chromium } from "playwright"
import { createServer } from "vite"
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
const [out, smash] = process.argv.slice(2)
const cached =
  homedir() +
  "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
const rooms = spawn(process.execPath, ["--import", "tsx", "server/main.ts"], { stdio: "inherit" })
const server = await createServer({
  root: process.cwd(),
  logLevel: "error",
  server: { port: 54673, host: "127.0.0.1", hmr: false },
})
await server.listen()
const browser = await chromium.launch({
  executablePath: process.env.CHROME || (existsSync(cached) ? cached : undefined),
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
})
const shots = []
try {
  const make = async (car, name) => {
    const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage()
    page.on(
      "console",
      (m) => ["error", "warning"].includes(m.type()) && console.log(name, m.text().slice(0, 300)),
    )
    page.on("pageerror", (e) => console.log(name, "pageerror", e.stack))
    await page.route("**/toy-sdk.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }))
    await page.addInitScript(
      (car) =>
        (localStorage.new_king_v1 = JSON.stringify({
          v: 1,
          metres: 0,
          story: 0,
          best: [0, 0, 0, 0, 0],
          day: 0,
          daily: 0,
          car,
          paint: 3,
          prefs: { cabin: false, light: car === 0 },
          changed: 1,
        })),
      car,
    )
    await page.goto("http://127.0.0.1:54673/")
    await page.waitForFunction(() => performance.getEntriesByName("king-ready").length)
    const act = (k) => page.evaluate((k) => document.querySelector(`[data-action="${k}"]`).click(), k)
    const shot = async () => shots.push((await page.screenshot({ type: "png" })).toString("base64"))
    return { page, act, shot }
  }
  const a = await make(0, "A"),
    b = await make(1, "B")
  await a.act("online")
  await a.shot()
  await a.act("net-create")
  if (smash) await a.act("net-smash:1")
  await a.shot()
  await a.act("net-open")
  await a.page.waitForSelector("#room")
  const code = await a.page.textContent("#room")
  await b.act("online")
  await b.act("net-join")
  await b.page.fill("#code", code)
  await b.act("net-enter")
  await b.page.waitForSelector("#room")
  await b.act("net-ready")
  await a.page.waitForSelector('[data-action="net-go"]:not(:disabled)')
  await a.shot()
  await a.act("net-go")
  await a.page.waitForSelector("#count.big")
  await a.page.waitForTimeout(500)
  await b.shot()
  await a.page.keyboard.down("KeyW")
  await b.page.keyboard.down("KeyW")
  await a.page.waitForTimeout(6500)
  await a.shot()
  await b.shot()
  await b.act("emotes")
  await b.act("emote-1")
  await a.page.waitForTimeout(500)
  await a.shot()
  await b.shot()
  for (const p of [a, b])
    console.log(
      await p.page.evaluate(() =>
        ["place", "far", "gauge-label", "gauge-value", "speed"]
          .map((i) => document.getElementById(i)?.textContent)
          .join(" | "),
      ),
    )
  // Losing the page must put the driver back in the same race.
  await b.page.reload()
  await b.page.waitForSelector("#speed", { timeout: 9000 })
  await b.page.waitForTimeout(600)
  await b.shot()
  console.log("rejoined", await b.page.textContent("#far"))
  const sheet = await browser.newPage({
    viewport: { width: 1688, height: 390 * Math.ceil(shots.length / 2) },
  })
  await sheet.setContent(
    "<style>*{margin:0}body{display:grid;grid-template-columns:844px 844px}img{display:block}</style>" +
      shots.map((s) => `<img src="data:image/png;base64,${s}">`).join(""),
  )
  await sheet.waitForTimeout(300)
  await sheet.screenshot({ path: out, type: "jpeg", quality: 85 })
} finally {
  await browser.close()
  await server.close()
  rooms.kill()
}
