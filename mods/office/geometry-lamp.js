// Geometry of the Lamp style ("Lamplight", concept D in design-report.md). It answers with the same
// fields as geometry.js, whose places and routes work on it.
//
// Desks stand on a rug per project, and desks nobody is working at are small, so a row of them is
// low. Narrow views (the sidebar) have the break room along the bottom; wide ones have a meeting
// room and the break room on the right, with the lane between them and the desks.

import { clamp } from "./geometry.js";

const SCALES = [4, 3, 2, 1.5, 1]; // screen pixels per art pixel
const MEET_H = 52, WIDE_ROOM = 84; // art pixels: the meeting room, and the least a wide break room needs

// Desks in lines of at most `cols`, keeping projects together; small projects share a line.
// desks = [{ project, small }], in desk order.
export function deskLines(desks, cols) {
  const groups = new Map();
  desks.forEach((d, i) => groups.set(d.project, [...(groups.get(d.project) ?? []), { i, small: d.small }]));
  const lines = [];
  let line = null;
  for (const [name, all] of groups) {
    // Only a project too big for one line puts its small desks last: less sliding about.
    const items = all.length > cols ? [...all.filter((x) => !x.small), ...all.filter((x) => x.small)] : all;
    for (let at = 0; at < items.length;) {
      if (!line || line.n >= cols || (at === 0 && items.length > cols - line.n)) lines.push(line = { segs: [], n: 0 });
      const part = items.slice(at, at + cols - line.n);
      line.segs.push({ name, first: at === 0, more: at + part.length < items.length, at: line.n, items: part });
      line.n += part.length;
      at += part.length;
    }
  }
  for (const l of lines) l.small = l.segs.every((s) => s.items.every((x) => x.small));
  return lines;
}

