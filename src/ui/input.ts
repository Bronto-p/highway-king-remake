import { neutral, type Controls } from "../game/drive"
import { clamp } from "../game/road"

const keys = new Map([
  ["KeyW", "gas"],
  ["ArrowUp", "gas"],
  ["KeyS", "brake"],
  ["ArrowDown", "brake"],
  ["KeyA", "left"],
  ["ArrowLeft", "left"],
  ["KeyD", "right"],
  ["ArrowRight", "right"],
  ["ShiftLeft", "boost"],
  ["ShiftRight", "boost"],
])
type Press = {
  kind: string
  button?: HTMLElement
  value: number
  start?: number
  tap?: number
  latch?: boolean
}
export class Controller {
  readonly state: Controls = neutral()
  private locked = false
  private held = new Map<string, Press>()
  constructor(
    root: HTMLElement,
    private active: () => boolean,
    private action: (key: string) => void,
    private tapThrottle: () => boolean,
  ) {
    window.addEventListener("keydown", (e) => {
      if (e.key === "Meta") this.clearKeys()
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return
      const k = keys.get(e.code)
      if (!e.repeat && (e.code === "KeyP" || e.code === "Escape")) this.action("pause")
      if (!e.repeat && e.code === "KeyC" && this.active()) this.action("camera")
      if (!e.repeat && e.code === "Space" && this.active()) {
        e.preventDefault()
        this.action("horn")
      }
      if (!k) return
      if (!e.repeat && !this.active() && k === "gas") this.action("quick")
      if (!this.active()) return
      e.preventDefault()
      if (!e.repeat) {
        this.action("wake")
        this.held.set(e.code, { kind: k, value: 1 })
        this.sync()
      }
    })
    window.addEventListener("keyup", (e) => {
      if (e.key === "Meta") this.clearKeys()
      else this.release(e.code)
    })
    root.addEventListener(
      "pointerdown",
      (e) => {
        if (!this.active() || e.button !== 0) return
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-control]")
        if (!el) return
        e.preventDefault()
        this.action("wake")
        const kind = el.dataset.control!
        if (kind === "gas" && this.isDown("gas") && this.tapThrottle()) return
        if (kind === "wheel" && this.isDown("wheel")) return
        // A host gesture may have cancelled the OS pointer before capture.
        try {
          el.setPointerCapture(e.pointerId)
        } catch (error) {
          if (!(error instanceof DOMException) || error.name !== "NotFoundError") throw error
          // Pointer release is also observed at the window boundary.
        }
        const press: Press = { kind, button: el, value: 1, latch: kind === "gas" && this.tapThrottle() }
        if (kind === "wheel") {
          const rect = el.getBoundingClientRect()
          press.start = rect.left + rect.width / 2
          if (
            Math.hypot(e.clientX - press.start, e.clientY - rect.top - rect.height / 2) <
            rect.width * 0.18
          )
            press.tap = e.timeStamp
          press.value = clamp((e.clientX - press.start) / (rect.width * 0.37), -1, 1)
        }
        this.held.set(String(e.pointerId), press)
        this.sync()
      },
      { passive: false },
    )
    root.addEventListener(
      "pointermove",
      (e) => {
        const press = this.held.get(String(e.pointerId))
        if (press?.kind !== "wheel" || !press.button) return
        e.preventDefault()
        press.value = clamp((e.clientX - press.start!) / (press.button.clientWidth * 0.37), -1, 1)
        if (Math.abs(press.value) > 0.4) press.tap = undefined
        this.sync()
      },
      { passive: false },
    )
    for (const name of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
      window.addEventListener(
        name,
        (e) => {
          const press = this.held.get(String(e.pointerId))
          if (name === "pointerup" && press?.tap !== undefined && e.timeStamp - press.tap < 220)
            this.action("horn")
          if (press?.latch && this.tapThrottle()) {
            const rect = press.button!.getBoundingClientRect()
            const inside =
              e.clientX >= rect.left &&
              e.clientX <= rect.right &&
              e.clientY >= rect.top &&
              e.clientY <= rect.bottom
            this.locked = name === "pointerup" && inside && !this.locked && !this.isDown("brake")
          }
          this.release(String(e.pointerId))
        },
        true,
      )
    }
    // Secondary touches do not consistently synthesize click on mobile.
    root.addEventListener("pointerup", (e) => {
      if (!this.active() || e.pointerType === "mouse") return
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-action]")
      if (!el || !el.dataset.action) return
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
    root.addEventListener("contextmenu", (e) => e.preventDefault())
    for (const name of ["touchstart", "touchmove"] as const) {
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
  }
  private clearKeys() {
    for (const [code, press] of this.held) if (!press.button) this.held.delete(code)
    this.sync()
  }
  private release(id: string) {
    const press = this.held.get(id)
    if (!press) return
    this.held.delete(id)
    this.sync()
  }
  private isDown(kind: string) {
    for (const press of this.held.values()) if (press.kind === kind) return true
    return false
  }
  private sync() {
    this.state.brake = this.isDown("brake")
    if (this.state.brake || !this.tapThrottle()) this.locked = false
    this.state.gas = this.locked || this.isDown("gas")
    this.state.boost = this.isDown("boost")
    this.state.turn = Number(this.isDown("right")) - Number(this.isDown("left"))
    for (const p of this.held.values()) if (p.kind === "wheel") this.state.turn = p.value
    for (const el of document.querySelectorAll<HTMLElement>("[data-control]")) {
      const gas = el.dataset.control === "gas"
      el.classList.toggle("down", gas ? this.state.gas : this.isDown(el.dataset.control!))
      if (gas) {
        const label = el.querySelector("span")
        if (label) label.textContent = this.locked ? "已锁定" : "油门"
        if (this.tapThrottle()) el.setAttribute("aria-pressed", String(this.locked))
        else el.removeAttribute("aria-pressed")
      }
    }
  }
  reconcile() {
    if (this.active()) this.sync()
  }
  clear() {
    this.locked = false
    this.held.clear()
    this.sync()
  }
}
