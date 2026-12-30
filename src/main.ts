import "./ui/style.css"
import { Motor } from "./game/audio"
import { cars, finishes } from "./game/cars"
import { commands, STEP, type Command, type Drive, type DriveEvent } from "./game/drive"
import { begin, dayKey, entry, modes, type Mode } from "./game/modes"
import { clocks, picked, Profile, scoreCap, weathers, type Award } from "./game/profile"
import { clamp, smooth } from "./game/road"
import { chapters } from "./game/story"
import { RaceLink, roomEndpoint } from "./online/client"
import { RaceMotion } from "./online/motion"
import { onlinePanel, type Pane } from "./online/panel"
import { defaults, emotes, RACE } from "./online/protocol"
import { connect, ToyBridge } from "./platform/toy"
import { clockText, hud, km, whole } from "./ui/hud"
import { Controller, GEARS } from "./ui/input"
import { applyLayout, LayoutEditor } from "./ui/layout"
import {
  garage,
  home,
  pause,
  platformNote,
  ranking,
  rankValue,
  ready,
  result,
  settings,
  story,
} from "./ui/menus"
import { World, type CameraMode } from "./view/scene"
import { blinkOn } from "./view/vehicle"

const find = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stage = find("stage"),
  root = find("app"),
  canvas = find<HTMLCanvasElement>("world"),
  fx = find("fx"),
  toast = find("toast")
const [hurt, lidUp, lidDown, fade] = [...fx.children] as HTMLElement[]
const profile = new Profile()
const prefs = () => profile.data.prefs
const motor = new Motor()
const touch = matchMedia("(pointer: coarse)").matches

type Screen =
  "home" | "garage" | "settings" | "story" | "ready" | "drive" | "pause" | "result" | "rank" | "online"
let screen: Screen = "home",
  last: Screen = "home"
let mode: Mode = "normal",
  chapter = 0,
  car = 0,
  paint = 0,
  board = 1
let seed = Math.floor(Math.random() * 1e9)
const setup = () =>
  begin(
    entry(
      mode,
      chapter,
      picked(profile.data),
      { weather: weathers[prefs().weather], clock: clocks[prefs().clock] },
      seed,
    ),
  )
let d: Drive = setup()
let award: Award | undefined
let editor: LayoutEditor | undefined
let turned = false

performance.mark("king-init")
const world = new World(canvas)
performance.mark("king-world")
const controls = new Controller(root, () => screen === "drive" && !editor, action, {
  latch: () => prefs().latch,
  turned: () => turned,
})

// ---- Platform ------------------------------------------------------------
let safe = { top: 0, right: 0, bottom: 0, left: 0 }
const bridge = new ToyBridge(profile, {
  save: (status) => {
    if (status !== "syncing") {
      applyPrefs()
      if (screen === "home" || (screen === "result" && !submitting)) redraw()
    }
    const note = document.getElementById("platform")
    if (note) note.outerHTML = platformNote(profile, bridge)
  },
  state: (value) => {
    for (const side of ["top", "right", "bottom", "left"] as const) {
      const inset = Number(value.safeArea[side])
      safe[side] = Number.isFinite(inset) ? clamp(inset, 0, 160) : 0
    }
    fit()
  },
  notify,
})
const emulator = bridge.preview && window.parent !== window.top
let toastTimer = 0
function notify(text: string) {
  clearTimeout(toastTimer)
  toast.textContent = text
  toast.hidden = false
  toastTimer = window.setTimeout(() => (toast.hidden = true), 2400)
}
function applyPrefs() {
  motor.enabled = prefs().audio
  motor.volume = prefs().music / 100
  world.quality(prefs().light)
}
// Lay the stage out for the window, turning it a quarter when a landscape picture is forced.
function fit() {
  controls.clear()
  turned = prefs().turn === 1 && innerHeight > innerWidth
  stage.classList.toggle("turned", turned)
  // The publishing emulator lays the App's buttons over the top of a full-height phone but its Web
  // SDK reports no safe area, so keep that strip clear. Its half screen has a bar of its own.
  const top = emulator && innerHeight > innerWidth * 1.4 ? Math.max(safe.top, 92) : safe.top
  const s = turned
    ? { top: safe.right, right: safe.bottom, bottom: safe.left, left: top }
    : { ...safe, top }
  for (const side of ["top", "right", "bottom", "left"] as const)
    stage.style.setProperty("--sdk-" + side, s[side] + "px")
  // How much height is left between the App's bars decides how full the upright menu may be.
  const room = stage.clientHeight - s.top - s.bottom,
    upright = stage.clientHeight > stage.clientWidth
  stage.classList.toggle("tight", upright && room < 780)
  stage.classList.toggle("snug", upright && room < 600)
  world.resize()
  applyLayout(stage)
  aimMirror()
  // The home summary names the current orientation.
  if (screen === "home") redraw()
  else frameCar()
}
function aimMirror() {
  const el = document.getElementById("mirror")
  if (!el || screen !== "drive" || !el.offsetWidth) {
    world.mirror = null
    return
  }
  let x = el.clientLeft,
    y = el.clientTop
  for (let e: HTMLElement | null = el; e && e !== stage; e = e.offsetParent as HTMLElement | null) {
    x += e.offsetLeft
    y += e.offsetTop
  }
  world.mirror = { x, y, w: el.clientWidth, h: el.clientHeight }
}

