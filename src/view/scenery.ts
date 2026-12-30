import * as T from "three"
import {
  biomes,
  clamp,
  EXIT,
  exitOffset,
  exitOpen,
  hash,
  LAMP_GAP,
  localS,
  mix,
  rng,
  roadX,
  roadY,
  SEGMENT,
  segmentOf,
  smooth,
  yaw,
  type Biome,
  type Route,
} from "../game/road"
import type { Atmosphere } from "./atmosphere"
import { Glows, lit, U } from "./light"
import { looks, wave, type Look, type Put } from "./looks"
import { blend, canvasMap, MeshBatch, rgb, type P } from "./mesh"
import { prop } from "./props"

export const CHUNK = 100
const AHEAD = 620,
  BEHIND = 130
const columns = [7.4, 7.9, 8.6, 10.6, 13.5, 18, 25, 34, 46, 62, 84, 112, 150, 200, 270, 370]
const rail = 0x8297ab
export type Plan = {
  route: Route
  exits: boolean
  toll?: number // finish gate
  zone?: { s: number; length: number; lane: number }
}
type Spot = { s: number; x: number; y: number; z: number; scale: number }
class Chunk {
  readonly root = new T.Group()
  readonly owned: { dispose(): void }[] = []
  readonly rotors: Spot[] = []
  readonly stacks: Spot[] = []
  constructor(
    readonly index: number,
    readonly key: string,
  ) {}
  free(scene: T.Scene) {
    scene.remove(this.root)
    for (const o of this.owned) o.dispose()
  }
}
function sign(kind: "exit" | "ahead" | "welcome" | "plain", title: string, sub: string) {
  return canvasMap(512, 224, (c) => {
    c.fillStyle = kind === "welcome" ? "#1c4f73" : "#0d5f55"
    c.fillRect(0, 0, 512, 224)
    c.strokeStyle = "#eef6ee"
    c.lineWidth = 5
    c.beginPath()
    c.roundRect(9, 9, 494, 206, 16)
    c.stroke()
    c.fillStyle = "#f4f8ef"
    const arrow = kind === "exit" || kind === "ahead"
    const cx = arrow ? 206 : 256
    c.textAlign = "center"
    let size = 74
    do c.font = `800 ${size}px "PingFang SC","Microsoft YaHei",sans-serif`
    while (c.measureText(title).width > (arrow ? 330 : 440) && (size -= 4) > 30)
    c.fillText(title, cx, 112)
    c.font = '600 32px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText(sub, cx, 172)
    if (!arrow) return
    c.save()
    c.translate(434, 112)
    c.rotate(kind === "exit" ? 0.8 : 0)
    c.lineWidth = 20
    c.beginPath()
    c.moveTo(0, 62)
    c.lineTo(0, -46)
    c.moveTo(-36, -14)
    c.lineTo(0, -56)
    c.lineTo(36, -14)
    c.stroke()
    c.restore()
  })
}
const dot = new T.Object3D()
const warm = new T.Color(0xffb765)

