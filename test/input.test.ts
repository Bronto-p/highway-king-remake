import test from "node:test"
import assert from "node:assert/strict"
import { Controller } from "../src/ui/input"

test("an asynchronous setting change cannot silently latch or sustain the throttle", (t) => {
  class Pedal extends EventTarget {
    dataset = { control: "gas" }
    pressed: string | undefined
    querySelector() {
      return null
    }
    closest(key: string) {
      return key === "[data-control]" ? this : null
    }
    setPointerCapture() {}
    getBoundingClientRect() {
      return { left: 0, right: 50, top: 0, bottom: 100 }
    }
    setAttribute(_: string, v: string) {
      this.pressed = v
    }
    removeAttribute() {
      this.pressed = undefined
    }
    classList = { toggle() {} }
  }
  const gas = new Pedal(),
    win = new EventTarget()
  const globals = { window: win, document: { querySelectorAll: () => [gas] } }
  for (const [key, value] of Object.entries(globals)) {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor)
      else Reflect.deleteProperty(globalThis, key)
    })
  }
  let latch = false
  const controller = new Controller(
    gas as unknown as HTMLElement,
    () => true,
    () => {},
    () => latch,
  )
  const send = (type: string) =>
    (type === "pointerdown" ? gas : win).dispatchEvent(
      Object.assign(new Event(type), { pointerId: 7, button: 0, clientX: 23, clientY: 25 }),
    )
  send("pointerdown")
  assert.ok(controller.state.gas)
  latch = true
  controller.reconcile()
  send("pointerup")
  assert.equal(controller.state.gas, false)
  send("pointerdown")
  send("pointerup")
  assert.equal(controller.state.gas, true)
  assert.equal(gas.pressed, "true")
  latch = false
  controller.reconcile()
  assert.equal(controller.state.gas, false)
  assert.equal(gas.pressed, undefined)
  latch = true
  send("pointerdown")
  send("pointercancel")
  assert.equal(controller.state.gas, false)
})
