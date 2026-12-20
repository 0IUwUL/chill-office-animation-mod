// V2, the Lamp style ("Lamplight", concept D in design-report.md): the pixel art office in a room whose
// colors follow the time of day, where light says who matters. Whoever needs you sits under a lit
// lamp while the rest goes dim; working desks glow; desks nobody works at are small and dark.
//
// Same exports and arguments as art.js, which it borrows workers and furniture from. Three more are
// its own: `dim` and `plate` (drawn over the desks by main.js) and the layout in geometry-lamp.js.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import * as pixel from "./art.js";

export { FONT, SKIN, HAIR, SHIRTS, DESK_ITEMS, DESK_W, WORK_DOTS, WAVE, hash, lookOf, sprite, tag, slip, counter, doom, quake, walkDebug } from "./art.js";

const { rect, box, layer, type, hash } = pixel;
const DK = "#1d1a2b", FRAME = "#c98b4f", QUIET = "#b9b0c4";
const C = { ...pixel.C, board: DK, trim: "#3b3752" };
const REPACK = { duration: 450, easing: "ease-in-out" };
const FADE = { duration: 400, easing: "ease-in-out" };
const DOOR = { duration: 320, easing: "ease-in-out" };
const WATER = { duration: 600, easing: "ease-out" };
const RUGS = ["#e5c07b", "#6fb0e0", "#c3b1f5", "#8fd08a", "#f0a07a", "#7fd0c8"];

export const palette = () => C;
export const statusColor = (_t, s) => ({ working: C.ok, blocked: C.red, idle: C.warn, done: C.blue })[s] ?? C.grey;

// ---------------------------------------------------------------- time of day

const TIMES = {
  morning: { wall: "#6a566a", low: "#54445a", floor: "#86655a", line: "#75574e", sky: "#f2b58a", sun: "#fff0c2" },
  day: { wall: "#71708c", low: "#5b5974", floor: "#94735c", line: "#82634f", sky: "#8fc7ea", sun: "#fff6d8" },
  evening: { wall: "#463a58", low: "#362d48", floor: "#574552", line: "#4a3a47", sky: "#c0607a", sun: "#ffb45e" },
  night: { wall: "#312c49", low: "#26223a", floor: "#3b344c", line: "#322c42", sky: "#1e2a52", sun: "#e6e8f5" },
};
const STARTS = [[6, "morning", "night"], [10, "day", "morning"], [17, "evening", "day"], [21, "night", "evening"]];
const BLEND = 0.5; // hours a change takes: colors can't animate, but the office redraws every minute

const mix = (a, b, f) => `#${[1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * f).toString(16).padStart(2, "0");
}).join("")}`;

// The room's colors at an hour (0..24).
export function timeColors(hour) {
  const [start, now, before] = [...STARTS].reverse().find(([h]) => hour >= h) ?? [-3, "night", "evening"];
  const f = Math.min(1, (hour - start) / BLEND), a = TIMES[before], b = TIMES[now];
  return { night: now === "night", ...Object.fromEntries(Object.keys(b).map((k) => [k, f < 1 ? mix(a[k], b[k], f) : b[k]])) };
}

// ---------------------------------------------------------------- floor

export function floor(_t, L, st) {
  const p = L.p, c = timeColors(st.hour), lines = [];
  for (let y = L.wallH + p(6); y < L.sceneH; y += p(6)) lines.push(rect(0, y, L.W, L.o, c.line));
  // A color per project, the same one for as long as it is there.
  const colors = new Map();
  for (const { name } of L.rugs) {
    if (colors.has(name)) continue;
    let i = hash(name) % RUGS.length;
    for (let k = 0; k < RUGS.length && [...colors.values()].includes(RUGS[i]); k++) i = (i + 1) % RUGS.length;
    colors.set(name, RUGS[i]);
  }
  const count = new Map();
  return layer(L)
    .child(rect(0, L.wallH, L.W, L.sceneH - L.wallH, c.floor))
    .children(lines)
    .children(L.rugs.map((r) => {
      const nth = count.get(r.name) ?? 0;
      count.set(r.name, nth + 1);
      return div().id(`rug-${r.name}-${nth}`).absolute().left(r.x).top(r.y).w(r.w).h(r.h).overflow_hidden()
        .transition("left", REPACK).transition("top", REPACK).transition("width", REPACK).transition("height", REPACK)
        .child(div().absolute().left(0).top(0).size_full().rounded(p(2.5)).bg(colors.get(r.name)).opacity(0.28))
        .when(r.first && Boolean(r.name), (e) => e.child(type(L.text, C.paper).absolute().left(p(3)).top(p(1)).w(Math.max(0, r.w - p(5))).truncate().child(r.name)));
    }));
}

