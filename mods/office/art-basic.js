// The Basic style: the simple flat office from before the pixel art, in the theme's colors. It
// draws the same things as art.js and has to keep up with it (same exports, same arguments).
//
// Pure drawing functions. Each takes the theme `t`, the scene geometry `L`
// and plain data, and returns elements. No state, no herdr calls, no handlers except
// where an id is needed for motion or a tooltip.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { pack } from "./pack.js";
import { plateWords } from "./art.js";

export const SKIN = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac", "#d9a066"];
export const HAIR = ["#2b1d14", "#4a3020", "#1c1c1c", "#a0522d", "#c9a227", "#6b4423", "#7a7a7a"];
export const SHIRT_KEYS = ["ansi1", "ansi2", "ansi3", "ansi4", "ansi5", "ansi6", "ansi9", "ansi10", "ansi11", "ansi12", "ansi13", "ansi14"];
export const DESK_ITEMS = ["plant", "mug", "books", "lamp"];

export const palette = (t) => ({
  floor: t.floor ?? t.canvas, paper: t.popover ?? t.surface, ink: t.foreground, gold: "#e5c07b", red: t.blocked, white: t.background,
  board: t.surface, trim: t.hover, cream: t.foreground, grey: t.dim,
});
export const statusColor = (t, s) => t[s] ?? t.dim;
export const WORK_DOTS = true;
export const counter = () => div(); // part of breakroom() in this style

const PANTS = "#3b4252";
const EYES = "#222";
const STEP_MS = 380; // one full walk cycle
const FADE = { duration: 260, easing: "ease-in-out" };
const DOOR = { duration: 320, easing: "ease-out" };
const FOLD = { duration: 420, easing: "ease-in-out" }; // a desk folding up or opening out
const REPACK = { duration: 450, easing: "ease-in-out" }; // desks and chairs sliding to new spots

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// FNV-1a with a murmur-style finish, so similar addresses still spread out.
export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// A worker's colors, stable per agent address.
export function lookOf(t, addr) {
  const h = hash(addr);
  return {
    skin: SKIN[h % SKIN.length],
    hair: HAIR[(h >>> 4) % HAIR.length],
    shirt: t[SHIRT_KEYS[(h >>> 8) % SHIRT_KEYS.length]] ?? t.accent,
  };
}

// ---------------------------------------------------------------- floor

export function floor(t, L) {
  const plank = Math.max(10, Math.round(14 * L.s0));
  const lines = [];
  for (let y = L.floorTop + plank; y < L.brTop - 2; y += plank) lines.push(y);
  const rugX = L.x0 - 6, rugW = L.cols * L.cellW + 12, deskRows = L.rows - L.leadRows;
  return div().absolute().left(0).top(0).w(L.W).h(L.sceneH)
    .children(lines.map((y, i) => div().absolute().left(L.laneW).top(y).w(L.W - L.laneW).h(1).bg(t.border).opacity(i % 2 ? 0.25 : 0.4)))
    // Rug under the desk grid.
    .child(div().id("office-rug").absolute().left(rugX).top(L.rowTop(L.leadRows) - 4).w(rugW).h(deskRows > 0 ? deskRows * L.cellH + 6 : 0)
      .transition("left", REPACK).transition("top", REPACK).transition("width", REPACK).transition("height", REPACK)
      .transition("opacity", REPACK).rounded(8).bg(t.surface).opacity(deskRows > 0 ? 0.35 : 0).border(1).border_color(t.border))
    // The lane down the left side.
    .child(div().absolute().left(0).top(L.floorTop - 6).w(L.laneW).h(L.sceneH - L.floorTop + 6).bg(t.chrome).opacity(0.55))
    .child(div().absolute().left(L.laneX - 0.5).top(L.floorTop).w(1).h(L.brTop - L.floorTop).bg(t.border).opacity(0.6))
    // A plant in the corner, swaying a little.
    .when(!L.props.arcade, (e) => e.child(plant(L, L.W - L.u(16), L.floorTop + 2, 1.1)));
}

// The team leads' room: its own floor, and a glass wall towards the main office. Open on the
// lane side, where everyone walks in. Always drawn, so it can open and close smoothly.
export function leadRoom(t, L) {
  const x = L.laneW + 4, w = L.W - x - 4;
  const y = L.rowTop(0) - 4, h = L.leadRows ? L.rowTop(L.leadRows) - L.gap + 10 - y : 0;
  const pane = Math.max(34, Math.round(46 * L.s0)), split = L.split ? L.split - x : 0, at = L.aisleY(0) - y;
  return div().id("lead-room").absolute().left(x).top(y).w(w).h(h).overflow_hidden().opacity(h ? 1 : 0)
    .transition("top", REPACK).transition("height", REPACK).transition("opacity", REPACK)
    .child(div().absolute().left(0).right(0).top(0).bottom(7).rounded(6).bg("#e5c07b").opacity(0.07))
    .child(div().absolute().left(0).right(0).top(0).bottom(7).rounded(6).border(1).border_color("#e5c07b").opacity(0.3))
    .child(div().absolute().left(0).bottom(0).w(w).h(7).bg("#9ccbf5").opacity(0.16))
    .children(Array.from({ length: Math.floor(w / pane) + 1 }, (_, i) => div().absolute().left(Math.min(i * pane, w - 2)).bottom(0).w(2).h(7).bg(t.input)))
    .child(div().absolute().left(0).bottom(6).w(w).h(2).bg(t.input))
    // Room beside the leads' desks makes the left part a meeting room, behind a glass wall with a gap.
    .when(split > 0, (e) => e
      .child(div().absolute().left(1).top(1).bottom(7).w(split).bg("#9ccbf5").opacity(0.12))
      .children([[0, at - L.u(10)], [at + L.u(2), h - 7 - at - L.u(2)]].map(([v, len]) => div().absolute().left(split).top(v).w(3).h(Math.max(0, len)).bg("#9ccbf5").opacity(0.5)))
      .when(split > L.u(84), (e) => e.child(h_flex().absolute().left(L.u(32)).top(4).px(4).h(12).rounded(3).bg(t.chrome).border(1).border_color("#9ccbf5").items_center().text_size(8).text_color("#9ccbf5").child("MEETING ROOM"))))
    // The whiteboard for meetings.
    .child(div().absolute().left(L.boardX - x).top(L.aisleY(0) - y - L.u(22)).w(L.u(24)).h(L.u(22))
      .child(div().absolute().left(L.u(4)).top(L.u(14)).w(1).h(L.u(8)).bg(t.dim)).child(div().absolute().left(L.u(19)).top(L.u(14)).w(1).h(L.u(8)).bg(t.dim))
      .child(div().absolute().left(0).top(0).w(L.u(24)).h(L.u(15)).rounded(2).bg("#eceff4").border(1).border_color(t.input)
        .children([["#bf616a", 3, 9], ["#5e81ac", 6, 13], ["#a3be8c", 9, 8]].map(([c, v, w]) => div().absolute().left(L.u(2)).top(L.u(v)).w(L.u(w)).h(1).bg(c)))))
    .child(h_flex().absolute().right(26).top(4).px(4).h(12).rounded(3).bg(t.chrome).border(1).border_color("#e5c07b")
      .items_center().text_size(8).text_color("#e5c07b").child("★ TEAM LEAD"));
}