// Tell the camera which part of the screen the menu leaves for the car.
function frameCar() {
  const panel = root.querySelector<HTMLElement>(screen === "home" ? ".menu" : ".sheet")
  if (!panel || (screen !== "home" && screen !== "garage")) return
  const w = stage.clientWidth,
    h = stage.clientHeight
  const brand = root.querySelector<HTMLElement>(".brand")
  const top = brand ? brand.offsetTop + brand.offsetHeight : 0
  const up =
    panel.offsetTop -
    (screen === "garage" && getComputedStyle(panel).transform !== "none" && w > h
      ? panel.offsetHeight / 2
      : 0)
  if (w > h && w > 480)
    world.free = {
      x: 0.02,
      y: brand ? 0.24 : 0.04,
      w: Math.max(0.3, panel.offsetLeft / w - 0.04),
      h: brand ? 0.7 : 0.92,
    }
  else world.free = { x: 0, y: top / h, w: 1, h: Math.max(0.16, (up - top) / h) }
}

// ---- Screens -------------------------------------------------------------
let ui: Record<string, HTMLElement> = {}
function markup(): string {
  const wide = stage.clientWidth > stage.clientHeight
  switch (screen) {
    case "home":
      return home(profile.data, wide)
    case "garage":
      return garage(profile.data, car, paint)
    case "settings":
      return settings(prefs(), platformNote(profile, bridge))
    case "story":
      return story(profile.data)
    case "ready":
      return ready(d, prefs(), touch)
    case "pause":
      return pause(d, !!motion)
    case "result":
      return result(d, award!, bridge.canSubmit)
    case "rank":
      return ranking(profile, board)
    case "online":
      return onlinePanel(net, pane, rules)
    case "drive":
      return hud(prefs(), d, !!motion)
  }
}
// Redraw the open screen without losing the scroll position or the focused control.
function redraw() {
  const body = root.querySelector(".body"),
    top = body?.scrollTop ?? 0
  const focus =
    document.activeElement instanceof HTMLElement ? document.activeElement.dataset.action : undefined
  const code = document.getElementById("code") as HTMLInputElement | null
  const typed = code?.value
  root.innerHTML = markup()
  const next = root.querySelector(".body")
  if (next) next.scrollTop = top
  if (focus)
    root.querySelector<HTMLElement>(`[data-action="${CSS.escape(focus)}"]`)?.focus({ preventScroll: true })
  if (typed) {
    const input = document.getElementById("code") as HTMLInputElement | null
    if (input) input.value = typed
  }
  if (screen === "drive") bindHud()
  root.classList.add("still")
  frameCar()
}
function show(next: Screen) {
  controls.clear()
  if (next !== "drive") motor.stop()
  fpsFrames = fpsTime = debt = 0
  screen = next
  stage.dataset.screen = next
  clock = performance.now()
  root.classList.remove("still")
  root.innerHTML = markup()
  if (next === "drive") bindHud()
  else {
    world.mirror = null
    for (const el of [hurt, lidUp, lidDown, fade]) el.style.cssText = ""
  }
  frameCar()
  if (next === "rank") void loadRanks(false)
}
function bindHud() {
  ui = {}
  for (const el of root.querySelectorAll<HTMLElement>("[id]")) ui[el.id] = el
  ui.hud = root.querySelector<HTMLElement>(".hud")!
  ui.rim = root.querySelector<HTMLElement>(".wheel i")!
  ui.wheel = root.querySelector<HTMLElement>(".wheel")!
  for (const name of ["beam", "hazard", "flash", "signal-left", "signal-right"])
    ui[name] = root.querySelector<HTMLElement>(`[data-action="${name}"]`)!
  applyLayout(stage)
  aimMirror()
  shown.clear()
  updateHud()
}
const shown = new Map<string, string>()
// Touch the document only when a value changed.
function put(id: string, value: string) {
  if (shown.get(id) === value || !ui[id]) return
  shown.set(id, value)
  ui[id].textContent = value
}
function flag(id: string, name: string, on: boolean) {
  const key = id + "." + name,
    value = String(on)
  if (shown.get(key) === value || !ui[id]) return
  shown.set(key, value)
  ui[id].classList.toggle(name, on)
}
function css(id: string, property: string, value: string) {
  const key = id + "~" + property
  if (shown.get(key) === value || !ui[id]) return
  shown.set(key, value)
  ui[id].style.setProperty(property, value)
}

