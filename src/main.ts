import "./ui/style.css"
import "./ui/events.css"
import "./online/room.css"
import { RaceLink, roomEndpoint } from "./online/client"
import { RaceMotion } from "./online/motion"
import { onlinePanel, onlinePause, type Pane } from "./online/panel"
import { defaults } from "./online/protocol"
import { Motor } from "./game/audio"
import { Drive, STEP, type DriveEvent } from "./game/drive"
import { district, DISTANCE } from "./game/road"
import { cars, chapters, counter, dayKey, entry, eventFor, finishes, modes, type Mode } from "./game/events"
import { Profile, picked, type Award } from "./game/profile"
import { ToyBridge, connect } from "./platform/toy"
import { World } from "./view/scene"
import { Controller } from "./ui/input"
import { hud, meter, pause, settings, timeLabel } from "./ui/screens"
import { lobby, choices, storyList, brief, garage, platformOptions, ranking, result } from "./ui/events"

const root = document.querySelector<HTMLElement>("#app")!
const canvas = document.querySelector<HTMLCanvasElement>("#world")!
const fx = document.querySelector<HTMLElement>("#fx")!
const toast = document.createElement("output")
toast.className = "toast"
toast.hidden = true
document.body.append(toast)
const motor = new Motor()
const profile = new Profile()
const prefs = () => profile.data.prefs
type Screen =
  | "home"
  | "drive"
  | "pause"
  | "settings"
  | "finish"
  | "events"
  | "chapters"
  | "brief"
  | "garage"
  | "rank"
  | "network"
let screen: Screen = "home",
  last: Screen = "home",
  mode: Mode = "sprint"
let chapter = 0,
  car = 0,
  paint = 0,
  board = 1
let award: Award | undefined
const setup = () => new Drive(entry(mode, chapter, picked(profile.data), prefs().rain))
let d = setup(),
  preview = d
performance.mark("tidal-init")
const world = new World(canvas, d)
performance.mark("tidal-world")
const controls = new Controller(
  root,
  () => screen === "drive",
  action,
  () => prefs().latch,
)
let clock = performance.now(),
  debt = 0,
  messageTime = 0,
  message = "",
  toastTimer = 0,
  radioUntil = 0,
  radioPlayed = false