function plant(L, x, y, k = 1) {
  const u = (v) => v * L.s0 * k;
  return div().absolute().left(x).top(y).w(u(14)).h(u(26))
    .child(div().absolute().left(u(1)).top(0).w(u(12)).h(u(16))
      .loop("left", { from: u(0.5), to: u(1.6), period: 3200 })
      .child(div().absolute().left(0).top(u(4)).w(u(7)).h(u(9)).rounded_full().bg("#3f8f4f"))
      .child(div().absolute().left(u(5)).top(0).w(u(7)).h(u(10)).rounded_full().bg("#4fa860"))
      .child(div().absolute().left(u(3)).top(u(7)).w(u(7)).h(u(8)).rounded_full().bg("#367a44")))
    .child(div().absolute().left(u(3)).top(u(15)).w(u(8)).h(u(10)).rounded(u(2)).bg("#b5653a"));
}

// ---------------------------------------------------------------- wall

// st = { minute, doorOpen, punching, outside, statusText, statusWarn, dark, doom, boardW }
export function wall(t, L, st) {
  const dark = st.dark ?? true;
  const winW = Math.round(40 * L.s0), winH = Math.round(L.wallH * 0.42), winY = 10;
  const winStart = L.doorX + L.doorW + 12;
  const signW = 112;
  const space = L.W - winStart - signW - 8 - (st.boardW ? st.boardW + 8 : 0);
  const windows = Math.max(0, Math.min(8, Math.floor(space / (winW + 10))));
  const dado = Math.round(L.wallH * 0.66);

  return div().absolute().left(0).top(0).w(L.W).h(L.wallH + 2)
    .child(div().absolute().inset_0().bg(t.wall ?? t.chrome))
    .child(div().absolute().left(0).top(dado).w(L.W).h(L.wallH - dado).bg(t.surface).opacity(0.55))
    .child(div().absolute().left(0).top(dado).w(L.W).h(1).bg(t.border))
    .child(div().absolute().left(0).top(L.wallH).w(L.W).h(2).bg(t.border))
    // Time clock and its card rack.
    .child(v_flex().absolute().left(L.clockX).top(8).w(L.clockW).h(26).rounded(3).bg(t.surface).border(1).border_color(t.input).items_center().pt(2)
      .child(div().text_size(8).whitespace_nowrap().text_color(t.foreground).child(st.minute ?? ""))
      .child(div().mt(2).w(10).h(3).rounded(1).bg(t.background))
      .child(div().absolute().right(2).top(18).w(4).h(4).rounded_full()
        .bg(st.punching ? t.blocked : t.dim)
        .when(Boolean(st.punching), (e) => e.loop("opacity", { from: 0.25, to: 1, period: 300 }))))
    .child(div().absolute().left(L.clockX + 2).top(37).w(L.clockW - 4).h(Math.max(8, L.wallH - 42)).rounded(2).bg(t.surface).border(1).border_color(t.border)
      .children([0, 1, 2].map((i) => div().absolute().left(3 + i * 6).top(2).w(4).h(6).rounded(1).bg(["#e5c07b", "#98c379", "#61afef"][i]).opacity(0.8))))
    // Door: dark doorway, a panel that swings narrow while someone walks through, an "outside" tag.
    .child(div().absolute().left(L.doorX - 2).top(L.wallH - L.doorH - 2).w(L.doorW + 4).h(L.doorH + 2).rounded(2).bg(t.border))
    .child(div().absolute().left(L.doorX).top(L.wallH - L.doorH).w(L.doorW).h(L.doorH).bg(dark ? "#0b1220" : "#bfe3c4"))
    .child(div().id("office-door").absolute().left(L.doorX).top(L.wallH - L.doorH).h(L.doorH)
      .w(st.doorOpen ? Math.max(3, L.doorW * 0.18) : L.doorW)
      .transition("width", { duration: 260, easing: "ease-out" })
      .bg("#8a6440").border(1).border_color("#6b4c30")
      .child(div().absolute().right(3).top(L.doorH / 2).w(3).h(3).rounded_full().bg("#e5c07b")))
    .when(st.outside > 0, (e) => e.child(h_flex().id("office-out").absolute().left(L.doorX - 2).top(L.wallH - L.doorH - 14).px(3).h(11).rounded(5)
      .bg(t.idle ?? t.accent).items_center().text_size(8).text_color(t.background).tooltip("Stepped outside").child(`${st.outside} out`)))
    .children(Array.from({ length: windows }, (_, i) => wallWindow(t,winStart + i * (winW + 10), winY, winW, winH, i, dark, st.doom)))
    // Sign and status line.
    .child(v_flex().absolute().right(6).top(6).w(signW).items_end().gap(2)
      .child(div().text_size(10).font_semibold().text_color(t.foreground).child("OFFICE"))
      .child(div().max_w(signW).text_size(8).text_color(st.statusWarn ? t.blocked : t.muted).truncate().child(st.statusText ?? "")));
}

// How wide the usage board can be on this wall (0: no room).
export function boardWidth(L) {
  const room = L.W - (L.doorX + L.doorW + 12) - 112 - 8 - 8;
  return room < 78 ? 0 : Math.round(clamp(room * 0.4, Math.min(room, 104), 180));
}

// The AI usage board on the wall, left of the sign: a bar per limit, a tick where its
// alert is. rows = [{ label, used, at, on, left }], used null when unknown, left = time to the reset;
// note: shown instead of the rows (nothing connected, or no numbers yet).
export function usageBoard(t, L, w, rows, note, name) {
  const h = 46, big = w > 130;
  const time = w >= 150 ? 18 : 0;
  const barW = w - 4 - 12 - (big ? 24 : 14) - 8 - 26 - (time ? time + 4 : 0); // inside border, padding, label, gaps, number, time
  const color = (r) => (r.used == null ? t.dim : r.on && r.used >= r.at ? t.blocked : r.used >= r.at - 15 ? t.working : t.accent);
  return v_flex().id("usage-board").absolute().right(6 + 112 + 8).top(6).w(w).h(h).px(6).py(2).rounded(4).justify_between()
    .bg(t.background).border(2).border_color(t.input).cursor_pointer().hover((s) => s.border_color(t.accent))
    .child(h_flex().h(10).items_center().text_size(8).text_color(t.muted).whitespace_nowrap().child(`${name.toUpperCase()} USAGE`))
    .children(note ? [div().w_full().h(26).text_size(9).text_color(t.foreground).child(note)] : rows.map((r) => h_flex().w_full().h(13).gap(4).items_center()
      .child(div().flex_none().w(big ? 24 : 14).text_size(big ? 9 : 8).text_color(t.muted).child(big ? r.label : r.short))
      .child(div().relative().flex_1().h(6).rounded(3).bg(t.surface).overflow_hidden()
        .child(div().absolute().left(0).top(0).h(6).rounded(3).bg(color(r)).w(Math.max(0, barW * Math.min(100, r.used ?? 0) / 100))
          .transition("width", { duration: 600, easing: "ease-out" })
          .when(r.on && r.used != null && r.used >= r.at, (e) => e.loop("opacity", { from: 0.5, to: 1, period: 700 })))
        .when(r.on, (e) => e.child(div().absolute().left(barW * r.at / 100 - 1).top(0).w(1).h(6).bg(t.foreground).opacity(0.7))))
      .child(div().flex_none().w(26).text_size(big ? 10 : 9).font_semibold().text_right().whitespace_nowrap().text_color(r.used == null ? t.dim : color(r) === t.accent ? t.foreground : color(r))
        .child(r.used == null ? "--" : `${Math.round(r.used)}%`))
      .when(time > 0, (e) => e.child(div().flex_none().w(time).text_size(8).text_right().whitespace_nowrap().text_color(t.muted).child(r.left ?? "")))));
}

