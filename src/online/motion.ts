import { Vector3 } from "three"
import type { Drive } from "../game/drive"
import { clamp, damp } from "../game/road"
import type { World } from "../view/scene"
import { Bubble, PlayerCar } from "../view/vehicle"
import { emotes, onlineDrive, standings, type Member, type Snapshot } from "./protocol"

// Client rendering follows short extrapolations of server poses. It cannot decide a result.
class Pose {
  readonly d: Drive
  private first = true
  private said = -1
  spoke = ""
  constructor(s: Snapshot, player: Member) {
    this.d = onlineDrive(s.seed, s.rules, player, player.slot)
  }
  update(p: Member, age: number, dt: number, running: boolean) {
    const d = this.d
    const fixed = this.first || !!p.result || !running || Math.abs(p.s - d.s) > 15
    const predict = fixed ? 0 : clamp(age + 0.036, 0, 0.165)
    const blend = (a: number, b: number) => (fixed ? b : damp(a, b, 28, dt))
    d.s = blend(d.s, p.s + p.speed * Math.cos(p.theta) * predict)
    d.x = blend(d.x, p.x + p.vx * predict)
    d.y = Math.max(0, blend(d.y, p.y + p.vy * predict))
    d.theta = blend(d.theta, p.theta)
    d.speed = blend(d.speed, p.speed)
    d.vx = blend(d.vx, p.vx)
    d.vy = blend(d.vy, p.vy)
    d.steer = blend(d.steer, p.steer)
    d.pitch = blend(d.pitch, p.pitch)
    d.elapsed = p.time + (running && !p.result ? clamp(age, 0, 0.15) : 0)
    if (!this.first) {
      if (p.hits > d.impacts) d.events.push("impact")
      if (p.jumps > d.jumps) d.events.push("jump")
      if (p.smashes > d.smashes) d.events.push("smash")
      if (p.close > d.closeCalls) d.events.push("close")
      if (p.flying && !d.flying) d.events.push("lift")
      if (Math.abs(p.kick) > d.kicking + 0.05) d.events.push("kick")
    }
    d.throttle = p.throttle
    d.braking = p.brake
    d.gear = p.gear
    d.facing = p.facing
    d.flying = p.flying && !p.result
    d.energy = p.energy
    d.beam = p.beam
    d.hazard = p.hazard
    d.blink = p.blink
    d.flash = p.flash
    d.kicking = Math.abs(p.kick)
    d.kickSide = Math.sign(p.kick) || 1
    d.damage = p.damage
    d.trip = p.trip
    d.impacts = p.hits
    d.jumps = p.jumps
    d.smashes = p.smashes
    d.combo = p.combo
    d.passes = p.passes
    d.closeCalls = p.close
    d.result = p.result === "left" ? "timeout" : p.result
    this.spoke = this.said >= 0 && p.emote[0] !== this.said ? emotes[p.emote[1]] : ""
    this.said = p.emote[0]
    this.first = false
  }
}
type Rival = { car: PlayerCar; pose: Pose; label: HTMLSpanElement; bubble: Bubble }
export class RaceMotion {
  private readonly local: Pose
  private readonly rivals = new Map<number, Rival>()
  private readonly position = new Vector3()
  readonly drive: Drive
  readonly code: string
  score = 0
  constructor(
    private readonly world: World,
    initial: Snapshot,
    readonly slot: number,
    labels: HTMLElement,
  ) {
    this.code = initial.code
    const self = initial.players.find((p) => p.slot === slot)!
    this.local = new Pose(initial, self)
    this.drive = this.local.d
    this.local.update(self, 0, 0, false)
    for (const p of initial.players) {
      if (p.slot === slot) continue
      const pose = new Pose(initial, p)
      const car = new PlayerCar(world.scene, pose.d.config.car.id)
      car.paint(pose.d.config.car.color)
      const label = document.createElement("span")
      label.className = "opponent"
      label.hidden = true
      labels.append(label)
      this.rivals.set(p.slot, { car, pose, label, bubble: new Bubble(world.scene) })
    }
    // The renderer calls back between clearing and committing the shared light sprites.
    world.peers = (dt) => {
      for (const { car, pose, bubble } of this.rivals.values()) {
        car.update(pose.d, dt, world.glows, world.contacts)
        bubble.update(car.root.position, 1.7, dt)
      }
    }
  }
  update(state: Snapshot, age: number, dt: number, show: boolean) {
    const running = state.stage === "racing"
    for (const [key, knock] of state.knocks)
      if (!this.drive.knocks.has(key)) this.drive.knocks.set(key, knock)
    const self = state.players.find((p) => p.slot === this.slot)!
    this.local.update(self, age, dt, running)
    this.score = self.score
    this.drive.runScript()
    if (this.local.spoke) this.world.emote(this.local.spoke)
    for (const p of state.players) {
      const remote = this.rivals.get(p.slot)
      if (!remote) continue
      const { pose, car, label, bubble } = remote
      pose.update(p, age, dt, running)
      if (pose.spoke) bubble.say(pose.spoke)
      const gap = pose.d.s - this.drive.s
      car.show(p.result !== "left" && Math.abs(gap) < 420)
      this.position.copy(car.root.position)
      this.position.y += 2.5
      this.position.project(this.world.camera)
      const v = this.position
      label.hidden =
        !show || !car.root.visible || v.z < 0 || v.z > 1 || Math.abs(v.x) > 0.9 || Math.abs(v.y) > 0.8
      if (!label.hidden) {
        label.style.left = (v.x + 1) * 50 + "%"
        label.style.top = (1 - v.y) * 50 + "%"
        label.textContent =
          p.slot + " 号" + (p.on ? (gap > 30 ? " · " + Math.round(gap) + " m" : "") : " · 断线")
      }
    }
    return standings(state.players, state.rules).findIndex((p) => p.slot === this.slot) + 1
  }
  dispose() {
    this.world.peers = undefined
    for (const r of this.rivals.values()) {
      r.label.remove()
      r.car.dispose()
      r.bubble.dispose(this.world.scene)
    }
    this.rivals.clear()
  }
}
