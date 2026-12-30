import * as T from "three"
import { cars } from "../game/cars"
import { Drive, neutral, skyAt, standard, STEP, type DriveEvent } from "../game/drive"
import { clamp, damp, grade, LANES, mix, roadX, roadY, yaw } from "../game/road"
import { Atmosphere } from "./atmosphere"
import { Cabins } from "./cabin"
import { Contacts, Effects } from "./effects"
import { Glows, prepareLight, U } from "./light"
import { Scenery, type Plan } from "./scenery"
import { Bubble, PlayerCar, StoryProps, TrafficView } from "./vehicle"

export type CameraMode = "home" | "garage" | "chase" | "cabin"
const lampWhite = new T.Color(0xfff1d2)
export class World {
  readonly scene = new T.Scene()
  readonly camera = new T.PerspectiveCamera(55, 1, 0.05, 1600)
  readonly renderer: T.WebGLRenderer
  readonly glows: Glows
  readonly contacts: Contacts
  car: PlayerCar
  private readonly fleet = new Map<string, PlayerCar>()
  private readonly air: Atmosphere
  private readonly road: Scenery
  private readonly traffic: TrafficView
  private readonly props: StoryProps
  private readonly fx: Effects
  private readonly cabins: Cabins
  private readonly bubble: Bubble
  private readonly stage: Drive
  private readonly quay: Drive
  private readonly rear = new T.PerspectiveCamera(34, 2.4, 0.3, 700)
  private readonly glass: T.WebGLRenderTarget
  private readonly pane = new T.Scene()
  private readonly flat = new T.OrthographicCamera(0, 1, 1, 0, -1, 1)
  private readonly quad: T.Mesh<T.PlaneGeometry, T.MeshBasicMaterial>
  private readonly aim = new T.Vector3()
  private readonly forward = new T.Vector3()
  private readonly point = new T.Vector3()
  private readonly before = { mode: "home" as CameraMode, s: 0 }
  private turn = 0
  private eyeX = 0
  private reach = 0
  private drop = 0
  private clock = 0
  private kick = 0
  private frame = 0
  private dpr = 1
  private cap = 1.5
  private slow = 0
  private fast = 0
  private scaling = true
  private rich = true
  private w = 0
  private h = 0
  // Garage orbit, driven by dragging.
  orbit = 0.62
  private orbitNow = 0.62
  hour = 18.05 // on the menu street
  // The part of the screen the menu leaves free, in fractions of its size.
  free = { x: 0, y: 0, w: 1, h: 1 }
  mirror: { x: number; y: number; w: number; h: number } | null = null
  // Other drivers in an online room add their cars here.
  peers?: (dt: number) => void
  constructor(readonly canvas: HTMLCanvasElement) {
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    })
    this.renderer.toneMapping = T.ACESFilmicToneMapping
    this.renderer.toneMappingExposure = 0.92
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = T.PCFShadowMap
    this.renderer.autoClear = false
    prepareLight()
    this.air = new Atmosphere(this.scene)
    const { sun } = this.air
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(2048)
    Object.assign(sun.shadow.camera, { left: -46, right: 46, top: 46, bottom: -46, near: 1, far: 190 })
    sun.shadow.normalBias = 0.14
    sun.shadow.bias = -0.0014
    sun.shadow.radius = 2.4
    this.scene.add(this.camera)
    this.glows = new Glows(this.scene)
    this.contacts = new Contacts(this.scene)
    this.road = new Scenery(this.scene, this.air)
    this.traffic = new TrafficView(this.scene)
    this.props = new StoryProps(this.scene)
    this.fx = new Effects(this.scene)
    this.cabins = new Cabins(this.camera)
    this.bubble = new Bubble(this.scene)
    this.car = this.fetch(cars[0].id)
    this.glass = new T.WebGLRenderTarget(512, 208, { type: T.HalfFloatType, samples: 2 })
    this.quad = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ map: this.glass.texture, side: T.DoubleSide }),
    )
    this.quad.position.set(0.5, 0.5, 0)
    this.quad.scale.x = -1
    this.pane.add(this.quad)
    // The menu plays over a live city street with its own traffic.
    this.stage = new Drive({
      ...standard(),
      seed: 11,
      only: "city",
      clock: "dusk",
      weather: "clear",
      traffic: 1.15,
      ramps: 0,
      exits: false,
    })
    this.stage.autopilot = true
    this.stage.speed = 19
    this.stage.x = LANES[1]
    // The garage parks on the sea causeway, where nothing blocks the light or the camera.
    this.quay = new Drive({
      ...standard(),
      only: "causeway",
      clock: "day",
      weather: "clear",
      traffic: 0,
      ramps: 0,
      exits: false,
    })
    this.quay.s = 455
    this.resize()
  }
  get ratio() {
    return this.dpr
  }
  private fetch(id: string) {
    let car = this.fleet.get(id)
    if (!car) this.fleet.set(id, (car = new PlayerCar(this.scene, id)))
    return car
  }
  resize() {
    const w = this.canvas.clientWidth || innerWidth,
      h = this.canvas.clientHeight || innerHeight
    this.w = w
    this.h = h
    this.cap = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2300000 / (w * h)))
    this.dpr = this.scaling ? Math.min(this.cap, Math.max(1, this.cap)) : this.cap
    this.renderer.setPixelRatio(this.dpr)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.slow = this.fast = 0
  }
  // The light setting: shadows and full resolution on, or a lighter picture for weak devices.
  quality(rich: boolean) {
    if (this.rich === rich) return
    this.rich = rich
    this.renderer.shadowMap.enabled = rich
    this.air.sun.castShadow = rich
    this.scene.traverse((o) => {
      if (o instanceof T.Mesh)
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true
    })
    this.resize()
  }
  private adaptive(dt: number) {
    if (!this.scaling || dt <= 0) return
    this.slow = dt > 0.021 ? this.slow + 1 : Math.max(0, this.slow - 0.45)
    this.fast = dt < 0.018 ? this.fast + 1 : 0
    const low = Math.min(0.75, this.cap)
    if ((this.slow > 18 && this.dpr > low) || (this.fast > 240 && this.dpr < this.cap - 0.05)) {
      this.dpr = clamp(this.dpr + (this.slow > 18 ? -0.2 : 0.1), low, this.cap)
      this.renderer.setPixelRatio(this.dpr)
      this.renderer.setSize(this.w, this.h, false)
      this.slow = this.fast = 0
    }
  }
  // The mirror draws to a texture, which needs its own shader variants. Build them during the menu.
  warm() {
    this.renderer.setRenderTarget(this.glass)
    this.renderer.compile(this.scene, this.rear)
    this.renderer.setRenderTarget(null)
  }
  emote(text: string) {
    this.bubble.say(text)
  }
  // Turn simulation events into sparks, debris and camera kicks.
  react(d: Drive, events: readonly DriveEvent[]) {
    this.place(d)
    const p = this.point,
      floor = roadY(d.s)
    for (const e of events) {
      if (e === "smash" || e === "impact") {
        const hit = d.traffic.find((v) =>
          e === "smash" ? v.hit && v.hit < 0.05 : v.touched && Math.abs(v.s - d.s) < 9,
        )
        const q = hit ? new T.Vector3(roadX(hit.s) + (hit.x + d.x) / 2, floor + 0.7, -(hit.s + d.s) / 2) : p
        this.fx.crash(q, this.forward, Math.abs(d.speed), e === "smash" ? 1.15 : 0.55, floor)
        this.kick = Math.max(this.kick, e === "smash" ? 0.16 : 0.12)
      } else if (e === "scrape" || e === "fall") {
        this.fx.sparks(
          new T.Vector3(p.x + Math.sign(d.x) * d.config.car.width * 0.5, floor + 0.55, p.z),
          this.forward,
          Math.abs(d.speed),
          24,
          floor,
        )
        this.kick = Math.max(this.kick, 0.07)
      } else if (e === "land") {
        this.kick = Math.max(this.kick, 0.13)
        this.drop = -0.32
        for (let i = 0; i < 12; i++)
          this.fx.puff(
            p.x + (i % 2 ? 0.9 : -0.9),
            floor + 0.1,
            p.z + 1,
            this.forward.x * 5,
            this.forward.z * 5,
            0.8,
            floor,
          )
      } else if (e === "wreck") {
        this.fx.crash(p, this.forward, Math.abs(d.speed), 2, floor)
        this.kick = 0.25
      }
    }
  }
  private place(d: Drive) {
    this.point.set(roadX(d.s) + d.x, roadY(d.s) + d.y + 0.4, -d.s)
    const a = yaw(d.s) - d.theta
    this.forward.set(-Math.sin(a), 0, -Math.cos(a))
  }
  private tyres(d: Drive) {
    if (d.y > 0.2) return
    const slide =
      d.trick || (d.braking && d.speed > 13 && d.throttle < 0.5) || Math.abs(d.steer) * d.speed > 34
    const spray = U.uWet.value > 0.35 && d.speed > 14
    if (!(slide || spray) || this.frame % 2) return
    this.place(d)
    const f = this.forward,
      back = d.config.car.length * 0.36,
      side = d.config.car.width * 0.42,
      floor = roadY(d.s)
    for (const s of [-1, 1])
      this.fx.puff(
        this.point.x - f.x * back - f.z * side * s,
        floor + 0.12,
        this.point.z - f.z * back + f.x * side * s,
        f.x * d.speed * 0.45,
        f.z * d.speed * 0.45,
        spray ? 0.42 : 0.9,
        floor,
      )
  }
  private runStage(dt: number) {
    const d = this.stage
    for (let t = Math.min(dt, 0.05); t > 0; t -= STEP) d.step(neutral(), STEP)
    d.events.length = 0
    d.damage = 0
    d.result = null
    for (const v of d.traffic) if (v.lane === 1 && Math.abs(v.s - d.s) < 30 && !v.blink) v.cruise = 21
  }
  render(drive: Drive, mode: CameraMode, dt: number, options: { wheel?: boolean; look?: string } = {}) {
    const menu = mode === "home" || mode === "garage",
      inside = mode === "cabin" && !drive.mission?.drone?.on
    this.clock += dt
    this.frame++
    if (mode === "home") this.runStage(dt)
    const d = mode === "home" ? this.stage : mode === "garage" ? this.quay : drive,
      { car } = drive.config
    const cam = this.camera,
      narrow = clamp((1.25 - cam.aspect) / 0.8)
    const plan: Plan = {
      route: d.route,
      exits: d.config.exits,
      zone: d.mission?.zone,
      toll: Number.isFinite(d.config.distance) && d.config.distance > 0 ? d.config.distance : undefined,
    }
    this.road.setPlan(plan)
    const jumped = this.before.mode !== mode || Math.abs(d.s - this.before.s) > 60
    if (this.before.mode !== mode && d.trip < 1) this.turn = d.theta
    const sky = menu ? { hour: mode === "garage" ? 8.6 : this.hour, wet: 0 } : skyAt(d.config, d.elapsed)
    this.air.mood(sky.hour, sky.wet, d.route.biome(d.s).id, jumped ? 10 : dt)
    this.glows.clear()
    this.contacts.clear()
    this.road.update(d.s, dt, cam, this.glows, d.facing < 0, jumped)
    if (this.car.id !== car.id) {
      this.car.show(false)
      this.car = this.fetch(car.id)
    }
    this.car.paint(car.color)
    this.car.haul(!menu && d.mission?.load !== undefined ? d.mission.load : -1)
    this.car.show(!inside)
    const pose =
      mode === "garage"
        ? { ...d, x: 0, theta: 0, speed: 0, steer: 0, y: 0, vy: 0, vx: 0, throttle: 0, braking: false }
        : d
    this.car.update(pose as Drive, dt, this.glows, this.contacts, mode === "garage")
    this.peers?.(dt)
    this.traffic.update(
      mode === "garage" ? [] : d.traffic,
      d.s,
      dt,
      this.glows,
      this.contacts,
      d.elapsed + this.clock * Number(menu),
      (s) => d.route.biome(s).id === "twin",
    )
    this.props.update(menu ? undefined : d.mission, d.s, dt, this.glows, this.contacts, this.fx)
    if (!menu) this.tyres(d)
    this.fx.update(dt, this.glows)
    this.bubble.update(this.car.root.position, inside ? 1.6 : car.kind === "truck" ? 3.8 : 1.6, dt)
    this.headlights(d, menu)

    // Camera
    this.turn +=
      Math.atan2(Math.sin(this.goal(d) - this.turn), Math.cos(this.goal(d) - this.turn)) *
      (1 - Math.exp(-dt * 5.5))
    this.kick = damp(this.kick, 0, 7, dt)
    this.drop = damp(this.drop, 0, 6, dt)
    const shake = Math.sin(this.clock * 78) * this.kick,
      jolt = Math.cos(this.clock * 61) * this.kick * 0.7
    if (cam.view?.enabled) cam.clearViewOffset()
    if (mode === "home") this.homeView(d, car.length)
    else if (mode === "garage") this.garageView(d, dt, car.length)
    else if (d.mission?.drone?.on) this.droneView(d, dt, narrow, jumped)
    else this.driveView(d, dt, narrow, inside, jumped, shake, jolt)
    this.before.mode = mode
    this.before.s = d.s
    this.cabins.update(car.id, inside ? d : null, dt, car.color, options.wheel !== false)
    this.shadows(d)
    this.air.update(cam, dt, d.speed, this.h * this.dpr)
    this.glows.commit()
    this.contacts.commit()
    if (!menu) this.adaptive(dt)
    if (this.mirror && !menu && this.frame % 2 === 0) this.look(d, inside)
    this.renderer.setRenderTarget(null)
    this.renderer.clear()
    this.renderer.render(this.scene, cam)
    if (this.mirror && !menu) {
      const m = this.mirror
      this.renderer.setScissorTest(true)
      this.renderer.setScissor(m.x, this.h - m.y - m.h, m.w, m.h)
      this.renderer.setViewport(m.x, this.h - m.y - m.h, m.w, m.h)
      this.renderer.clearDepth()
      this.renderer.render(this.pane, this.flat)
      this.renderer.setScissorTest(false)
      this.renderer.setViewport(0, 0, this.w, this.h)
    }
  }
  private goal(d: Drive) {
    // Spins whirl around the driver, while U-turns swing the camera to the new direction.
    if (d.trick?.kind === "spin") return d.facing > 0 ? 0 : Math.PI
    if (d.trick) return d.theta
    return d.facing > 0 ? d.theta * 0.25 : Math.PI + (d.theta - Math.PI) * 0.25
  }
  private headlights(d: Drive, menu: boolean) {
    const on = U.uNight.value > 0.25 || U.uWet.value > 0.4
    const flash = d.flash > 0 && d.flash % 0.3 > 0.13
    const power = menu ? 0.5 * Number(on) : (on ? 1.5 : 0) + (d.beam ? 1.1 : 0) + (flash ? 1.6 : 0)
    const a = yaw(d.s) - d.theta,
      f = this.forward.set(-Math.sin(a), 0, -Math.cos(a))
    const reach = d.config.car.length / 2
    U.uHead.value.set(
      roadX(d.s) + d.x + f.x * reach,
      roadY(d.s) + d.y + (d.config.car.kind === "truck" ? 1.1 : 0.85),
      -d.s + f.z * reach,
      power,
    )
    U.uHeadDir.value
      .set(f.x, Math.sin(grade(d.s)) * Math.cos(d.theta) - (d.beam || flash ? 0.035 : 0.085), f.z)
      .normalize()
    // A soft source behind the lens keeps the beam visible from the driver's seat.
    if (d.beam && !menu)
      this.glows.add(
        U.uHead.value.x + f.x * 9,
        U.uHead.value.y - 0.5,
        U.uHead.value.z + f.z * 9,
        3.2,
        lampWhite,
        0.07 * U.uNight.value,
        0.35,
      )
  }
  // Centre a parked car in the free area and stand back far enough for all of it to fit.
  private portrait(length: number, height: number, fov: number) {
    const f = this.free,
      half = Math.tan((fov * Math.PI) / 360)
    this.camera.fov = fov
    this.camera.setViewOffset(
      this.w,
      this.h,
      this.w * (0.5 - f.x - f.w / 2),
      this.h * (0.5 - f.y - f.h / 2),
      this.w,
      this.h,
    )
    return (
      Math.max(length / (2 * half * this.camera.aspect * f.w * 0.8), height / (2 * half * f.h * 0.72)) +
      length * 0.24
    )
  }
  private homeView(d: Drive, length: number) {
    const big = Math.max(0, length - 5)
    const r = this.portrait(length * 0.93, 1.75 + big * 0.42, 38)
    // Stay above the asphalt however far back the lens has to stand.
    const a = yaw(d.s) + Math.min(0.62 + Math.sin(this.clock * 0.11) * 0.2, Math.asin(Math.min(1, 6.3 / r)))
    const x = roadX(d.s) + d.x,
      y = roadY(d.s)
    this.camera.position.set(
      x + Math.sin(a) * r,
      y + 1.05 + r * 0.1 + Math.sin(this.clock * 0.17) * 0.2,
      -d.s + Math.cos(a) * r,
    )
    this.aim.set(x, y + 0.72 + big * 0.2, -d.s)
    this.camera.lookAt(this.aim)
  }
  private garageView(d: Drive, dt: number, length: number) {
    this.orbitNow = damp(this.orbitNow, this.orbit, 9, dt)
    const big = Math.max(0, length - 5),
      r = this.portrait(length * 0.97, 1.8 + big * 0.42, 38)
    const a = yaw(d.s) + Math.PI + this.orbitNow
    const x = roadX(d.s),
      y = roadY(d.s)
    this.camera.position.set(x + Math.sin(a) * r, y + 0.95 + r * 0.11, -d.s + Math.cos(a) * r)
    this.aim.set(x, y + 0.66 + big * 0.2, -d.s)
    this.camera.lookAt(this.aim)
  }
  private droneView(d: Drive, dt: number, narrow: number, jumped: boolean) {
    const p = d.mission!.drone!,
      s = d.s + p.ahead,
      cam = this.camera
    this.eyeX = jumped ? p.x : damp(this.eyeX, p.x, 5, dt)
    this.reach = damp(this.reach, p.h, 5, dt)
    const back = s - 7.2 - narrow * 2
    cam.position.set(roadX(back) + this.eyeX * 0.86, roadY(back) + this.reach + 1.7, -back)
    const ahead = s + 22
    this.aim.set(roadX(ahead) + this.eyeX * 0.7, roadY(ahead) + this.reach * 0.85, -ahead)
    cam.fov = mix(60, 82, narrow)
    cam.lookAt(this.aim)
    cam.rotateZ(-p.tilt * 0.05)
  }
  private driveView(
    d: Drive,
    dt: number,
    narrow: number,
    inside: boolean,
    jumped: boolean,
    shake: number,
    jolt: number,
  ) {
    const cam = this.camera,
      { car } = d.config
    const speed = clamp(Math.abs(d.speed) / 62)
    this.eyeX = jumped ? d.x : damp(this.eyeX, d.x, inside ? 60 : 8.5, dt)
    const psi = yaw(d.s) - (inside ? d.theta : this.turn),
      fx = -Math.sin(psi),
      fz = -Math.cos(psi)
    const x = roadX(d.s),
      y = roadY(d.s)
    if (inside) {
      const [ex, ey, ez] = this.car.eye,
        bob = Math.sin(d.s * 1.7) * 0.004 * speed
      cam.position.set(
        x + d.x - fz * ex - fx * ez,
        y + d.y + ey + bob + shake * 0.35 + this.drop * 0.3,
        -d.s + fx * ex - fz * ez,
      )
      const tilt = grade(d.s) * Math.cos(d.theta)
      this.aim.set(
        cam.position.x + fx * 20,
        cam.position.y +
          Math.sin(tilt) * 20 -
          0.55 -
          (car.kind === "truck" ? 1.4 : 0) +
          d.pitch * 3 +
          clamp(d.vy * 0.22, -2, 3) * Number(d.y > 0.15),
        cam.position.z + fz * 20,
      )
      // Look a little into the bend, the way a driver does.
      const bend = clamp(
        (roadX(d.s + 30 * d.facing) - roadX(d.s) - (roadX(d.s + 8 * d.facing) - roadX(d.s)) * 3.75) * 0.1,
        -2.4,
        2.4,
      )
      this.aim.x += bend + d.steer * 0.7
    } else {
      const big = Math.max(0, car.length - 4.6),
        goal = 6.9 + big * 0.95 + narrow * 0.9 + clamp(d.y / 6) * 2.2 + d.throttle * 0.35 * speed
      this.reach = jumped ? goal : damp(this.reach, goal, 4, dt)
      const r = this.reach
      cam.position.set(
        x + this.eyeX - fx * r + shake,
        y +
          2.55 +
          big * 0.42 +
          narrow * 0.7 +
          d.y * 0.82 -
          r * Math.sin(grade(d.s)) * Math.cos(this.turn) +
          jolt +
          this.drop,
        -d.s - fz * r,
      )
      const reach = 13,
        ts = d.s + Math.cos(this.turn) * reach
      this.aim.set(
        roadX(ts) + mix(d.x, this.eyeX, 0.5) * 0.8 + Math.sin(this.turn) * reach,
        roadY(ts) + 0.35 + big * 0.16 - narrow * 0.9 + d.y * 0.62,
        -ts,
      )
    }
    const goal = (inside ? 64 + narrow * 20 : 52 + narrow * 25) + speed * 9 + (d.flying ? 4 : 0)
    cam.fov = jumped ? goal : damp(cam.fov, goal, 5, dt)
    cam.updateProjectionMatrix()
    cam.lookAt(this.aim)
    const lean = car.kind === "moto" ? 0.22 : 0.02
    cam.rotateZ(-d.steer * clamp(Math.abs(d.speed) / 26) * (inside ? lean : lean * 0.4) + shake * 0.12)
  }
  private shadows(d: Drive) {
    const { sun } = this.air,
      light = this.air.light
    // Snap the shadow camera to its own texels, otherwise edges crawl as the car moves.
    const f = d.facing > 0 ? 1 : -1,
      s = d.s + 26 * f,
      step = 92 / 2048
    const right = this.point.set(light.z, 0, -light.x).normalize()
    const up = this.forward.crossVectors(light, right)
    this.aim.set(roadX(s), roadY(s), -s)
    const a = this.aim.dot(right),
      b = this.aim.dot(up)
    this.aim
      .addScaledVector(right, Math.round(a / step) * step - a)
      .addScaledVector(up, Math.round(b / step) * step - b)
    sun.target.position.copy(this.aim)
    sun.position.copy(this.aim).addScaledVector(light, 95)
  }
  private look(d: Drive, inside: boolean) {
    const psi = yaw(d.s) - (d.facing > 0 ? 0 : Math.PI) + Math.PI,
      r = this.rear
    const h = d.config.car.kind === "truck" ? 2.9 : 1.45
    r.position.set(roadX(d.s) + d.x, roadY(d.s) + d.y + h, -d.s)
    const back = d.s - 24 * d.facing
    this.point.set(roadX(back) + d.x * 0.8, roadY(back) + 1.1, -back)
    r.aspect = this.mirror!.w / this.mirror!.h
    r.updateProjectionMatrix()
    r.lookAt(this.point)
    void psi
    this.cabins.hide(true)
    this.car.show(false)
    const auto = this.renderer.shadowMap.autoUpdate
    this.renderer.shadowMap.autoUpdate = false
    this.renderer.setRenderTarget(this.glass)
    this.renderer.clear()
    this.renderer.render(this.scene, r)
    this.renderer.shadowMap.autoUpdate = auto
    this.car.show(!inside)
    if (inside) this.cabins.update(d.config.car.id, d, 0, d.config.car.color, this.wheelShown)
  }
  private wheelShown = true
  showWheel(on: boolean) {
    this.wheelShown = on
  }
}
