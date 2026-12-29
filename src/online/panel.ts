import { cars } from "../game/events"
import { icon } from "../ui/icons"
import { dialog, option, primary, timeLabel } from "../ui/screens"
import type { RaceLink } from "./client"
import { flowNames, standings, type Rules } from "./protocol"

export type Pane = "index" | "create" | "join"
export function onlinePanel(link: RaceLink, mode: Pane, rules: Rules) {
  if (!link.endpoint)
    return dialog(
      "联机竞速",
      `<p class="notice">此版本未连接联机服务器。单人赛事、车库和每日挑战可以照常游玩。</p>${primary("home", "返回首页")}`,
      "home",
    )
  if (link.reconnecting || link.pending)
    return dialog(
      link.reconnecting ? "重新连接中" : "正在连接",
      `<p class="notice">${link.reconnecting ? "正在恢复你的车位。比赛继续计时。" : "正在联系房间服务器…"}</p><button class="subtle" data-action="net-leave">取消连接</button>`,
      "net-leave",
    )
  const state = link.state
  if (!state) {
    if (mode === "create")
      return dialog(
        "创建好友房",
        `<div class="options">${option("net-weather", "天气", rules.rain ? "阵雨" : "晴天")}${option("net-flow", "道路车流", flowNames[rules.flow])}</div><p class="notice">两人即可发车，最多三人。把六位房间号告诉好友，等他们准备好再开始。</p>${primary("net-open", "创建房间")}`,
        "network",
      )
    if (mode === "join")
      return dialog(
        "加入好友房",
        `<label class="room-code">房间号<input id="code" type="text" maxlength="6" inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="六位房间号"/></label>${primary("net-enter", "加入房间")}`,
        "network",
      )
    return dialog(
      "联机竞速",
      `<p class="notice">同场比拼 1.6 公里。各车动力统一，车流同步，对手之间可穿行。比赛中返回菜单不会暂停计时。</p>
      ${primary("net-match", "随机匹配")}<div class="pair online-pair"><button data-action="net-create">创建好友房</button><button data-action="net-join">加入好友房</button></div>`,
      "home",
    )
  }
  if (state.stage === "results") {
    const list = standings(state.players)
    return dialog(
      "比赛结果",
      `<div class="standings">${list
        .map(
          (
            p,
            i,
          ) => `<div class="entrant ${p.slot === link.slot ? "self" : ""}"><b>${p.result === "finish" ? "#" + (i + 1) : "–"}</b>
      <div>${p.slot} 号车${p.slot === link.slot ? " · 我" : ""}<small>${cars[p.car].name}</small></div>
      <strong>${p.result === "finish" ? timeLabel(p.time) : p.result === "wreck" ? "车辆受损" : p.result === "left" ? "退出" : "超时"}</strong></div>`,
        )
        .join("")}</div>
      <p class="notice">由房间服务器计时 · ${state.rules.rain ? "阵雨" : "晴天"} · ${flowNames[state.rules.flow]}</p>
      ${primary("net-leave", "返回联机大厅")}<button class="subtle" data-action="net-home">返回首页</button>`,
      "net-home",
    )
  }
  const host = link.slot === state.host
  const self = state.players.find((p) => p.slot === link.slot)!
  const ready = state.players.length >= 2 && state.players.every((p) => p.ready && p.on)
  const prompt = state.players.length < 2 ? "等待好友加入" : "等车手准备"
  const list = state.players
    .map(
      (p) =>
        `<div class="entrant ${p.slot === link.slot ? "self" : ""}"><b>0${p.slot}</b><div>${p.slot === link.slot ? "我" : "车手 " + p.slot}${p.slot === state.host && !state.quick ? " · 房主" : ""}<small>${cars[p.car].name}</small></div><strong>${!p.on ? "重连中" : p.ready ? "已准备" : "准备中"}</strong></div>`,
    )
    .join("")
  return dialog(
    state.quick ? "随机匹配中" : "好友房",
    `
    ${state.quick ? `<div class="queue">${icon("flag")} 正在寻找另一位车手…</div>` : `<div class="invite">房间号 <b id="room">${state.code}</b></div>`}
    <div class="standings">${list}</div><p class="notice">${state.players.length}/${state.quick ? 2 : 3} 人 · ${state.rules.rain ? "阵雨" : "晴天"} · ${flowNames[state.rules.flow]}</p>
    ${state.quick ? "" : host ? (ready ? primary("net-go", "发车") : `<button class="primary" disabled>${prompt}</button>`) : primary("net-ready", self.ready ? "取消准备" : "准备")}
    <button class="subtle" data-action="net-leave">${state.quick ? "取消匹配" : "退出房间"}</button>`,
    "net-leave",
  )
}
export const onlinePause = () =>
  dialog(
    "比赛仍在继续",
    `
  <p class="notice">你的车辆正在滑行。可以立即返回驾驶，或退出本局。</p>
  ${primary("resume", "返回赛道")}<button class="subtle" data-action="net-leave">退出比赛</button>`,
    "resume",
  )
