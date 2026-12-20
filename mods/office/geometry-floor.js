// Walking over an open floor (V2): the shortest way between two points with straight legs and few
// corners, around whatever stands there. V1 and Basic walk along corridors instead (geometry.js).
//
// floor = {
//   blocks: [{ x1, y1, x2, y2 }], where nobody's feet may be (their edges are fine),
//   lines: [{ x | y, from, to }], always open, also through a block: aisles, doorways, the lane,
//   x1, x2: how far left and right people go, turn: what a corner costs, in pixels,
// }

const EPS = 0.01;
const inside = (b, x, y) => x > b.x1 + EPS && x < b.x2 - EPS && y > b.y1 + EPS && y < b.y2 - EPS;
const onLine = (l, x, y) => (l.y != null ? Math.abs(y - l.y) < 0.6 && x >= l.from - EPS && x <= l.to + EPS : Math.abs(x - l.x) < 0.6 && y >= l.from - EPS && y <= l.to + EPS);
const sorted = (a) => [...new Set(a.map((v) => Math.round(v * 100) / 100))].sort((m, n) => m - n);

// Someone who was put down, or stopped, where nobody walks: the nearest point that is fine.
function stepOut(f, p) {
  if (f.lines.some((l) => onLine(l, p.x, p.y))) return p;
  const free = (x, y) => f.lines.some((l) => onLine(l, x, y)) || (x >= f.x1 && x <= f.x2 && !f.blocks.some((b) => inside(b, x, y)));
  if (!f.blocks.some((b) => inside(b, p.x, p.y))) return p;
  const opts = [];
  for (const b of f.blocks) opts.push({ x: p.x, y: b.y1 }, { x: p.x, y: b.y2 }, { x: b.x1, y: p.y }, { x: b.x2, y: p.y });
  for (const l of f.lines) {
    if (l.y != null && p.x >= l.from && p.x <= l.to) opts.push({ x: p.x, y: l.y });
    if (l.x != null && p.y >= l.from && p.y <= l.to) opts.push({ x: l.x, y: p.y });
  }
  const far = (o) => Math.abs(o.x - p.x) + Math.abs(o.y - p.y);
  return opts.filter((o) => free(o.x, o.y)).sort((a, b) => far(a) - far(b))[0] ?? p;
}

// Whether a straight leg is open all the way.
function clear(f, a, b) {
  const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
  if (f.lines.some((l) => onLine(l, a.x, a.y) && onLine(l, b.x, b.y))) return true;
  return !f.blocks.some((o) => x2 > o.x1 + EPS && x1 < o.x2 - EPS && y2 > o.y1 + EPS && y1 < o.y2 - EPS);
}

// The corners from a to b, both included; null when there is no way.
export function findWay(f, a0, b0) {
  const a = stepOut(f, a0), b = stepOut(f, b0);
  // Nothing beats one corner.
  for (const m of [{ x: b.x, y: a.y }, { x: a.x, y: b.y }]) if (clear(f, a, m) && clear(f, m, b)) return corners([a0, a, m, b, b0]);
  const keep = (v) => v >= f.x1 && v <= f.x2;
  const xs = sorted([a.x, b.x, ...f.blocks.flatMap((o) => [o.x1, o.x2]).filter(keep), ...f.lines.flatMap((l) => (l.x != null ? [l.x] : []))]);
  const ys = sorted([a.y, b.y, ...f.blocks.flatMap((o) => [o.y1, o.y2]), ...f.lines.flatMap((l) => (l.y != null ? [l.y] : [l.from, l.to]))]).filter((v) => Number.isFinite(v) && v >= f.y1 - 1 && v <= f.y2 + 1 || v === Math.round(a.y * 100) / 100 || v === Math.round(b.y * 100) / 100);
  const at = (list, v) => list.reduce((m, q, i) => (Math.abs(q - v) < Math.abs(list[m] - v) ? i : m), 0);
  const X = xs.length, start = at(ys, a.y) * X + at(xs, a.x), goal = at(ys, b.y) * X + at(xs, b.x);
  const seen = new Map(); // "open" answers per edge
  const open = (i, j, across) => {
    const key = (j * X + i) * 2 + (across ? 0 : 1);
    if (!seen.has(key)) {
      const x = across ? (xs[i] + xs[i + 1]) / 2 : xs[i], y = across ? ys[j] : (ys[j] + ys[j + 1]) / 2;
      seen.set(key, f.lines.some((l) => (l.y != null) === across && onLine(l, x, y)) || !f.blocks.some((o) => inside(o, x, y)));
    }
    return seen.get(key);
  };
  // The shortest way, trying what looks nearest to b first (A*); a state is a crossing and the way we came to it (0 across, 1 up or down).
  const cost = new Map(), from = new Map(), heap = [], gx = xs[goal % X], gy = ys[(goal - (goal % X)) / X], done = new Set();
  const push = (c, s) => {
    let i = heap.push([c, s]) - 1;
    for (let up; i && heap[(up = (i - 1) >> 1)][0] > heap[i][0]; i = up) [heap[i], heap[up]] = [heap[up], heap[i]];
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        let m = i;
        for (const c of [2 * i + 1, 2 * i + 2]) if (c < heap.length && heap[c][0] < heap[m][0]) m = c;
        if (m === i) break;
        [heap[i], heap[m]] = [heap[m], heap[i]];
        i = m;
      }
    }
    return top;
  };
  for (const d of [0, 1]) { cost.set(start * 2 + d, 0); push(0, start * 2 + d); }
  let end = null;
  while (heap.length) {
    const s = pop()[1], c = cost.get(s);
    if (done.has(s)) continue;
    done.add(s);
    const n = s >> 1, d = s & 1, i = n % X, j = (n - i) / X;
    if (n === goal) { end = s; break; }
    const next = (i2, j2, d2) => {
      const c2 = c + Math.abs(xs[i2] - xs[i]) + Math.abs(ys[j2] - ys[j]) + (d2 === d ? 0 : f.turn), s2 = (j2 * X + i2) * 2 + d2;
      if (c2 < (cost.get(s2) ?? Infinity) - EPS) { cost.set(s2, c2); from.set(s2, s); push(c2 + Math.abs(xs[i2] - gx) + Math.abs(ys[j2] - gy), s2); }
    };
    if (i + 1 < X && open(i, j, true)) next(i + 1, j, 0);
    if (i > 0 && open(i - 1, j, true)) next(i - 1, j, 0);
    if (j + 1 < ys.length && open(i, j, false)) next(i, j + 1, 1);
    if (j > 0 && open(i, j - 1, false)) next(i, j - 1, 1);
  }
  if (end == null) return null;
  const all = [];
  for (let s = end; s != null; s = from.get(s)) { const n = s >> 1, i = n % X; all.unshift({ x: xs[i], y: ys[(n - i) / X] }); }
  return corners([a0, ...all, b0]); // out of a block first, when they stood in one
}

// Without the points that aren't corners.
function corners(list) {
  const pts = list.filter((p, i, l) => !i || Math.abs(p.x - l[i - 1].x) + Math.abs(p.y - l[i - 1].y) > 0.05);
  return pts.filter((p, i) => {
    const m = pts[i - 1], n = pts[i + 1];
    return !m || !n || !((Math.abs(m.x - p.x) < 0.05 && Math.abs(n.x - p.x) < 0.05 && (p.y - m.y) * (n.y - p.y) > 0) || (Math.abs(m.y - p.y) < 0.05 && Math.abs(n.y - p.y) < 0.05 && (p.x - m.x) * (n.x - p.x) > 0));
  });
}