// Office art, "cozy pixel art" (concept A in design-report.md): pure drawing functions. Each
// takes the theme `t`, the scene geometry `L` and plain data, and returns elements. No state,
// no herdr calls, no handlers except where an id is needed for motion or a tooltip.
//
// Everything is drawn from square-cornered rectangles on a grid of "art pixels": L.p(v) for the
// floor, desks, kitchen and workers, L.k(v) for the wall. Both round to whole pixels, which
// keeps edges crisp. The colors are the design's own, not the theme's.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { pack } from "./pack.js";

// A pixel font that ships with Herdr (mods/win98/fonts). Crisp at multiples of 11.
export const FONT = "Pixelated MS Sans Serif";
export const C = {
  line: "#2a1a1f", ink: "#2b1d14", paper: "#fdf3dc", cream: "#f6e7c8", gold: "#e5c07b", goldText: "#ffd98a",
  wall: "#7f5444", dado: "#5c3a2e", trim: "#432a24", board: "#3a2424",
  floor: "#80553a", plank: "#68422d", rug: "#8a3f3f", rugLine: "#e0b36a",
  desk: "#d0935a", deskHi: "#e3b07a", front: "#8f5a36", frontLo: "#74472a",
  tileA: "#4a5560", tileB: "#424c57", chair: "#5b4a66", chairHi: "#75627f",
  monitor: "#37324a", off: "#221e30", screen: "#215a58", code: "#8ff0cf",
  lamp: "#ffd98a", leaf: "#6cb056", leafLo: "#4f9142", pot: "#c8643c", potLo: "#a44f2e",
  ok: "#7fe08a", red: "#e8483f", warn: "#ffcf5a", blue: "#6fb0e0", grey: "#9a92a0",
  pants: "#3d4468", shoe: "#2a1a1f", blush: "#ff8f7e", white: "#f4f1ea", glass: "#9ccbf5",
  card: "#c99a62", cardLo: "#a87c48", cardHi: "#dcb680",
};
export const STATUS = { working: C.ok, blocked: C.red, idle: C.warn, done: C.blue };
export const SKIN = ["#ffdbac", "#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffe0bd"];
export const HAIR = ["#2b1d14", "#4a3020", "#1c1c1c", "#a0522d", "#c9a227", "#7a4a8c", "#7a7a7a"];
export const SHIRTS = ["#d9604c", "#4f8fc0", "#6fae5b", "#e0a13c", "#a56bb5", "#4fb0a5", "#e07f9a", "#8a7be0"];
export const DESK_ITEMS = ["plant", "mug", "books", "lamp"];

const STEP_MS = 380; // one full walk cycle
const FADE = { duration: 260, easing: "ease-in-out" };
const DOOR = { duration: 320, easing: "ease-out" };
const FOLD = { duration: 420, easing: "ease-in-out" }; // a desk folding up or opening out
const REPACK = { duration: 450, easing: "ease-in-out" }; // desks and chairs sliding to new spots
export const DESK_W = 38; // a desk's width in art pixels

// What main.js needs to know of a style's colors.
export const palette = () => C;
export const statusColor = (_t, s) => STATUS[s] ?? C.grey;
export const WORK_DOTS = false; // the screen already shows who is working

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const per = (ms) => Math.max(100, Math.round(ms)); // native loops need >= 100 ms

export const rect = (x, y, w, h, c) => div().absolute().left(x).top(y).w(w).h(h).bg(c);
export const box = (o, x, y, w, h, c) => rect(x, y, w, h, c).border(o).border_color(C.line).overflow_hidden();
export const layer = (L) => div().absolute().left(0).top(0).w(L.W).h(L.sceneH);
export const type = (size, color) => div().font_family(FONT).text_size(size).line_height(`${size + 2}px`).text_color(color).whitespace_nowrap();

// FNV-1a with a murmur-style finish, so similar addresses still spread out.
export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

// A worker's looks, stable per agent address.
export function lookOf(_t, addr) {
  const h = hash(addr);
  return {
    skin: SKIN[h % SKIN.length],
    hair: HAIR[(h >>> 4) % HAIR.length],
    shirt: SHIRTS[(h >>> 8) % SHIRTS.length],
    long: (h >>> 14) % 3 === 0,
  };
}

// ---------------------------------------------------------------- floor

export function floor(t, L) {
  const p = L.p, plank = p(9), joint = p(46);
  const boards = [];
  for (let y = L.wallH + plank, r = 0; y < L.brTop + plank; y += plank, r++) {
    boards.push(rect(0, y, L.W, L.o, C.plank));
    for (let x = ((r * 19) % 46) * L.q; x < L.W; x += joint) boards.push(rect(Math.round(x), y - plank, L.o, plank, C.plank));
  }
  const inset = p(2);
  return layer(L)
    .child(rect(0, L.wallH, L.W, L.brTop - L.wallH, C.floor))
    .children(boards)
    .child(rect(0, L.wallH, L.laneW - p(1), L.brTop - L.wallH, "#000000").opacity(0.1)) // the lane
    // The rug under the main office.
    .child(div().id("office-rug").absolute().left(L.rug.x).top(L.rug.y).w(L.rug.w).h(L.rug.h).bg(C.rug)
      .transition("left", REPACK).transition("width", REPACK).transition("top", REPACK).transition("height", REPACK)
      .child(div().absolute().left(inset).right(inset).top(inset).bottom(inset).border(L.o).border_color(C.rugLine)))
    .when(L.W - L.rug.x - L.rug.w > p(22) && !beside(L, L.props.tank), (e) => e.child(div().id("plant-right").absolute().left(L.W - p(18)).top(L.brTop - p(25)).child(plant(p, L.o))))
    .when(L.rug.x - L.laneW > p(22) && !L.props.plant && !beside(L, L.props.cat), (e) => e.child(div().id("plant-left").absolute().left(L.laneW + p(4)).top(L.brTop - p(25)).child(plant(p, L.o))));
}

// Whether a play corner prop stands beside the desks (not in the break room).
const beside = (L, prop) => Boolean(prop && prop.y < L.brTop);

export function bookcase(L, x, y) {
  const p = L.p, o = L.o, spines = ["#d9604c", "#4f8fc0", "#6fae5b", "#e0a13c", "#e6dfd0", "#a56bb5"];
  return box(o, x, y, p(18), p(21), C.frontLo).children([0, 1].map((r) => rect(p(1), p(1 + r * 9.5), p(16) - 2 * o, p(8.5), C.trim)
    .children(Array.from({ length: 6 }, (_, i) => {
      const n = hash(`book${r}:${i}`), h = 5 + (n % 3);
      return n % 7 === 0 ? null : rect(p(0.5 + i * 2.4), p(8.5 - h), p(2), p(h), spines[(n >>> 5) % spines.length]);
    }).filter(Boolean))));
}

// The whiteboard the lead presents the plan on, 22 x 14 art pixels plus legs.
export function whiteboard(L, x, y) {
  const p = L.p, o = L.o;
  return div().absolute().left(x).top(y).w(p(22)).h(p(20))
    .child(rect(p(3), p(13), p(1), p(7), C.line)).child(rect(p(18), p(13), p(1), p(7), C.line))
    .child(box(o, 0, 0, p(22), p(14), C.white)
      .child(rect(p(2), p(2), p(8), p(1), C.red)).child(rect(p(2), p(5), p(11), p(1), "#4f8fc0")).child(rect(p(2), p(8), p(7), p(1), C.leafLo))
      .child(rect(p(15), p(3), p(4), p(4), C.warn)));
}

