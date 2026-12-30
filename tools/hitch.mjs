// Main-thread stalls longer than 50 ms while opening each vehicle and story.
import { chromium } from "playwright"
import { createServer } from "vite"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
const cached = homedir() + "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
const server = await createServer({ root: process.cwd(), logLevel: "error", server: { port: 21000 + (process.pid % 20000), host: "127.0.0.1", hmr: false } })
await server.listen()
const browser = await chromium.launch({ executablePath: process.env.CHROME || (existsSync(cached) ? cached : undefined), args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] })
try {
  const page = await browser.newPage({ viewport: { width: 844, height: 390 } })
  await page.route("**/toy-sdk.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }))
  await page.addInitScript(() => {
    localStorage.new_king_v1 = JSON.stringify({ v: 1, metres: 60000, story: 0, best: [0, 0, 0, 0, 0], day: 0, daily: 0, car: 0, paint: 0, prefs: {}, changed: 1 })
    window.gaps = []
    let last = performance.now()
    const f = (t) => { if (t - last > 50) window.gaps.push(Math.round(t - last)); last = t; requestAnimationFrame(f) }
    requestAnimationFrame(f)
  })
  await page.goto(`http://127.0.0.1:${server.httpServer.address().port}/`)
  await page.waitForFunction(() => performance.getEntriesByName("king-ready").length)
  await page.waitForTimeout(900)
  const boot = await page.evaluate(() => performance.getEntriesByType("mark").filter((m) => m.name.startsWith("king")).map((m) => m.name + " " + Math.round(m.startTime)))
  console.log(boot.join(", "))
  const throttle = Number(process.argv[2] ?? 4)
  const cdp = await page.context().newCDPSession(page)
  const act = (k) => page.evaluate((k) => document.querySelector(`[data-action="${k}"]`).click(), k)
  await act("mode-rampage")
  await act("launch")
  await page.waitForTimeout(800)
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle })
  await page.evaluate(() => { window.gaps.length = 0; window.all = []; let l = performance.now(); const f = (t) => { window.all.push(t - l); l = t; requestAnimationFrame(f) }; requestAnimationFrame(f) })
  await page.keyboard.down("KeyW")
  await page.waitForTimeout(40000)
  console.log(await page.evaluate(() => {
    const a = window.all.slice(1).sort((x, y) => x - y), n = a.length
    return JSON.stringify({ frames: n, fps: +(n / 40).toFixed(1), median: a[n >> 1].toFixed(1), p95: a[Math.floor(n * .95)].toFixed(1), p99: a[Math.floor(n * .99)].toFixed(1), max: a[n - 1].toFixed(0), over50: window.gaps.length, km: document.getElementById("far").textContent, road: document.getElementById("place").textContent })
  }))
} finally {
  await browser.close()
  await server.close()
}
