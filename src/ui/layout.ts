import { clamp } from "../game/road"

type Spot = { x: number; y: number; k: number }
type Saved = Record<string, Spot>
const store = "new_king_layout_v1"
const shape = (stage: HTMLElement) =>
  stage.clientWidth > stage.clientHeight ? "wide" : stage.clientHeight < 520 ? "half" : "tall"
function read(): Record<string, Saved> {
  try {
    const raw = JSON.parse(localStorage.getItem(store) ?? "{}")
    return raw && typeof raw === "object" ? raw : {}
  } catch {
    return {}
  }
}
const ok = (n: unknown, limit: number) =>
  typeof n === "number" && Number.isFinite(n) && Math.abs(n) <= limit
// Offsets are stored in percent of the screen, separately for each screen shape.
export function applyLayout(stage: HTMLElement) {
  const saved = read()[shape(stage)] ?? {}
  for (const el of stage.querySelectorAll<HTMLElement>("[data-part]")) {
    const s = saved[el.dataset.part!]
    const good = s && ok(s.x, 100) && ok(s.y, 100) && ok(s.k, 2)
    el.style.setProperty("--dx", (good ? s.x : 0) + "cqw")
    el.style.setProperty("--dy", (good ? s.y : 0) + "cqh")
    el.style.setProperty("--k", String(good ? clamp(s.k, 0.7, 1.5) : 1))
  }
}
export class LayoutEditor {
  private draft: Saved
  private chosen?: HTMLElement
  private grab?: { id: number; x: number; y: number; from: Spot }
  private readonly off = new AbortController()
  constructor(
    private readonly stage: HTMLElement,
    private readonly turned: () => boolean,
    private readonly done: (saved: boolean) => void,
  ) {
    this.draft = structuredClone(read()[shape(stage)] ?? {})
    stage.classList.add("editing")
    const bar = document.createElement("div")
    bar.className = "editbar"
    bar.innerHTML = `<b>拖动控件调整位置</b><label>大小<input type="range" min="70" max="150" value="100" disabled></label><button type="button" data-edit="reset">恢复默认</button><button type="button" data-edit="cancel">取消</button><button type="button" class="primary" data-edit="save">保存</button>`
    stage.append(bar)
    const slider = bar.querySelector("input")!
    const { signal } = this.off
    slider.addEventListener(
      "input",
      () => {
        if (!this.chosen) return
        this.spot(this.chosen).k = Number(slider.value) / 100
        this.paint(this.chosen)
      },
      { signal },
    )
    bar.addEventListener(
      "click",
      (e) => {
        const what = (e.target as HTMLElement).closest<HTMLElement>("[data-edit]")?.dataset.edit
        if (!what) return
        e.stopPropagation()
        if (what === "reset") {
          this.draft = {}
          for (const el of stage.querySelectorAll<HTMLElement>("[data-part]")) this.paint(el)
          slider.value = "100"
          return
        }
        if (what === "save") {
          const all = read()
          all[shape(stage)] = this.draft
          try {
            localStorage.setItem(store, JSON.stringify(all))
          } catch {
            /* The layout still applies until the page closes. */
          }
        }
        this.close(what === "save")
      },
      { signal },
    )
    stage.addEventListener(
      "pointerdown",
      (e) => {
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-part]")
        if (!el) return
        e.preventDefault()
        e.stopPropagation()
        this.chosen?.classList.remove("chosen")
        this.chosen = el
        el.classList.add("chosen")
        slider.disabled = false
        slider.value = String(this.spot(el).k * 100)
        this.grab = { id: e.pointerId, x: e.clientX, y: e.clientY, from: { ...this.spot(el) } }
      },
      { signal, capture: true },
    )
    window.addEventListener(
      "pointermove",
      (e) => {
        if (!this.grab || e.pointerId !== this.grab.id || !this.chosen) return
        let dx = e.clientX - this.grab.x,
          dy = e.clientY - this.grab.y
        if (this.turned()) [dx, dy] = [dy, -dx]
        const s = this.spot(this.chosen)
        s.x = clamp(this.grab.from.x + (dx / stage.clientWidth) * 100, -95, 95)
        s.y = clamp(this.grab.from.y + (dy / stage.clientHeight) * 100, -95, 95)
        this.paint(this.chosen)
        this.contain(this.chosen, s)
      },
      { signal },
    )
    for (const name of ["pointerup", "pointercancel"] as const)
      window.addEventListener(name, () => (this.grab = undefined), { signal })
    for (const name of ["click", "touchstart"] as const)
      stage.addEventListener(
        name,
        (e) => {
          if (!(e.target as HTMLElement).closest(".editbar")) {
            e.stopPropagation()
            if (e.cancelable) e.preventDefault()
          }
        },
        { signal, capture: true, passive: false },
      )
  }
  private spot(el: HTMLElement) {
    return (this.draft[el.dataset.part!] ??= { x: 0, y: 0, k: 1 })
  }
  private paint(el: HTMLElement) {
    const s = this.draft[el.dataset.part!] ?? { x: 0, y: 0, k: 1 }
    el.style.setProperty("--dx", s.x + "cqw")
    el.style.setProperty("--dy", s.y + "cqh")
    el.style.setProperty("--k", String(s.k))
  }
  // Never let a control leave the screen.
  private contain(el: HTMLElement, s: Spot) {
    const r = el.getBoundingClientRect(),
      b = this.stage.getBoundingClientRect()
    let dx = Math.max(0, b.left - r.left) - Math.max(0, r.right - b.right),
      dy = Math.max(0, b.top - r.top) - Math.max(0, r.bottom - b.bottom)
    if (!dx && !dy) return
    if (this.turned()) [dx, dy] = [dy, -dx]
    s.x += (dx / this.stage.clientWidth) * 100
    s.y += (dy / this.stage.clientHeight) * 100
    this.paint(el)
  }
  close(saved: boolean) {
    this.off.abort()
    this.chosen?.classList.remove("chosen")
    this.stage.classList.remove("editing")
    this.stage.querySelector(".editbar")?.remove()
    applyLayout(this.stage)
    this.done(saved)
  }
}
