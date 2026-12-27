// The training places seen from the side: the track (speed, power) and the beach (stamina, guts), each with a sideline.
// Who is there comes from training.js; the scenery behind them is scenery.js. This file is the layout and the people.
//
// A place is a pile of strips, each its own camera: runners stay about where they are and the ground slides past
// them, as fast as that training goes. One unit is a pixel of the side pictures (see pictures.js), k screen pixels wide.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { side, tire } from "./pictures.js";
import { initials } from "./cast.js";
import { paint, scenery, sweep } from "./scenery.js";
import * as lampScenery from "./scenery-lamp.js";

const GLIDE = { duration: 900, easing: "ease-in-out" };
const FADE = { duration: 450, easing: "ease-in-out" };

// Kinds share a strip. order: who is where from left to right, by lane (neighbouring lanes apart, so nobody hides
// anybody); room: how much of the width a name may take. Who runs spreads out with the others, the sideline has fixed spots (at).
const AREAS = {
  course: { kinds: ["speed", "sprint"], order: [1, 2, 0, 3], room: 0.25 },
  tires: { kinds: ["power"], order: [0, 1], room: 0.4 },
  lanes: { kinds: ["stamina"], order: [1, 2, 0], room: 0.3 },
  sand: { kinds: ["guts"], order: [1, 2, 0], room: 0.3 },
  side: { kinds: ["stretch", "cheer"], at: [0.45, 0.77, 0.13, 0.61, 0.29, 0.92], room: 0.15 },
};
// The film for each kind (pictures.js), and how many ms a cell of it is shown. The ground slides about as fast as those feet push it back (scenery.js).
const MOTION = {
  speed: ["run", 54], sprint: ["run", 46], guts: ["slog", 84], power: ["pull", 125],
  stamina: ["swim", 135], stretch: ["stretch", 240], cheer: ["cheer", 85],
};
const STRIPS = { track: ["course", "tires", "side"], beach: ["lanes", "sand", "side"] };
const SIGNS = { course: "SPEED", tires: "POWER", lanes: "STAMINA", sand: "GUTS", side: "WARM-UP" };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };

// ---------------------------------------------------------------- layout

// Where the strips are: { k, u, text, label, bubble, base: { <strip>: the line of its first lane (feet, or the waterline) },
// pitch: { <strip>: from lane to lane }, box: { <strip>: { x, y, w, h } } }.
function layout(place, W, H, used, flat) {
  // Everything down from the first lane, at a scale; the scenery above that line gets the rest.
  const measure = (k, { beside = false, only = null, squeeze = 1 } = {}) => {
    const u = (v) => Math.round(v * k), big = k >= 2 && W >= 900, text = flat ? (big ? 13 : 10) : big ? 22 : 11;
    const label = text + (big ? 8 : 6), bubble = text + (big ? 12 : 9);
    const names = STRIPS[place].filter((s) => !only || only.has(s)), foot = label + u(2) + 3;
    const need = {
      course: { pitch: u(13), lanes: 4, foot }, lanes: { pitch: Math.max(u(17), label + 2), lanes: 3, foot: foot + u(12) },
      tires: { pitch: u(12), lanes: 2, foot }, sand: { pitch: u(12), lanes: 3, foot }, side: { pitch: 0, lanes: 1, foot: foot + u(2) },
    };
    const head = (s) => Math.round((s === "lanes" ? u(24) : u(48)) * squeeze + (s === "sand" ? 0.4 : 1) * bubble * Math.max(0, squeeze * 2 - 1)) + u(2);
    const deep = (s) => (need[s].lanes - 1) * need[s].pitch + need[s].foot;
    const rows = [[names[0]], ...(beside && names.length === 3 ? [names.slice(1)] : names.slice(1).map((s) => [s]))].filter((r) => r[0]);
    const first = bubble + u(names[0] === "lanes" ? 34 : 53);
    const below = rows.reduce((n, r, i) => n + Math.max(...r.map((s) => (i ? head(s) : 0) + deep(s))), 0);
    return { k, u, text, label, bubble, need, head, deep, rows, first, below, total: first + below };
  };
  const fits = (m, share) => m.total <= H && m.below <= H * (1 - share);
  const scales = [3, 2, 1.5, 1].filter((k) => k === 1 || W / k >= (k < 2 ? 220 : 300));
  let m = scales.map((k) => measure(k)).find((m) => fits(m, place === "beach" ? 0.24 : 0.3)) ?? null;
  // Low views: two strips side by side, then without the empty ones, then closer together.
  const wide = W >= 540, busy = new Set(STRIPS[place].filter((s) => used.has(s)));
  if (!busy.size) busy.add(STRIPS[place][0]);
  if (!m) m = [measure(1), ...(wide ? [measure(1, { beside: true })] : []), measure(1, { only: busy }), ...(wide ? [measure(1, { beside: true, only: busy })] : [])].find((m) => fits(m, 0)) ?? null;
  for (const [k, squeeze] of [[1, 0.8], [1, 0.6], [1, 0.45], [0.75, 0.6], [0.75, 0.4], [0.75, 0.25]]) if (!m) { const n = measure(k, { beside: wide, only: busy, squeeze }); if (n.total <= H) m = n; }
  m ??= measure(0.75, { beside: wide, only: busy, squeeze: 0.2 });

  // Room left over: first for the sky, then the strips grow, each lane a little and the rest above the heads.
  const at = Math.round(clamp(H - m.below, Math.min(m.first, H - m.below), H * 0.44)), extra = Math.max(0, H - at - m.below), lanes = m.rows.reduce((n, r) => n + Math.max(...r.map((s) => m.need[s].lanes - 1)), 0);
  const more = Math.min(m.u(5), Math.floor(extra * 0.5 / Math.max(1, lanes))), lift = Math.floor((extra - more * lanes) / m.rows.length);
  const L = { ...m, W, H, base: {}, pitch: {}, box: {} };
  let y = 0;
  m.rows.forEach((row, i) => {
    const tall = Math.max(...row.map((s) => (i ? m.head(s) : at) + m.deep(s) + more * (m.need[s].lanes - 1))) + lift;
    row.forEach((s, j) => {
      const x = Math.round((W * j) / row.length), last = i === m.rows.length - 1;
      L.box[s] = { x, y, w: Math.round((W * (j + 1)) / row.length) - x, h: last ? H - y : tall };
      L.pitch[s] = m.need[s].pitch + more;
      L.base[s] = i ? y + tall - m.deep(s) - more * (m.need[s].lanes - 1) - Math.round(lift * 0.4) : at;
    });
    y += tall;
  });
  return L;
}

