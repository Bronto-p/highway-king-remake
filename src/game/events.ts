import { coupe, standard, type Car, type Drive, type Session } from "./drive"
import { rng } from "./road"

export const cars: (Car & { requirement: number; spec: string })[] = [
  { ...coupe, requirement: 0, spec: "后驱跑车，起步轻快，适合熟悉路线。" },
  {
    id: "rally",
    name: "白沙 RS",
    color: 0xf6dc44,
    top: 58,
    power: 13.4,
    grip: 1.37,
    armor: 1.1,
    requirement: 1600,
    spec: "短轴拉力车，转向灵敏，雨中抓地更稳。",
  },
  {
    id: "haul",
    name: "磐石 4×4",
    color: 0x36b4c9,
    top: 51,
    power: 10.9,
    grip: 0.92,
    armor: 1.85,
    requirement: 3200,
    spec: "高位越野皮卡，重型护板可抵御更多碰撞。",
  },
  {
    id: "jet",
    name: "银翼 X",
    color: 0xe2e9f4,
    top: 65,
    power: 12.2,
    grip: 1.06,
    armor: 0.94,
    requirement: 4800,
    spec: "冲到 60 km/h 后按住加速升空，松开缓降。",
  },
]
export const finishes = [
  { name: "原厂", color: 0, requirement: 0 },
  { name: "海蓝", color: 0x159dff, requirement: 0 },
  { name: "珊瑚", color: 0xff5236, requirement: 0 },
  { name: "青柠", color: 0xc5f931, requirement: 1000 },
  { name: "紫电", color: 0x9253ff, requirement: 2200 },
  { name: "玫瑰", color: 0xff4585, requirement: 4000 },
]
export const modes = [
  { id: "sprint", title: "海湾快线", tag: "高架冲线", board: 1, desc: "穿过四个街区，尽快驶过终点。" },
  {
    id: "surge",
    title: "破浪暴走",
    tag: "限时撞击",
    board: 2,
    desc: "45 秒内冲线，开氮气撞飞至少两辆车。",
  },
  { id: "story", title: "港口来电", tag: "四章委托", board: 3, desc: "帮港口电台完成四份不太靠谱的委托。" },
  { id: "daily", title: "今日潮位", tag: "每日挑战", board: 4, desc: "每天同车同天气，比拼今日最高分。" },
  {
    id: "cruise",
    title: "沿海漫游",
    tag: "自由驾驶",
    board: 5,
    desc: "不设终点，随时在暂停菜单结束旅程。",
  },
] as const
export type Mode = (typeof modes)[number]["id"]
export const chapters = [
  {
    title: "别洒了",
    car: 0,
    rain: false,
    seed: 170,
    traffic: 0.68,
    objective: "车况至少 40% 时抵达终点",
    opening: "电台主持把咖啡落在码头了。订单备注写着「少冰，别摇成奶盖」。",
    radio: "导播说咖啡可以凉，车不能冒烟。",
    ending: "咖啡完好。主持说他点的是热水。",
    target: (d: Drive) => d.damage <= 60,
  },
  {
    title: "暴雨报时",
    car: 1,
    rain: true,
    seed: 737,
    traffic: 1,
    objective: "雨中无碰撞超车至少 8 次",
    opening: "天气预报还在播晴天。带着雨量计追上八辆车，让路上的司机当证人。",
    radio: "导播收到了雨声，但他说也可能在煎蛋。",
    ending: "电台改口了。现在播的是局部有锅。",
    target: (d: Drive) => d.passes >= 8,
  },
  {
    title: "桥上的风",
    car: 2,
    rain: false,
    seed: 928,
    traffic: 0.82,
    objective: "利用跳台腾空至少 2 次",
    opening: "码头风筝队缺一段空中镜头。他们送来一辆皮卡，还说这叫轻装上阵。",
    radio: "前方有箭头跳台。摄像机已经绑紧。",
    ending: "镜头很稳，副驾的假发先到了终点。",
    target: (d: Drive) => d.jumps >= 2,
  },
  {
    title: "末班轮渡",
    car: 3,
    rain: true,
    seed: 319,
    traffic: 1.16,
    objective: "38 秒内冲线",
    opening: "轮渡要开了。电台邀请的神秘嘉宾正在后座睡觉，长按加速能让银翼升空。",
    radio: "船长同意多等半分钟。嘉宾翻了个身。",
    ending: "赶上轮渡了。神秘嘉宾是港口那只橘猫。",
    target: (d: Drive) => d.elapsed <= 38,
  },
]
export function dayKey(time = Date.now()) {
  // Leaderboard day and daily seed use China Standard Time.
  return Number(new Date(time + 8 * 3600_000).toISOString().slice(0, 10).replaceAll("-", ""))
}
export function entry(mode: Mode, chapter: number, car: Car, rain: boolean, day = dayKey()): Session {
  const config = { ...standard(), mode, chapter, day, car, rain }
  if (mode === "cruise") return { ...config, distance: Infinity, traffic: 0.84 }
  if (mode === "surge") return { ...config, traffic: 1.38, seed: 2019, limit: 45 }
  if (mode === "story") {
    const c = chapters[chapter]
    return {
      ...config,
      seed: c.seed,
      traffic: c.traffic,
      rain: c.rain,
      car: cars[c.car],
      limit: chapter === 3 ? 38 : 0,
    }
  }
  if (mode === "daily") {
    // Decorrelate neighbouring calendar dates before drawing the first weather sample.
    let seed = day
    for (let i = 0; i < 2; i++) seed = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b)
    seed = (seed ^ (seed >>> 16)) >>> 0
    const rand = rng(seed)
    return { ...config, car: cars[0], seed, rain: rand() > 0.55, traffic: 0.8 + rand() * 0.4 }
  }
  return config
}
export const eventFor = (d: Drive) => modes.find((v) => v.id === d.config.mode) ?? modes[0]
export function achieved(d: Drive) {
  if (d.result !== "finish") return false
  if (d.config.mode === "surge") return d.smashes >= 2
  if (d.config.mode === "story") return chapters[d.config.chapter].target(d)
  return true
}
export function objective(d: Drive) {
  const { mode, chapter, car } = d.config
  if (mode === "story") return chapters[chapter].objective
  if (mode === "surge") return "按住加速撞飞 2 辆车，45 秒内冲线"
  if (mode === "daily") return "同车同天气，冲击今日最高分"
  if (mode === "cruise") return "自由驾驶 · 暂停后可结束旅程"
  return car.id === "jet" ? "时速超过 60，按住加速升空" : "转向避车 · 驶上箭头跳台"
}
export function counter(d: Drive) {
  const { mode, chapter } = d.config
  if (mode === "surge") return "撞飞 " + d.smashes + "/2"
  if (mode === "story")
    return ["车况 ≥40%", "超车 " + d.passes + "/8", "腾空 " + d.jumps + "/2", "限时 38 秒"][chapter]
  return ""
}