// The team leads' room: its own floor, and a glass wall towards the main office. Open on the
// lane side, where everyone walks in. Always drawn, so it can open and close smoothly.
export function leadRoom(t, L) {
  const p = L.p, x = L.laneW, w = L.W - x - 4, h = L.leadH, glass = p(4), pane = p(24), split = L.split ? L.split - x : 0, at = L.aisleY(0) - L.floorTop;
  return div().id("lead-room").absolute().left(x).top(L.floorTop).w(w).h(h).overflow_hidden().opacity(h ? 1 : 0)
    .transition("height", REPACK).transition("opacity", REPACK)
    .child(div().absolute().left(0).right(0).top(0).bottom(glass).bg(C.gold).opacity(0.13))
    .child(div().absolute().left(0).right(0).top(0).bottom(glass).border(L.o).border_color(C.rugLine).opacity(0.7))
    .child(div().absolute().left(0).bottom(0).w(w).h(glass).bg(C.glass).opacity(0.3))
    .children(Array.from({ length: Math.floor(w / pane) + 1 }, (_, i) => div().absolute().left(i * pane).bottom(0).w(L.o).h(glass).bg(C.desk)))
    .child(div().absolute().left(0).bottom(glass).w(w).h(L.o * 2).bg(C.desk))
    .when(w > p(90), (e) => e.child(div().absolute().left(w - p(16)).bottom(glass + p(3)).w(p(12)).h(p(22)).child(plant(p, L.o))))
    // Room beside the leads' desks makes the left part a meeting room, behind a glass wall with a gap.
    .when(split > 0, (e) => e
      .child(div().absolute().left(L.o).top(L.o).bottom(glass).w(split).bg(C.blue).opacity(0.16))
      .children([[0, at - p(10)], [at + p(2), h - glass - at - p(2)]].map(([y, len]) => div().absolute().left(split).top(y).w(p(2)).h(Math.max(0, len)).bg(C.glass).border(L.o).border_color(C.desk)))
      .when(split > p(84), (e) => e.child(h_flex().absolute().left(p(32)).top(p(2)).px(5).h(L.text + 6).bg(C.board).border(1).border_color(C.blue).items_center().child(type(L.text, "#cfe6fb").child("MEETING ROOM")))))
    .child(whiteboard(L, L.boardX - L.laneW, Math.max(p(1), at - p(20))))
    // A narrow office has no room for the sign above the desk; the star on the name plate says it.
    .when(!(split && w - split < p(60) && at < p(26)), (e) => e.child(h_flex().absolute().right(36).top(p(2)).px(5).h(L.text + 6).bg(C.board).border(1).border_color(C.gold).items_center()
      .child(type(L.text, C.goldText).child(split && w - split < 120 * L.big ? "★ LEAD" : "★ TEAM LEAD"))));
}

// A potted plant, 12 x 22 art pixels.
export function plant(p, o) {
  return div().relative().w(p(12)).h(p(22))
    .child(div().absolute().left(0).top(0).w(p(12)).h(p(15)).loop("left", { from: 0, to: Math.max(1, p(0.6)), period: 3200 })
      .child(box(o, p(0), p(5), p(5), p(7), C.leafLo))
      .child(box(o, p(7), p(4), p(5), p(7), C.leafLo))
      .child(box(o, p(3), p(0), p(6), p(14), C.leaf))
      .child(rect(p(5), p(3), p(1), p(8), C.leafLo)))
    .child(box(o, p(2), p(13), p(8), p(9), C.pot))
    .child(rect(p(2) + o, p(19), p(8) - 2 * o, p(2), C.potLo));
}

// ---------------------------------------------------------------- wall

// st = { minute, doorOpen, punching, outside, statusText, statusWarn, dark, doom, boardW }
export function wall(t, L, st) {
  const k = L.k, o = L.ko, dark = st.dark ?? true;
  const dado = Math.round(L.wallH * 0.66), trim = Math.max(2, k(2));
  const winW = k(20), winH = k(17), step = winW + k(5);
  const winStart = L.clockX + L.clockW + k(6);
  const space = L.W - winStart - L.signW - 14 - (st.boardW ? st.boardW + 8 : 0);
  const windows = Math.max(0, Math.min(12, Math.floor((space + k(5)) / step)));
  const doorTop = L.wallH - L.doorH, slat = k(12);

  return div().absolute().left(0).top(0).w(L.W).h(L.wallH + 2)
    .child(rect(0, 0, L.W, dado, C.wall))
    .child(rect(0, dado, L.W, L.wallH - dado, C.dado))
    .children(Array.from({ length: Math.ceil(L.W / slat) }, (_, i) => rect(i * slat, dado, o, L.wallH - dado, C.trim).opacity(0.6)))
    .child(rect(0, dado - o, L.W, trim, C.trim))
    .child(rect(0, L.wallH - trim, L.W, trim, C.trim))
    // Door: dark doorway, and a leaf that swings narrow while someone walks through.
    .child(box(o, L.doorX - k(1), doorTop - k(1), L.doorW + 2 * k(1), L.doorH + k(1), C.trim))
    .child(rect(L.doorX, doorTop, L.doorW, L.doorH, dark ? "#141a2e" : "#bfe3c4"))
    .child(div().id("office-door").absolute().left(L.doorX).top(doorTop).h(L.doorH).w(st.doorOpen ? Math.max(3, k(3)) : L.doorW).overflow_hidden()
      .transition("width", { duration: 260, easing: "ease-out" }).bg("#a5663c").border(o).border_color(C.line)
      .child(box(o, k(3), k(4), k(9), k(11), dark ? "#1f3158" : "#8ec5ea"))
      .child(rect(k(12), k(17), k(2), k(2), C.lamp)))
    .when(st.outside > 0, (e) => e.child(h_flex().id("office-out").absolute().left(L.doorX).top(1).px(3).h(L.text + 3)
      .bg(C.paper).items_center().tooltip("Stepped outside").child(type(L.text, C.ink).child(`${st.outside} out`))))
    // Time clock: the time, the card slot and a lamp that blinks while someone punches.
    .child(box(o, L.clockX, k(5), L.clockW, k(16), "#d8b98a")
      .child(h_flex().absolute().left(k(1)).right(k(1)).top(k(1)).h(L.text + 2).bg("#16281f").items_center().justify_center()
        .child(type(L.text, C.ok).child(st.minute ?? "")))
      .child(div().absolute().left(k(3)).bottom(k(2)).w(k(6)).h(Math.max(2, k(1))).bg(C.line))
      .child(div().absolute().right(k(2)).bottom(k(1.5)).w(k(2)).h(k(2)).bg(C.red)
        .when(Boolean(st.punching), (e) => e.loop("opacity", { from: 0.2, to: 1, period: 300 }))))
    .children(Array.from({ length: windows }, (_, i) => wallWindow(L, winStart + i * step, k(5), winW, winH, i, dark, st.doom)))
    // The OFFICE sign, hanging on two cords.
    .children([0.2, 0.8].map((f) => rect(Math.round(L.W - 6 - L.signW * f), 0, o, 6, C.line)))
    .child(v_flex().absolute().right(6).top(6).w(L.signW).h(46 * L.big).px(5).bg(C.board).border(o).border_color(C.line).items_center().justify_center().gap(4)
      .child(type(L.text, C.goldText).font_bold().child("OFFICE"))
      .child(h_flex().w_full().justify_center().items_center().gap(4)
        .child(div().flex_none().w(5 * L.big).h(5 * L.big).bg(st.statusWarn ? C.red : C.ok))
        .child(type(L.signW > 250 && (st.statusText ?? "").length < 24 ? 22 : 11, st.statusWarn ? "#ffb3a8" : C.cream).min_w(0).truncate().child(st.statusText ?? ""))));
}

