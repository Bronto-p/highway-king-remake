import type { Drive } from "../game/drive"
import { icon, iconButton, wheel } from "./icons"

export interface Prefs {
  wheel: boolean
  cabin: boolean
  audio: boolean
  auto: boolean
}
export const timeLabel = (s: number) => Math.floor(s / 60) + ":" + (s % 60).toFixed(2).padStart(5, "0")
export const meter = (n: number) => Math.floor(n).toLocaleString("zh-CN")
export const primary = (id: string, label: string) =>
  `<button data-action="${id}" class="primary"><span>${label}</span>${icon("next")}</button>`
export const option = (id: string, label: string, value: string) =>
  `<button class="option" data-action="${id}"><span>${label}</span><strong>${value} ${icon("swap")}</strong></button>`
export function home(d: Drive, prefs: Prefs) {
  return `<div class="home shade">
    <header>
      <div class="brand"><div class="sub"><b></b>TIDAL HIGHWAY</div><h1>潮汐公路</h1></div>
      <nav>${iconButton("weather", d.config.rain ? "rain" : "sun", d.config.rain ? "切换晴天" : "切换雨天")}${iconButton("audio", prefs.audio ? "sound" : "mute", prefs.audio ? "静音" : "开启声音")}${iconButton("settings", "settings", "设置")}</nav>
    </header>
    <div class="home-bottom">
      <div class="event"><div class="eyebrow">${icon("flag")} 高架冲线</div><h2>海湾快线</h2><p>1.60 公里 <i></i> ${d.config.rain ? "阵雨" : "晴朗"} <i></i> ${d.config.car.name}</p></div>
      ${primary("start", "出 发")}
    </div>
  </div>`
}
export function hud(prefs: Prefs) {
  return `<div class="race">
    <header>
      <div class="route"><div class="way"><b id="section">朝汐湾</b><small id="distance">1,600 m</small></div><div class="progress"><div id="progress"></div></div><time id="timer">0:00.00</time></div>
      <nav>${iconButton("camera", "camera", "切换视角")}${iconButton("pause", "pause", "暂停")}</nav>
    </header>
    <div id="message" role="status"></div>
    <div id="hint"><strong>踩下油门出发</strong><p>转向避车 · 驶上箭头跳台</p><p class="keys">W / S 加减速　A / D 转向　Shift 加速　C 视角　P 暂停</p></div>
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
export function settings(p: Prefs, rain: boolean) {
  return dialog(
    "驾驶设置",
    `<div class="options">
    ${option("wheel", "转向方式", p.wheel ? "方向盘" : "左右按键")}
    ${option("camera", "驾驶视角", p.cabin ? "第一人称" : "第三人称")}
    ${option("weather", "天气", rain ? "阵雨" : "晴天")}
    ${option("audio", "音效", p.audio ? "开启" : "关闭")}
    ${option("quality", "画质", p.auto ? "自适应" : "高清")}
    </div><p class="notes">方向盘可左右拖动，松开回正。油门与转向支持多指同时操作。键盘用 WASD 或方向键，Shift 加速，空格鸣笛，C 切视角，P 暂停。</p>`,
  )
}
export function pause(d: Drive) {
  return dialog(
    "已暂停",
    `<p class="details">剩余 ${meter(d.config.distance - d.s)} 米　·　${timeLabel(d.elapsed)}</p>
    ${primary("resume", "继续驾驶")}
    <div class="options">${option("settings", "驾驶设置", "调整")}</div>
    <div class="pair"><button data-action="restart">${icon("restart")} 重新开始</button><button data-action="home">${icon("home")} 返回首页</button></div>`,
    "resume",
  )
}
export function summary(d: Drive) {
  return dialog(
    d.result === "finish" ? "抵达终点" : "车辆受损",
    `<div class="score"><b>${meter(d.score)}</b> 分</div>
    <div class="results"><div>用时<b>${timeLabel(d.elapsed)}</b></div><div>里程<b>${meter(d.s)} m</b></div><div>极速<b>${Math.round(d.maxSpeed * 3.6)} km/h</b></div><div>超车<b>${d.passes} 次</b></div><div>腾空<b>${d.jumps} 次</b></div><div>碰撞<b>${d.impacts} 次</b></div></div>
    ${primary("restart", "再来一局")}<button class="subtle" data-action="home">返回首页</button>`,
    "home",
  )
}