// ---------------------------------------------------------------- people

const areaOf = (kind) => Object.keys(AREAS).find((s) => AREAS[s].kinds.includes(kind));

// The other one of a sprint side by side: the two share a spot and take turns leading.
const rivalOf = (p, people) => (p.kind === "sprint" && people.find((q) => q.key === p.with && q.with === p.key && q.kind === "sprint" && q.key !== p.key)) || null;

// How far to the right (0..1) someone's spot is.
function share(s, p, people) {
  const { at, order } = AREAS[s];
  if (at) return at[p.lane % at.length];
  const rank = (q) => order.indexOf(q.lane % order.length);
  const wide = (q) => (rivalOf(q, people) ? 1.6 : 1), rivals = (q) => { const o = rivalOf(q, people); return o && o.lane < q.lane; };
  const units = people.filter((q) => areaOf(q.kind) === s && !rivals(q)).sort((a, b) => rank(a) - rank(b));
  const all = units.reduce((n, q) => n + wide(q), 0), before = units.slice(0, units.indexOf(p)).reduce((n, q) => n + wide(q), 0);
  return units.length === 1 ? 0.47 : (before + wide(p) / 2) / all;
}

// Everyone's spot: { x: her middle, y: her feet (swimming: the waterline), near: how far she drifts to and fro }.
function spots(L, people) {
  const at = new Map();
  for (const p of people) {
    const s = areaOf(p.kind), box = L.box[s];
    if (!box) continue;
    const rival = rivalOf(p, people);
    const [left, right] = p.kind === "power" ? [50, 22] : p.kind === "stamina" ? [34, 32] : p.kind === "stretch" || p.kind === "cheer" ? [26, 18] : [34, 20];
    const swing = p.kind === "stretch" || p.kind === "cheer" ? 0 : rival ? clamp(box.w * 0.075, L.u(17), L.u(34)) : Math.min(box.w * 0.03, L.u(p.kind === "speed" ? 12 : 5));
    const x = box.x + box.w * share(s, rival && rival.lane < p.lane ? rival : p, people);
    at.set(p.key, { s, x: Math.round(clamp(x, box.x + L.u(left) + swing, box.x + box.w - L.u(right) - swing)), y: L.base[s] + p.lane * L.pitch[s] * (s === "side" ? 0 : 1), swing: Math.round(swing), rival });
  }
  return at;
}