// The meeting room, behind glass with a gap to walk in by. Narrow views have none: they meet at
// the whiteboard in the break room.
export function leadRoom(_t, L, st) {
  if (!L.meet) return div();
  const p = L.p, { x, y, w, h } = L.meet, f = Math.max(2, p(1)), at = L.meetY - y;
  return div().absolute().left(x).top(y).w(w).h(h)
    .child(rect(0, 0, w, h, C.blue).opacity(0.2))
    .child(rect(0, 0, w, f, FRAME)).child(rect(0, h - f, w, f, FRAME)).child(rect(w - f, 0, f, h, FRAME))
    .child(rect(0, 0, f, at - p(12), FRAME)).child(rect(0, at + p(3), f, h - at - p(3), FRAME))
    .children(slidingDoor(L, "meet", 0, at, st, "#8fb6cf"))
    .child(rect(p(2.5), at - p(17), p(2), p(2), st.meeting ? C.red : C.ok).id("meet-light").tooltip(st.meeting ? "Meeting going on" : "Free"))
    .child(pixel.whiteboard(L, L.boardX - x, L.boardY - y))
    .child(rect(p(34), p(33), p(60), p(14), DK).rounded(p(2))).child(rect(p(35), p(34), p(58), p(11), "#a8764e").rounded(p(1.5)))
    .child(label(L, "MEETING ROOM", "#cfe6fb", C.blue).right(36).top(p(2)));
}

// A door in a side wall at x, where people walk through with their feet at y: it slides up behind
// the wall. The light mat shows the way in.
function slidingDoor(L, id, x, y, st, color) {
  const p = L.p, o = L.o, open = st.doors.has(id), mid = x + p(0.5), post = (top) => rect(mid - p(3.5), top, p(7), p(3), FRAME).border(o).border_color(DK);
  return [
    rect(mid - p(7), y - p(5), p(14), p(6), C.lamp).opacity(0.22), // the mat
    rect(mid - p(1), y - p(12), p(2), p(15), DK).opacity(0.35), // the threshold
    div().id(`door-${id}`).absolute().left(mid - p(2.5)).top(y - p(12)).w(p(5)).h(open ? p(2) : p(15)).transition("height", DOOR).overflow_hidden().bg(color).border(o).border_color(DK)
      .child(div().absolute().left(p(1)).bottom(p(5)).w(p(1.5)).h(p(3)).bg(C.lamp)),
    post(y - p(14.5)), post(y + p(2.5)),
  ];
}

// The doorway of a narrow view's break room, in the wall people walk down through. The door swings
// to its hinge on the left; what is above and beside it is doorframe(), drawn over people.
const doorHeight = (L) => L.p(L.doorTall ? 26 : 9);
function swingDoor(L, st) {
  const p = L.p, o = L.o, h = doorHeight(L), w = p(16), open = st.doors.has("break");
  const tall = (el) => el.top(L.brTop - h).h(h).transition("top", REPACK).transition("height", REPACK);
  return [
    tall(div().id("doorway").absolute().left(0).w(w)).bg("#39465a"),
    rect(p(1), L.brTop + p(1), p(14), p(4), C.lamp).opacity(0.16),
    tall(div().id("door-break").absolute().left(0).w(open ? p(2) : w)).transition("width", DOOR).overflow_hidden().bg("#a9713f").border(o).border_color(C.line)
      .child(div().id("door-glass").absolute().left(p(3)).top(p(3)).w(p(9)).h(p(9)).opacity(L.doorTall ? 1 : 0).transition("opacity", FADE).bg("#8fb6cf").border(o).border_color(C.line))
      .child(div().absolute().left(p(12.5)).bottom(p(L.doorTall ? 10 : 4)).w(p(1.5)).h(p(1.5)).bg(C.lamp)),
  ];
}
export function doorframe(_t, L) {
  if (L.wide) return div();
  const p = L.p, h = doorHeight(L);
  return layer(L)
    .child(div().id("door-post").absolute().left(p(16)).w(p(2)).top(L.brTop - h).h(h + p(1)).transition("top", REPACK).transition("height", REPACK).bg(FRAME).border(L.o).border_color(DK))
    .child(div().id("door-head").absolute().left(-p(1)).w(p(19)).top(L.brTop - h - p(2.5)).h(p(3)).transition("top", REPACK).opacity(L.doorTall ? 1 : 0).transition("opacity", FADE).bg(FRAME).border(L.o).border_color(DK));
}