// How wide the usage board can be on this wall (0: no room).
export function boardWidth(L) {
  const room = L.W - (L.clockX + L.clockW + 6) - L.signW - 14, g = L.big;
  return room < 92 * g ? 0 : Math.round(clamp(room * 0.45, Math.min(room, 120 * g), (g > 1 ? 340 : 190)));
}

// The AI usage board on the wall, left of the sign: a bar per limit, a tick where its
// alert is. rows = [{ label, used, at, on, left }], used null when unknown, left = time to the reset;
// note: shown instead of the rows (nothing connected, or no numbers yet).
export function usageBoard(t, L, w, rows, note, name) {
  const o = L.ko, g = L.big, label = 26 * g, num = 28 * g, bh = 6 * g;
  const time = w >= 165 * g ? 20 * g : 0;
  const barW = w - 2 * o - 10 - label - 8 - num - (time ? time + 4 : 0);
  const color = (r) => (r.used == null ? C.grey : r.on && r.used >= r.at ? C.red : r.used >= r.at - 15 ? C.warn : C.blue);
  return v_flex().id("usage-board").absolute().right(6 + L.signW + 8).top(6).w(w).h(46 * g).px(5).py(1).justify_between()
    .bg(C.board).border(o).border_color(C.line).cursor_pointer().hover((s) => s.border_color(C.rugLine))
    .child(type(11 * g, C.goldText).child(w > 112 * g ? `${name.toUpperCase()} USAGE` : name.toUpperCase()))
    .children(note ? [type(11 * g, C.cream).w_full().h(26 * g).child(note)] : rows.map((r) => h_flex().w_full().h(13 * g).gap(4).items_center()
      .child(type(11 * g, C.cream).flex_none().w(label).child(r.label))
      .child(div().relative().flex_none().w(barW).h(bh).bg("#221526").overflow_hidden()
        .child(rect(0, 0, Math.max(0, barW * Math.min(100, r.used ?? 0) / 100), bh, color(r))
          .id(`usage-${r.label}`).transition("width", { duration: 600, easing: "ease-out" })
          .when(r.on && r.used != null && r.used >= r.at, (e) => e.loop("opacity", { from: 0.5, to: 1, period: 700 })))
        .when(r.on, (e) => e.child(rect(Math.round(barW * r.at / 100) - 1, 0, 2, bh, C.white))))
      .child(type(11 * g, r.used == null ? C.grey : color(r) === C.blue ? C.white : color(r)).flex_none().w(num).text_right()
        .child(r.used == null ? "--" : `${Math.round(r.used)}%`))
      .when(time > 0, (e) => e.child(type(11 * g, C.grey).flex_none().w(time).text_right().child(r.left ?? "")))));
}

// The same board with several AIs: a row each, its two limits side by side with a thin bar under
// the number. ais = [{ name, main: the one the alerts follow, rows: see usageBoard }].
export function usageTable(t, L, w, ais) {
  const o = L.ko, g = L.big, name = 36 * g, cell = Math.floor((w - 2 * o - 10 - name - 8) / 2);
  const color = (r) => (r.used == null ? C.grey : r.on && r.used >= r.at ? C.red : r.used >= r.at - 15 ? C.warn : C.blue);
  const line = (h, first, cells) => h_flex().w_full().h(h * g).gap(4).items_center().child(first.flex_none().w(name)).children(cells);
  return v_flex().id("usage-board").absolute().right(6 + L.signW + 8).top(6).w(w).h(46 * g).px(5).justify_between()
    .bg(C.board).border(o).border_color(C.line).cursor_pointer().hover((s) => s.border_color(C.rugLine))
    .child(line(12, type(11 * g, C.goldText).child("USAGE"), ["5h", "week"].map((x) => type(11 * g, C.grey).flex_none().w(cell).text_right().child(x))))
    .children(ais.map((a) => line(15, type(11 * g, a.main ? C.goldText : C.cream).child(a.name), a.rows.map((r) => div().relative().flex_none().w(cell).h(15 * g)
      .child(type(11 * g, r.used == null ? C.grey : color(r) === C.blue ? C.white : color(r)).w(cell).text_right().child(r.used == null ? "--" : `${Math.round(r.used)}%`))
      .child(rect(0, 12 * g, cell, 2 * g, "#221526"))
      .child(rect(0, 12 * g, Math.max(0, cell * Math.min(100, r.used ?? 0) / 100), 2 * g, color(r))
        .id(`usage-${a.name}-${r.label}`).transition("width", { duration: 600, easing: "ease-out" })
        .when(r.on && r.used != null && r.used >= r.at, (e) => e.loop("opacity", { from: 0.5, to: 1, period: 700 })))))));
}

// A window: clouds drifting by day, twinkling stars by night, fire at the end of the world.
function wallWindow(L, x, y, w, h, i, dark, doom) {
  const k = L.k, o = L.ko, f = Math.max(1, k(1));
  let el = box(f, x, y, w, h, doom ? "#6e1616" : dark ? "#1d2b52" : "#8ec5ea").border_color("#b87a4a").overflow_hidden();
  if (doom) {
    el = el.child(rect(0, Math.round(h * 0.45), w, h, "#d9541e").loop("opacity", { from: 0.5, to: 1, period: 900 + i * 130 }))
      .child(rect(0, Math.round(h * 0.7), w, h, "#ff9f43").loop("opacity", { from: 0.4, to: 0.9, period: 700 + i * 90 }));
  } else if (dark) {
    if (i === 0) el = el.child(rect(w - k(8), k(2), k(4), k(4), "#f3e7b8"));
    el = el.children([0, 1, 2].map((j) => rect((k(2) + j * k(6) + i * k(3)) % (w - k(4)), k(1.5) + ((j * k(5) + i * k(3)) % (h - k(5))), f, f, "#f5f0c8")
      .loop("opacity", { from: 0.2, to: 1, period: 1800 + j * 700 + i * 300 })));
  } else {
    if (i === 0) el = el.child(rect(w - k(8), k(2), k(4), k(4), "#ffd866"));
    el = el.child(div().absolute().top(k(3) + (i % 2) * k(4)).w(k(8)).h(k(2.5)).bg("#ffffff").opacity(0.9)
      .loop("left", { from: -k(8), to: w, period: 14000 + i * 3000, easing: "linear" }));
  }
  return el.child(rect(Math.round(w / 2) - f - Math.round(f / 2), 0, f, h, "#b87a4a"))
    .child(rect(0, Math.round(h / 2) - f - Math.round(f / 2), w, f, "#b87a4a"));
}

// ---------------------------------------------------------------- break room

// st = { drinking, use: Set<"fridge" | "micro" | "coffee"> (what someone is using right now) }
export function breakroom(t, L, st) {
  const p = L.p, o = L.o, y0 = L.brTop, tile = p(10);
  const tiles = [];
  for (let y = y0 + p(4), r = 0; y < L.sceneH; y += tile, r++) {
    for (let x = (r % 2) * tile; x < L.W; x += tile * 2) tiles.push(rect(x, y, tile, tile, C.tileB));
  }
  return layer(L)
    .child(rect(0, y0, L.W, L.sceneH - y0, C.tileA))
    .children(tiles)
    .child(box(o, L.laneW, y0 - p(1), L.W - L.laneW, p(4), C.front))
    .child(rect(L.laneW, y0 - p(1) + o, L.W - L.laneW, o, C.desk))
    .when(L.W > 260, (e) => e.child(h_flex().absolute().left(L.tableX).top(y0 - p(1)).px(6).h(L.text + 6).bg(C.board).border(1).border_color(C.line)
      .items_center().child(type(L.text, C.cream).child("BREAK ROOM"))))
    .children(cooler(L, L.coolerX, L.hallY - p(23), st))
    .children(fridge(L, L.fridgeX, y0 + p(4), st))
    // The reading corner: a bookcase against the back wall, the couch in front.
    .when(L.caseX > L.laneW + p(12), (e) => e.child(bookcase(L, L.caseX, y0 + p(4))))
    .when(L.couch, (e) => e.child(sofa(L, L.couchX, L.couchTop)))
    .when(L.couch && L.W - L.couchX > p(52) && !(L.props.cat && !beside(L, L.props.cat)), (e) => e.child(div().absolute().left(L.couchX + p(37)).top(L.sceneH - p(24)).child(plant(p, o))));
}

