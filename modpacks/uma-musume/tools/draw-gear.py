#!/usr/bin/env python3
"""Draws what moves around the trainees of the office mod: dust, sand, dirt, water, and the tire with its rope.

    python3 draw-gear.py <folder to write to>

Plain Python 3, nothing to install; all of it is drawn here from shapes. A film each: 8 cells of 64 x 72 units below
each other, in step with those of draw-umas.py. Her box of 32 x 48 units starts at (18, 20) in a cell (the tire's: at
(50, 20)), and her feet are at y = 48.
  fx-<name>.png, gear-tire.png     pixel art with outlines, 4 pixels per unit, for V1 and V2
  the same with -flat at the end   smooth and without outlines, 2 pixels per unit, for Basic
"""
import argparse, math, os, struct, zlib
from concurrent.futures import ProcessPoolExecutor

W, H, OX, OY = 64, 72, 18, 20
INK = (34, 24, 44)


def rgb(c): return c if isinstance(c, tuple) else tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
def mix(a, b, f): return tuple(round(x + (y - x) * f) for x, y in zip(rgb(a), rgb(b)))
def shade(c, f=0.3): return mix(c, (44, 22, 84), f)      # shadows lean to violet,
def shine(c, f=0.3): return mix(c, (255, 244, 206), f)   # lights to warm yellow
def step(p, angle, l): return p[0] + math.sin(math.radians(angle)) * l, p[1] + math.cos(math.radians(angle)) * l
def around8(f): return 2 * math.pi * f / 8


# ------------------------------------------------------------------ drawing