const label = (L, text, color, edge) => h_flex().absolute().px(5).h(L.text + 6).bg(DK).border(1).border_color(edge).items_center().child(type(L.text, color).child(text));

// ---------------------------------------------------------------- wall

// st adds { hour, needs: [names of who needs you], atWork } to what art.js gets
export function wall(_t, L, st) {
  const k = L.k, o = L.ko, c = timeColors(st.hour), low = k(7), doorTop = L.wallH - L.doorH, winW = L.clockW, winH = Math.round(winW * 0.85), winY = k(4);
  const boardX = L.W - 6 - L.signW - 8 - st.boardW, step = winW + k(6), from = L.clockX + winW + k(6);
  const more = Math.max(0, Math.min(8, Math.floor((boardX - from + k(2)) / step)));
  const sky = (x, i) => {
    const el = box(o, x, winY, winW, winH, st.doom ? "#6e1616" : c.sky).border_color(FRAME);
    if (st.doom) el.child(rect(0, Math.round(winH * 0.5), winW, winH, "#d9541e").loop("opacity", { from: 0.5, to: 1, period: 900 + i * 130 }));
    else {
      if (i === 0) el.child(rect(winW - k(6), k(2), k(3), k(3), c.sun).rounded(o));
      if (c.night) el.children([0, 1, 2].map((j) => rect(k(1.5) + ((j * k(5) + i * k(3)) % (winW - k(4))), k(1.5) + ((j * k(4) + i * k(2)) % (winH - k(4))), o, o, "#f5f0c8").loop("opacity", { from: 0.2, to: 1, period: 1800 + j * 700 + i * 300 })));
      else el.child(div().absolute().top(k(5) + (i % 2) * k(2)).w(k(6)).h(k(1.5)).bg("#ffffff").opacity(0.7).loop("left", { from: -k(6), to: winW, period: 15000 + i * 3000, easing: "linear" }));
    }
    return el.child(rect(Math.round(winW / 2) - o, 0, o, winH, FRAME));
  };
  const need = st.needs ?? [], alert = !need.length && st.statusWarn;
  const big = L.signW > 150 && L.big === 1 ? 1 : L.big;
  const line = (text, color) => type(11 * big, color).max_w(L.signW - 10).truncate().child(text);
  return div().absolute().left(0).top(0).w(L.W).h(L.wallH + 2)
    .child(rect(0, 0, L.W, L.wallH, c.wall)).child(rect(0, L.wallH - low, L.W, low, c.low)).child(rect(0, L.wallH - o, L.W, o + 2, DK))
    .child(rect(L.doorX - o, doorTop - o, L.doorW + 2 * o, L.doorH + o, DK)).child(rect(L.doorX, doorTop, L.doorW, L.doorH, c.sky))
    .child(div().id("office-door").absolute().left(L.doorX).top(doorTop).h(L.doorH).w(st.doorOpen ? Math.max(3, k(2)) : L.doorW).overflow_hidden()
      .transition("width", { duration: 260, easing: "ease-out" }).bg("#a9713f").border(o).border_color(C.line)
      .child(rect(k(2), k(3), k(7), k(7), FRAME)).child(rect(k(8), k(12), k(1.5), k(1.5), C.lamp)))
    .when(st.outside > 0, (e) => e.child(h_flex().id("office-out").absolute().left(L.doorX).top(1).px(3).h(L.text + 3).bg(C.paper).items_center()
      .tooltip("Stepped outside").child(type(L.text, C.ink).child(`${st.outside} out`))))
    // The first window has the time clock under it; its lamp blinks while someone punches.
    .child(sky(L.clockX, 0))
    .child(h_flex().absolute().left(L.clockX).top(winY + winH + 2).w(winW).h(L.text + 3).bg(DK).justify_center().items_center()
      .child(type(L.text, st.punching ? C.lamp : C.paper).child(st.minute ?? "")))
    .when(Boolean(st.punching), (e) => e.child(rect(L.clockX + winW - 4 * L.big, winY + winH + 4, 3 * L.big, 3 * L.big, C.red).loop("opacity", { from: 0.2, to: 1, period: 300 })))
    .children(Array.from({ length: more }, (_, i) => sky(from + i * step, i + 1)))
    // The sign says who needs you, in red, or that all is quiet.
    .child(v_flex().id("office-sign").absolute().right(6).top(6).w(L.signW).h(boardHeight(L)).rounded(3).bg(need.length || alert ? C.red : DK).items_center().justify_center().gap(4)
      .tooltip(st.statusText ?? "")
      .children(need.length ? [line(need.length > 1 ? `${need.length} agents` : need[0], C.white).font_bold(), line(need.length > 1 ? "need you" : "needs you", C.white)]
        : alert ? [line("usage alert", C.white).font_bold(), line((st.statusText ?? "").split(" · ")[0].replace("⚠ ", ""), C.white)]
        : [line(st.atWork ? `${st.atWork} at work` : "nobody at work", C.cream), line("all quiet", C.ok)]));
}

