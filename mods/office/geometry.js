// Office geometry: where everything is for one view's size, and how workers get around.
//
// Plans (sim.js) name places, never pixels: {k:"door"|"lobby"|"clock"|"cooler"|"fridge"|"micro"|"prep"|"bookcase"},
// {k:"seat"|"aisle"|"beside", a:<agent address>}, {k:"lunch"|"hall", i}, {k:"pt", nx, ny} (a spot on
// the floor, normalized to the scene) and {k:"mid", from, to, f} (a point part-way along a
// trip), {k:"couch", i}, {k:"near", p} (beside someone in the break room), and for meetings in the
// lead room {k:"present"} and {k:"meet", i, n}. Every view turns those into its own coordinates and its own route, so a 340px
// sidebar and a full-screen office can differ in rows and columns and still agree on timing.
//
// Workers only walk on corridors: the lobby under the wall, the lane down the left, one aisle
// above each desk row and the hall along the top of the break room. Those lines are the
// walkable floor; nothing else (walls, desks, furniture) is ever crossed.

import { findWay } from "./geometry-floor.js";
const SCALES = [4, 3, 2, 1.5, 1]; // screen pixels per art pixel; whole ones look crispest
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The scene for a W x H view with n desks, the first m of them in the team leads' room (its
// own rows at the top of the grid). idx(addr) gives an agent's desk index.
//
// Sizes are in art pixels: k() for the wall, p() for everything below it (p shrinks first when
// there are many desks). A worker is 16 x 24, a desk 38 x 13. u() is an older unit (a worker is
// 26 of them tall) that walking speed is measured in.
export function geometry(W, H, n, idx = () => 0, m = 0) {
  const kq = SCALES.find((v) => v <= Math.min(W / 150, (H * 0.225) / 42)) ?? 1;
  const k = (v) => Math.round(v * kq);
  const wallH = Math.max(60, k(42));
  const floorTop = wallH + 2;
  const doorX = k(2) + 1, doorW = k(17), doorH = k(32);
  const laneX = doorX + Math.round(doorW / 2);
  const laneW = laneX + k(9);
  const clockX = doorX + doorW + k(5), clockW = Math.max(34, k(17));
  const big = kq >= 4 ? 2 : 1; // the wall's text doubles on a large office
  const signW = big > 1 ? 270 : clamp(Math.round(W * 0.3), 100, 210);
  const text = 11 * big, plateH = text + 4;
  const left = laneW + 4, usable = Math.max(40, W - left - 8);
  const d = Math.max(n - m, 0);
  const rowsFor = (cols) => Math.max(1, Math.ceil(m / cols) + Math.ceil(d / cols)); // at least one, so sizes stay sane

  // The biggest scale whose desks fit; few columns while rows have room, more when they don't.
  let best = null;
  for (const q of SCALES.filter((v) => v <= kq)) {
    const rowMin = Math.round(31 * q) + plateH + 6;
    const brH = Math.round(46 * q);
    const gap = m ? Math.round(5 * q) + 4 : 0; // the glass wall between the two rooms
    const pad = Math.round(4 * q) + 4; // the rug's border
    const avail = H - floorTop - brH - gap - pad;
    const most = Math.max(1, Math.min(Math.floor(usable / (42 * q)), Math.max(m, d, 1)));
    let cols = Math.min(most, Math.max(3, Math.ceil(Math.sqrt(d * 1.6))));
    while (cols < most && avail / rowsFor(cols) < rowMin * 1.15) cols++;
    const rows = rowsFor(cols), fits = avail / rows >= rowMin;
    best = { q, cols, rows, gap, pad, brH, rowMin, ch: clamp(avail / rows, rowMin, rowMin + 22 * q) };
    if (fits) break;
  }
  let { q, cols, rows, gap, pad, brH, rowMin, ch } = best;
  ch = Math.floor(ch);
  if (n === 0) rows = 0;
  const p = (v) => Math.round(v * q), s = (q * 24) / 26, u = (v) => v * s;
  // Desks move together when that makes room for the play corner on their right.
  const corner = !m && usable - cols * p(50) - p(16) >= p(76) ? p(76) : 0;
  const cw = Math.floor(Math.min(corner ? (usable - corner - p(16)) / cols : usable / cols, 74 * q));
  const leadRows = Math.ceil(m / cols), mainRows = Math.max(0, rows - leadRows);
  const leadH = leadRows ? leadRows * ch + gap - 2 : 0;
  const mainTop = floorTop + (leadRows ? leadH + 2 : 0);
  const sceneH = Math.max(H, mainTop + Math.max(mainRows, leadRows ? 0 : 1) * ch + pad + brH);
  const brTop = sceneH - brH;
  const mainH = brTop - mainTop - p(1);
  const mainPad = Math.max(0, Math.floor((mainH - mainRows * ch) / 2));
  const x0 = left + Math.max(0, Math.min(Math.floor((usable - cols * cw) / 2), usable - cols * cw - (corner ? corner + p(8) : 0)));
  const deskH = p(13);
  // The rug: all of the main office when it's tight, else just around the desks.
  const rugW = Math.min(W - laneW - 4, cols * cw + p(16)), rugH = Math.min(mainH, Math.max(mainRows, 1) * ch + p(16));
  const rugX = rugW > W - laneW - p(34) ? laneW : x0 + Math.round((cols * cw - rugW) / 2);
  const rug = { x: rugX, y: mainTop + Math.floor((mainH - rugH) / 2), w: rugX === laneW ? W - laneW - 4 : rugW, h: rugH };
  const rowTop = (r) => (r < leadRows ? floorTop + r * ch : mainTop + mainPad + (r - leadRows) * ch);
  const deskTop = (r) => rowTop(r) + Math.floor((ch - rowMin) / 2) + p(18) + 2;

  // Where the glass between the meeting room and the leads' office stands (0: one room for both).
  const leadsAt = W - p(8) - m * cw, split = m && m < cols && leadsAt - laneW >= p(62) ? leadsAt : 0;
  const meetW = (split || W) - laneW;
  const play = playCorner(p, { lx: laneW, lw: rug.x - laneW, rx: rug.x + rug.w, rw: W - rug.x - rug.w - p(1), top: mainTop, bottom: brTop, open: !m });
  const hallY = brTop + p(26);
  const tableTop = brTop + p(31);
  const fridgeW = p(13);
  const fridgeX = W - 4 - p(18); // its door opens to the right
  const counterX = fridgeX - p(49);
  const tx0 = laneW + p(14);
  // The lunch table on the left; the couch takes what's right of it.
  const caseX = counterX - p(35); // the bookcase; no chair stands in front of it
  const seats = clamp(Math.floor((Math.min(caseX - p(2), W - p(38)) - tx0) / p(19)), 1, 5);
  const tableW = seats * p(19);
  const tableX = tx0;
  const right = W - tableX - tableW, couch = right > p(36);
  const couchX = tableX + tableW + Math.round(Math.min(p(16), (right - p(34)) / 2));
  breakCorner(p, play, { W, hallY, bottom: sceneH, free: couch ? couchX + p(35) : tableX + tableW + p(4) });

  const cell = (i) => {
    const lead = i < m, j = lead ? i : i - m;
    const r = Math.floor(j / cols) + (lead ? 0 : leadRows), c = j % cols;
    const inset = lead && m < cols ? (split ? split + p(2) - x0 + Math.floor((W - p(4) - split - m * cw) / 2) : ((cols - m) * cw) / 2) : 0; // beside the meeting room, else mid-room
    const x = Math.round(x0 + inset + c * cw), y = rowTop(r);
    return { r, x, y, cx: x + Math.round(cw / 2), bottom: y + ch };
  };
  return {
    W, H, n, m, q, p, k, o: Math.max(1, Math.round(q / 2)), ko: Math.max(1, Math.round(kq / 2)), text, plateH,
    rug, big, gap, leadRows, leadH, mainTop, mainH, rowTop, s, u, wallH, laneW, floorTop, cols, rows, cellW: cw, cellH: ch, sceneH, x0,
    deskH, clockX, clockW, doorX, doorW, doorH, signW, cell, deskTop, brTop, brH, hallY,
    tableTop, tableX, tableW, seats, fridgeX, fridgeW, counterX, counterTop: brTop + p(12), idx,
    coolerX: laneW,
    laneX,
    lobbyY: wallH + k(4),
    doorCx: laneX,
    aisleY: (r) => deskTop(r) + p(4), // behind the desks: their feet don't show over the desk's edge
    seatY: (r) => deskTop(r) + p(9),
    seatX: (i) => tableX + p(9.5) + (i % seats) * p(19),
    lunchY: tableTop + p(9),
    style: "pixel", spine: "lobby", halfW: p(8), tallH: p(24), hideDy: p(1),
    clockSpot: clockX + p(2), fridgeSpot: fridgeX - p(5), microSpot: counterX - p(5), prepSpot: counterX + p(24),
    besideDx: Math.min(cw * 0.4, p(20)), nearDx: p(17), caseX, caseSpot: caseX - p(5), couch, couchX, couchTop: brTop + p(28),
    couchSpot: (i) => (couch ? couchX + p(i % 2 ? 23 : 11) : caseX - p(5 + (i % 2) * 14)), couchY: couch ? brTop + p(46) : hallY,
    boardX: laneW + p(4), presentX: laneW + p(37), meetX: (i, n) => laneW + p(split ? 53 : 66) + i * Math.min(p(18), (meetW - p(split ? 62 : 78)) / Math.max(1, n - 1)), split, ...play,
  };
}