export class Scenery {
  private readonly chunks = new Map<number, Chunk>()
  private readonly solid = lit()
  private readonly plants = lit({ sway: true })
  private readonly grass = lit({ grass: true })
  private readonly shiny = lit({ coat: true })
  private readonly tarmac = lit({ road: true })
  private readonly rotors: T.InstancedMesh
  private readonly smoke: T.InstancedMesh
  private readonly birds: T.InstancedMesh
  private readonly jet: T.Mesh
  private readonly ridge: T.Mesh<T.BufferGeometry, T.ShaderMaterial>
  private readonly peaks: Float32Array
  private ridgeFor: Biome | null = null
  private plan!: Plan
  private planId = 0
  private time = 0
  private readonly shiftColor = new T.Color()
  constructor(
    private readonly scene: T.Scene,
    private readonly air: Atmosphere,
  ) {
    const moving = (name: string, count: number) => {
      const m = new T.InstancedMesh(prop(name).geometry, this.solid, count)
      m.frustumCulled = false
      m.count = 0
      scene.add(m)
      return m
    }
    this.rotors = moving("rotor", 24)
    this.rotors.castShadow = true
    this.smoke = moving("puff", 90)
    this.birds = moving("bird", 14)
    this.jet = new T.Mesh(prop("plane").geometry, this.shiny)
    this.jet.visible = false
    scene.add(this.jet)
    // Two rings of far silhouettes. Their outline morphs when the landscape changes.
    const n = 180,
      pos: number[] = [],
      layer: number[] = [],
      index: number[] = []
    for (let k = 0; k < 2; k++)
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * Math.PI * 2,
          r = k ? 700 : 820
        for (const y of [-30, 0]) {
          pos.push(Math.cos(a) * r, y, Math.sin(a) * r)
          layer.push(k)
        }
        if (i < n) {
          const o = (k * (n + 1) + i) * 2
          index.push(o, o + 2, o + 3, o, o + 3, o + 1)
        }
      }
    const g = new T.BufferGeometry()
    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3))
    g.setAttribute("layer", new T.Float32BufferAttribute(layer, 1))
    g.setIndex(index)
    this.peaks = new Float32Array(2 * (n + 1))
    this.ridge = new T.Mesh(
      g,
      new T.ShaderMaterial({
        side: T.DoubleSide,
        uniforms: { ...U, uTint: { value: new T.Color(0x6f9a68) } },
        vertexShader: `attribute float layer; varying float vL, vY; varying vec3 vP; void main(){ vL=layer; vY=position.y; vec4 w=modelMatrix*vec4(position,1.); vP=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
        fragmentShader: `uniform vec3 uTint,uHaze,uSunColor,uHorizon,uGlare,uSun; uniform float uNight,uWet; varying float vL,vY; varying vec3 vP;
          void main(){
            vec3 d=normalize(vP-cameraPosition);
            vec3 h=uHaze+uGlare*pow(max(dot(d,uSun),0.),5.)*.6;
            vec3 c=uTint*(uSunColor*.55+uHorizon*.45);
            float k=(vL>.5?.42:.24)*smoothstep(-8.,60.,vY)*(1.-uWet*.6);
            gl_FragColor=vec4(mix(h,c,k),1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.ridge.frustumCulled = false
    this.ridge.renderOrder = 2
    scene.add(this.ridge)
  }
  setPlan(plan: Plan) {
    if (this.plan && this.plan.route === plan.route && this.plan.exits === plan.exits) return
    this.plan = plan
    this.reset()
  }
  reset() {
    this.planId++
  }
  look(s: number): Look {
    return looks[this.plan.route.biome(s).id]
  }
  // Ground height relative to sea level, blended across the border between two landscapes.
  ground(s: number, x: number) {
    const seg = segmentOf(s),
      l = localS(s),
      { route } = this.plan
    const here = looks[biomes[route.at(seg)].id]
    let h = here.height(s, x)
    const edge = l > SEGMENT - 70 ? 1 : l < 70 ? -1 : 0
    if (edge) {
      const other = looks[biomes[route.at(seg + edge)].id]
      const w = edge > 0 ? 0.5 * smooth(SEGMENT - 70, SEGMENT, l) : 0.5 * smooth(70, 0, l)
      h = mix(h, other.height(s, x), w)
    }
    h += -0.05 - 0.12 * smooth(7.9, 9.5, Math.abs(x))
    const slip = this.slip(s)
    if (slip !== null && x > 7) h = mix(h, -0.09, smooth(17, 5.5, Math.abs(x - slip)) || 0)
    return h + roadY(s) * (1 - smooth(50, 220, Math.abs(x)))
  }
  private slip(s: number) {
    if (!this.plan.exits) return null
    const t = localS(s) - EXIT.gore
    return t < -215 || t > 300 ? null : t < 0 ? 9.3 * smooth(-215, -140, t) : exitOffset(t)
  }
  private tone(s: number, x: number) {
    const seg = segmentOf(s),
      l = localS(s),
      { route } = this.plan
    const n = 0.5 + 0.5 * wave(s / 7, x / 5, 21)
    const color = looks[biomes[route.at(seg)].id].tone(s, x, n)
    const w =
      l > SEGMENT - 70 ? 0.5 * smooth(SEGMENT - 70, SEGMENT, l) : l < 70 ? 0.5 * smooth(70, 0, l) : 0
    if (!w) return color
    return blend(color, looks[biomes[route.at(seg + (l < 70 ? -1 : 1))].id].tone(s, x, n), w)
  }
  private build(index: number, key: string) {
    const chunk = new Chunk(index, key),
      start = index * CHUNK,
      { route, exits } = this.plan
    const look = this.look(start + 1),
      biome = route.biome(start + 1).id
    chunk.root.position.z = -start
    const own = (m: T.Mesh, cast: boolean, receive = true) => {
      m.castShadow = cast
      m.receiveShadow = receive
      chunk.root.add(m)
      chunk.owned.push(m.geometry)
      return m
    }
    const at = (s: number, x: number, y: number): P => [roadX(s) + x, roadY(s) + y, -(s - start)]
    // Terrain
    const land = new MeshBatch(),
      rows: { s: number; p: P[][] }[] = []
    for (let i = 0; i <= 10; i++) {
      const s = start + i * 10
      rows.push({
        s,
        p: [-1, 1].map((side) =>
          columns.map((c) => {
            const wide = side > 0 && c < 9 ? c + exitOpen(s, exits) * 4.15 : c
            const x = side * wide
            return [roadX(s) + x, this.ground(s, x), -(s - start)] as P
          }),
        ),
      })
    }
    for (let i = 0; i < 10; i++)
      for (const k of [0, 1])
        for (let j = 1; j < columns.length; j++) {
          const a = rows[i].p[k],
            b = rows[i + 1].p[k]
          const s = start + i * 10 + 5,
            x = (k ? 1 : -1) * (columns[j - 1] + columns[j]) * 0.5
          const col = j === 1 ? blend(0x9a9a94, 0x7d7f7b, hash(i, index)) : this.tone(s, x)
          // Split each cell on alternating diagonals for a natural facet pattern.
          const [p, q, r, t] = [a[j - 1], a[j], b[j], b[j - 1]]
          const c2 = blend(col, 0x000000, 0.05 * hash(i * 7 + j, index))
          if ((i + j) % 2) {
            k ? land.tri(p, q, r, col) : land.tri(q, p, r, col)
            k ? land.tri(p, r, t, c2) : land.tri(r, p, t, c2)
          } else {
            k ? land.tri(p, q, t, col) : land.tri(q, p, t, col)
            k ? land.tri(q, r, t, c2) : land.tri(r, q, t, c2)
          }
        }
    own(land.add(chunk.root, this.solid), false)
    // Carriageway
    const road = new MeshBatch(),
      grey = rgb(0x47464a),
      mod = (index % 10) * CHUNK
    const strip = (
      lo: (s: number) => number | null,
      hi: (s: number) => number,
      centre: (s: number) => number,
      shift: number,
      open: (s: number) => number,
      y = 0,
    ) => {
      for (let i = 0; i < 20; i++) {
        const s0 = start + i * 5,
          s1 = s0 + 5,
          a = lo(s0),
          b = lo(s1)
        if (a === null || b === null) continue
        const v0 = mod + i * 5
        road.surface(open((s0 + s1) / 2), 0)
        road.mapped(
          [at(s0, a, y), at(s0, hi(s0), y), at(s1, hi(s1), y), at(s1, b, y)],
          [
            [a - centre(s0) + shift, v0],
            [hi(s0) - centre(s0) + shift, v0],
            [hi(s1) - centre(s1) + shift, v0 + 5],
            [b - centre(s1) + shift, v0 + 5],
          ],
          grey,
        )
      }
    }
    strip(
      () => -7.4,
      (s) => 7.4 + exitOpen(s, exits) * 4.15,
      () => 0,
      0,
      (s) => exitOpen(s, exits),
    )
    const gore = segmentOf(start + 1) * SEGMENT + EXIT.gore
    const onSlip = exits && start + 100 > gore && start < gore + 300
    if (onSlip)
      strip(
        (s) => (s < gore || s > gore + 300 ? null : Math.max(7.41, exitOffset(s - gore) - 3.3)),
        (s) => exitOffset(s - gore) + 3.35,
        (s) => exitOffset(s - gore),
        100,
        () => 0,
        0.005,
      )
    const twin = biome === "twin"
    if (twin)
      strip(
        () => -27.4,
        () => -12.6,
        () => -20,
        0,
        () => 0,
      )
    own(road.add(chunk.root, this.tarmac), false)

    // Barriers
    const trim = new MeshBatch()
    const spots = new Map<string, { m: T.Matrix4; c: T.Color | null }[]>()
    const place = (
      name: string,
      s: number,
      x: number,
      y: number,
      turn: number,
      scale: number,
      tint?: number | T.Color,
    ) => {
      dot.position.set(roadX(s) + x, y, -(s - start))
      dot.rotation.set(0, yaw(s) + turn, 0)
      dot.scale.setScalar(scale)
      dot.updateMatrix()
      let list = spots.get(name)
      if (!list) spots.set(name, (list = []))
      list.push({ m: dot.matrix.clone(), c: tint === undefined ? null : rgb(tint) })
    }
    const barrier = (line: (s: number) => number | null, side: number, style = look.rail) => {
      for (let i = 0; i < 20; i++) {
        const s0 = start + i * 5,
          s1 = s0 + 5,
          a = line(s0),
          b = line(s1)
        if (a === null || b === null) continue
        if (style === "wall") {
          const face: [number, number][] = [
            [0, -0.1],
            [-0.04, 0.32],
            [0.14, 0.44],
            [0.17, 0.95],
            [0.42, 0.95],
            [0.46, -0.4],
            [0.5, -2],
          ]
          for (let k = 1; k < face.length; k++) {
            const [x0, y0] = face[k - 1],
              [x1, y1] = face[k]
            trim.quad(
              at(s0, a + side * x0, y0),
              at(s0, a + side * x1, y1),
              at(s1, b + side * x1, y1),
              at(s1, b + side * x0, y0),
              k === 4 ? 0xd8d4c6 : 0xb9b5a8,
            )
          }
          trim.surface(0, 0.5)
          trim.beam(at(s0, a + side * 0.3, 1.25), at(s1, b + side * 0.3, 1.25), 0.055, 0x5d7e95, 5)
          trim.surface()
          trim.box(...at(s0, a + side * 0.3, 1.08), 0.08, 0.34, 0.08, 0x5d7e95)
        } else {
          trim.surface(0, 0.35)
          const wave: [number, number][] = [
            [0.42, 0.05],
            [0.49, -0.03],
            [0.55, 0.04],
            [0.61, 0.04],
            [0.67, -0.03],
            [0.74, 0.05],
          ]
          for (let k = 1; k < wave.length; k++) {
            const [y0, x0] = wave[k - 1],
              [y1, x1] = wave[k]
            trim.quad(
              at(s0, a + side * x0, y0),
              at(s0, a + side * x1, y1),
              at(s1, b + side * x1, y1),
              at(s1, b + side * x0, y0),
              rail,
            )
          }
          trim.surface()
          place("post", s0, a + side * 0.06, roadY(s0), side > 0 ? 0 : Math.PI, 1)
        }
      }
    }
    const beyond = (s: number) => exits && s >= gore && s <= gore + 300
    const split = (s: number) => exits && s > gore && s < gore + 34
    barrier(() => -7.78, -1)
    barrier((s) => (split(s) ? null : 7.78 + (s <= gore ? exitOpen(s, exits) * 4.15 : 0)), 1)
    if (onSlip) {
      barrier((s) => (beyond(s) ? exitOffset(s - gore) + 3.6 : null), 1)
      barrier((s) => (beyond(s) && s > gore + 36 ? exitOffset(s - gore) - 3.6 : null), -1)
      if (gore + 36 >= start && gore + 36 < start + 100)
        place("cushion", gore + 35, 8.05, roadY(gore + 35), 0, 1)
    }
    if (twin) {
      barrier(() => -12.25, 1, "steel")
      barrier(() => -27.75, -1, "steel")
    }
    // Lamps and markers
    if (look.lamps > 0)
      for (let s = Math.ceil(start / LAMP_GAP) * LAMP_GAP; s < start + 100; s += LAMP_GAP) {
        if (look.lamps < 0.5 && (s / LAMP_GAP) % 2) continue
        const wide = exitOpen(s, exits) > 0 || (beyond(s) && s < gore + 60)
        place("lamp", s, -8.25, roadY(s), Math.PI, 1)
        if (!wide) place("lamp", s, 8.25, roadY(s), 0, 1)
      }
    for (let i = 0; i < 4; i++) {
      const s = start + i * 25 + 12
      place("marker", s, -8.5, this.ground(s, -8.5) + 0.05, 0, 1)
      if (this.slip(s) === null) place("marker", s, 8.5, this.ground(s, 8.5) + 0.05, 0, 1)
    }
    // Landscape
    const rand = rng(index * 7919 + 13)
    const { toll, zone } = this.plan
    const near = (s: number, x: number) => {
      const c = this.slip(s)
      return c !== null && x > 5 && Math.abs(x - c) < 9
    }
    const put: Put = (name, s, x, o = {}) => {
      if (s < start || s >= start + 100) {
        // A border prop belongs to this chunk's landscape, so keep it unless it crosses a segment.
        if (segmentOf(s) !== segmentOf(start + 1)) return
      }
      const p = prop(name),
        size = p.radius * (o.scale ?? 1)
      if (!o.free && Math.abs(x) < 8.9 + Math.min(size, 6)) return
      const c = this.slip(s)
      if (c !== null && x > 5 && x < c + 7 + size && (o.free || x + size > c - 7)) return
      if (c !== null && x > 5 && x - size < c + 7 && x + size > c - 7) return
      if (twin && !o.free && x < 0 && x + size > -29.5) return
      if (zone && x > 0 && x < 70 && s > zone.s - 90 && s < zone.s + 120) return
      if (toll && Math.abs(s - toll) < 22 && Math.abs(x) < 18) return
      const y = o.y ?? this.ground(s, x) + (o.y ?? 0)
      place(name, s, x, y, o.turn ?? 0, o.scale ?? 1, o.tint)
      const spot = { s, x: roadX(s) + x, y, z: -s, scale: o.scale ?? 1 }
      if (name === "turbine") chunk.rotors.push(spot)
      if (name === "chimney") chunk.stacks.push(spot)
    }
    look.dress({ start, rand, put, near })
    if (toll !== undefined && toll >= start && toll < start + 100) place("toll", toll, 0, roadY(toll), 0, 1)
    if (zone && zone.s >= start && zone.s < start + 100) {
      place("service", zone.s + 20, 30, this.ground(zone.s, 24), 0, 1)
      const paint = new MeshBatch().surface(-0.45)
      const c = zone.lane * 4.4 - 4.4
      for (let i = 0; i < zone.length / 4; i++) {
        const a = zone.s + i * 4,
          b = a + 4
        for (const x of [c - 1.75, c + 1.6])
          paint.quad(at(a, x, 0.02), at(a, x + 0.15, 0.02), at(b, x + 0.15, 0.02), at(b, x, 0.02), 0x5fe0a0)
        if (i % 3 === 0)
          paint.quad(
            at(a, c - 1.7, 0.02),
            at(a, c + 1.7, 0.02),
            at(a + 0.3, c + 1.7, 0.02),
            at(a + 0.3, c - 1.7, 0.02),
            0x5fe0a0,
          )
      }
      own(paint.add(chunk.root, this.solid), false)
    }
    // Signs
    const board = (s: number, x: number, y: number, w: number, h: number, map: T.Texture) => {
      const m = lit({ map })
      const b = new MeshBatch().surface(-0.35)
      b.quad([-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0], 0xffffff)
      const mesh = own(b.add(chunk.root, m), false, false)
      mesh.position.set(...at(s, x, y))
      mesh.rotation.y = yaw(s)
      chunk.owned.push(map, m)
      trim.part(...at(s, x, y), () => trim.box(0, 0, -0.12, w + 0.16, h + 0.16, 0.14, 0x4b5d6e), 0, yaw(s))
    }
    const gantry = (s: number, left: T.Texture, right: T.Texture) => {
      if (s < start || s >= start + 100) return
      const wide = 7.9 + exitOpen(s, exits) * 4.15 + 0.5
      trim.surface(0, 0.3)
      trim.part(
        ...at(s, 0, 0),
        () => {
          for (const x of [-8.4, wide]) {
            trim.rod([x, -0.3, -0.3], [x, 8.3, -0.3], 0.2, 0x5d7489, 8)
            trim.rod([x, -0.3, -0.3], [x, 0.4, -0.3], 0.36, 0x9a9a94, 8)
          }
          for (const y of [6.9, 8.1]) trim.beam([-8.4, y, -0.3], [wide, y, -0.3], 0.1, 0x6c8298, 6)
          for (let i = 0; i < 10; i++) {
            const x0 = -8.4 + ((wide + 8.4) * i) / 10,
              x1 = -8.4 + ((wide + 8.4) * (i + 1)) / 10
            trim.beam([x0, i % 2 ? 8.1 : 6.9, -0.3], [x1, i % 2 ? 6.9 : 8.1, -0.3], 0.05, 0x6c8298, 4)
          }
        },
        0,
        yaw(s),
      )
      trim.surface()
      board(s, -2.9, 7.3, 6.2, 2.7, left)
      board(s, wide - 4.1, 7.3, 6.2, 2.7, right)
    }
    const seg = segmentOf(start + 1),
      base = seg * SEGMENT
    if (exits && start + 100 > base + 900 && start < base + EXIT.gore) {
      const next = biomes[route.at(seg + 1)].name,
        out = biomes[route.exitOf(seg)].name
      const inside = (s: number) => s >= start && s < start + 100
      if (inside(base + 905))
        gantry(base + 905, sign("ahead", next, "直行"), sign("exit", out, "右侧出口 300 m"))
      if (inside(base + 1205))
        gantry(base + 1205, sign("ahead", next, "直行"), sign("exit", out, "右侧出口"))
    }
    const welcome = base + 64
    if (welcome >= start && welcome < start + 100 && start >= 0) {
      const b = biomes[route.at(seg)]
      board(welcome, 11.2, 3.5, 4.4, 1.92, sign("welcome", b.name, b.en))
      trim.surface(0, 0.3)
      for (const x of [9.7, 12.7])
        trim.rod(at(welcome + 0.28, x, -0.6), at(welcome + 0.28, x, 3.6), 0.1, 0x5d7489, 6)
      trim.surface()
    }
    if (zone)
      for (const [s, text] of [
        [zone.s - 700, "700 m"],
        [zone.s - 250, "250 m  请靠右减速"],
      ] as const)
        if (s >= start && s < start + 100) {
          board(s, 11.4, 3.7, 4.6, 2, sign("plain", "云眠服务区", text))
          for (const x of [9.9, 12.9])
            trim.rod(at(s + 0.28, x, -0.6), at(s + 0.28, x, 3.6), 0.1, 0x5d7489, 6)
        }
    own(trim.add(chunk.root, this.solid), true)
    for (const [name, list] of spots) {
      const p = prop(name)
      const m = new T.InstancedMesh(
        p.geometry,
        name === "tuft" || name === "flowers"
          ? this.grass
          : p.sway
            ? this.plants
            : name === "lighthouse" || name.startsWith("tower")
              ? this.shiny
              : this.solid,
        list.length,
      )
      const tinted = list.some((q) => q.c)
      list.forEach((q, i) => {
        m.setMatrixAt(i, q.m)
        if (tinted) m.setColorAt(i, q.c ?? rgb(0xffffff))
      })
      m.castShadow = p.shadow
      m.receiveShadow = p.radius > 1
      m.computeBoundingSphere()
      chunk.root.add(m)
      chunk.owned.push(m)
    }
    this.scene.add(chunk.root)
    return chunk
  }
  update(s: number, dt: number, camera: T.Camera, glows: Glows, back = false, jumped = false) {
    this.time += dt
    let budget = jumped ? 12 : 1
    const first = Math.floor((s - (back ? AHEAD : BEHIND)) / CHUNK),
      last = Math.floor((s + (back ? BEHIND : AHEAD)) / CHUNK)
    const key = (i: number) =>
      this.planId +
      ":" +
      this.plan.route.at(segmentOf(i * CHUNK + 1)) +
      ":" +
      this.plan.route.at(segmentOf(i * CHUNK + 1) + 1)
    for (const [i, c] of this.chunks)
      if (i < first || i > last || c.key !== key(i)) {
        c.free(this.scene)
        this.chunks.delete(i)
      }
    const near = Math.floor(s / CHUNK)
    for (let i = near; i <= last && budget > 0; i++)
      if (!this.chunks.has(i)) {
        this.chunks.set(i, this.build(i, key(i)))
        budget--
      }
    for (let i = near - 1; i >= first && budget > 0; i--)
      if (!this.chunks.has(i)) {
        this.chunks.set(i, this.build(i, key(i)))
        budget--
      }
    const biome = this.plan.route.biome(s).id,
      look = looks[biome]
    this.air.air(look.fall, jumped)
    // Lamp pools follow whichever stretch each lamp belongs to.
    const seg = segmentOf(s),
      l = localS(s),
      power = (i: number) => looks[biomes[this.plan.route.at(i)].id].lamps
    const half = (v: number) => (v < 0.5 ? 0 : v)
    if (l > SEGMENT / 2) U.uLampZone.value.set((seg + 1) * SEGMENT, half(power(seg)), half(power(seg + 1)))
    else U.uLampZone.value.set(seg * SEGMENT, half(power(seg - 1)), half(power(seg)))
    if (U.uLampOn.value > 0.03)
      for (
        let k = Math.ceil((s - (back ? 420 : 110)) / LAMP_GAP) * LAMP_GAP;
        k < s + (back ? 110 : 420);
        k += LAMP_GAP
      ) {
        const p = looks[this.plan.route.biome(k).id].lamps
        if (!p || (p < 0.5 && (k / LAMP_GAP) % 2)) continue
        const open = exitOpen(k, this.plan.exits) > 0
        for (const side of open ? [-1] : [-1, 1])
          glows.add(roadX(k) + side * 5.45, roadY(k) + 8.72, -k, 1.5, warm, U.uLampOn.value * 0.85)
      }
    this.animate(s, biome)
    this.morph(biome, camera, dt)
  }
  private animate(s: number, biome: Biome) {
    let n = 0,
      puffs = 0
    for (const c of this.chunks.values()) {
      for (const r of c.rotors) {
        if (n >= 24) break
        dot.position.set(r.x, r.y + 34.6 * r.scale, r.z + 3.1 * r.scale)
        dot.rotation.set(0, yaw(r.s), 0)
        dot.rotateZ(-this.time * (0.8 + hash(r.s) * 0.35) + r.s)
        dot.scale.setScalar(r.scale)
        dot.updateMatrix()
        this.rotors.setMatrixAt(n++, dot.matrix)
      }
      for (const r of c.stacks)
        for (let i = 0; i < 12 && puffs < 90; i++) {
          const t = (this.time * 0.085 + i / 12 + hash(r.s) * 3) % 1
          dot.position.set(
            r.x + t * 17 + Math.sin(i * 3 + t * 4) * 1.2,
            r.y + 34.5 + t * 21,
            r.z + Math.cos(i * 5) * t * 5,
          )
          dot.rotation.set(i, t * 2, i * 2)
          dot.scale.setScalar((1 + t * 6) * Math.min(1, t * 9) * (1 - smooth(0.72, 1, t)) + 0.001)
          dot.updateMatrix()
          this.smoke.setMatrixAt(puffs++, dot.matrix)
        }
    }
    this.rotors.count = n
    this.smoke.count = puffs
    this.rotors.instanceMatrix.needsUpdate = this.smoke.instanceMatrix.needsUpdate = true
    // A loose flock circles ahead of the car in open country.
    const flock =
      biome === "wind" ||
      biome === "causeway" ||
      biome === "maple" ||
      biome === "airport" ||
      biome === "twin"
    this.birds.count = flock && U.uNight.value < 0.5 ? 14 : 0
    for (let i = 0; i < this.birds.count; i++) {
      const a = this.time * 0.16 + i * 0.13 + hash(i) * 0.3,
        r = 46 + hash(i, 1) * 16
      dot.position.set(
        roadX(s + 130) + Math.cos(a) * r + 12,
        roadY(s) + 25 + hash(i, 2) * 8 + Math.sin(this.time + i),
        -s - 130 + Math.sin(a) * r,
      )
      dot.rotation.set(0, -a, Math.sin(this.time * 7 + i * 2) * 0.35)
      dot.scale.set(1, 1 + Math.sin(this.time * 9 + i) * 0.9, 1)
      dot.updateMatrix()
      this.birds.setMatrixAt(i, dot.matrix)
    }
    this.birds.instanceMatrix.needsUpdate = true
    // Departures climb out over the airport road.
    const t = (this.time % 34) / 14
    this.jet.visible = biome === "airport" && t < 1
    if (this.jet.visible) {
      const ahead = s + 60 + t * 620
      this.jet.position.set(roadX(s) - 72 + t * 95, roadY(s) + 1 + smooth(0.12, 1, t) * 150, -ahead)
      this.jet.rotation.set(smooth(0.1, 0.3, t) * 0.24, -0.12, smooth(0.35, 0.7, t) * -0.3)
      this.jet.scale.setScalar(1.1)
    }
  }
  private morph(biome: Biome, camera: T.Camera, dt: number) {
    const look = looks[biome].ridge
    const jump = this.ridgeFor === null
    this.ridge.position.set(camera.position.x, 0, camera.position.z)
    this.ridge.material.uniforms.uTint.value.lerp(
      this.shiftColor.setHex(look.color),
      jump ? 1 : 1 - Math.exp(-dt * 0.9),
    )
    this.ridgeFor = biome
    const pos = this.ridge.geometry.getAttribute("position") as T.BufferAttribute,
      n = pos.count / 4
    let moved = false
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < n; i++) {
        const j = k * n + i,
          u = (i % (n - 1)) / (n - 1)
        const w = (f: number, q: number) => {
          // Wrap the outline so the ring has no seam.
          const a = wave(u * f, k * 9, q),
            b = wave((u - 1) * f, k * 9, q)
          return mix(a, b, smooth(0.9, 1, u))
        }
        const goal = look.city
          ? look.height *
            (k ? 0.3 : 0.45) *
            (0.35 + clamp(hash(Math.floor((i % (n - 1)) / 2), 3 + k)) ** 2 * 1.5)
          : look.height *
            (k ? 0.55 : 1) *
            (0.5 + 0.36 * w(9, 31) * look.rough + 0.16 * w(33, 37) * look.rough)
        const now = this.peaks[j],
          next = jump ? goal : now + (goal - now) * (1 - Math.exp(-dt * 0.9))
        if (Math.abs(next - now) > 0.02) moved = true
        this.peaks[j] = next
        pos.setY(j * 2 + 1, Math.max(2, next))
      }
    if (moved || jump) pos.needsUpdate = true
  }
}
