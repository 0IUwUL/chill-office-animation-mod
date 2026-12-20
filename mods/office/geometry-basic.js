// Geometry of the Basic style: the simple flat office from before the pixel art. It answers with
// the same fields as geometry.js, whose places and routes work on either.

import { playCorner, breakCorner } from "./geometry.js";

export const MIN_S = 0.55; // smallest sprite scale before the office scrolls
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// The scene for a W x H view with n desks, the first m of them in the team leads' room (its
// own rows at the top of the grid). idx(addr) gives an agent's desk index.
export function geometry(W, H, n, idx = () => 0, m = 0) {
  const s0 = clamp(Math.min(W / 280, H / 400), 0.6, 2.0);
  const wallH = clamp(Math.round(H * 0.15), 60, 96);
  const laneW = Math.round(clamp(22 * s0, 20, 34));
  const floorTop = wallH + 6;
  const brH = Math.round(54 * s0 + 12);
  const left = laneW + 6;
  const usable = Math.max(60, W - left - 8);
  const gap = m ? Math.round(clamp(18 * s0, 16, 26)) : 0; // the wall between the two rooms
  const availH = Math.max(60, H - floorTop - brH - 10 - gap);
  const d = Math.max(n - m, 0);
  const rowsFor = (cols) => Math.max(1, Math.ceil(m / cols) + Math.ceil(d / cols)); // at least one, so sizes stay sane

  let best = null;
  for (let cols = 1; cols <= Math.max(m, d, 1); cols++) {
    const rows = rowsFor(cols);
    const cw = Math.min(usable / cols, 130 * s0);
    const ch = Math.min(availH / rows, 130 * s0);
    const sc = Math.min(cw / 72, ch / 80, s0);
    // On a tie (plenty of room, scale capped), more columns keep the grid compact.
    if (!best || sc >= best.s - 1e-6) best = { cols, rows, cw, ch, s: sc };
  }
  let { cols, rows, cw, ch, s } = best;
  cw = Math.min(cw, 96 * s);
  ch = Math.min(ch, 104 * s);
  if (s < MIN_S) {
    s = MIN_S;
    cols = Math.max(1, Math.floor(usable / (72 * MIN_S)));
    rows = rowsFor(cols);
    cw = usable / cols;
    ch = 80 * MIN_S;
  }
  // Desks move together when that makes room for the play corner on their right.
  const corner = !m && usable - cols * 74 * s >= 80 * s ? 80 * s : 0;
  if (corner) cw = Math.min(cw, (usable - corner) / cols);
  if (n === 0) rows = 0;
  const u = (v) => v * s;
  const leadRows = Math.ceil(m / cols);
  const desksH = Math.max(rows, 1) * ch + gap;
  const top = floorTop + Math.max(0, Math.floor((availH + gap - desksH) / 2));
  const sceneH = Math.max(H, Math.ceil(floorTop + desksH + 10 + brH));
  const brTop = sceneH - brH;
  const x0 = left + Math.max(0, Math.floor(Math.min((usable - cols * cw) / 2, usable - cols * cw - corner)));
  const plate = clamp(Math.round(8 * s + 1), 8, 11);
  const deskH = u(10);
  const rowTop = (r) => top + r * ch + (r >= leadRows ? gap : 0);
  const deskTop = (r) => rowTop(r) + ch - (plate + 4) - 4 - deskH;

  // Where the glass between the meeting room and the leads' office stands (0: one room for both).
  const leadsAt = W - u(8) - m * cw, split = m && m < cols && leadsAt - laneW >= u(76) ? leadsAt : 0;
  const meetW = (split || W) - laneW, rugL = x0 - 6, rugR = rugL + cols * cw + 12;
  const play = playCorner(u, { lx: laneW, lw: rugL - laneW, rx: rugR, rw: W - rugR - 4, top: floorTop, bottom: brTop - 4, low: brTop - u(12), open: !m });
  const hallY = brTop + u(16) + 4;
  const tableTop = hallY + u(20);
  const fridgeW = u(14);
  const fridgeX = W - 8 - fridgeW;
  const counterX = fridgeX - u(42);
  const tx0 = laneW + u(30);
  // The lunch table on the left; the couch takes what's right of it.
  const caseX = counterX - u(38); // the bookcase; no chair stands in front of it
  const seats = clamp(Math.floor((Math.min(caseX + u(5), W - u(44)) - u(8) - tx0) / u(22)), 1, 4);
  const tableW = seats * u(22);
  const tableX = tx0;
  const couch = W - tableX - tableW > u(40);
  const couchX = tableX + tableW + Math.min(u(14), (W - tableX - tableW - u(36)) / 2);

  breakCorner(u, play, { W, right: W - u(24), hallY, bottom: sceneH, free: couch ? couchX + u(37) : tableX + tableW + u(4) });

  const clockX = 3, clockW = 26;
  const doorX = clockX + clockW + 8, doorW = Math.round(22 * s0), doorH = wallH - 14;
  const cell = (i) => {
    const lead = i < m, k = lead ? i : i - m;
    const r = Math.floor(k / cols) + (lead ? 0 : leadRows), c = k % cols;
    const inset = lead && m < cols ? (split ? split + u(2) - x0 + (W - u(4) - split - m * cw) / 2 : ((cols - m) * cw) / 2) : 0; // beside the meeting room, else mid-room
    const x = x0 + inset + c * cw, y = rowTop(r);
    return { r, x, y, cx: x + cw / 2, bottom: y + ch };
  };
  return {
    W, H, n, m, gap, leadRows, rowTop, s, s0, u, wallH, laneW, floorTop, cols, rows, cellW: cw, cellH: ch, sceneH, top, x0,
    plate, deskH, clockX, clockW, doorX, doorW, doorH, cell, deskTop, brTop, brH, hallY,
    tableTop, tableX, tableW, seats, fridgeX, fridgeW, counterX, idx,
    coolerX: laneW + 3,
    laneX: laneW / 2 + 1,
    lobbyY: wallH + 12,
    doorCx: doorX + doorW / 2,
    aisleY: (r) => deskTop(r) - u(19),
    seatY: (r) => deskTop(r) + u(8),
    chairTop: (r) => deskTop(r) - u(16),
    seatX: (i) => tableX + u(11) + (i % seats) * u(22),
    lunchY: tableTop + u(8),
    // What routes and views need to know about this style.
    style: "basic", spine: "clock", halfW: u(7), tallH: u(26), hideDy: u(3), big: 1,
    clockSpot: laneW / 2 + 1, fridgeSpot: fridgeX - u(5), microSpot: counterX - u(6), prepSpot: counterX + u(20),
    besideDx: Math.min(cw * 0.36, u(30)), nearDx: u(17), caseX, caseSpot: caseX - u(5), couch, couchX, couchTop: hallY + u(12),
    couchSpot: (i) => (couch ? couchX + u(i % 2 ? 25 : 11) : caseX - u(5 + (i % 2) * 14)), couchY: couch ? hallY + u(32) : hallY,
    boardX: laneW + u(8), presentX: laneW + u(42), meetX: (i, n) => laneW + u(split ? 60 : 84) + i * Math.min(u(split ? 18 : 28), (meetW - u(split ? 70 : 96)) / Math.max(1, n - 1)), split, ...play,
  };
}
