import type { Controls, Drive } from "./drive"
import { kinds, neutral, RIDER } from "./drive"
import { carById } from "./cars"
import { clamp, damp, hash, LANES, type Biome } from "./road"

export type Ring = { s: number; x: number; h: number; state: 0 | 1 | 2 }
export type Melon = { s: number; x: number; y: number; vs: number; vx: number; vy: number; age: number }
export interface Mission {
  done: boolean
  line: string
  hud(): { label: string; value: string; ratio: number; warn?: boolean }
  step(d: Drive, dt: number): void
  input?(c: Controls, dt: number): void
  noise?(): void
  fail?: string
  zone?: { s: number; length: number; lane: number }
  lids?: number
  load?: number
  melons?: Melon[]
  rings?: Ring[]
  drone?: { on: boolean; x: number; h: number; ahead: number; tilt: number }
  deploy?(d: Drive): void
}
// Spoken lines are keyed to distance so they land at the same place on every run.
class Script {
  private i = 0
  private until = 0
  line = ""
  constructor(private lines: [number, string][]) {}
  update(d: Drive) {
    while (this.i < this.lines.length && d.trip >= this.lines[this.i][0]) {
      this.line = this.lines[this.i++][1]
      this.until = d.elapsed + 4.2
    }
    if (d.elapsed > this.until) this.line = ""
  }
  say(d: Drive, text: string, time = 2.4) {
    this.line = text
    this.until = d.elapsed + time
  }
}

class Sleepy implements Mission {
  done = false
  fail?: string
  zone = { s: 2700, length: 64, lane: 2 }
  lids = 0
  private sleep = 22
  private shouted = 0
  private honk = false
  private script = new Script([
    [0, "“昨晚就睡了两个钟头，问题不大。”"],
    [260, "“上眼皮说它想认识一下下眼皮。”"],
    [700, "按喇叭能提神。贴着护栏蹭一下也行，但修车费自理。"],
    [1300, "“刚才那块路牌，是不是冲我眨眼了？”"],
    [1950, "前方服务区。靠右减速，停进绿框，挂 P 挡。"],
    [2450, "“热水、泡面、靠背椅，我来了。”"],
  ])
  get line() {
    return this.script.line
  }
  hud() {
    return {
      label: "困意",
      value: Math.round(this.sleep) + "%",
      ratio: this.sleep / 100,
      warn: this.sleep > 65,
    }
  }
  noise() {
    this.honk = true
  }
  step(d: Drive, dt: number) {
    this.script.update(d)
    if (!d.started) return
    this.shouted = Math.max(0, this.shouted - dt * 0.42)
    if (this.honk) {
      // Leaning on the horn stops helping once the ear gets used to it.
      this.sleep = Math.max(0, this.sleep - 18 / (1 + this.shouted * 1.1))
      this.shouted = Math.min(3, this.shouted + 1)
      this.honk = false
      d.events.push("wake")
    }
    if (d.events.includes("scrape") || d.events.includes("impact"))
      this.sleep = Math.max(0, this.sleep - 34)
    if (d.events.includes("close")) this.sleep = Math.max(0, this.sleep - 12)
    const near = d.s > this.zone.s - 160
    this.sleep += dt * (near ? 1.2 : 3.5 + d.trip / 1500)
    const blink = Math.max(0, Math.sin(d.elapsed * 1.15)) ** 3
    this.lids = clamp((this.sleep - 38) / 62) * (0.35 + 0.65 * blink)
    if (this.sleep >= 100) {
      this.fail = "睡着了。车自己停进了应急车道，交警敲了敲车窗。"
      d.result = "timeout"
      return
    }
    const z = this.zone
    if (d.s > z.s + z.length + 10 && d.s < z.s + z.length + 60 && Math.abs(d.speed) < 12)
      this.script.say(d, "开过了。停稳后挂 R 挡倒回去。")
    if (
      Math.abs(d.s - z.s - z.length / 2) < z.length / 2 &&
      Math.abs(d.x - LANES[z.lane]) < 1.7 &&
      Math.abs(d.speed) < 0.6
    ) {
      if (d.gear === "P") {
        this.done = true
        d.result = "finish"
      } else this.script.say(d, "停稳了，挂 P 挡。")
    }
  }
}

