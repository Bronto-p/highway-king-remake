import assert from "node:assert/strict"
import { test } from "node:test"
import { cars, carById } from "../src/game/cars"
import {
  Drive,
  neutral,
  RAMP,
  RIDER,
  standard,
  STEP,
  SUPER,
  type Controls,
  type Session,
} from "../src/game/drive"
import { achieved, begin, entry } from "../src/game/modes"
import { biomes, clamp, EXIT, LANES, Route, SEGMENT } from "../src/game/road"

const make = (extra: Partial<Session> = {}) =>
  new Drive({ ...standard(), traffic: 0, ramps: 0, weather: "clear", ...extra })
function run(
  d: Drive,
  seconds: number,
  input: Partial<Controls> | ((d: Drive) => Partial<Controls>),
  each?: (d: Drive) => void,
) {
  for (let i = 0; i < seconds / STEP && !d.result; i++) {
    d.step({ ...neutral(), ...(typeof input === "function" ? input(d) : input) })
    each?.(d)
    d.events.length = 0
  }
  return d
}
const hold =
  (x: number, gas = true) =>
  (d: Drive) => ({ gas, turn: clamp((x - d.x) * 0.5 - d.vx * 0.2, -1, 1) })

test("every vehicle accelerates to its own top speed", () => {
  for (const car of cars) {
    const d = run(make({ car }), 60, hold(0))
    assert.ok(d.speed > car.top * 0.86 && d.speed <= car.top + 0.5, car.id + " " + d.speed)
  }
})
test("the truck is far slower off the line than the motorcycle", () => {
  const moto = run(make({ car: carById("moto") }), 5, hold(0)),
    truck = run(make({ car: carById("truck") }), 5, hold(0))
  assert.ok(moto.speed > truck.speed * 2)
})
test("holding full lock never sends a car through the rails", () => {
  for (const turn of [-1, 1])
    run(make({ exits: false, smash: true }), 12, { gas: true, turn }, (d) => assert.ok(Math.abs(d.x) < 7.2))
})
test("gears refuse unsafe changes, and reverse goes backwards", () => {
  const d = run(make(), 4, hold(0))
  d.command("R")
  assert.equal(d.gear, "D")
  run(d, 5, { brake: true })
  assert.ok(Math.abs(d.speed) < 0.01)
  d.command("R")
  const s = d.s
  run(d, 3, { gas: true })
  assert.ok(d.s < s - 5)
  run(d, 4, { brake: true })
  d.command("P")
  assert.equal(d.gear, "P")
  const parked = d.s
  run(d, 2, { gas: true })
  assert.ok(Math.abs(d.s - parked) < 0.02)
})
test("a U-turn reverses travel and a second one restores it", () => {
  const d = run(make(), 1.5, hold(0))
  d.command("uturn")
  run(d, 2, {})
  assert.equal(d.facing, -1)
  const s = d.s
  run(d, 3, { gas: true })
  assert.ok(d.s < s)
  run(d, 3, { brake: true })
  d.command("uturn")
  run(d, 2, {})
  assert.equal(d.facing, 1)
})
test("a spin keeps momentum and heading", () => {
  const d = run(make(), 6, hold(0))
  const v = d.speed
  d.command("spin")
  run(d, 1.2, { gas: true })
  assert.ok(d.speed > v * 0.8)
  assert.ok(Math.abs(d.theta) < 0.15)
})
test("the flying car climbs, glides and refills", () => {
  const d = run(make({ car: carById("sky") }), 5, hold(0))
  run(d, 2, { gas: true, fly: true })
  assert.ok(d.y > 4.5)
  const left = d.energy
  assert.ok(left < 80)
  run(d, 8, { gas: true })
  assert.equal(d.y, 0)
  assert.ok(d.energy > left)
})
test("ramp trucks launch a faster car", () => {
  for (const kind of [RAMP, SUPER]) {
    const d = run(make({ car: carById("sky") }), 6, hold(0))
    d.spawn(kind, d.s + 90, 1, kind === RAMP ? 13 : 0)
    let peak = 0
    run(d, 8, hold(0), () => (peak = Math.max(peak, d.y)))
    assert.equal(d.jumps, 1)
    assert.ok(peak > (kind === RAMP ? 3.6 : 9), String(peak))
    assert.equal(d.damage, 0)
  }
})
test("the front of a ramp truck is still a solid vehicle", () => {
  const d = run(make(), 5, hold(0))
  d.spawn(RAMP, d.s + 40, 2, 0)
  d.x = LANES[2] - 2.2
  run(d, 3, { gas: true, turn: 0.4 })
  assert.ok(d.damage > 0)
})
test("taking an exit leads to the signed landscape", () => {
  const d = make()
  d.s = EXIT.open + 90
  d.speed = 22
  const next = biomes[d.route.exitOf(0)].id
  let entered = false
  run(
    d,
    26,
    (d) => (d.branch ? { gas: d.speed < 22, turn: 0.12 } : hold(d.s < 1300 ? 8.6 : 0)(d)),
    () => {
      entered ||= d.branch
    },
  )
  assert.ok(entered)
  assert.equal(d.exits, 1)
  assert.ok(d.s > SEGMENT)
  assert.equal(d.route.biome(SEGMENT + 50).id, next)
})
test("routes visit every landscape without repeats", () => {
  for (let seed = 0; seed < 60; seed++) {
    const route = new Route(seed)
    const seen = new Set<number>()
    for (let i = 0; i < 11; i++) {
      seen.add(route.at(i))
      assert.notEqual(route.at(i), route.at(i + 1))
    }
    assert.equal(seen.size, 11)
  }
})
test("rampage launches traffic, scores combos and never wrecks", () => {
  const config = entry("rampage", 0, cars[0], { weather: "auto", clock: "auto" }, 21)
  const d = run(begin(config), 60, (d) => {
    const target = d.traffic
      .filter((v) => !v.hit && v.s > d.s && v.s < d.s + 90)
      .sort((a, b) => a.s - b.s)[0]
    return hold(target?.x ?? 0)(d)
  })
  assert.ok(d.smashes > 12, String(d.smashes))
  assert.equal(d.damage, 0)
  assert.ok(d.bestCombo > 1)
})
test("traffic keeps its distance when the player does nothing", () => {
  const d = begin(entry("normal", 0, cars[0], { weather: "clear", clock: "day" }, 5))
  d.started = true
  let worst = 9
  run(d, 90, {}, () => {
    for (const a of d.traffic)
      for (const b of d.traffic)
        if (a.id < b.id && Math.abs(a.x - b.x) < 1.5) worst = Math.min(worst, Math.abs(a.s - b.s))
  })
  assert.ok(worst > 3.6, String(worst))
  assert.equal(d.damage, 0)
})
test("a careless driver wrecks in normal mode", () => {
  const d = run(begin(entry("normal", 0, cars[0], { weather: "clear", clock: "day" }, 5)), 240, {
    gas: true,
    turn: 0.05,
  })
  assert.equal(d.result, "wreck")
})
test("motorcycle wheelies score, and holding one too long falls", () => {
  const d = run(make({ car: carById("moto") }), 5, hold(0))
  run(d, 0.8, { gas: true, front: true })
  run(d, 2, { gas: true })
  assert.ok(d.wheelie > 10)
  assert.equal(d.damage, 0)
  run(d, 4, { gas: true, front: true })
  assert.ok(d.damage > 0)
})