// The same board with several AIs: a row each, its two limits side by side with a thin bar under
// the number. ais = [{ name, main: the one the alerts follow, rows: see usageBoard }].
export function usageTable(t, L, w, ais) {
  const name = 32, cell = Math.floor((w - 4 - 12 - name - 8) / 2);
  const color = (r) => (r.used == null ? t.dim : r.on && r.used >= r.at ? t.blocked : r.used >= r.at - 15 ? t.working : t.accent);
  const line = (h, first, cells) => h_flex().w_full().h(h).gap(4).items_center().child(first.flex_none().w(name).whitespace_nowrap()).children(cells);
  return v_flex().id("usage-board").absolute().right(6 + 112 + 8).top(6).w(w).h(46).px(6).py(1).rounded(4).justify_between()
    .bg(t.background).border(2).border_color(t.input).cursor_pointer().hover((s) => s.border_color(t.accent))
    .child(line(10, div().text_size(8).text_color(t.muted).child("USAGE"), ["5h", "week"].map((x) => div().flex_none().w(cell).text_size(8).text_right().text_color(t.muted).child(x))))
    .children(ais.map((a) => line(14, div().text_size(9).text_color(a.main ? t.foreground : t.muted).when(a.main, (e) => e.font_semibold()).child(a.name), a.rows.map((r) => div().relative().flex_none().w(cell).h(14)
      .child(div().w(cell).text_size(9).line_height("11px").font_semibold().text_right().whitespace_nowrap().text_color(r.used == null ? t.dim : color(r) === t.accent ? t.foreground : color(r))
        .child(r.used == null ? "--" : `${Math.round(r.used)}%`))
      .child(div().absolute().left(0).top(11).w(cell).h(2).rounded(1).bg(t.surface))
      .child(div().id(`usage-${a.name}-${r.label}`).absolute().left(0).top(11).h(2).rounded(1).bg(color(r)).w(Math.max(0, cell * Math.min(100, r.used ?? 0) / 100))
        .transition("width", { duration: 600, easing: "ease-out" })
        .when(r.on && r.used != null && r.used >= r.at, (e) => e.loop("opacity", { from: 0.5, to: 1, period: 700 })))))));
}

// A window: clouds drifting by day, twinkling stars by night.
function wallWindow(t, x, y, w, h, i, dark, doom) {
  if (doom) {
    // The weekly limit is nearly gone: a burning sky.
    return div().absolute().left(x).top(y).w(w).h(h).rounded(2).overflow_hidden().bg("#4a1210").border(2).border_color(t.input)
      .child(div().absolute().left(0).top(h * 0.45).w(w).h(h * 0.55).bg("#d9541e").loop("opacity", { from: 0.35, to: 0.85, period: 900 + i * 130 }))
      .child(div().absolute().left(w / 2 - 1).top(0).w(2).h(h).bg(t.input))
      .child(div().absolute().left(0).top(h / 2 - 1).w(w).h(2).bg(t.input));
  }
  let el = div().absolute().left(x).top(y).w(w).h(h).rounded(2).overflow_hidden()
    .bg(dark ? "#14233a" : "#8ec5ea").border(2).border_color(t.input);
  if (i === 0) el = el.child(div().absolute().right(4).top(3).w(7).h(7).rounded_full().bg(dark ? "#e8e4c9" : "#ffd866"));
  if (dark) {
    el = el.children([0, 1, 2].map((k) => div().absolute().left((5 + k * 11 + i * 7) % (w - 4)).top(3 + ((k * 5 + i * 3) % (h - 6))).w(2).h(2).rounded_full().bg("#f5f0c8")
      .loop("opacity", { from: 0.2, to: 1, period: 1800 + k * 700 + i * 300 })));
  } else {
    el = el.child(div().absolute().top(4 + (i % 2) * 6).w(14).h(5).rounded(3).bg("#ffffff").opacity(0.85)
      .loop("left", { from: -10, to: w - 4, period: 14000 + i * 3000, easing: "linear" }));
  }
  return el
    .child(div().absolute().left(w / 2 - 1).top(0).w(2).h(h).bg(t.input))
    .child(div().absolute().left(0).top(h / 2 - 1).w(w).h(2).bg(t.input));
}

// ---------------------------------------------------------------- breakroom

