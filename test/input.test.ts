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
    querySelectorAll() {
      return [this]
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
    { latch: () => latch, turned: () => false },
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

test("steering follows the thumb from where it lands, also when the picture is turned a quarter", (t) => {
  const win = new EventTarget()
  class Rim extends EventTarget {
    dataset = { control: "wheel" }
    classList = { toggle() {} }
    closest(key: string) {
      return key === "[data-control]" ? this : null
    }
    querySelector() {
      return null
    }
    querySelectorAll() {
      return [this]
    }
    setPointerCapture() {}
    getBoundingClientRect() {
      return { left: 0, top: 0, right: 100, bottom: 100, width: 100, height: 100 }
    }
  }
  const before = Object.getOwnPropertyDescriptor(globalThis, "window")
  Object.defineProperty(globalThis, "window", { value: win, configurable: true })
  t.after(() =>
    before
      ? Object.defineProperty(globalThis, "window", before)
      : Reflect.deleteProperty(globalThis, "window"),
  )
  const rim = new Rim(),
    heard: string[] = []
  let turned = false
  const c = new Controller(
    rim as unknown as HTMLElement,
    () => true,
    (key) => heard.push(key),
    { latch: () => false, turned: () => turned },
  )
  const send = (type: string, clientX: number, clientY: number) =>
    (type === "pointerup" ? win : rim).dispatchEvent(
      Object.assign(new Event(type), { pointerId: 1, button: 0, clientX, clientY }),
    )
  send("pointerdown", 10, 50)
  assert.equal(c.state.turn, 0)
  send("pointermove", 30, 50)
  assert.equal(c.state.turn, 0.5)
  send("pointermove", 99, 50)
  assert.equal(c.state.turn, 1)
  send("pointerup", 99, 50)
  assert.equal(c.state.turn, 0)
  turned = true
  send("pointerdown", 50, 10)
  send("pointermove", 50, 30)
  assert.equal(c.state.turn, 0.5)
  send("pointerup", 50, 30)
  assert.ok(!heard.includes("horn"))
  send("pointerdown", 50, 50)
  send("pointerup", 50, 50)
  assert.ok(heard.includes("horn"))
})
