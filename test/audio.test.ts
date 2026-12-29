import test from "node:test"
import assert from "node:assert/strict"
import { Motor } from "../src/game/audio"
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
  Object.assign(motor, { context: { currentTime: 0 }, master: { gain: { setTargetAtTime() {} } } })
  motor.enabled = false
  motor.onTrackError = () => notices++
  for (let pass = 1; pass <= 2; pass++) {
    for (let frame = 0; frame < 30; frame++) {
      motor.update(d, true)
      await Promise.resolve()
    }
    assert.equal(requests, pass)
    assert.equal(notices, pass)
    assert.equal(motor.music, true)
    motor.stop()
  }
})