let labels: Record<string, HTMLElement> = {}
let submitBusy = false
const bridge = new ToyBridge(profile, {
  save: (status) => {
    controls.reconcile()
    if (status !== "syncing") {
      motor.music = prefs().music
      motor.enabled = prefs().audio
      world.quality(prefs().auto)
      if (screen === "home") show("home")
      if (
        screen === "finish" &&
        award &&
        bridge.canSubmit &&
        !document.getElementById("upload") &&
        !submitBusy
      )
        show("finish")
    }
    renderPlatform()
  },
  state: (value) => {
    const style = document.documentElement.style
    for (const name of ["top", "right", "bottom", "left"] as const) {
      const inset = Number(value.safeArea[name])
      if (Number.isFinite(inset)) style.setProperty("--" + name, Math.max(0, inset) + "px")
    }
    controls.clear()
    world.resize()
    renderPlatform()
  },
  notify,
})
const net = new RaceLink(roomEndpoint(), networkUpdate, notify)
const rules = defaults()
let pane: Pane = "index"
let motion: RaceMotion | undefined
let place = 1
function networkUpdate() {
  const s = net.state
  if (s && (s.stage === "racing" || s.stage === "countdown")) {
    if (!motion || motion.code !== s.code) {
      motion?.dispose()
      motion = new RaceMotion(world, s, net.slot)
      d = motion.drive
      messageTime = radioUntil = 0
      radioPlayed = false
      show("drive")
    }
    return
  }
  motion?.dispose()
  motion = undefined
  show("network")
}
function networkAction(key: string) {
  const outfit = { car: profile.data.car, paint: profile.data.paint }
  switch (key) {
    case "network":
      pane = "index"
      show("network")
      break
    case "net-create":
      pane = "create"
      show("network")
      break
    case "net-join":
      pane = "join"
      show("network")
      document.getElementById("code")?.focus()
      break
    case "net-match":
      net.join({ t: "match", ...outfit })
      break
    case "net-weather":
      rules.rain = !rules.rain
      show("network")
      break
    case "net-flow":
      rules.flow = (rules.flow + 1) % 3
      show("network")
      break
    case "net-open":
      net.join({ t: "create", ...rules, ...outfit })
      break
    case "net-enter": {
      const code = (document.getElementById("code") as HTMLInputElement)?.value.trim()
      if (!/^\d{6}$/.test(code)) {
        notify("请输入六位房间号")
        return
      }
      net.join({ t: "join", code, ...outfit })
      break
    }
    case "net-ready":
      net.send({ t: "ready", ready: !net.state?.players.find((p) => p.slot === net.slot)?.ready })
      break
    case "net-go":
      net.send({ t: "go" })
      break
    case "net-home":
      net.leave()
      show("home")
      break
    case "net-leave":
      pane = "index"
      net.leave()
      break
  }
}
function renderPlatform() {
  const el = document.querySelector("#platform")
  if (el) el.outerHTML = platformOptions(profile, bridge)
}
function notify(text: string) {
  clearTimeout(toastTimer)
  toast.textContent = text
  toast.hidden = false
  toastTimer = window.setTimeout(() => {
    toast.hidden = true
  }, 2400)
}
function canChangeWeather() {
  return mode !== "daily" && mode !== "story"
}
function settingsPage() {
  return settings(prefs(), d.config.rain, canChangeWeather(), platformOptions(profile, bridge))
}
function show(next: Screen) {
  if (next === "settings" && screen === "settings") {
    const template = document.createElement("template")
    template.innerHTML = settingsPage()
    for (const label of template.content.querySelectorAll<HTMLElement>("[data-action] strong")) {
      const name = label.parentElement!.dataset.action
      const active = root.querySelector('[data-action="' + name + '"] strong')
      if (active) active.innerHTML = label.innerHTML
    }
    return
  }
  controls.clear()
  motor.stop()
  fpsFrames = fpsTime = 0
  screen = next
  debt = 0
  clock = performance.now()
  root.dataset.screen = screen
  switch (next) {
    case "home":
      d = setup()
      root.innerHTML = lobby(d)
      break
    case "events":
      root.innerHTML = choices(mode)
      break
    case "chapters":
      root.innerHTML = storyList(profile.data)
      break
    case "brief":
      d = setup()
      root.innerHTML = brief(d)
      break
    case "garage":
      preview = new Drive(entry("sprint", 0, picked(profile.data, car, paint), prefs().rain))
      root.innerHTML = garage(profile.data, car, paint)
      break
    case "rank":
      root.innerHTML = ranking(profile, board)
      void ranks(false)
      break
    case "network":
      root.innerHTML = onlinePanel(net, pane, rules)
      break
    case "drive":
      root.innerHTML = hud(prefs(), d)
      labels = {}
      for (const id of [
        "section",
        "distance",
        "progress",
        "timer",
        "hint",
        "speed",
        "condition",
        "energy",
        "message",
        "goal",
        "radio",
        "net-state",
        "fps",
      ])
        labels[id] = document.getElementById(id)!
      labels.wheel = root.querySelector<HTMLElement>("[data-control=wheel] svg")!
      updateHud()
      break
    case "settings":
      root.innerHTML = settingsPage()
      break
    case "pause":
      root.innerHTML = motion ? onlinePause() : pause(d)
      break
    case "finish":
      if (award) root.innerHTML = result(d, award, bridge.canSubmit)
      break
  }
  if (next !== "drive") fx.className = ""
}
async function ranks(refresh: boolean) {
  const list = document.querySelector<HTMLElement>("#ranks")!
  if (list.dataset.busy) return
  list.dataset.busy = "true"
  try {
    const rows = await bridge.scores(board, refresh)
    list.replaceChildren()
    if (!rows.length) list.textContent = "暂无上榜成绩"
    for (const row of rows) {
      const line = document.createElement("div")
      for (const value of [row.rank, row.nickname || "车手", meter(row.score)]) {
        const label = document.createElement("span")
        label.textContent = String(value)
        line.append(label)
      }
      list.append(line)
    }
  } catch {
    list.textContent = bridge.canRank
      ? (bridge.preview ? "预览 · " : "榜单 · ") + (bridge.rankStatus || "读取失败，稍后再试")
      : "在 B 站 Toy 中查看平台排行"
  } finally {
    delete list.dataset.busy
  }
}
async function submit() {
  const el = document.getElementById("upload")
  if (!el || !award?.ok || submitBusy) return
  if (d.config.mode === "daily" && d.config.day !== dayKey()) {
    notify("今日挑战已更新，请重新挑战")
    return
  }
  submitBusy = true
  el.textContent = "等待平台确认…"
  try {
    const value = await bridge.submit(award.board, award.score, d.config.car.name)
    el.textContent = "已同步 · 总榜最佳 " + meter(value)
    ;(el.parentElement as HTMLButtonElement).disabled = true
  } catch {
    el.textContent = "未上榜 · 点击重试"
  } finally {
    submitBusy = false
  }
}
function launch() {
  d = setup()
  award = undefined
  messageTime = radioUntil = 0
  radioPlayed = false
  show("drive")
}
function action(key: string) {
  if (key === "quick" && screen !== "home") return
  motor.unlock()
  if (key === "wake") return
  if (key === "horn") {
    motor.fx("horn")
    return
  }
  motor.fx("click")
  if (key === "network" || key.startsWith("net-")) {
    networkAction(key)
    return
  }
  const save = () => {
    profile.saveChoices()
    if (screen !== "settings" && screen !== "drive") void bridge.flush()
  }
  if (key.startsWith("tab-")) {
    for (const b of root.querySelectorAll<HTMLElement>(".tabs button"))
      b.setAttribute("aria-pressed", String(b.dataset.action === key))
    for (const group of root.querySelectorAll<HTMLElement>("[data-tab]"))
      group.hidden = group.dataset.tab !== key.slice(4)
    renderPlatform()
    return
  }
  if (key.startsWith("mode-")) {
    const chosen = modes.find((m) => m.id === key.slice(5))
    if (!chosen) return
    if (chosen.id === "story") {
      show("chapters")
      return
    }
    mode = chosen.id
    show(mode === "daily" || mode === "surge" ? "brief" : "home")
    return
  }
  if (key.startsWith("chapter-")) {
    const i = Number(key.slice(8))
    if (!chapters[i] || (i > 0 && !(profile.data.story & (1 << (i - 1))))) return
    chapter = i
    mode = "story"
    show("brief")
    return
  }
  if (key.startsWith("paint-")) {
    const i = Number(key.slice(6)),
      t = finishes[i]
    if (profile.data.metres < t.requirement) {
      notify("累计行驶 " + (t.requirement / 1000).toFixed(1) + " 公里解锁")
      return
    }
    paint = i
    show("garage")
    return
  }
  if (key.startsWith("board-")) {
    board = Number(key.slice(6))
    show("rank")
    return
  }
  switch (key) {
    case "start":
    case "quick":
      if (mode === "story" || mode === "surge" || mode === "daily") show("brief")
      else launch()
      break
    case "launch":
    case "restart":
      launch()
      break
    case "next":
      if (chapter < chapters.length - 1) {
        chapter++
        show("brief")
      }
      break
    case "home":
      show("home")
      break
    case "events":
      show("events")
      break
    case "chapters":
      show("chapters")
      break
    case "garage":
      car = profile.data.car
      paint = profile.data.paint
      show("garage")
      break
    case "car-prev":
    case "car-next":
      car = (car + cars.length + (key === "car-prev" ? -1 : 1)) % cars.length
      paint = car === profile.data.car ? profile.data.paint : 0
      show("garage")
      break
    case "equip":
      if (profile.data.metres < cars[car].requirement) return
      profile.data.car = car
      profile.data.paint = paint
      save()
      if (!canChangeWeather()) mode = "sprint"
      show("home")
      break
    case "rank":
      board = eventFor(d).board
      show("rank")
      break
    case "refresh":
      void ranks(true)
      break
    case "submit":
      void submit()
      break
    case "settings":
      last = screen
      show("settings")
      break
    case "back":
      void bridge.flush()
      show(last)
      break
    case "pause":
      if (screen === "network") {
        networkAction("net-home")
        break
      }
      if (screen === "drive") {
        if (motion) net.clearControls()
        show("pause")
        void bridge.flush()
      } else if (screen === "pause") show("drive")
      else if (screen === "settings") {
        void bridge.flush()
        show(last)
      } else if (screen !== "home") show("home")
      break
    case "resume":
      show("drive")
      break
    case "park":
      d.endCruise()
      drainEvents()
      break
    case "recover":
      d.resetPosition()
      show("drive")
      break
    case "latch":
      prefs().latch = !prefs().latch
      save()
      show(screen)
      break
    case "lefty":
      prefs().lefty = !prefs().lefty
      save()
      show(screen)
      break
    case "fps":
      prefs().fps = !prefs().fps
      save()
      show(screen)
      break
    case "music":
      prefs().music = motor.music = !prefs().music
      if (motor.music) motor.unlock()
      save()
      show(screen)
      break
    case "wheel":
      prefs().wheel = !prefs().wheel
      save()
      show(screen)
      break
    case "camera":
      prefs().cabin = !prefs().cabin
      save()
      if (screen === "settings") show(screen)
      break
    case "weather":
      if (!canChangeWeather()) return
      d.config.rain = prefs().rain = !prefs().rain
      save()
      show(screen)
      break
    case "quality":
      prefs().auto = !prefs().auto
      world.quality(prefs().auto)
      save()
      show(screen)
      break
    case "audio":
      prefs().audio = motor.enabled = !prefs().audio
      if (motor.enabled) motor.unlock()
      save()
      show(screen)
      break
    case "orientation": {
      const wide = bridge.container?.orientation !== "landscape"
      void bridge.rotate({ orientation: wide ? "landscape" : "portrait", immersive: wide })
      break
    }
    case "sync":
      void bridge.retry()
      break
  }
}
root.addEventListener("click", (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>("[data-action]")?.dataset.action
  if (id) action(id)
})
const say = (str: string) => {
  message = str
  messageTime = d.elapsed + 1.05
}
function handle(event: DriveEvent) {
  motor.fx(event)
  if (event === "impact" || event === "smash") world.burst(d)
  if (event === "impact") {
    world.impact(0.116)
    fx.classList.remove("hit")
    void fx.offsetWidth
    fx.classList.add("hit")
    say("碰撞  ·  车况 " + (100 - d.damage) + "%")
  }
  if (event === "smash") {
    world.impact(0.074)
    say("破浪撞击 +350")
  }
  if (event === "close") say("贴身超车 +150")
  if (event === "jump") say("腾空 +175")
  if (event === "lift") say("喷射升空")
  if (event === "land") world.impact(0.064)
  if (event === "finish" || event === "wreck" || event === "timeout") {
    const receipt = profile.finish(d)
    if (receipt) {
      award = receipt
      show("finish")
      void bridge.flush()
    }
  }
}
function drainEvents() {
  for (const event of d.events) handle(event)
  d.events.length = 0
}
function put(id: string, value: string) {
  if (labels[id].textContent !== value) labels[id].textContent = value
}
function updateHud() {
  const cruise = d.config.mode === "cruise"
  const s = cruise ? d.s % DISTANCE : d.s
  put("section", district(s).name)
  put("distance", meter(cruise ? d.s : d.config.distance - d.s) + " m")
  put("timer", timeLabel(d.config.limit ? d.config.limit - d.elapsed : d.elapsed))
  put("goal", counter(d))
  put("speed", String(Math.round(d.speed * 3.6)))
  put("condition", 100 - d.damage + "%")
  labels.condition.parentElement!.classList.toggle("danger", d.damage >= 70)
  labels.energy.style.clipPath = "inset(0 " + (100 - d.boost) + "% 0 0)"
  labels.progress.style.transform = "scaleX(" + s / DISTANCE + ")"
  labels.hint.hidden = d.elapsed > 0 || !!motion
  if (motion && net.state) {
    const s = net.state,
      self = s.players.find((p) => p.slot === net.slot)
    put("goal", "第 " + place + " / " + s.players.length)
    const line = net.reconnecting
      ? "正在重连…"
      : s.stage === "countdown"
        ? "按住油门 · " + Math.max(1, Math.ceil(s.left / 1000))
        : self?.result
          ? (self.result === "finish" ? "已冲线" : "本车已退赛") + " · 等待对手"
          : d.elapsed < 1
            ? "出发！"
            : s.left < 10000
              ? "剩余 " + Math.ceil(s.left / 1000) + " 秒"
              : ""
    put("net-state", line)
  }
  if (d.config.mode === "story" && d.s >= 610 && !radioPlayed) {
    radioPlayed = true
    radioUntil = d.elapsed + 3.2
  }
  if (d.config.mode === "story" && radioPlayed && d.elapsed < radioUntil)
    put("radio", chapters[d.config.chapter].radio)
  labels.radio.hidden = d.elapsed >= radioUntil || messageTime > d.elapsed
  put("message", messageTime > d.elapsed ? message : "")
  if (labels.wheel) labels.wheel.style.transform = "rotate(" + d.steer * 88 + "deg)"
  fx.classList.toggle("turbo", d.boosting)
}
function interrupt() {
  controls.clear()
  motor.stop()
  if (motion) net.clearControls()
  else if (screen === "drive") show("pause")
  void bridge.flush()
}
window.addEventListener("blur", interrupt)
window.addEventListener("pagehide", interrupt)
document.addEventListener("visibilitychange", () => {
  clock = performance.now()
  if (document.hidden) interrupt()
  else net.foreground()
})
window.addEventListener("resize", () => {
  controls.clear()
  world.resize()
  renderPlatform()
})
let fpsFrames = 0,
  fpsTime = 0
