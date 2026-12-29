import "./ui/style.css"
import { Motor } from "./game/audio"
import { Drive, standard, STEP, type DriveEvent } from "./game/drive"
import { district } from "./game/road"
import { World } from "./view/scene"
import { Controller } from "./ui/input"
import { home, hud, meter, pause, settings, summary, timeLabel, type Prefs } from "./ui/screens"

const root = document.querySelector<HTMLElement>("#app")!
const canvas = document.querySelector<HTMLCanvasElement>("#world")!
const fx = document.querySelector<HTMLElement>("#fx")!
const motor = new Motor()
const prefs: Prefs = { wheel: true, cabin: false, audio: true, auto: true }
type Screen = "home" | "drive" | "pause" | "settings" | "finish"
let screen: Screen = "home",
  last: Screen = "home"
let d = new Drive(standard())
performance.mark("tidal-init")
const world = new World(canvas, d)
performance.mark("tidal-world")
const controls = new Controller(root, () => screen === "drive", action)
let clock = performance.now(),
  debt = 0,
  messageTime = 0,
  message = ""
const read = (id: string) => document.getElementById(id)!
let labels: Record<string, HTMLElement> = {}
function show(next: Screen) {
  if (next === "settings" && screen === "settings") {
    const template = document.createElement("template")
    template.innerHTML = settings(prefs, d.config.rain)
    for (const label of template.content.querySelectorAll<HTMLElement>("[data-action] strong")) {
      const name = label.parentElement!.dataset.action
      const active = root.querySelector('[data-action="' + name + '"] strong')
      if (active) active.innerHTML = label.innerHTML
    }
    return
  }
  controls.clear()
  motor.stop()
  screen = next
  debt = 0
  root.dataset.screen = screen
  if (next === "home") root.innerHTML = home(d, prefs)
  if (next === "drive") {
    root.innerHTML = hud(prefs)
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
    ])
      labels[id] = read(id)
    labels.wheel = root.querySelector<HTMLElement>("[data-control=wheel] svg")!
    updateHud()
  }
  if (next === "settings") root.innerHTML = settings(prefs, d.config.rain)
  if (next === "pause") root.innerHTML = pause(d)
  if (next === "finish") root.innerHTML = summary(d)
  if (next !== "drive") fx.className = ""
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
  switch (key) {
    case "start":
    case "quick":
    case "restart":
      d = new Drive({ ...d.config })
      messageTime = 0
      show("drive")
      break
    case "home":
      show("home")
      break
    case "settings":
      last = screen
      show("settings")
      break
    case "back":
      show(last)
      break
    case "pause":
      if (screen === "drive") show("pause")
      else if (screen === "pause") show("drive")
      else if (screen === "settings") show(last)
      else if (screen === "finish") show("home")
      break
    case "resume":
      show("drive")
      break
    case "wheel":
      prefs.wheel = !prefs.wheel
      show(screen)
      break
    case "camera":
      prefs.cabin = !prefs.cabin
      if (screen === "settings") show(screen)
      break
    case "weather":
      d.config.rain = !d.config.rain
      show(screen)
      break
    case "quality":
      prefs.auto = !prefs.auto
      world.quality(prefs.auto)
      show(screen)
      break
    case "audio":
      prefs.audio = motor.enabled = !prefs.audio
      if (motor.enabled) motor.unlock()
      show(screen)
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
  if (event === "impact") {
    world.impact(0.116)
    fx.classList.remove("hit")
    void fx.offsetWidth
    fx.classList.add("hit")
    say("碰撞  ·  车况 " + (100 - d.damage) + "%")
  }
  if (event === "close") say("贴身超车 +150")
  if (event === "jump") say("腾空 +175")
  if (event === "land") world.impact(0.064)
  if (event === "finish" || event === "wreck") show("finish")
}
function put(id: string, value: string) {
  if (labels[id].textContent !== value) labels[id].textContent = value
}
function updateHud() {
  put("section", district(d.s).name)
  put("distance", meter(d.config.distance - d.s) + " m")
  put("timer", timeLabel(d.elapsed))
  put("speed", String(Math.round(d.speed * 3.6)))
  put("condition", 100 - d.damage + "%")
  labels.condition.parentElement!.classList.toggle("danger", d.damage >= 70)
  labels.energy.style.clipPath = "inset(0 " + (100 - d.boost) + "% 0 0)"
  labels.progress.style.transform = "scaleX(" + d.s / d.config.distance + ")"
  labels.hint.hidden = d.elapsed > 0
  put("message", messageTime > d.elapsed ? message : "")
  if (labels.wheel) labels.wheel.style.transform = "rotate(" + d.steer * 88 + "deg)"
  fx.classList.toggle("turbo", d.boosting)
}
function interrupt() {
  controls.clear()
  motor.stop()
  if (screen === "drive") show("pause")
}
window.addEventListener("blur", interrupt)
window.addEventListener("pagehide", interrupt)
document.addEventListener("visibilitychange", () => {
  clock = performance.now()
  if (document.hidden) interrupt()
})
window.addEventListener("resize", () => {
  controls.clear()
  world.resize()
})
let hudAt = 0
function frame(now: number) {
  requestAnimationFrame(frame)
  const elapsed = Math.max(0, (now - clock) / 1000)
  if (document.hidden) {
    clock = now
    return
  }
  const driving = screen === "drive"
  const garage = screen === "home" || (screen === "settings" && last === "home")
  if (!driving && elapsed < 1 / 32) return
  clock = now
  const dt = Math.min(elapsed, 0.1)
  if (driving) {
    debt += dt
    while (debt >= STEP) {
      d.step(controls.state)
      debt -= STEP
      if (d.result) break
    }
    for (const event of d.events) handle(event)
    d.events.length = 0
    if (screen === "drive" && now - hudAt > 1000 / 60 - 1.5) {
      updateHud()
      hudAt = now
    }
    motor.update(d, screen === "drive")
  }
  world.render(
    d,
    garage ? "garage" : prefs.cabin ? "cabin" : "chase",
    driving || garage ? dt : 0,
    controls.state.brake,
    prefs.wheel,
  )
}
function present() {
  show("home")
  world.render(d, "garage", 0, false)
  performance.mark("tidal-drawn")
  requestAnimationFrame(() => performance.mark("tidal-ready"))
  requestAnimationFrame(frame)
}
present()
