// V2's own training places, by lamplight like its office: a stadium in the city, and a harbor at the edge of it. (V1 and Basic
// have the countryside track and the island beach of scenery.js, which also has the pen, the sliding and the sky for these.)
// The strips, where people are and how fast the ground slides are the same as there.
import { div } from "gpui-kit";
import { bottle, group, mix, rnd, sky, slide, strip } from "./scenery.js";

const WARM = "#ffe2a0", DARK = "#1d1a2b";
const lamp = (S, c, a = 1) => mix(c, WARM, (0.25 + 0.75 * S.glow) * a); // something with a light in it: always a bit, fully at night
const neon = (S, c, own) => mix(c, own, S.glow); // keeps its own color in the dark
// A soft round light around (x, y); only when it is getting dark.
const halo = ({ r, u, S }, x, y, d, a = 1) => (S.glow ? [[1, 0.1], [0.6, 0.14]].map(([f, o]) => r(x - d * f, y - d * f, d * f * 2, d * f * 2, WARM).rounded(u(d)).opacity(o * a * S.glow)) : []);

// Buildings with lit windows, standing on y = 0.
function houses(P, n, x, low, high, colors) {
  const { r, S } = P, out = [];
  for (let i = 0; i < 4; i++) {
    const m = n * 4 + i, w = 24 + rnd(m, 1) * 16, h = low + rnd(m, 2) * (high - low), s = x + i * 40 + rnd(m, 3) * 8, c = colors[m % colors.length];
    out.push(r(s, -h, w, h + 2, c));
    if (rnd(m, 4) > 0.6) out.push(r(s + w * 0.3, -h - 5, w * 0.4, 5, c), r(s + w * 0.5, -h - 12, 1, 7, c));
    for (let j = 0; j < 3; j++) if (rnd(m, 10 + j) > 0.25) out.push(r(s + 4 + rnd(m, 20 + j) * (w - 15), -h + 5 + j * 8, 7, 2.5, lamp(S, c, 0.85)));
  }
  return out;
}

// ---------------------------------------------------------------- the stadium

const STAND = 176;
function stadium(P, x) {
  const { r, b, S } = P, fans = ["#d9604c", "#5fb0d8", "#e8b84a", "#f7f3ea", "#a56bb5"], out = [];
  out.push(r(x + 8, -54, STAND - 16, 54, S.wall));
  for (let i = 0; i < 3; i++) {
    out.push(r(x + 8, -34 + i * 8, STAND - 16, 5, i % 2 ? S.seatLo : S.seat));
    for (let j = 0; j < 4; j++) out.push(r(x + 14 + j * 40 + rnd(i * 4 + j, 8) * 28, -37 + i * 8, 4, 5, mix(fans[(i * 4 + j) % 5], S.seatLo, 0.25)));
  }
  // The big screen, and the roof: a wide steel wing on slanted legs.
  out.push(b(x + 62, -57, 52, 20, DARK, 1), r(x + 66, -53, 24, 3, neon(S, S.yellow, "#ffd05a")), r(x + 66, -47, 42, 3, neon(S, S.waterHi, "#7fe0f0")), r(x + 66, -42, 30, 2, neon(S, S.red2, "#ff7a66")));
  for (const c of [12, 44, 130, 161]) out.push(r(x + c, -60, 3, 60, S.metal));
  out.push(b(x - 12, -66, STAND + 24, 6, S.roof, 2), r(x + 12, -71, STAND - 24, 5, S.roof), r(x + 46, -75, STAND - 92, 4, S.roofLo), r(x - 10, -61, STAND + 20, 1.5, lamp(S, S.white)));
  if (S.glow) out.push(r(x + 8, -58, STAND - 16, 46, WARM).opacity(0.16 * S.glow));
  return out;
}