let hudAt = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const elapsed = Math.max(0, (now - clock) / 1000)
  if (document.hidden) {
    clock = now
    return
  }
  const driving = screen === "drive"
  const menu =
    !driving && screen !== "pause" && screen !== "finish" && !(screen === "settings" && last === "pause")
  if (!driving && elapsed < 1 / 32) return
  clock = now
  const dt = Math.min(elapsed, 0.1)
  if (motion && net.state) {
    if (driving) net.controls(controls.state)
    place = motion.update(net.state, (performance.now() - net.received) / 1000, dt, prefs().cabin, driving)
    if (!driving) d.events.length = 0
  }
  if (driving) {
    if (prefs().fps) {
      labels.fps.hidden = false
      fpsFrames++
      fpsTime += elapsed
      if (fpsTime >= 0.75) {
        put("fps", Math.round(fpsFrames / fpsTime) + " FPS")
        fpsFrames = fpsTime = 0
      }
    } else labels.fps.hidden = true
    if (!motion) {
      debt += dt
      while (debt >= STEP) {
        d.step(controls.state)
        debt -= STEP
        if (d.result) break
      }
    }
    drainEvents()
    if (screen === "drive" && now - hudAt > 1000 / 60 - 1.5) {
      updateHud()
      hudAt = now
    }
    motor.update(d, screen === "drive")
  }
  world.render(
    screen === "garage" ? preview : d,
    menu ? "garage" : prefs().cabin ? "cabin" : "chase",
    driving || menu ? dt : 0,
    controls.state.brake,
    prefs().wheel,
    screen === "garage",
  )
}
function present() {
  motor.music = prefs().music
  motor.enabled = prefs().audio
  motor.onTrackError = () => {
    notify("本次未能加载配乐，下次驾驶会重试")
  }
  if (!prefs().auto) world.quality(false)
  show("home")
  world.render(d, "garage", 0, false)
  performance.mark("tidal-drawn")
  requestAnimationFrame(() => performance.mark("tidal-ready"))
  requestAnimationFrame(frame)
  // The publishing emulator places its own phone toolbar above a second frame.
  // Its Web SDK does not provide the App safe-area callback. Real SDK insets win.
  if (bridge.preview && window.parent !== window.top) document.documentElement.classList.add("toy-emulator")
  connect(bridge)
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault()
    interrupt()
    notify("图形环境中断，正在恢复")
  })
  canvas.addEventListener("webglcontextrestored", () => {
    world.resize()
    notify("画面已恢复")
  })
  net.tryResume()
}
present()