// st = { drinking, use: Set<"fridge" | "micro" | "coffee"> (what someone is using right now) }
export function breakroom(t, L, st) {
  const u = L.u;
  const tile = Math.max(9, Math.round(12 * L.s0));
  const tiles = [];
  for (let y = L.brTop + 3, r = 0; y < L.sceneH; y += tile, r++) {
    for (let x = L.laneW + (r % 2) * tile; x < L.W; x += tile * 2) tiles.push([x, y]);
  }
  const cx = L.coolerX, fh = L.brH - 10;
  const heating = Boolean(st?.use?.has("micro")), brewing = Boolean(st?.use?.has("coffee")), open = Boolean(st?.use?.has("fridge"));
  return div().absolute().left(0).top(0).w(L.W).h(L.sceneH)
    .child(div().absolute().left(L.laneW).top(L.brTop).w(L.W - L.laneW).h(L.brH).bg(t.surface).opacity(0.5))
    .children(tiles.map(([x, y]) => div().absolute().left(x).top(y).w(tile).h(tile).bg(t.raised).opacity(0.35)))
    .child(div().absolute().left(L.laneW).top(L.brTop).w(L.W - L.laneW).h(3).bg(t.border))
    .child(h_flex().absolute().left(L.laneW + u(30)).top(L.brTop - 6).px(4).h(12).rounded(3).bg(t.chrome).border(1).border_color(t.border)
      .items_center().text_size(8).text_color(t.muted).child("BREAK ROOM"))
    // Water cooler beside the lane; bubbles rise faster while someone drinks.
    .child(div().absolute().left(cx).top(L.hallY - u(14)).w(u(11)).h(u(14)).rounded(u(1.5)).bg("#d8dee9").border(1).border_color(t.input)
      .child(div().absolute().left(u(3.5)).top(u(3)).w(u(3)).h(u(2)).rounded(1).bg("#5e81ac")))
    .child(div().absolute().left(cx + u(1)).top(L.hallY - u(25)).w(u(9)).h(u(11)).rounded(u(3)).bg("#6fb1e6").opacity(0.85)
      .children([0, 1].map((k) => div().absolute().left(u(2 + k * 3.5)).top(u(7)).w(u(1.8)).h(u(1.8)).rounded_full().bg("#e6f4ff")
        .loop("top", { from: u(8), to: u(1), period: st?.drinking ? 700 + k * 250 : 2600 + k * 900, easing: "ease-in" }))))
    // The counter: microwave, room to prepare food, coffee machine; then the fridge.
    .child(div().absolute().left(L.counterX).top(L.brTop + u(12)).w(u(40)).h(u(12)).rounded(2).bg("#9c7a55").border(1).border_color("#6b4c30"))
    .child(div().absolute().left(L.counterX + u(2)).top(L.brTop + u(4.5)).w(u(12)).h(u(7.5)).rounded(1).bg(t.input)
      .child(div().id("micro-window").absolute().left(u(1.5)).top(u(1.5)).w(u(6.5)).h(u(4.5)).rounded(1).bg(t.background)
        .child(div().id("micro-light").size_full().rounded(1).bg("#ffc857").opacity(heating ? 1 : 0).transition("opacity", FADE)
          .child(div().absolute().top(u(1.6)).w(u(2.6)).h(u(1.6)).rounded_full().bg("#a0522d").loop("left", { from: u(0.8), to: u(3), period: 900 }))))
      .child(div().absolute().right(u(1)).top(u(1.5)).w(u(1.5)).h(u(1.5)).rounded_full().bg(heating ? "#a3be8c" : t.dim)))
    .child(div().absolute().left(L.counterX + u(28)).top(L.brTop + u(3)).w(u(9)).h(u(9)).rounded(2).bg("#2e3440")
      .when(brewing, (e) => e.loop("left", { from: L.counterX + u(28) - 0.6, to: L.counterX + u(28) + 0.6, period: 120 }))
      .child(div().absolute().left(u(2)).top(u(2)).w(u(2)).h(u(2)).rounded_full().bg(brewing ? "#a3be8c" : "#bf616a"))
      .child(div().absolute().left(u(3)).top(u(6)).w(u(3)).h(u(2.5)).rounded(1).bg("#d8dee9"))
      .when(brewing, (e) => e.child(div().absolute().left(u(4.2)).top(u(4)).w(u(0.9)).bg("#6f4e37").loop("height", { from: u(1), to: u(2.6), period: 320 }))))
    .children([0, 1].map((k) => div().absolute().left(L.counterX + u(31 + k * 2.4)).w(u(1.2)).h(u(1.2)).rounded_full().bg("#d8dee9").opacity(0.6)
      .loop("top", { from: L.brTop + u(8.5), to: L.brTop + u(4.5), period: (brewing ? 800 : 1600) + k * 500, easing: "ease-out" })))
    // Fridge: lit shelves inside, behind a door that swings to the right.
    .child(div().absolute().left(L.fridgeX).top(L.brTop + 5).w(L.fridgeW).h(fh).rounded(u(2)).bg("#fff3c4").border(1).border_color(t.input)
      .children([0.3, 0.6].map((f) => div().absolute().left(0).top(fh * f).w(L.fridgeW).h(1).bg("#c9b98a")))
      .children([["#bf616a", 2, 0.3], ["#a3be8c", 6, 0.3], ["#5e81ac", 3, 0.6], ["#d08770", 7, 0.9]].map(([c, x, f]) => div().absolute().left(u(x)).top(fh * f - u(3.5)).w(u(3)).h(u(3.5)).rounded(1).bg(c))))
    .child(div().id("fridge-door").absolute().left(L.fridgeX + (open ? L.fridgeW * 0.78 : 0)).top(L.brTop + 5).w(open ? L.fridgeW * 0.3 : L.fridgeW).h(fh).overflow_hidden()
      .transition("left", DOOR).transition("width", DOOR).rounded(u(2)).bg("#e5e9f0").border(1).border_color(t.input)
      .child(div().absolute().left(0).top(fh * 0.4).w(L.fridgeW).h(1).bg(t.input))
      .child(div().absolute().left(u(2)).top(u(4)).w(u(1.5)).h(u(6)).rounded(1).bg(t.dim))
      .child(div().absolute().left(u(2)).top(fh * 0.4 + u(4)).w(u(1.5)).h(u(8)).rounded(1).bg(t.dim)))
    // The reading corner: a bookcase against the back wall, the couch in front.
    .when(L.caseX > L.laneW + u(14), (e) => e.child(div().absolute().left(L.caseX).top(L.brTop + u(4)).w(u(19)).h(u(19)).rounded(2).bg("#6b4c30")
      .children([0, 1].map((r) => div().absolute().left(u(1)).top(u(1 + r * 9)).w(u(17)).h(u(8)).bg("#4a3322")
        .children(["#bf616a", "#5e81ac", "#a3be8c", "#ebcb8b", "#b48ead", "#d08770"].map((c, k) => {
          const h = 5 + ((k * 2 + r) % 3);
          return div().absolute().left(u(1 + k * 2.6)).top(u(8 - h)).w(u(2)).h(u(h)).bg(c);
        }))))))
    .when(L.couch, (e) => e.child(div().absolute().left(L.couchX).top(L.couchTop).w(u(36)).h(u(18))
      .child(div().absolute().left(u(2)).top(0).w(u(32)).h(u(11)).rounded(u(3)).bg("#a5525c"))
      .child(div().absolute().left(u(3)).top(u(8)).w(u(30)).h(u(8)).rounded(u(2)).bg("#8c434c"))
      .child(div().absolute().left(0).top(u(5)).w(u(5)).h(u(12)).rounded(u(2)).bg("#a5525c"))
      .child(div().absolute().right(0).top(u(5)).w(u(5)).h(u(12)).rounded(u(2)).bg("#a5525c"))));
}

export function lunchChair(t, L, i) {
  const u = L.u;
  const x = L.seatX(i);
  return div().absolute().left(x - u(7)).top(L.tableTop - u(14)).w(u(14)).h(u(16)).rounded(u(4)).bg(t.border).opacity(0.8);
}

// eaters: Map<seat index, { skin }>; occupied seats get a meal and busy hands.
export function lunchTable(t, L, eaters) {
  const u = L.u;
  return div().absolute().left(L.tableX).top(L.tableTop).w(L.tableW).h(u(14))
    .child(div().absolute().left(u(3)).top(u(7)).w(u(2)).h(u(7)).bg("#6b4c30"))
    .child(div().absolute().right(u(3)).top(u(7)).w(u(2)).h(u(7)).bg("#6b4c30"))
    .child(div().absolute().left(0).top(0).w(L.tableW).h(u(8)).rounded(u(3)).bg("#c49a6c").border_b(u(2)).border_color("#8a6440"))
    .children(Array.from({ length: L.seats }, (_, i) => {
      const who = eaters?.get(i);
      const cx = u(11) + i * u(22);
      const skin = who?.skin ?? SKIN[0];
      return div().absolute().left(cx - u(6)).top(-u(1)).w(u(12)).h(u(6))
        .child(div().absolute().left(u(1)).top(u(1)).w(u(10)).h(u(4)).rounded_full().bg("#eceff4").opacity(who ? 1 : 0.5))
        .when(Boolean(who), (e) => e
          .child(div().absolute().left(u(3.5)).top(u(1.5)).w(u(5)).h(u(2.5)).rounded(1).bg("#d08770"))
          .child(div().absolute().left(-u(1)).w(u(3.5)).h(u(2.5)).rounded(1).bg(skin).loop("top", { from: u(1.5), to: -u(1.5), period: 700 }))
          .child(div().absolute().left(u(9.5)).w(u(3.5)).h(u(2.5)).rounded(1).bg(skin).loop("top", { from: -u(1), to: u(1.5), period: 900 })));
    }));
}

