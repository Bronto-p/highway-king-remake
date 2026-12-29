import { cars, finishes, modes, chapters, dayKey, eventFor, type Mode } from "../game/events"
import type { Drive } from "../game/drive"
import type { Profile, Progress, Award } from "../game/profile"
import type { ToyBridge } from "../platform/toy"
import { icon, iconButton } from "./icons"
import { primary, meter, dialog, option, timeLabel } from "./screens"

const km = (metres: number) =>
  metres < 1000 ? metres + " 米" : (metres / 1000).toFixed(metres % 100 === 0 ? 1 : 2) + " 公里"
const num = (n: number) => String(n).padStart(2, "0")
export function lobby(d: Drive) {
  const event = eventFor(d),
    story = event.id === "story",
    fixed = story || event.id === "daily"
  const location = story ? chapters[d.config.chapter].title : event.title
  return `<div class="home shade">
    <header>
      <div class="brand"><div class="sub"><b></b>TIDAL HIGHWAY</div><h1>潮汐公路</h1></div>
      <nav>${fixed ? "" : iconButton("weather", d.config.rain ? "rain" : "sun", d.config.rain ? "切换晴天" : "切换雨天")}${iconButton("rank", "trophy", "排行榜")}${iconButton("settings", "settings", "设置")}</nav>
    </header>
    <div class="home-bottom">
      <button class="event" data-action="events" aria-label="切换模式，当前${event.title}">
        <div class="eyebrow">${icon("flag")} ${story ? "委托 " + num(d.config.chapter + 1) : event.tag}<span>切换 ${icon("swap")}</span></div>
        <h2>${location}</h2><p>${event.id === "cruise" ? "无限里程" : "1.6 公里"} <i></i> ${d.config.rain ? "阵雨" : "晴朗"} <i></i> ${d.config.car.name}</p>
      </button>
      <div class="launch"><button class="garage-link" data-action="garage" aria-label="车库">${icon("car")}<span>车库</span></button>${primary("start", "出 发")}</div>
    </div>
  </div>`
}
export function choices(mode: Mode) {
  return dialog(
    "选择模式",
    `<div class="mode-list">${modes
      .map(
        (m, i) => `
    <button data-action="mode-${m.id}" class="mode-row ${mode === m.id ? "selected" : ""}" aria-pressed="${mode === m.id}"><b>${num(i + 1)}</b><span><strong>${m.title}</strong><small>${m.desc}</small></span>${icon("right")}</button>`,
      )
      .join(
        "",
      )}<button data-action="network" class="mode-row"><b>06</b><span><strong>联机竞速</strong><small>好友房与随机匹配，2–3 人同场。</small></span>${icon("right")}</button></div>`,
    "home",
  )
}
export function storyList(progress: Progress) {
  return dialog(
    "港口来电",
    `<div class="mode-list">${chapters
      .map((c, i) => {
        const open = i === 0 || !!(progress.story & (1 << (i - 1))),
          won = progress.story & (1 << i)
        return `<button data-action="chapter-${i}" class="mode-row" ${open ? "" : "disabled"}><b>${num(i + 1)}</b><span><strong>${c.title}</strong><small>${open ? c.objective : "完成上一章解锁"}</small></span>${won ? icon("check") : open ? icon("right") : ""}</button>`
      })
      .join("")}</div><button class="subtle" data-action="events">返回模式</button>`,
    "events",
  )
}
export function brief(d: Drive) {
  const { mode, chapter } = d.config
  const story = chapters[chapter]
  const title = mode === "story" ? story.title : eventFor(d).title
  const info =
    mode === "story"
      ? story.opening
      : mode === "surge"
        ? "按住闪电按钮加速。加速状态下撞开车流能补充能量，还能得到额外分数。注意避开护栏。"
        : "今日赛道使用统一的逐浪 GT。天气和车流每天零点按北京时间更新。"
  const task = mode === "story" ? story.objective : eventFor(d).desc
  return dialog(
    title,
    `<div class="dispatch"><span class="eyebrow">${mode === "story" ? "电台来电 / " + num(chapter + 1) : mode === "daily" ? String(dayKey()) : "限时挑战"}</span>
    <p>${info}</p><strong>${icon("flag")}${task}</strong></div>
    <p class="details">${d.config.car.name}　·　${d.config.rain ? "阵雨" : "晴朗"}　·　1.6 公里</p>${primary("launch", "开始驾驶")}`,
    mode === "story" ? "chapters" : "home",
  )
}