// Where the play corner fits beside the desks: a strip left of the rug (lx, lw) and one right of it
// (rx, rw), between top and bottom. People reach the left one from the lane and the right one from
// a walkway beside the rug (sideX), which the aisles and the lobby lead to; a spot's `side` says
// which. Nobody goes there (`open` false) while the team leads' room is in the way. low: where the
// left strip ends, if higher. Returns { props, spots, sideX }, see play.js.
export function playCorner(p, { lx, lw, rx, rw, top, bottom, open, low = bottom }) {
  const props = {}, spots = {}, R = rx + rw, h = bottom - top, sideX = rx + p(4);
  const spot = (name, x, y, side = "right") => { spots[name] = { x, y, side }; };
  if (!open) return { props, spots };
  if (rw >= p(72) && h >= p(62)) {
    props.tank = { x: rx + p(14), y: top + p(3) };
    spot("feed", rx + p(8), top + p(26));
    props.arcade = { x: R - p(30), y: top + p(1) };
    spot("arcade", R - p(36), top + p(27));
    const tx = rx + Math.round((rw - p(42)) / 2);
    props.pong = { x: tx, y: bottom - p(20) };
    spot("pongA", tx - p(5), bottom - p(4));
    spot("pongB", tx + p(47), bottom - p(4));
  } else if (rw >= p(34) && h >= p(28)) {
    props.tank = { x: R - p(19), y: bottom - p(25) };
    spot("feed", R - p(25), bottom - p(2));
    if (h >= p(56)) {
      props.arcade = { x: R - p(16), y: bottom - p(54) };
      spot("arcade", R - p(22), bottom - p(28));
    }
  }
  if (lw >= p(45) && low - top >= p(28)) {
    props.plant = { x: lx + p(4), y: low - p(25) };
    spot("waterplant", lx - p(2), low - p(2), "lane");
    props.cat = { x: lx + p(21), y: low - p(9) };
    spot("pet", lx + p(15), low - p(2), "lane");
  }
  return { props, spots, ...(props.tank ? { sideX } : {}) };
}