const story = (i: number) => begin(entry("story", i, cars[0], { weather: "auto", clock: "auto" }, 1))
test("story 1: horn keeps the driver awake until the service area", () => {
  const d = story(0)
  for (const v of d.traffic) v.s -= 5000
  let next = 0
  run(
    d,
    260,
    (d) => {
      const left = 2732 - d.s
      if (d.elapsed > next && d.mission!.hud().ratio > 0.5) {
        d.command("horn")
        next = d.elapsed + 1.6
      }
      if (d.speed < 0.3 && left < 20) d.command("P")
      const stop = d.speed ** 2 / 14
      return { ...hold(LANES[2])(d), gas: left > stop + 12 && d.speed < 24, brake: left < stop + 2 }
    },
    (d) => {
      for (const v of d.traffic) if (Math.abs(v.s - d.s) < 60) v.s -= 400
    },
  )
  assert.equal(d.result, "finish", JSON.stringify(d.mission))
  const asleep = run(story(0), 120, (d) => ({ gas: d.speed < 10 }))
  assert.equal(asleep.result, "timeout")
})
test("story 2: careful driving saves the melons and reckless driving loses them", () => {
  const d = story(1)
  run(d, 170, hold(0), (d) => {
    for (const v of d.traffic) if (Math.abs(v.s - d.s) < 60) v.s -= 400
  })
  assert.equal(d.result, "finish")
  assert.equal(d.mission!.load, 40)
  const wild = run(story(1), 160, (d) => ({ gas: true, turn: Math.sin(d.elapsed * 2.2) > 0 ? 1 : -1 }))
  assert.ok(wild.mission!.load! < 40)
})
test("story 3: riders can be caught and kicked off", () => {
  const d = story(2)
  let wait = 0
  run(d, 150, (d) => {
    const r = d.traffic
      .filter((v) => v.kind === RIDER && !v.hit)
      .sort((a, b) => Math.abs(a.s - d.s) - Math.abs(b.s - d.s))[0]
    if (!r) return hold(0)(d)
    const gap = r.s - d.s
    if (Math.abs(gap) < 2 && Math.abs(r.x - d.x) < 1.9 && d.elapsed > wait) {
      d.command("kick")
      wait = d.elapsed + 0.7
    }
    return { ...hold(r.x + (r.x > 0 ? -1.4 : 1.4))(d), gas: gap > 1 || d.speed < r.speed, brake: gap < -4 }
  })
  assert.equal(d.result, "finish", JSON.stringify(d.mission!.hud()))
  assert.ok(achieved(d))
})
test("story 4: the drone lights the ring course on autopilot", () => {
  const d = story(3)
  d.mission!.deploy!(d)
  run(d, 120, (d) => {
    const p = d.mission!.drone!,
      s = d.s + p.ahead
    const r = d.mission!.rings!.find((r) => r.s > s)
    if (!r) return {}
    return { turn: clamp((r.x - p.x) * 0.7, -1, 1), gas: r.h - p.h > 0.2, brake: r.h - p.h < -0.2 }
  })
  assert.equal(d.result, "finish", JSON.stringify(d.mission!.hud()))
  assert.equal(d.damage, 0)
})