let message = "",
  messageUntil = 0,
  messageTone = ""
const say = (text: string, tone = "", time = 1.3) => {
  message = text
  messageTone = tone
  messageUntil = performance.now() + time * 1000
}
function updateHud() {
  const { mode: kind, distance, car: vehicle } = d.config
  const mission = d.mission?.hud()
  put("place", kind === "story" ? chapters[d.config.chapter].title : d.route.biome(d.s).name)
  put("far", km(d.trip))
  put("unit", Number.isFinite(distance) ? "/ " + km(distance) + " km" : "km")
  let label = "车辆完好度",
    value = 100 - d.damage + "%",
    ratio = 1 - d.damage / 100,
    warn = d.damage >= 60
  if (mission) (({ label, value, ratio } = mission), (warn = !!mission.warn))
  else if (motion && net.state) {
    const { rules: r, players } = net.state
    label = r.race
      ? `第 ${place} / ${players.length} · ${clockText(d.elapsed)}`
      : `第 ${place} / ${players.length} · 剩 ${clockText(net.state.left / 1000)}`
    value = r.smash ? whole(motion.score) + " 分" : 100 - d.damage + "%"
    if (r.smash) ratio = clamp(d.trip / RACE)
  } else if (kind === "rampage") {
    label = d.combo > 1 ? "连撞 ×" + d.combo : "得分"
    value = whole(d.score)
    ratio = d.comboTime / 4
    warn = false
  } else if (kind === "daily") {
    label = "用时 " + clockText(d.elapsed)
  }
  if (kind === "story" && d.config.limit)
    put(
      "unit",
      (Number.isFinite(distance) ? "/ " + (distance / 1000).toFixed(1) + " · 剩 " : "km · 剩 ") +
        clockText(d.config.limit - d.elapsed),
    )
  put("gauge-label", label)
  put("gauge-value", value)
  css("gauge-bar", "transform", `scaleX(${clamp(ratio).toFixed(3)})`)
  flag("gauge", "warn", warn)
  put("speed", String(Math.round(Math.abs(d.speed) * 3.6)))
  put("gear", d.gear)
  if (ui.knob) {
    const i = GEARS.indexOf(d.gear)
    css("knob", "--g", String(i))
    if (shown.get("gear.on") !== d.gear) {
      shown.set("gear.on", d.gear)
      for (const el of root.querySelectorAll<HTMLElement>("[data-gear]"))
        el.classList.toggle("on", el.dataset.gear === d.gear)
    }
  }
  const lit = blinkOn(d.elapsed)
  flag("blink-left", "on", lit && (d.hazard || d.blink < 0))
  flag("blink-right", "on", lit && (d.hazard || d.blink > 0))
  flag("signal-left", "on", d.blink < 0)
  flag("signal-right", "on", d.blink > 0)
  flag("beam", "on", d.beam)
  flag("hazard", "on", d.hazard)
  flag("flash", "on", d.flash > 0)
  flag("uturn", "off", !d.canTurn)
  flag("spin", "off", !d.canSpin)
  css("energy", "transform", `scaleX(${(d.energy / 100).toFixed(2)})`)
  const droning = !!d.mission?.drone?.on
  flag("drone", "off", droning)
  // The drone's camera leaves the cabin, so the painted wheel has to take over from the real one.
  flag("hud", "cabin", prefs().cabin && !droning)
  if (ui.rim)
    css("rim", "transform", `rotate(${(d.steer * (vehicle.kind === "moto" ? 32 : 105)).toFixed(1)}deg)`)
  if (ui.wheel) {
    const turn = String(Math.round(d.steer * 100))
    if (shown.get("wheel.now") !== turn) {
      shown.set("wheel.now", turn)
      ui.wheel.setAttribute("aria-valuenow", turn)
    }
  }
  const now = performance.now()
  put("message", now < messageUntil ? message : "")
  if (shown.get("tone") !== messageTone) {
    shown.set("tone", messageTone)
    ui.message.dataset.tone = messageTone
  }
  let count = ""
  if (motion && net.state) {
    const s = net.state,
      self = s.players.find((p) => p.slot === net.slot)
    count = net.reconnecting
      ? "正在重连…"
      : s.stage === "countdown"
        ? String(Math.max(1, Math.ceil(s.left / 1000)))
        : self?.result
          ? (self.result === "finish" ? "到终点了" : "撞坏了") + "，等其他人"
          : d.elapsed < 0.9
            ? "出发"
            : ""
  }
  put("count", count)
  flag("count", "big", count.length <= 2)
  put("line", d.mission?.line ?? "")
  // Eyelids close in the first story, and the screen dips to black while an exit changes the road.
  const lids = d.mission?.lids ?? 0
  overlay(lidUp, "transform", `translateY(${(lids * 52 - 101).toFixed(1)}%)`)
  overlay(lidDown, "transform", `translateY(${(101 - lids * 49).toFixed(1)}%)`)
  overlay(fade, "opacity", Math.max(smooth(105, 160, d.branch ? d.offset : 0), fresh).toFixed(2))
}
const painted = new Map<HTMLElement, string>()
function overlay(el: HTMLElement, property: string, value: string) {
  if (painted.get(el) === value && el.style.getPropertyValue(property)) return
  painted.set(el, value)
  el.style.setProperty(property, value)
}
let fresh = 0 // black left over after an exit