export function track(P, used) {
  const { r, b, u, S, L, k } = P, { course, tires, side } = L.box, out = [], glow = S.glow;
  if (course) {
    const run = used.has("course"), top = L.base.course - u(9), w = course.w / k, deep = (course.h - top) / k;
    const el = strip("course", course.x, course.y, course.w, course.h, S.sky).children(sky(P, top, course.w));
    el.child(group(P, 0, top / k, [slide(P, "city", run ? 3 : 0).tiles(160, 172, (n, x) => houses(P, n, x, 44, 86, [S.hill, S.hillLo])).el]));
    // The stadium, dark poplars between, floodlights in front.
    el.child(group(P, 0, top / k, [slide(P, "stadium", run ? 9 : 0)
      .tiles(48, 20, (n, x) => { if (n % 10 >= 3 && n % 10 <= 6) return []; const h = 30 + rnd(n, 3) * 16, s = x + rnd(n, 5) * 26; return [r(s, -h, 11, h, S.leafLo), r(s + 2, -h - 5, 7, 6, S.leafLo), r(s + 2, -h + 1, 4, h - 14, S.leaf)]; })
      .tiles(480, STAND + 170, (n, x) => stadium(P, x + 150)).el]));
    el.child(group(P, 0, top / k, [slide(P, "lights", run ? 14 : 0).tiles(240, 60, (n, x) => [
      ...halo(P, x + 13, -92, 30, 1.6), r(x + 11, -84, 4, 84, S.metal), b(x, -100, 27, 15, S.metal, 1),
      ...[2.5, 10.5, 18.5].flatMap((c) => [-98, -92].map((y) => r(x + c, y, 6, 4, lamp(S, S.white)))),
    ]).el]));
    // Clay with white lanes; darker patches show how fast it goes by.
    const ground = slide(P, "clay", run ? 125 : 0).tiles(128, 70, (n, x) => r(x, 0, 64, deep, S.turfB)).tiles(256, 12, (n, x) => [r(x, 0, 2.5, deep, S.white).opacity(0.55), r(x + 5, 0, 1, deep, S.white).opacity(0.4)]);
    el.child(strip("clay", 0, top, course.w, course.h - top, S.turf).child(ground.el).child(r(0, 0, w, 3, S.turfLo))
      .children([-0.5, 0.5, 1.5, 2.5, 3.5].map((i) => r(0, (L.base.course - top + i * L.pitch.course) / k + 1, w, 1.2, S.white).opacity(0.7)))
      .when(glow > 0, (e) => e.children([0.18, 0.5, 0.82].flatMap((f) => [[0.16, 0.12], [0.11, 0.24]].map(([a, y]) => r(w * (f - a), deep * y, w * a * 2, deep * (1 - y * 2), WARM).rounded(u(deep)).opacity(0.1 * glow))))));
    // A wall of lit boards where the countryside has its white rail.
    const boards = [[S.blue, "#4f8fc0"], [S.seatLo, "#7a68c0"], [S.red2, "#d9604c"], [S.leaf, "#4fa890"]];
    el.child(group(P, 0, top / k, [r(-3, -14, w + 6, 16, DARK), slide(P, "led", run ? 125 : 0).tiles(80, 78, (n, x) => {
      const [c, own] = boards[n % 4], hi = neon(S, S.white, "#fff6dc");
      return [r(x, -12, 77, 11, neon(S, c, own)), ...(n % 2 ? [r(x + 10, -8, 34, 3, hi), r(x + 50, -8, 8, 3, hi)] : [22, 34, 46].flatMap((a) => [r(x + a, -10, 3, 3, hi), r(x + a + 3, -8, 3, 3, hi), r(x + a, -6, 3, 3, hi)]))];
    }).el, r(-3, -14, w + 6, 1.5, S.metal)]));
    out.push(el);
  }
  if (tires) {
    // A yard of dark cinders with meter marks, behind a steel barrier.
    const v = used.has("tires") ? 26 : 0, w = tires.w / k, h = tires.h / k, ground = slide(P, "cinders", v, { width: tires.w });
    ground.tiles(96, 6, (n, x) => [r(x, 14, 2, h - 14, S.white).opacity(0.32), r(x - 4, 14, 10, 2, S.yellow).opacity(0.8)])
      .tiles(40, 36, (n, x) => { const y = 18 + rnd(n, 1) * (h - 24), s = x + rnd(n, 2) * 24; return [r(s, y, 3, 2, S.dirtHi), r(s + 14, y + (n % 2 ? 7 : -5), 8, 1.2, S.dirtLo)]; });
    out.push(strip("tires", tires.x, tires.y, tires.w, tires.h, S.dirt).child(ground.el).child(r(0, 0, w, 12, DARK).opacity(0.28))
      .child(slide(P, "barrier", v, { width: tires.w }).tiles(48, 5, (n, x) => [b(x, 0, 4, 11, S.metal, 1)]).el).children([b(-3, 1, w + 6, 3, S.metal, 1), b(-3, 6, w + 6, 3, S.metal, 1)]));
  }
  if (side) {
    // A square of big slabs, with street lamps.
    const w = side.w / k, h = side.h / k, floor = (L.base.side - side.y) / k, el = strip("side", side.x, side.y, side.w, side.h, S.pave);
    for (let x = 34; x < w; x += 68) el.child(r(x, 0, 1.2, h, S.paveLo));
    for (let y = 12 + (h - 12) / 3; y < h; y += (h - 12) / 3) el.child(r(0, y, w, 1.2, S.paveLo));
    el.child(r(0, 0, w, 8, S.seatLo)).child(r(0, 1.5, w, 2, lamp(S, S.metal))).child(r(0, 8, w, 1.5, S.paveLo));
    out.push(el.child(group(P, 0, floor, [...street(P, w * 0.21, 0), ...street(P, w * 0.845, 0), ...seat(P, w * 0.53 - 23, -13), ...bottle(P, w * 0.53 + 27, -10), ...clock(P, w * 0.37 - 13, -44), ...machine(P, w * 0.69 - 10, -34)]))
      .when(side.x > 0, (e) => e.child(r(0, 0, 2, h, S.seatLo))));
  }
  return out;
}