// ---------------------------------------------------------------- desks

// A desk chair centered on cx; slides when desks re-pack.
export function chair(t, L, { id, cx, r, occupied, away }) {
  const u = L.u;
  const y = L.chairTop(r);
  return div().id(id).absolute().left(cx - u(8)).top(y).w(u(16)).h(L.deskTop(r) - y + 2)
    .transition("left", REPACK).transition("top", REPACK)
    .transition("opacity", FADE).rounded(u(4)).bg(t.border).opacity(away ? 0 : occupied ? 1 : 0.5);
}

// d = { id, x, r, w, bottom, plateText, status, statusColor, hasAgent, active, typing, away,
//       focused, onScreen, item, skin, tile, showName,
//       stage: "full" | "table" | "panel" | "hidden" (see deskStage), packing, packed }
export function desk(t, L, d) {
  const u = L.u;
  const top = L.deskTop(d.r);
  const wd = d.w - 8; // the cell, less a margin
  const mid = wd / 2;
  const typing = Boolean(d.typing);
  const away = Boolean(d.away);
  const skin = d.skin ?? "#000";
  const screen = typing ? (d.tile ?? t.accent) : away ? t.surface : t.background;

  // One small thing on the left of each desk.
  const decor = {
    plant: () => div().absolute().left(-u(26)).top(-u(9)).w(u(7)).h(u(9))
      .child(div().absolute().left(0).top(0).w(u(7)).h(u(5)).rounded_full().bg("#4fa860"))
      .child(div().absolute().left(u(1.5)).top(u(4)).w(u(4)).h(u(5)).rounded(1).bg("#b5653a")),
    mug: () => div().absolute().left(-u(24)).top(-u(6)).w(u(5)).h(u(6)).rounded(1).bg(t.foreground).opacity(0.75),
    books: () => div().absolute().left(-u(27)).top(-u(6)).w(u(9)).h(u(6))
      .child(div().absolute().left(0).top(0).w(u(9)).h(u(2)).bg("#bf616a"))
      .child(div().absolute().left(u(1)).top(u(2)).w(u(8)).h(u(2)).bg("#5e81ac"))
      .child(div().absolute().left(0).top(u(4)).w(u(9)).h(u(2)).bg("#a3be8c")),
    lamp: () => div().absolute().left(-u(26)).top(-u(11)).w(u(8)).h(u(11))
      .child(div().absolute().left(0).top(0).w(u(8)).h(u(4)).rounded(u(2)).bg("#ebcb8b"))
      .child(div().absolute().left(u(3.5)).top(u(4)).w(u(1)).h(u(6)).bg(t.dim))
      .child(div().absolute().left(u(1.5)).top(u(10)).w(u(5)).h(u(1)).bg(t.dim)),
  }[d.item];

  // Setting up and putting away: the things on it fade first, then it folds to a panel.
  const full = d.stage === "full", flat = d.stage === "panel" || d.stage === "hidden";
  const tableW = flat ? Math.min(wd, u(20)) : wd;
  const part = (name, left, shown) => div().id(`${d.id}-${name}`).absolute().left(left).top(0).opacity(shown ? 1 : 0)
    .transition("opacity", FADE).transition("left", REPACK);
  const deskTop = div().relative().w(wd).h(L.deskH)
    .child(div().id(`${d.id}-top`).absolute().left((wd - tableW) / 2).top(d.stage === "hidden" ? u(7) : 0).w(tableW).h(L.deskH).opacity(d.stage === "hidden" ? 0 : 1)
      .transition("left", FOLD).transition("width", FOLD).transition("top", FOLD).transition("opacity", FOLD)
      .rounded(3).bg("#7a5a3c").border_b(u(3)).border_color("#5a412b"))
    .when(Boolean(decor), (e) => e.child(part("item", mid, full && !d.packing && !d.packed).child(decor())))
    // Monitor: the program's color while typing, dim "zz" while away, off otherwise.
    .child(part("screen", mid, full)
      .child(div().absolute().left(u(6)).top(-u(13)).w(u(17)).h(u(12)).rounded(2).bg(d.onScreen ? t.foreground : t.input).p(u(1.2))
        .child(div().size_full().rounded(1).bg(screen)
          .when(typing, (e) => e.loop("opacity", { from: 0.55, to: 1, period: 1100 }))
          .when(away, (e) => e.child(div().absolute().left(u(3)).top(u(2)).text_size(Math.max(6, Math.round(5 * L.s))).text_color(t.dim).child("zz")))))
      .child(div().absolute().left(u(13)).top(-u(1.5)).w(u(3)).h(u(2)).bg(t.input)))
    // The cardboard box a leaving worker packs.
    .child(part("box", mid, Boolean(d.packing)).child(div().absolute().left(-u(27)).top(-u(9)).child(movingBox(u))))
    // Hands on the keyboard.
    .when(typing, (e) => e
      .child(div().absolute().left(mid - u(6)).top(u(1)).w(u(4)).h(u(3)).rounded(1).bg(skin).loop("top", { from: u(1), to: -u(1), period: 260 }))
      .child(div().absolute().left(mid + u(1)).top(-u(1)).w(u(4)).h(u(3)).rounded(1).bg(skin).loop("top", { from: -u(1), to: u(1), period: 260 })));

  const plate = h_flex().id(`${d.id}-plate`).opacity(full ? 1 : 0).transition("opacity", FADE).mt(4).px(3).gap(4).items_center().h(L.plate + 4).rounded(3)
    .when(Boolean(d.focused), (e) => e.bg(t.selected))
    .child(div().flex_none().w(6).h(6).rounded_full().bg(d.hasAgent ? (d.statusColor ?? t.dim) : t.border)
      .when(d.status === "blocked", (e) => e.loop("opacity", { from: 0.3, to: 1, period: 800 })))
    .when(Boolean(d.showName), (e) => e.child(div().flex_1().min_w(0).truncate().text_size(L.plate)
      .text_color(d.hasAgent ? (d.active ? t.foreground : t.muted) : t.dim).when(true, plateWords(d))));

  return v_flex().id(d.id).absolute().left(d.x + 4).top(top).w(wd).h(d.bottom - top)
    .transition("left", REPACK).transition("top", REPACK)
    .child(deskTop)
    .child(plate);
}