class Watermelons implements Mission {
  done = false
  load = 40
  melons: Melon[] = []
  readonly need = 24
  private last = 0
  private lastX = 0
  private jolt = 0
  private seed = 0
  private script = new Script([
    [0, "老板：“四十个瓜，少一个扣五块。” 您：“那我现在下车还来得及吗？”"],
    [420, "轻踩刹车，慢打方向。瓜比您还怕晃。"],
    [1100, "后视镜里有个瓜在跟您并排跑。别看它，看路。"],
    [1900, "“收音机说今天降温，西瓜滞销。” 老板没有再说话。"],
    [2500, "前面就是收费站，稳住。"],
  ])
  get line() {
    return this.script.line
  }
  hud() {
    return {
      label: "西瓜",
      value: this.load + " / 40",
      ratio: this.load / 40,
      warn: this.load <= this.need + 3,
    }
  }
  step(d: Drive, dt: number) {
    this.script.update(d)
    const along = Math.abs(d.speed - this.last) / dt,
      across = Math.abs(d.vx - this.lastX) / dt
    this.last = d.speed
    this.lastX = d.vx
    // Gentle driving never spills. Hard braking and flicked steering build a jolt.
    this.jolt = Math.max(
      0,
      this.jolt + (Math.max(0, along - 6.1) * 0.5 + Math.max(0, across - 6.5) * 0.45 - 0.7) * dt,
    )
    let drop = 0
    if (this.jolt > 1) {
      this.jolt -= 1
      drop = 1
    }
    for (const e of d.events) {
      if (e === "impact") drop += 4
      if (e === "scrape") drop += 2
      if (e === "land") drop += 7
      if (e === "spin" || e === "uturn") drop += 3
    }
    drop = Math.min(drop, this.load)
    if (drop) {
      this.load -= drop
      for (let i = 0; i < drop; i++) {
        const r = hash(this.seed++, 9) - 0.5
        this.melons.push({
          s: d.s - 3.6 + r,
          x: d.x + r * 2.4,
          y: 2.5,
          vs: d.speed * 0.82,
          vx: d.vx * 0.5 + r * 4,
          vy: 2 + r * 2,
          age: 0,
        })
      }
      d.events.push("melon")
    }
    for (const m of this.melons) {
      m.age += dt
      m.vy -= 14 * dt
      m.y += m.vy * dt
      m.s += m.vs * dt
      m.x += m.vx * dt
      if (m.y < 0.2) {
        m.y = 0.2
        m.vy = Math.abs(m.vy) > 1.4 ? -m.vy * 0.42 : 0
        m.vs *= 1 - dt * 0.6
      }
      if (Math.abs(m.x) > 6.7) m.vx *= -0.6
    }
    if (this.melons.length && this.melons[0].age > 6) this.melons.shift()
    if (this.load < this.need) {
      d.result = "timeout"
      this.fail = "瓜洒了一路。后面的车主已经开始挑熟的了。"
    }
    if (d.result === null && d.trip >= d.config.distance) this.done = true
  }
  fail?: string
}