const seat = ({ r, b, S }, x, y) => [r(x + 6, y + 4, 4, 9, DARK), r(x + 36, y + 4, 4, 9, DARK), b(x, y, 46, 5, S.metal, 1), r(x + 2, y + 1, 42, 1, S.white)];
function clock(P, x, y) { // tells the time
  const { r, b, u, S, G } = P, m = Math.floor(G.hour * 60), two = (n) => String(n).padStart(2, "0"), size = Math.max(7, u(9));
  return [r(x + 11, y + 15, 4, 29, S.metal), b(x - 1, y, 28, 15, DARK, 1), P.type(size, neon(S, S.red2, "#ff7a66")).absolute().left(u(x - 1)).top(u(y + 7.5) - Math.round(size / 2) - 1).w(u(28)).text_center().child(`${two(Math.floor(m / 60))}:${two(m % 60)}`)];
}const machine = (P, x, y) => { const { r, b, S } = P; return [...halo(P, x + 9, y + 16, 24), b(x, y, 20, 34, neon(S, S.blue, "#4f8fc0"), 1), r(x + 2.5, y + 3, 10, 20, lamp(S, S.white)), ...[0, 1, 2].flatMap((i) => [0, 1].map((j) => r(x + 4 + j * 4, y + 5 + i * 6, 2.5, 4, [S.red2, S.yellow, S.leaf][(i + j) % 3]))), r(x + 14.5, y + 6, 3, 8, DARK), r(x + 3, y + 26, 10, 4, DARK)]; };
function street(P, x, y) {
  const { r, b, u, S } = P;
  return [...(S.glow ? [r(x - 24, y - 5, 49, 11, WARM).rounded(u(6)).opacity(0.2 * S.glow)] : []), ...halo(P, x + 1, y - 45, 20, 1.4), r(x, y - 42, 2.5, 42, DARK), r(x - 2, y - 2, 6.5, 2.5, DARK), b(x - 4, y - 49, 10.5, 8, lamp(S, S.white), 2), r(x - 5, y - 51, 12.5, 2.5, DARK)];
}

// ---------------------------------------------------------------- the harbor