// The water cooler, its top left corner at (x, y); bubbles rise faster while someone drinks.
export function cooler(L, x, y, st) {
  const p = L.p, o = L.o;
  return [
    box(o, x, y + p(10), p(10), p(13), C.white).child(rect(p(3), p(2), p(3), p(2), C.blue)),
    box(o, x + p(1), y, p(8), p(11), "#6fb1e6").child(rect(p(1), p(1), p(1), p(6), "#b5dcf7"))
      .children([0, 1].map((i) => div().absolute().left(p(2.5 + i * 2)).w(p(1)).h(p(1)).bg("#e6f4ff")
        .loop("top", { from: p(8), to: p(1), period: st?.drinking ? 700 + i * 250 : 2600 + i * 900, easing: "ease-in" }))),
  ];
}

// The fridge: lit shelves inside, behind a door that swings to the right.
export function fridge(L, x, y, st) {
  const p = L.p, o = L.o, w = L.fridgeW, h = p(22), open = Boolean(st?.use?.has("fridge"));
  return [
    div().id("fridge-glow").absolute().left(x - p(6)).top(y - p(5)).w(w + p(14)).h(h + p(8)).rounded_full().bg("#fff3c4")
      .opacity(open ? 0.2 : 0).transition("opacity", FADE),
    box(o, x, y, w, h, "#fff3c4")
      .children([6, 13].map((v) => rect(0, p(v), w, o, "#c9b98a")))
      .children([["#4f8fc0", 2, 2], ["#e08a5a", 6, 3], [C.leaf, 2, 9], [C.white, 7, 9], ["#d9604c", 3, 16]].map(([c, fx, fy]) => rect(p(fx), p(fy), p(3), p(fy === 2 ? 4 : 3), c))),
    div().id("fridge-door").absolute().left(open ? x + w - o : x).top(y).w(open ? p(5) : w).h(h).overflow_hidden()
      .transition("left", DOOR).transition("width", DOOR).bg("#e6dfd0").border(o).border_color(C.line)
      .child(rect(0, p(8), w, o, C.line))
      .child(rect(p(9.5), p(3), p(1), p(3), C.grey)).child(rect(p(9.5), p(11), p(1), p(5), C.grey))
      .child(rect(p(2), p(2), p(2), p(2), C.red)).child(rect(p(4.5), p(3), p(2), p(2), C.warn)),
  ];
}

export function sofa(L, x, y) {
  const p = L.p, o = L.o, c = "#c9584a", lo = "#a84438";
  return div().absolute().left(x).top(y).w(p(34)).h(p(17))
    .child(box(o, p(2), 0, p(30), p(10), c))
    .child(box(o, p(3), p(7), p(28), p(8), lo)).child(rect(p(17), p(7) + o, o, p(5), C.line))
    .child(box(o, 0, p(4), p(5), p(11), c)).child(box(o, p(29), p(4), p(5), p(11), c))
    .child(rect(p(2), p(15), p(3), p(2), C.line)).child(rect(p(29), p(15), p(3), p(2), C.line));
}

// The counter: microwave, cutting board, coffee machine. Its own layer, because whoever is
// preparing food stands behind it.
export function counter(t, L, st) {
  const p = L.p, o = L.o, w = p(47), top = L.counterTop;
  const heating = Boolean(st?.use?.has("micro")), brewing = Boolean(st?.use?.has("coffee"));
  return div().id("office-counter").absolute().left(L.counterX).top(top).w(w).h(p(13))
    .child(box(o, p(1), p(2), w - p(2), p(11), C.front)).child(rect(p(1) + o, p(11), w - p(2) - 2 * o, p(1), C.frontLo))
    .child(box(o, 0, 0, w, p(4), C.desk)).child(rect(o, o, w - 2 * o, o, C.deskHi))
    .child(div().id("micro-glow").absolute().left(-p(1)).top(-p(12)).w(p(17)).h(p(16)).rounded_full().bg(C.lamp).opacity(heating ? 0.25 : 0).transition("opacity", FADE))
    .child(box(o, p(2), -p(8), p(13), p(8) + o, C.monitor)
      .child(rect(p(1), p(1), p(7), p(5), C.off)
        .child(div().id("micro-light").size_full().bg(C.warn).opacity(heating ? 1 : 0).transition("opacity", FADE)
          .child(div().absolute().top(p(2.5)).w(p(3)).h(p(1.5)).bg("#e08a5a").loop("left", { from: p(0.5), to: p(3.5), period: 900 }))))
      .child(rect(p(9.5), p(1), p(2), p(1.5), heating ? C.ok : C.grey)).child(rect(p(9.5), p(4), p(2), p(1), C.grey)))
    // Cutting board.
    .child(box(o, p(18), -p(1.5), p(13), p(2.5), "#e3b983"))
    .child(rect(p(20), -p(3), p(3), p(2), C.red)).child(rect(p(24), -p(2.5), p(3), p(1.5), C.leaf)).child(rect(p(28.5), -p(5), p(1), p(4), C.white))
    // Coffee machine. The steam rises from the cup, in front of the machine, so it never leaves
    // the break room. Brewing: green light, coffee pouring, the whole thing rattling.
    .child(div().absolute().left(p(36)).top(-p(9)).w(p(8)).h(p(9) + o)
      .when(brewing, (e) => e.loop("left", { from: p(36) - Math.max(1, p(0.3)), to: p(36) + Math.max(1, p(0.3)), period: 120 }))
      .child(box(o, 0, 0, p(8), p(9) + o, "#322b40")
        .child(rect(p(1), p(1), p(1.5), p(1.5), brewing ? C.ok : C.red)).child(rect(p(3.5), p(1), p(3), p(1), C.grey))
        .children([0, 1].map((i) => div().absolute().left(p(2.2 + i * 1.8)).top(0).w(p(1)).h(p(6)).loop("opacity", { from: 0.85, to: 0.1, period: (brewing ? 700 : 1500) + i * 300 })
          .child(div().absolute().left(0).w(p(1)).h(p(1)).bg("#d8d2dc").loop("top", { from: p(5), to: p(2.5), period: (brewing ? 700 : 1500) + i * 300, easing: "ease-out" }))))
        .when(brewing, (e) => e.child(div().absolute().left(p(3)).top(p(2.5)).w(p(1)).bg("#a0683c").loop("height", { from: p(2), to: p(3.5), period: 320 })))
        .child(rect(p(2), p(5.5), p(3), p(2.5), C.white))));
}

export function lunchChair(t, L, i) {
  const p = L.p;
  return box(L.o, Math.round(L.seatX(i)) - p(7), L.tableTop - p(12), p(14), p(14), C.chair).child(rect(0, 0, p(14), p(1), C.chairHi));
}