// As much of her name as fits: all of it, a part, or the initials.
const wide = (text, size, flat) => Math.ceil(text.length * size * (flat ? 0.54 : 0.48));
function shortName(name, room, size, flat) {
  const words = name.split(" "), no = /^\d+$/.test(words.at(-1)) ? ` ${words.pop()}` : "";
  const part = words.find((w) => w.length > 3 && !w.includes("."));
  return [name, part && part + no].find((n) => n && wide(n, size, flat) <= room) ?? initials(words.join(" ")) + no;
}

function person(P, L, G, p, at, { shown, gone, lift }) {
  const { u, S, flat } = P, lamp = P.G.style === "lamp", [motion, ms] = MOTION[p.kind], swims = p.kind === "stamina", size = L.text;
  const up = swims ? 30 : 48, drift = at.rival ? `race-${[p.key, at.rival.key].sort().join("-")}` : p.kind;
  const k = (v) => v * P.k, from = hash(p.key) % 8;
  const body = side(p.id, motion, k, { flat, ms, from, ...(swims ? { fx: null } : lamp && motion === "run" ? { fx: "dirt" } : {}) }); // V2 runs on clay: no grass flies up
  const name = shortName(p.name, AREAS[at.s].room * L.box[at.s].w - 12, size, flat), half = wide(name, size, flat) / 2 + 7;
  const left = at.x - u(16), put = (h) => clamp(at.x, h + 2, L.W - h - 2) - left; // a middle that keeps what is 2h wide on screen
  const energy = clamp(Math.round(p.energy ?? 100), 0, 100), room = 400, ears = swims ? -2 : p.kind === "cheer" ? -15 : -9;

  // At her side: the shadow, what she pulls and what she stirs up are behind her, water and words in front.
  const inside = [];
  if (lamp && !swims) inside.push(P.r(-10, 42, 50, 11, "#ffe2a0").rounded(u(6)).opacity(0.1 + 0.14 * S.glow)); // V2: a light on whoever is training
  if (!swims) inside.push(...[[2, 47, 27, 2.4], [6, 46.5, 19, 3.3]].map(([x, y, w, h]) => P.r(x, y, w, h, "#000000").rounded(u(1.5)).opacity(P.night ? 0.24 : 0.13)));
  if (p.kind === "power") { // the marks the tire leaves, and the tire
    const marks = L.box[at.s].w / P.k > 320 ? 70 : 24;
    inside.push(...[43.6, 47.6].map((y) => P.r(-40 - marks, y, marks, 1, S.dirtLo).opacity(0.6)), tire(k, { flat, ms, from }));
  }
  if (p.kind === "sprint") inside.push(...[14, 27].map((y, i) => div().absolute().left(-u(20 - i * 4)).top(u(y)).h(Math.max(1, u(0.8))).bg(S.wind).opacity(0.6).loop("width", { from: u(3), to: u(13), period: 420 + i * 130 })));
  inside.push(body);
  if (swims) inside.push(P.r(-18, 30, 66, 15, S.water).opacity(0.62), side(null, "swim", k, { flat, ms, from })); // see-through water over what is below the waterline, and the foam on it

  const hers = div().id(drift).absolute().left(0).top(0).w(u(32)).h(u(48))
    .when(at.swing > 0, (e) => e.loop("left", at.rival ? (p.key < at.rival.key ? { from: -at.swing, to: at.swing, period: 7600 } : { from: at.swing, to: -at.swing, period: 7600 })
      : { from: hash(p.key) % 2 ? at.swing : -at.swing, to: hash(p.key) % 2 ? -at.swing : at.swing, period: 6400 + (hash(p.key) % 5) * 900 }))
    .children(inside)
    .child(h_flex().absolute().left(put(half) - room / 2).top(u(swims ? 41 : 48) + u(2)).w(room).justify_center()
      .child(P.soft(h_flex().relative().flex_none().h(L.label).px(4).items_center().overflow_hidden().bg(S.plate), 3).when(flat, (e) => e.border(1).border_color(S.edge))
        .child(P.type(size, S.name).h(L.label - (flat ? 4 : 1)).child(name))
        .child(div().absolute().left(0).right(0).bottom(0).h(size > 12 ? 3 : 2).bg(S.meter))
        .child(div().absolute().left(0).bottom(0).h(size > 12 ? 3 : 2).w(`${energy}%`).bg(energy > 50 ? S.ok : energy > 20 ? S.warn : S.red))))
    .when(!gone, (e) => e.child(div().id("hit").absolute().left(u(swims ? -12 : p.kind === "power" ? -6 : -2)).top(u(swims ? 8 : -4)).w(u(swims ? 54 : 36)).h(u(swims ? 40 : 54) + L.label).cursor_pointer()
      .tooltip(G.tip(p.key) || p.name).on_click((event) => G.open(p.key, event))))
    .when(Boolean(p.text) && !gone, (e) => {
      const w = wide(p.text, size, flat) / 2 + 9;
      return e.child(h_flex().absolute().left(put(w) - room / 2).top(u(ears) - L.bubble - u(1) - lift).w(room).justify_center()
        .child(P.soft(h_flex().flex_none().h(L.bubble - 3).px(size > 12 ? 8 : 5).items_center().bg(S.paper).border(1).border_color(S.edge), 4).child(P.type(size, S.ink).child(p.text))))
        .child(div().absolute().left(u(16) - 2).top(u(ears) - u(1) - 4 - lift).w(4).h(3 + lift).bg(S.paper));
    });
  return div().id(`uma-${p.key}`).absolute().left(left).top(at.y - u(up)).w(u(32)).h(u(48)).opacity(shown && !gone ? 1 : 0)
    .transition("left", GLIDE).transition("top", GLIDE).transition("opacity", FADE).child(hers);
}