export function garage(p: Progress, index: number, tone: number) {
  const car = cars[index],
    ready = p.metres >= car.requirement
  const reward = ready ? "选用车辆" : "还需 " + km(car.requirement - p.metres)
  const dot = (n: number) => finishes[n].color || car.color
  const paint = finishes
    .map(
      (t, i) =>
        `<button data-action="paint-${i}" class="paint ${i === tone ? "chosen" : ""}" aria-label="${t.name}${p.metres < t.requirement ? "，行驶" + km(t.requirement) + "解锁" : ""}" aria-pressed="${i === tone}" style="--swatch:#${dot(i).toString(16).padStart(6, "0")}"><i>${p.metres < t.requirement ? "◇" : ""}</i></button>`,
    )
    .join("")
  return `<div class="showroom shade">
    <header><button class="garage-back" data-action="home">${icon("left")} 车库</button><p class="mileage">累计里程 <b>${km(p.metres)}</b></p></header>
    <div class="arrows">${iconButton("car-prev", "left", "上一辆")}${iconButton("car-next", "right", "下一辆")}</div>
    <div class="garage-bottom">
      <div class="spec"><div class="eyebrow">${num(index + 1)} / 04　${ready ? "已解锁" : "里程解锁"}</div><h2>${car.name}</h2><p>${car.spec}</p>
        <div class="car-data"><b>${Math.round(car.top * 3.6)} <small>km/h</small></b><span>抓地 ${Math.round(car.grip * 100)}</span><span>护甲 ${Math.round(car.armor * 100)}</span></div>
      </div><div class="apply"><div class="paints">${paint}</div>${ready ? primary("equip", reward) : `<button class="primary" disabled>${reward}</button>`}</div>
    </div>
  </div>`
}
export function syncLabel(profile: Profile, bridge: ToyBridge) {
  if (bridge.status === "readonly") return "平台只读 · 本机保存"
  if (bridge.status === "synced") return "已同步到云端"
  if (bridge.status === "syncing") return "正在同步"
  if (bridge.status === "pending") return bridge.preview ? "预览读取未确认 · 重试" : "云端未确认 · 重试"
  return profile.localAvailable ? "保存在本机" : "本次会话有效"
}
export function platformOptions(profile: Profile, bridge: ToyBridge) {
  const state = bridge.container
  const lines = [
    [
      "运行环境",
      state ? "B 站 App" : bridge.preview ? "B 站预览" : window.top === window ? "浏览器" : "内嵌网页",
    ],
    ["Toy SDK", window.toy ? "已加载" : "暂未加载"],
    [
      "云存档读取",
      bridge.cloudStatus ||
        (bridge.cloudRead ? "已读取" : bridge.status === "pending" ? "未确认" : "本机模式"),
    ],
    ["平台排行榜", bridge.rankStatus || (bridge.rankRead ? "已读取" : bridge.canRank ? "可用" : "未连接")],
    ["窗口", innerWidth + " × " + innerHeight + " px"],
    [
      "安全区",
      state
        ? [state.safeArea.top, state.safeArea.right, state.safeArea.bottom, state.safeArea.left]
            .map((n) => Number(n) || 0)
            .join(" / ") + " px"
        : "跟随浏览器",
    ],
  ]
  return `<div id="platform">${bridge.canRotate ? option("orientation", "容器方向", state?.orientation === "landscape" ? "横屏" : "竖屏") : ""}
    <button class="option sync" data-action="sync" ${bridge.status === "pending" ? "" : "disabled"}><span>进度存档</span><strong id="sync-label">${syncLabel(profile, bridge)}</strong></button>
    <dl class="platform-status">${lines.map(([title, content]) => `<dt>${title}</dt><dd>${content}</dd>`).join("")}</dl></div>`
}
export function ranking(profile: Profile, board: number) {
  const tabs = modes
    .map(
      (m, i) =>
        `<button data-action="board-${m.board}" aria-pressed="${board === m.board}">${["冲线", "暴走", "剧情", "每日", "漫游"][i]}</button>`,
    )
    .join("")
  return dialog(
    "排行榜",
    `<div class="rank-tabs">${tabs}</div>
    <p class="best">我的${board === 4 ? "今日" : "本机"}最佳 <b>${meter(profile.bestFor(board))}</b></p>
    <div id="ranks" aria-live="polite">正在读取榜单…</div>
    <button class="subtle" data-action="refresh">刷新榜单</button>`,
    "home",
  )
}
export function result(d: Drive, award: Award, canSubmit: boolean) {
  const ok = award.ok
  const { mode, chapter } = d.config
  const story = mode === "story"
  const title =
    d.result === "timeout"
      ? "时间到"
      : d.result === "wreck"
        ? "车辆受损"
        : !ok
          ? "未达成目标"
          : mode === "cruise"
            ? "旅程结束"
            : story
              ? "委托完成"
              : "抵达终点"
  const text = story
    ? ok
      ? chapters[chapter].ending
      : chapters[chapter].objective
    : mode === "surge"
      ? "撞飞 " + d.smashes + " 辆 · 目标 2 辆"
      : ""
  const more = story && ok && chapter < chapters.length - 1
  return dialog(
    title,
    `
    <div class="score"><b>${meter(award.score)}</b> 分 ${award.best ? "<span>新纪录</span>" : ""}</div>
    ${text ? `<p class="recap">${text}</p>` : ""}
    <div class="results"><div>用时<b>${timeLabel(d.elapsed)}</b></div><div>里程<b>${meter(d.s)} m</b></div><div>极速<b>${Math.round(d.maxSpeed * 3.6)} km/h</b></div><div>超车<b>${d.passes} 次</b></div><div>腾空<b>${d.jumps} 次</b></div><div>碰撞<b>${d.impacts} 次</b></div></div>
    ${award.unlock.length ? `<div class="unlock">${icon("car")} 解锁 ${award.unlock.join("、")}</div>` : ""}
    ${ok && canSubmit ? `<button class="option" data-action="submit"><span>本局成绩</span><strong id="upload">同步至排行榜 ${icon("trophy")}</strong></button>` : ""}
    ${primary(more ? "next" : "restart", more ? "下一章" : "再来一局")}<button class="subtle" data-action="home">返回首页</button>`,
    "home",
  )
}
