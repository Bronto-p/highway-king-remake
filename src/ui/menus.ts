import { cars, finishes } from "../game/cars"
import type { Drive } from "../game/drive"
import { achieved, boards, dayKey, modeOf, modes } from "../game/modes"
import type { Award, Prefs, Profile, Progress } from "../game/profile"
import { chapters } from "../game/story"
import type { ToyBridge } from "../platform/toy"
import { clockText, km, whole } from "./hud"
import { icon } from "./icons"

export const primary = (action: string, label: string, extra = "") =>
  `<button type="button" class="primary" data-action="${action}" ${extra}>${label}</button>`
export const plain = (action: string, label: string, extra = "") =>
  `<button type="button" class="plain" data-action="${action}" ${extra}>${label}</button>`
export const sheet = (name: string, title: string, back: string, body: string, foot = "") =>
  `<section class="sheet ${name}" aria-label="${title}"><header><button type="button" class="chip" data-action="${back}" aria-label="返回">${icon("back")}</button><h2>${title}</h2></header><div class="body">${body}</div>${foot && `<footer>${foot}</footer>`}</section>`
export const seg = (label: string, key: string, options: readonly string[], value: number) =>
  `<div class="row"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${options.map((o, i) => `<button type="button" data-action="${key}:${i}" aria-pressed="${i === value}">${o}</button>`).join("")}</div></div>`
export const toggle = (label: string, key: string, on: boolean, note = "") =>
  `<button type="button" class="row switch" role="switch" data-action="${key}" aria-checked="${on}"><span>${label}${note && `<small>${note}</small>`}</span><i></i></button>`
export const slider = (
  label: string,
  key: string,
  value: number,
  min: number,
  max: number,
  step: number,
  text: string,
) =>
  `<label class="row slide"><span>${label}</span><input type="range" data-slide="${key}" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${label}"><output>${text}</output></label>`

const hex = (n: number) => "#" + n.toString(16).padStart(6, "0")
export const weatherLabels = ["随机", "晴天", "下雨"],
  clockLabels = ["流转", "白天", "黄昏", "夜晚"]

export function home(p: Progress, wide: boolean) {
  const { prefs } = p,
    done = [0, 1, 2, 3].filter((i) => p.story & (1 << i)).length
  const summary = [
    prefs.turn || wide ? "横屏" : "竖屏",
    prefs.cabin ? "第一人称" : "第三人称",
    prefs.wheel ? "方向盘" : "按键",
  ].join(" · ")
  const list = [
    ["mode-normal", modes[0].title, "自由驾驶，享受旅程"],
    ["mode-rampage", modes[1].title, "享受驾驶吧！挡路的统统撞飞"],
    ["story", modes[2].title, "轿车 / 卡车 / 摩托车 / 无人机"],
    ["online", "联机模式", "随机匹配或好友房 · 2–3 人"],
  ]
  return `<section class="home">
    <div class="brand"><small>油门在右，烦恼在后</small><h1>公路新王</h1></div>
    <div class="menu">
      <button type="button" class="card vehicle" data-action="garage"><span><small>当前车辆</small><b>${cars[p.car].name}</b></span><em>选择车辆 ${icon("next")}</em></button>
      <button type="button" class="card options" data-action="settings"><b>游戏设置</b><em>${summary} ›</em></button>
      ${list.map(([a, t, n], i) => `<button type="button" class="ticket" data-action="${a}"><i>0${i + 1}</i><span><b>${t}</b><small>${a === "story" && done ? `已完成 ${done} / 4 篇` : n}</small></span>${icon("next")}</button>`).join("")}
      <div class="pair"><button type="button" class="card small" data-action="mode-daily">${icon("day")}<b>每日一程</b></button><button type="button" class="card small" data-action="rank">${icon("trophy")}<b>排行榜</b></button></div>
      <p class="motto">道路千万条，安全第一条</p>
    </div>
  </section>`
}

const rate = (label: string, value: number) =>
  `<div class="rate"><span>${label}</span><u><i style="width:${Math.round(value * 100)}%"></i></u></div>`
export function garage(p: Progress, car: number, paint: number) {
  const c = cars[car],
    locked = p.metres < c.requirement
  const tabs = cars
    .map(
      (v, i) =>
        `<button type="button" data-action="car-${i}" aria-pressed="${i === car}" class="${p.metres < v.requirement ? "locked" : ""}">${p.metres < v.requirement ? icon("lock") : ""}${v.name}</button>`,
    )
    .join("")
  const swatches = finishes
    .map((f, i) => {
      const shut = p.metres < f.requirement
      return `<button type="button" data-action="paint-${i}" aria-pressed="${i === paint}" aria-label="${f.name}${shut ? "，累计 " + f.requirement / 1000 + " 公里解锁" : ""}" class="${shut ? "locked" : ""}" style="--c:${hex(f.color || c.color)}">${shut ? icon("lock") : ""}</button>`
    })
    .join("")
  return `<div class="turntable" id="turntable" aria-hidden="true"></div>${sheet(
    "garage",
    "选择车辆",
    "home",
    `<div class="tabs cars">${tabs}</div>
    <div class="about"><h3>${c.name}</h3><p>${c.spec}</p></div>
    <div class="rates">${rate("极速", c.top / 80)}${rate("加速", c.power / 13)}${rate("操控", c.grip / 1.55)}${rate("结实", Math.min(1, 0.18 + c.armor / 4))}</div>
    <div class="paints" role="group" aria-label="车漆">${swatches}</div>`,
    locked
      ? `<button type="button" class="primary" disabled>累计行驶 ${c.requirement / 1000} 公里解锁 · 已行驶 ${km(p.metres)}</button>`
      : primary("equip", car === p.car && paint === p.paint ? "就开这辆" : "开这辆"),
  )}`
}