class Takeaway implements Mission {
  done = false
  fail?: string
  private count = 0
  private out = 0
  private riders = new Map<number, { phase: number; lane: number; think: number; seen: boolean }>()
  readonly need = 6
  private script = new Script([
    [0, "六个蒙面骑手抢走了整条街的晚饭。您点的那份麻辣烫也在里面。"],
    [160, "贴近他们，按“出腿”把人请下车。"],
    [620, "“兄弟，这份不要香菜的是谁的？” “我的，还给我。”"],
    [1500, "加速追，前轮翘起来没用，但是帅。"],
  ])
  get line() {
    return this.script.line
  }
  hud() {
    return { label: "追回外卖", value: this.count + " / " + this.need, ratio: this.count / this.need }
  }
  step(d: Drive, dt: number) {
    this.script.update(d)
    if (!d.started) return
    let live = 0
    for (const v of d.traffic) {
      if (v.kind !== RIDER) continue
      const mind = this.riders.get(v.id)!
      if (v.hit) {
        if (!mind.seen) {
          mind.seen = true
          this.count++
          this.script.say(
            d,
            [
              "麻辣烫，救回一份。",
              "这份还热着。",
              "汤洒了一半，算工伤。",
              "奶茶没破，奇迹。",
              "“我还手还不行吗！”",
              "最后一份，是您的。",
            ][this.count - 1] ?? "",
          )
        }
        continue
      }
      live++
      const gap = v.s - d.s
      const goal =
        gap > 90 ? 17 : gap > 30 ? 25 : gap > -6 ? 28.5 + 2 * Math.sin(d.elapsed * 0.7 + mind.phase) : 37
      v.speed = damp(v.speed, goal, 1.1, dt)
      v.s += v.speed * dt
      mind.think -= dt
      if (mind.think <= 0) {
        mind.think = 0.9 + hash(v.id, Math.floor(d.elapsed * 3)) * 1.4
        let best = mind.lane,
          room = -1
        for (let lane = 0; lane < 3; lane++) {
          let clear = 60
          for (const o of d.traffic)
            if (o !== v && !o.hit && Math.abs(o.x - LANES[lane]) < 2 && o.s > v.s - 3)
              clear = Math.min(clear, o.s - v.s - kinds[o.kind].l / 2)
          clear += hash(v.id * 7 + lane, Math.floor(d.elapsed)) * 14 - Math.abs(lane - mind.lane) * 3
          if (clear > room) {
            room = clear
            best = lane
          }
        }
        mind.lane = best
      }
      const want = LANES[mind.lane] + 1.1 * Math.sin(d.elapsed * 0.9 + mind.phase)
      const before = v.x
      v.x = damp(v.x, want, 1.7, dt)
      v.dir = (v.x - before) / dt
    }
    if (this.out < this.need && live < 2) {
      const v = d.spawn(RIDER, d.s + 70 + live * 26, this.out % 3, 25)
      this.riders.set(v.id, { phase: this.out * 1.9, lane: v.lane, think: 1, seen: false })
      this.out++
    }
    if (this.count >= this.need && !this.done) {
      this.done = true
      d.result = "finish"
    }
  }
}

class NightDrone implements Mission {
  done = false
  fail?: string
  readonly need = 15
  rings: Ring[] = []
  drone = { on: false, x: 0, h: 3, ahead: 5, tilt: 0 }
  private battery = 100
  private got = 0
  private stick = neutral()
  private script = new Script([[0, "风车田断网了。点“无人机”起飞，把信号环挨个点亮。"]])
  private notes: [number, string][] = [
    [6, "转向控制左右，油门升高，刹车下降。车会自己开。"],
    [20, "“无人机说它恐高。”"],
    [34, "小心货车。它们的车顶不提供降落服务。"],
    [48, "网好了，全村的消息提示音一起响了。"],
  ]
  private flight = 0
  get line() {
    return this.script.line
  }
  hud() {
    return this.drone.on
      ? {
          label: "信号环 " + this.got + "/" + this.need,
          value: "电量 " + Math.ceil(this.battery) + "%",
          ratio: this.battery / 100,
          warn: this.battery < 25,
        }
      : { label: "信号环", value: "0 / " + this.need, ratio: 0 }
  }
  input(c: Controls) {
    this.stick = c
  }
  deploy(d: Drive) {
    if (this.drone.on) return
    this.drone.on = true
    d.autopilot = true
    d.started = true
    d.gear = "D"
    this.drone.x = d.x
    for (let i = 0; i < 20; i++)
      this.rings.push({
        s: d.s + 130 + i * 62,
        x: Math.sin(i * 1.27) * 6.4 + (hash(i, 31) - 0.5) * 2.4,
        h: 5.6 + Math.sin(i * 0.86 + 0.7) * 3.4,
        state: 0,
      })
  }
  step(d: Drive, dt: number) {
    this.script.update(d)
    const p = this.drone
    if (!p.on) return
    this.flight += dt
    if (this.notes.length && this.flight > this.notes[0][0]) this.script.say(d, this.notes.shift()![1], 4)
    const c = this.stick
    p.ahead = damp(p.ahead, 17, 1.4, dt)
    p.tilt = damp(p.tilt, c.turn, 7, dt)
    p.x = clamp(p.x + p.tilt * 9.5 * dt, -10.5, 10.5)
    p.h = clamp(p.h + (Number(c.gas) - Number(c.brake)) * 6.2 * dt, 1.1, 12)
    this.battery -= dt * 1.35
    const s = d.s + p.ahead
    for (const v of d.traffic) {
      const k = kinds[v.kind]
      if (
        v.touched ||
        v.hit ||
        Math.abs(v.s - s) > k.l / 2 ||
        Math.abs(v.x - p.x) > k.w / 2 + 0.3 ||
        p.h > k.h + 0.2
      )
        continue
      v.touched = true
      this.battery -= 22
      p.h += 2.4
      d.events.push("impact")
      this.script.say(d, "螺旋桨蹭到车顶了，电量 -22%。")
    }
    let last = true
    for (const r of this.rings) {
      if (r.state) continue
      last = false
      if (s < r.s) continue
      const hit = Math.hypot(r.x - p.x, r.h - p.h) < 2.05
      r.state = hit ? 1 : 2
      if (hit) {
        this.got++
        this.battery = Math.min(100, this.battery + 3)
        d.events.push("ring")
      }
    }
    if (this.battery <= 0) {
      this.fail = "电量耗尽。无人机挂在了风车上，开始随风营业。"
      d.result = "timeout"
    } else if (last && this.rings.length) {
      this.done = this.got >= this.need
      if (!this.done)
        this.fail = "点亮了 " + this.got + " 个环，差 " + (this.need - this.got) + " 个。村里还在转圈加载。"
      d.result = this.done ? "finish" : "timeout"
    }
  }
}

