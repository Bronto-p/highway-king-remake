import * as T from "three"
import { Drive } from "../game/drive"
import { clamp, damp, grade, roadX, roadY, yaw } from "../game/road"
import { Atmosphere } from "./atmosphere"
import { basic, MeshBatch } from "./mesh"
import { Harbor, TireFx } from "./harbor"
import { Scenery } from "./scenery"
import { PlayerCar, reflections, TrafficView } from "./vehicle"

export type CameraMode = "garage" | "chase" | "cabin"
class Cabin {
  readonly root = new T.Group()
  private wheel = new T.Group()
  constructor(camera: T.Camera) {
    camera.add(this.root)
    const b = new MeshBatch(),
      dash = 0x172332,
      glass = 0x354655
    b.box(0, -0.594, -0.91, 3.9, 0.48, 0.48, dash)
    b.box(0, -0.383, -0.794, 3.9, 0.025, 0.23, glass)
    b.box(0, -0.437, -0.675, 3.92, 0.011, 0.025, 0x73dde0)
    b.box(0, -0.561, -0.635, 3.86, 0.185, 0.125, 0x111a27)
    b.box(0, -0.379, -0.722, 0.44, 0.175, 0.159, 0x0a1822)
    for (let i = -14; i <= 14; i++) {
      if (Math.abs(i) < 7) continue
      const a = (i / 14) * 1.2
      b.box(
        Math.sin(a) * 0.177,
        -0.37 + 0.067 * Math.cos(a),
        -0.637,
        0.005,
        i % 3 ? 0.012 : 0.021,
        0.004,
        i > 9 ? 0xff6245 : 0xc4edef,
      )
    }
    for (let side of [-1, 1]) {
      for (let j = 0; j < 5; j++)
        b.box(side * 0.406, -0.414 + j * 0.012, -0.661, 0.152, 0.006, 0.013, 0x080e16)
      b.beam([side * 0.32, -0.343, -1.1], [side * 0.645, -0.346, -1.103], 0.01, 0x151820, 4)
      b.beam([side * 0.48, -0.343, -1.08], [side * 0.82, -0.346, -1.14], 0.008, 0x151820, 4)
    }
    b.add(this.root, basic())
    const ring = new T.Mesh(
      new T.TorusGeometry(0.148, 0.016, 8, 48),
      new T.MeshPhongMaterial({ color: 0x18222a }),
    )
    this.wheel.add(ring)
    const spokes = new MeshBatch()
    for (let i = 0; i < 3; i++) {
      const a = [0, Math.PI, Math.PI * 1.5][i]
      spokes.beam([0, 0, 0], [Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0], 0.017, 0x82919a)
    }
    spokes.box(0, 0, 0.02, 0.108, 0.082, 0.028, 0x1e2a34)
    spokes.box(0, 0, 0.037, 0.046, 0.008, 0.002, 0x6af1dd)
    spokes.box(0, 0.15, 0.005, 0.014, 0.033, 0.026, 0xff6128)
    spokes.add(this.wheel, basic())
    this.root.add(this.wheel)
    this.wheel.position.set(0, -0.322, -0.509)
  }
  update(d: Drive, camera: T.PerspectiveCamera, showWheel: boolean) {
    this.wheel.visible = showWheel
    const scale = Math.tan((camera.fov * Math.PI) / 360)
    this.root.scale.set(1, scale * 1.6, 1)
    this.root.scale.x = Math.min(1.24, scale * camera.aspect * 1.5)
    this.wheel.rotation.z = -d.steer * 1.05
  }
}