// eaters: Map<seat index, { skin }>; occupied seats get a meal and busy hands.
export function lunchTable(t, L, eaters) {
  const p = L.p, o = L.o, w = L.tableW;
  return div().absolute().left(L.tableX).top(L.tableTop).w(w).h(p(14))
    .child(box(o, p(3), p(4), p(3), p(10), C.front)).child(box(o, w - p(6), p(4), p(3), p(10), C.front))
    .child(box(o, 0, 0, w, p(5), C.desk)).child(rect(o, o, w - 2 * o, o, C.deskHi))
    .children(Array.from({ length: L.seats }, (_, i) => {
      const who = eaters?.get(i);
      if (!who) return null;
      return div().absolute().left(Math.round(L.seatX(i) - L.tableX) - p(6)).top(-p(2)).w(p(12)).h(p(5))
        .child(rect(p(3), p(0), p(6), p(2), "#e08a5a"))
        .child(box(o, p(1), p(1.5), p(10), p(2.5), C.white))
        .child(div().absolute().left(-p(1)).w(p(2.5)).h(p(2.5)).bg(who.skin).border(o).border_color(C.line).loop("top", { from: p(1), to: -p(2), period: 700 }))
        .child(div().absolute().left(p(10.5)).w(p(2.5)).h(p(2.5)).bg(who.skin).border(o).border_color(C.line).loop("top", { from: -p(1), to: p(1.5), period: 900 }));
    }).filter(Boolean));
}

// ---------------------------------------------------------------- desks

// A desk chair centered on cx; slides when desks re-pack.
export function chair(t, L, { id, cx, r, occupied, away }) {
  const p = L.p;
  return div().id(id).absolute().left(Math.round(cx) - p(8)).top(L.deskTop(r) - p(13)).w(p(15)).h(p(14))
    .bg(C.chair).border(L.o).border_color(C.line)
    .transition("left", REPACK).transition("top", REPACK).transition("opacity", FADE).opacity(away ? 0 : 1)
    .child(rect(0, 0, p(15) - 2 * L.o, p(1), C.chairHi))
    .when(!occupied, (e) => e.child(rect(p(3), p(5), p(8), p(5), "#4d3e58")));
}

// d = { id, x, r, w, bottom, plateText, status, statusColor, hasAgent, active, typing, away,
//       focused, onScreen, lead, item, skin, showName,
//       stage: "full" | "table" | "panel" | "hidden" (see deskStage), packing, packed }
// Everything on and under a desk but the name plate, d.w wide.
export function deskBody(t, L, d) {
  const p = L.p, o = L.o;
  const wd = d.w, mid = Math.round(wd / 2), dw = p(DESK_W);
  const typing = Boolean(d.typing), away = Boolean(d.away), blocked = d.status === "blocked" && !away;

  // One small thing on the left of each desk.
  const decor = {
    plant: () => div().absolute().left(-p(17)).top(-p(10)).w(p(8)).h(p(11))
      .child(box(o, 0, p(1), p(4), p(6), C.leafLo)).child(box(o, p(3), 0, p(4), p(7), C.leaf)).child(box(o, p(1), p(6), p(5), p(5), C.pot)),
    mug: () => div().absolute().left(-p(15)).top(-p(3.5)).w(p(6)).h(p(5))
      .child(box(o, p(4), p(1), p(2), p(2.5), C.white)).child(box(o, 0, 0, p(5), p(5), C.white)),
    books: () => div().absolute().left(-p(18)).top(-p(5)).w(p(9)).h(p(6))
      .child(rect(p(1), 0, p(7), p(2), "#e0a13c")).child(rect(p(1.5), p(2), p(7), p(2), "#4f8fc0")).child(rect(0, p(4), p(8.5), p(2), "#d9604c")),
    lamp: () => div().absolute().left(-p(18)).top(-p(10)).w(p(8)).h(p(11))
      .child(rect(-p(5), -p(5), p(17), p(17), C.lamp).rounded_full().loop("opacity", { from: 0.14, to: 0.22, period: 2600 }))
      .child(rect(p(3), p(4), p(1), p(6), C.line)).child(rect(p(1), p(9.5), p(5), p(1), C.line)).child(box(o, 0, 0, p(7), p(4), C.lamp)),
  }[d.item];

  // Setting up and putting away: the things on it fade first, then it folds to a strapped
  // panel, which slides off to the left.
  const full = d.stage === "full", hidden = d.stage === "hidden", flat = hidden || d.stage === "panel";
  const tw = flat ? p(23) : dw, th = flat ? p(9) : L.deskH;
  const part = (name, shown) => div().id(`${d.id}-${name}`).absolute().left(mid).top(0).opacity(shown ? 1 : 0)
    .transition("opacity", FADE).transition("left", REPACK);
  const table = div().id(`${d.id}-top`).absolute().left(mid - Math.round(tw / 2) - (hidden ? p(16) : 0)).top(L.deskH - th).w(tw).h(th).opacity(hidden ? 0 : 1)
    .transition("left", FOLD).transition("width", FOLD).transition("top", FOLD).transition("height", FOLD).transition("opacity", FOLD)
    .child(div().absolute().left(p(2)).right(p(2)).top(p(4)).bottom(0).bg(C.front).border(o).border_color(C.line)
      .child(div().absolute().left(0).right(0).bottom(0).h(p(1)).bg(C.frontLo))
      .when(!flat, (e) => e.child(rect(p(9), p(1.5), p(14), p(4), C.frontLo).opacity(0.7))))
    .child(div().absolute().left(0).right(0).top(0).h(p(5)).bg(C.desk).border(o).border_color(C.line)
      .child(div().absolute().left(0).right(0).top(0).h(o).bg(C.deskHi)))
    .child(div().id(`${d.id}-strap`).absolute().left(Math.round(tw / 2) - p(1)).top(0).bottom(0).w(p(2)).bg(C.line).opacity(flat ? 1 : 0)
      .transition("opacity", FADE).transition("left", FOLD));

  const code = [[1, 6, 2], [3, 4, 1], [5, 7, 3]];
  const monitor = div().absolute().left(p(5)).top(-p(10)).w(p(13)).h(p(11)).bg(C.monitor).border(o).border_color(d.onScreen ? C.lamp : C.line)
    .child(rect(p(1), p(1), p(11) - 2 * o, p(7.5), typing ? C.screen : blocked ? C.red : C.off)
      .when(typing, (e) => e.children(code.map(([y, w, i]) => div().absolute().left(p(1)).top(p(y)).h(Math.max(1, p(1))).bg(C.code)
        .loop("width", { from: p(w * 0.5), to: p(w), period: 900 + i * 370 }))))
      .when(blocked, (e) => e.loop("opacity", { from: 0.6, to: 1, period: 800 })
        .child(rect(p(4.5), p(1), p(1.5), p(3.5), C.white)).child(rect(p(4.5), p(5.5), p(1.5), p(1.2), C.white)))
      .when(!typing && !blocked, (e) => e.child(h_flex().size_full().items_center().justify_center()
        .child(type(L.q < 2 ? 8 : 11, C.grey).child("zz")))));

  const hand = (x, from, to) => div().absolute().left(p(x)).w(p(2.5)).h(p(2.5)).bg(d.skin ?? C.paper).border(o).border_color(C.line)
    .loop("top", { from: p(from), to: p(to), period: 260 });
  return div().relative().w(wd).h(L.deskH)
    .child(table)
    .when(Boolean(decor), (e) => e.child(part("item", full && !d.packing && !d.packed).child(decor())))
    .child(part("screen", full).child(monitor).child(rect(-p(4), p(1.5), p(8), p(1.5), C.monitor)))
    // The cardboard box a leaving worker packs.
    .child(part("box", Boolean(d.packing)).child(div().absolute().left(-p(20)).top(-p(8)).child(movingBox(p, o))))
    // Hands on the keyboard.
    .when(typing, (e) => e.child(div().absolute().left(mid).top(0).child(hand(-4, 0.5, 1.5)).child(hand(1.5, 1.5, 0.5))));

}

