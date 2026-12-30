// Public screenshots and timings from the packaged game: node scripts/capture.mjs
import { readFileSync, writeFileSync, existsSync } from "node:fs"
import { createServer } from "node:http"
import { once } from "node:events"
import { extname } from "node:path"
import { homedir } from "node:os"
import { unzipSync } from "fflate"
import { chromium } from "playwright"

const out = "docs/compare/m5/"
const files = unzipSync(readFileSync("release/highway-king-remake-toy.zip"))
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mp3": "audio/mpeg",
}
const server = createServer((req, res) => {
  const file = files[req.url.slice(1) || "index.html"]
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { "content-type": types[extname(req.url)] ?? types[".html"] }).end(file)
})
server.listen(0, "127.0.0.1")
await once(server, "listening")
const url = "http://127.0.0.1:" + server.address().port + "/"
const cached =
  homedir() +
  "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
const browser = await chromium.launch({
  executablePath: existsSync(chromium.executablePath()) ? undefined : cached,
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
})
const errors = []
async function open(w, h, save = {}) {
  const page = await (
    await browser.newContext({
      viewport: { width: w, height: h },
      hasTouch: w < 900,
      isMobile: w < 900,
      deviceScaleFactor: w < 900 ? 2 : 1,
    })
  ).newPage()
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()))
  await page.route("**/toy-sdk.js", (r) => r.fulfill({ contentType: "text/javascript", body: "" }))
  await page.addInitScript((save) => {
    localStorage.new_king_v1 = JSON.stringify({
      v: 1,
      metres: 60000,
      story: 0,
      best: [0, 0, 0, 0, 0],
      day: 0,
      daily: 0,
      car: 0,
      paint: 0,
      changed: 1,
      ...save,
      prefs: { cabin: true, ...save.prefs },
    })
  }, save)
  await page.goto(url)
  await page.waitForFunction(() => performance.getEntriesByName("king-ready").length)
  const act = (k) => page.evaluate((k) => document.querySelector(`[data-action="${k}"]`).click(), k)
  const shot = (name) =>
    page.screenshot({ path: out + "m5-" + name + ".jpg", type: "jpeg", quality: 84, scale: "css" })
  return { page, act, shot, close: () => page.context().close() }
}
// `node scripts/capture.mjs timings` measures only and keeps the pictures as they are.
const views = [
    [390, 844],
    [844, 390],
    [390, 420],
    [1280, 720],
  ],
  boots = []
try {
  // Timed one page at a time, before anything else is running.
  for (const [w, h] of views) {
    const g = await open(w, h, { prefs: { cabin: w !== 844, clock: 1 } })
    boots.push({
      view: w + "x" + h,
      ready: await g.page.evaluate(() =>
        Math.round(performance.getEntriesByName("king-ready")[0].startTime),
      ),
    })
    await g.close()
  }
  const jobs = views.map(([w, h]) => async () => {
    const g = await open(w, h, { prefs: { cabin: w !== 844, clock: 1 } })
    await g.page.waitForTimeout(900)
    await g.shot("menu-" + w + "x" + h)
    await g.act("mode-normal")
    await g.act("launch")
    await g.page.keyboard.down("KeyW")
    await g.page.waitForTimeout(3600)
    await g.shot("drive-" + w + "x" + h)
    await g.close()
  })
  const scenes = [
    ["story-truck", { prefs: { cabin: false } }, ["story", "chapter-1", "launch"], "KeyW", 6000],
    ["story-moto", { prefs: { cabin: false } }, ["story", "chapter-2", "launch"], "KeyW", 5200],
    ["story-drone", {}, ["story", "chapter-3", "launch", "drone"], "KeyW", 1500],
    ["rampage", { car: 3, prefs: { cabin: false, clock: 1 } }, ["mode-rampage", "launch"], "KeyW", 9500],
    [
      "flying",
      { car: 2, prefs: { cabin: false, clock: 2 } },
      ["mode-normal", "launch"],
      "KeyW",
      2600,
      "KeyF",
      2000,
    ],
    [
      "night-rain",
      { prefs: { cabin: false, clock: 3, weather: 2 } },
      ["mode-normal", "launch"],
      "KeyW",
      3500,
    ],
    ["garage", {}, ["garage", "car-2"], null, 900],
  ]
  for (const [name, save, keys, hold, wait, hold2, wait2] of scenes)
    jobs.push(async () => {
      const g = await open(1280, 720, save)
      for (const k of keys) await g.act(k)
      if (hold) await g.page.keyboard.down(hold)
      await g.page.waitForTimeout(wait)
      if (hold2) {
        await g.page.keyboard.down(hold2)
        await g.page.waitForTimeout(wait2)
      }
      await g.shot(name)
      await g.close()
    })
  if (process.argv[2] !== "timings")
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (jobs.length) await jobs.shift()()
      }),
    )
  const g = await open(1280, 720, { prefs: { cabin: false } })
  await g.act("mode-rampage")
  await g.act("launch")
  await g.page.waitForTimeout(600)
  const session = await g.page.context().newCDPSession(g.page)
  const measure = async (rate, seconds) => {
    await session.send("Emulation.setCPUThrottlingRate", { rate })
    return g.page.evaluate(
      (ms) =>
        new Promise((done) => {
          const gaps = []
          let last = performance.now(),
            start = last
          const step = (now) => {
            gaps.push(now - last)
            last = now
            if (now - start < ms) return requestAnimationFrame(step)
            const a = gaps.slice(1).sort((x, y) => x - y),
              n = a.length
            done({
              frames: n,
              fps: +((n * 1000) / a.reduce((s, x) => s + x, 0)).toFixed(1),
              p95: +a[Math.floor(n * 0.95)].toFixed(1),
              p99: +a[Math.floor(n * 0.99)].toFixed(1),
              max: +a[n - 1].toFixed(1),
            })
          }
          requestAnimationFrame(step)
        }),
      seconds * 1000,
    )
  }
  await g.page.keyboard.down("KeyW")
  const report = {
    browser: "Chromium " + browser.version(),
    date: new Date().toISOString().slice(0, 10),
    boot_ms: boots,
    driving: { cpu_1x: await measure(1, 12), cpu_4x_slower: await measure(4, 20) },
    errors,
  }
  writeFileSync(out + "measurements.json", JSON.stringify(report, null, 2) + "\n")
  console.log(JSON.stringify(report))
} finally {
  await browser.close()
  server.close()
}