// A cardboard box with someone's things sticking out, 13u x 9u.
function movingBox(u) {
  return div().relative().w(u(13)).h(u(9))
    .child(div().absolute().left(u(2)).top(-u(4)).w(u(4)).h(u(5)).rounded_full().bg("#4fa860"))
    .child(div().absolute().left(u(7.5)).top(-u(2.5)).w(u(3)).h(u(4)).bg("#5e81ac"))
    .child(div().absolute().left(0).top(0).w(u(13)).h(u(9)).rounded(1).bg("#b98a5a").border(1).border_color("#8a6440"))
    .child(div().absolute().left(u(5.5)).top(0).w(u(2)).h(u(9)).bg("#d8b98a"));
}

// ---------------------------------------------------------------- workers

// A worker, 14u x 26u, drawn relative so the caller positions it.
// pose: walk | stand | sit | idle | punch | drink | eat | lifted | hide | instruct |
//   reach (an appliance) | wait | chop | pack | present | listen | read | give (hands over a plan) | wave | cheer;
// opts = { blocked, stepMs, crazy, panic, lead, carry: "meal" | "hot" | "plate" | "mug" | "box" | "book" | "plan" }
export function sprite(t, L, look, pose, opts = {}) {
  const u = L.u;
  const W = u(14), H = u(26);
  const { skin, hair, shirt } = look;
  const per = (ms) => Math.max(100, Math.round(ms)); // native loops need >= 100 ms
  const step = per(opts.stepMs ?? STEP_MS);
  const crazy = Boolean(opts.crazy);
  const blocked = Boolean(opts.blocked);
  const walking = pose === "walk";
  const lifted = pose === "lifted";
  const drinking = pose === "drink";
  const panic = Boolean(opts.panic);
  const idle = pose === "idle";
  const hiding = pose === "hide";
  const teaching = pose === "instruct";
  const reaching = pose === "reach", chopping = pose === "chop", packing = pose === "pack";
  const carry = opts.carry ?? null;
  const giving = pose === "give", waving = pose === "wave", cheering = pose === "cheer";
  const rightUp = waving || cheering || pose === "punch" || teaching || reaching || drinking || blocked || lifted || panic;
  const presenting = pose === "present", reading = pose === "read";
  const leftUp = lifted || panic || presenting || cheering || giving;
  const wideEyes = lifted || panic;
  const legH = u(7);
  const dy = hiding ? u(8) : reading ? u(3) : 0; // crouching lowers the head and torso

  // Body bob: slow breathing when idle, a step while walking, a jitter when frantic
  // (a little faster either way).
  const bob = idle ? { from: 0, to: -u(0.8), period: 2600 }
    : walking ? { from: 0, to: -u(crazy ? 1.4 : 1.2), period: per((step / 2) * (crazy ? 0.75 : 1)) }
    : crazy ? { from: 0, to: -u(1), period: 220 }
    : cheering ? { from: 0, to: -u(2), period: 360 }
    : teaching ? { from: 0, to: -u(0.6), period: 1040 }
    : pose === "listen" ? { from: 0, to: u(0.9), period: 700 } : null;

  // One loop per arm, most telling first.
  const leftLoop = cheering ? { from: u(3), to: u(1), period: 360 } : giving ? { from: u(8), to: u(7), period: 760 } : carry && !panic ? null : panic ? { from: -u(1), to: u(5), period: 150 }
    : crazy ? { from: u(2), to: u(9), period: 240 }
    : packing ? { from: u(8), to: u(11.5), period: 520 }
    : presenting ? { from: u(3), to: u(6), period: 640 }
    : walking ? { from: u(10), to: u(11.5), period: step } : null;
  const rightLoop = cheering ? { from: u(3), to: u(1), period: 360 } : waving ? { from: u(1), to: u(4), period: 420 } : carry && !panic ? null : panic ? { from: u(5), to: -u(1), period: 170 }
    : crazy ? { from: u(9), to: u(2), period: 280 }
    : walking ? { from: u(11.5), to: u(10), period: step }
    : teaching ? { from: u(3), to: u(7), period: 520 }
    : reaching ? { from: u(3), to: u(5), period: 900 }
    : chopping ? { from: u(8.5), to: u(11.5), period: 200 }
    : packing ? { from: u(11.5), to: u(8), period: 520 }
    : blocked ? { from: u(2), to: u(4), period: 500 }
    : drinking ? { from: u(4), to: u(2), period: 1400 } : null;

  // Uma Musume (look.uma, see packs/uma/): head, body, hair and tail are pictures; arms and legs are drawn here.
  const uma = look.uma, g = H / 48, k = (v) => v * g;
  const pic = (name, at = {}) => pack.part(uma, name, k, { flat: true, x: W / 2 - 16 * g, y: dy, ...at });
  const armL = uma ? u(0.4) : -u(1.5), armR = uma ? u(10.7) : u(12.5), armW = u(uma ? 2.9 : 3), solid = uma ? 1 : 0.85;
  const hand = (up) => (e) => e.child(div().absolute().left(0).right(0).h(u(2)).rounded(1).bg(look.hand).top(up ? 0 : u(5.5)));
  // Legs swing in opposite phase: the second one starts short.
  const swing = (a, b, flip) => (flip ? { from: b, to: a } : { from: a, to: b });
  const leg = (x, flip) => div().absolute().left(x).top(u(19)).w(u(uma ? 3 : 3.5)).h(legH).rounded(1).bg(look.legs ?? PANTS)
    .when(Boolean(uma), (e) => e.child(div().absolute().left(0).right(0).bottom(0).h(u(1.6)).rounded(1).bg(look.shoe)))
    .when(Boolean(look.thigh), (e) => e.child(div().absolute().left(0).right(0).top(0).h(u(3.4)).bg(look.thigh)))
    .when(walking, (e) => e.loop("height", { ...swing(legH, u(4.5), flip), period: step }))
    .when(lifted, (e) => e.loop("height", { ...swing(legH, u(5.5), flip), period: 520 }));

  // Hiding: each arm goes up beside the head, with the forearm folded over the hair.
  const cover = (armX, foreX) => [
    div().absolute().left(armX).top(u(8.5)).w(u(3)).h(u(11)).rounded(1).bg(shirt),
    div().absolute().left(foreX).top(u(7)).w(u(6.5)).h(u(3)).rounded(u(1)).bg(shirt),
  ];

  return div().relative().w(W).h(H)
    .when(hiding, (e) => e.loop("left", { from: -u(0.8), to: u(0.8), period: 140 }))
    .when(!hiding && Boolean(bob), (e) => e.loop("top", bob))
    .when(Boolean(uma) && !hiding, (e) => e.when(!reading, (e) => e.child(div().absolute().left(0).top(0).loop("left", { from: 0, to: -u(0.8), period: walking ? step * 2 : crazy || panic ? 260 : 1900 }).child(pic("tail"))))
      .child(pic("behind", { tall: reading ? 44 : null })))
    .child(leg(u(uma ? 3.8 : 3), false))
    .child(leg(u(uma ? 7.2 : 7.5), true))
    .when(!hiding, (e) => e.child(div().absolute().left(armL).top(leftUp ? u(2) : u(10.5)).w(armW).h(u(7.5)).rounded(1).bg(shirt).opacity(solid).when(Boolean(uma), hand(leftUp))
      .when(Boolean(leftLoop), (e) => e.loop("top", leftLoop)))
    .child(div().absolute().left(armR).top(rightUp ? u(3) : u(10.5)).w(armW).h(u(7.5)).rounded(1).bg(look.sleeve2 ?? shirt).opacity(solid).when(Boolean(uma), hand(rightUp))
      .when(Boolean(rightLoop), (e) => e.loop("top", rightLoop))
      .when(drinking, (e) => e.child(div().absolute().left(-u(1)).top(-u(2.5)).w(u(3.5)).h(u(3.5)).rounded(1).bg("#a9d6f5")))))
    // Crouched, the torso is cut short so it stays inside the box.
    .when(Boolean(uma), (e) => e.child(pic(reaching ? "bodyback" : "body", { tall: hiding ? 32 : null })).child(pic(reaching ? "headback" : wideEyes || hiding || crazy ? "scared" : idle ? "blink" : "head")))
    .when(!uma, (e) => e.child(div().absolute().left(u(1)).top(u(10) + dy).w(u(12)).h(hiding ? u(8) : u(9.5)).rounded(u(2.5)).bg(shirt))
      .child(div().absolute().left(u(2.5)).top(u(1) + dy).w(u(9)).h(u(9)).rounded_full().bg(skin))
      .child(div().absolute().left(u(2.5)).top(dy).w(u(9)).h(u(3.5)).rounded(u(2)).bg(hair))
      .child(div().absolute().left(u(4.5)).top(u(5) + dy).w(u(1.2)).h(wideEyes ? u(1.8) : u(1.2)).rounded_full().bg(EYES))
      .child(div().absolute().left(u(8.3)).top(u(5) + dy).w(u(1.2)).h(wideEyes ? u(1.8) : u(1.2)).rounded_full().bg(EYES)))
    .when(hiding, (e) => e.children(uma ? [-0.6, 11.7].map((x) => div().absolute().left(u(x)).top(u(9)).w(armW).h(u(9)).rounded(1).bg(x > 7 && look.sleeve2 ? look.sleeve2 : shirt).when(true, hand(true)))
      : [...cover(-u(0.5), u(0.5)), ...cover(u(11.5), u(7))]))
    // A lead's gold tie, and the clipboard they explain from.
    .when(Boolean(opts.lead) && !hiding, (e) => e.child(div().absolute().left(u(uma ? 8 : 6.1)).top(u(uma ? 12.6 : 10.5) + (uma ? dy : 0)).w(u(1.8)).h(u(uma ? 1.8 : 5.5)).rounded(1).bg("#e5c07b")))
    .when(teaching, (e) => e.child(div().absolute().left(-u(3)).top(u(11.5)).w(u(6)).h(u(7.5)).rounded(1).bg("#eceff4").border(1).border_color("#8a6440")
      .children([0, 1, 2].map((i) => div().absolute().left(u(1)).top(u(1.2 + i * 1.8)).w(u(3.4)).h(1).bg("#7a7a7a")))))
    // Food being made, and whatever they carry.
    .when(chopping, (e) => e.child(div().absolute().left(u(0.5)).top(u(17)).w(u(13)).h(u(2.5)).rounded(1).bg("#d8b98a")
      .children([["#a3be8c", 2], ["#bf616a", 5], ["#ebcb8b", 8]].map(([c, x]) => div().absolute().left(u(x)).top(-u(1.2)).w(u(2)).h(u(1.4)).rounded(1).bg(c)))))
    .when(reading, (e) => e.child(div().absolute().left(u(1.5)).top(u(15)).w(u(11)).h(u(6)).rounded(1).bg("#eceff4").border(1).border_color("#5e81ac")
      .child(div().absolute().left(u(5)).top(0).w(1).h(u(5)).bg("#9aa3b2"))
      // A page on its way over.
      .child(div().absolute().left(u(5)).top(0).h(u(5)).bg("#cdd3de").loop("width", { from: u(4.8), to: 0, period: 3400, easing: "ease-in-out" }))))
    .when(giving, (e) => e.child(div().absolute().top(u(5.5)).loop("left", { from: -u(3), to: -u(4.5), period: 760 }).child(planSheet(u))))
    .when(carry === "plan" && !panic, (e) => e.child(div().absolute().left(u(cheering ? 10.5 : 9)).top(u(cheering ? 0 : 13)).when(cheering, (e) => e.loop("top", { from: 0, to: -u(2), period: 360 })).child(planSheet(u))))
    .when(carry === "book", (e) => e.child(div().absolute().left(u(4)).top(u(13)).w(u(6)).h(u(6.5)).rounded(1).bg("#5e81ac")))
    .when(carry === "meal", (e) => e.child(div().absolute().left(u(3)).top(u(13.5)).w(u(8)).h(u(4)).rounded(1).bg("#88c0d0").border_color("#5e81ac").border(1)))
    .when(carry === "plate" || carry === "hot", (e) => e
      .child(div().absolute().left(u(4)).top(u(13)).w(u(6)).h(u(3)).rounded(u(1.5)).bg("#d08770"))
      .child(div().absolute().left(u(1.5)).top(u(15)).w(u(11)).h(u(2)).rounded_full().bg("#eceff4")))
    .when(carry === "hot", (e) => e.children([5, 8].map((x, i) => div().absolute().left(u(x)).w(u(1.3)).h(u(1.3)).rounded_full().bg("#eceff4").opacity(0.7)
      .loop("top", { from: u(12), to: u(8), period: 900 + i * 260, easing: "ease-out" }))))
    .when(carry === "mug", (e) => e.child(div().absolute().left(u(9.5)).top(u(13.5)).w(u(3.5)).h(u(4)).rounded(1).bg("#d8dee9")))
    .when(carry === "box", (e) => e.child(div().absolute().left(u(0.5)).top(u(11)).child(movingBox(u))))
    // The idle mug, held in front of the body so the monitor doesn't cover it.
    .when(idle && !rightUp && !crazy, (e) => e.child(div().absolute().left(u(9.5)).top(u(13.5)).w(u(3.5)).h(u(4)).rounded(1).bg("#d8dee9")))
    .when(lifted && !uma, (e) => e.child(div().absolute().left(u(5.8)).top(u(7.5)).w(u(2.4)).h(u(1.6)).rounded_full().bg(EYES)))
    // Sweat drops flying off a frantic worker: the outer box falls, the drop fades.
    .when(crazy, (e) => e.children([[-u(1.5), 560], [u(13), 680]].map(([x, period]) =>
      div().absolute().left(x).w(u(1.8)).h(u(2.4))
        .loop("top", { from: u(1), to: u(6), period, easing: "ease-in" })
        .child(div().size_full().rounded_full().bg("#8fd3ff")
          .loop("opacity", { from: 1, to: 0.15, period })))));
}