// Without room beside the desks, the fish tank and the cat go in the break room's right corner.
// free: where the furniture on its left ends; right: where the corner does. Adds to what playCorner returned.
export function breakCorner(p, { props, spots }, { W, hallY, bottom, free, right = W }) {
  if (bottom - hallY < p(19)) return;
  const spot = (name, x, y) => { spots[name] = { x, y, vx: x, via: "hall" }; };
  if (!props.tank && right - p(22) >= free) {
    props.tank = { x: right - p(18), y: bottom - p(22) };
    spot("feed", right - p(24), hallY + p(6));
  }
  if (!props.cat && right - p(44) >= free) {
    props.cat = { x: right - p(39), y: bottom - p(9) };
    spot("pet", right - p(46), bottom - p(1));
  }
}

// ---- places ----

const rowOf = (L, a) => L.cell(Math.max(0, L.idx(a))).r;

// A place's point in this view. Internal waypoints ({k:"lane", r}) only exist inside routes.
export function pos(L, p) {
  switch (p?.k) {
    case "door": return { x: L.doorCx, y: L.wallH - 2 };
    case "lobby": return { x: L.doorCx, y: L.lobbyY };
    case "clock": return { x: L.clockSpot, y: L.lobbyY }; // their right hand reaches the clock
    case "cooler": return { x: L.coolerSpot ?? L.laneX, y: L.hallY };
    case "top": return { x: L.laneX, y: L.lobbyY }; // where the lane meets the lobby, the hall and the meeting room
    case "hallend": return { x: L.laneX, y: L.hallY };
    case "meetend": return { x: L.laneX, y: L.meetY };
    case "lounge": return { x: L.loungeX ? L.loungeX(p.i) : L.seatX(p.i), y: L.hallY };
    case "spot": return L.spots?.[p.s] ?? { x: L.laneX, y: L.hallY }; // no room for that prop in this view
    case "spotway": return { x: L.spots[p.s].vx, y: L.hallY };
    case "fridge": return { x: L.fridgeSpot, y: L.hallY };
    case "micro": return { x: L.microSpot, y: L.hallY };
    case "prep": return { x: L.prepSpot, y: L.hallY }; // also where the coffee machine is in reach
    case "lane": return { x: L.laneX, y: L.aisleY(p.r) };
    case "aisle": { const c = L.cell(Math.max(0, L.idx(p.a))); return { x: c.cx, y: L.aisleY(c.r) }; }
    case "seat": { const c = L.cell(Math.max(0, L.idx(p.a))); return { x: c.cx, y: L.seatY(c.r) }; }
    case "hall": return { x: L.seatX(p.i), y: L.hallY };
    case "lunch": return { x: L.seatX(p.i), y: L.lunchY };
    case "bookcase": return { x: L.caseSpot, y: L.hallY };
    case "couch": return { x: L.couchSpot(p.i), y: L.couchY };
    case "couchhall": return { x: L.couchSpot(p.i), y: L.hallY };
    case "near": { const x = pos(L, p.p).x; return { x: x + (p.p.k === "cooler" ? 1 : -1) * L.nearDx, y: L.hallY }; }
    case "present": return { x: L.presentX, y: L.meetY ?? L.aisleY(0) };
    case "meet": return { x: L.meetX(p.i, p.n), y: L.meetY ?? L.aisleY(0) };
    case "beside": { const c = L.cell(Math.max(0, L.idx(p.a))); return { x: c.cx - L.besideDx, y: L.aisleY(c.r) }; }
    case "pt": return { x: p.nx * L.W, y: p.ny * L.sceneH, };
    case "xy": return { x: p.x, y: p.y };
    case "mid": return sampleRoute(L, p.from, p.to, p.f).pos;
    default: return { x: L.laneX, y: L.lobbyY };
  }
}