export class World {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(55, 1, 0.056, 940)
  readonly renderer: T.WebGLRenderer
  car: PlayerCar
  private readonly fleet = new Map<string, PlayerCar>()
  private readonly reflection = reflections()
  private readonly traffic: TrafficView
  private readonly harbor = new Harbor(this.scene)
  private readonly tireFx = new TireFx(this.scene)
  private readonly road: Scenery
  private readonly air: Atmosphere
  private readonly cabin = new Cabin(this.camera)
  private readonly ambient = new T.HemisphereLight(0xdcefff, 0xc0a18b, 1.5)
  private readonly sun = new T.DirectionalLight(0xfff0d8, 2.1)
  private readonly sunlight = new T.Vector3(10, 14, -6)
  private readonly aim = new T.Vector3()
  private readonly homeDrive: Drive
  private aspect = 1
  private eyeX = 0
  private lastMode: CameraMode = "garage"
  private clock = 0
  private kick = 0
  private rain = false
  private dpr = 1
  private cap = 1.5
  private slow = 0
  private fast = 0
  private allowScaling = true
  private w = 0
  private h = 0
  constructor(
    readonly canvas: HTMLCanvasElement,
    d: Drive,
  ) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    })
    performance.mark("tidal-webgl")
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(512)
    Object.assign(this.sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 0.1, far: 64 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.normalBias = 0.025
    this.sun.shadow.bias = -0.0006
    this.sun.shadow.radius = 2
    this.scene.add(this.sun.target)
    this.scene.add(this.camera, this.ambient, this.sun)
    this.air = new Atmosphere(this.scene)
    performance.mark("tidal-sky")
    this.road = new Scenery(this.scene)
    performance.mark("tidal-road")
    this.car = new PlayerCar(this.scene, this.reflection, d.config.car.id)
    this.fleet.set(this.car.id, this.car)
    this.traffic = new TrafficView(this.scene)
    this.homeDrive = new Drive({ ...d.config, traffic: 0 })
    this.homeDrive.s = 374
    this.setWeather(d.config.rain)
    this.resize()
  }
  get ratio() {
    return this.dpr
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight
    this.w = w
    this.h = h
    this.aspect = w / h
    this.cap = Math.min(devicePixelRatio || 1, 1.75, Math.sqrt(1450000 / (w * h)))
    this.dpr = this.cap
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = this.aspect
    this.camera.updateProjectionMatrix()
    this.slow = this.fast = 0
  }
  setWeather(wet: boolean) {
    this.rain = wet
    this.air.weather(wet)
    this.road.weather(wet)
    this.sun.color.setHex(wet ? 0xd8ecff : 0xfff0d8)
    this.sun.intensity = wet ? 1.12 : 2.45
    this.ambient.intensity = wet ? 1.01 : 1.41
    this.ambient.color.setHex(wet ? 0xb4d4ff : 0xdcefff)
  }
  burst(d: Drive) {
    this.tireFx.burst(d)
  }
  impact(power: number) {
    this.kick = power
  }
  quality(auto: boolean) {
    if (this.allowScaling === auto) return
    this.allowScaling = auto
    this.resize()
  }
  private adaptive(dt: number) {
    if (!this.allowScaling || dt <= 0) return
    this.slow = dt > 0.021 ? this.slow + 1 : Math.max(0, this.slow - 0.45)
    this.fast = dt < 0.018 ? this.fast + 1 : 0
    if ((this.slow > 16 && this.dpr > 0.72) || (this.fast > 220 && this.dpr < this.cap - 0.05)) {
      this.dpr = clamp(this.dpr + (this.slow > 16 ? -0.18 : 0.08), Math.min(0.72, this.cap), this.cap)
      this.renderer.setPixelRatio(this.dpr)
      this.renderer.setSize(this.w, this.h, false)
      this.slow = this.fast = 0
    }
  }
  render(
    drive: Drive,
    mode: CameraMode,
    dt: number,
    braking: boolean,
    touchWheel = true,
    showroom = false,
  ) {
    const home = mode === "garage",
      inside = mode === "cabin"
    const d = home ? this.homeDrive : drive
    const cam = this.camera,
      narrow = clamp((1.2 - this.aspect) / 0.78)
    this.clock += dt
    if (drive.config.rain !== this.rain) this.setWeather(drive.config.rain)
    this.road.update(d.s, !home && drive.config.mode === "cruise")
    if (this.car.id !== drive.config.car.id) {
      this.car.root.visible = this.car.shadow.visible = false
      const id = drive.config.car.id
      this.car = this.fleet.get(id) ?? new PlayerCar(this.scene, this.reflection, id)
      this.fleet.set(id, this.car)
    }
    this.car.paint(drive.config.car.color, this.rain)
    this.car.update(d, dt, braking, home)
    this.car.root.visible = this.car.shadow.visible = !inside
    this.traffic.update(home ? [] : d.traffic, d.s, d.x, inside)
    this.cabin.root.visible = inside
    const ground = roadY(d.s),
      heading = yaw(d.s),
      x = roadX(d.s)
    if (home) {
      const a = -0.42 + Math.sin(this.clock * 0.16) * 0.08 + heading
      const radius = 7.95 - narrow * 0.49 + (showroom ? 0.36 : 0)
      cam.position.set(
        x + Math.sin(a) * radius,
        ground + 1.65 + 0.08 * Math.cos(this.clock * 0.4),
        -d.s + Math.cos(a) * radius,
      )
      const fovX = (2 * Math.atan((showroom ? 3.64 : 3.1) / radius) * 180) / Math.PI
      cam.fov = Math.max(
        35,
        (2 * Math.atan(Math.tan((fovX * Math.PI) / 360) / this.aspect) * 180) / Math.PI,
      )
      this.aim.set(
        x - (showroom ? 0 : 0.36) * (1 - narrow),
        ground + (showroom ? 0.69 : 0.51) - narrow * 0.28,
        -d.s - 0.05,
      )
    } else {
      if (this.lastMode !== mode) this.eyeX = d.x
      this.eyeX = damp(this.eyeX, d.x, inside ? 30 : 9, dt)
      this.kick = damp(this.kick, 0, 8, dt)
      const shake = Math.sin(this.clock * 82) * this.kick
      const reach = inside ? 0.0 : 7.66 + narrow * 1.16
      const target = inside ? 24 : 13.4
      const speed = clamp(d.speed / 60)
      const lift = (inside ? 1.28 : 2.65 + narrow * 0.63) + (this.car.id === "haul" ? 0.32 : 0)
      const bob = inside ? 0.007 * Math.sin(d.s * 1.7) * speed : 0.018 * Math.sin(d.s * 0.42) * speed
      cam.position.set(
        x + this.eyeX + Math.sin(heading) * reach + shake,
        ground + lift + d.y * (inside ? 1 : 0.72) + bob + shake - reach * grade(d.s),
        -d.s + Math.cos(heading) * reach,
      )
      const focusS = d.s + target
      this.aim.set(
        roadX(focusS) + d.x * (inside ? 0.84 : 0.68) + d.steer * 0.4,
        roadY(focusS) + (inside ? 0.55 : -1.47) + d.y * 0.56,
        -focusS,
      )
      const goal = (inside ? 68 : 55) + narrow * (inside ? 19 : 26) + speed * 3 + (d.boosting ? 5 : 0)
      cam.fov = this.lastMode === mode ? damp(cam.fov, goal, 7, dt) : goal
    }
    this.lastMode = mode
    if (showroom)
      cam.setViewOffset(
        this.w,
        this.h,
        this.w * (0.03 + narrow * 0.02),
        this.h * (this.h <= 510 ? 0.128 : 0.105),
        this.w,
        this.h,
      )
    else if (cam.view?.enabled) cam.clearViewOffset()
    cam.updateProjectionMatrix()
    cam.lookAt(this.aim)
    if (!home) cam.rotateZ(-d.steer * 0.012 * clamp(d.speed / 30))
    if (inside) this.cabin.update(d, cam, !touchWheel)
    this.sun.target.position.copy(this.car.root.position)
    this.sun.position.copy(this.sun.target.position).add(this.sunlight)
    this.harbor.update(d.s, dt)
    this.tireFx.update(d, dt, home)
    this.air.update(cam, dt)
    if (!home) this.adaptive(dt)
    this.renderer.render(this.scene, cam)
  }
}
