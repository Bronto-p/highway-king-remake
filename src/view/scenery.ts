import * as T from "three"
import { basic, MeshBatch, shade, type P } from "./mesh"
import { DISTANCE, RAMPS, rng, roadX, roadY, yaw } from "../game/road"
import { glassBlocks, roadSign, tarmac } from "./surfaces"

const sectorSize = 100
const concrete = 0xb6c9ce
const steel = 0x414f59
const chalk = 0xf5eee3
const red = 0xf45337
const signs: [number, string, string][] = [
  [72, "南浦大桥", "NANPU BRIDGE   •   0.4 km"],
  [351, "朝汐湾", "TIDAL BAY   /   S 02"],
  [794, "东港货栈", "EAST DOCKS   •   300 m"],
  [1140, "天际大道", "SKYLINE AVE"],
  [1410, "终点  200 m", "FINISH AHEAD"],
  [DISTANCE, "终  点", "FINISH"],
]
const pt = (s: number, x: number, y: number): P => [roadX(s) + x, roadY(s) + y, -s]
function ribbon(batch: MeshBatch, s: number, end: number, l: number, r: number, y: number, color: number) {
  batch.quad(pt(s, l, y), pt(s, r, y), pt(end, r, y), pt(end, l, y), color, color, 1, end / 30, 0, s / 30)
}
function strip(batch: MeshBatch, s: number, end: number, x: number, a: number, b: number, color: number) {
  batch.quad(pt(s, x, a), pt(end, x, a), pt(end, x, b), pt(s, x, b), shade(color, 0.7), color)
}
function palm(b: MeshBatch, x: number, y: number, z: number, h: number, rot: number) {
  const tilt = Math.sin(rot) * h * 0.095,
    tip: P = [x + tilt, y + h, z]
  b.beam([x, y, z], tip, 0.25, 0x916243, 6, 0.12)
  for (let i = 0; i < 10; i++) {
    const angle = i * 2.4 + rot,
      cs = Math.cos(angle),
      sn = Math.sin(angle)
    const spread = h * (0.26 + (0.17 * (i % 3)) / 2)
    const p = (w: number, u: number, v: number): P => [
      tip[0] + cs * spread * w - sn * u,
      tip[1] + h * v,
      z + sn * spread * w + cs * u,
    ]
    const l = p(0.43, 0.43, 0.1),
      r = p(0.43, -0.43, 0.1),
      mid = p(0.52, 0, 0.14),
      end = p(1, 0, 0.1 - 0.075 * (i % 4))
    const col = [0x268162, 0x42a661, 0x77ad55, 0x186459][i % 4]
    b.tri(tip, l, mid, col)
    b.tri(tip, r, mid, shade(col, 0.78))
    b.tri(l, end, mid, col)
    b.tri(r, end, mid, shade(col, 0.78))
  }
}
function tower(
  walls: MeshBatch,
  trim: MeshBatch,
  x: number,
  z: number,
  w: number,
  h: number,
  d: number,
  rand: () => number,
) {
  const col = [0xbbdfdf, 0x7cb6c7, 0xaab6d3, 0x74b8d1, 0xcbd6d2, 0xd1e3ed, 0x72a7b6, 0xa5c3d4][
    Math.floor(rand() * 8)
  ]
  const bot = -9,
    top = h - 7,
    l = x - w / 2,
    r = x + w / 2,
    n = z - d / 2,
    f = z + d / 2
  const face = (a: P, b: P, k: number, len: number) => {
    walls.quad(
      a,
      b,
      [b[0], top, b[2]],
      [a[0], top, a[2]],
      shade(col, k * 0.55),
      shade(col, k * 1.25),
      len / 24,
      h / 38,
    )
  }
  face([l, bot, f], [r, bot, f], 1, w)
  face([r, bot, f], [r, bot, n], 1.25, d)
  face([r, bot, n], [l, bot, n], 0.68, w)
  face([l, bot, n], [l, bot, f], 0.66, d)
  trim.box(x, top, z, w + 0.42, 1.4, d + 0.42, chalk)
  if (rand() > 0.4) trim.box(x, top + 1.5, z, w * 0.6, 3, d * 0.72, 0x99b7be)
  if (rand() > 0.67) {
    trim.box(x, top + 4, z, 0.32, 8, 0.32, steel)
    trim.box(x, top + 8, z, 0.4, 0.5, 0.4, red)
  }
  if (rand() > 0.4) {
    const step = rand() > 0.5 ? 6 : 12
    for (let i = 0; i < h - 1; i += step) trim.box(x, bot + i, z, w + 0.8, 0.72, d + 0.7, 0xd9e3de)
  } else {
    const count = rand() > 0.5 ? 3 : 6
    for (let j = 0; j <= count; j++)
      trim.box(l + (w * j) / count, (top + bot) / 2, f, 0.42, top - bot, 0.6, 0xe7ded0)
    for (let j = 0; j <= count; j++)
      trim.box(x > 0 ? l : r, (top + bot) / 2, n + (d * j) / count, 0.5, top - bot, 0.5, 0xabc3cd)
  }
}
function crane(b: MeshBatch, x: number, z: number, dir: number) {
  for (let j of [-1, 1]) {
    b.beam([x - 5, -8, z + 6 * j], [x - 1, 17, z + 3 * j], 0.61, red)
    b.beam([x + 5, -8, z + 6 * j], [x + 1, 17, z + 3 * j], 0.61, red)
  }
  b.box(x, 16, z, 5, 3, 10, 0xbd4536)
  b.beam([x, 16, z], [x - dir * 4, 27, z], 0.98, red)
  b.box(x + dir * 6, 19, z, 37, 1.2, 2, red)
  b.box(x - dir * 10, 18, z, 5, 3, 4, chalk)
  b.box(x + dir * 6, 17, z, 2, 3, 3, 0xf8c34e)
  for (let dx of [-11, 11, 24]) b.beam([x - dir * 4, 27, z], [x + dx * dir, 19, z], 0.13, steel, 4)
  for (let i of [-0.6, 0.6]) b.beam([x + dir * 19 + i, 19, z], [x + dir * 19 + i, 6, z], 0.06, steel, 3)
  b.box(x + dir * 19, 6, z, 2, 0.7, 2, 0xffc12a)
}
function bridge(b: MeshBatch, s: number) {
  const base = roadY(s),
    cx = roadX(s),
    z = -s
  for (const side of [-1, 1]) {
    const x = cx + side * 10.7
    b.box(x, base - 3, z, 4.5, 13, 6, concrete)
    b.box(x, base + 19, z, 2.45, 40, 3.5, red)
    b.box(x - side * 1.22, base + 18, z, 0.23, 37, 3.65, 0x9f2e25)
    b.box(x, base + 40, z, 2.65, 2, 3.72, chalk)
    b.box(x, base + 41.2, z, 0.5, 0.7, 0.5, 0xff6044)
    for (const dir of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const end = s + dir * (14 + i * 8)
        b.beam([x, base + 24 + i * 1.5, z + dir * 1.55], pt(end, side * 9.2, 0.5), 0.095, chalk, 4)
      }
  }
  for (const y of [11, 32]) {
    b.box(cx, base + y, z, 19.5, 1.9, 3, red)
    b.box(cx, base + y - 0.86, z, 19.3, 0.65, 3.1, 0xbc3828)
    for (const i of [-1, 1])
      b.beam([cx + i * 9.9, base + y - 4, z], [cx + i * 5, base + y, z], 1.05, red, 4)
  }
}