export function platformNote(profile: Profile, bridge: ToyBridge) {
  const text = {
    readonly: "预览环境，云存档只读",
    local: profile.localAvailable ? "进度保存在这台设备" : "这台设备不允许保存，关闭后进度会丢失",
    syncing: "正在同步云存档…",
    synced: "云存档已同步",
    pending: "云存档暂未同步" + (bridge.cloudStatus ? "：" + bridge.cloudStatus : ""),
  }[bridge.status]
  return `<p class="note" id="platform">${text}${bridge.status === "pending" ? ` <button type="button" data-action="sync">重试</button>` : ""}</p>`
}
export function settings(p: Prefs, status: string, back = "back") {
  return sheet(
    "settings",
    "游戏设置",
    back,
    `<h4>驾驶</h4>
    ${seg("屏幕方向", "turn", ["跟随屏幕", "强制横屏"], p.turn)}
    ${seg("驾驶视角", "view", ["第三人称", "第一人称"], Number(p.cabin))}
    ${seg("转向方式", "steer", ["左右按键", "方向盘"], Number(p.wheel))}
    ${toggle("左手模式", "lefty", p.lefty, "踏板换到左边")}
    ${toggle("油门锁定", "latch", p.latch, "点一下油门就一直踩着")}
    ${toggle("按键提示", "tips", p.tips)}
    <h4>路上</h4>
    ${seg("天气", "weather", weatherLabels, p.weather)}
    ${seg("时间", "clock", clockLabels, p.clock)}
    <h4>画面与声音</h4>
    ${toggle("光影增强", "light", p.light, "关闭后更流畅、更省电")}
    ${toggle("音效", "audio", p.audio)}
    ${slider("背景音乐", "music", p.music, 0, 100, 5, p.music ? p.music + "%" : "关")}
    ${toggle("显示帧率", "fps", p.fps)}
    ${status}`,
  )
}

export function story(p: Progress) {
  return sheet(
    "story",
    "剧情模式",
    "home",
    chapters
      .map(
        (c, i) =>
          `<button type="button" class="ticket" data-action="chapter-${i}"><i>0${i + 1}</i><span><b>${c.title}</b><small>${c.tag} · ${c.goal}</small></span>${p.story & (1 << i) ? `<em class="stamp">完成</em>` : icon("next")}</button>`,
      )
      .join(""),
  )
}

const keys: [string, string][] = [
  ["W / ↑", "油门"],
  ["S / ↓", "刹车"],
  ["A D / ← →", "转向"],
  ["空格", "喇叭"],
  ["V", "远光灯"],
  ["C", "切换视角"],
  ["刹车 + 滚轮", "换挡"],
  ["P / Esc", "暂停"],
]
const day = (n: number) => `${Math.floor(n / 100) % 100} 月 ${n % 100} 日`
export function ready(d: Drive, prefs: Prefs, touch: boolean) {
  const { mode, chapter, car } = d.config,
    c = chapters[chapter]
  const title = mode === "story" ? c.title : modeOf(d).title
  const text =
    mode === "story"
      ? c.opening
      : mode === "rampage"
        ? "全车加速，车身不会坏。撞得越连贯，分越高。侧面蹭上去也算。"
        : mode === "daily"
          ? `${day(d.config.day)}的三公里。所有人同一条路、同一辆${cars[0].name}，开得快、撞得少，分更高。`
          : "没有终点，出口随便拐。车辆完好度掉光之前，都算这一趟。"
  const goal = mode === "story" ? `<p class="goal">${icon("check")}${c.goal}</p>` : ""
  const sky =
    mode === "normal" || mode === "rampage"
      ? seg("天气", "weather", weatherLabels, prefs.weather) +
        seg("时间", "clock", clockLabels, prefs.clock)
      : ""
  const special =
    car.kind === "moto"
      ? [
          ["J", "翘头"],
          ["K", "翘尾"],
          ["L", "出腿"],
        ]
      : car.fly
        ? [["F", "飞行"]]
        : mode === "story" && chapter === 3
          ? [["G", "放飞无人机"]]
          : []
  const how = touch
    ? `<p class="how">${prefs.wheel ? "拖动方向盘转向" : "按住 ◀ ▶ 转向"}，右边是刹车和油门，挡把可以上下拨。</p>`
    : `<div class="keys">${[...keys, ...special].map(([k, t]) => `<span><kbd>${k}</kbd>${t}</span>`).join("")}</div>`
  return `<section class="sheet ready" aria-label="准备出发"><header><button type="button" class="chip" data-action="leave-ready" aria-label="返回">${icon("back")}</button><h2>${title}</h2><em>${car.name}</em></header><div class="body"><p>${text}</p>${goal}${sky}${how}</div><footer>${primary("launch", "出发")}</footer></section>`
}