// ---- Online --------------------------------------------------------------
const net = new RaceLink(roomEndpoint(), networkUpdate, notify)
const rules = defaults()
let pane: Pane = "index",
  motion: RaceMotion | undefined,
  place = 1
function networkUpdate() {
  const s = net.state
  if (s && (s.stage === "racing" || s.stage === "countdown")) {
    if (!motion || motion.code !== s.code) {
      motion?.dispose()
      motion = new RaceMotion(world, s, net.slot, find("labels"))
      d = motion.drive
      messageUntil = 0
      show("drive")
    }
    return
  }
  motion?.dispose()
  motion = undefined
  if (screen === "online") redraw()
  else show("online")
}
function online(key: string, index: number) {
  const outfit = { car: profile.data.car, paint: profile.data.paint }
  switch (key) {
    case "online":
      pane = "index"
      return show("online")
    case "net-create":
      pane = "create"
      return show("online")
    case "net-join":
      pane = "join"
      show("online")
      return document.getElementById("code")?.focus()
    case "net-match":
      return net.join({ t: "match", ...outfit })
    case "net-race":
      rules.race = index === 1
      return redraw()
    case "net-smash":
      rules.smash = index === 1
      return redraw()
    case "net-car":
      rules.car = index - 1
      return redraw()
    case "net-flow":
      rules.flow = index
      return redraw()
    case "net-weather":
      rules.weather = index
      return redraw()
    case "net-clock":
      rules.clock = index
      return redraw()
    case "net-public":
      rules.open = !rules.open
      return redraw()
    case "net-open":
      return net.join({ t: "create", rules: { ...rules }, ...outfit })
    case "net-enter": {
      const code = (document.getElementById("code") as HTMLInputElement | null)?.value.trim() ?? ""
      if (!/^\d{6}$/.test(code)) return notify("请输入六位房间号")
      return net.join({ t: "join", code, ...outfit })
    }
    case "net-copy": {
      const code = net.state?.code ?? ""
      void Promise.resolve(navigator.clipboard?.writeText(code) ?? Promise.reject())
        .then(() => notify("房间号已复制"))
        .catch(() => notify("复制不了，请手动记下 " + code))
      return
    }
    case "net-ready":
      return net.send({ t: "ready", ready: !net.state?.players.find((p) => p.slot === net.slot)?.ready })
    case "net-go":
      return net.send({ t: "go" })
    case "net-home":
      net.leave()
      return show("home")
    case "net-leave":
      pane = "index"
      return net.leave()
  }
}

