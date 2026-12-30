// node tools/play.mjs out.jpg '<steps json>' [width height] [columns] [touch]
// Steps: {click:"action"} {down:"KeyW"} {up:"KeyW"} {wait:ms} {shot:1} {eval:"js"} {set:{pref:value}}
import { chromium } from "playwright"
import { createServer } from "vite"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
const [out, list, w = 1280, h = 720, cols = 2, touch] = process.argv.slice(2)
const cached =
  homedir() +
  "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
const server = await createServer({
  root: process.cwd(),
  logLevel: "error",
  server: { port: 21000 + (process.pid % 20000), host: "127.0.0.1", hmr: false, allowedHosts: true },
})
await server.listen()
const port = server.httpServer.address().port
const browser = await chromium.launch({
  executablePath: process.env.CHROME || (existsSync(cached) ? cached : undefined),
  args: [
    "--use-angle=metal",
    "--enable-gpu",
    "--ignore-gpu-blocklist",
    "--host-resolver-rules=MAP *.bilibilitoy.com 127.0.0.1",
  ],
})
try {
  const page = await browser.newPage({
    viewport: { width: +w, height: +h },
    hasTouch: !!touch,
    isMobile: !!touch,
    deviceScaleFactor: 1,
  })
  page.on(
    "console",
    (m) =>
      ["error", "warning"].includes(m.type()) &&
      console.log(m.type(), m.text().slice(0, 700), m.location().url),
  )
  page.on("pageerror", (e) => console.log("pageerror", e.stack))
  // INSETS="92,0,34,0" plays inside an App that covers those edges.
  const [top, right, bottom, left] = (process.env.INSETS || "0,0,0,0").split(",").map(Number)
  const app = `const s = { orientation: "portrait", immersive: true, viewport: {}, safeArea: ${JSON.stringify({ top, right, bottom, left })} };
    window.toy = { isSupport: async (n) => n in window.toy, getContainerState: async () => s, onContainerChange: (f) => (f(s), () => {}) }`
  await page.route("**/toy-sdk.js", (r) =>
    r.fulfill({ contentType: "text/javascript", body: process.env.INSETS ? app : "" }),
  )
  const steps = JSON.parse(list)
  if (steps[0]?.set)
    await page.addInitScript((set) => {
      const base = {
        v: 1,
        metres: 60000,
        story: 0,
        best: [0, 0, 0, 0, 0],
        day: 0,
        daily: 0,
        car: 0,
        paint: 0,
        prefs: {},
        changed: 1,
        ...set,
      }
      if (!localStorage.new_king_v1) localStorage.new_king_v1 = JSON.stringify(base)
    }, steps.shift().set)
  await page.goto(`http://${process.env.INSETS ? "play.bilibilitoy.com" : "127.0.0.1"}:${port}/`)
  await page.waitForFunction(() => performance.getEntriesByName("king-ready").length, null, {
    timeout: 30000,
  })
  await page.waitForTimeout(700)
  const shots = []
  for (const s of steps) {
    if (s.click)
      await page
        .locator(`[data-action="${s.click}"]:visible`)
        .first()
        .click({ timeout: 4000 })
        .catch((e) => console.log("click failed", s.click, e.message.split("\n")[0]))
    if (s.down) await page.keyboard.down(s.down)
    if (s.up) await page.keyboard.up(s.up)
    if (s.press) await page.keyboard.press(s.press)
    if (s.wait) await page.waitForTimeout(s.wait)
    if (s.eval) console.log(JSON.stringify(await page.evaluate(s.eval)))
    if (s.shot) shots.push((await page.screenshot({ type: "png" })).toString("base64"))
  }
  const sheet = await browser.newPage({
    viewport: { width: +w * Math.min(cols, shots.length), height: +h * Math.ceil(shots.length / cols) },
  })
  await sheet.setContent(
    `<style>*{margin:0}body{display:grid;grid-template-columns:repeat(${Math.min(cols, shots.length)},${w}px)}img{display:block}</style>` +
      shots.map((s) => `<img src="data:image/png;base64,${s}">`).join(""),
  )
  await sheet.waitForTimeout(300)
  await sheet.screenshot({ path: out, type: "jpeg", quality: 88 })
} finally {
  await browser.close()
  await server.close()
}
