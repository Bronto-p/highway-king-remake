// Optional, isolated browser smoke tests. No personal browser profile or live account.
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createServer } from "node:http"
import { once } from "node:events"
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
async function run(engine, name, origin) {
  const browser = await engine.launch({ headless: true })
  try {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
      locale: "zh-CN",
    })
    const page = await ctx.newPage()
    page.setDefaultTimeout(10000)
    const errors = [],
      requests = []
    page.on("pageerror", (e) => errors.push(e.message))
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 140))
    })
    page.on("request", (r) => requests.push(new URL(r.url()).pathname))
    await page.route("**/toy-sdk.js", (route) =>
      route.fulfill({ contentType: "text/javascript", body: "(" + installFixture.toString() + ")()" }),
    )
    await page.goto(origin)
    const frame = page.frameLocator("iframe")
    const ui = (action) => frame.locator('[data-action="' + action + '"]')
    const button = (kind) => frame.locator('[data-control="' + kind + '"]')
    const tapped = async (action) =>
      action === "resume" ? frame.locator("button.primary[data-action=resume]").tap() : ui(action).tap()
    const ready = async () => {
      await frame.locator('[data-screen="home"]').waitFor()
    }
    await ready()
    assert.ok(!requests.some((p) => p.endsWith(".mp3")))
    const sim = page.frames().find((f) => f.url().startsWith(origin + prefix))
    const bounds = async (phase) => {
      const result = await sim.evaluate(() => {
        const cs = getComputedStyle(document.documentElement)
        const val = (k) => parseFloat(cs.getPropertyValue("--" + k)) || 0
        const safe = [val("left"), val("top"), innerWidth - val("right"), innerHeight - val("bottom")]
        const boxes = Array.from(document.querySelectorAll("main button:not([disabled])"), (b) =>
          b.getBoundingClientRect(),
        ).filter((b) => b.width > 0)
        return {
          safe,
          n: boxes.length,
          violations: boxes.filter(
            (b) =>
              b.left < safe[0] - 1 ||
              b.top < safe[1] - 1 ||
              b.right > safe[2] + 1 ||
              b.bottom > safe[3] + 1,
          ).length,
          overlaps: boxes.filter((a, i) =>
            boxes
              .slice(i + 1)
              .some(
                (b) =>
                  a.left < b.right - 1 &&
                  b.left < a.right - 1 &&
                  a.top < b.bottom - 1 &&
                  b.top < a.bottom - 1,
              ),
          ).length,
        }
      })
      assert.ok(result.n >= 5)
      assert.equal(
        result.violations + result.overlaps,
        0,
        name + " " + phase + " " + JSON.stringify(result),
      )
      return result
    }
    const port = await bounds("portrait home")
    assert.equal(port.safe[1], 48)
    await tapped("start")
    await bounds("portrait race")
    const center = async (el) => {
      const p = await el.boundingBox()
      assert.ok(p)
      return { x: p.x + p.width / 2, y: p.y + p.height / 2 }
    }
    const gas = await center(button("gas")),
      wheel = await center(button("wheel"))
    let multi = false
    if (name === "chromium") {
      const pageSession = await ctx.newCDPSession(page)
      const touch = (type, touchPoints) =>
        pageSession.send("Input.dispatchTouchEvent", { type, touchPoints })
      const a = { ...gas, id: 1 },
        b = { ...wheel, x: wheel.x + 20, id: 2 }
      await touch("touchStart", [a])
      await touch("touchStart", [a, b])
      await frame.locator("[data-control=wheel].down").waitFor()
      await frame.locator("[data-control=gas].down").waitFor()
      await touch("touchMove", [a, { ...b, x: b.x + 16 }])
      await touch("touchCancel", [])
      assert.equal(await frame.locator("[data-control].down").count(), 0)
      multi = true
    }
    for (let i = 0; i < 6; i++) {
      await page.mouse.move(gas.x, gas.y)
      await page.mouse.down()
      await page.mouse.move(wheel.x, wheel.y, { steps: 5 })
      assert.equal(await frame.locator("[data-control=gas].down").count(), 1)
      await page.mouse.up()
      assert.equal(await frame.locator("[data-control].down").count(), 0)
    }
    assert.ok(requests.some((p) => p.endsWith("/audio/tidal-drive.mp3")))
    await tapped("pause")
    await tapped("settings")
    await tapped("latch")
    await tapped("lefty")
    await tapped("tab-data")
    await tapped("orientation")
    await page.setViewportSize({ width: 844, height: 390 })
    await sim.waitForFunction(() => innerWidth > innerHeight)
    await tapped("back")
    await tapped("resume")
    const land = await bounds("landscape race")
    assert.equal(land.safe[0], 38)
    assert.ok((await center(button("gas"))).x < (await center(button("wheel"))).x)
    await button("gas").tap()
    await frame.locator('[data-control="gas"][aria-pressed="true"]').waitFor()
    await sim.waitForFunction(() => Number(document.getElementById("speed")?.textContent) > 8)
    await button("brake").tap()
    assert.equal(await button("gas").getAttribute("aria-pressed"), "false")
    await button("gas").tap()
    await tapped("pause")
    await tapped("resume")
    assert.equal(await frame.locator("[data-control].down").count(), 0)
    assert.deepEqual(errors, [])
    console.log(
      JSON.stringify({
        name,
        version: browser.version(),
        portrait: port,
        landscape: land,
        drags: 6,
        multi,
        latchedBrake: true,
        errors,
      }),
    )
  } finally {
    await browser.close()
  }
}

server.listen(0, "127.0.0.1")
await once(server, "listening")
try {
  const origin = "http://127.0.0.1:" + server.address().port
  for (const [name, engine] of Object.entries({ chromium, webkit })) await run(engine, name, origin)
} finally {
  server.closeAllConnections()
  server.close()
}