// Things on the horizon are made to fit under the top edge: `room` is how high the sky is there.
function lighthouse(P, x, room) {
  const { r, b, S } = P, rock = S.trunk, red = S.red2, h = Math.max(10, Math.min(40, room - 32)), top = -12 - h, stripe = h / 5;
  return [
    ...(S.glow ? [[12, 150], [-150, 150]].map(([a, wide], i) => r(x + a, top - 6, wide, 5, WARM).loop("opacity", { from: i ? 0.3 * S.glow : 0, to: i ? 0 : 0.3 * S.glow, period: 3400 })) : []),
    r(x - 26, -5, 70, 7, rock), r(x - 14, -11, 44, 7, rock), r(x - 8, -14, 28, 4, rock), r(x + 16, -11, 12, 2, S.hillLo),
    b(x, top, 12, h, S.white, 1), r(x + 1, top + stripe, 10, stripe, red), r(x + 1, top + stripe * 3, 10, stripe, red),
    ...halo(P, x + 6, top - 4, 16, 2), b(x + 1, top - 8, 10, 8, lamp(S, S.yellow), 1), r(x - 1, top - 11, 14, 3, red), r(x + 3, top - 14, 6, 3, red),
  ];
}

// Two towers, a road, and cables between them as steps.
function bridge(P, x, room) {
  const { r, S } = P, c = S.metal, high = Math.max(16, Math.min(42, room - 12)), out = [r(x - 70, -11, 260, 2.5, c)];
  for (const t of [0, 116]) out.push(r(x + t, -high - 2, 4, high + 4, c), r(x + t - 1, -high - 4, 6, 3, lamp(S, c)));
  for (let i = -6; i <= 17; i++) {
    const s = i * 10 + 7, out_ = s < 0 ? -s / 66 : s > 120 ? (s - 120) / 66 : 0, y = out_ ? -high + (high - 12) * Math.min(1, out_) : -14 - (high - 14) * ((s - 60) / 60) ** 2;
    out.push(r(x + s - 5, y, 10, 1.2, c), r(x + s, y, 0.8, -11 - y, c).opacity(0.6));
  }
  for (let i = 0; i < 6; i++) out.push(r(x - 56 + i * 42, -14, 2, 2, lamp(S, S.white)));
  return out;
}
const lanterns = (P, w, floor) => { // a string of lights from post to post
  const { r, S } = P, posts = [0.03, 0.375, 0.7, 0.985].slice(w < 260 ? 1 : 0).map((f) => w * f), out = [];
  posts.forEach((x, i) => {
    out.push(r(x, floor - 47, 2.5, 47, DARK), r(x - 2, floor - 2, 6.5, 2.5, DARK));
    if (S.glow) out.push(r(x - 26, floor - 5, 54, 11, WARM).rounded(P.u(6)).opacity(0.14 * S.glow));
    const to = posts[i + 1];
    if (!to) return;
    const n = Math.max(3, Math.min(9, Math.round((to - x) / 22)));
    for (let j = 1; j < n; j++) {
      const f = j / n, bx = x + (to - x) * f, y = floor - 45 + 26 * f * (1 - f);
      out.push(...(S.glow ? [r(bx - 5, y - 4, 12, 12, WARM).rounded(P.u(6)).opacity(0.2 * S.glow)] : []), r(bx, y, 2.5, 4, j % 3 === 1 ? neon(S, S.red2, "#ff8a66") : lamp(S, S.yellow)), r(bx + 0.5, y - 1.5, 1.5, 1.5, DARK));
    }
  });
  return out;
};

