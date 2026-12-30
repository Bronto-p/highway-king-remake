// Visual test bench: any landscape, hour, vehicle and camera without playing to it.
import { carById } from "../src/game/cars"
import { Drive, neutral, standard, STEP } from "../src/game/drive"
import type { Biome } from "../src/game/road"
import { clamp, LANES } from "../src/game/road"
import { World, type CameraMode } from "../src/view/scene"

const world = new World(document.querySelector("canvas")!)
type Shot = {
  biome?: string
  car?: string
  cam?: CameraMode
  hour?: number
  wet?: boolean
  s?: number
  run?: number
  x?: number
  speed?: number
  exits?: boolean
  orbit?: number
  color?: number
  mirror?: boolean
  steer?: number
  traffic?: number
  beam?: boolean
  fly?: boolean
  spawn?: number
  wheelie?: boolean
  kick?: boolean
  chapter?: number
}
Object.assign(window, {
  world,
  async shoot(o: Shot) {
    const car = { ...carById(o.car ?? "sedan") }
    if (o.color !== undefined) car.color = o.color
    const d = new Drive({
      ...standard(),
      car,
      seed: 5,
      biome: o.biome as Biome,
      only: o.exits ? undefined : (o.biome as Biome),
      exits: !!o.exits,
      hour: o.hour ?? 10,
      weather: o.wet ? "rain" : "clear",
      traffic: o.traffic ?? 1,
      ramps: 0,
    })
    if (o.wet) d.wet = 1
    d.s = o.s ?? 300
    for (const v of d.traffic) v.s += d.s
    d.x = o.x ?? LANES[1]
    d.speed = o.speed ?? 24
    d.beam = !!o.beam
    if (o.spawn) d.spawn(o.spawn, d.s + 34, 2, d.speed)
    world.orbit = o.orbit ?? 0.62
    world.mirror = o.mirror ? { x: innerWidth / 2 - 110, y: 12, w: 220, h: 90 } : null
    const t0 = performance.now()
    let frames = 0
    for (let t = 0; t < (o.run ?? 1); t += 1 / 30) {
      for (let i = 0; i < 4; i++)
        d.step(
          {
            ...neutral(),
            gas: d.speed < (o.speed ?? 24),
            fly: !!o.fly,
            front: !!o.wheelie,
            turn: o.steer ?? clamp(((o.x ?? 0) - d.x) * 0.4 - d.vx * 0.2, -1, 1),
          },
          STEP,
        )
      if (o.kick && d.kicking <= 0) d.command("kick")
      world.react(d, d.events)
      d.events.length = 0
      world.render(d, o.cam ?? "chase", 1 / 30)
      frames++
      if (frames % 10 === 0) await new Promise((r) => requestAnimationFrame(r))
    }
    world.renderer.getContext().finish()
    const info = world.renderer.info
    return {
      ms: (performance.now() - t0) / frames,
      calls: info.render.calls,
      tris: info.render.triangles,
      geo: info.memory.geometries,
      tex: info.memory.textures,
    }
  },
})
document.title = "ready"