// The training plan: a sheet of paper, 5u x 6u.
const planSheet = (u) => div().w(u(5)).h(u(6)).rounded(1).bg("#eceff4").border(1).border_color("#8a6440")
  .child(div().absolute().left(u(0.8)).top(u(0.8)).w(u(2.8)).h(u(1)).bg("#e5c07b")).children([2.4, 3.6].map((y) => div().absolute().left(u(0.8)).top(u(y)).w(u(2.8)).h(1).bg("#7a7a7a")));

// A speech bubble centered above the sprite. frames cycles its text natively.
export function tag(t, L, { text = "", frames = null, bg, fg, pulse = false }) {
  const u = L.u;
  const size = clamp(Math.round(7 * L.s), 8, 12);
  const label = div().text_size(size).font_semibold().text_color(fg ?? t.foreground).whitespace_nowrap();
  return h_flex().absolute().left(-u(30)).top(-u(4) - size - 6).w(u(74)).justify_center()
    .child(h_flex().px(4).h(size + 5).rounded(4).bg(bg ?? t.popover ?? t.surface).border(1).border_color(t.border).items_center()
      .when(Boolean(pulse), (e) => e.loop("opacity", { from: 0.45, to: 1, period: 700 }))
      .child(frames ? label.min_w(size * 2).text_center().frames(frames, 260) : label.child(text)));
}