export function beach(P, used) {
  const { r, b, u, S, L, k } = P, { lanes, sand, side } = L.box, out = [];
  if (lanes) {
    const v = used.has("lanes") ? 36 : 0, w = lanes.w / k, near = L.base.lanes - u(17), far = near - Math.min(u(44), Math.round(near * 0.3)), deep = (lanes.h - near) / k, sea = (near - far) / k;
    const el = strip("lanes", lanes.x, lanes.y, lanes.w, lanes.h, S.sky).children(sky(P, far, lanes.w));
    // The city across the bay, a bridge to it, the lighthouse.
    const towns = Array.from({ length: Math.ceil((w * 0.46) / 160) }, (_, n) => houses(P, n + 3, n * 160 - 12, Math.min(14, far / k / 3), Math.min(44, (far / k) * 0.62), [S.hill, S.hillLo])).flat();
    el.child(group(P, 0, far / k, [...towns, ...bridge(P, w * 0.46, far / k), ...lighthouse(P, w * 0.86, far / k)]));
    el.child(strip("sea", 0, far, lanes.w, near - far + 2, S.far).child(r(0, 0, w, 1.5, S.waterHi).opacity(0.5))
      // The lights of the city on the water, as columns that shimmer.
      .children(Array.from({ length: Math.min(12, Math.round(w / 30)) }, (_, i) => r(rnd(i) * w * 0.95, 3 + rnd(i, 1) * 5, 3, sea * (0.3 + rnd(i, 2) * 0.4), lamp(S, S.waterHi)).loop("opacity", { from: 0.08, to: 0.5, period: 1900 + Math.round(rnd(i, 3) * 2400) })))
      .children([0, 1, 2, 3].map((i) => r(P.sun - 5 - i * 3 + (i % 2) * 4, 3 + (i * sea) / 4.4, 10 + i * 5, 1.6, S.sun).loop("opacity", { from: 0.25, to: 0.85, period: 1500 + i * 370 }))));
    el.child(group(P, 0, far / k, [slide(P, "ferry", 1.8, { hold: 60000, wake: 45000 }).tiles(480, 44, (n, s) => [
      r(s + 25, -10, 5, 8, S.red2), r(s + 8, -4, 28, 6, S.white), ...[11, 17, 23, 29].map((a) => r(s + a, -2.5, 3, 2.5, lamp(S, S.far))), b(s, 2, 42, 6, S.seatLo, 1), r(s + 2, 8, 38, 1, S.waterHi)]).el]));
    const waves = slide(P, "waves", v).tiles(48, 40, (n, x) => { const y = 5 + rnd(n, 1) * (deep - 16), s = x + rnd(n, 2) * 14; return [r(s, y, 12 + rnd(n, 3) * 14, 1.2, n % 3 ? S.waterLo : S.waterHi), r(s + 6, y + 2.5, 6, 1, S.waterLo)]; });
    // Lantern floats on the line, and now and then a beacon.
    const floats = slide(P, "floats", v).tiles(48, 9, (n, x) => [...(S.glow ? [r(x - 4, -9, 16, 14, WARM).rounded(u(7)).opacity(0.2 * S.glow)] : []), b(x, -2, 8, 4, DARK, 1), r(x + 2, -6, 4, 4, lamp(S, S.yellow))])
      .tiles(384, 220, (n, x) => div().id(`beacon-${x}`).absolute().left(u(x + 200)).top(0).loop("top", { from: -u(1), to: u(1), period: 2300 })
        .children([r(2, -20, 7, 18, S.metal), r(4, -17, 3, 12, S.far), b(-1, -4, 13, 5, S.red2, 1), r(3.5, -24, 4, 4, neon(S, S.leaf, "#6fe0a0")).loop("opacity", { from: 0.35, to: 1, period: 900 })]));
    el.child(strip("water", 0, near, lanes.w, lanes.h - near, S.water).child(waves.el)).child(group(P, 0, near / k, [r(0, -0.5, w, 1, S.rope), floats.el]));
    // Low water on dark, wet sand.
    const shore = lanes.h / k;
    el.child(group(P, 0, shore, [r(0, -5, w, 5, S.wet), div().id("surf").absolute().left(0).w(lanes.w).h(u(4)).loop("top", { from: -u(8), to: -u(5), period: 5200 }).child(r(0, -4, w, 6, S.water)).child(r(0, 1.5, w, 1.2, S.foam).opacity(0.8))]));
    out.push(el);
  }
  if (sand) {
    const v = used.has("sand") ? 56 : 0, w = sand.w / k, h = sand.h / k, first = (L.base.sand - sand.y) / k, pitch = L.pitch.sand / k, ground = slide(P, "sand", v, { width: sand.w });
    // Raked in long lines; stones and driftwood on it.
    ground.tiles(96, 84, (n, x) => [0, 1, 2].map((i) => r(x + rnd(n, i) * 30, 10 + ((i + rnd(n, 5) * 0.6) * (h - 14)) / 3, 54, 1.2, i % 2 ? S.sandHi : S.sandLo)))
      .tiles(40, 10, (n, x) => r(x + (n % 2) * 5, first + (n % 3) * pitch - 1, 4.5, 2, S.wet)) // footprints
      .tiles(160, 130, (n, x) => { const s = x + rnd(n, 4) * 104, y = first - 14 + rnd(n, 5) * (h - first + 6); return n % 2 ? [b(s, y, 9, 5, S.metal, 2), r(s + 2, y + 1, 4, 1, S.white), r(s + 11, y + 2, 4, 3, S.seatLo)] : [r(s, y + 2, 22, 3, S.woodLo), r(s + 15, y - 1, 2, 4, S.woodLo), r(s + 2, y + 2, 14, 1, S.wood)]; });
    out.push(strip("sand", sand.x, sand.y, sand.w, sand.h, S.sand).child(ground.el).when(sand.x === 0 && lanes, (e) => e.child(r(0, 0, w, 2, S.wet))));
  }
  if (side) {
    // The quay: big stones behind an edge, bollards, a string of lanterns.
    const w = side.w / k, h = side.h / k, floor = (L.base.side - side.y) / k, row = Math.max(14, (h - 10) / 4), el = strip("side", side.x, side.y, side.w, side.h, S.pave);
    for (let y = 10, i = 0; y < h; y += row, i++) { el.child(r(0, y, w, 1.2, S.paveLo)); for (let x = (i % 2) * 28 + 12; x < w; x += 56) el.child(r(x, y, 1.2, row, S.paveLo)); }
    el.child(r(0, 0, w, 7, S.metal)).child(r(0, 0, w, 1.5, S.white).opacity(0.6)).child(r(0, 7, w, 2, S.paveLo));
    el.child(group(P, 0, 0, [...lanterns(P, w, floor), ...boardsUp(P, w * 0.53 - 13, floor - 36), ...crate(P, w * 0.69 - 16, floor - 16), ...bottle(P, w * 0.37 - 12, floor - 10), ...bollard(P, w * 0.21 - 6, floor - 14)]));
    if (side.x > 0) el.child(r(0, 0, 3, h, S.metal));
    out.push(el);
  }
  return out;
}