// The words on a name plate: one text, or a few that take turns.
export const plateWords = (d) => (e) => (Array.isArray(d.plateText) ? e.frames(d.plateText, 1500) : e.child(d.plateText ?? ""));

export function desk(t, L, d) {
  const wd = d.w, top = L.deskTop(d.r), full = d.stage === "full";
  const plate = h_flex().id(`${d.id}-plate`).w_full().mt(2).justify_center().opacity(full ? 1 : 0).transition("opacity", FADE)
    .child(h_flex().max_w(wd - 2).min_w(0).px(4).gap(4).items_center().h(L.plateH).bg(C.board)
      .border(1).border_color(d.focused || d.lead ? C.gold : C.board)
      .child(div().flex_none().w(5 * L.big).h(5 * L.big).bg(d.hasAgent ? (d.statusColor ?? C.grey) : C.grey)
        .when(d.status === "blocked", (e) => e.loop("opacity", { from: 0.3, to: 1, period: 800 })))
      .when(Boolean(d.showName), (e) => e.child(type(L.text, d.lead ? C.goldText : d.hasAgent && d.active ? C.cream : "#b8a590").min_w(0).truncate().when(true, plateWords(d)))));

  return v_flex().id(d.id).absolute().left(Math.round(d.x)).top(top).w(wd).h(d.bottom - top)
    .transition("left", REPACK).transition("top", REPACK)
    .child(deskBody(t, L, d))
    .child(plate);
}

// An open cardboard box with someone's things sticking out, 14 x 9 art pixels.
function movingBox(p, o) {
  return div().relative().w(p(14)).h(p(9))
    .child(rect(p(3), -p(4), p(3), p(5), C.leaf)).child(rect(p(6.5), -p(3), p(2), p(4), "#d9604c")).child(rect(p(9), -p(2), p(2.5), p(3), "#4f8fc0"))
    .child(box(o, p(1), 0, p(12), p(9), C.card)).child(rect(p(6), o, p(2), p(9) - 2 * o, C.cardLo))
    .child(box(o, -p(0.5), -p(1), p(6), p(2), C.cardHi)).child(box(o, p(8.5), -p(1), p(6), p(2), C.cardHi));
}

// ---------------------------------------------------------------- workers