// ---- Leaderboards --------------------------------------------------------
let submitting = false
async function loadRanks(refresh: boolean) {
  const list = document.getElementById("ranks"),
    asked = board
  if (!list) return
  try {
    const rows = await bridge.scores(asked, refresh)
    if (!list.isConnected) return
    list.replaceChildren()
    if (!rows.length) list.textContent = "还没有人上榜，第一名的位置空着"
    for (const row of rows) {
      const line = document.createElement("div")
      for (const value of [row.rank, row.nickname || "一位车手", rankValue(asked, row.score)]) {
        const cell = document.createElement("span")
        cell.textContent = String(value)
        line.append(cell)
      }
      list.append(line)
    }
  } catch {
    if (list.isConnected)
      list.textContent = bridge.canRank
        ? "榜单没读出来：" + (bridge.rankStatus || "稍后再试")
        : "在 B 站里打开，就能看到全站排行"
  }
}
async function submit(target: number, score: number, note: string) {
  if (submitting) return
  submitting = true
  const label = document.getElementById("upload")
  if (label) label.textContent = "正在上传…"
  try {
    const value = await bridge.submit(target, score, note)
    if (label) label.textContent = "已上榜 · " + rankValue(target, value)
    else notify("已上传 " + rankValue(target, value))
  } catch {
    if (label) label.textContent = "没传上去，再试一次"
    else notify(bridge.canSubmit ? "没传上去，稍后再试" : "在 B 站里打开才能上传")
  } finally {
    submitting = false
  }
}

