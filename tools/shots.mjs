// node tools/shots.mjs out.jpg '<json list of shots>' [width height] [columns]
import { chromium } from "playwright"
import { createServer } from "vite"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
const [out, list, w = 960, h = 540, cols = 3] = process.argv.slice(2)
const cached =
  homedir() +
  "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
const server = await createServer({
  root: process.cwd(),
  logLevel: "error",
  server: { port: 21000 + (process.pid % 20000), host: "127.0.0.1", hmr: false },
})
await server.listen()
const port = server.httpServer.address().port
const browser = await chromium.launch({
  executablePath: process.env.CHROME || (existsSync(cached) ? cached : undefined),
  args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"],
})
try {
  const page = await browser.newPage({ viewport: { width: +w, height: +h } })
  page.on(
    "console",
    (m) => ["error", "warning"].includes(m.type()) && console.log(m.type(), m.text().slice(0, 1500)),
  )
  page.on("pageerror", (e) => console.log("pageerror", e.stack))
  await page.goto(`http://127.0.0.1:${port}/tools/view.html`)
  await page.waitForFunction(() => document.title === "ready", null, { timeout: 30000 })
  const shots = []
  for (const s of JSON.parse(list)) {
    const info = await page.evaluate((s) => window.shoot(s), s)
    console.log(JSON.stringify(s), JSON.stringify(info))
    shots.push((await page.screenshot({ type: "png" })).toString("base64"))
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