export function geometry(W, H, n, idx = () => 0, _m = 0, desks = null) {
  desks ??= Array.from({ length: n }, () => ({ project: "", small: false }));
  const wide = W >= 880 && W / H > 1.2;
  const kq = SCALES.find((v) => v <= (wide ? Math.min(W / 315, H / 200) : Math.min(W / 168, H / 215))) ?? 1;
  const k = (v) => Math.round(v * kq);
  const big = kq >= 4 ? 2 : 1, text = 11 * big, plateH = text + 4;
  const wallH = Math.max(60, k(wide ? 35 : 30)), floorTop = wallH + 2;

  let best = null;
  search: for (const q of SCALES.filter((v) => v <= kq)) {
    const p = (v) => Math.round(v * q);
    const bx = wide ? W - p(105) : 0, laneX = wide ? bx - p(9) : p(8);
    const left = wide ? p(6) : p(10), usable = (wide ? laneX - p(8) : W - p(2)) - left;
    const pad = p(wide ? 4 : 2), avail = H - floorTop - pad - (wide ? p(2) : p(36));
    const fullH = p(40) + plateH + 2, smallH = p(20) + plateH + 2;
    const most = Math.max(1, Math.floor(usable / p(39)));
    const roomy = !wide || H - floorTop >= p(4 + MEET_H + 8 + WIDE_ROOM);
    for (let cols = Math.min(most, Math.max(3, Math.ceil(Math.sqrt(n * 1.6)))); cols <= most; cols++) {
      const lines = deskLines(desks, cols), total = lines.reduce((h, l) => h + (l.small ? smallH : fullH), 0);
      best = { q, p, bx, laneX, left, usable, pad, avail, fullH, smallH, cols, lines, total };
      if (total <= avail && roomy) break search;
    }
  }
  const { q, p, bx, laneX, left, usable, pad, avail, fullH, smallH, cols, lines, total } = best;
  const s = (q * 24) / 26, u = (v) => v * s, rows = lines.length;
  const rowGap = rows > 1 ? clamp(Math.floor((avail - total) / (rows + 1)), 0, p(6)) : 0;
  const used = total + rowGap * Math.max(0, rows - 1);
  const sceneH = Math.max(H, floorTop + pad + used + (wide ? p(2) : p(36)));
  const brTop = wide ? floorTop + p(4 + MEET_H + 8) : sceneH - p(36);

  // Rows, cells and the rugs under them.
  // With room to spare, the ping-pong table stands under the desks, next to the lane.
  const table = n > 0 && avail - used >= p(40) ? p(34) : 0;
  const tops = [], cells = [], rugs = [];
  let y = floorTop + pad + Math.max(0, Math.floor((avail - table - used) / 2));
  const deskH = p(13);
  lines.forEach((line, r) => {
    const h = line.small ? smallH : fullH, cw = Math.floor(Math.min(usable / line.n, p(58)));
    const x0 = left + Math.floor((usable - cw * line.n) / 2), deskY = y + p(line.small ? 2 : 22);
    tops.push(deskY);
    for (const g of line.segs) {
      g.items.forEach(({ i, small }, j) => {
        const x = x0 + (g.at + j) * cw;
        cells[i] = { r, x, y, w: cw, small, cx: x + Math.round(cw / 2), bottom: deskY + deskH + 2 + plateH + p(1) };
      });
      rugs.push({ name: g.name, first: g.first, r, x: x0 + g.at * cw + Math.round(p(1) / 2), y, w: cw * g.items.length - p(1), h: g.more ? h + rowGap : h - p(2) });
    }
    y += h + rowGap;
  });
  const none = { r: 0, x: left, y: floorTop + pad, w: p(39), cx: left + p(20), bottom: floorTop + p(60) };
  const cell = (i) => cells[i] ?? none;
  const deskTop = (r) => tops[r] ?? floorTop + pad + p(22);

  // The rooms. Everything with a spot has its feet line there; `props` are top left corners.
  const props = {}, spots = {}, y0 = brTop, room = {};
  const spot = (name, x, yy, vx = x) => { spots[name] = { x, y: yy, vx, via: "hall" }; };
  if (wide) {
    const my = floorTop + p(4);
    Object.assign(room, {
      hallY: y0 + p(46), hallTo: bx + p(98), roomW: p(102),
      caseX: bx + p(4), caseY: y0 + p(14), caseSpot: bx + p(13), counterX: bx + p(25), counterTop: y0 + p(23),
      fridgeX: bx + p(74), fridgeY: y0 + p(14), coolerX: bx + p(91), coolerY: y0 + p(13), coolerSpot: bx + p(92),
      couchX: bx + p(4), couchTop: y0 + p(56),
      meet: { x: bx, y: my, w: p(102), h: p(MEET_H) }, boardX: bx + p(9), boardY: my + p(7), meetY: my + p(29), presentX: bx + p(41),
      meetX: (i, c) => bx + p(60) + i * Math.min(p(14), p(34) / Math.max(1, c - 1)),
      loungeX: (i) => bx + p(12) + ((i * 0.618 + 0.35) % 1) * p(76),
    });
    props.tank = { x: bx + p(50), y: y0 + p(58) };
    spot("feed", bx + p(44), y0 + p(81));
    props.arcade = { x: bx + p(86), y: y0 + p(56) };
    spot("arcade", bx + p(80), y0 + p(82));
    if (sceneH - y0 >= p(112)) {
      props.plant = { x: bx + p(20), y: y0 + p(84) };
      spot("waterplant", bx + p(13), y0 + p(107), bx + p(43));
      props.cat = { x: bx + p(63), y: y0 + p(98) };
      spot("pet", bx + p(56), y0 + p(106), bx + p(43));
    }
  } else {
    // From the left: the doorway, the couch, the whiteboard with the cat under it, then whatever fits.
    const hallY = y0 + p(35), counterX = W - p(95), free = counterX - p(79);
    const green = free >= p(13), shelf = free >= p(34), arcade = free >= p(51);
    Object.assign(room, {
      hallY, hallTo: W - p(12), roomW: W,
      caseX: shelf ? counterX - p(20) : null, caseY: y0 + p(12), caseSpot: shelf ? counterX - p(25) : p(62), counterX, counterTop: y0 + p(20),
      fridgeX: W - p(46), fridgeY: y0 + p(11), coolerX: W - p(29), coolerY: y0 + p(10), coolerSpot: W - p(28),
      couchX: p(20), couchTop: y0 + p(15),
      meet: null, boardX: p(55), boardY: y0 + p(5), meetY: hallY, presentX: p(82),
      meetX: (i, c) => p(100) + i * Math.min(p(18), (W - p(112)) / Math.max(1, c - 1)),
      loungeX: (i) => p(72) + ((i * 0.618 + 0.35) % 1) * (W - p(96)),
    });
    props.tank = { x: W - p(18), y: y0 + p(12) };
    spot("feed", W - p(23), hallY);
    props.cat = { x: p(59), y: y0 + p(27) };
    spot("pet", p(80), hallY);
    if (green) {
      props.plant = { x: p(79), y: y0 + p(11), tight: true }; // no room for the can beside it
      spot("waterplant", p(73), hallY);
    }
    if (arcade) {
      props.arcade = { x: counterX - p(36), y: y0 + p(8) };
      spot("arcade", counterX - p(41), hallY);
    }
  }

  if (table) {
    const x = wide ? laneX - p(58) : p(34), feet = wide ? sceneH - p(5) : brTop - p(6);
    props.pong = { x, y: feet - p(16) };
    spots.pongA = { x: x - p(5), y: feet, side: "lane" };
    spots.pongB = { x: x + p(47), y: feet, side: "lane" };
  }

  // Doors between rooms. In a narrow view the break room's stands beside the desks: full height when
  // no rug is in its way, else a low gate.
  const doors = wide ? [{ id: "meet", x: bx, y: room.meetY, across: "x" }, { id: "break", x: bx, y: room.hallY, across: "x" }] : [{ id: "break", x: laneX, y: brTop, across: "y" }];
  const doorTall = rugs.every((g) => g.x >= p(19) || g.y + g.h <= brTop - p(29));

  // Where people can walk (geometry-floor.js). They are drawn behind the desks and in front of
  // everything else, so their feet stay out of what stands on the floor.
  const lobbyY = wallH + k(4), couchFront = wide ? room.couchTop + p(20) : room.hallY, side = p(4);
  const thing = (at, tw, th) => (at ? [{ x1: at.x - side, y1: at.y, x2: at.x + tw + side, y2: at.y + th }] : []);
  const floor = {
    x1: wide ? p(7) : laneX, x2: W - p(6), y1: lobbyY, y2: wide ? sceneH - p(3) : room.hallY, turn: p(10),
    blocks: [
      ...cells.filter(Boolean).map((c) => ({ x1: c.cx - p(23), y1: tops[c.r] + p(4), x2: c.cx + p(23), y2: c.bottom + p(20) })),
      ...thing(props.pong, p(42), p(16)),
      ...(wide ? [
        { x1: laneX, y1: 0, x2: W, y2: room.meetY }, { x1: laneX, y1: room.meetY, x2: W, y2: room.hallY }, // the rooms' walls and the kitchen
        { x1: laneX, y1: room.hallY, x2: bx + p(6), y2: sceneH },
        ...thing({ x: room.couchX, y: room.couchTop }, p(38), p(20)), ...thing(props.tank, p(18), p(22)), ...thing(props.arcade, p(14), p(25)),
        ...thing(props.plant, p(22), p(22)), ...thing(props.cat, p(14), p(8)),
      ] : [{ x1: 0, y1: brTop - p(4), x2: W, y2: room.hallY }]),
    ],
    lines: [
      ...tops.map((top) => ({ y: top + p(4), from: wide ? p(7) : laneX, to: wide ? laneX : W })),
      { x: laneX, from: lobbyY, to: wide ? sceneH - p(3) : room.hallY },
      { y: lobbyY, from: 0, to: laneX }, { y: room.hallY, from: laneX, to: W },
      ...(wide ? [{ y: room.meetY, from: laneX, to: W }] : []),
    ],
  };

  floor.key = JSON.stringify([floor.x1, floor.x2, floor.y1, floor.y2, floor.blocks, floor.lines]);

  const doorX = k(2.5), doorW = k(12), doorH = k(24), clockX = k(18), clockW = k(16);
  const { counterX, couchX, couchTop, fridgeX } = room;
  return {
    W, H, n, m: 0, q, p, k, o: Math.max(1, Math.round(q / 2)), ko: Math.max(1, Math.round(kq / 2)), text, plateH, big, s, u,
    wide, wallH, floorTop, laneX, laneW: wide ? p(2) : p(10), sceneH, brTop, brH: sceneH - brTop, bx,
    cols, rows, leadRows: 0, leadH: 0, gap: 0, x0: left, cellW: p(39), rowRight: left + usable, rugs, deskH, cell, deskTop, idx,
    ...room, props, spots, doors, doorTall, fridgeW: p(13), seats: 4, couch: true, meetRow: true,
    clockX, clockW, doorX, doorW, doorH, doorCx: doorX + Math.round(doorW / 2), signW: big > 1 ? 270 : clamp(Math.round(W * 0.265), 90, 200),
    floor, couchFront, lobbyY, clockSpot: clockX + k(2), spine: "top", style: "lamp",
    aisleY: (r) => deskTop(r) + p(4), seatY: (r) => deskTop(r) + p(9),
    // Lunch is eaten standing at the counter.
    seatX: (i) => counterX + p(6 + (i % 4) * 12), lunchY: room.hallY,
    halfW: p(8), tallH: p(24), hideDy: p(1), besideDx: p(19), nearDx: p(17),
    fridgeSpot: fridgeX - p(5), microSpot: counterX - p(5), prepSpot: counterX + p(24),
    couchSpot: (i) => couchX + p(i % 2 ? 23 : 11), couchY: couchTop + p(18),
  };
}