// ---- Actions -------------------------------------------------------------
function command(c: Command) {
  if (motion) net.command(c)
  else {
    d.command(c)
    drain()
  }
}
const save = () => {
  profile.saveChoices()
  if (screen !== "settings" && screen !== "drive") void bridge.flush()
}
const drivers: Partial<Record<string, Command>> = {
  horn: "horn",
  beam: "beam",
  flash: "flash",
  hazard: "hazard",
  "signal-left": "left",
  "signal-right": "right",
  uturn: "uturn",
  spin: "spin",
  kick: "kick",
  reset: "reset",
}
function open(next: Mode) {
  mode = next
  seed = Math.floor(Math.random() * 1e9)
  award = undefined
  d = setup()
  show("ready")
}
function action(key: string) {
  motor.unlock()
  if (key === "wake") return
  const now = performance.now()
  if (screen === "drive") {
    const c = drivers[key]
    if (c) {
      // Two touches reporting one press must not toggle a lamp twice.
      if (c !== "horn" && now - (stamps.get(key) ?? 0) < 90) return
      stamps.set(key, now)
      if (!commands.includes(c)) return
      if (motion && c === "horn") motor.fx("horn", d.config.car.kind)
      command(c)
      if (c === "flash" || c === "beam" || c === "hazard" || c === "left" || c === "right")
        motor.fx("click")
      if (key === "reset") {
        ui.drawer.hidden = true
        say("已复位")
      }
      return
    }
    if (key.startsWith("gear-")) {
      const g = key.slice(5) as Command
      if (g !== d.gear) command(g)
      return
    }
    if (key === "shift-up" || key === "shift-down") {
      const i = clamp(GEARS.indexOf(d.gear) + (key === "shift-up" ? -1 : 1), 0, 3)
      if (GEARS[i] !== d.gear) command(GEARS[i])
      return
    }
  }
  if (key === "quick") {
    if (screen === "home") return open("normal")
    if (screen === "ready") return show("drive")
    if (screen === "pause") return show("drive")
    return
  }
  if (key !== "pause") motor.fx("click")
  const [name, raw] = key.split(":"),
    index = Number(raw)
  if (name === "online" || name.startsWith("net-")) return online(name, index)
  if (key.startsWith("mode-")) {
    const next = modes.find((m) => m.id === key.slice(5))
    if (next) open(next.id)
    return
  }
  if (key.startsWith("chapter-")) {
    chapter = clamp(Number(key.slice(8)), 0, chapters.length - 1)
    return open("story")
  }
  if (key.startsWith("car-")) {
    car = clamp(Number(key.slice(4)), 0, cars.length - 1)
    paint = car === profile.data.car ? profile.data.paint : 0
    return redraw()
  }
  if (key.startsWith("paint-")) {
    const i = Number(key.slice(6)),
      f = finishes[i]
    if (profile.data.metres < f.requirement)
      return notify("累计行驶 " + f.requirement / 1000 + " 公里解锁" + f.name)
    paint = i
    return redraw()
  }
  if (key.startsWith("board-")) {
    board = clamp(Number(key.slice(6)), 1, 5)
    return show("rank")
  }
  if (key.startsWith("emote-")) {
    const e = Number(key.slice(6))
    if (motion) net.send({ t: "emote", e })
    else world.emote(emotes[e])
    ui.emotes.hidden = true
    return
  }
  const p = prefs()
  switch (name) {
    case "launch":
      return show("drive")
    case "leave-ready":
      return show(mode === "story" ? "story" : "home")
    case "restart":
      return open(mode)
    case "next":
      chapter = Math.min(chapter + 1, chapters.length - 1)
      return open("story")
    case "home":
      return show("home")
    case "story":
      return show("story")
    case "garage":
      car = profile.data.car
      paint = profile.data.paint
      world.orbit = 0.62
      return show("garage")
    case "equip":
      if (profile.data.metres < cars[car].requirement) return
      profile.data.car = car
      profile.data.paint = paint
      save()
      return show("home")
    case "rank":
      if (award && screen === "result") board = award.board
      return show("rank")
    case "refresh":
      return void loadRanks(true)
    case "submit":
      if (!award?.ok) return
      if (d.config.mode === "daily" && d.config.day !== dayKey())
        return notify("今天的路已经换了，再跑一趟吧")
      return void submit(award.board, award.score, d.config.car.name)
    case "submit-total":
      return void submit(5, Math.min(scoreCap, profile.data.metres), "累计里程")
    case "settings":
      last = screen
      return show("settings")
    case "back":
      void bridge.flush()
      return show(last)
    case "pause":
      if (editor) return editor.close(false)
      if (screen === "drive") {
        if (motion) net.clearControls()
        show("pause")
        return void bridge.flush()
      }
      if (screen === "pause") return show("drive")
      if (screen === "settings") return action("back")
      if (screen === "ready") return action("leave-ready")
      if (screen === "online") return online("net-home", 0)
      if (screen !== "home") return show("home")
      return
    case "resume":
      return show("drive")
    case "reset-go":
      show("drive")
      command("reset")
      return
    case "park":
      d.endTrip()
      drain()
      if (award) show("result")
      return
    case "camera":
      p.cabin = !p.cabin
      save()
      return
    case "emotes":
      ui.drawer.hidden = true
      ui.emotes.innerHTML = emotes
        .map((e, i) => `<button type="button" data-action="emote-${i}">${e}</button>`)
        .join("")
      ui.emotes.hidden = !ui.emotes.hidden
      return
    case "drawer":
      ui.emotes.hidden = true
      ui.drawer.hidden = !ui.drawer.hidden
      return
    case "layout":
      ui.drawer.hidden = true
      controls.clear()
      editor = new LayoutEditor(
        stage,
        () => turned,
        (saved) => {
          editor = undefined
          clock = performance.now()
          if (saved) notify("按键布局已保存")
        },
      )
      return
    case "drone":
      if (d.mission?.deploy) {
        d.mission.deploy(d)
        motor.fx("lift")
      }
      return
    case "turn":
      p.turn = index
      save()
      if (bridge.canRotate)
        void bridge.rotate(
          index ? { orientation: "landscape", immersive: true } : { orientation: "auto", immersive: false },
        )
      fit()
      return redraw()
    case "view":
      p.cabin = index === 1
      break
    case "steer":
      p.wheel = index === 1
      break
    case "weather":
    case "clock":
      p[name] = index
      if (screen === "ready") d = setup()
      break
    case "lefty":
      p.lefty = !p.lefty
      break
    case "latch":
      p.latch = !p.latch
      break
    case "tips":
      p.tips = !p.tips
      break
    case "light":
      p.light = !p.light
      break
    case "audio":
      p.audio = !p.audio
      break
    case "fps":
      p.fps = !p.fps
      break
    case "sync":
      return void bridge.retry()
    default:
      return
  }
  applyPrefs()
  motor.unlock()
  save()
  redraw()
}
const stamps = new Map<string, number>()
root.addEventListener("click", (e) => {
  const el = (e.target as HTMLElement).closest<HTMLElement>("[data-action]")
  if (el?.dataset.action && !(el as HTMLButtonElement).disabled) action(el.dataset.action)
})
root.addEventListener("input", (e) => {
  const el = e.target as HTMLInputElement,
    n = Number(el.value),
    out = el.parentElement?.querySelector("output")
  switch (el.dataset.slide) {
    case "music":
      prefs().music = n
      motor.volume = n / 100
      if (out) out.textContent = n ? n + "%" : "关"
      save()
      return
    case "net-cap":
      rules.cap = n
      if (out) out.textContent = n + " km/h"
      return
    case "net-ramps":
      rules.ramps = n
      if (out) out.textContent = n + " m"
  }
})
// Dragging anywhere beside the garage panel turns the car around.
let orbiting: { id: number; at: number } | undefined
root.addEventListener("pointerdown", (e) => {
  if ((e.target as HTMLElement).id === "turntable")
    orbiting = { id: e.pointerId, at: turned ? e.clientY : e.clientX }
})
window.addEventListener("pointermove", (e) => {
  if (e.pointerId !== orbiting?.id) return
  const at = turned ? e.clientY : e.clientX
  world.orbit -= (at - orbiting.at) * 0.009
  orbiting.at = at
})
for (const name of ["pointerup", "pointercancel"] as const)
  window.addEventListener(name, () => (orbiting = undefined))