// Which corridor a place sits on (places on the same corridor walk straight to each other).
function corr(L, p) {
  switch (p.k) {
    case "lobby": case "clock": case "top": return "lobby";
    case "lane": return `row${p.r}`;
    case "aisle": case "beside": return `row${rowOf(L, p.a)}`;
    case "cooler": case "hall": case "fridge": case "micro": case "prep": case "bookcase": case "couchhall": case "near": case "hallend": case "lounge": return "hall";
    case "present": case "meet": case "meetend": return L.meetY != null ? "meet" : "row0";
    case "spotway": return "hall";
    default: return p.corr ?? null;
  }
}

// The corridors as lines, for snapping and for the debug overlay.
export function corridors(L) {
  const lines = [];
  const right = L.x0 + L.cols * L.cellW;
  lines.push({ corr: "lobby", x1: Math.min(L.laneX, L.doorCx), y1: L.lobbyY, x2: Math.max(L.clockSpot, L.doorCx, L.laneX, L.sideX ?? 0), y2: L.lobbyY });
  lines.push({ corr: "lane", x1: L.laneX, y1: L.lobbyY, x2: L.laneX, y2: Math.max(L.hallY, L.rows ? L.aisleY(L.rows - 1) : 0) });
  for (let r = 0; r < L.rows; r++) lines.push({ corr: `row${r}`, x1: L.laneX, y1: L.aisleY(r), x2: L.wide ? L.x0 : L.sideX ?? L.rowRight ?? right, y2: L.aisleY(r) });
  lines.push({ corr: "hall", x1: L.laneX, y1: L.hallY, x2: L.hallTo ?? L.fridgeSpot, y2: L.hallY });
  const low = Object.values(L.spots ?? {}).filter((s) => s.side === "right").map((s) => s.y);
  if (L.sideX) lines.push({ corr: "side", x1: L.sideX, y1: L.lobbyY, x2: L.sideX, y2: Math.max(...low) });
  if (L.meet) lines.push({ corr: "meet", x1: L.laneX, y1: L.meetY, x2: L.meetX(1, 2), y2: L.meetY });
  return lines;
}