export type Chapter = {
  title: string
  tag: string
  car: string
  biome: Biome
  clock: "day" | "dusk" | "night"
  weather: "clear" | "rain"
  traffic: number
  ramps: number
  distance: number
  limit: number
  goal: string
  opening: string
  ending: string
  make: () => Mission
}
export const chapters: Chapter[] = [
  {
    title: "困到冒烟",
    tag: "轿车篇",
    car: "sedan",
    biome: "twin",
    clock: "night",
    weather: "clear",
    traffic: 0.8,
    ramps: 0,
    distance: Infinity,
    limit: 0,
    goal: "保持清醒，开到服务区并挂 P 挡停好",
    opening: "加完班已经是半夜。离家还有四十公里，离睡着还有四公里。",
    ending: "泡面还没泡开，您已经在驾驶座上睡着了。这次是合法的。",
    make: () => new Sleepy(),
  },
  {
    title: "满载西瓜",
    tag: "卡车篇",
    car: "truck",
    biome: "maple",
    clock: "day",
    weather: "clear",
    traffic: 0.85,
    ramps: 0,
    distance: 2800,
    limit: 165,
    goal: "165 秒内送到，至少剩 24 个西瓜",
    opening: "重卡，四十个西瓜，没有盖篷布。老板说这样卖相好。",
    ending: "瓜到了。老板切开一个，说：“生的。”",
    make: () => new Watermelons(),
  },
  {
    title: "把外卖还回来",
    tag: "摩托车篇",
    car: "moto",
    biome: "city",
    clock: "dusk",
    weather: "clear",
    traffic: 0.7,
    ramps: 0,
    distance: Infinity,
    limit: 150,
    goal: "150 秒内踢下 6 个外卖大盗",
    opening: "晚高峰，六个蒙面人骑走了六份晚饭。整条街都在饿着肚子看您。",
    ending: "六份外卖全部追回。您超时四十分钟，收到一个差评。",
    make: () => new Takeaway(),
  },
  {
    title: "夜航信号",
    tag: "无人机篇",
    car: "sedan",
    biome: "wind",
    clock: "night",
    weather: "clear",
    traffic: 0.8,
    ramps: 0,
    distance: Infinity,
    limit: 0,
    goal: "放飞无人机，点亮至少 15 个信号环",
    opening: "风车田的基站罢工了。您带着一架无人机，和一份只有一页的说明书。",
    ending: "信号满格。第一条消息是老板发的：“在吗？”",
    make: () => new NightDrone(),
  },
]
export const chapterCar = (i: number) => carById(chapters[i].car)
