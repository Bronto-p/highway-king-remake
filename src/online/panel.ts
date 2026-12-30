import { cars } from "../game/cars"
import { plain, primary, seg, sheet, slider, toggle } from "../ui/menus"
import { clockText, km, whole } from "../ui/hud"
import type { RaceLink } from "./client"
import { clockNames, flowNames, standings, weatherNames, type Rules } from "./protocol"

export type Pane = "index" | "create" | "join"
export const limits = [60, 80, 100, 120, 160, 200, 300, 500]
export const describe = (r: Rules) =>
  [
    r.race ? "竞速 3 公里" : "结伴兜风 8 分钟",
    r.smash ? "狂暴" : "正常",
    r.car < 0 ? "自选车辆" : cars[r.car].name,
    "车流" + flowNames[r.flow],
    "限速 " + r.cap,
    weatherNames[r.weather],
    clockNames[r.clock],
  ].join(" · ")
export function onlinePanel(link: RaceLink, mode: Pane, rules: Rules) {
  if (!link.endpoint)
    return sheet(
      "online",
      "联机模式",
      "home",
      `<p>这个版本还没有接上联机服务器，暂时开不了房间。</p><p>单人的四种模式、车库和每日一程都能照常玩。</p>`,
      primary("mode-normal", "先自己开一趟"),
    )
  if (link.reconnecting || link.pending)
    return sheet(
      "online",
      link.reconnecting ? "正在重新连接" : "正在连接",
      "net-leave",
      `<div class="waiting"></div><p>${link.reconnecting ? "您的位置还留着，比赛继续计时。" : "正在联系房间服务器…"}</p>`,
      plain("net-leave", "取消"),
    )
  const state = link.state
  if (!state) {
    if (mode === "create")
      return sheet(
        "online",
        "创建房间",
        "online",
        `${seg("玩法", "net-race", ["结伴兜风", "竞速 3 公里"], Number(rules.race))}
        ${seg("碰撞", "net-smash", ["正常", "狂暴"], Number(rules.smash))}
        ${seg("车辆", "net-car", ["自选", ...cars.slice(0, 4).map((c) => c.name)], rules.car + 1)}
        ${seg("车流", "net-flow", flowNames, rules.flow)}
        ${slider("限速", "net-cap", rules.cap, 60, 500, 20, rules.cap + " km/h")}
        ${slider("坡道车间隔", "net-ramps", rules.ramps, 200, 2000, 100, rules.ramps + " m")}
        ${seg("天气", "net-weather", weatherNames, rules.weather)}
        ${seg("时间", "net-clock", clockNames, rules.clock)}
        ${toggle("公开房间", "net-public", rules.open, "随机匹配的人也能进来")}`,
        primary("net-open", "创建房间"),
      )
    if (mode === "join")
      return sheet(
        "online",
        "加入房间",
        "online",
        `<label class="code"><small>六位房间号</small><input id="code" type="text" maxlength="6" inputmode="numeric" autocomplete="off" spellcheck="false" aria-label="六位房间号"></label>`,
        primary("net-enter", "加入"),
      )
    return sheet(
      "online",
      "联机模式",
      "home",
      `<button type="button" class="ticket" data-action="net-match"><i>01</i><span><b>随机匹配</b><small>和正在等的人直接开一局</small></span></button>
      <button type="button" class="ticket" data-action="net-create"><i>02</i><span><b>创建房间</b><small>规则您定，把房间号发给朋友</small></span></button>
      <button type="button" class="ticket" data-action="net-join"><i>03</i><span><b>加入房间</b><small>输入朋友给的六位房间号</small></span></button>`,
    )
  }
  if (state.stage === "results") {
    const { rules: r } = state,
      list = standings(state.players, r)
    const value = (p: (typeof list)[number]) =>
      p.result === "left"
        ? "离开"
        : !r.race
          ? r.smash
            ? whole(p.score) + " 分"
            : km(p.trip) + " km"
          : p.result === "finish"
            ? clockText(p.time)
            : p.result === "wreck"
              ? "撞坏了"
              : "未到终点"
    return sheet(
      "online",
      r.race ? "比赛结果" : "这趟到站了",
      "net-home",
      `<div class="people">${list.map((p, i) => `<div class="${p.slot === link.slot ? "self" : ""}"><i>${i + 1}</i><span><b>${p.slot === link.slot ? "我" : p.slot + " 号车手"}</b><small>${cars[p.car].name}</small></span><em>${value(p)}</em></div>`).join("")}</div>`,
      primary("net-leave", "再开一局") + plain("net-home", "返回首页"),
    )
  }
  const host = link.slot === state.host
  const self = state.players.find((p) => p.slot === link.slot)!
  const all = state.players.length >= 2 && state.players.every((p) => p.ready && p.on)
  const list = state.players
    .map(
      (p) =>
        `<div class="${p.slot === link.slot ? "self" : ""}"><i>${p.slot}</i><span><b>${p.slot === link.slot ? "我" : p.slot + " 号车手"}${p.slot === state.host && !state.quick ? " · 房主" : ""}</b><small>${cars[p.car].name}</small></span><em>${!p.on ? "重连中" : p.ready ? "已准备" : "未准备"}</em></div>`,
    )
    .join("")
  const empty = `<div class="empty"><i></i><span><b>空位</b><small>等人上车</small></span></div>`.repeat(
    (state.quick ? 2 : 3) - state.players.length,
  )
  return sheet(
    "online",
    state.quick ? "正在匹配" : "房间",
    "net-leave",
    `${state.quick ? `<div class="waiting"></div>` : `<div class="invite"><small>房间号</small><b id="room">${state.code}</b><button type="button" class="plain" data-action="net-copy">复制</button></div>`}
    <div class="people">${list}${empty}</div><p class="note">${describe(state.rules)}</p>`,
    state.quick
      ? plain("net-leave", "取消匹配")
      : host
        ? primary(
            "net-go",
            all ? "发车" : state.players.length < 2 ? "等朋友进来" : "等大家准备",
            all ? "" : "disabled",
          )
        : primary("net-ready", self.ready ? "取消准备" : "准备"),
  )
}