function pavement(a: MeshBatch, b: MeshBatch, shadow: MeshBatch, s: number) {
  const end = s + 5
  ribbon(a, s, end, -7.5, 7.5, 0, 0xffffff)
  for (const side of [-1, 1]) {
    const x = side * 7.5
    strip(b, s, end, x, -1.3, 0.47, concrete)
    ribbon(b, s, end, x, x + side * 1.9, 0.47, 0xe5e8dc)
    strip(b, s, end, x + side * 1.9, -1.3, 0.47, steel)
    strip(b, s, end, x - side * 0.018, 0.08, 0.25, 0x576b77)
    const rail = x + side * 0.35
    b.beam(pt(s, rail, 0.84), pt(end, rail, 0.84), 0.105, 0x99acb7, 4)
    b.beam(pt(s, rail, 1.1), pt(end, rail, 1.1), 0.076, 0xd0e0e6, 4)
    b.box(roadX(s) + rail, roadY(s) + 0.77, -s, 0.14, 0.73, 0.16, steel)
    b.box(roadX(s) + x, roadY(s) + 0.36, -s, 0.12, 0.16, 0.26, 0xffb623, true)
    shadow.quad(
      pt(s, x, 0.014),
      pt(end, x, 0.014),
      pt(end, x - side * 0.55, 0.014),
      pt(s, x - side * 0.55, 0.014),
      0x17263a,
    )
    if (s % 25 === 0) {
      const start = pt(s, rail, 0.4),
        top = pt(s, rail, 7),
        arm = pt(s, rail - side * 1.6, 7.58)
      b.beam(start, top, 0.09, steel, 6, 0.07)
      b.beam(top, arm, 0.086, steel, 5)
      b.box(arm[0] - side * 0.4, arm[1], -s, 0.99, 0.16, 0.44, 0x31485b)
      b.box(arm[0] - side * 0.4, arm[1] - 0.1, -s, 0.95, 0.09, 0.4, 0xfff4cd)
      if (side === 1)
        shadow.quad(
          pt(s, rail, 0.02),
          pt(s + 0.22, rail, 0.02),
          pt(s + 4.25, -2.4, 0.02),
          pt(s + 4, -2.4, 0.02),
          0x122439,
        )
    }
  }
  if (s % 30 === 0) b.box(roadX(s), roadY(s) - 6, -s, 7.8, 11, 2.8, concrete)
}
function jump(b: MeshBatch, s: number, x: number) {
  const m = (delta: number, offset: number, lift = 0) =>
    pt(s + delta, x + offset, (7 + delta) * 0.14 + 0.025 + lift)
  b.quad(m(-7, -1.7), m(-7, 1.7), m(0, 1.7), m(0, -1.7), 0x14293a)
  for (let side of [-1, 1]) {
    b.tri(m(-7, side * 1.7), m(0, side * 1.7), pt(s, x + side * 1.7, 0), 0xeba934)
    b.quad(
      m(-7, 1.56 * side, 0.01),
      m(-7, 1.71 * side, 0.01),
      m(0, 1.71 * side, 0.01),
      m(0, 1.56 * side, 0.01),
      0xffba1d,
    )
    for (let i = -6; i <= -2; i += 2) {
      b.quad(
        m(i, 1.32 * side, 0.025),
        m(i + 0.87, 0, 0.025),
        m(i + 1.52, 0, 0.025),
        m(i + 0.65, 1.32 * side, 0.025),
        0xc6ff56,
      )
    }
  }
}
function distantHills(scene: T.Scene) {
  const b = new MeshBatch(),
    rand = rng(289)
  for (let side of [-1, 1]) {
    const ridge = (z: number): P => [side * 284, 27 + rand() * 32 + Math.sin(z * 0.016) * 14, z]
    let last = ridge(-2400)
    for (let z = -2350; z <= 500; z += 50) {
      const next = ridge(z)
      const a: P = [side * 244, -11, z - 50],
        c: P = [side * 244, -11, z]
      b.tri(a, last, next, 0x437494, 0x79a4bd)
      b.tri(a, c, next, 0x4b7b96, 0x739aaf)
      last = next
    }
  }
  return b.add(scene, basic())
}