// A worker, 16 x 24 art pixels, drawn relative so the caller positions it.
// pose: walk | stand | sit | idle | punch | drink | eat | lifted | hide | instruct |
//   reach (an appliance) | wait | chop | pack | present | listen | read | give (hands over a plan) | wave | cheer;
// opts = { blocked, stepMs, crazy, panic, lead, carry: "meal" | "hot" | "plate" | "mug" | "box" | "book" | "plan" }
export function sprite(t, L, look, pose, opts = {}) {
  const p = L.p, o = L.o;
  const { skin, hair, shirt, long } = look;
  const step = per(opts.stepMs ?? STEP_MS);
  const crazy = Boolean(opts.crazy), panic = Boolean(opts.panic), blocked = Boolean(opts.blocked);
  const walking = pose === "walk", lifted = pose === "lifted", drinking = pose === "drink", idle = pose === "idle";
  const hiding = pose === "hide", teaching = pose === "instruct", chopping = pose === "chop", packing = pose === "pack";
  const back = (pose === "reach" || pose === "wait") && !panic; // facing an appliance
  const carry = opts.carry ?? null, holding = carry && !panic;
  const presenting = pose === "present", reading = pose === "read", giving = pose === "give", waving = pose === "wave", cheering = pose === "cheer";
  const scared = panic || lifted || hiding;
  const dy = hiding ? p(6) : reading ? p(3) : 0; // crouching or sitting lowers the head and torso

  const bob = idle ? { from: 0, to: -Math.max(1, p(0.5)), period: 2600 }
    : walking ? { from: 0, to: -p(1), period: per((step / 2) * (crazy ? 0.75 : 1)) }
    : crazy ? { from: 0, to: -p(1), period: 220 }
    : cheering ? { from: 0, to: -p(2), period: 360 }
    : teaching ? { from: 0, to: -Math.max(1, p(0.5)), period: 1040 }
    : pose === "listen" ? { from: 0, to: Math.max(1, p(0.75)), period: 700 } : null;

  // An arm is a sleeve with a hand at its end: hanging (hand below) or raised (hand on top).
  const arm = (x, up, loop, y) => div().absolute().left(p(!look.uma ? x : x < 7 ? x + 0.5 : x - 0.5)).top(p(y ?? (up ? 3 : 12))).w(p(3)).h(p(up ? 9 : 6.5)).bg(x > 7 && look.sleeve2 ? look.sleeve2 : shirt).border(o).border_color(C.line)
    .when(Boolean(loop), (e) => e.loop("top", { ...loop, from: p(loop.from), to: p(loop.to) }))
    .child(div().absolute().left(0).right(0).h(p(2)).bg(look.hand ?? skin).top(up ? 0 : p(6.5) - 2 * o - p(2)));
  const both = lifted || panic || hiding || crazy;
  const leftArm = hiding ? arm(0.5, true, null, 5) : both ? arm(0, true, { from: 1, to: 4, period: panic ? 150 : 240 })
    : cheering ? arm(0.5, true, { from: 3, to: 1, period: 360 }) : giving ? arm(0, true, { from: 8, to: 7, period: 760 })
    : presenting ? arm(0.5, true, { from: 3, to: 6, period: 640 }) : reading ? arm(0.5, false, null, 14)
    : holding || teaching ? arm(0.5, false, null, 11) : packing ? arm(0.5, false, { from: 10, to: 12, period: 520 })
    : arm(1, false, walking ? { from: 11, to: 12.5, period: step } : null);
  const rightArm = hiding ? arm(12.5, true, null, 5) : both ? arm(13, true, { from: 4, to: 1, period: panic ? 170 : 280 })
    : cheering ? arm(12.5, true, { from: 3, to: 1, period: 360 }) : waving ? arm(12.5, true, { from: 1, to: 4, period: 420 })
    : reading ? arm(12.5, false, { from: 14, to: 13, period: 2400 }) : holding ? arm(12.5, false, null, 11)
    : pose === "punch" ? arm(12.5, true) : teaching ? arm(12.5, true, { from: 5, to: 7, period: 520 })
    : back ? arm(12.5, true, pose === "reach" ? { from: 8, to: 9, period: 900 } : null, 9)
    : blocked ? arm(12.5, true, { from: 0, to: 2, period: 500 })
    : drinking ? arm(12, true, { from: 7, to: 5, period: 1400 })
    : chopping ? arm(12, false, { from: 10, to: 12, period: 200 }) : packing ? arm(12.5, false, { from: 12, to: 10, period: 520 })
    : arm(12, false, walking ? { from: 12.5, to: 11, period: step } : null);

  // Uma Musume (look.uma, see packs/uma/): head, body, hair and tail are pictures; arms and legs are drawn here.
  const uma = look.uma, k = (v) => p(v / 2), pic = (name, at = {}) => pack.part(uma, name, k, { flat: L.q < 2, y: dy, ...at });
  const umaTail = () => div().absolute().left(0).top(0).loop("left", { from: 0, to: -Math.max(1, p(0.75)), period: walking ? step * 2 : crazy || scared ? 260 : 1900 }).child(pic("tail"));
  // Legs swing in opposite phase: the second one starts short.
  const leg = (x, flip) => {
    const a = flip ? 4 : 6, b = flip ? 6 : 4, swing = walking ? step : lifted ? 520 : 0;
    return div().absolute().left(p(x)).top(p(18)).w(p(3.5)).h(p(6)).bg(look.legs ?? C.pants).border(o).border_color(C.line)
      .when(swing > 0, (e) => e.loop("height", { from: p(a), to: p(b), period: swing }))
      .child(div().absolute().left(0).right(0).bottom(0).h(p(uma ? 1.5 : 1)).bg(look.shoe ?? C.shoe))
      .when(Boolean(look.thigh), (e) => e.child(div().absolute().left(0).right(0).top(0).h(p(3)).bg(look.thigh)));
  };

  // Eyes: open, shut (idle), or wide with pupils (scared).
  const eye = (x) => scared
    ? rect(p(x - 0.75), p(5), p(2.5), p(3), C.white).child(rect(p(x < 7 ? 1 : 0.5), p(1), p(1), p(1.2), C.line))
    : idle ? rect(p(x - 0.5), p(6.5), p(2), Math.max(1, p(0.8)), C.line)
    : rect(p(x), p(5.5), p(1), p(2), C.line);
  const head = div().absolute().left(p(3)).top(dy).w(p(10)).h(p(11))
    .child(box(o, 0, p(1), p(10), p(10), back ? hair : skin))
    .when(!back, (e) => e
      .child(rect(p(1), p(8), p(1.5), p(1), C.blush)).child(rect(p(7.5), p(8), p(1.5), p(1), C.blush))
      .child(eye(2.5)).child(eye(6.5))
      .when(scared || crazy, (e) => e.child(rect(p(4), p(8.5), p(2), p(1.3), "#7a2a2a")))
      .child(rect(o, p(3), p(2), p(2.5), hair)).child(rect(p(8) - o, p(3), p(2), p(1.5), hair)))
    // Hair: a cap with a raised top, and locks down the sides when long.
    .child(box(o, p(1), 0, p(8), p(3), hair)).child(rect(o, p(1) + o, p(10) - 2 * o, p(3) - o, hair))
    .when(Boolean(long), (e) => e.child(rect(0, p(3), p(1.5), p(10), hair)).child(rect(p(8.5), p(3), p(1.5), p(10), hair)));

  const H = p(24);
  return div().relative().w(p(16)).h(H)
    .when(hiding, (e) => e.loop("left", { from: -1, to: 1, period: 140 }))
    .when(!hiding && Boolean(bob), (e) => e.loop("top", bob))
    .when(Boolean(uma) && !hiding, (e) => e.when(!reading, (e) => e.child(umaTail())).child(pic("behind", { tall: reading ? 44 : null })))
    .when(!reading, (e) => e.child(leg(uma ? 5 : 4.5, false)).child(leg(8, true)))
    .when(reading, (e) => e.children([3.5, 9].map((x) => box(o, p(x), p(20), p(3.5), p(4), look.legs ?? C.pants).child(rect(0, p(3) - o, p(3.5), p(1), look.shoe ?? C.shoe)))))
    .when(!scared || lifted, (e) => e.child(leftArm).child(rightArm))
    .when(!uma, (e) => e.child(box(o, p(4), p(11) + dy, p(8), p(8), shirt).child(div().absolute().left(0).right(0).bottom(0).h(p(1.5)).bg("#000000").opacity(0.15))))
    .when(!uma && !back && !scared, (e) => e.child(rect(p(7), p(11), p(2), p(1), C.white)))
    .child(!uma ? head : div().absolute().left(0).top(0).child(pic(back ? "bodyback" : "body", { tall: hiding ? 36 : null })).child(pic(back ? "headback" : scared || crazy ? "scared" : idle ? "blink" : "head")))
    .when(scared && !lifted, (e) => e.child(leftArm).child(rightArm)) // hands on the head
    // A lead's gold tie, and the clipboard they explain from.
    .when(Boolean(opts.lead) && !hiding && !back, (e) => e.child(uma ? box(o, p(8.75), p(12.5) + dy, p(2.5), p(2.5), C.gold) : box(o, p(6.75), p(11), p(2.5), p(6), C.gold)))
    .when(teaching, (e) => e.child(box(o, -p(3), p(10), p(6), p(8), C.card)
      .child(rect(p(0.75), p(1.5), p(3.5), p(5), C.white)).child(rect(p(1.5), 0, p(2), p(1), C.grey))
      .children([2.5, 3.8, 5].map((y) => rect(p(1.2), p(y), p(2.4), Math.max(1, p(0.5)), C.grey)))))
    .when(giving, (e) => e.child(div().absolute().top(p(5)).loop("left", { from: -p(3), to: -p(4.5), period: 760 }).child(planSheet(p, o))))
    .when(carry === "plan" && !panic, (e) => e.child(div().absolute().left(p(cheering ? 11.5 : 10)).top(p(cheering ? 0 : 12)).when(cheering, (e) => e.loop("top", { from: 0, to: -p(2), period: 360 })).child(planSheet(p, o))))
    .when(drinking && !panic, (e) => e.child(div().absolute().left(p(11)).w(p(3)).h(p(3.5)).bg("#a9d6f5").border(o).border_color(C.line).loop("top", { from: p(8), to: p(6), period: 1400 })))
    // Food on the go, and whatever else they carry.
    .when(chopping, (e) => e.child(rect(p(11.5), p(9), p(1), p(4), C.white)))
    .when(reading, (e) => e.child(box(o, p(2.5), p(15), p(11), p(6), C.white).child(rect(p(5) - o, 0, o, p(6), C.grey))
      .children([1, 2.3, 3.6].map((y) => rect(p(1), p(y), p(3), Math.max(1, p(0.4)), C.grey)))
      .children([1, 2.3, 3.6].map((y) => rect(p(6.2), p(y), p(3), Math.max(1, p(0.4)), C.grey)))
      // A page on its way over.
      .child(div().absolute().left(p(5) - o).top(0).h(p(6) - 2 * o).bg("#e4dccb").loop("width", { from: p(5), to: 0, period: 3400, easing: "ease-in-out" }))))
    .when(carry === "book", (e) => e.child(box(o, p(5), p(13), p(6), p(6), "#4f8fc0").child(rect(p(1), p(1), p(1), p(4), C.lamp))))
    .when(carry === "meal", (e) => e.child(box(o, p(4), p(14), p(8), p(4), C.blue).child(rect(0, 0, p(8), p(1), C.white))))
    .when(carry === "plate" || carry === "hot", (e) => e
      .child(rect(p(5), p(13), p(6), p(2), "#e08a5a")).child(box(o, p(2.5), p(14.5), p(11), p(2), C.white)))
    .when(carry === "hot", (e) => e.children([5, 9].map((x, i) => div().absolute().left(p(x)).w(p(1)).h(p(1)).bg(C.white).opacity(0.7)
      .loop("top", { from: p(12), to: p(8), period: 900 + i * 260, easing: "ease-out" }))))
    .when(carry === "box", (e) => e.child(div().absolute().left(p(1)).top(p(12)).child(movingBox(p, o))))
    .when((carry === "mug" || (idle && !blocked && !crazy)) && !panic, (e) => e.child(box(o, p(10), p(13), p(3.5), p(4), C.white)))
    // Sweat drops flying off a frantic worker: the outer box falls, the drop fades.
    .when(crazy, (e) => e.children([[-p(2), 560], [p(16), 680]].map(([x, period]) => div().absolute().left(x).w(p(1)).h(p(2))
      .loop("top", { from: p(1), to: p(7), period, easing: "ease-in" })
      .child(div().size_full().bg("#8fd3ff").loop("opacity", { from: 1, to: 0.15, period })))));
}