// ---- Events --------------------------------------------------------------
const lines: Partial<Record<DriveEvent, () => void>> = {
  smash: () => say(d.combo > 1 ? `连撞 ×${d.combo}　+${100 * Math.min(d.combo, 10)}` : "撞飞 +100", "hot"),
  impact: () => d.mission || say(d.config.smash ? "撞上了" : `碰撞　完好度 ${100 - d.damage}%`, "bad"),
  scrape: () => d.mission || d.config.smash || say(`剐蹭护栏　完好度 ${100 - d.damage}%`, "bad"),
  fall: () => say("摔车了", "bad"),
  close: () => say("贴身超车 +80", "good"),
  jump: () => say("飞跃 +150", "good"),
  bounce: () => say("踩顶 +120", "good"),
  spin: () => say("360° +50", "good"),
  exit: () => say("驶入 " + d.route.biome(d.s).name, "good", 2.4),
  refuse: () => say("停稳了再换挡", "bad"),
  hitkick: () => say("请下车", "hot"),
  ring: () => say("信号 +1", "good", 0.7),
  melon: () => say("掉瓜了！", "bad"),
}
function handle(event: DriveEvent) {
  motor.fx(event, d.config.car.kind)
  lines[event]?.()
  if (event === "impact" || event === "wreck" || event === "fall") {
    hurt.classList.remove("on")
    void hurt.offsetWidth
    hurt.classList.add("on")
    if (touch) navigator.vibrate?.(event === "impact" ? 35 : 80)
  }
  if (event === "exit") fresh = 1
  if (event === "finish" || event === "wreck" || event === "timeout") {
    if (motion) return
    const receipt = profile.finish(d)
    if (receipt) {
      award = receipt
      ended = 0.9
      void bridge.flush()
    }
  }
}
let ended = 0 // lets the last moment play out before the result card
function drain() {
  if (d.events.length) world.react(d, d.events)
  for (const event of d.events) handle(event)
  d.events.length = 0
}
function interrupt() {
  controls.clear()
  motor.stop()
  if (editor) editor.close(false)
  if (motion) net.clearControls()
  else if (screen === "drive" && !d.result) show("pause")
  void bridge.flush()
}
window.addEventListener("blur", interrupt)
window.addEventListener("pagehide", interrupt)
document.addEventListener("visibilitychange", () => {
  clock = performance.now()
  if (document.hidden) interrupt()
  else net.foreground()
})
window.addEventListener("resize", fit)

