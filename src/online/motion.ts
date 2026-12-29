import { Drive } from "../game/drive"
import { clamp, damp } from "../game/road"
import { onlineDrive, standings, type Member, type Snapshot } from "./protocol"
import { PlayerCar, reflections } from "../view/vehicle"
import type { World } from "../view/scene"
import { Vector3 } from "three"

// Client rendering follows short extrapolations of server poses. It cannot decide a result.
class Pose {
  readonly d: Drive
  private start: number[]
  private first = true
  constructor(s: Snapshot, player: Member) {
    this.d = onlineDrive(s.seed, s.rules, player, player.slot)
    this.start = this.d.traffic.map((v) => v.s)
  }
  update(p: Member, age: number, dt: number, running: boolean) {
    const d = this.d
    const fixed = this.first || p.result || !running || Math.abs(p.s - d.s) > 15
    const predict = fixed ? 0 : clamp(age + 0.036, 0, 0.165)
    const blend = (a: number, b: number) => (fixed ? b : damp(a, b, 28, dt))
    d.s = clamp(blend(d.s, p.s + p.speed * predict), 0, d.config.distance)
    d.x = blend(d.x, p.x + p.vx * predict)
    d.y = Math.max(0, blend(d.y, p.y + p.vy * predict))
    d.speed = blend(d.speed, p.speed)
    d.vx = blend(d.vx, p.vx)
    d.vy = blend(d.vy, p.vy)
    d.steer = blend(d.steer, p.steer)
    d.boost = p.boost
    d.boosting = p.boosting && !p.result
    d.elapsed = p.time + (running && !p.result ? clamp(age, 0, 0.15) : 0)
    if (!this.first) {
      if (p.hits > d.impacts) d.events.push("impact")
      if (p.jumps > d.jumps) d.events.push("jump")
    }
    d.throttle = p.throttle
    d.damage = p.damage
    d.impacts = p.hits
    d.jumps = p.jumps
    d.passes = p.passes
    d.result = p.result === "left" ? "timeout" : p.result
    for (const v of d.traffic) v.s = this.start[v.id] + v.speed * d.elapsed
    this.first = false
  }
}

type Rival = { car: PlayerCar; pose: Pose; label: HTMLSpanElement }
export class RaceMotion {
  private readonly local: Pose
  private readonly rivals = new Map<number, Rival>()
  private readonly position = new Vector3()
  private readonly environment = reflections()
  readonly drive: Drive
  readonly code: string
  constructor(
    private world: World,
    initial: Snapshot,
    readonly slot: number,
  ) {
    this.code = initial.code
    const self = initial.players.find((p) => p.slot === slot)!
    this.local = new Pose(initial, self)
    this.drive = this.local.d
    this.local.update(self, 0, 0, false)
    for (const p of initial.players) {
      if (p.slot === slot) continue
      const pose = new Pose(initial, p)
      const car = new PlayerCar(world.scene, this.environment, pose.d.config.car.id)
      car.paint(pose.d.config.car.color, initial.rules.rain)
      const label = document.createElement("span")
      label.className = "opponent"
      label.textContent = p.slot + " 号"
      label.hidden = true
      document.body.append(label)
      this.rivals.set(p.slot, { car, pose, label })
    }
  }
  update(state: Snapshot, age: number, dt: number, inside: boolean, show: boolean) {
    const running = state.stage === "racing"
    const self = state.players.find((p) => p.slot === this.slot)!
    this.local.update(self, age, dt, running)
    for (const p of state.players) {
      const remote = this.rivals.get(p.slot)
      if (!remote) continue
      const { pose, car, label } = remote
      pose.update(p, age, dt, running)
      const d = pose.d,
        gap = d.s - this.drive.s,
        side = Math.abs(d.x - this.drive.x)
      car.root.visible = car.shadow.visible =
        p.result !== "left" && gap > -12 && gap < 210 && !(side < 1.95 && gap < (inside ? 3.4 : 4.55))
      if (!car.root.visible) {
        label.hidden = true
        continue
      }
      car.update(d, dt, p.brake, false)
      this.position.copy(car.root.position)
      this.position.y += 2.4
      this.position.project(this.world.camera)
      const v = this.position
      label.hidden = !show || v.z < 0 || v.z > 1 || Math.abs(v.x) > 0.85 || Math.abs(v.y) > 0.7 || gap > 98
      if (!label.hidden) {
        label.style.left = (v.x + 1) * 50 + "%"
        label.style.top = (1 - v.y) * 50 + "%"
        label.textContent = p.slot + " 号" + (p.on ? "" : " · 断线")
      }
    }
    return standings(state.players).findIndex((p) => p.slot === this.slot) + 1
  }
  dispose() {
    for (const r of this.rivals.values()) {
      r.label.remove()
      r.car.dispose(this.world.scene)
    }
    this.rivals.clear()
    this.environment.dispose()
  }
}