// ---------------------------------------------------------------- usage tanks

const boardHeight = (L) => Math.max(46, Math.min(L.wallH - 14, L.k(23)));
export function boardWidth(L) {
  const room = L.W - (L.clockX + L.clockW + 8) - L.signW - 14;
  return room < 60 ? 0 : Math.min(room, Math.max(162, L.k(118)));
}

// Two tanks per AI, 5 hours and week, filling up to a white line where the alert is. With little
// room an AI gets one number, the higher of its two. ais: see usageTable in art.js.
export function usageTable(_t, L, w, ais) {
  const g = L.big, h = boardHeight(L), size = 11 * g, cw = (w - 4) / ais.length, both = cw >= 78 * g;
  const tw = Math.round(Math.min(h * 0.32, (cw - 10 * g) / 2)), th = h - 2 * size - 6 * g;
  const color = (r) => (r.used == null ? C.grey : r.on && r.used >= r.at ? C.red : r.used >= r.at - 15 ? C.warn : C.blue);
  const num = (r) => (r?.used == null ? "--" : `${Math.round(r.used)}%`);
  const ink = (r) => (!r || color(r) === C.blue ? C.white : color(r));
  const text = (x, y, width, value, c) => h_flex().absolute().left(Math.round(x)).top(y).w(Math.round(width)).h(size + 2).justify_center().child(type(size, c).truncate().child(value));
  const tank = (a, r, x) => {
    const inside = th - 2, level = Math.max(r.used == null ? 0 : 1, Math.round(inside * Math.min(100, r.used ?? 0) / 100));
    return div().absolute().left(Math.round(x)).top(3 * g).w(tw).h(th).rounded(2).bg(C.trim).overflow_hidden()
      .child(div().id(`usage-${a.name}-${r.label}`).absolute().left(1).top(1 + inside - level).w(tw - 2).h(level).transition("top", WATER).transition("height", WATER)
        .child(div().size_full().bg(color(r)).when(r.on && r.used != null && r.used >= r.at, (e) => e.loop("opacity", { from: 0.5, to: 1, period: 700 }))))
      .when(r.used == null, (e) => e.child(rect(Math.round(tw / 2) - 2 * g, Math.round(th / 2), 4 * g, g, C.grey)))
      .when(r.on, (e) => e.child(rect(0, 1 + Math.round(inside * (1 - r.at / 100)), tw, g, C.white)));
  };
  return div().id("usage-board").absolute().right(6 + L.signW + 8).top(6).w(w).h(h).rounded(3).bg(DK).cursor_pointer().hover((s) => s.bg("#2a2640"))
    .children(ais.flatMap((a, i) => {
      const x = 2 + cw * i, mid = x + cw / 2, [five, week] = a.rows, y = h - 2 * size - 2 * g;
      const high = [five, week].filter((r) => r.used != null).sort((p, q) => q.used - p.used)[0];
      const gap = both ? (cw / 2 - tw) / 2 : g;
      return [
        tank(a, five, mid - gap - tw), tank(a, week, mid + gap),
        ...(both ? [text(x, y, cw / 2, `5h ${num(five)}`, ink(five)), text(mid, y, cw / 2, `wk ${num(week)}`, ink(week))] : [text(x, y, cw, num(high), high ? ink(high) : C.grey)]),
        text(x + 1, y + size, cw - 2, a.note && cw > 130 * g ? a.note : a.name, a.main ? C.goldText : C.cream),
      ];
    }));
}
export const usageBoard = (t, L, w, rows, note, name) => usageTable(t, L, w, [{ name, main: true, rows, note }]);

