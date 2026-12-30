import { neutral, type Controls } from "../game/drive"
import { clamp } from "../game/road"

const held = new Map([
  ["KeyW", "gas"],
  ["ArrowUp", "gas"],
  ["KeyS", "brake"],
  ["ArrowDown", "brake"],
  ["KeyA", "left"],
  ["ArrowLeft", "left"],
  ["KeyD", "right"],
  ["ArrowRight", "right"],
  ["KeyF", "fly"],
  ["KeyJ", "front"],
  ["KeyK", "rear"],
])
const taps = new Map([
  ["Space", "horn"],
  ["KeyV", "beam"],
  ["Digit1", "flash"],
  ["Digit2", "hazard"],
  ["KeyQ", "signal-left"],
  ["KeyE", "signal-right"],
  ["ShiftLeft", "uturn"],
  ["ShiftRight", "uturn"],
  ["KeyR", "spin"],
  ["KeyL", "kick"],
  ["KeyG", "drone"],
  ["KeyC", "camera"],
  ["KeyZ", "shift-up"],
  ["KeyX", "shift-down"],
  ["KeyB", "reset"],
])
export const GEARS = ["P", "R", "N", "D"] as const
type Press = {
  kind: string
  button?: HTMLElement
  value: number
  from?: number
  tap?: number
  latch?: boolean
}

