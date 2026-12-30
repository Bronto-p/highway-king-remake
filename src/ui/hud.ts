import type { Drive } from "../game/drive"
import type { Prefs } from "../game/profile"
import { bars, icon, pedal, wheel, type Icon } from "./icons"

const key = (k: string) => `<kbd>${k}</kbd>`
const tap = (action: string, name: Icon, label: string, k = "", extra = "") =>
  `<button type="button" class="chip ${extra}" data-action="${action}" aria-label="${label}" title="${label}">${icon(name)}${k && key(k)}</button>`
export const clockText = (s: number) => {
  const t = Math.max(0, Math.ceil(s))
  return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0")
}
export const km = (m: number) => (m / 1000).toFixed(2)
export const whole = (n: number) => Math.round(n).toLocaleString("en-US")

export function hud(prefs: Prefs, d: Drive, online: boolean) {
  const { car, mode } = d.config,
    moto = car.kind === "moto",
    drone = mode === "story" && !!d.mission?.drone
  const steering = prefs.wheel
    ? `<div class="wheel" data-control="wheel" role="slider" aria-label="方向盘" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0"><i>${moto ? bars : wheel}</i>${key("A  D")}</div>`
    : `<div class="arrows"><button type="button" data-control="left" aria-label="左转">${icon("left")}${key("A")}</button><button type="button" data-control="right" aria-label="右转">${icon("right")}${key("D")}</button></div>`
  const special = [
    car.fly
      ? `<button type="button" class="act tall" data-control="fly"><b>${icon("fly")}飞行</b><u><i id="energy"></i></u>${key("F")}</button>`
      : "",
    moto
      ? `<button type="button" class="act" data-control="front"><b>${icon("front")}翘头</b>${key("J")}</button><button type="button" class="act" data-control="rear"><b>${icon("rear")}翘尾</b>${key("K")}</button>`
      : "",
    moto
      ? `<button type="button" class="act hot" data-action="kick"><b>${icon("kick")}出腿</b>${key("L")}</button>`
      : "",
    drone
      ? `<button type="button" class="act hot" id="drone" data-action="drone"><b>${icon("drone")}无人机</b>${key("G")}</button>`
      : "",
  ].join("")
  return `<section class="hud ${prefs.lefty ? "lefty" : ""} ${prefs.tips ? "" : "quiet"} ${prefs.cabin ? "cabin" : ""}" aria-label="驾驶中">
    <div class="top">
      <div class="info"><b id="place"></b><div class="dist"><strong id="far">0.00</strong><small id="unit">km</small></div><div class="gauge" id="gauge"><span id="gauge-label"></span><em id="gauge-value"></em><u><i id="gauge-bar"></i></u></div></div>
      <div class="mirror" id="mirror" aria-hidden="true"></div>
    </div>
    <button type="button" class="chip pause" data-action="pause" aria-label="暂停">${icon("pause")}${key("P")}</button>
    <div class="tools">
      ${tap("camera", "camera", "切换视角", "C")}
      ${tap("emotes", "face", "表情")}
      ${tap("drawer", "more", "更多")}
    </div>
    <div class="tray" id="emotes" hidden></div>
    <div class="drawer" id="drawer" hidden>
      <div class="extra">${tap("flash", "flash", "双闪提醒")}${tap("hazard", "hazard", "警示灯")}${tap("beam", "beam", "远光灯")}</div>
      <button type="button" data-action="reset">${icon("reset")}车辆复位</button>
      ${online ? "" : `<button type="button" data-action="layout">${icon("layout")}按键布局</button>`}
      <button type="button" data-action="tips">${icon("key")}<span>${prefs.tips ? "隐藏" : "显示"}按键提示</span></button>
    </div>
    <div class="part lights" data-part="lights">
      ${tap("flash", "flash", "闪灯", "1")}${tap("hazard", "hazard", "警示灯", "2")}${tap("beam", "beam", "远光灯", "V")}
      ${tap("horn", "horn", "喇叭", "空格", "horn")}
    </div>
    <div class="part signals" data-part="signals">${tap("signal-left", "left", "左转向灯", "Q")}${tap("signal-right", "right", "右转向灯", "E")}</div>
    <div class="part steer" data-part="steer">${steering}</div>
    <div class="cabin-wheel" data-control="wheel" aria-hidden="true"></div>
    <div class="part acts" data-part="acts"><button type="button" class="act" data-action="uturn" id="uturn"><b>${icon("uturn")}180°掉头</b>${key("Shift")}</button><button type="button" class="act" data-action="spin" id="spin"><b>${icon("spin")}360°转圈</b>${key("R")}</button></div>
    <div class="speed" aria-live="off"><i id="blink-left">${icon("left")}</i><div><strong id="speed">0</strong><small><b id="gear">D</b> · km/h</small></div><i id="blink-right">${icon("right")}</i></div>
    ${special ? `<div class="part special" data-part="special">${special}</div>` : ""}
    <div class="part shifter" data-part="shifter"><div class="shift" data-control="shift" role="group" aria-label="挡位">${["P", "R", "N", "D"].map((g) => `<span data-gear="${g}">${g}</span>`).join("")}<i id="knob"></i></div>${key("Z X")}</div>
    <div class="part pedals" data-part="pedals">
      <button type="button" class="pedal brake" data-control="brake" aria-label="刹车">${pedal(false)}<span>刹车</span>${key("S")}</button>
      <button type="button" class="pedal gas" data-control="gas" aria-label="油门">${pedal(true)}<span>油门</span>${key("W")}</button>
    </div>
    <output class="line" id="line"></output>
    <output class="flashline" id="message"></output>
    <output class="count" id="count"></output>
    <span id="fps" hidden></span>
  </section>`
}