// The nearest point on the walkable floor (a corridor) to (x, y).
export function nearestWalkable(L, x, y) {
  let best = null;
  for (const c of corridors(L)) {
    const px = clamp(x, Math.min(c.x1, c.x2), Math.max(c.x1, c.x2));
    const py = clamp(y, Math.min(c.y1, c.y2), Math.max(c.y1, c.y2));
    const d = Math.hypot(px - x, py - y);
    if (!best || d < best.d) best = { x: px, y: py, d, corr: c.corr === "lane" || c.corr === "side" ? null : c.corr };
  }
  return best;
}

// From a place to the lane (the spine joining every corridor); the last element is on the lane.
function chain(L, p) {
  switch (p.k) {
    // The top of the lane is the lobby or the clock, whichever this style puts there.
    case "door": return L.spine === "lobby" ? [p, { k: "lobby" }] : [p, { k: "lobby" }, { k: L.spine }];
    case "lobby": case "clock": return p.k === L.spine ? [p] : [p, { k: L.spine }];
    case "present": case "meet": return [p, L.meetY != null ? { k: "meetend" } : { k: "lane", r: 0 }];
    case "couch": return [p, { k: "couchhall", i: p.i }, { k: "hallend" }];
    case "seat": return [p, { k: "aisle", a: p.a }, { k: "lane", r: rowOf(L, p.a) }];
    case "aisle": case "beside": return [p, { k: "lane", r: rowOf(L, p.a) }];
    case "hall": case "fridge": case "micro": case "prep": case "bookcase": case "couchhall": case "near": case "cooler": case "lounge": return [p, { k: "hallend" }];
    case "spot": {
      const s = L.spots?.[p.s];
      if (!s) return [{ k: "hallend" }];
      const end = { k: "hallend" };
      return s.vx === s.x ? [p, { k: "spotway", s: p.s }, end] : [p, { k: "xy", x: s.vx, y: s.y }, { k: "spotway", s: p.s }, end];
    }
    case "lunch": return [p, { k: "hall", i: p.i }, { k: "hallend" }];
    case "pt": case "mid": case "xy": {
      // A free spot: step onto the nearest corridor (straight up or down), then to the lane.
      const q = pos(L, p);
      let opts = [{ y: L.lobbyY, corr: "lobby", spine: { k: L.spine } }, { y: L.hallY, corr: "hall", spine: { k: "hallend" } }];
      for (let r = 0; r < L.rows; r++) opts.push({ y: L.aisleY(r), corr: `row${r}`, spine: { k: "lane", r } });
      // Rooms on the right: their corridors are only right of the lane, the desk aisles only left of it.
      if (L.wide) {
        opts.push({ y: L.meetY, corr: "meet", spine: { k: "meetend" } });
        opts = opts.filter((o) => o.corr === "lobby" || (q.x > L.laneX + 1) === (o.corr === "hall" || o.corr === "meet"));
      }
      let best = opts[0];
      for (const o of opts) if (Math.abs(o.y - q.y) < Math.abs(best.y - q.y)) best = o;
      if (Math.abs(q.x - L.laneX) < 1) return [{ k: "xy", x: q.x, y: q.y }, best.spine];
      return [{ k: "xy", x: q.x, y: q.y }, { k: "xy", x: q.x, y: best.y, corr: best.corr }, best.spine];
    }
    default: return [p];
  }
}

