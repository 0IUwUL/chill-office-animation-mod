// The scenery of the training places (grounds.js): its colors in each style, the endless sliding, and what is drawn
// on each strip in Basic and V1: a track in the countryside and an island beach. V2 has places of its own, see
// scenery-lamp.js. Coordinates are in units (one pixel of the side pictures) unless a name says otherwise.
import { div } from "gpui-kit";

// ---------------------------------------------------------------- colors

const DAY = {
  sky: "#8ec5ea", low: "#cfe8f4", sun: "#ffe08a", cloud: "#ffffff", cloudLo: "#d8e9f4", hill: "#9cc4a8", hillLo: "#84b193",
  leaf: "#6cb056", leafLo: "#4f9142", leafHi: "#8cc76e", trunk: "#74472a", wall: "#efe2c4", seat: "#8c96b8", seatLo: "#76809f", roof: "#c9584a", roofLo: "#a84438",
  turf: "#83b95c", turfB: "#79ae54", turfLo: "#5d9143", turfHi: "#a3d179", rail: "#f7f3ea", railLo: "#cfc7ba",
  dirt: "#bb8f62", dirtLo: "#a0774e", dirtHi: "#d0a679", pave: "#d8bd90", paveLo: "#c4a677", wood: "#d0935a", woodHi: "#e3b07a", woodLo: "#8f5a36",
  far: "#4a94c2", water: "#57a9cf", waterHi: "#8dd0e6", waterLo: "#4898c0", foam: "#f4fcff", isle: "#79b07a",
  sand: "#efd7a2", sandLo: "#dcc087", sandHi: "#fae9bf", wet: "#cdae7c", shell: "#f0a08a", red: "#d9604c", blue: "#4f8fc0", yellow: "#e8b84a", white: "#f7f3ea", metal: "#9aa3b2", rope: "#8a6a48", wind: "#ffffff",
};
// V2 is another place, so it has other things in other colors: city, clay, cinders, slate, deep water, grey-pink sand.
const CITY = {
  cloud: "#f2e6ea", hill: "#8d8fb4", hillLo: "#797ba3", leaf: "#4f8a7c", leafLo: "#3a6b68", wall: "#5d5f80", seat: "#7f86b8", seatLo: "#5f668f", roof: "#d9dce8", roofLo: "#aab0c6",
  turf: "#c0664f", turfB: "#b75e49", turfLo: "#8d4438", dirt: "#746d80", dirtLo: "#5d566b", dirtHi: "#9c94a6", pave: "#a3a4b8", paveLo: "#8788a0",
  far: "#3d6f92", water: "#3a7f99", waterHi: "#7cc0c8", waterLo: "#2f6c87", foam: "#e6f4f6", sand: "#d2b7ab", sandLo: "#bb9d94", sandHi: "#e2cdc2", wet: "#9d8485", trunk: "#5b5470",
};
// The color of the light at each time (white: as it is by day). Same hours as timeColors in art-lamp.js.
const LIGHT = { morning: "#ffe3d2", day: "#ffffff", evening: "#c49a94", night: "#66709e" };
const LOW = { morning: "#ffe0b8", day: "#f3dccd", evening: "#f7b070", night: "#3a4a80" };
const HOURS = [[6, "morning", "night"], [10, "day", "morning"], [17, "evening", "day"], [21, "night", "evening"]], BLEND = 0.5;

