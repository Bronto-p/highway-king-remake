import type { Drive } from "../game/drive"
import { icon, iconButton, wheel } from "./icons"

import { objective } from "../game/events"
import type { Prefs } from "../game/profile"
export const timeLabel = (s: number) => {
  const ticks = Math.max(0, Math.floor(s * 100))
  return Math.floor(ticks / 6000) + ":" + ((ticks % 6000) / 100).toFixed(2).padStart(5, "0")
}
export const meter = (n: number) => Math.floor(n).toLocaleString("zh-CN")
export const primary = (id: string, label: string) =>
  `<button data-action="${id}" class="primary"><span>${label}</span>${icon("next")}</button>`
export const option = (id: string, label: string, value: string) =>
  `<button class="option" data-action="${id}"><span>${label}</span><strong>${value} ${icon("swap")}</strong></button>`
export function hud(prefs: Prefs, d: Drive) {
  return `<div class="race">
    <header>
      <div class="route"><div class="way"><b id="section">朝汐湾</b><small id="distance">1,600 m</small></div><div class="progress"><div id="progress"></div></div><div class="race-time"><time id="timer">0:00.00</time><small id="goal"></small></div></div>
      <nav>${iconButton("camera", "camera", "切换视角")}${d.config.mode === "online" ? iconButton("pause", "close", "比赛菜单") : iconButton("pause", "pause", "暂停")}</nav>
    </header>
    <div id="message" role="status"></div><div id="radio" hidden></div><div id="net-state"></div>
    <div id="hint"><strong>踩下油门出发</strong><p>${objective(d)}</p><p class="keys">W / S 加减速　A / D 转向　Shift 加速　C 视角　P 暂停</p></div>
    <div class="controls">
      <div class="steering">${
        prefs.wheel
          ? `<button data-control="wheel" aria-label="方向盘，横向拖动转向">${wheel}</button>`
          : `<button data-control="left" aria-label="向左">${icon("left")}</button><button data-control="right" aria-label="向右">${icon("right")}</button>`
      }</div>
      <div class="instrument">
        <div class="tach"><b id="speed">0</b><small>km/h</small></div>
        <div class="fuel"><span id="energy"></span></div>
        <div class="health">${icon("car")} <span id="condition">100%</span></div>
      </div>
      <div class="pedals">
        <button data-control="boost" aria-label="氮气加速">${icon("bolt")} <span>加速</span></button>
        <button data-control="brake" aria-label="刹车"><b></b>刹车</button>
        <button data-control="gas" aria-label="油门"><b></b>油门</button>
      </div>
    </div>
  </div>`
}
export function dialog(title: string, content: string, back = "back") {
  return `<div class="scrim"><section role="dialog" aria-label="${title}" aria-modal="true"><div class="title"><h2>${title}</h2>${iconButton(back, "close", "关闭")}</div>${content}</section></div>`
}
export function settings(p: Prefs, rain: boolean, customWeather: boolean, extra: string) {
  return dialog(
    "驾驶设置",
    `<div class="options">
    ${option("wheel", "转向方式", p.wheel ? "方向盘" : "左右按键")}
    ${option("camera", "驾驶视角", p.cabin ? "第一人称" : "第三人称")}
    ${customWeather ? option("weather", "天气", rain ? "阵雨" : "晴天") : ""}
    ${option("audio", "音效", p.audio ? "开启" : "关闭")}
    ${option("quality", "画质", p.auto ? "自适应" : "高清")}
    ${extra}</div><p class="notes">方向盘可左右拖动，松开回正。油门与转向支持多指同时操作。键盘用 WASD 或方向键，Shift 加速，空格鸣笛，C 切视角，P 暂停。</p>`,
  )
}
export function pause(d: Drive) {
  return dialog(
    "已暂停",
    `<p class="details">${d.config.mode === "cruise" ? "行驶 " + meter(d.s) : "剩余 " + meter(d.config.distance - d.s)} 米　·　${timeLabel(d.elapsed)}</p>
    ${primary("resume", "继续驾驶")}
    <div class="options">${option("settings", "驾驶设置", "调整")}
    ${d.config.mode === "cruise" && d.s >= 1 ? option("park", "结束巡航", "结算里程") : ""}</div>
    <div class="pair"><button data-action="restart">${icon("restart")} 重新开始</button><button data-action="home">${icon("home")} 返回首页</button></div>`,
    "resume",
  )
}