// Places beside the desks, and the walkway next to them: { x: the walkway, y, right }; else null.
function beside(L, p) {
  if (p.k === "spot") {
    const s = L.spots?.[p.s];
    return s?.side ? { x: s.side === "right" ? L.sideX : L.laneX, y: s.y, right: s.side === "right" } : null;
  }
  if (p.k !== "pt" && p.k !== "mid" && p.k !== "xy") return null;
  const q = pos(L, p);
  if (Math.abs(q.y - L.lobbyY) < 1) return null;
  if (L.sideX && q.x > L.sideX - 1 && q.y < L.brTop) return { x: L.sideX, y: q.y, right: true };
  // On the way between the lane and a spot beside it.
  const near = Object.values(L.spots ?? {}).find((s) => s.side === "lane" && Math.abs(s.y - q.y) < 1.5 && (q.x - L.laneX) * (s.x - L.laneX) > 0 && Math.abs(q.x - L.laneX) <= Math.abs(s.x - L.laneX) + 1);
  return near ? { x: L.laneX, y: q.y, right: false } : null;
}

// The whole way from a place to one beside the desks (b = beside(L, to)), ends included.
function wayBeside(L, from, to, b) {
  const xy = (x, y) => ({ k: "xy", x, y }), a = beside(L, from), q = pos(L, from);
  const last = Math.max(0, L.rows - 1);
  if (a) {
    if (Math.abs(a.y - b.y) < 1 && a.right === b.right) return [from, to];
    if (a.right === b.right) return [from, xy(a.x, a.y), xy(b.x, b.y), to];
    let y = L.lobbyY; // from one side of the desks to the other: the shortest aisle
    for (let r = 0; r < L.rows; r++) if (Math.abs(L.aisleY(r) - a.y) + Math.abs(L.aisleY(r) - b.y) < Math.abs(y - a.y) + Math.abs(y - b.y)) y = L.aisleY(r);
    return [from, xy(a.x, a.y), xy(a.x, y), xy(b.x, y), xy(b.x, b.y), to];
  }
  const A = chain(L, from), onLane = Math.abs(q.x - L.laneX) < 1 && (from.k === "pt" || from.k === "mid" || from.k === "xy");
  if (!b.right) return onLane ? [from, xy(b.x, b.y), to] : [...A, xy(b.x, b.y), to];
  // To the right: along the aisle they are on, or the lobby; from anywhere else up the lane first.
  if (onLane) {
    let y = L.lobbyY;
    for (let r = 0; r < L.rows; r++) if (Math.abs(L.aisleY(r) - q.y) + Math.abs(L.aisleY(r) - b.y) < Math.abs(y - q.y) + Math.abs(y - b.y)) y = L.aisleY(r);
    return [from, xy(L.laneX, y), xy(b.x, y), xy(b.x, b.y), to];
  }
  const i = A.findIndex((p) => /^(row|lobby)/.test(corr(L, p) ?? ""));
  if (i >= 0) return [...A.slice(0, i + 1), xy(b.x, pos(L, A[i]).y), xy(b.x, b.y), to];
  return [...A, xy(L.laneX, L.aisleY(last)), xy(b.x, L.aisleY(last)), xy(b.x, b.y), to];
}

// Over an open floor (L.floor): straight there, around what stands in between.
const ways = new Map(); // floor.key -> the ways found so far on that floor (a view makes a new L every time it is drawn)
function wayOver(L, from, to) {
  // Chairs, the couch and the front door are left and reached by the floor in front of them.
  const step = (p) => {
    const q = pos(L, p);
    if (p.k === "seat") return pos(L, { k: "aisle", a: p.a });
    if (p.k === "couch") return { x: q.x, y: L.couchFront };
    return p.k === "door" ? pos(L, { k: "lobby" }) : q;
  };
  const a = step(from), b = step(to), key = [a.x, a.y, b.x, b.y].map((v) => Math.round(v * 10)).join();
  if (!ways.has(L.floor.key)) {
    if (ways.size > 7) ways.delete(ways.keys().next().value);
    ways.set(L.floor.key, new Map());
  }
  const known = ways.get(L.floor.key);
  if (known.size > 400) known.clear();
  if (!known.has(key)) known.set(key, findWay(L.floor, a, b));
  const way = known.get(key);
  return way && tidy(L, [from, ...way.map((p) => ({ k: "xy", x: p.x, y: p.y })), to]);
}