export const mix = (a, b, f) => `#${[1, 3, 5].map((i) => {
  const x = parseInt(a.slice(i, i + 2), 16), y = parseInt(b.slice(i, i + 2), 16);
  return Math.round(x + (y - x) * f).toString(16).padStart(2, "0");
}).join("")}`;
const under = (c, light) => `#${[1, 3, 5].map((i) => Math.round((parseInt(c.slice(i, i + 2), 16) * parseInt(light.slice(i, i + 2), 16)) / 255).toString(16).padStart(2, "0")).join("")}`;
const plain = (c, other) => (/^#[0-9a-f]{6}/i.test(c ?? "") ? c.slice(0, 7) : other); // a theme's color, without its opacity
const bright = (c) => [1, 3, 5].reduce((n, i, j) => n + parseInt(c.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][j], 0);

function colors(t, G) {
  const C = G.art.palette(t);
  if (G.style === "basic") {
    // Flat and calmer: the day's colors, part of the way to the theme's background.
    const bg = plain(t.background, "#16181d"), dark = bright(bg) < 128, card = plain(t.popover ?? t.surface, bg), text = plain(t.foreground, "#e6e8ec"), border = plain(t.border, "#444a55");
    const S = Object.fromEntries(Object.entries(DAY).map(([k, c]) => [k, mix(c, bg, dark ? 0.36 : 0.1)]));
    return { ...S, ground: S.turf, plate: card, edge: border, frame: border, name: text, title: text, paper: card, ink: text, meter: mix(card, text, 0.18), ok: "#7fb069", warn: "#d9b45b", red2: S.red, red: plain(t.blocked, "#bf616a"), line: "#00000000", night: false, glow: 0, foam: mix(S.foam, "#ffffff", 0.3) };
  }
  const own = { plate: C.board, edge: C.line, frame: G.style === "lamp" ? C.gold : C.rugLine, name: C.cream, title: C.goldText, paper: C.paper, ink: C.ink, meter: "#00000066", ok: C.ok, warn: C.warn, red2: DAY.red, red: C.red, line: C.line, night: false, glow: 0 };
  if (G.style !== "lamp") return { ...DAY, ...own, ground: DAY.turf };
  const c = G.art.timeColors(G.hour), [start, now, before] = [...HOURS].reverse().find(([h]) => G.hour >= h) ?? [-3, "night", "evening"], f = Math.min(1, (G.hour - start) / BLEND);
  const glows = { morning: 0, day: 0, evening: 0.55, night: 1 }, glow = glows[before] + (glows[now] - glows[before]) * f;
  const light = mix(LIGHT[before], LIGHT[now], f), dusk = Math.max(0, glow * 2 - 1), S = Object.fromEntries(Object.entries({ ...DAY, ...CITY }).map(([k, v]) => [k, mix(under(v, light), "#24305f", dusk * 0.2)]));
  return { ...S, ...own, red2: S.red, sky: mix(c.sky, "#8f8ccc", 0.4 * (1 - glow)), sun: c.sun, low: mix(mix(LOW[before], LOW[now], f), c.sky, 0.25), ground: S.turf, night: now === "night", glow, line: mix(C.line, "#0c0a18", now === "night" ? 0.6 : 0) };
}

// ---------------------------------------------------------------- sliding

const HOLD = 2600, WAKE = 1600, STOP = 1100; // ms: how far ahead a slide is sent, when to send it on, how long stopping takes
const SPAN = 1920; // every pattern repeats after this many units, so a long run can start over unseen
const LIMIT = SPAN * 40;

// A layer whose contents move to the left at v units a second. It is sent to where it will be in a while, and sent on
// before it gets there; so only what is near has to be drawn: from `a` to `b`. New ones are drawn in place once first.
export function slide(P, name, v, { hold = HOLD, wake = WAKE, width = P.W } = {}) {
  const { G, k } = P, now = G.now, all = (G.memo.slides ??= {}), old = all[name];
  const at = (s, t) => s.x + (s.v * (t - s.t)) / 1000;
  let s = old;
  // Drawn too late (a hidden view): it has been standing where it was sent.
  if (s && now > s.last + hold) { s.x = at(s, s.last + hold); s.t = now; }
  if (!s || s.k !== k) s = all[name] = { k, v, t: now, x: old ? at(old, now) : 0, n: (old?.n ?? 0) + 1, fresh: true };
  if (v !== s.v) { s.x = at(s, now) + (v ? 0 : s.v * (STOP / 2000)); s.t = now; s.v = v; }
  if (v && at(s, now) > LIMIT) { s.x = at(s, now) % SPAN; s.t = now; s.n++; s.fresh = true; }
  const from = at(s, now), to = at(s, now + hold);
  const left = -Math.round((s.fresh ? from : to) * k);
  if (v) G.wakeAt(now + (s.fresh ? 16 : wake));
  s.fresh = false;
  s.last = now;
  s.used = true;
  const el = div().id(`${name}-${s.n}`).absolute().left(left).top(0).w(1).h(1).transition("left", v ? { duration: hold, easing: "linear" } : { duration: STOP, easing: "ease-out" });
  return {
    el, a: from - 14, b: to + width / k + 14,
    // draw(n, x) for every tile that can be seen, `wide` units from its left edge; n counts them, the same after a SPAN.
    tiles(period, wide, draw) {
      const out = [], n = SPAN / period;
      for (let i = Math.floor((this.a - wide) / period); i * period < this.b; i++) out.push(...[draw(((i % n) + n) % n, i * period)].flat());
      el.children(out);
      return this;
    },
  };
}
// Forget the layers that weren't drawn: they start afresh when they are back.
export function sweep(memo) {
  for (const [name, s] of Object.entries(memo.slides ?? {})) { if (!s.used) delete memo.slides[name]; s.used = false; }
}

// ---------------------------------------------------------------- the pen

export function paint(t, G, L) {
  // The colors are kept until the theme or, in V2, the minute is another.
  const { k, u } = L, by = `${G.style === "lamp" ? Math.floor(G.hour * 60) : t.background + t.foreground}`, kept = G.memo.colors;
  const S = kept?.by === by ? kept.S : (G.memo.colors = { by, S: colors(t, G) }).S, flat = G.style === "basic", o = Math.max(1, Math.floor(k));
  const box = (x, y, w, h, c) => { const a = u(x), b = u(y); return div().absolute().left(a).top(b).w(Math.max(1, u(x + w) - a)).h(Math.max(1, u(y + h) - b)).bg(c); };
  return {
    G, L, S, k, u, o, flat, night: S.night, W: L.W, H: L.H,
    r: box, // a plain rectangle; b: one with an outline, or in Basic with round corners
    b: (x, y, w, h, c, round = 2) => (flat ? box(x, y, w, h, c).rounded(u(round)) : box(x, y, w, h, c).border(o).border_color(S.line)),
    soft: (el, r) => (flat ? el.rounded(typeof r === "number" && r < 3 ? u(r) : r) : el),
    type: (size, color) => (flat ? div().text_size(size).line_height(`${size + 3}px`).font_semibold().text_color(color).whitespace_nowrap()
      : div().font_family(G.art.FONT).text_size(size).line_height(`${size + 2}px`).text_color(color).whitespace_nowrap()),
    signY: (s) => { const b = L.box[s], first = b.y === 0; return first ? L.base[s] - u(s === "lanes" ? 17 : 20) - Math.round(L.text / 2) : b.y + Math.max(2, u(1)); },
  };
}

export const rnd = (n, salt = 0) => { let h = Math.imul(n + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b); h ^= h >>> 15; h = Math.imul(h, 0xc2b2ae35); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };
// A place of its own, in units; a strip in pixels that cuts off what sticks out.
export const group = (P, x, y, els) => div().absolute().left(P.u(x)).top(P.u(y)).w(1).h(1).children(els);
export const strip = (name, x, y, w, h, bg) => div().id(name).absolute().left(x).top(y).w(w).h(h).overflow_hidden().bg(bg);

// ---------------------------------------------------------------- the sky

export function sky(P, bottom, width) {
  const { r, u, S, G, k } = P, h = bottom / k, w = width / k, lamp = G.style === "lamp", hour = lamp ? G.hour : 12.5, out = [];
  const bands = [[0, 0], [0.36, 0.2], [0.52, 0.4], [0.66, 0.6], [0.78, 0.8], [0.89, 1]];
  bands.forEach(([y, f], i) => out.push(r(0, h * y, w, h * ((bands[i + 1]?.[0] ?? 1) - y) + 1, mix(S.sky, S.low, f))));
  if (S.night) for (let i = 0; i < Math.min(18, Math.round(w / 18)); i++) {
    const size = rnd(i, 3) > 0.8 ? 2 : 1;
    out.push(r(rnd(i) * w, 3 + rnd(i, 1) * h * 0.6, size, size, "#f5f0c8").loop("opacity", { from: 0.15, to: 1, period: 1800 + Math.round(rnd(i, 2) * 3000) }));
  }
  // The sun goes over from left to right; at night the moon is up.
  const f = S.night ? 0.3 : Math.max(0, Math.min(1, (hour - 5.5) / 15.5)), up = S.night ? 0.8 : Math.sin(f * Math.PI), x = w * (0.1 + f * 0.62), size = S.night ? 13 : 17, y = Math.max(size * 0.75, h * (0.8 - 0.62 * up));
  const disc = (x, y, d, c, a) => (P.flat ? [r(x - d / 2, y - d / 2, d, d, c).rounded_full().opacity(a)] : [r(x - d / 2, y - d / 4, d, d / 2, c), r(x - d / 4, y - d / 2, d / 2, d, c), r(x - d * 0.4, y - d * 0.4, d * 0.8, d * 0.8, c)].map((e) => e.opacity(a)));
  if (P.flat) out.push(r(x - size, y - size, size * 2, size * 2, S.sun).rounded_full().opacity(0.25)); else out.push(r(x - size * 0.9, y - size * 0.9, size * 1.8, size * 1.8, S.sun).rounded(u(size)).opacity(S.night ? 0.12 : 0.22));
  out.push(...disc(x, y, size, S.sun, 1));
  if (S.night) out.push(r(x - 2, y - 3, 3, 3, mix(S.sun, S.sky, 0.25)), r(x + 2, y + 1, 2, 2, mix(S.sun, S.sky, 0.25)));
  P.sun = x;
  // Clouds, always drifting; a minute ahead, so they hardly cost a render.
  const cloud = (name, v, period, top, scale, a) => slide(P, name, v, { hold: 60000, wake: 45000, width }).tiles(period, 60, (n, x) => {
    const s = scale * (0.75 + rnd(n, 5) * 0.5), cx = x + rnd(n, 6) * (period - 70), y = h * (top + rnd(n, 7) * 0.22), e = (a0, b0, c0, d0, c) => (P.flat ? r(cx + a0 * s, y + b0 * s, c0 * s, d0 * s, c).rounded_full() : r(cx + a0 * s, y + b0 * s, c0 * s, d0 * s, c)).opacity(a);
    if (lamp) return [e(8, 6, 46, 2, S.cloud), e(0, 9, 34, 2, S.cloud), ...(name === "clouds" ? [e(26, 12, 38, 2, S.cloud)] : [])]; // thin bands
    return P.flat ? [e(0, 6, 44, 10, S.cloud), e(9, 0, 20, 14, S.cloud)] : [e(0, 7, 44, 6, S.cloud), e(6, 3, 30, 4, S.cloud), ...(name === "clouds" ? [e(12, 0, 14, 3, S.cloud), e(4, 13, 34, 2, S.cloudLo)] : [])];
  }).el;
  out.push(cloud("cloudsfar", 1.6, 160, 0.34, 0.7, S.night ? 0.2 : 0.6), cloud("clouds", 3.2, 240, 0.08, 1.1, S.night ? 0.3 : 0.95));
  return out;
}

// ---------------------------------------------------------------- the track

const STAND = 170;
function grandstand(P, x) {
  const { r, b, S } = P, fans = ["#d9604c", "#4f8fc0", "#e8b84a", "#f7f3ea", "#a56bb5"], out = [];
  const dim = (c) => (P.flat ? mix(c, S.seatLo, 0.35) : c);
  out.push(r(x + 6, -46, STAND - 12, 46, S.wall));
  for (let i = 0; i < 3; i++) {
    out.push(r(x + 6, -38 + i * 9, STAND - 12, 9, i % 2 ? S.seatLo : S.seat));
    for (let j = 0; j < 5; j++) { const n = i * 5 + j; if (rnd(n, 9) > 0.1) out.push(r(x + 11 + j * 30 + rnd(n, 8) * 22, -36 + i * 9, 4, 5, dim(fans[Math.floor(rnd(n, 4) * 5)]))); }
  }
  out.push(b(x + 4, -12, STAND - 8, 12, S.wall, 1), r(x + 6, -8, STAND - 12, 2, S.roof));
  for (const c of [6, 58, 110, 161]) out.push(r(x + c, -48, 3, 37, S.rail));
  out.push(b(x - 2, -56, STAND + 4, 9, S.roof, 2), r(x, -49, STAND, 2, S.roofLo));
  for (const c of [24, 142]) out.push(r(x + c, -70, 1, 14, S.railLo), r(x + c + 1, -70, 9, 5, c === 24 ? S.yellow : S.blue));
  return out;
}

function track(P, used) {
  const { r, b, u, S, L, k } = P, { course, tires, side } = L.box, out = [];
  if (course) {
    const run = used.has("course"), top = L.base.course - u(9), w = course.w / k, deep = (course.h - top) / k;
    const el = strip("course", course.x, course.y, course.w, course.h, S.sky).children(sky(P, top, course.w));
    // Hills, then trees and the grandstand, then the white rail: the nearer, the faster.
    el.child(group(P, 0, top / k, [slide(P, "hills", run ? 3 : 0).tiles(160, 170, (n, x) => {
      const h = 30 + rnd(n, 1) * 22, c = n % 2 ? S.hill : S.hillLo, s = x + rnd(n, 2) * 30;
      return P.flat ? [r(s - 20, -h, 190, h + 60, c).rounded(u(60))] : [[0, 0.6, 170], [18, 0.82, 130], [42, 1, 76]].map(([a, f, wide]) => r(s + a - 10, -h * f, wide, h * f, c));
    }).el]));
    el.child(group(P, 0, top / k, [slide(P, "trees", run ? 9 : 0)
      .tiles(48, 52, (n, x) => {
        if (n % 10 >= 3 && n % 10 <= 6) return [];
        const h = 24 + rnd(n, 3) * 12, w = 26 + rnd(n, 4) * 10, s = x + rnd(n, 5) * 12;
        return P.flat ? [r(s + w / 2 - 2, -12, 4, 12, S.trunk), r(s, -h - 4, w, h - 4, n % 2 ? S.leaf : S.leafLo).rounded_full()]
          : [r(s, -h + 3, w, h - 9, S.leafLo), r(s + 1, -h, w - 7, h - 12, S.leaf), r(s + 6, -h - 4, w - 15, 5, n % 3 ? S.leaf : S.leafHi)];
      })
      .tiles(480, STAND + 170, (n, x) => grandstand(P, x + 152)).el, r(0, -9, w, 9, S.leafLo), r(0, -9, w, 1.5, S.leaf)]));
    const ground = slide(P, "turf", run ? 125 : 0).tiles(128, 64, (n, x) => r(x, 0, 64, deep, S.turfB)).tiles(128, 60, (n, x) => { const y = 5 + rnd(n, 1) * (deep - 9), s = x + rnd(n, 2) * 40; return [r(s, y, 5, 1.5, S.turfLo), r(s + 1, y - 1.5, 1.5, 1.5, S.turfHi)]; });
    el.child(strip("turf", 0, top, course.w, course.h - top, S.turf).child(ground.el).child(r(0, 0, w, 2.5, S.turfLo))
      .children([0, 1, 2].map((i) => r(0, (L.base.course - top + (i + 0.5) * L.pitch.course) / k + 1, w, 1, S.turfHi).opacity(0.45))));
    el.child(group(P, 0, top / k, [
      slide(P, "rail", run ? 125 : 0).tiles(64, 4, (n, x) => b(x, -14, 3.5, 15, S.rail, 1)).tiles(640, 40, (n, x) => [b(x + 22, -34, 4, 35, S.rail, 1), r(x + 23, -25, 2, 6, S.red2), b(x + 16, -42, 16, 11, S.red2, 2), r(x + 20, -38.5, 3, 4, S.white), r(x + 25, -38.5, 3, 4, S.white)]).el,
      b(-3, -16, w + 6, 5, S.rail, 1), r(0, -9, w, 1.5, S.railLo),
    ]));
    out.push(el);
  }
  if (tires) {
    const pull = used.has("tires"), w = tires.w / k, h = tires.h / k, ground = slide(P, "dirt", pull ? 26 : 0, { width: tires.w });
    ground.tiles(60, 50, (n, x) => { const y = 14 + rnd(n, 1) * (h - 20), s = x + rnd(n, 2) * 16; return [r(s, y, 14 + rnd(n, 3) * 12, 1.2, S.dirtLo), n % 3 ? r(s + 6, y - 7 < 11 ? y + 9 : y - 7, 9, 1.2, S.dirtHi) : r(s + 24, y + 2, 2.5, 2, S.railLo)]; });
    out.push(strip("tires", tires.x, tires.y, tires.w, tires.h, S.dirt).child(ground.el).children(boards(P, "boards", pull ? 26 : 0, tires.w, S.rail, S.railLo, S.rail)));
  }
  if (side) {
    const w = side.w / k, h = side.h / k, floor = (L.base.side - side.y) / k, out2 = [], row = Math.max(12, h / 4);
    for (let y = 8, i = 0; y < h; y += row, i++) { out2.push(r(0, y, w, 1, S.paveLo)); for (let x = (i % 2) * 48 + 10; x < w; x += 96) out2.push(r(x, y, 1, row, S.paveLo)); }
    const el = strip("side", side.x, side.y, side.w, side.h, S.pave).children(out2).child(r(0, 0, w, 7, S.leafLo)).child(r(0, 0, w, 3, S.leaf)).child(r(0, 7, w, 1.5, S.paveLo));
    for (let x = 50; x < w; x += 78) el.child(r(x, 1, 9, 2, S.leafHi));
    out.push(el.child(group(P, 0, floor, [...bench(P, w * 0.53 - 23, -20), ...bottle(P, w * 0.53 + 27, -10), ...stopwatch(P, w * 0.37 - 8, -40), ...cooler(P, w * 0.69 - 9, -13), ...cone(P, w * 0.21 - 4, -9), ...cone(P, w * 0.845 - 4, -9)]))
      .when(side.x > 0, (e) => e.child(r(0, 0, 2, h, S.leafLo))));
  }
  return out;
}

// A low fence of boards along a strip's top; only its posts show that it slides.
function boards(P, name, v, width, c, lo, post) {
  const { r, b } = P, w = width / P.k;
  return [r(0, 8, w, 2, "#000000").opacity(0.14), slide(P, name, v, { width }).tiles(60, 5, (n, x) => b(x, 0, 5, 10, post, 1)).el, b(-3, 1.5, w + 6, 5, c, 1), r(0, 5, w, 1, lo)];
}

const bench = ({ r, b, S }, x, y) => [r(x + 5, y + 10, 3, 10, S.woodLo), r(x + 38, y + 10, 3, 10, S.woodLo), b(x, y, 46, 5, S.wood, 1), b(x, y + 7, 46, 5, S.woodHi, 1)];
export const bottle = ({ r, b, S }, x, y) => [b(x, y, 5, 10, S.blue, 1), r(x + 1, y - 2, 3, 3, S.white), r(x + 1.5, y + 4, 2, 3, S.waterHi)];
const cooler = ({ r, b, S }, x, y) => [b(x, y + 2, 18, 11, S.blue, 2), b(x, y - 2, 18, 5, S.white, 1), r(x + 6, y + 6, 6, 1.5, S.white)];
const cone = ({ r, S }, x, y) => [r(x, y + 7, 9, 2, S.roofLo), r(x + 1.5, y + 4, 6, 3, S.red2), r(x + 2.5, y + 2, 4, 2, S.white), r(x + 3.5, y - 1, 2, 3, S.red2)];
const stopwatch = ({ r, b, u, S, flat }, x, y) => [
  r(x + 7, y + 18, 2, 22, S.woodLo), b(x + 6, y - 4, 4, 4, S.metal, 1), b(x, y - 1, 16, 16, S.yellow, 8).when(!flat, (e) => e.rounded(u(5))), r(x + 3, y + 2, 10, 10, S.white).rounded(u(flat ? 5 : 3)),
  r(x + 7.5, y + 4, 1, 4, S.line === "#00000000" ? "#333333" : S.line), r(x + 7.5, y + 7, 3.5, 1, S.red2),
];

// ---------------------------------------------------------------- the beach

function palm(P, x, y) {
  const { r, S } = P;
  return [r(x, y - 14, 2, 14, S.trunk), r(x - 7, y - 16, 16, 2, S.leafLo), r(x - 9, y - 14, 5, 2, S.leafLo), r(x + 6, y - 14, 5, 2, S.leafLo), r(x - 4, y - 18, 10, 2, S.leaf)];
}

function island(P, x) {
  const { r, u, S } = P;
  return [
    ...(P.flat ? [r(x, -13, 92, 30, S.isle).rounded(u(14)), r(x + 26, -21, 44, 30, S.isle).rounded(u(12))] : [r(x, -5, 96, 5, S.isle), r(x + 8, -10, 78, 5, S.isle), r(x + 18, -15, 50, 5, S.isle), r(x + 28, -19, 26, 4, S.isle)]),
    r(x - 5, -2, 106, 3, S.sand), ...palm(P, x + 14, -8), ...palm(P, x + 76, -6),
  ];
}

function beach(P, used) {
  const { r, b, u, S, L, k } = P, { lanes, sand, side } = L.box, out = [];
  if (lanes) {
    const swim = used.has("lanes"), w = lanes.w / k, near = L.base.lanes - u(17), far = near - Math.min(u(44), Math.round(near * 0.3)), deep = (lanes.h - near) / k, sea = (near - far) / k;
    const el = strip("lanes", lanes.x, lanes.y, lanes.w, lanes.h, S.sky).children(sky(P, far, lanes.w));
    // The open sea: an island and a boat far off, glints that come and go, and the light of the sun or moon on it.
    el.child(group(P, 0, far / k, island(P, w * 0.52)));
    el.child(strip("sea", 0, far, lanes.w, near - far + 2, S.far).child(r(0, 0, w, 1.5, S.waterHi).opacity(0.6))
      .children(Array.from({ length: Math.min(12, Math.round(w / 30)) }, (_, i) => div().absolute().top(u(4 + rnd(i, 1) * (sea - 8))).w(u(7 + rnd(i, 2) * 9)).h(Math.max(1, u(1.2))).loop("left", { from: u(rnd(i) * w), to: u(rnd(i) * w + 5), period: 4200 + Math.round(rnd(i, 4) * 2600) })
        .child(div().size_full().bg(S.waterHi).loop("opacity", { from: 0.1, to: 0.75, period: 2600 + Math.round(rnd(i, 3) * 2400) }))))
      .children([0, 1, 2, 3].map((i) => r(P.sun - 5 - i * 3 + (i % 2) * 4, 3 + (i * sea) / 4.4, 10 + i * 5, 1.6, S.sun).loop("opacity", { from: 0.25, to: 0.85, period: 1500 + i * 370 }))));
    el.child(group(P, 0, far / k, [slide(P, "boat", 1.8, { hold: 60000, wake: 45000 }).tiles(480, 30, (n, s) => [
      r(s + 11, -13, 1.5, 17, S.woodLo), r(s + 13, -12, 4, 13, S.white), r(s + 17, -8, 4, 9, S.white), r(s + 21, -4, 4, 5, S.white), r(s + 5, -8, 5, 9, S.red2), b(s, 3, 26, 5, S.wood, 2), r(s + 2, 8, 22, 1, S.waterHi)]).el]));
    // The swimming lanes: a line with floats behind, waves of three lengths, a buoy now and then.
    const waves = slide(P, "waves", swim ? 36 : 0).tiles(48, 40, (n, x) => { const y = 5 + rnd(n, 1) * (deep - 16), s = x + rnd(n, 2) * 14; return [r(s, y, 10 + rnd(n, 3) * 12, 1.5, n % 3 ? S.waterHi : S.waterLo), ...(n % 2 ? [r(s + 4, y + 2, 8, 1.2, S.waterLo)] : [])]; });
    const floats = slide(P, "floats", swim ? 36 : 0).tiles(40, 11, (n, x) => b(x, -2.5, 11, 5, n % 2 ? S.red2 : S.white, 2.5)).tiles(384, 220, (n, x) => div().id(`buoy-${x}`).absolute().left(u(x + 200)).top(0).loop("top", { from: -u(1), to: u(1), period: 2300 })
      .children([b(0, -14, 11, 15, S.red2, 4), r(1.5, -9, 8, 3.5, S.white), r(4.5, -19, 2, 5, S.metal), r(-3, 1, 17, 1.4, S.foam)]));
    el.child(strip("water", 0, near, lanes.w, lanes.h - near, S.water).child(waves.el)).child(group(P, 0, near / k, [r(0, -0.5, w, 1, S.rope), floats.el]));
    // The shore: foam that creeps up the wet sand and back.
    const shore = (lanes.y + lanes.h) / k;
    el.child(group(P, 0, shore - lanes.y / k, [r(0, -5, w, 5, S.wet), div().id("surf").absolute().left(0).w(lanes.w).h(u(4)).loop("top", { from: -u(8), to: -u(5), period: 4600 }).child(r(0, -4, w, 6, S.water)).child(r(0, 1.5, w, 2, S.foam))
      .children(P.flat ? [] : Array.from({ length: Math.ceil(w / 46) }, (_, i) => r(i * 46 + rnd(i, 3) * 20, 3, 18, 1.5, S.foam)))]));
    out.push(el);
  }
  if (sand) {
    const run = used.has("sand"), w = sand.w / k, h = sand.h / k, first = (L.base.sand - sand.y) / k, pitch = L.pitch.sand / k, ground = slide(P, "sand", run ? 56 : 0, { width: sand.w });
    ground.tiles(48, 26, (n, x) => { const y = 8 + rnd(n, 1) * (h - 14), s = x + rnd(n, 2) * 20; return [r(s, y, 12 + rnd(n, 3) * 12, 1.2, S.sandLo), ...(n % 2 ? [r(s + 5, y + 2, 10, 1.2, S.sandHi)] : [])]; })
      .tiles(40, 10, (n, x) => r(x + (n % 2) * 5, first + (n % 3) * pitch - 1, 4.5, 2, S.wet)) // footprints
      .tiles(160, 120, (n, x) => { const s = x + rnd(n, 4) * 110, y = first - 14 + rnd(n, 5) * (h - first + 6); return n % 2 ? [b(s, y, 7, 5, S.shell, 2.5), r(s + 2.5, y + 1.5, 1, 2.5, S.white)] : [r(s, y + 2, 8, 2, S.yellow), r(s + 3, y, 2, 6, S.yellow)]; });
    out.push(strip("sand", sand.x, sand.y, sand.w, sand.h, S.sand).child(ground.el).when(sand.x === 0 && lanes, (e) => e.child(r(0, 0, w, 2, S.wet))));
  }
  if (side) {
    const w = side.w / k, h = side.h / k, floor = (L.base.side - side.y) / k;
    const el = strip("side", side.x, side.y, side.w, side.h, S.sandHi).child(r(0, 1.5, w, 7, S.wood)).child(r(0, 1.5, w, 1.2, S.woodHi)).child(r(0, 8.5, w, 1.5, S.woodLo));
    for (let x = 10; x < w; x += 26) el.child(r(x, 1.5, 1, 7, S.woodLo));
    for (let i = 0; i < w / 40; i++) el.child(r(i * 40 + rnd(i, 1) * 26, 16 + rnd(i, 2) * (h - 20), 12, 1.2, S.sandLo));
    el.child(group(P, 0, floor, [...towel(P, w * 0.53 - 24, -5), ...parasol(P, w * 0.53 - 2, -47), ...cooler(P, w * 0.69 - 16, -13), ...bottle(P, w * 0.37 - 8, -10), ...ball(P, w * 0.21 - 6, -12)]));
    if (side.x > 0) el.child(r(0, 1.5, 3, h, S.wood)).child(r(3, 10, 1, h, S.woodLo));
    out.push(el);
  }
  return out;
}

const towel = ({ r, b, S }, x, y) => [b(x, y, 48, 8, S.red2, 1), ...[6, 16, 26, 36].map((c) => r(x + c, y + 1, 4, 6, S.white))];
const ball = ({ r, b, u, S, flat }, x, y) => [b(x, y, 12, 12, S.white, 6).when(!flat, (e) => e.rounded(u(4))), r(x + 2, y + 3, 3, 6, S.red2), r(x + 7, y + 3, 3, 6, S.blue)];
function parasol({ r, b, S, flat, u }, x, y) {
  if (flat) return [r(x, y + 4, 2, 44, S.woodLo), r(x - 25, y, 52, 17, S.red2).rounded_t(u(17)), ...[-15, 1, 17].map((c) => r(x + c - 3, y + 2, 7, 15, S.white))];
  return [r(x, y + 14, 2, 34, S.woodLo), b(x - 13, y - 3, 28, 6, S.red2), b(x - 21, y + 2, 44, 7, S.red2), b(x - 27, y + 8, 56, 8, S.red2),
    r(x - 20, y + 9, 9, 5, S.white), r(x - 3, y + 9, 9, 5, S.white), r(x + 14, y + 9, 9, 5, S.white), r(x - 14, y + 3, 7, 5, S.white), r(x - 2, y - 2, 6, 10, S.white), r(x + 11, y + 3, 7, 5, S.white), r(x, y - 6, 2, 3, S.woodLo)];
}

export const scenery = (place, P, used) => (place === "track" ? track : beach)(P, used);