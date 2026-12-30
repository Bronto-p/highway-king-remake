import test from "node:test"
import assert from "node:assert/strict"
import { Motor, revs, voices } from "../src/game/audio"
import { cars } from "../src/game/cars"
import { Drive, standard } from "../src/game/drive"

test("a failed soundtrack loads only once per drive and preserves the music preference", async (t) => {
  let requests = 0,
    notices = 0
  t.mock.method(globalThis, "fetch", async () => {
    requests++
    throw Error("offline")
  })
  const motor = new Motor(),
    d = new Drive(standard())
  // Isolate the failed fetch path. No audio decoding occurs when the network is offline.
  const gain = { setTargetAtTime() {} }
  Object.assign(motor, {
    c: { currentTime: 0 },
    master: { gain },
    engine: { out: { gain } },
    buzz: { gain: { gain } },
    beds: {},
  })
  motor.enabled = false
  motor.onTrackError = () => notices++
  for (let pass = 1; pass <= 2; pass++) {
    for (let frame = 0; frame < 30; frame++) {
      motor.update(d, true, 1 / 60, false)
      await Promise.resolve()
    }
    assert.equal(requests, pass)
    assert.equal(notices, pass)
    assert.equal(motor.volume, 0.5)
    motor.stop()
  }
})

test("every vehicle has its own engine and climbs through its gears without leaving the rev range", () => {
  for (const car of cars) {
    const v = voices[car.id]
    assert.ok(v, car.id)
    let gear = 0
    for (let speed = 0; speed <= car.top * 1.2; speed += 0.5) {
      const now = revs(v, speed)
      assert.ok(now.gear >= gear && now.rpm >= 0 && now.rpm <= 1.05)
      gear = now.gear
    }
    assert.equal(gear, v.gears.length - 1, car.id + " reaches top gear")
  }
})
