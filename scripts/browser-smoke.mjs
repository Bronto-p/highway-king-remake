// Optional, isolated browser smoke tests. No personal browser profile or live account.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createServer } from "node:http"
import { once } from "node:events"
import { existsSync } from "node:fs"
import { homedir } from "node:os"
import { extname } from "node:path"
import { unzipSync } from "fflate"
import { chromium, webkit } from "playwright"

const files = unzipSync(readFileSync(new URL("../release/highway-king-remake-toy.zip", import.meta.url)))
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mp3": "audio/mpeg",
}
const prefix = "/toy/isolated-test/"
const server = createServer((req, res) => {
  if (req.url === "/") {
    res.writeHead(200, { "content-type": types[".html"] })
    res.end(
      `<meta name="viewport" content="width=device-width, initial-scale=1"><style>*{margin:0;border:0}iframe{display:block;width:100%;height:100%}</style><iframe src="${prefix}index.html"></iframe>`,
    )
    return
  }
  const name = req.url?.startsWith(prefix) ? req.url.slice(prefix.length) : ""
  const file = Object.hasOwn(files, name) && files[name]
  if (!file) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, {
    "content-type": types[extname(name)] ?? "application/octet-stream",
    "content-length": file.length,
  })
  res.end(file)
})

// Test-only contract fixture for an App container. It is never placed in dist or the ZIP.
function installFixture() {
  let listener = () => {}
  let state = {
    orientation: "portrait",
    immersive: true,
    safeArea: { top: 48, right: 6, left: 6, bottom: 28 },
    viewport: { width: 390, height: 844 },
  }
  const save = {}
  window.coverEdges = (top, bottom) => {
    state = { ...state, safeArea: { ...state.safeArea, top, bottom } }
    listener(state)
  }
  window.toy = {
    isSupport: async (name) => typeof window.toy[name] === "function",
    getContainerState: async () => state,
    onContainerChange: (cb) => {
      listener = cb
      cb(state)
      return () => {}
    },
    setContainerMode: async (req) => {
      state = { ...state, ...req, safeArea: { left: 38, right: 38, top: 14, bottom: 21 } }
      listener(state)
    },
    getCloudStorage: async () => ({ ...save }),
    setCloudStorage: async (data) => {
      Object.assign(save, data)
    },
    getRankList: async () => [],
  }
}
const shapes = [
  ["tall", 390, 844],
  ["wide", 844, 390],
  ["half", 390, 420],
  ["desk", 1280, 720],
  // Upright phones with the App's buttons over the top, as its publishing page shows them.
  ["app", 375, 732, 92, 0],
  ["small app", 375, 667, 80, 20],
]
async function run(engine, name, origin) {
  const parts = [shapes.slice(0, 1), shapes.slice(1, 2), shapes.slice(2, 4), shapes.slice(4), "hands", null]

  // A machine may hold another Chromium build than the one this Playwright version asks for.
  const cached =
    homedir() +
    "/Library/Caches/ms-playwright/chromium-1243/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
  const executablePath =
    name === "chromium" && !existsSync(engine.executablePath()) && existsSync(cached) ? cached : undefined
  const browser = await engine.launch({ headless: true, executablePath })
  try {
    const done = await Promise.all(parts.map((part) => check(browser, name, origin, part)))
    console.log(
      JSON.stringify({
        name,
        version: browser.version(),
        trips: done.reduce((n, x) => n + x, 0),
        errors: 0,
        faults: 0,
      }),
    )
  } finally {
    await browser.close()
  }
}
// Either sweeps the layout of some screen shapes, or exercises the controls.
async function check(browser, name, origin, part) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    locale: "zh-CN",
  })
  const page = await ctx.newPage()
  page.setDefaultTimeout(15000)
  const errors = [],
    faults = [],
    requests = []
  page.on("pageerror", (e) => errors.push(e.message))
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 200))
  })
  page.on("request", (r) => requests.push(new URL(r.url()).pathname))
  await page.route("**/toy-sdk.js", (route) =>
    route.fulfill({ contentType: "text/javascript", body: "(" + installFixture.toString() + ")()" }),
  )
  await page.goto(origin)
  const frame = page.frameLocator("iframe")
  await frame.locator('[data-screen="home"]').waitFor()
  assert.ok(!requests.some((p) => p.endsWith(".mp3")), "music must not delay the first screen")
  const sim = page.frames().find((f) => f.url().startsWith(origin + prefix))
  const act = (action) => frame.locator(`[data-action="${action}"]:visible`).first().tap()
  const control = (kind) => frame.locator(`[data-control="${kind}"]:visible`).first()
  const down = () => frame.locator("[data-control].down").count()
  // Nothing may leave the safe area, and no two buttons may cover each other.
  const bounds = async (phase) => {
    const result = await sim.evaluate(async () => {
      const entering = document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1)
      await Promise.allSettled(entering.map((a) => a.finished))
      const stage = document.getElementById("stage"),
        turned = stage.classList.contains("turned")
      const cs = getComputedStyle(stage)
      const val = (k) => parseFloat(cs.getPropertyValue("--sdk-" + k)) || 0
      const inset = turned
        ? { left: val("bottom"), top: val("left"), right: val("top"), bottom: val("right") }
        : { left: val("left"), top: val("top"), right: val("right"), bottom: val("bottom") }
      const list = [
        ...document.querySelectorAll("#app button, #app .wheel, #app .shift, #app .mirror, #app .info"),
      ]
        .filter((el) => {
          // Rows scrolled out of a panel are not on the screen.
          const body = el.closest(".body")?.getBoundingClientRect(),
            r = el.getBoundingClientRect()
          return (
            el.checkVisibility() &&
            (!body ||
              (r.top >= body.top - 1 &&
                r.bottom <= body.bottom + 1 &&
                r.left >= body.left - 1 &&
                r.right <= body.right + 1))
          )
        })
        .map((el) => ({
          el,
          name: el.dataset.action ?? el.dataset.control ?? el.className,
          r: el.getBoundingClientRect(),
        }))
      const out = list.filter(
        ({ r }) =>
          r.left < inset.left - 1 ||
          r.top < inset.top - 1 ||
          r.right > innerWidth - inset.right + 1 ||
          r.bottom > innerHeight - inset.bottom + 1,
      )
      const over = []
      list.forEach((a, i) => {
        for (const b of list.slice(i + 1))
          if (
            !a.el.contains(b.el) &&
            !b.el.contains(a.el) &&
            a.r.left < b.r.right - 1 &&
            b.r.left < a.r.right - 1 &&
            a.r.top < b.r.bottom - 1 &&
            b.r.top < a.r.bottom - 1
          )
            over.push(a.name + "+" + b.name)
      })
      return { n: list.length, out: out.map((x) => x.name), over }
    })
    assert.ok(result.n >= 1, phase)
    if (result.out.length + result.over.length)
      faults.push([phase, ...result.out.map((x) => x + " outside"), ...result.over].join(" | "))
  }
  const center = async (kind) => {
    const p = await control(kind).boundingBox()
    return { x: p.x + p.width / 2, y: p.y + p.height / 2 }
  }
  const resize = async (width, height, top = 48, bottom = 28) => {
    await page.setViewportSize({ width, height })
    await sim.evaluate(([a, b]) => window.coverEdges(a, b), [top, bottom])
    await sim.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, [width, height])
    await page.waitForTimeout(120)
  }
  const trips = [
    ["mode-normal", []],
    ["mode-rampage", []],
    ["mode-daily", []],
    ...[0, 1, 2, 3].map((i) => ["story", ["chapter-" + i]]),
  ]
  let checked = 0
  for (const [shape, w, h, top, bottom] of Array.isArray(part) ? part : []) {
    await resize(w, h, top, bottom)
    await bounds(shape + " home")
    // Every trip on the phone shapes that matter most, one of each control set on the others.
    for (const [first, rest] of shape === "tall" || shape === "wide"
      ? trips
      : [trips[0], trips[5], trips[6]]) {
      await act(first)
      for (const k of rest) await act(k)
      await bounds(shape + " ready " + first + rest)
      await act("launch")
      await frame.locator("#speed").waitFor()
      await page.waitForTimeout(60)
      await bounds(shape + " drive " + first + rest)
      await act("pause")
      await page.waitForTimeout(260)
      await bounds(shape + " pause")
      await act("home")
      checked++
    }
  }
  if (part === "hands")
    for (const lefty of [false, true]) {
      if (lefty) {
        await act("settings")
        await act("lefty")
        await act("back")
      }
      for (const car of [1, 2]) {
        await act("garage")
        await act("car-" + car)
        await act("equip")
        for (const [shape, w, h, top, bottom] of shapes) {
          await resize(w, h, top, bottom)
          await act("mode-normal")
          await act("launch")
          await bounds([shape, "car", car, lefty ? "left" : "right"].join(" "))
          await act("pause")
          await act("home")
          checked++
        }
      }
    }
  const verdict = async () => {
    assert.deepEqual({ errors, faults }, { errors: [], faults: [] })
    await ctx.close()
    return checked
  }
  if (part) return verdict()
  // The flying car brings its own button.
  await resize(390, 420)
  await act("garage")
  await act("car-2")
  await act("equip")
  await act("mode-normal")
  await act("launch")
  await bounds("half sky")

  await resize(390, 844)
  const gas = await center("gas"),
    wheel = await center("wheel")
  if (name === "chromium") {
    const session = await ctx.newCDPSession(page)
    const touch = (type, touchPoints) => session.send("Input.dispatchTouchEvent", { type, touchPoints })
    const a = { ...gas, id: 1 },
      b = { ...wheel, x: wheel.x + 40, id: 2 }
    await touch("touchStart", [a])
    await touch("touchStart", [a, b])
    await frame.locator(".wheel.down").waitFor()
    await frame.locator("[data-control=gas].down").waitFor()
    await touch("touchMove", [a, { ...b, x: b.x + 16 }])
    await touch("touchCancel", [])
    assert.equal(await down(), 0)
  }
  for (let i = 0; i < 4; i++) {
    await page.mouse.move(gas.x, gas.y)
    await page.mouse.down()
    await page.mouse.move(wheel.x, wheel.y, { steps: 4 })
    assert.equal(await frame.locator("[data-control=gas].down").count(), 1)
    await page.mouse.up()
    assert.equal(await down(), 0)
  }
  assert.ok(requests.some((p) => p.endsWith("/audio/tidal-drive.mp3")))
  await act("pause")
  await act("settings")
  await act("latch")
  await act("lefty")
  await act("turn:1")
  await sim.waitForFunction(() => document.getElementById("stage").classList.contains("turned"))
  await act("back")
  await act("resume")
  await bounds("forced landscape, left handed")
  await control("gas").tap()
  await frame.locator('[data-control="gas"][aria-pressed="true"]').waitFor()
  await sim.waitForFunction(() => Number(document.getElementById("speed")?.textContent) > 8)
  await control("brake").tap()
  assert.equal(await control("gas").getAttribute("aria-pressed"), "false")
  await act("pause")
  await act("park")
  await frame.locator(".result").waitFor()
  await bounds("result")
  return verdict()
}

server.listen(0, "127.0.0.1")
await once(server, "listening")
try {
  const origin = "http://127.0.0.1:" + server.address().port
  await run(chromium, "chromium", origin)
  if (existsSync(webkit.executablePath())) await run(webkit, "webkit", origin)
  else console.log("webkit SKIPPED: not installed on this machine")
} finally {
  server.closeAllConnections()
  server.close()
}