export class Controller {
  readonly state: Controls = neutral()
  private locked = false
  private readonly presses = new Map<string, Press>()
  constructor(
    private readonly root: HTMLElement,
    private readonly active: () => boolean,
    private readonly action: (key: string) => void,
    private readonly options: { latch: () => boolean; turned: () => boolean },
  ) {
    window.addEventListener("keydown", (e) => this.keydown(e))
    window.addEventListener("keyup", (e) => {
      if (e.key === "Meta") this.clearKeys()
      else this.release(e.code)
    })
    // Brake plus the scroll wheel works the shifter, one gear per notch.
    let notch = 0
    root.addEventListener(
      "wheel",
      (e) => {
        if (!this.active() || !this.state.brake || e.timeStamp - notch < 140 || Math.abs(e.deltaY) < 4)
          return
        notch = e.timeStamp
        this.action(e.deltaY < 0 ? "shift-up" : "shift-down")
      },
      { passive: true },
    )
    root.addEventListener("pointerdown", (e) => this.down(e), { passive: false })
    root.addEventListener("pointermove", (e) => this.move(e), { passive: false })
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const)
      window.addEventListener(name, (e) => this.up(e, name), true)
    this.secondaryTouches()
    root.addEventListener("contextmenu", (e) => e.preventDefault())
    for (const name of ["touchstart", "touchmove"] as const)
      root.addEventListener(
        name,
        (e) => {
          if (
            this.active() &&
            e.cancelable &&
            (e.target as HTMLElement).closest("[data-control],[data-action]")
          )
            e.preventDefault()
        },
        { passive: false },
      )
  }
  private keydown(e: KeyboardEvent) {
    if (e.key === "Meta") this.clearKeys()
    if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return
    if (!e.repeat && (e.code === "KeyP" || e.code === "Escape")) return this.action("pause")
    const kind = held.get(e.code),
      tap = taps.get(e.code)
    if (!this.active()) {
      if (
        !e.repeat &&
        (kind === "gas" || e.code === "Enter") &&
        !(document.activeElement instanceof HTMLButtonElement && e.code === "Enter")
      )
        this.action("quick")
      return
    }
    if (!kind && !tap) return
    e.preventDefault()
    if (e.repeat) return
    this.action("wake")
    if (tap) this.action(tap)
    if (kind) {
      this.presses.set(e.code, { kind, value: 1 })
      this.sync()
    }
  }
  // Pointer offset from a control's centre, in the frame of the (possibly rotated) stage.
  private offset(e: PointerEvent, el: HTMLElement) {
    const r = el.getBoundingClientRect(),
      dx = e.clientX - r.left - r.width / 2,
      dy = e.clientY - r.top - r.height / 2
    return this.options.turned()
      ? { x: dy, y: -dx, w: r.height, h: r.width }
      : { x: dx, y: dy, w: r.width, h: r.height }
  }
  private shift(e: PointerEvent, el: HTMLElement) {
    const o = this.offset(e, el)
    const across = o.w > o.h
    const t = across ? o.x / o.w + 0.5 : o.y / o.h + 0.5
    this.action("gear-" + GEARS[clamp(Math.floor(t * 4), 0, 3)])
  }
  private down(e: PointerEvent) {
    if (!this.active() || e.button !== 0) return
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-control]")
    if (!el) return
    e.preventDefault()
    this.action("wake")
    const kind = el.dataset.control!
    if (kind === "gas" && this.isDown("gas") && this.options.latch()) return
    if (kind === "wheel" && this.isDown("wheel")) return
    // A host gesture may have cancelled the OS pointer before capture.
    try {
      el.setPointerCapture(e.pointerId)
    } catch (error) {
      if (!(error instanceof DOMException) || error.name !== "NotFoundError") throw error
      // Pointer release is also observed at the window boundary.
    }
    const press: Press = { kind, button: el, value: 1, latch: kind === "gas" && this.options.latch() }
    if (kind === "shift") this.shift(e, el)
    if (kind === "wheel") {
      const o = this.offset(e, el)
      // Steering is relative to where the thumb lands, so touching the rim never jerks the car.
      press.from = o.x
      press.value = 0
      if (Math.hypot(o.x, o.y) < o.w * 0.17) press.tap = e.timeStamp
    }
    this.presses.set(String(e.pointerId), press)
    this.sync()
  }
  private move(e: PointerEvent) {
    const press = this.presses.get(String(e.pointerId))
    if (!press?.button || (press.kind !== "wheel" && press.kind !== "shift")) return
    e.preventDefault()
    if (press.kind === "shift") return this.shift(e, press.button)
    const o = this.offset(e, press.button)
    press.value = clamp((o.x - press.from!) / (o.w * 0.4), -1, 1)
    if (Math.abs(press.value) > 0.12) press.tap = undefined
    this.sync()
  }
  private up(e: PointerEvent, name: string) {
    const press = this.presses.get(String(e.pointerId))
    if (name === "pointerup" && press?.tap !== undefined && e.timeStamp - press.tap < 220)
      this.action("horn")
    if (press?.latch && this.options.latch()) {
      const r = press.button!.getBoundingClientRect()
      const inside =
        e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom
      this.locked = name === "pointerup" && inside && !this.locked && !this.isDown("brake")
    }
    this.release(String(e.pointerId))
  }
  // Secondary touches do not consistently synthesize click on mobile.
  private secondaryTouches() {
    this.root.addEventListener("pointerup", (e) => {
      if (!this.active() || e.pointerType === "mouse") return
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-action]")
      if (!el?.dataset.action) return
      const r = el.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return
      e.preventDefault()
      // A pen can still send a compatibility click on the same element.
      const dropClick = (event: MouseEvent) => {
        if (event.detail !== 0) event.stopPropagation()
      }
      el.addEventListener("click", dropClick, { once: true })
      window.setTimeout(() => el.removeEventListener("click", dropClick), 450)
      this.action(el.dataset.action)
    })
  }
  private clearKeys() {
    for (const [code, press] of this.presses) if (!press.button) this.presses.delete(code)
    this.sync()
  }
  private release(id: string) {
    if (this.presses.delete(id)) this.sync()
  }
  private isDown(kind: string) {
    for (const press of this.presses.values()) if (press.kind === kind) return true
    return false
  }
  private sync() {
    const s = this.state
    s.brake = this.isDown("brake")
    if (s.brake || !this.options.latch()) this.locked = false
    s.gas = this.locked || this.isDown("gas")
    s.fly = this.isDown("fly")
    s.front = this.isDown("front")
    s.rear = this.isDown("rear")
    s.turn = Number(this.isDown("right")) - Number(this.isDown("left"))
    for (const p of this.presses.values()) if (p.kind === "wheel") s.turn = p.value
    for (const el of this.root.querySelectorAll<HTMLElement>("[data-control]")) {
      const gas = el.dataset.control === "gas"
      el.classList.toggle("down", gas ? s.gas : this.isDown(el.dataset.control!))
      if (!gas) continue
      const label = el.querySelector("span")
      if (label) label.textContent = this.locked ? "已锁定" : "油门"
      if (this.options.latch()) el.setAttribute("aria-pressed", String(this.locked))
      else el.removeAttribute("aria-pressed")
    }
  }
  reconcile() {
    if (this.active()) this.sync()
  }
  clear() {
    this.locked = false
    this.presses.clear()
    this.sync()
  }
}