// The punch slip ("IN 9:41"), to the worker's right since the clock is in the corner.
export function slip(t, L, text) {
  const u = L.u;
  const size = clamp(Math.round(7 * L.s), 8, 12);
  return div().absolute().left(u(16)).top(u(1))
    .child(h_flex().px(4).h(size + 5).rounded(4).bg(t.popover ?? t.surface).border(1).border_color(t.border).items_center()
      .child(div().text_size(size).font_semibold().text_color(t.foreground).whitespace_nowrap().child(text)));
}

// ---------------------------------------------------------------- extras

// A friendly sign in the middle of an empty floor.
export function emptyState(t, L) {
  const left = L.laneW;
  return v_flex().absolute().left(left).top(L.floorTop).w(Math.max(0, L.W - left)).h(Math.max(0, L.brTop - L.floorTop))
    .items_center().justify_center()
    .child(v_flex().items_center().gap(3).px(14).py(10).rounded(8).max_w(Math.max(120, L.W - left - 24))
      .bg(t.popover ?? t.surface).border(1).border_color(t.border).shadow_sm()
      .child(div().text_size(13).font_semibold().text_color(t.foreground).text_center().child("No agents yet"))
      .child(div().text_size(10).text_color(t.muted).text_center().child("Start an agent and someone will clock in")));
}

// The layer a disaster is drawn on; `on` false at its very start and end, so it fades.
function disaster(L, on) {
  return div().id("office-disaster").absolute().left(0).top(0).w(L.W).h(L.sceneH).opacity(on ? 1 : 0)
    .transition("opacity", { duration: 450, easing: "ease-in-out" });
}

// A pulsing warning just under the wall, clear of the usage board.
function alarm(t, L, text) {
  return h_flex().absolute().left(0).top(L.wallH + 5).w(L.W).justify_center()
    .child(div().max_w(Math.max(60, L.W - 12)).px(8).py(3).rounded(4).bg(t.blocked)
      .text_size(clamp(Math.round(9 * L.s0), 9, 14)).font_semibold().text_color(t.background).text_center().truncate()
      .loop("opacity", { from: 0.55, to: 1, period: 500 })
      .child(text));
}

// The end of the world (weekly limit): a red glow, fires, and meteors in waves. `age` is ms
// since it began. Loops swing back, so meteors fall by transition instead: each wave is drawn
// at the top first, then at its landing spot. The caller redraws at WAVE.fall and WAVE.hit.
export const WAVE = { ms: 1300, fall: 60, hit: 820 };
export function doom(t, L, { text, age, on }) {
  const n = Math.floor(age / WAVE.ms), at = age - n * WAVE.ms;
  const k = Math.max(0.8, L.s0);
  const h = L.sceneH - L.wallH;
  const meteors = Array.from({ length: L.W > 500 ? 5 : 3 }, (_, i) => {
    const r = hash(`meteor${n}:${i}`);
    return { x: (r % 1000) / 1000 * L.W, y: L.wallH + ((r >>> 10) % 1000) / 1000 * h * 0.9, i };
  });
  const flame = (x, y, size, i) => div().absolute().left(x).top(y).w(size).h(size * 1.4)
    .child(div().absolute().left(0).w(size).h(size * 1.4).rounded_full().bg("#e2571e").loop("top", { from: 0, to: -size * 0.35, period: 260 + (i % 4) * 60 }))
    .child(div().absolute().left(size * 0.25).w(size * 0.5).h(size * 0.8).rounded_full().bg("#ffd166").loop("top", { from: size * 0.5, to: size * 0.25, period: 220 + (i % 3) * 70 }));
  return disaster(L, on).overflow_hidden()
    .child(div().absolute().left(0).top(0).w(L.W).h(L.sceneH).bg("#c1121f").loop("opacity", { from: 0.1, to: 0.26, period: 800 }))
    .children(Array.from({ length: Math.max(4, Math.floor(L.W / 90)) }, (_, i) => flame(((i + 0.5) * 90 + (hash(`fire${i}`) % 40)) % (L.W - 12), L.sceneH - 18 * k, 11 * k, i)))
    .children(meteors.map(({ x, y, i }) => {
      const down = at >= WAVE.fall, size = (6 + (i % 3) * 2) * k, fall = { duration: WAVE.hit - WAVE.fall, easing: "ease-in" };
      if (at >= WAVE.hit) return flame(x - size, y - size, size * 2, i);
      return div().id(`meteor-${n}-${i}`).absolute().left(down ? x : x + h * 0.35).top(down ? y : -20).w(size).h(size)
        .transition("left", fall).transition("top", fall)
        .child(div().absolute().left(size * 0.8).top(-size * 1.6).w(size * 0.5).h(size * 1.6).rounded_full().bg("#ff9f43").opacity(0.6))
        .child(div().size_full().rounded_full().bg("#ff6b35").border(1).border_color("#ffd166"));
    }))
    .child(alarm(t, L, text));
}

// The 5-hour earthquake: a warning on the wall and dust shaken off the ceiling.
export function quake(t, L, { text, on }) {
  const dust = [700, 1130, 860, 1300, 780, 1010, 1220, 930];
  return disaster(L, on)
    .children(dust.map((period, i) => {
      const d = 2 + (i % 3);
      return div().absolute().left(((i + 0.5) / dust.length) * L.W).w(d).h(d).rounded_full().bg("#9a9a9a").opacity(0.6)
        .loop("top", { from: L.wallH, to: L.wallH + 40, period, easing: "ease-in" });
    }))
    .child(alarm(t, L, text));
}

// Route debugging: each leg as a 2px strip, with dots at its ends.
export function walkDebug(t, L, lines) {
  const els = [];
  const dot = (x, y) => div().absolute().left(x - 2.5).top(y - 2.5).w(5).h(5).rounded_full().bg(t.working);
  for (const { x1, y1, x2, y2 } of lines ?? []) {
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    if (dx >= dy) els.push(div().absolute().left(Math.min(x1, x2)).top(y1 - 1).w(Math.max(2, dx)).h(2).bg(t.working));
    else els.push(div().absolute().left(x1 - 1).top(Math.min(y1, y2)).w(2).h(Math.max(2, dy)).bg(t.working));
    els.push(dot(x1, y1), dot(x2, y2));
  }
  return div().absolute().left(0).top(0).w(L.W).h(L.sceneH).opacity(0.6).children(els);
}