// ---------------------------------------------------------------- break room

export function breakroom(_t, L, st) {
  const c = timeColors(st.hour), f = Math.max(2, L.p(1)), p = L.p, x0 = L.bx, w = L.roomW, y0 = L.brTop, h = L.sceneH - y0 - (L.wide ? p(2) : 0), size = p(8), tiles = [];
  for (let y = 0, r = 0; y < h; y += size, r++) for (let x = (r % 2) * size; x < w; x += size * 2) tiles.push(rect(x, y, size, size, "#465566"));
  return layer(L)
    .child(rect(x0, y0, w, h, "#3f4c5c").overflow_hidden().children(tiles))
    // Its walls: at full screen all round with a sliding door, else along the top with a doorway.
    .when(L.wide, (e) => e.child(rect(x0, y0 - p(1), w, p(1.5), DK)).child(rect(x0, y0, f, L.hallY - p(12) - y0, DK)).child(rect(x0, L.hallY + p(3), f, y0 + h - L.hallY - p(3), DK))
      .child(rect(x0 + w - f, y0, f, h, DK)).child(rect(x0, y0 + h - f, w, f, DK)).children(slidingDoor(L, "break", x0, L.hallY, st, "#a9713f")))
    .when(!L.wide, (e) => e.child(rect(p(17), y0 - p(4), w - p(17), p(4), c.low)).child(rect(p(17), y0 - p(4), w - p(17), p(1), FRAME)).child(rect(0, y0 - L.o, w, L.o * 2, DK)).children(swingDoor(L, st)))
    .when(!L.meet, (e) => e.child(pixel.whiteboard(L, L.boardX, L.boardY)))
    .when(Boolean(L.meet), (e) => e.child(label(L, "BREAK ROOM", C.cream, C.line).left(x0 + p(4)).top(y0 + p(2))))
    .when(L.caseX != null, (e) => e.child(pixel.bookcase(L, L.caseX, L.caseY)))
    .children(pixel.cooler(L, L.coolerX, L.coolerY, st))
    .children(pixel.fridge(L, L.fridgeX, L.fridgeY, st))
    .child(pixel.sofa(L, L.couchX, L.couchTop));
}

// Lunch is eaten standing at the counter.
export const lunchChair = () => div();
export const lunchTable = () => div();

export const emptyState = (t, L) => pixel.emptyState(t, { ...L, W: L.wide ? L.bx : L.W, brTop: L.wide ? L.sceneH : L.brTop });

// ---------------------------------------------------------------- desks