class Cell:
    """Layers of shapes. Every layer gets a light side (above, in front) and a dark side (below, behind) and, as pixel art, an outline."""

    def __init__(self, flat, ox=OX, w=W, oy=OY, h=H):
        self.flat, self.ox, self.oy, self.uh = flat, ox, oy, h
        self.over = 3 if flat else 4                # samples per side of an output pixel
        self.n = 6 if flat else 4                   # samples per unit
        self.w, self.h = w * self.n, h * self.n
        self.ow, self.oh = (self.w, self.h) if flat else (w, h)
        self.out = [None] * (self.ow * self.oh)
        self.at = None
        self.new()

    def new(self): self.px = [None] * (self.w * self.h)

    def poly(self, c, *pts, raw=False, inside=False):
        """raw: neither light nor shadow on it; inside: only over what this layer has already."""
        value, n = (rgb(c), raw), self.n
        if self.at: pts = [self.at(*p) for p in pts]
        ys = [p[1] for p in pts]
        for y in range(max(0, int((min(ys) + self.oy) * n)), min(self.h, int((max(ys) + self.oy) * n) + 1)):
            v = (y + 0.5) / n - self.oy
            xs = sorted(x0 + (v - y0) / (y1 - y0) * (x1 - x0) for (x0, y0), (x1, y1) in zip(pts, [*pts[1:], pts[0]]) if (y0 <= v) != (y1 <= v))
            for x0, x1 in zip(xs[::2], xs[1::2]):
                a, b = max(0, math.ceil((x0 + self.ox) * n - 0.5)), min(self.w, math.ceil((x1 + self.ox) * n - 0.5))
                if b <= a: continue
                row = y * self.w
                if inside:
                    for i in range(row + a, row + b):
                        if self.px[i]: self.px[i] = value
                else: self.px[row + a:row + b] = [value] * (b - a)

    def rect(self, c, x, y, w, h, **k): self.poly(c, (x, y), (x + w, y), (x + w, y + h), (x, y + h), **k)

    def ell(self, c, x, y, rx, ry=None, **k):
        ry = rx if ry is None else ry
        self.poly(c, *[(x + rx * math.cos(i * math.pi / 14), y + ry * math.sin(i * math.pi / 14)) for i in range(28)], **k)

    def limb(self, c, a, b, wa, wb, **k):
        """A thick line with round ends."""
        d = math.atan2(b[1] - a[1], b[0] - a[0]); nx, ny = -math.sin(d) / 2, math.cos(d) / 2
        self.poly(c, (a[0] + nx * wa, a[1] + ny * wa), (b[0] + nx * wb, b[1] + ny * wb), (b[0] - nx * wb, b[1] - ny * wb), (a[0] - nx * wa, a[1] - ny * wa), **k)
        self.ell(c, *a, wa / 2, **k); self.ell(c, *b, wb / 2, **k)

    def ribbon(self, c, mid, **k):
        """A band along points [(x, y, width)]."""
        up, down = [], []
        for i, (x, y, w) in enumerate(mid):
            (x0, y0, _), (x1, y1, _) = mid[max(0, i - 1)], mid[min(len(mid) - 1, i + 1)]
            d = math.atan2(y1 - y0, x1 - x0)
            up.append((x + math.sin(d) * w / 2, y - math.cos(d) * w / 2)); down.append((x - math.sin(d) * w / 2, y + math.cos(d) * w / 2))
        self.poly(c, *up, *reversed(down), **k)

    def layer(self, light=True, line=True):
        px, w, h = self.px, self.ow, self.oh
        if not self.flat:  # an art pixel is what most of its samples are
            n, small = self.n, [None] * (w * h)
            for y in range(h):
                rows = [px[(y * n + j) * self.w:(y * n + j + 1) * self.w] for j in range(n)]
                if not any(any(r) for r in rows): continue
                for x in range(w):
                    got = [v for r in rows for v in r[x * n:x * n + n] if v]
                    if len(got) * 2 >= n * n: small[y * w + x] = max(set(got), key=got.count)
            px = small
        d = 1 if not self.flat else 5
        inside = lambda x, y: 0 <= x < w and 0 <= y < h and px[y * w + x] is not None
        for y in range(h):
            row = y * w
            if not any(px[row:row + w]) and not (line and not self.flat and any(px[max(0, row - w):row + 2 * w])): continue
            for x in range(w):
                v = px[row + x]
                if v is None:
                    if line and not self.flat:
                        near = next((px[(y + b) * w + x + a] for a, b in ((0, 1), (-1, 0), (1, 0), (0, -1)) if inside(x + a, y + b)), None)
                        if near: self.out[row + x] = mix(near[0], INK, 0.8)
                    continue
                c, raw = v
                if light and not raw:
                    if not inside(x, y + d) or not inside(x - d, y): c = shade(c, 0.3 if not self.flat else 0.2)
                    elif not inside(x, y - d) or not inside(x + d, y - d): c = shine(c, 0.28 if not self.flat else 0.2)
                self.out[row + x] = c
        self.new(); self.at = None

    def rows(self):
        """RGBA rows: 4 pixels per unit (pixel art) or 2 (smooth)."""
        if not self.flat:
            return [r for y in range(self.uh) for r in [b"".join((bytes(c) + b"\xff" if c else b"\0\0\0\0") * 4 for c in self.out[y * self.ow:(y + 1) * self.ow])] * 4]
        k, res = self.over, []
        for y in range(self.oh // k):
            line = b""
            for x in range(self.ow // k):
                got = [c for j in range(k) for c in self.out[(y * k + j) * self.ow + x * k:(y * k + j) * self.ow + x * k + k] if c]
                line += bytes([sum(c[i] for c in got) // len(got) for i in range(3)] + [255 * len(got) // (k * k)]) if got else b"\0\0\0\0"
            res.append(line)
        return res


# ------------------------------------------------------------------ what flies up, and the tire: the same clock as the films

def puffs(s, f, born, x, y, colors, life=6, drift=-3.2, big=2.0, rise=0.9):
    """A cloud thrown up at frame `born`: it grows, drifts back, and breaks up."""
    age = (f - born) % 8
    if age >= life: return
    t = age / life
    for i, (dx, dy, k) in enumerate(((0, 0, 1.0), (-2.6, -1.0, 0.8), (1.8, -0.6, 0.66), (-4.6, 0.3, 0.6))):
        size = big * k * (0.7 + 1.1 * t) * (1 - max(0, t - 0.45) * 1.5)
        if size > 0.45:
            a, b = x + drift * age + dx * (1 + t), min(47.6 - size * 0.6, y - rise * age * k + dy * (1 + t))
            s.ell(colors[1], a, b, size, size * 0.86); s.ell(colors[i % 2 * 2 % len(colors)], a + size * 0.2, b - size * 0.25, size * 0.72, size * 0.58)


def grains(s, f, born, x, y, go, colors, fall=0.6, life=6, floor=47.6):
    """Single pieces, on a curve through the air."""
    age = (f - born) % 8
    if age >= life: return
    for i, (dx, dy, size) in enumerate(go):
        a, b, k = x + dx * age, min(floor, y + dy * age + fall * age * age), size * (1 - 0.5 * age / life)
        s.rect(colors[i % len(colors)], round(a), round(b - k), max(1, round(k)), max(1, round(k))) if not s.flat else s.ell(colors[i % len(colors)], a, b - k / 2, k / 2)


def fx_dust(s, f):
    for born in (3, 7):
        puffs(s, f, born, 3, 46, ("#d8c79c", "#c4ae80", "#f0e6c8"), big=2.5); s.layer(light=False, line=False)
        grains(s, f, born, 4, 46, [(-3.2, -2.6, 2), (-4.4, -1.8, 1), (-2.2, -3.4, 1)], ("#3f7a35", "#6fb04c", "#2f6330")); s.layer(light=False, line=False)


def fx_sand(s, f):
    for born in (3, 7):
        puffs(s, f, born, 1, 46.4, ("#f6e6b8", "#e2c88e", "#fdf5dc"), big=2.8, drift=-2.8); s.layer(light=False, line=False)
        grains(s, f, born, 2, 46, [(-3.4, -3.8, 2), (-2.4, -4.6, 2), (-4.8, -2.8, 2), (-1.4, -3.2, 1), (-5.4, -4, 1), (-3, -5.2, 1)], ("#c9a468", "#fbf0cf", "#b48d55"), fall=0.72); s.layer(light=False, line=False)


def fx_dirt(s, f):
    for born in (3, 7):
        puffs(s, f, born, 0, 46.6, ("#e2c39a", "#cda274", "#ecd3b0"), big=1.9, drift=-1.6, rise=0.5, life=5); s.layer(light=False, line=False)
        grains(s, f, born, 1, 46.6, [(-1.8, -2, 2), (-2.6, -1.4, 1)], ("#7d5534", "#96683f"), life=5); s.layer(light=False, line=False)


def fx_splash(s, f):
    white, pale, blue = "#ffffff", "#cdeffa", "#86cfe8"
    for born in (0, 4):  # a hand goes in: a crown of water, then drops
        age = (f - born) % 8
        if age < 4:
            t, x = age / 4, 40 - age * 1.6
            for dx, tall, c in ((-3.4, 4, pale), (-1.2, 6.4, white), (1.4, 5.6, pale), (3.6, 3.6, white)):
                h = tall * math.sin(math.pi * (0.25 + 0.72 * t)); s.poly(c, (x + dx * (1 + t * 0.5) - 1.1, 30.6), (x + dx * (1.5 + t), 30 - h), (x + dx * (1 + t * 0.5) + 1.1, 30.6), raw=True)
            s.layer(light=False, line=False)
        grains(s, f, born, 40, 28, [(1.6, -3.4, 2), (-1.8, -3, 1), (0.4, -4.4, 1), (2.8, -2.2, 1)], (white, blue, pale), fall=0.95, life=5, floor=30.4); s.layer(light=False, line=False)
    for born in (0, 2, 4, 6):  # her feet
        grains(s, f, born, -13, 29, [(-1.4, -3.6, 2), (0.9, -3, 1), (-2.6, -2.2, 1), (-0.4, -4.2, 1)], (white, pale, blue), fall=1.1, life=4, floor=30.4); s.layer(light=False, line=False)
    ring = 1.4 * math.sin(2 * around8(f))
    for x, w, y in ((-17, 9 + ring, 30.2), (-3, 7 - ring, 30.6), (6, 8 + ring, 30.4), (31, 9 - ring, 30.4)): s.ell(white, x + w / 2, y, w / 2, 0.8, raw=True)
    for x, w, y in ((-14, 6 - ring, 33), (3, 6 + ring, 33.6), (28, 7 + ring, 32.8)): s.ell(blue, x + w / 2, y, w / 2, 0.6, raw=True)
    s.layer(light=False, line=False)


FX = {"dust": fx_dust, "sand": fx_sand, "dirt": fx_dirt, "splash": fx_splash}
TIRE_OX = 50  # its cell begins this far left of her box


def gear_tire(flat, f):
    """The tire lies flat and is dragged: it jerks forward with every push, the rope goes tight, then slack."""
    s = Cell(flat, TIRE_OX)
    pull = [0.0, 1.0, 1.7, 2.0, 1.6, 1.1, 0.6, 0.2][(f % 4) * 2]
    x, y, rubber = -28 + pull, 42.0, "#4b4658"
    s.ell("#8a5f3b", x - 3, 47.4, 17, 1.8, raw=True); s.layer(light=False, line=False)                     # the groove it leaves
    s.ell(rubber, x, y + 2.8, 13, 5.2); s.rect(rubber, x - 13, y, 26, 2.8); s.ell(rubber, x, y, 13, 5.4)
    for i in range(-5, 6):                                                                                 # tread
        a = x + 12.4 * math.sin(i * 0.27); b = y + 5.2 * math.cos(i * 0.27)
        s.rect("#2c2838", a - 0.6, b - 0.2, 1.2, 3.0, raw=True, inside=True)
    s.ell("#716a82", x + 0.3, y - 0.3, 11.2, 4.2, raw=True); s.ell(rubber, x, y, 10, 3.6, raw=True)
    s.ell("#2c2838", x, y, 6.6, 2.4, raw=True); s.ell("#a87a4d", x, y + 0.7, 5.6, 1.5, raw=True)
    s.poly("#f6ecd2", (x - 8.8, y - 2.2), (x - 6.2, y - 3.1), (x - 5.4, y - 2.5), (x - 8.0, y - 1.6), raw=True, inside=True)
    s.layer()
    a, b, sag = (x + 11, y - 0.6), (10.4, 28.6), 3.4 - 1.6 * pull
    rope = [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + sag * 4 * t * (1 - t) * 0.5, 1.7) for t in (i / 12 for i in range(13))]
    s.ribbon("#e9d3a0", rope); s.layer()
    s.ell("#e9d3a0", *a, 1.7, 1.5); s.layer()
    for born in (1, 5): puffs(s, f, born, x - 13, 46.6, ("#d9b588", "#c79a68", "#e6caa2"), big=1.9, drift=-2.2, rise=0.6)
    s.layer(light=False, line=False)
    for i, k in enumerate((0, 1, 2)): s.ell("#9b6c42", x + 11.6 + k * 1.5, 47.2 - (k == 1) * 0.5, 1.6 - k * 0.3, 1.2)  # earth pushed up in front
    s.layer(light=False, line=False)
    return s


# ------------------------------------------------------------------ files

def png(path, w, rows):
    chunk = lambda kind, data: struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, len(rows), 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + r for r in rows), 9)) + chunk(b"IEND", b""))


def film(job):
    out, name, flat = job
    rows = []
    for f in range(8):
        if name == "gear-tire": s = gear_tire(flat, f)
        else: s = Cell(flat); FX[name[3:]](s, f)
        rows += s.rows()
    png(os.path.join(out, f"{name}{'-flat' if flat else ''}.png"), W * (2 if flat else 4), rows)
    return name


if __name__ == "__main__":
    a = argparse.ArgumentParser(description="Draws the training effects of the office mod.")
    a.add_argument("out"); a = a.parse_args()
    os.makedirs(a.out, exist_ok=True)
    with ProcessPoolExecutor(4) as pool: print("drawn:", *pool.map(film, [(a.out, n, flat) for n in [*(f"fx-{k}" for k in FX), "gear-tire"] for flat in (False, True)]))