// The training plan: a sheet of paper, 5 x 6 art pixels.
const planSheet = (p, o) => box(o, 0, 0, p(5), p(6), C.white).child(rect(p(0.75), p(0.75), p(3) - o, p(1), C.gold)).children([2.4, 3.6].map((y) => rect(p(0.75), p(y), p(3) - o, Math.max(1, p(0.5)), C.grey)));

// A speech bubble: above the head, or (side) beside it, over the monitor, where it stays clear
// of the name plate behind. frames cycles its text natively.
export function tag(t, L, { text = "", frames = null, bg = C.paper, fg = C.ink, pulse = false, side = false }) {
  const p = L.p, size = L.text, h = size + 6;
  const label = type(size, fg);
  const bubble = h_flex().relative().px(5).h(h).bg(bg).border(1).border_color(C.line).items_center()
    .when(Boolean(pulse), (e) => e.loop("opacity", { from: 0.6, to: 1, period: 700 }))
    .child(frames ? label.min_w(size).text_center().frames(frames, 260) : label.child(text));
  if (side) return div().absolute().left(p(15)).top(-p(2) - Math.round(h / 2)).child(bubble);
  return h_flex().absolute().left(p(8) - 80).top(-h - 3).w(160).justify_center()
    .child(bubble.child(div().absolute().left("50%").bottom(-4).w(4).h(3).ml(-2).bg(bg)));
}

// The punch slip ("IN 9:41"), to the worker's right.
export function slip(t, L, text) {
  return div().absolute().left(L.p(17)).top(L.p(4))
    .child(h_flex().px(5).h(L.text + 6).bg(C.paper).border(1).border_color(C.line).items_center().child(type(L.text, C.ink).child(text)));
}

// ---------------------------------------------------------------- extras

// A friendly sign in the middle of an empty floor.
export function emptyState(t, L) {
  return v_flex().absolute().left(L.laneW).top(L.floorTop).w(Math.max(0, L.W - L.laneW)).h(Math.max(0, L.brTop - L.floorTop))
    .items_center().justify_center()
    .child(v_flex().items_center().gap(4).px(14).py(10).bg(C.board).border(2).border_color(C.rugLine)
      .child(type(11, C.goldText).font_bold().child("No agents yet"))
      .child(type(11, C.cream).child("Start one and someone clocks in")));
}

// The layer a disaster is drawn on; `on` false at its very start and end, so it fades.
function disaster(L, on) {
  return layer(L).id("office-disaster").opacity(on ? 1 : 0).transition("opacity", { duration: 450, easing: "ease-in-out" });
}

// A pulsing warning just under the wall, clear of the usage board.
function alarm(L, text, bg, fg) {
  return h_flex().absolute().left(0).top(L.wallH + 4).w(L.W).justify_center()
    .child(h_flex().max_w(Math.max(60, L.W - 12)).px(8).h(21).bg(bg).border(2).border_color(C.line).items_center()
      .loop("opacity", { from: 0.7, to: 1, period: 500 })
      .child(type(11, fg).font_bold().truncate().child(text)));
}

// The end of the world (weekly limit): a red glow, fires, and meteors in waves. `age` is ms
// since it began. Loops swing back, so meteors fall by transition instead: each wave is drawn
// at the top first, then at its landing spot. The caller redraws at WAVE.fall and WAVE.hit.
export const WAVE = { ms: 1300, fall: 60, hit: 820 };
export function doom(t, L, { text, age, on }) {
  const p = L.p, o = L.o;
  const n = Math.floor(age / WAVE.ms), at = age - n * WAVE.ms;
  const h = L.sceneH - L.wallH;
  const meteors = Array.from({ length: L.W > 500 ? 5 : 3 }, (_, i) => {
    const r = hash(`meteor${n}:${i}`);
    return { x: Math.round((r % 1000) / 1000 * L.W), y: Math.round(L.wallH + ((r >>> 10) % 1000) / 1000 * h * 0.9), i };
  });
  const flame = (x, y, i) => div().absolute().left(x).top(y).w(p(6)).h(p(9))
    .child(div().absolute().left(0).w(p(6)).h(p(7)).bg("#e2571e").loop("top", { from: p(2), to: p(1), period: 260 + (i % 4) * 60 }))
    .child(div().absolute().left(p(i % 2 ? 1 : 3)).w(p(2)).h(p(5)).bg("#e2571e").loop("top", { from: p(0), to: -p(2), period: 300 + (i % 3) * 70 }))
    .child(div().absolute().left(p(1.5)).w(p(3)).h(p(4)).bg(C.warn).loop("top", { from: p(5), to: p(4), period: 220 + (i % 3) * 70 }));
  const fall = { duration: WAVE.hit - WAVE.fall, easing: "ease-in" }, down = at >= WAVE.fall;
  return disaster(L, on).overflow_hidden()
    .child(rect(0, 0, L.W, L.sceneH, "#c1121f").loop("opacity", { from: 0.1, to: 0.26, period: 800 }))
    .children(Array.from({ length: Math.max(4, Math.floor(L.W / p(45))) }, (_, i) => flame((i * p(45) + p(10) + (hash(`fire${i}`) % p(20))) % (L.W - p(6)), L.sceneH - p(9), i)))
    .children(meteors.map(({ x, y, i }) => at >= WAVE.hit ? flame(x - p(3), y - p(6), i)
      : div().id(`meteor-${n}-${i}`).absolute().left(down ? x : Math.round(x + h * 0.35)).top(down ? y : -20).w(p(5)).h(p(5))
        .transition("left", fall).transition("top", fall)
        .child(rect(p(4), -p(3), p(4), p(4), "#ff9f43").opacity(0.5)).child(rect(p(7), -p(6), p(3), p(3), "#ff9f43").opacity(0.3))
        .child(box(o, 0, 0, p(5), p(5), "#ff5a2a").border_color(C.warn))))
    .child(alarm(L, text, C.red, C.white));
}

// The 5-hour earthquake: a warning on the wall and dust shaken off the ceiling.
export function quake(t, L, { text, on }) {
  const dust = [700, 1130, 860, 1300, 780, 1010, 1220, 930, 820, 1160];
  return disaster(L, on)
    .children(dust.map((period, i) => div().absolute().left(Math.round(((i + 0.5) / dust.length) * L.W)).w(L.p(1 + (i % 2))).h(L.p(1 + (i % 2))).bg("#c9b8a8").opacity(0.7)
      .loop("top", { from: L.wallH, to: L.wallH + L.p(30), period, easing: "ease-in" })))
    .child(alarm(L, text, C.warn, C.ink));
}

// Route debugging: each leg as a 2px strip, with dots at its ends.
export function walkDebug(t, L, lines) {
  const els = [];
  const dot = (x, y) => rect(x - 2.5, y - 2.5, 5, 5, C.ok);
  for (const { x1, y1, x2, y2 } of lines ?? []) {
    const dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1);
    els.push(dx >= dy ? rect(Math.min(x1, x2), y1 - 1, Math.max(2, dx), 2, C.ok) : rect(x1 - 1, Math.min(y1, y2), 2, Math.max(2, dy), C.ok));
    els.push(dot(x1, y1), dot(x2, y2));
  }
  return layer(L).opacity(0.7).children(els);
}