// ---------------------------------------------------------------- the view

function draw(t, G) {
  const { memo, people, now } = G, W = Math.round(G.W), H = Math.round(G.H);
  const flat = G.style === "basic", used = new Set(people.map((p) => areaOf(p.kind)));
  const L = layout(G.place, W, H, used, flat), P = paint(t, G, L);
  const at = spots(L, people);

  // Who has just come fades in (not when the view opens), and who has left fades out.
  const opening = !memo.who, who = (memo.who ??= new Map()), here = new Set(people.map((p) => p.key));
  const cast = [];
  for (const p of people) {
    if (!at.has(p.key)) continue;
    const was = who.get(p.key), shown = opening || Boolean(was);
    if (!shown) G.wakeAt(now + 16);
    who.set(p.key, { p, at: at.get(p.key), gone: null });
    cast.push({ p, at: at.get(p.key), shown, gone: false });
  }
  for (const [key, m] of who) {
    if (here.has(key)) continue;
    m.gone ??= now;
    if (now - m.gone > FADE.duration + 40) { who.delete(key); continue; }
    G.wakeAt(m.gone + FADE.duration + 50);
    if (L.box[m.at.s]) cast.push({ p: m.p, at: m.at, shown: true, gone: true });
  }
  // Further away first; whoever says something is in front, where it can be read. Bubbles that would meet: the later one goes higher.
  cast.sort((a, b) => Boolean(a.p.text) - Boolean(b.p.text) || a.at.y - b.at.y || a.at.x - b.at.x);
  const said = [];
  for (const c of cast) {
    c.lift = 0;
    if (!c.p.text || c.gone) continue;
    const w = wide(c.p.text, L.text, flat) / 2 + 9, x = clamp(c.at.x, w + 2, W - w - 2), y = () => c.at.y - c.lift;
    while (c.lift < L.bubble * 3 && y() - L.u(48) - L.bubble * 2 > 0 && said.some((s) => Math.abs(s.x - x) < s.w + w && Math.abs(s.y - y()) < L.bubble)) c.lift += Math.round(L.bubble / 2);
    said.push({ x, w, y: y() });
  }
  const signs = Object.entries(L.box).map(([s, b]) => P.soft(h_flex().absolute().left(b.x + L.u(5)).top(P.signY(s)).px(5).h(L.text + 6).bg(P.S.plate).border(1).border_color(P.S.edge).items_center(), 3).child(P.type(L.text, P.S.name).child(SIGNS[s])));
  const scene = div().id(`${G.place}-${G.style}`).relative().w(W).h(H).overflow_hidden().bg(P.S.ground)
    .children(G.style === "lamp" ? lampScenery[G.place](P, used) : scenery(G.place, P, used)).children(signs)
    .children(cast.map((c) => person(P, L, G, c.p, c.at, c)))
    .when(!cast.length, (e) => e.child(v_flex().absolute().left(0).top(L.base[STRIPS[G.place][0]] - L.u(6)).w(W).items_center()
      .child(P.soft(v_flex().items_center().gap(4).px(14).py(10).bg(P.S.plate).border(2).border_color(P.S.frame), 8)
        .child(P.type(L.text, P.S.title).font_bold().child(G.place === "track" ? "The track is quiet" : "The beach is quiet")).child(P.type(L.text, P.S.name).child("nobody is training here right now")))));
  sweep(memo);
  return scene;
}

export const grounds = { places: [["track", "Track"], ["beach", "Beach"]], draw };