export function pause(d: Drive, online: boolean) {
  const tour = d.config.mode === "normal" || d.config.mode === "rampage"
  return `<section class="sheet pause" aria-label="${online ? "联机菜单" : "已暂停"}"><header><h2>${online ? "比赛没有暂停" : "停一会儿"}</h2><em>${km(d.trip)} km</em></header><div class="body">
    ${online ? `<p>其他人还在开，您的车正在滑行。</p>` : ""}
    ${primary("resume", "继续驾驶")}
    <div class="grid">${plain("reset-go", "车辆复位")}${plain("settings", "游戏设置")}${online ? plain("net-leave", "退出房间") : plain("restart", "重新开始")}${online ? "" : tour ? plain("park", "结束旅程", d.trip < 1 ? "disabled" : "") : plain("home", "返回首页")}</div>
    ${tour && !online ? plain("home", "放弃这趟，返回首页") : ""}</div></section>`
}

export function result(d: Drive, a: Award, canSubmit: boolean) {
  const { mode, chapter } = d.config,
    c = chapters[chapter],
    ok = achieved(d)
  const title =
    mode === "story"
      ? ok
        ? c.title + " · 完成"
        : "差一点"
      : d.result === "wreck"
        ? "车开坏了"
        : mode === "daily"
          ? "今日一程，跑完了"
          : "靠边停好了"
  const text =
    mode === "story"
      ? ok
        ? c.ending
        : d.mission?.fail || (d.result === "timeout" ? "时间到了，下次再快一点。" : "这一趟没能走完。")
      : d.result === "wreck"
        ? "保险杠留在了路上，里程还是您的。"
        : mode === "rampage"
          ? "后视镜里一片狼藉。"
          : "发动机还热着，随时可以再出发。"
  const stat = (label: string, value: string) => `<div><small>${label}</small><b>${value}</b></div>`
  const stats =
    mode === "rampage"
      ? [
          stat("里程", km(d.trip) + " km"),
          stat("撞飞", whole(d.smashes)),
          stat("最长连撞", "×" + d.bestCombo),
        ]
      : mode === "story"
        ? [
            stat("用时", clockText(d.elapsed)),
            stat("里程", km(d.trip) + " km"),
            stat("得分", whole(d.score)),
          ]
        : [
            stat("用时", clockText(d.elapsed)),
            stat("贴身超车", whole(d.closeCalls)),
            stat("腾空", whole(d.jumps)),
          ]
  const big = mode === "normal" ? `${km(d.trip)}<small>km</small>` : `${whole(a.score)}<small>分</small>`
  const next = mode === "story" && ok && chapter < chapters.length - 1
  return `<section class="sheet result ${ok ? "" : "failed"}" aria-label="结算"><header><h2>${title}</h2>${a.best ? `<em class="stamp">新纪录</em>` : ""}</header><div class="body">
    <p>${text}</p>
    ${ok || mode !== "story" ? `<div class="big">${big}</div>` : ""}
    <div class="stats">${stats.join("")}</div>
    ${a.unlock.length ? `<p class="goal">${icon("check")}解锁新车：${a.unlock.join("、")}</p>` : ""}
    </div><footer>${next ? primary("next", "下一篇：" + chapters[chapter + 1].title) : primary("restart", ok ? "再来一趟" : "再试一次")}
    <div class="grid">${next ? plain("restart", "再来一趟") : ""}${ok && canSubmit ? `<button type="button" class="plain" data-action="submit"><span id="upload">上传成绩</span></button>` : plain("rank", "排行榜")}${plain(mode === "story" ? "story" : "home", mode === "story" ? "选择篇章" : "返回首页")}</div></footer></section>`
}

export function ranking(profile: Profile, board: number) {
  const best = profile.bestFor(board)
  const unit = board === 1 || board === 5
  return sheet(
    "rank",
    "排行榜",
    "home",
    `<div class="tabs">${boards.map((b, i) => `<button type="button" data-action="board-${i + 1}" aria-pressed="${board === i + 1}">${b}</button>`).join("")}</div>
    <div class="mine"><small>${board === 4 ? day(dayKey()) + "最佳" : "我的最佳"}</small><b>${best ? (unit ? km(best) + " km" : whole(best)) : "还没有成绩"}</b></div>
    <div class="ranks" id="ranks" aria-live="polite">正在读取…</div>`,
    board === 5 ? plain("submit-total", "上传总里程") + plain("refresh", "刷新") : plain("refresh", "刷新"),
  )
}
export const rankValue = (board: number, n: number) =>
  board === 1 || board === 5 ? km(n) + " km" : whole(n)
