import test from "node:test"
import assert from "node:assert/strict"
import { Drive, neutral, STEP } from "../src/game/drive"
import { cars, chapters, dayKey, entry, achieved } from "../src/game/events"
import { clamp, DISTANCE } from "../src/game/road"
import { initial, Profile, parseProgress, encode, combine, storageKey } from "../src/game/profile"
import { timeLabel } from "../src/ui/screens"

function run(d: Drive, boost = false) {
  for (let i = 0; i < 60 / STEP && !d.result; i++) {
    // The last delivery uses the fast line to the right of the centre lane.
    const turn =
      d.config.mode === "story" && d.config.chapter === 3
        ? clamp((2.2 - d.x) * 0.49 - d.vx * 0.052, -1, 1)
        : 0
    d.step({ gas: true, turn, boost, brake: false })
  }
  return d
}
test("each commission is achievable and unlocks exactly once for a given run", () => {
  const disk = new Map<string, string>()
  const store = {
    getItem: (k: string) => disk.get(k) ?? null,
    setItem: (k: string, v: string) => {
      disk.set(k, v)
    },
  }
  const profile = new Profile(store)
  for (let i = 0; i < chapters.length; i++) {
    const d = run(new Drive(entry("story", i, cars[0], false)), i === 3)
    assert.ok(achieved(d), chapters[i].title)
    assert.equal(profile.finish(d)?.ok, true)
    assert.equal(profile.finish(d), null)
  }
  const fresh = new Profile(store)
  assert.equal(fresh.data.story, 15)
  assert.equal(fresh.data.metres, 6400)
  assert.ok(fresh.data.best[2] > 0)
  assert.ok(new TextEncoder().encode(disk.get(storageKey)).length <= 1024)
})
test("protected nitro impacts count in surge only, with a mandatory deadline", () => {
  const d = run(new Drive(entry("surge", 0, cars[0], false)), true)
  assert.ok(d.smashes >= 2 && achieved(d))
  const idle = new Drive(entry("surge", 0, cars[0], false))
  idle.step({ ...neutral(), gas: true })
  for (let i = 0; i < 46 / STEP; i++) idle.step(neutral())
  assert.equal(idle.result, "timeout")
  assert.equal(achieved(idle), false)
})
test("free drive continues across multiple route lengths, then parks", () => {
  const d = new Drive({ ...entry("cruise", 0, cars[0], false), traffic: 0 })
  for (let i = 0; i < 75 / STEP; i++) d.step({ ...neutral(), gas: true })
  assert.ok(d.s > DISTANCE * 2 && d.jumps >= 4)
  assert.equal(d.result, null)
  d.endCruise()
  d.endCruise()
  assert.equal(d.result, "finish")
  assert.equal(d.events.filter((x) => x === "finish").length, 1)
})
test("jet climbs under boost and settles back on its wheels", () => {
  const d = new Drive({ ...entry("sprint", 0, cars[3], false), traffic: 0 })
  for (let i = 0; i < 2 / STEP; i++) d.step({ ...neutral(), gas: true, boost: true })
  assert.ok(d.flying && d.y > 2.5)
  for (let i = 0; i < 1.8 / STEP; i++) d.step({ ...neutral(), brake: true })
  assert.ok(!d.flying && d.y === 0 && d.vy === 0)
})
test("daily conditions change at UTC+8 midnight and ignore vehicle and weather preferences", () => {
  const before = Date.parse("2026-12-31T15:59:59.999Z")
  assert.equal(dayKey(before), 20261231)
  assert.equal(dayKey(before + 1), 20270101)
  assert.deepEqual(entry("daily", 0, cars[0], true, 20261231), entry("daily", 0, cars[3], false, 20261231))
  assert.equal(timeLabel(59.99999), "0:59.99")
  assert.equal(timeLabel(60), "1:00.00")
})
test("cloud merge preserves record highs, new-day results, chapters and the newer preferences", () => {
  const local = {
    ...initial(),
    story: 3,
    best: [45, 67, 0, 300, 0],
    metres: 2000,
    changed: 52,
    day: 20270101,
    daily: 200,
  }
  const remote = {
    ...initial(),
    story: 7,
    metres: 6000,
    changed: 66,
    car: 3,
    best: [0, 22, 0, 400, 33],
    day: 20261231,
    daily: 400,
  }
  const combined = combine(local, remote)
  assert.deepEqual(combined.best, [45, 67, 0, 400, 33])
  assert.equal(combined.story, 7)
  assert.equal(combined.daily, 200)
  assert.equal(combined.car, 3)
  assert.deepEqual(parseProgress(encode(combined)), combined)
  assert.equal(parseProgress("bad"), null)
  assert.equal(parseProgress('{"v":9}'), null)
  assert.equal(parseProgress(JSON.stringify({ ...initial(), car: 3, paint: 7, metres: 0 }))?.car, 0)
})

test("a second tab changing settings cannot drop the first tab's unlocked chapters", () => {
  let raw = ""
  const disk = {
    getItem: () => raw || null,
    setItem: (_: string, value: string) => {
      raw = value
    },
  }
  const a = new Profile(disk),
    b = new Profile(disk)
  a.finish(run(new Drive(entry("story", 0, cars[0], false))))
  b.data.prefs.wheel = false
  b.saveChoices()
  const reloaded = new Profile(disk)
  assert.equal(reloaded.data.story, 1)
  assert.equal(reloaded.data.metres, 1600)
  assert.equal(reloaded.data.prefs.wheel, false)
})

test("daily weather and traffic seeds vary within each calendar month", () => {
  for (let month = 1; month <= 12; month++) {
    const sessions = Array.from({ length: 28 }, (_, i) =>
      entry("daily", 0, cars[1], false, 20270000 + month * 100 + i + 1),
    )
    assert.equal(new Set(sessions.map((s) => s.rain)).size, 2)
    assert.equal(new Set(sessions.map((s) => s.seed)).size, sessions.length)
  }
})