// ---- Loop ----------------------------------------------------------------
let clock = performance.now(),
  debt = 0,
  hudAt = 0,
  fpsFrames = 0,
  fpsTime = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const elapsed = Math.max(0, (now - clock) / 1000)
  if (document.hidden) {
    clock = now
    return
  }
  const driving = screen === "drive"
  // Menus do not need every refresh.
  if (!driving && elapsed < 1 / 45) return
  clock = now
  const dt = Math.min(elapsed, 0.1)
  if (motion && net.state) {
    if (driving) net.controls(controls.state)
    place = motion.update(net.state, (performance.now() - net.received) / 1000, dt, driving)
    if (!driving) d.events.length = 0
  }
  if (driving) {
    if (prefs().fps) {
      ui.fps.hidden = false
      fpsFrames++
      fpsTime += elapsed
      if (fpsTime >= 0.75) {
        put("fps", Math.round(fpsFrames / fpsTime) + " FPS")
        fpsFrames = fpsTime = 0
      }
    }
    if (!motion && !editor) {
      debt += dt
      while (debt >= STEP) {
        debt -= STEP
        if (d.result) break
        d.step(controls.state)
      }
    }
    fresh = Math.max(0, fresh - dt * 2.2)
    drain()
    if (now - hudAt > 15) {
      updateHud()
      hudAt = now
    }
    motor.update(d, !d.result, dt, blinkOn(d.elapsed))
    if (d.result && !motion && (ended -= dt) <= 0) show("result")
  }
  let view: CameraMode = prefs().cabin ? "cabin" : "chase"
  if (screen === "garage") view = "garage"
  else if (
    screen === "home" ||
    screen === "story" ||
    screen === "rank" ||
    (screen === "online" && !motion) ||
    (screen === "settings" && last === "home")
  )
    view = "home"
  const still =
    screen === "pause" || screen === "result" || (screen === "settings" && last !== "home") || !!editor
  world.render(view === "garage" ? sample() : d, view, still && !motion ? 0 : dt)
}
// The menu scenes show the chosen vehicle, not the one from the last trip.
let sampled: Drive | undefined
function sample() {
  const want = picked(profile.data, car, paint)
  if (sampled?.config.car.id !== want.id || sampled.config.car.color !== want.color)
    sampled = begin(entry("normal", 0, want, { weather: "clear", clock: "day" }, 5))
  return sampled
}
function present() {
  applyPrefs()
  motor.onTrackError = () => notify("背景音乐没加载出来，下次出发再试")
  fit()
  show("home")
  world.render(d, "home", 0)
  performance.mark("king-drawn")
  requestAnimationFrame(() => {
    performance.mark("king-ready")
    const cover = document.getElementById("loading")
    cover?.classList.add("gone")
    setTimeout(() => cover?.remove(), 500)
    setTimeout(() => world.warm(), 650)
  })
  requestAnimationFrame(frame)
  connect(bridge)
  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault()
    interrupt()
    notify("画面中断了，正在恢复")
  })
  canvas.addEventListener("webglcontextrestored", () => {
    world.resize()
    notify("画面已恢复")
  })
  net.tryResume()
}
present()