// Waypoints (excluding the start) from one place to another, every leg straight.
export function route(L, from, to) {
  const over = L.floor && wayOver(L, from, to);
  if (over) return over;
  const near = beside(L, to), back = near ? null : beside(L, from);
  if (near || back) return tidy(L, near ? wayBeside(L, from, to, near) : wayBeside(L, to, from, back).reverse());
  const A = chain(L, from), B = chain(L, to);
  let path = null;
  outer: for (let i = 0; i < A.length; i++) {
    const c = corr(L, A[i]);
    if (!c) continue;
    for (let j = 0; j < B.length; j++) {
      if (corr(L, B[j]) === c) {
        path = [...A.slice(1, i + 1), ...B.slice(0, j + 1).reverse()];
        break outer;
      }
    }
  }
  if (!path) path = [...A.slice(1), ...B.slice().reverse()];
  return tidy(L, [A[0], ...path]);
}

// Leaves out the start, and steps that go nowhere.
function tidy(L, [start, ...path]) {
  const out = [];
  let last = pos(L, start);
  for (const p of path) {
    const q = pos(L, p);
    if (Math.abs(q.x - last.x) + Math.abs(q.y - last.y) < 0.5) {
      if (out.length) out[out.length - 1] = p;
      continue;
    }
    out.push(p);
    last = q;
  }
  return out;
}

// The points of a trip in this view, start included, and the length of each leg.
export function pathPoints(L, from, to) {
  const pts = [pos(L, from), ...route(L, from, to).map((p) => pos(L, p))];
  const legs = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.abs(pts[i].x - pts[i - 1].x) + Math.abs(pts[i].y - pts[i - 1].y);
    legs.push(d);
    total += d;
  }
  return { pts, legs, total };
}

// Where a trip is at fraction f (0..1) along its length, which leg that is, and how much of
// the trip (as a fraction) remains until that leg's corner.
export const sampleRoute = (L, from, to, f) => sampleWay(pathPoints(L, from, to), f);
export function sampleWay({ pts, legs, total }, f) {
  if (!legs.length || total < 0.5) return { pos: pts[pts.length - 1], legEndF: 1, legEnd: pts[pts.length - 1] };
  let want = clamp(f, 0, 1) * total, acc = 0;
  for (let i = 0; i < legs.length; i++) {
    if (want <= acc + legs[i] || i === legs.length - 1) {
      const k = legs[i] ? clamp((want - acc) / legs[i], 0, 1) : 1;
      const a = pts[i], b = pts[i + 1];
      return { pos: { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }, legEndF: (acc + legs[i]) / total, legEnd: b };
    }
    acc += legs[i];
  }
  return { pos: pts[pts.length - 1], legEndF: 1, legEnd: pts[pts.length - 1] };
}

// The doors between rooms (L.doors: { id, x, y, across: "x" | "y" }) a trip goes through, each
// with the fraction of the trip at which it does. across: the way people walk through it.
export function crossings(L, from, to) {
  if (!L.doors?.length) return [];
  const { pts, legs, total } = pathPoints(L, from, to), out = [];
  let acc = 0;
  for (let i = 0; i < legs.length; i++) {
    const a = pts[i], b = pts[i + 1];
    for (const d of L.doors) {
      const o = d.across === "x" ? "y" : "x";
      if (Math.abs(a[o] - d[o]) < 2 && Math.abs(b[o] - d[o]) < 2 && (a[d.across] - d[d.across]) * (b[d.across] - d[d.across]) < 0) {
        out.push({ id: d.id, f: (acc + Math.abs(d[d.across] - a[d.across])) / total });
      }
    }
    acc += legs[i];
  }
  return out;
}

// Trip length in sprite units, for timing that doesn't depend on any view's size.
export function tripUnits(L, from, to) {
  return pathPoints(L, from, to).total / L.s;
}