// The light around a desk, the lamp over it, and the chair.
export function chair(_t, L, { id, cx, r, occupied, away, small, status }) {
  const p = L.p, top = L.deskTop(r), need = status === "blocked" && !away, warm = status === "working" && !away;
  const light = (name, shown, els) => div().id(`${id}-${name}`).absolute().left(0).top(0).opacity(shown ? 1 : 0).transition("opacity", FADE).children(els);
  return div().id(id).absolute().left(Math.round(cx)).top(top).w(0).h(0).transition("left", REPACK).transition("top", REPACK)
    .child(light("glow", warm, [rect(-p(18), -p(15), p(36), p(29), C.lamp).rounded(p(4)).opacity(0.16)]))
    .child(light("lamp", need, [
      div().absolute().left(-p(20)).top(-p(17)).w(p(40)).h(p(39)).loop("opacity", { from: 0.7, to: 1, period: 1000 })
        .child(rect(0, 0, p(40), p(39), C.lamp).rounded(p(3)).opacity(0.55)).child(rect(p(4), p(1.5), p(32), p(36), "#fff3cf").rounded(p(3)).opacity(0.55)),
      rect(-p(0.5), -p(22), p(1), p(2), DK), box(L.o, -p(5.5), -p(20), p(11), p(3), C.gold), rect(-p(7), -p(17), p(14), p(2), C.lamp),
    ]))
    .child(div().id(`${id}-seat`).absolute().left(-p(8)).top(-p(13)).w(p(15)).h(p(14)).bg("#5d4a66").border(L.o).border_color(C.line)
      .opacity(away || small ? 0 : 1).transition("opacity", FADE)
      .child(rect(0, 0, p(15) - 2 * L.o, p(1), C.chairHi))
      .when(!occupied, (e) => e.child(rect(p(3), p(5), p(8), p(5), "#4d3e58"))));
}

// Full size for whoever is working, or a small one with the laptop shut.
export function desk(t, L, d) {
  const p = L.p, o = L.o, mid = Math.round(d.w / 2), top = L.deskTop(d.r), gone = d.stage === "hidden" || d.stage === "panel";
  const sw = d.small ? p(28) : p(38);
  return div().id(d.id).absolute().left(Math.round(d.x)).top(top).w(d.w).h(d.bottom - top).transition("left", REPACK).transition("top", REPACK)
    .child(div().id(`${d.id}-full`).absolute().left(0).top(0).w(d.w).h(L.deskH).opacity(d.small ? 0 : 1).transition("opacity", REPACK).child(pixel.deskBody(t, L, d)))
    .child(div().id(`${d.id}-small`).absolute().left(mid - Math.round(sw / 2)).top(p(6.5)).w(sw).h(p(8)).opacity(d.small && !gone ? 1 : 0)
      .transition("left", REPACK).transition("width", REPACK).transition("opacity", REPACK)
      .child(div().absolute().left(p(2)).right(p(2)).top(p(4)).h(p(3.5)).bg("#6f4830").border(o).border_color(C.line))
      .child(div().absolute().left(0).right(0).top(p(1.5)).h(p(3)).bg("#a8764e").border(o).border_color(C.line))
      .child(rect(Math.round(sw / 2) - p(5), 0, p(10), p(1.5), C.monitor)));
}

// Name plates are a layer of their own, above the dimming, so they can always be read.
export function plate(_t, L, d) {
  const p = L.p, need = d.status === "blocked", g = L.big;
  return h_flex().id(`${d.id}-plate`).absolute().left(Math.round(d.x)).top(L.deskTop(d.r) + L.deskH + 2).w(d.w).h(L.plateH).justify_center()
    .opacity(d.stage === "full" ? 1 : 0).transition("opacity", FADE).transition("left", REPACK).transition("top", REPACK)
    .child(h_flex().max_w(d.w - 2).min_w(0).px(p(2)).gap(p(1.5)).items_center().h(L.plateH).bg(need ? C.red : DK)
      .border(1).border_color(need ? "#ffffff" : d.lead || d.focused ? C.gold : DK)
      .child(div().flex_none().w(5 * g).h(5 * g).bg(need ? "#ffffff" : d.hasAgent && !d.away ? d.statusColor : C.grey))
      .when(Boolean(d.showName), (e) => e.child(type(L.text, need ? "#ffffff" : d.lead ? C.goldText : d.active ? C.cream : QUIET).min_w(0).truncate().child(d.plateText ?? ""))));
}

// Everything but the desk that needs you goes dark.
export const dim = (_t, L, on) => rect(0, L.wallH + 2, L.W, L.sceneH - L.wallH, DK).id("office-dim")
  .opacity(on ? (L.wide ? 0.32 : 0.45) : 0).transition("opacity", FADE);
