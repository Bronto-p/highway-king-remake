import assert from "node:assert/strict"
import test from "node:test"
import { Drive, neutral, standard, STEP } from "../src/game/drive"
import { EDGE, RAMPS } from "../src/game/road"

const gas = { ...neutral(), gas: true }
function advance(d: Drive, seconds: number, input = gas) {
  for (let i = 0; i < Math.round(seconds / STEP); i++) d.step(input)
}

test("clock waits for initial pedal and braking wins over simultaneous boost", () => {
  const d = new Drive(standard())
  advance(d, 4, neutral())
  assert.equal(d.elapsed, 0)
  advance(d, 3)
  assert.ok(d.speed * 3.6 > 85)
  advance(d, 3, { ...gas, brake: true, boost: true })
  assert.equal(d.speed, 0)
  assert.ok(!d.boosting)
})

test("reproducible traffic, actual aerial arc, finish and frozen result", () => {
  const a = new Drive(standard()),
    b = new Drive(standard())
  assert.deepEqual(a.traffic, b.traffic)
  const d = new Drive({ ...standard(), traffic: 0 })
  d.s = RAMPS[0].s - 10
  d.speed = 42
  advance(d, 0.6)
  assert.ok(d.y > 1)
  advance(d, 2)
  assert.equal(d.y, 0)
  assert.equal(d.jumps, 1)
  advance(d, 40)
  assert.equal(d.result, "finish")
  const score = d.score
  advance(d, 5)
  assert.equal(d.score, score)
  assert.equal(d.events.filter((e) => e === "finish").length, 1)
})

test("rails contain the vehicle and invulnerability prevents repeated frame damage", () => {
  const d = new Drive(standard())
  advance(d, 1.8, { ...gas, turn: -1 })
  assert.ok(Math.abs(d.x) < EDGE)
  assert.equal(d.impacts, 1)
  assert.ok(d.damage > 0)
  d.resetPosition()
  assert.equal(d.x, 0)
  assert.equal(d.speed, 0)
  assert.equal(d.impacts, 1)
})

test("collision, near miss and a wreck lead to different outcomes", () => {
  for (const [side, damage] of [
    [0, 0],
    [2.5, 0],
    [0, 90],
  ]) {
    const d = new Drive(standard())
    d.speed = 44
    d.damage = damage
    Object.assign(d.traffic[0], { s: 4, x: side, speed: 18 })
    advance(d, 1)
    assert.equal(d.impacts, Number(side === 0))
    assert.equal(d.closeCalls, Number(side > 0))
    assert.equal(d.result, damage ? "wreck" : null)
  }
})

test("the complete route ends under continuous input without forced resets", () => {
  const d = new Drive(standard())
  advance(d, 60)
  assert.equal(d.result, "finish")
  assert.equal(d.s, d.config.distance)
  assert.ok(d.jumps >= 1 && d.passes > 0)
  assert.ok(d.damage < 100)
})

test("rain increases stopping distance and boost reserves are bounded", () => {
  const drive = (rain: boolean) => {
    const d = new Drive({ ...standard(), rain, traffic: 0 })
    advance(d, 2, { ...gas, boost: true })
    assert.ok(d.boost >= 0 && d.boost <= 10)
    const at = d.s
    advance(d, 6, { ...neutral(), brake: true })
    assert.equal(d.speed, 0)
    return d.s - at
  }
  assert.ok(drive(true) > drive(false))
})

test("traffic follows its lane without overlap or visible respawns", () => {
  const d = new Drive(standard())
  const last = d.traffic.map((v) => v.s)
  let recycled = 0
  for (let tick = 0; tick < 7200 && !d.result; tick++) {
    d.step(gas)
    for (const v of d.traffic) {
      if (v.s - last[v.id] > 1) {
        recycled++
        assert.ok(v.s - d.s > 445)
      }
      last[v.id] = v.s
      for (const other of d.traffic) {
        if (v.id >= other.id || v.lane !== other.lane) continue
        assert.ok(Math.abs(v.s - other.s) > 7)
      }
    }
  }
  assert.ok(recycled > 5)
})
test("following traffic brakes for the player and protection cannot award a pass", () => {
  const d = new Drive(standard())
  d.s = 12
  const v = d.traffic[0]
  Object.assign(v, { s: 0, lane: 1, x: 0, kind: 1, speed: 23, passed: true })
  advance(d, 1, { ...gas, brake: true })
  assert.ok(v.s < d.s - 4.4)
  assert.equal(d.impacts, 0)
  const shielded = new Drive(standard())
  shielded.invulnerable = 1.4
  shielded.speed = 42
  Object.assign(shielded.traffic[0], { s: 4, x: 0, kind: 1, speed: 15 })
  advance(shielded, 0.7)
  assert.equal(shielded.impacts, 0)
  assert.equal(shielded.passes, 0)
  assert.equal(shielded.closeCalls, 0)
})

test("a vehicle touched during protection still collides when protection ends", () => {
  const d = new Drive(standard())
  d.invulnerable = 0.08
  d.speed = 17
  const v = d.traffic[0]
  Object.assign(v, { s: 3, x: 0, lane: 1, kind: 1, speed: 17 })
  advance(d, 0.04)
  assert.ok(v.touched && !v.hit)
  advance(d, 0.08)
  assert.equal(d.impacts, 1)
  assert.equal(d.passes, 0)
})