// Surfboards against a rack, a crate with a life ring, a bollard with its rope.
const boardsUp = ({ r, b, u, S }, x, y) => [r(x - 3, y + 24, 34, 2, S.woodLo), ...[[0, S.red2, S.white], [10, S.blue, S.yellow], [20, S.yellow, S.red2]].flatMap(([a, c, mid]) => [b(x + a, y + (a % 20 ? -3 : 0), 8, a % 20 ? 39 : 36, c, 4).rounded(u(4)), r(x + a + 3, y + 4, 2, 27, mid)])];
const crate = ({ r, b, u, S }, x, y) => [b(x, y, 20, 16, S.wood, 1), r(x + 1, y + 5, 18, 1, S.woodLo), r(x + 1, y + 10, 18, 1, S.woodLo), b(x + 5, y + 2, 11, 11, S.red2, 5).rounded(u(4)), r(x + 8, y + 5, 5, 5, S.wood), r(x + 9.5, y + 2.5, 2, 2.5, S.white), r(x + 9.5, y + 10, 2, 2.5, S.white)];
const bollard = ({ r, b, S }, x, y) => [b(x + 2, y + 3, 9, 11, DARK, 1), b(x, y, 13, 5, S.seatLo, 1), r(x + 2, y + 8, 9, 2, S.rope), r(x + 11, y + 12, 12, 1.5, S.rope)];