export class Scenery {
  private readonly base = basic()
  private readonly walls = basic(glassBlocks())
  private readonly asphalt = new T.MeshPhongMaterial({
    map: tarmac(),
    side: T.DoubleSide,
    shininess: 9,
    specular: 0x101418,
  })
  private readonly shadow = new T.MeshBasicMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  })
  private readonly chunks = new Map<number, T.Group>()
  private readonly signs = new Map<number, T.MeshBasicMaterial>()
  private current = -999
  private cruising = false
  private readonly hills: T.Mesh
  constructor(private scene: T.Scene) {
    this.hills = distantHills(scene)
  }
  weather(wet: boolean) {
    this.asphalt.color.setHex(wet ? 0x91a5b8 : 0xe9e9ed)
    this.asphalt.specular.setHex(wet ? 0x99a9bb : 0x151820)
    this.asphalt.shininess = wet ? 42 : 10
    this.shadow.opacity = wet ? 0.13 : 0.29
  }
  update(s: number, cruise: boolean) {
    const index = Math.floor(s / sectorSize)
    this.hills.position.z = -s
    if (index === this.current && this.cruising === cruise) return
    this.current = index
    for (const [i, part] of this.chunks) {
      // Keep only nearby sectors, including a buffer on both sides of the camera.
      if (i < index - 3 || i > index + 5 || this.cruising !== cruise) {
        part.traverse((node) => {
          if (node instanceof T.Mesh) node.geometry.dispose()
        })
        this.scene.remove(part)
        this.chunks.delete(i)
      } else {
        part.visible = i >= index - 2 && i <= index + 4
      }
    }
    this.cruising = cruise
    for (let i = Math.max(index - 2, -2); i <= index + 4; i++) {
      if (!this.chunks.has(i)) {
        const part = this.build(i * sectorSize)
        this.scene.add(part)
        this.chunks.set(i, part)
      }
    }
  }
  private build(start: number) {
    const group = new T.Group(),
      b = new MeshBatch(),
      a = new MeshBatch(),
      walls = new MeshBatch(),
      shade = new MeshBatch()
    const rand = rng(2014 + start * 177),
      end = start + sectorSize,
      base = Math.max(0, Math.floor(start / DISTANCE) * DISTANCE)
    for (let s = start; s < end; s += 5) pavement(a, b, shade, s)
    for (let s = start; s < end; s += 20) {
      const cx = roadX(s),
        y = roadY(s)
      const local = s - base,
        port = local >= 800 && local < 1160,
        city = local >= 1160 || local < 320
      if (city) {
        const side = local < 320 ? -1 : 1
        b.box(cx + side * 35, y - 6, -s, 43, 11, 20.6, 0xb2c4bf)
        const w = 13 + rand() * 16,
          h = 21 + rand() ** 2 * 61
        tower(walls, b, cx + side * (23 + w / 2 + rand() * 7), -s, w, h, 14 + rand() * 5, rand)
        b.box(cx + side * 17, y - 0.4, -s, 7, 0.9, 21, 0x7f9e79)
        for (let j = 0; j < 2; j++)
          palm(b, cx + side * (15 + rand() * 3), y, -s + j * 9, 5 + rand() * 5, rand() * 6.3)
      }
      if (port) {
        b.box(cx - 45, -5, -s, 62, 8, 22, concrete)
        for (let j = 0; j < 6; j++) {
          const x = cx - 19 - 4 * (j % 3),
            z = -s + Math.floor(j / 3) * 9
          const n = 1 + Math.floor(rand() * 4)
          for (let k = 0; k < n; k++) {
            const col = [0xc25439, 0x3b8292, 0xedb353, 0x465474, 0xede1c9][Math.floor(rand() * 5)]
            b.box(x, k * 2.9 + 0.45, z, 3.3, 2.85, 8.65, col)
            b.box(x, k * 2.9 + 1.74, z, 3.37, 0.14, 8.7, steel)
          }
        }
        if (s % 60 === 0) crane(b, cx - 40, -s, 1)
      }
      for (const side of [-1, 1]) {
        const offset = (local > 350 && local < 810 ? 136 : 98) + rand() * 36
        const h = 14 + rand() ** 1.7 * (local > 350 && local < 800 ? 54 : 86)
        const lot = cx + offset * side
        b.box(cx + side * 134, -8, -s, 104, 5, 26, 0x7e999c)
        b.box(cx + side * 134, -5.5, -s, 104, 0.55, 26, 0x68a782)
        if (rand() > 0.23 && !(side === 1 && local > 120 && local < 300))
          tower(walls, b, lot, -s, 10 + rand() * 14, h, 10 + rand() * 8, rand)
      }
      if (s % 100 === 0 && local < 1200) {
        const x = cx + 46,
          h = -7
        b.box(x, h, -s, 9, 2, 28, 0x234055)
        b.box(x, h + 1.05, -s, 8.9, 0.55, 27.9, red)
        b.box(x, h + 3.5, -s + 8, 6, 4.3, 6, chalk)
        b.box(x, h + 4.6, -s + 8, 6.1, 0.55, 6.1, steel)
        for (let j = 0; j < 3; j++) b.box(x, h + 2.8, -s - j * 5, 6, 3, 4.7, [red, 0xe0aa54, 0x5b899a][j])
      }
    }
    for (const at of [447, 635, 1300]) {
      const s = base + at
      if (s < start || s >= end) continue
      bridge(b, s)
      for (let j = -2; j <= 2; j++) {
        const from = s + j * 5
        shade.quad(
          pt(from, -7.48, 0.031),
          pt(from + 1, -7.48, 0.031),
          pt(from + 5.5, 7.48, 0.031),
          pt(from + 4.5, 7.48, 0.031),
          0x0f2035,
        )
      }
    }
    for (const r of RAMPS) if (r.s + base >= start && r.s + base < end) jump(b, r.s + base, r.lane)
    for (const [at, name, mark] of signs) {
      if (this.cruising && at >= 1410) continue
      const s = at === DISTANCE ? DISTANCE : base + at
      if (s >= start && s < end) {
        const x = roadX(s),
          y = roadY(s)
        const finish = s === DISTANCE
        for (const d of [-1, 1]) {
          b.box(x + d * 8, y + 3.6, -s, 0.31, 7.2, 0.4, steel)
          b.beam(pt(s, d * 8, 4.7), pt(s, d * 6, 6.6), 0.16, steel)
        }
        b.box(x, y + 6.95, -s, 16.5, 0.3, 0.5, steel)
        b.box(x, y + 6.2, -s, 9.7, 2.6, 0.42, steel)
        if (!this.signs.has(at))
          this.signs.set(at, new T.MeshBasicMaterial({ map: roadSign(name, mark, finish) }))
        const sign = new T.Mesh(new T.PlaneGeometry(9.6, 2.44), this.signs.get(at)!)
        sign.position.set(x, y + 6.2, -s + 0.25)
        group.add(sign)
        if (finish)
          for (let i = 0; i < 30; i++)
            for (let j = 0; j < 3; j++) {
              ribbon(
                b,
                s + j * 0.5,
                s + (j + 1) * 0.5,
                i * 0.5 - 7.5,
                i * 0.5 - 7,
                0.034,
                (i + j) % 2 ? 0x15242c : chalk,
              )
            }
      }
    }
    // Chevron boards repeat only where the sight line actually bends.
    for (let s = start; s < end; s += 12) {
      const turn = yaw(s + 40) - yaw(s - 10)
      if (Math.abs(turn) < 0.11 || s % 24 !== 0) continue
      const side = Math.sign(turn),
        x = roadX(s) + side * 8.1,
        y = roadY(s) + 1.9
      b.box(x, y, -s, 1.12, 1.25, 0.1, 0xffbf26)
      b.box(x, y - 0.82, -s, 0.11, 1, 0.14, steel)
      for (const v of [-1, 1]) {
        b.quad(
          [x + side * 0.36, y + v * 0.49, -s + 0.06],
          [x + side * 0.03, y + v * 0.49, -s + 0.06],
          [x - side * 0.38, y, -s + 0.06],
          [x - side * 0.04, y, -s + 0.06],
          0x202d39,
        )
      }
    }
    a.add(group, this.asphalt).receiveShadow = true
    b.add(group, this.base)
    walls.add(group, this.walls)
    shade.add(group, this.shadow)
    return group
  }
}
