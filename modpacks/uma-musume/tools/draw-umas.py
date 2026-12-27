#!/usr/bin/env python3
"""Draws the Uma Musume characters of the office mod: the pictures in umas of the Uma Musume modpack.

    python3 draw-umas.py <folder to write to> [options]      (--help lists the options)

Plain Python 3, nothing to install. Original fan pixel art, drawn here from shapes.

Seen from the front and back: a strip of 8 cells (CELLS). A cell is 56 x 64 units, half an art pixel each; the
worker's box of 32 x 48 units starts at (12, 12) in it, so ears, hair and tails have room around it.
Seen from the side, looking right: a film per motion (MOTIONS), 8 cells of 64 x 72 units below each other, the box
starts at (18, 20). What flies up around her (FX) is a film of its own, in step with hers.
  <id>.png, <id>-<motion>.png, fx-<name>.png   pixel art with outlines, 4 pixels per unit (sharp at whole scales), for V1 and V2
  the same with -flat at the end               smooth and without outlines, 2 pixels per unit, for Basic
"""
import argparse, math, os, re, struct, zlib
from concurrent.futures import ProcessPoolExecutor

FRONT_CELL = (56, 64, 12, 12)  # width, height, and where the box of 32 x 48 starts
SIDE_CELL = (64, 72, 18, 20)
CELLS = ["tail", "behind", "body", "bodyback", "head", "blink", "scared", "headback"]
MOTIONS = ["run", "slog", "pull", "swim", "stretch", "cheer"]  # seen from the side, 8 frames each
SIDE = [f"{m}{f}" for m in MOTIONS for f in range(8)]
LINE = (42, 26, 31)


def rgb(c):
    return c if isinstance(c, tuple) else tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, f):
    a, b = rgb(a), rgb(b)
    return tuple(round(x + (y - x) * f) for x, y in zip(a, b))


def dark(c, f=0.25): return mix(c, (30, 14, 40), f)
def light(c, f=0.3): return mix(c, (255, 250, 240), f)


class Cell:
    """Shapes in units, filled in order. n: samples per unit."""

    def __init__(self, n, size=FRONT_CELL):
        self.n = n
        w, h, self.ox, self.oy = size
        self.w, self.h = w * n, h * n
        self.px = [None] * (self.w * self.h)
        self.only = None
        self.at = None  # moves every point (x, y) before it is drawn: how limbs, bodies and heads take a pose
        self.under = None

    def _span(self, y, x0, x1, c):
        n = self.n
        a = max(0, math.ceil((x0 + self.ox) * n - 0.5))
        b = min(self.w, math.ceil((x1 + self.ox) * n - 0.5))
        if b <= a:
            return
        row = y * self.w
        if self.only is None:
            self.px[row + a:row + b] = [c] * (b - a)
        else:  # paint only over what is already there
            for i in range(row + a, row + b):
                if self.px[i] is not None:
                    self.px[i] = c

    def poly(self, c, *pts):
        c, n, oy = rgb(c), self.n, self.oy
        if self.at: pts = tuple(self.at(*p) for p in pts)
        ys = [p[1] for p in pts]
        for y in range(max(0, int((min(ys) + oy) * n)), min(self.h, int((max(ys) + oy) * n) + 1)):
            v = (y + 0.5) / n - oy
            xs = []
            for (x0, y0), (x1, y1) in zip(pts, pts[1:] + pts[:1]):
                if (y0 <= v) != (y1 <= v):
                    xs.append(x0 + (v - y0) / (y1 - y0) * (x1 - x0))
            xs.sort()
            for a, b in zip(xs[::2], xs[1::2]):
                self._span(y, a, b, c)

    def rect(self, c, x, y, w, h):
        self.poly(c, (x, y), (x + w, y), (x + w, y + h), (x, y + h))

    def ell(self, c, cx, cy, rx, ry, top=-99, bottom=99):
        if self.at:
            turns = [k * math.pi / 14 for k in range(28)]
            return self.poly(c, *[(cx + rx * math.cos(a), min(bottom, max(top, cy + ry * math.sin(a)))) for a in turns])
        c, n = rgb(c), self.n
        for y in range(max(0, int((cy - ry + self.oy) * n)), min(self.h, int((cy + ry + self.oy) * n) + 1)):
            v = (y + 0.5) / n - self.oy
            if not top <= v <= bottom:
                continue
            k = 1 - ((v - cy) / ry) ** 2
            if k > 0:
                r = rx * math.sqrt(k)
                self._span(y, cx - r, cx + r, c)

    def both(self, c, *pts):
        """The same shape on both sides."""
        self.poly(c, *pts)
        self.poly(c, *[(32 - x, y) for x, y in pts])

    def layer(self):
        """What was drawn since the last call becomes one layer on top of the others. Where it covers something, its
        edge shows: as an outline in pixel art, as a soft shade in the smooth drawing. So a white arm reads on a white dress."""
        new, w, n = self.px, self.w, self.n
        under = self.under = self.under or [None] * len(new)
        self.px, self.at = [None] * len(new), None
        rows = [y for y in range(self.h) if any(new[y * w:(y + 1) * w])]
        if not rows: return
        if n == 1:
            edge = {}
            for y in range(max(0, rows[0] - 1), min(self.h, rows[-1] + 2)):
                for x in range(w):
                    i = y * w + x
                    if new[i] is None:
                        near = [new[j] for ok, j in ((x > 0, i - 1), (x < w - 1, i + 1), (y > 0, i - w), (y < self.h - 1, i + w)) if ok and new[j] is not None]
                        if near: edge[i] = mix(LINE, near[0], 0.14)
            for i, c in edge.items(): under[i] = c
        else:  # rows as big numbers, one bit per sample: spreading the shape out is then a few shifts
            r = max(1, round(n * 0.45))
            bits = {y: int("".join("0" if c is None else "1" for c in new[y * w:(y + 1) * w]), 2) for y in rows}
            for y in range(max(0, rows[0] - r), min(self.h, rows[-1] + r + 1)):
                m = 0
                for d in range(-r, r + 1):
                    b = bits.get(y + d, 0)
                    for k in range(r - abs(d) + 1): m |= b << k | b >> k
                m &= ~bits.get(y, 0) & ((1 << w) - 1)
                while m:
                    x = m.bit_length() - 1
                    m ^= 1 << x
                    i = y * w + w - 1 - x
                    if under[i]: under[i] = dark(under[i], 0.24)
        for i in range(rows[0] * w, (rows[-1] + 1) * w):
            if new[i] is not None: under[i] = new[i]


# ------------------------------------------------------------------ hair

def ears(s, u, back):
    hair, cover = u["hair"], u.get("ears")
    for side in (0, 1):
        f = (lambda x: 32 - x) if side else (lambda x: x)
        out = cover or hair
        s.poly(out, (f(4.5), 6), (f(4), -1), (f(6), -8), (f(8.5), -6.5), (f(12), 0), (f(13), 4))
        if not back:
            s.poly(dark(cover, 0.3) if cover else "#e9aaa6", (f(6.3), 3), (f(5.8), -1), (f(6.7), -5.5), (f(8.2), -4), (f(9.8), 1))
            s.poly(dark(out, 0.35), (f(6.3), 3), (f(5.8), -1), (f(6.7), -5.5), (f(6.9), -1), (f(7.3), 3))
        for y, c in u.get("earbands", []):
            s.only = True
            s.rect(c, f(8.5) - 5, y, 10, 1.6)
            s.only = None


def fall(s, u, back):
    """The hair behind the body (or, from the back, over it)."""
    h, d, st = u["hair"], dark(u["hair"]), u["style"]
    tip = u.get("tips", h)
    if st in ("long", "wavy"):
        end = 40 if st == "long" else 38
        s.poly(h, (4, 8), (28, 8), (29.5, 20), (31, 31), (30, end - 2), (27, end), (25, end - 3), (22, end - 1), (10, end - 1), (7, end - 3), (5, end), (2, end - 2), (1, 31), (2.5, 20))
        if st == "wavy":
            for y in (23, 30, 36):
                s.ell(h, 1.8, y, 2.6, 3); s.ell(h, 30.2, y, 2.6, 3)
        if tip != h:
            s.only = True; s.rect(tip, -4, 25, 40, 30); s.only = None
        for x in (4, 27.2):
            s.poly(d, (x, 14), (x + 1, 14), (x + (0.2 if x > 16 else 0.8), end - 2), (x + (-0.2 if x > 16 else 0.2), end - 2))
        if back:
            for x in (9, 14, 19, 23.5):
                s.rect(dark(tip if tip != h else h), x, 20, 0.9, end - 23)
    elif st == "tails":
        for f in (lambda x: x, lambda x: 32 - x):
            s.poly(h, (f(6), 4), (f(1), 3), (f(-4), 8), (f(-7), 18), (f(-7.5), 29), (f(-5), 38), (f(-3.5), 32), (f(-1), 35), (f(0), 26), (f(1), 16), (f(5), 10))
            s.poly(tip if tip != h else d, (f(-7.4), 27), (f(-5), 38), (f(-3.5), 32), (f(-1), 35), (f(-0.2), 27), (f(-3), 24))
            s.poly(d, (f(-3), 10), (f(-2), 10), (f(-3.4), 27), (f(-4.6), 27))
    elif st == "puffs":
        for x in (1.5, 30.5):
            s.ell(h, x, 18, 5.2, 7); s.ell(h, x + (-1.5 if x < 16 else 1.5), 23, 4, 4.5)
            s.ell(d, x + (-1 if x < 16 else 1), 23.5, 1.8, 3)
    elif st == "pony":
        s.poly(h, (20, 4), (25, -3), (31, -3), (36, 3), (38, 12), (37, 22), (39.5, 30), (34, 27), (32.5, 19), (32, 11), (28, 7))
        s.poly(d, (31, 0), (34, 5), (35, 13), (34.6, 22), (36, 27), (33.6, 21), (33.2, 12))
    elif st == "sidetail":
        s.poly(h, (26, 6), (31, 5), (35, 9), (36, 17), (34, 24), (37, 29), (32, 28), (30.5, 21), (30.5, 14))
        s.poly(d, (32, 9), (34, 14), (33, 21), (33.5, 25), (32, 21), (32, 14))
    elif st == "low":
        s.poly(h, (22, 18), (29, 19), (34, 26), (35, 36), (32, 34), (30, 38), (27, 29))
    if st in ("bob", "low", "pony", "sidetail", "messy"):
        s.poly(h, (3.5, 8), (28.5, 8), (29.5, 18), (28, 25), (4, 25), (2.5, 18))
        if st == "messy":
            s.both(h, (4, 14), (0.5, 19), (3, 20), (1, 25), (6, 24.5), (9, 26), (10, 18))


BANGS = {
    "swoop": [(4.5, 13), (8, 11), (10, 14.5), (13, 9.5), (16, 12.5), (19, 10), (21, 14.5), (24, 10.5), (27.5, 13)],
    "blunt": [(4.5, 13), (6.5, 12.6), (9.5, 12.2), (12.5, 12.8), (16, 12.2), (19.5, 12.8), (22.5, 12.2), (25.5, 12.6), (27.5, 13)],
    "part": [(4.5, 17), (7.5, 15), (10.5, 11), (14, 7), (16, 6.2), (18, 7), (21.5, 11), (24.5, 15), (27.5, 17)],
    "spiky": [(4.5, 15), (7.5, 11), (9.5, 15), (12.5, 9.5), (15.8, 15.5), (18.5, 9.5), (22, 15), (24.5, 11), (27.5, 15)],
    "cover": [(4.5, 21), (8, 22), (12, 19.5), (15, 14), (17, 9), (20, 11.5), (22.5, 14), (25, 11), (27.5, 14)],
}


def head(s, u, mode):
    h = u["hair"]
    d, hi, sk = dark(h), light(h, 0.33), "#ffe2cf"
    back = mode == "headback"
    if back:
        fall(s, u, True)
        ears(s, u, True)
        s.ell(h, 16, 12, 12.6, 11.8)
        for x in (9, 15.5, 22):
            s.rect(d, x, 11, 0.9, 10)
        s.poly(hi, (7, 6), (13, 3.5), (13, 4.6), (7, 7.4))
        for f in u.get("wear", []):
            f(s, True)
        return
    ears(s, u, False)
    # Face.
    s.ell(h, 16, 11, 12.7, 10.8, bottom=13)
    s.poly(sk, (6, 8), (26, 8), (26.4, 17), (24.5, 21), (20.5, 23.6), (11.5, 23.6), (7.5, 21), (5.6, 17))
    s.poly(dark(sk, 0.05 if u.get("bangs") == "part" else 0.12), (6, 8), (26, 8), (26.3, 14), (22, 15.4), (10, 15.4), (5.7, 14))  # the shade of the bangs
    for x in (7, 22.6):
        s.rect("#ffb3a6", x, 18.6, 2.4, 1.3)
    eye(s, u, mode)
    for f in u.get("face", []):
        f(s, mode)
    # Hair: a cap, locks along the face, bangs with a shine across them.
    s.ell(h, 16, 11, 12.7, 10.8, bottom=9)
    long = u["style"] in ("long", "wavy", "tails")
    low = 29 if long else 24
    s.both(h, (3.4, 8), (8, 8), (7.2, 14), (7, 20), (5.6, low), (4, low - 2), (2.8, 18))
    s.both(d, (4.2, 13), (5, 13), (5, low - 3), (4.4, low - 4))
    b = u.get("bangs", "swoop")
    s.poly(h, (4, 7), *BANGS[b], (28, 7))
    for x, y in BANGS[b][2:-1:2 if b != "blunt" else 1]:
        s.rect(d, x - 0.4, y - 4, 0.9, 2.6)
    s.poly(hi, (7.5, 6.2), (11, 4.2), (14, 3.6), (14, 5), (11, 5.6), (7.5, 7.6))
    s.poly(hi, (18.5, 3.6), (22.5, 4.8), (24.4, 6.6), (24.4, 7.8), (22, 6.2), (18.5, 5))
    if "streak" in u:
        s.poly(u["streak"], *u.get("streakat", [(14, 0.6), (17.5, 0.4), (18.2, 6), (16.4, 11.5), (13.6, 9.6), (13, 5)]))
    if "ahoge" in u:
        c = u["ahoge"]
        s.poly(c, (15, 1), (14.4, -4), (16.6, -7.4), (20.4, -7), (21, -5), (18, -5.6), (16.4, -3.2), (17, 1))
    for f in u.get("wear", []):
        f(s, False)


def eye(s, u, mode):
    left, right = u["eye"] if isinstance(u["eye"], list) else (u["eye"], u["eye"])
    for x, c in ((8.5, left), (19.5, right)):
        inner = x < 16  # which side the nose is on
        if mode == "blink":
            s.rect(LINE, x + 0.5, 17, 3, 1); s.rect(LINE, x - 0.5 if inner else x + 3.5, 16, 1, 1)
        elif mode == "scared":
            s.rect("#ffffff", x - 0.5, 12.5, 5, 6); s.rect(LINE, x - 0.5, 11.5, 5, 1); s.rect(c, x + 1, 14.5, 2, 2.5); s.rect(LINE, x + 1.5, 15.5, 1, 1)
        else:
            s.rect("#ffffff", x, 13.5, 4, 5)
            s.rect(LINE, x - 0.5, 12.5, 5, 1.1); s.rect(LINE, x - 0.5 if inner else x + 3.5, 13.5, 1, 1)
            s.rect(dark(c, 0.45), x + 0.5, 13.5, 3, 5); s.rect(c, x + 0.5, 15.5, 3, 2); s.rect(light(c, 0.5), x + 0.5, 17.5, 3, 1)
            s.rect("#ffffff", x + 0.5, 14.5, 1, 1)
    if mode == "scared":
        s.rect("#7a2a2a", 14.5, 19.5, 3, 2.6); s.rect("#e8788a", 14.5, 21, 3, 1)
    elif mode == "blink":
        s.rect("#a8584e", 15, 20.5, 2, 1)
    else:
        s.rect("#a8584e", 14.5, 20, 3, 1); s.rect("#e8788a", 15, 21, 2, 0.8)


# ------------------------------------------------------------------ what they wear on the head

def bow(c, x, y, k=1.0, knot=None):
    def f(s, back):
        s.poly(c, (x, y), (x - 3.4 * k, y - 2.2 * k), (x - 3.4 * k, y + 2.2 * k)); s.poly(c, (x, y), (x + 3.4 * k, y - 2.2 * k), (x + 3.4 * k, y + 2.2 * k))
        s.rect(knot or dark(c), x - 0.8 * k, y - 0.9 * k, 1.6 * k, 1.8 * k)
    return f


def dot(c, x, y, r, mid=None):
    def f(s, back):
        s.ell(c, x, y, r, r)
        if mid: s.ell(mid, x, y, r * 0.5, r * 0.5)
    return f


def band(c, y=5.0, h=1.7, trim=None):
    def f(s, back):
        s.only = True
        pts = [(3, y + 3), (8, y + 0.6), (16, y - 0.4), (24, y + 0.6), (29, y + 3)]
        s.poly(c, *pts, *[(a, b + h) for a, b in reversed(pts)])
        if trim: s.poly(trim, *[(a, b + h - 0.7) for a, b in pts], *[(a, b + h) for a, b in reversed(pts)])
        s.only = None
    return f


def shape(c, *pts, back=True):
    def f(s, isback):
        if back or isback is not True: s.poly(c, *pts)
    return f


def tiara(s, back):
    if back: return
    s.poly("#8fa6d8", (10, 7), (12, 4), (13.5, 5.2), (16, 1.6), (18.5, 5.2), (20, 4), (22, 7), (16, 5.8)); s.rect("#5fd0f0", 15.2, 3.6, 1.6, 1.8)


def diamonds(s, back):
    if back: return
    for i, x in enumerate((8, 12, 16, 20, 24)):
        y = 7.6 + abs(i - 2) * 0.7
        s.poly("#2f3038", (x, y - 3), (x + 2.4, y), (x, y + 3), (x - 2.4, y)); s.poly("#ffd83a", (x, y - 1.9), (x + 1.5, y), (x, y + 1.9), (x - 1.5, y))


def pillbox(s, back):
    s.poly("#7a4d36", (11, -4.6), (21, -4.6), (21.8, 1.6), (10.2, 1.6)); s.rect("#5c3626", 10.4, 0, 11.2, 1.2); s.rect("#96644a", 11, -4.6, 10, 1.2)
    if not back: s.ell("#e8c25a", 16, -1.6, 2, 2); s.ell("#7a4d36", 16, -1.6, 0.8, 0.8)


def tophat(s, back):
    s.ell("#2b2f5c", 10, 2.6, 7, 2.4); s.poly("#383e78", (5.6, 2), (6, -3.6), (13.4, -4.4), (14.6, 1.4)); s.rect("#202447", 5.7, 0, 8.8, 1.4)
    s.ell("#5a74d8", 5, 3.4, 2.7, 2.6); s.ell("#8fa6f2", 5, 3.2, 1.2, 1.1)


def crown(s, back):
    s.poly("#e874b8", (11.4, 1), (10.8, -3), (13, -5.4), (16, -6.4), (19, -5.4), (21.2, -3), (20.6, 1)); s.rect("#f2c33c", 11, -0.6, 10, 1.8)
    s.rect("#f2c33c", 15.4, -8, 1.3, 6.6); s.rect("#f2c33c", 14.6, -7.2, 2.9, 1)


def mask(s, mode):
    s.poly("#f4f2ee", (6, 13), (12, 12), (16, 14.4), (20, 12), (26, 13), (26, 18), (21, 20), (16, 17.6), (11, 20), (6, 18))
    s.poly("#e2422f", (6, 12.2), (12, 11), (16, 13.4), (20, 11), (26, 12.2), (26, 13.4), (20, 12.4), (16, 14.8), (12, 12.4), (6, 13.4))
    s.poly("#e2422f", (6, 18), (11, 19.4), (16, 17), (21, 19.4), (26, 18), (26, 19), (21, 20.6), (16, 18.2), (11, 20.6), (6, 19))
    eye(s, {"eye": "#2f9ad8"}, mode)


# ------------------------------------------------------------------ bodies (front: True, or False from behind)

def torso(s, c, low=34.5):
    s.poly(c, (10, 22.4), (22, 22.4), (23.2, 26), (22, low), (10, low), (8.8, 26))
    s.poly(dark(c, 0.16), (20.4, 22.4), (22, 22.4), (23.2, 26), (22, low), (20, low), (21, 26))


def skirt(s, c, hem=None, low=41.0, wide=10.5, pleats=True, top=33.0, under=None):
    if under: s.poly(under, (16 - wide + 0.8, low - 2), (16 + wide - 0.8, low - 2), (16 + wide, low + 1.4), (16 - wide, low + 1.4))
    s.poly(c, (10, top), (22, top), (16 + wide, low), (16 - wide, low))
    if pleats:
        for k in (-0.62, -0.2, 0.22, 0.64):
            s.poly(dark(c, 0.2), (16 + k * 5.4, top + 1.6), (16 + k * 5.4 + 0.9, top + 1.6), (16 + k * wide + 1, low), (16 + k * wide, low))
    if hem:
        t = 1 - 1.9 / (low - top); x = 6 + (wide - 6) * t
        s.poly(hem, (16 - x, low - 1.9), (16 + x, low - 1.9), (16 + wide, low), (16 - wide, low))


def shorts(s, c, low=39.0):
    s.poly(c, (9.8, 33), (22.2, 33), (23, low), (16.8, low), (16, 36.6), (15.2, low), (9, low))


def coat(s, c, trim=None, low=45.0, front=True, wide=11.5):
    """The tails of a long coat, open in front."""
    if front:
        for f in (lambda x: x, lambda x: 32 - x):
            s.poly(c, (f(9.4), 30), (f(12.4), 32), (f(11), 38), (f(9.6), low), (f(16 - wide), low - 1.4))
            if trim: s.poly(trim, (f(12.4), 32), (f(11), 38), (f(9.6), low), (f(8.5), low), (f(10), 38), (f(11.4), 32))
    else:
        s.poly(c, (9.4, 30), (22.6, 30), (16 + wide, low - 1.4), (16, low), (16 - wide, low - 1.4)); s.rect(dark(c), 15.6, 35, 0.9, low - 36)
        if trim: s.poly(trim, (16 - wide + 0.3, low - 2.6), (16, low - 1.2), (16 + wide - 0.3, low - 2.6), (16 + wide, low - 1.4), (16, low), (16 - wide, low - 1.4))


def lapels(s, c, w=2.4, low=33.0):
    s.both(c, (10.2, 22.4), (10.2 + w + 1, 22.4), (11.4 + w, low), (10, low))


def collar(s, c, deep=28.5):
    s.poly(c, (10, 22), (22, 22), (22.4, 25), (16, deep), (9.6, 25))
    s.poly("#ffe2cf", (13, 22), (19, 22), (16, 25.4))


def tie(s, c, low=31.0): s.poly(c, (15, 24), (17, 24), (17.7, low - 1.6), (16, low), (14.3, low - 1.6))
def ribbon(s, c, y=25.5, k=1.0): bow(c, 16, y, k)(s, False)
def buttons(s, c, xs=(13.4, 17.6), ys=(27, 29.6, 32)): [s.rect(c, x, y, 1.1, 1.1) for x in xs for y in ys]
def belt(s, c, y=32.6, buckle="#e8c25a"): s.rect(c, 9.9, y, 12.2, 1.6); buckle and s.rect(buckle, 15, y - 0.1, 2, 1.8)
def pads(s, c): s.both(c, (7.4, 23), (12, 22), (12, 24.4), (7.6, 25.8))


GOLD, WHITE, SKIN = "#e8bd4a", "#f7f4f2", "#ffe2cf"


def b_special(s, f):
    skirt(s, WHITE, "#b05ccc", wide=11.5, under="#8a45a8"); torso(s, WHITE)
    s.poly("#5b3a63", (10.4, 28.4), (21.6, 28.4), (22, 34), (10, 34))
    if f: lapels(s, "#ee7cc0", 1.2, 28.4); s.poly("#5b3a63", (13.4, 23), (18.6, 23), (18, 30), (14, 30)); ribbon(s, "#6a86cc", 24.6, 0.7); s.rect(GOLD, 14.6, 30, 2.8, 1.4)

def b_suzuka(s, f):
    skirt(s, WHITE, None, wide=10.5); s.poly("#3fa564", (7.2, 37), (24.8, 37), (25.2, 38.4), (6.8, 38.4)); s.poly("#3fa564", (6.2, 39.6), (25.8, 39.6), (26.3, 41), (5.7, 41))
    torso(s, WHITE); s.rect("#3fa564", 9.9, 32.4, 12.2, 1.7)
    if f: collar(s, "#3fa564", 29); ribbon(s, "#33304a", 26.6, 0.9); s.rect(GOLD, 15.4, 24.8, 1.2, 1)
    else: s.poly("#3fa564", (9.6, 22), (22.4, 22), (22.4, 27.4), (9.6, 27.4))

def b_teio(s, f):
    if not f: s.poly("#c23a52", (10, 23), (22, 23), (24, 33), (16, 31), (8, 33))
    skirt(s, WHITE, "#3a6fdc"); torso(s, WHITE)
    s.poly("#3a6fdc", (9, 28), (14, 30), (14, 34.4), (10, 34.4)); s.poly("#3a6fdc", (23, 28), (18, 30), (18, 34.4), (22, 34.4))
    if f: lapels(s, "#3a6fdc", 0.8, 30); s.poly("#f590b8", (14, 23), (18, 23), (18.6, 29), (16, 30.6), (13.4, 29)); buttons(s, GOLD, (12, 19), (29, 32))
    pads(s, "#c23a52") if f else None

def b_mcqueen(s, f):
    if f: skirt(s, "#3b3036", low=40, wide=8)
    coat(s, "#2f2b36", GOLD, 43.5, f, 12); s.poly("#e6def2", (4, 42), (8.8, 43.6), (8.6, 45), (3.6, 43.6)); s.poly("#e6def2", (28, 42), (23.2, 43.6), (23.4, 45), (28.4, 43.6))
    torso(s, "#2f2b36")
    if f: s.poly(WHITE, (13, 22), (19, 22), (18.2, 33), (13.8, 33)); s.poly("#5cbcb8", (14.2, 23), (17.8, 23), (18.4, 28), (16, 29.6), (13.6, 28)); s.rect("#5cbcb8", 13.9, 31, 4.2, 1); buttons(s, GOLD, (11.2, 19.8), (27, 30))

def b_goldship(s, f):
    skirt(s, "#d1283a", GOLD, wide=9.6, pleats=False); s.rect(dark("#d1283a"), 12, 34, 0.9, 6); s.rect(dark("#d1283a"), 19.2, 34, 0.9, 6)
    torso(s, "#d1283a"); belt(s, "#6b3f2c")
    if f: s.poly(SKIN, (12, 22), (20, 22), (18.6, 23.6), (13.4, 23.6)); s.rect(GOLD, 12.2, 25, 0.9, 7.4); s.rect(GOLD, 18.9, 25, 0.9, 7.4); ribbon(s, "#9c1428", 24.4, 1.0); buttons(s, GOLD, (14.2, 16.8), (28, 30.4))
    s.poly("#6b3f2c", (9.9, 30.6), (22, 33.6), (22, 35), (9.9, 32))

def b_vodka(s, f):
    s.poly(SKIN, (11, 27), (21, 27), (21.4, 34), (10.6, 34)); shorts(s, "#2f2c38"); belt(s, "#6a625c", 32.8, "#d8d4cc")
    if f: s.poly("#ffcf33", (11, 23), (21, 23), (21, 29), (11, 29)); s.poly(SKIN, (13.6, 22), (18.4, 22), (16, 25)); s.rect(GOLD, 15.4, 25, 1.2, 1.6); s.both("#35323f", (9.4, 22), (13, 22), (12.4, 32), (9.2, 32)); s.both("#8fd8e0", (12.4, 22), (13.2, 22), (12.6, 32), (12, 32))
    else: torso(s, "#35323f", 32); s.rect("#ffcf33", 12, 26, 8, 1.4)

def b_scarlet(s, f):
    skirt(s, "#2f55b8", GOLD, wide=11)
    if f: s.poly(WHITE, (14.4, 34), (18.4, 34), (20.6, 39.4), (13.4, 39.4))
    torso(s, "#2f55b8")
    if f: s.poly(WHITE, (10.4, 22), (21.6, 22), (22.2, 26.6), (16, 29), (9.8, 26.6)); s.rect("#c9d4ee", 15.6, 24, 0.8, 4.4); ribbon(s, "#26345c", 23.6, 0.7); buttons(s, GOLD, (13.2, 17.8), (30, 32.2))

def b_rice(s, f):
    skirt(s, "#2e3266", "#7a2f55", wide=11.5, under="#1f1c30"); torso(s, "#2e3266")
    if f: s.poly(SKIN, (9.4, 22), (22.6, 22), (22.4, 24.6), (9.6, 24.6)); s.poly("#1f1c30", (9, 24.2), (23, 24.2), (23, 25.8), (9, 25.8)); s.rect("#1f1c30", 14, 22, 4, 1); s.ell("#5a74d8", 16, 26, 1.8, 1.7); s.rect("#7a2f55", 15.6, 28.4, 0.9, 5)
    belt(s, "#7a4a34")

def b_bourbon(s, f):
    s.both("#6d7080", (3.4, 32), (9.6, 32.6), (10, 38), (7, 45), (4.6, 45), (3, 38)); [s.ell("#f03cc8", x, 36, 2, 2.4) for x in (6, 26)]; [s.ell("#ffd0f4", x, 36, 0.8, 1) for x in (6, 26)]
    s.poly("#cfe0ee", (9.8, 33), (22.2, 33), (23, 38), (9, 38)); torso(s, WHITE); s.rect("#8a8d9c", 9.9, 32.6, 12.2, 1.4)
    if f: s.rect("#4a4c5a", 12, 22, 8, 1.8); tie(s, "#f03cc8", 31); s.both("#c4c8d8", (9.2, 26), (11.4, 28), (11, 32.6), (10, 32.6))

def b_grass(s, f):
    skirt(s, WHITE, None, wide=10.8); s.poly("#c9493f", (7.6, 37), (24.4, 37), (24.8, 38.4), (7.2, 38.4)); s.poly("#9fb4dc", (6, 40), (26, 40), (26.6, 41), (5.4, 41))
    torso(s, "#33539c")
    if f: collar(s, WHITE, 30); s.poly("#33539c", (13.4, 22.8), (14.2, 22.8), (16.4, 27), (15.6, 27.6)); s.rect("#c9493f", 14.4, 25.6, 3.2, 1.2); ribbon(s, WHITE, 32.4, 1.1)
    else: s.poly(WHITE, (9.6, 22), (22.4, 22), (22.4, 28), (9.6, 28)); s.rect("#33539c", 10.6, 26.2, 10.8, 0.9)

def b_elcondor(s, f):
    if f: skirt(s, "#5a4fa8", WHITE, low=39.5, wide=8)
    coat(s, "#d93424", "#f0d0b0", 45.5, f, 12.5); torso(s, "#d93424")
    if f: s.poly("#f5c636", (12, 22), (20, 22), (20.4, 33), (11.6, 33)); s.poly(SKIN, (13.6, 22), (18.4, 22), (16, 24.6)); buttons(s, "#b87a1c", (13.2, 17.8), (26, 28.6, 31)); belt(s, "#7a4a30")
    else: s.poly("#f0d0b0", (12, 25), (20, 25), (16, 30))

def b_oguri(s, f):
    skirt(s, "#27406e", GOLD, wide=10.8); torso(s, WHITE)
    s.both(WHITE, (9.6, 30), (12.4, 33), (10.6, 39), (6.2, 38))
    if f: s.poly("#27406e", (10, 22), (22, 22), (21.6, 25), (16, 29), (10.4, 25)); tie(s, "#cf3040", 32); s.poly("#ffc92e", (16, 23.4), (17, 25.6), (19.4, 25.8), (17.6, 27.2), (18.2, 29.6), (16, 28.2), (13.8, 29.6), (14.4, 27.2), (12.6, 25.8), (15, 25.6)); buttons(s, GOLD, (11, 20), (30,))
    else: s.poly("#27406e", (9.6, 22), (22.4, 22), (22.4, 28), (9.6, 28))

def b_tamamo(s, f):
    s.poly(SKIN, (11, 27), (21, 27), (21.4, 34), (10.6, 34)); shorts(s, WHITE, 43); belt(s, "#c93a3e", 33, WHITE)
    if f: s.poly("#2f55d0", (11, 22), (21, 22), (21, 29), (11, 29)); s.poly(WHITE, (17, 23.4), (14.4, 26), (16, 26), (14.8, 28.4), (18, 25.4), (16.4, 25.4)); s.both("#3f86dc", (9, 22), (12.6, 22), (12, 33), (8.4, 34)); s.both("#c93a3e", (11.8, 22), (13.4, 22), (12.4, 27)); s.both("#c93a3e", (8.4, 32.8), (12, 32), (12, 33.4), (8.4, 34.4))
    else: torso(s, "#3f86dc", 33); s.rect("#c93a3e", 9.8, 32, 12.4, 1.6)

def b_rudolf(s, f):
    if not f: s.poly("#c42f38", (17, 23), (24, 23), (28, 40), (18, 38))
    skirt(s, "#1f6b4a", None, wide=10.2, under="#f3e2bc"); torso(s, "#1f6b4a")
    if f: s.poly("#f3ead8", (13.4, 22), (18.6, 22), (17.8, 26), (14.2, 26)); s.poly(GOLD, (21.6, 24), (21.6, 25.4), (16, 29.6), (11, 28.6), (11, 27.4), (16, 28.2)); buttons(s, GOLD, (13.6, 17.4), (30.4,)); s.poly("#c42f38", (22, 23.6), (25.4, 25), (27.4, 36), (23.6, 34)); pads(s, GOLD)
    belt(s, GOLD, 32.8, "#fff2c0")

def b_urara(s, f):
    shorts(s, "#d93a78", 38.6); s.poly(WHITE, (10, 22.4), (22, 22.4), (23.2, 26), (23.4, 36.6), (8.6, 36.6), (8.8, 26)); s.rect("#d93a78", 8.7, 35.4, 14.6, 1.3)
    if f: s.both("#d93a78", (11.8, 22.4), (12.8, 22.4), (12.2, 35.4), (11.2, 35.4)); s.poly("#d93a78", (13, 22), (19, 22), (16, 25.4)); s.poly(SKIN, (13.8, 22), (18.2, 22), (16, 24.2))

def b_nature(s, f):
    skirt(s, "#43302f", None, wide=11, under="#c92f38"); torso(s, "#43302f")
    if f: s.poly("#efdcc2", (11.6, 22), (20.4, 22), (19, 25.6), (13, 25.6)); ribbon(s, "#2f8a4c", 24.6, 1.1, ); s.rect("#c92f38", 12.8, 24.2, 6.4, 0.9); buttons(s, GOLD, (13.4, 17.6), (28.4, 31))

def b_cafe(s, f):
    if f: skirt(s, "#26232f", "#8a8698", low=40, wide=8.4)
    coat(s, "#33415a", "#d8b440", 46, f, 12); torso(s, "#33415a")
    if f: s.poly("#1f1c27", (12.8, 22), (19.2, 22), (18.8, 33), (13.2, 33)); s.poly(WHITE, (14, 22), (18, 22), (16, 24.6)); tie(s, "#ffd23c", 30); belt(s, "#1f1c27")

def b_tachyon(s, f):
    s.poly("#e9c452", (10, 30), (22, 30), (22.4, 39.4), (9.6, 39.4)); s.rect(dark("#e9c452"), 9.7, 37.8, 12.6, 1.5)
    coat(s, "#f2eee6", "#cfc8bc", 45.5, f, 12.5); torso(s, "#f2eee6")
    if f: s.poly("#e9c452", (12.4, 22), (19.6, 22), (20, 35), (12, 35)); s.poly("#3a3444", (13, 22), (19, 22), (17.6, 25), (14.4, 25)); tie(s, "#d8a02c", 29.4); [s.rect(c, 20.6, y, 1.6, 1.3) for c, y in (("#4fb0e0", 28), ("#e8783c", 30), ("#4fb0e0", 32))]

def b_maruzen(s, f):
    skirt(s, "#d8402a", None, wide=10.4); s.poly("#ffc93a", (6.5, 38), (25.5, 38), (25.8, 38.9), (6.2, 38.9)); s.poly("#ffc93a", (5.9, 40), (26.1, 40), (26.4, 41), (5.6, 41))
    torso(s, "#d8402a")
    if f: s.poly("#6b3c2c", (12.4, 26), (19.6, 26), (19.6, 33.4), (12.4, 33.4)); collar(s, "#8a2a24", 28.6); s.rect("#ffc93a", 10, 25, 2.4, 0.8); s.rect("#ffc93a", 19.6, 25, 2.4, 0.8); ribbon(s, WHITE, 27.4, 1.1); buttons(s, GOLD, (15.4,), (29.6, 31.6))

def b_kitasan(s, f):
    skirt(s, WHITE, "#2b3350", low=40, wide=9); coat(s, "#2b3350", "#d8303a", 42.5, f, 11.5); torso(s, "#2b3350")
    if f: s.poly("#d9a850", (12.6, 24), (19.4, 24), (19.6, 33), (12.4, 33)); s.poly(SKIN, (13.4, 22), (18.6, 22), (17.4, 25), (14.6, 25)); lapels(s, "#d8303a", 0.9, 34); s.poly(WHITE, (12.4, 28), (19.6, 28), (16, 31)); belt(s, WHITE, 32.4, "#d8303a")
    else: s.ell("#d8303a", 16, 28, 3.4, 3.4); s.ell(WHITE, 16, 28, 1.8, 1.8)

def b_satono(s, f):
    skirt(s, "#5a9a55", GOLD, low=43.5, wide=13, under="#33403a"); torso(s, "#5a9a55")
    if f: s.poly("#f6eeda", (12.4, 24), (19.6, 24), (19.4, 29), (12.6, 29)); s.poly("#5a3c38", (10.4, 28.6), (21.6, 28.6), (22, 34), (10, 34)); buttons(s, GOLD, (13.6, 17.4), (29.6, 31.6)); s.poly("#33403a", (13.4, 22), (18.6, 22), (16, 25)); s.rect(GOLD, 15.4, 23, 1.2, 1.4)
    else: s.poly("#5a3c38", (10.2, 29.6), (21.8, 29.6), (22, 34), (10, 34)); ribbon(s, "#5a3c38", 32, 1.2)

def b_turbo(s, f):
    s.poly(WHITE, (9.6, 22.4), (22.4, 22.4), (24, 38), (8, 38)); s.poly(dark(WHITE, 0.14), (21, 22.4), (22.4, 22.4), (24, 38), (21.6, 38)); s.poly("#d42a78", (8, 37), (24, 37), (24.2, 40), (7.8, 40))
    if f: s.poly("#2c2a34", (12, 22), (20, 22), (20, 30.6), (12, 30.6)); s.rect(WHITE, 15.6, 22, 0.9, 8); s.ell("#2c2a34", 13, 34, 1.7, 1.7); s.ell("#3fa0f0", 20, 33.6, 2, 2); s.rect("#3fa0f0", 18.6, 31, 1, 2)
    s.both("#2c2a34", (9.4, 22), (12.6, 22), (11.4, 25), (9, 25))

def b_bakushin(s, f):
    shorts(s, "#3b3244", 39.4); torso(s, WHITE)
    if f:
        [s.poly("#f26a9e", (9.6 + 0.1 * i, 25 + 3 * i), (22.4 - 0.1 * i, 25 + 3 * i), (22.3 - 0.1 * i, 26.5 + 3 * i), (9.7 + 0.1 * i, 26.5 + 3 * i)) for i in range(3)]
        s.poly("#f26a9e", (13, 24), (19, 24), (19, 34), (16, 37.4), (13, 34)); buttons(s, GOLD, (13.6, 17.4), (27, 29.8, 32.4)); s.poly("#f0a82e", (13.6, 22.6), (18.4, 22.6), (16, 26))
    else: s.rect("#f26a9e", 9.6, 26, 12.8, 2); s.rect("#f26a9e", 9.9, 30, 12.2, 2)
    pads(s, GOLD)

def b_opera(s, f):
    if not f: s.poly("#6b2f80", (10, 23), (22, 23), (27, 42), (16, 40), (5, 42))
    skirt(s, WHITE, "#f0a2d0", wide=11); [s.poly("#ea6cb4", (16 + k * 5.4, 34), (16 + k * 5.4 + 1.8, 34), (16 + k * 11 + 3, 39.2), (16 + k * 11, 39.2)) for k in (-0.9, -0.32, 0.22, 0.7)]
    torso(s, WHITE)
    if f: s.poly("#f0b23a", (10.2, 27.6), (21.8, 27.6), (22, 34), (10, 34)); s.rect("#c47a1c", 15.6, 28, 0.9, 5.6); s.both("#ea6cb4", (12.4, 22.4), (13.8, 22.4), (13.6, 28), (12.4, 28)); s.poly("#6b2f80", (14, 22), (18, 22), (16, 25)); s.both("#6b2f80", (8, 25), (9.6, 26), (8.8, 34), (5.6, 39)); s.rect("#e0353f", 15.4, 24.6, 1.2, 1.4)
    pads(s, GOLD)


# ------------------------------------------------------------------ the characters

UMAS = {
    "special": dict(hair="#5b3340", style="bob", bangs="swoop", eye="#a45ad0", streak=WHITE, body=b_special, wear=[bow("#8a5ad8", 5.6, 1.6, 1.0), shape(WHITE, (4, 14), (7.4, 11.6), (7.6, 12.8), (4, 15.4)), shape(WHITE, (28, 14), (24.6, 11.6), (24.4, 12.8), (28, 15.4))]),
    "suzuka": dict(hair="#e0733c", style="long", bangs="blunt", eye="#2fb09a", ears="#3fa564", body=b_suzuka, wear=[band(WHITE, 3.4, 1.8), shape("#ffd84a", (4, 4), (6.4, 4), (5.6, 9.6), (3, 9)), dot("#2f8a50", 5.6, 2.6, 2.7, "#7fd08a")]),
    "teio": dict(hair="#7c3f38", style="pony", bangs="swoop", eye="#2f8fe0", streak="#fbe9ea", streakat=[(12, 1), (16, 0.6), (19, 5.6), (23, 10.6), (17.4, 9), (13.6, 5.6)], body=b_teio, behind=[shape("#c23a52", (8, 24), (3, 30), (6, 36), (12, 33)), shape("#c23a52", (24, 24), (29, 30), (26, 36), (20, 33))], wear=[bow("#ee6fa6", 23.6, -0.6, 1.0), shape("#2f55b8", (3, 3), (7, 2.4), (6.8, 5), (3.4, 5.6)), shape(GOLD, (3, 5), (4.4, 4.8), (4, 7.6), (2.6, 7.4))]),
    "mcqueen": dict(hair="#c3aeea", style="long", bangs="part", eye="#9a5ad0", body=b_mcqueen, wear=[bow("#5cc4c0", 6, 1.2, 0.9)]),
    "goldship": dict(hair="#d9d3e8", style="long", bangs="blunt", eye="#d84a86", body=b_goldship, wear=[pillbox, bow("#3a2f8a", 5.4, 2.6, 0.9)]),
    "vodka": dict(hair="#4d272c", style="low", bangs="cover", eye="#e0a02c", streak="#fbe3dc", streakat=[(9, 4), (11.4, 3.4), (11.6, 9), (9.8, 13.6), (8.2, 9)], body=b_vodka, wear=[shape("#ffcf33", (19.4, 0), (26.4, -0.6), (26.6, 1), (19.6, 1.6))]),
    "scarlet": dict(hair="#a83e2c", style="tails", bangs="spiky", eye="#e0303c", body=b_scarlet, ahoge2=True, wear=[tiara, dot("#5fb8f0", 2.6, 4.6, 3.2, "#a8dcfa"), dot("#5fb8f0", 1, 8.4, 2.2, "#a8dcfa"), bow("#2f55b8", 29, 5.6, 0.9)]),
    "rice": dict(hair="#3a2733", style="wavy", bangs="cover", eye="#a86fe0", body=b_rice, wear=[tophat]),
    "bourbon": dict(hair="#a8484c", style="long", bangs="spiky", eye="#3f9ae8", body=b_bourbon, wear=[band(WHITE, 2.8, 1.9), dot("#4fd0f0", 6.6, 4, 1.8, "#c8f6ff"), shape("#e4e8f0", (25.6, 5), (28, -2.6), (32, -6), (31, 1), (28, 6)), shape("#9aa2b4", (28, 1), (30.6, -3), (30, 1), (28, 4))]),
    "grass": dict(hair="#bf7d45", style="long", bangs="blunt", eye="#3f9ae0", streak=WHITE, streakat=[(14.8, 5), (17.2, 5), (17, 7.6), (16, 8.6), (15, 7.6)], body=b_grass, wear=[shape("#c93a3e", (3.8, 4), (5.4, 4), (3.4, 11), (1.8, 10)), bow("#37406e", 5.2, 3, 0.9)]),
    "elcondor": dict(hair="#4f2d25", style="long", bangs="part", eye="#2f9ad8", body=b_elcondor, face=[mask], wear=[dot("#4f2d25", 16, -1.6, 3.4), shape("#5a4fa8", (12.6, 0.4), (19.4, 0.4), (19.8, 2), (12.2, 2)), dot("#6a72d8", 6.4, 3, 1.7, WHITE)]),
    "oguri": dict(hair="#cdced8", style="long", bangs="spiky", eye="#7f8fd8", ahoge="#a4a6b2", body=b_oguri, wear=[diamonds, shape("#5f9ae0", (3.6, 1), (9.6, 0.2), (9.8, 2.2), (3.8, 3))]),
    "tamamo": dict(hair="#bfbcc8", style="wavy", bangs="spiky", eye="#2f8fe8", ears="#b8323a", body=b_tamamo, wear=[band("#3f86dc", 2.8, 1.8, "#c93a3e"), dot("#3f86dc", 6, 3.6, 3, "#7fb8f4")]),
    "rudolf": dict(hair="#53302c", tips="#a04a3a", style="long", bangs="part", eye="#a85ad0", streak=WHITE, streakat=[(15, 0.6), (18, 0.6), (22.4, 4), (24.4, 9), (21, 7.6), (17, 5)], body=b_rudolf, wear=[shape("#4fc0a0", (4, 8), (5, 8), (4.6, 14), (3.6, 14))]),
    "urara": dict(hair="#f79bb8", style="sidetail", bangs="spiky", eye="#e0508a", ears="#e03c6c", body=b_urara, wear=[band("#d9305f", 4.4, 1.8), bow(WHITE, 27, 5.6, 0.9)]),
    "nature": dict(hair="#b0382e", style="puffs", bangs="swoop", eye="#b09a3a", ears="#cf3038", earbands=[(-6, "#2f8a4c"), (-2.6, "#2f8a4c"), (0.8, "#2f8a4c")], body=b_nature, wear=[bow("#2f8a4c", 6.6, 3.2, 1.1, "#1f6a38")]),
    "cafe": dict(hair="#2a2934", style="long", bangs="cover", eye="#f0c028", ahoge=WHITE, body=b_cafe, wear=[shape("#4fd0c0", (4, 5), (5.4, 4.6), (4, 11), (2.8, 10.6))]),
    "tachyon": dict(hair="#93492e", style="messy", bangs="spiky", eye="#d83c34", ahoge="#93492e", body=b_tachyon, wear=[shape("#4fc0a0", (3.6, 11), (4.8, 11), (4.8, 14), (3.6, 14))]),
    "maruzen": dict(hair="#a8503a", style="wavy", bangs="swoop", eye="#2fae84", body=b_maruzen, wear=[dot("#4f86c8", 6.4, 2.6, 1.6, WHITE)]),
    "kitasan": dict(hair="#322f3a", style="messy", bangs="spiky", eye="#e0363c", ahoge="#322f3a", streak=WHITE, streakat=[(17, 0.8), (20, 1.6), (24, 6), (23.6, 9.6), (20.4, 6)], body=b_kitasan, wear=[bow("#e0303a", 5.4, 3.4, 1.2, "#ffd0c4"), shape("#e0303a", (4, 5), (5, 5), (4.4, 12), (3.2, 12))]),
    "satono": dict(hair="#ad8d76", style="long", bangs="swoop", eye="#e88a34", streak=WHITE, streakat=[(16, 3), (17.8, 6.4), (16, 10.4), (14.2, 6.4)], body=b_satono, wear=[shape("#3f7a44", (1.6, 3), (6, 0), (10, 2.4), (6, 5.8)), shape(GOLD, (2, 3), (9.6, 2.4), (9.4, 3.4), (2.6, 4)), dot("#fbf5ea", 3, 8, 2.4), dot("#fbf5ea", 2.6, 11.4, 1.9)]),
    "turbo": dict(hair="#2a66ea", tips="#35d4ea", style="tails", bangs="spiky", eye=["#d84ad0", "#3f9af0"], ears="#2fc4e4", earbands=[(-5.6, "#1f86c8"), (-2, "#1f86c8")], ahoge="#35d4ea", body=b_turbo, wear=[shape("#2c2a34", (0.4, 6), (1.6, -0.6), (4.6, 2.6), (5.4, 6)), shape(WHITE, (1.6, 4.6), (2.2, 1.4), (3.4, 3), (3.6, 5)), shape("#2c2a34", (31.6, 6), (30.4, -0.6), (27.4, 2.6), (26.6, 6)), shape(WHITE, (30.4, 4.6), (29.8, 1.4), (28.6, 3), (28.4, 5))]),
    "bakushin": dict(hair="#7e3b34", style="pony", bangs="part", eye="#e04aa0", body=b_bakushin, wear=[band("#e8a03a", 3.4, 1.2), dot("#f58ab4", 16, 3.6, 1.7, "#ffe07a"), bow("#8a4ac0", 5.6, 2.6, 0.7)]),
    "opera": dict(hair="#e0783a", style="messy", bangs="swoop", eye="#8a5ad8", body=b_opera, behind=[shape("#6b2f80", (9, 24), (4, 34), (3, 43), (10, 40)), shape("#6b2f80", (23, 24), (28, 34), (29, 43), (22, 40))], wear=[crown, dot("#4fc08a", 4.4, 1, 1.3), dot(GOLD, 27.6, 1, 1.3)]),
}


# Arms and legs move, so for the front view the mod draws those itself, in the colors of cast.js. Here they are for the side view.
LOOKS = {}
_up = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
with open(next(p for p in (_up + "/pack/cast.js", _up + "/mods/office/packs/uma/cast.js") if os.path.exists(p)), encoding="utf8") as f:  # in the modpack, or in Herdr's folder
    for m in re.finditer(r'uma\("(\w+)",[^{]*\{([^}]*)\}', f.read()): LOOKS[m[1]] = dict(re.findall(r'(\w+): "(#\w+)"', m[2]))


# ------------------------------------------------------------------ the side view: one skeleton for everyone
#
# She looks to the right, her head turned a little to us (so both eyes show). Angles are degrees from straight down,
# more = further forward (to the right): 0 hangs, 90 points forward, -90 back, 180 up.
#   hip    where her hips are, in box units; lean: how far her body leans forward (it turns around the hips)
#   head   moves the head from where her neck is; tilt: turns it (only whole quarters keep the pixel art sharp)
#   near, far   her legs: thigh angle, shin angle, foot angle (None: at right angles to the shin)
#   arm, farm   her arms: upper arm angle, forearm angle, and how much longer than normal
#   wind   how far hair, tail and skirt stream out behind her (0 hang .. 1 level); wave: where in its wave the hair is
#   face   which eyes and mouth; over: the near arm is in front of her head
#   legs   how much longer than standing (a stride looks better a bit too long); open: shoulders apart, she turns to us
#   hair   how long her hair is (shorter where it would lie on the ground); sweat: where a drop flies, seen from her head
#   skirt  turns the skirt back against the lean of her body; ears: how far they are laid back; flare: how wide the skirt is
#   sway   how far the hem of the skirt is behind, and short: how much of it the wind and her knees lift
def pose(hip, lean, near, far, arm, farm, wind, wave, face, head=(0, 0), tilt=0, over=False, skirt=0, sway=0, short=1.5, ears=0.1, flare=1.0, legs=1.0, open=0, hook=False, sweat=None, tail=0, hair=1.0):
    return dict(locals())


# Every motion is a round of 8 frames, played one after the other (never back again, or she would limp).
# A run is made of the classic key poses, contact, down, push and flight, first on one leg, then on the other.
def around8(f): return 2 * math.pi * f / 8


def swing(mid, wide, f, top): return mid + wide * math.cos(around8(f - top))  # furthest forward at frame `top`


def low(leg, k):
    """How far below her hips the lowest point of this foot is."""
    thigh, shin, foot = leg
    a = -math.radians(shin if foot is None else foot)
    return 5.3 * k * math.cos(math.radians(thigh)) + 5 * k * math.cos(math.radians(shin)) + max(x * math.sin(a) + 2.7 * math.cos(a) for x in (-2.6, 4.6))


def stride(cell, steps, x, lean, k, lift, arms, wind, faces, floor=48.0, nod=0, **more):
    """8 frames from one leg's 8 angles; the other leg does the same half a round later. Whoever touches the ground carries her:
    her hips are as high as that leg is long. lift: how far off the ground she is, per step; arms: (middle, width) of the upper arm, bend of the elbow, length."""
    (mid, wide), bend, long = arms
    for f in range(8):
        near, far, up = steps[f], steps[(f + 4) % 8], lift[f % 4]
        arm = lambda top: (swing(mid, wide, f, top), swing(mid, wide, f, top) + bend + swing(0, 14, f, top), long)
        POSES[f"{cell}{f}"] = pose((x, floor - max(low(near, k), low(far, k)) - up), lean + nod * math.cos(2 * around8(f)), near, far, arm(3), arm(7),
                                   wind, around8(f), faces[f], ears=0.3, legs=k, **more)


POSES = {}
stride("run", [(50, 16, 18), (32, -20, 0), (-4, -32, -8), (-46, -58, -48), (-54, -112, None), (-8, -128, None), (56, -72, None), (78, 2, 16)],
       14, 20, 1.46, (0, 0, 0.8, 3.4), ((-16, 62), 80, 1.12), 1.0, ["run"] * 8, nod=2, head=(2, 1), skirt=-10, sway=-2.5, short=3.4)
# Through the sand: bent low, knees pulled up high out of it, feet sinking in, never off the ground.
stride("slog", [(62, 0, 6), (46, -26, 0), (14, -42, -10), (-26, -48, -42), (-30, -96, None), (22, -112, None), (78, -58, None), (90, -16, 4)],
       12, 32, 1.34, (0, 0, 0, 0.6), ((-14, 74), 88, 1.14), 0.6, ["run", "run", "pull", "pull"] * 2, floor=50.0, nod=5, head=(1, 2), skirt=-24, sway=-1, short=3.4)
# With the tire: one foot is always on the ground, and she throws herself forward with every step.
# The rope goes around her waist: it leaves at the back at about (9.5, 31) in box units (draw-gear.py).
stride("pull", [(66, 8, 0), (52, -16, 0), (22, -30, -4), (-14, -42, -16), (-46, -58, -42), (-30, -92, None), (24, -80, None), (62, -20, 0)],
       12, 42, 1.3, (0, 0, 0, 0), ((-10, 52), 84, 1.08), 0.4, ["pull"] * 8, nod=5, head=(0, 2), skirt=-32, short=2.4, sweat=(31, 5))
for f in range(8): POSES[f"pull{f}"]["sweat"] = (30.5 + f % 4 * 0.6, 3 + f % 4 * 2.4)
# Front crawl, lying in the water, whose surface is at y = 30. An arm reaches in front, pulls through under her,
# leaves the water at the hip and comes over: past her hair, then behind her head, so her face stays free. The other one is
# half a round behind. The legs flutter.
CRAWL = [(94, 97, 1.9), (56, 14, 1.35), (8, -14, 1.2), (-46, -58, 1.15), (-94, -84, 1.1), (-128, -152, 1.45), (-172, 172, 1.65), (126, 96, 2.05)]
for f in range(8):
    kick = lambda side: (lambda a, b: (-88 + a, -96 + b, -110))(15 * side * math.sin(2 * around8(f)), 20 * side * math.sin(2 * around8(f) - 0.9))
    POSES[f"swim{f}"] = pose((5, 34 + 0.5 * math.cos(2 * around8(f))), 86, kick(1), kick(-1), CRAWL[f], CRAWL[(f + 4) % 8], 1.0, around8(f), "swim", (7, -5),
                             short=4, ears=0.2, flare=0.7, over=f in (3, 4, 5, 6), tail=-20, legs=1.32)

# At the side. Warming up: arms up, on her toes, a stretch to the back; then a deep lunge with her hands on her knee, a bounce, and up again.
STAND = ((3, -3, 0), (-5, -5, 0))
for f, (x, lean, legs, arm, farm, wave, face, more) in enumerate([
        (15, 0, STAND, (10, 24, 1), (-6, 10, 1), 0.4, "calm", {}),
        (15, -2, STAND, (84, 104, 1.1), (76, 100, 1.1), 0.8, "calm", {}),
        (15, -4, ((3, -3, -18), (-5, -5, -18)), (-160, -178, 1.75), (146, 176, 1.75), 1.2, "rest", dict(over=True, open=3.4)),
        (14.4, -11, ((8, 2, -22), (-1, -3, -22)), (-154, -172, 1.8), (140, 170, 1.8), 1.6, "rest", dict(over=True, open=3.4)),
        (12, 6, ((48, 2, 0), (-30, -42, -22)), (38, 62, 1.15), (50, 70, 1.15), 2.0, "calm", dict(skirt=-8)),
        (10.6, 12, ((72, 2, 0), (-50, -62, -44)), (40, 62, 1.2), (54, 74, 1.2), 2.4, "rest", dict(skirt=-14)),
        (10.2, 16, ((84, 0, 0), (-58, -70, -50)), (42, 58, 1.24), (56, 72, 1.24), 2.8, "rest", dict(skirt=-18)),
        (13, 3, ((24, 0, 0), (-16, -22, -8)), (16, 40, 1.05), (28, 48, 1.05), 3.2, "calm", {})]):
    k = 1.0 if f < 4 else 1.3
    POSES[f"stretch{f}"] = pose((x, 48 - max(low(q, k) for q in legs)), lean, *legs, arm, farm, 0, wave, face, legs=k, **more)
# Cheering: down, a jump with both arms up, and a landing in her knees.
for f, (legs, air, lean, a, b, l, wind) in enumerate([
        (((48, -40, 0), (34, -48, 0)), 0, 12, 30, 112, 1.0, 0.05), (((14, -12, 0), (6, -18, 0)), 0, 2, 84, 158, 1.15, 0.05),
        (((2, -8, -26), (-10, -26, -34)), 2.4, -3, 122, 158, 1.4, 0.12), (((30, -62, None), (-14, -84, None)), 7.6, -5, 134, 160, 1.6, 0.2),
        (((36, -66, None), (-10, -90, None)), 8.2, -5, 120, 152, 1.6, 0.28), (((8, -10, -10), (-8, -20, -14)), 2.6, -2, 126, 160, 1.45, 0.3),
        (((30, -26, 0), (18, -34, 0)), 0, 5, 104, 158, 1.25, 0.2), (((16, -14, 0), (8, -20, 0)), 0, 1, 80, 160, 1.1, 0.1)]):
    POSES[f"cheer{f}"] = pose((15, 48 - max(low(x, 1.18) for x in legs) - air), lean, *legs, (-a, -b, l), (a, b, l), wind, around8(f), "cheer", legs=1.18, over=True, open=4, short=1.5 + air / 6, flare=1.0 + air / 50)

def turned(cx, cy, angle, to):
    """For Cell.at: turns around (cx, cy), clockwise, and puts that point at `to`."""
    c, s = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    if angle % 90 == 0: c, s = round(c), round(s)
    return lambda x, y: (to[0] + (x - cx) * c - (y - cy) * s, to[1] + (x - cx) * s + (y - cy) * c)


def step(p, angle, l): return p[0] + math.sin(math.radians(angle)) * l, p[1] + math.cos(math.radians(angle)) * l


def lock(s, c, x, y, angle, l, w, curl=0, wave=0, ph=0, start=0.7, blunt=0.0, tip=None, line=None, belly=0.45, hem=None, trim=None, curls=False):
    """A lock of hair, a tail or a piece of cloth: a band along a wavy line, thickest at `belly`, that ends in a point (or blunt).
    tip, hem: the color of its last third and of its very end; line: of a strand in it; trim: of its lower (front) edge; curls: a bumpy outline."""
    n, mid, at = 12, [], s.at or (lambda *p: p)
    s.at = None
    p = at(x, y)
    for i in range(n + 1):
        t = i / n
        a = angle + curl * t + wave * math.sin(t * 5 - ph)
        width = w * (start + (1 - start) * math.sin(min(1, t / belly) * math.pi / 2) if t < belly else blunt + (1 - blunt) * math.cos((t - belly) / (1 - belly) * math.pi / 2)) / 2
        mid.append((p, a, width))
        p = step(p, a, l / n)

    def strip(c, i0, i1, side0=-1.0, side1=1.0):
        edge = lambda k: [(q[0] + math.cos(math.radians(a)) * b * k, q[1] - math.sin(math.radians(a)) * b * k) for q, a, b in mid[i0:i1 + 1]]
        s.poly(c, *edge(side0), *reversed(edge(side1)))
    strip(c, 0, n)
    if curls:
        for i in (4, 6, 8, 10):
            q, a, b = mid[i]; k = 0.75 if i % 4 else -0.75
            s.ell(c, q[0] + math.cos(math.radians(a)) * b * k, q[1] - math.sin(math.radians(a)) * b * k, w * 0.33, w * 0.33)
    if tip: strip(tip, round(n * 0.62), n)
    if line: strip(line, 1, n - 2, -0.35, 0.0)
    if trim: strip(trim, 0, n, 0.68, 1.0)
    if hem: strip(hem, n - 1, n)
    s.at = at if at(0, 0) != (0, 0) or at(1, 0) != (1, 0) else None


def farther(c, f=1.0):
    """The color on her far side: dark ones get darker, light ones get a tint (lavender, or warm for skin and cream), as grey looks dirty."""
    r, g, b = rgb(c)
    if r + g + b < 520: return dark(c, 0.28 * f)
    return mix(c, (205, 128, 122) if r - b > 24 else (138, 146, 218), 0.42 * f)


def limb(s, c, a, b, w0, w1):
    """A thick line from a to b with round ends."""
    d = math.atan2(b[1] - a[1], b[0] - a[0]); nx, ny = -math.sin(d) / 2, math.cos(d) / 2
    s.poly(c, (a[0] + nx * w0, a[1] + ny * w0), (b[0] + nx * w1, b[1] + ny * w1), (b[0] - nx * w1, b[1] - ny * w1), (a[0] - nx * w0, a[1] - ny * w0))
    s.ell(c, *a, w0 / 2, w0 / 2); s.ell(c, *b, w1 / 2, w1 / 2)


def leg(s, look, hip, angles, far, k, shorts=None):
    """shorts: (color, how much of the thigh they cover)."""
    shade = farther if far else rgb
    thigh, shin, foot = angles
    knee = step(hip, thigh, 5.3 * k); ankle = step(knee, shin, 5 * k)
    sock, skin = shade(look.get("legs", WHITE)), shade(look.get("thigh", look.get("legs", WHITE)))
    limb(s, skin, hip, knee, 6, 4.8)
    limb(s, sock, step(knee, thigh, -1.2) if "thigh" in look else knee, ankle, 4.8, 3.7)
    if shorts: limb(s, shade(shorts[0]), hip, step(hip, thigh, 5.3 * k * shorts[1]), 6.6, 6)
    s.at = turned(0, 0, -(shin if foot is None else foot), ankle)
    shoe = shade(look.get("shoe", "#5a3a2e"))
    s.poly(shoe, (-2.4, -1), (2.2, -1), (4, 0.4), (4.8, 1.6), (4.8, 2.7), (-2.6, 2.7))
    s.poly(mix(shoe, (255, 246, 228), 0.55) if sum(shoe) < 560 else dark(shoe, 0.3), (-2.6, 1.8), (4.8, 1.8), (4.8, 2.7), (-2.6, 2.7))
    s.at = None


def arm(s, look, at, angles, far, shadow=1.0):
    shade = (lambda c: farther(c, shadow)) if far else rgb
    up, fore, k = angles
    elbow = step(at, up, 5.2 * k); wrist = step(elbow, fore, 4 * k); hand = step(elbow, fore, 6.4 * k)
    sleeve = shade(look.get("sleeve2", look["sleeve"]) if far else look["sleeve"])
    limb(s, shade(look.get("hand", SKIN)), wrist, hand, 3.6, 4)
    limb(s, sleeve, at, elbow, 4.8, 4.2); limb(s, sleeve, elbow, wrist, 4.2, 3.6)


# ---- her head, in the units of the front view's head: the middle at (16, 11), the chin at y = 23.6

def turn(x):
    """Where something on the front of the head is when she has turned to the right."""
    return 11.5 + (x - 4.5) * 0.87 if x < 16 else 21.5 + (x - 16) * 0.53


def on_front(s, draw):
    """Draws something of the front view (a streak, a tiara) on her turned head."""
    at = s.at
    s.at = (lambda x, y: at(turn(x), y)) if at else (lambda x, y: (turn(x), y))
    draw(s)
    s.at = at


def side_ear(s, u, far, back):
    """A horse ear; back: how far it is laid back."""
    out, cover = u.get("ears") or u["hair"], u.get("ears")
    x0 = 15.4 if far else 6.6
    if far: out = dark(out, 0.2)
    f = lambda x, y: (x0 + x + (y - 5) * back, y)
    s.poly(out, f(0, 7), f(-0.6, 0), f(1.6, -8), f(4, -6.6), f(7.6, -0.6), f(8.8, 6))
    s.poly(dark(cover, 0.3) if cover else mix("#e9aaa6", u["hair"], 0.25 if far else 0), f(2.2, 4), f(1.6, -0.6), f(2.4, -5.4), f(3.8, -4.2), f(6, 0), f(6.4, 4))
    s.poly(dark(out, 0.35), f(2, 4), f(1.4, -0.6), f(2.4, -5.4), f(2.8, -1), f(3.4, 4))
    for y, c in u.get("earbands", []):
        s.only = True
        s.rect(c, x0 - 4, y, 14, 1.6)
        s.only = None


def side_eyes(s, u, mode):
    c = u["eye"][0] if isinstance(u["eye"], list) else u["eye"]
    c2 = u["eye"][1] if isinstance(u["eye"], list) else u["eye"]
    if mode == "cheer":  # closed and happy
        s.rect(LINE, 15, 15, 3, 1); s.rect(LINE, 24, 15, 2, 1)
        for x in (14, 18, 23, 26): s.rect(LINE, x, 16, 1, 2)
    elif mode == "rest":
        s.poly(LINE, (13.4, 15.4), (15.4, 17), (18.8, 17), (18.8, 18.2), (14.8, 18.2), (13, 16.4)); s.poly(LINE, (23, 17), (26.6, 17), (26.6, 18.2), (23, 18.2))
    elif mode == "pull":  # squeezed shut
        for y, x, far in ((13, 14, 25), (14, 15, 24), (15, 16, 23), (16, 15, 24), (17, 14, 25)): s.rect(LINE, x, y, 2, 1); s.rect(LINE, far, y, 2, 1)
    else:
        s.rect("#ffffff", 14, 13, 4, 6); s.rect("#ffffff", 23, 13, 3, 6)
        s.rect(LINE, 13, 12, 6, 1); s.rect(LINE, 13, 13, 1, 1); s.rect(LINE, 23, 12, 4, 1)
        for x, w, c in ((15, 3, c), (24, 2, c2)):
            s.rect(dark(c, 0.45), x, 13, w, 6); s.rect(c, x, 15, w, 3); s.rect(light(c, 0.5), x, 18, w, 1)
            s.rect("#ffffff", x, 14, 1, 1)


def side_mouth(s, mode):
    lip, red = "#a8584e", "#e8788a"
    if mode == "pull": [s.rect(lip, 19 + i, 21 - i % 2, 1, 1) for i in range(5)]
    elif mode in ("run", "swim"): s.rect(lip, 20, 20, 3, 1); s.rect(red, 20, 21, 3, 1)
    elif mode == "cheer": s.rect("#8a3a3a", 19, 19, 5, 2); s.rect(red, 20, 21, 3, 1)
    else: s.rect(lip, 20, 20, 3, 1)


def side_mask(s):
    s.poly("#f4f2ee", (11, 12), (18, 11), (21, 13), (23, 11), (28, 12), (27.8, 19), (24.6, 20), (21.4, 18), (17.6, 20.4), (11, 19))
    s.poly("#e2422f", (11, 10.8), (18, 10), (21, 12), (23, 10), (28, 10.8), (28, 12), (23, 11.2), (21, 13.2), (18, 11.2), (11, 12))
    s.poly("#e2422f", (11, 18.4), (17.6, 19.6), (21.4, 17.2), (24.6, 19.2), (27.8, 18.2), (27.6, 19.6), (24.6, 20.6), (21.4, 18.6), (17.6, 21), (11, 19.8))


# From the side, the lock that covers one eye covers the far one.
SIDE_COVER = [(11.5, 15), (13.4, 11.4), (15.4, 12.4), (18, 10), (20, 8), (21.6, 13), (22.6, 18), (24.6, 21.4), (27.7, 20.6)]


def side_head(s, u, p):
    h = u["hair"]
    d, hi, sk, wind = dark(h), light(h, 0.33), SKIN, p["wind"]
    own = SIDES[u["id"]]
    side_ear(s, u, True, p["ears"])
    for f in own.get("between", []): f(s, False)
    side_ear(s, u, False, p["ears"])
    s.ell(h, 15.6, 11, 12.5, 10.8)
    s.poly(sk, (12, 8), (27.4, 8), (28, 13), (27.6, 18), (26, 21), (23, 23.6), (16, 23.6), (13, 21.6), (11, 18))
    s.poly(dark(sk, 0.05 if u.get("bangs") == "part" else 0.12), (12, 8), (27.4, 8), (28, 13), (27.8, 14), (24, 15), (11, 15))
    s.rect("#ffb3a6", 13, 19, 3, 1.4); s.rect("#ffb3a6", 25, 19, 2, 1.4)
    if own.get("mask"): side_mask(s)
    side_eyes(s, u, p["face"]); side_mouth(s, p["face"])
    # Hair: a cap, a lock in front of where a human ear would be, bangs with a shine across them.
    s.ell(h, 15.6, 11, 12.5, 10.8, bottom=9)
    low = 27 if u["style"] in ("long", "wavy", "tails") else 23
    back = 4 * wind
    s.poly(h, (4, 9), (13.4, 9), (12.6, 14), (12.4, 19), (10.6 - back / 2, low), (8.4 - back / 2, low - 3), (7, 21.6), (4.4, 18))
    s.poly(d, (9, 13), (10, 13), (9.8, 20), (9.4 - back / 3, low - 2), (8.6, 20))
    b = u.get("bangs", "swoop")
    pts = SIDE_COVER if b == "cover" else [(turn(x), y) for x, y in BANGS[b]]
    s.poly(h, (8, 7), (10, 14), *pts, (28, 8), (26, 4))
    for x, y in pts[2:-1:2 if b != "blunt" else 1]: s.rect(d, x - 0.4, y - 4, 0.9, 2.6)
    s.poly(hi, (6.4, 7.4), (10, 4.4), (14.6, 3), (14.6, 4.4), (10.6, 5.8), (6.8, 9))
    s.poly(hi, (18, 2.8), (22.6, 4.2), (25, 6.4), (25, 7.6), (22, 5.6), (18, 4.2))
    if "streak" in own: s.poly(u["streak"], *own["streak"])
    elif "streak" in u: on_front(s, lambda s: s.poly(u["streak"], *u.get("streakat", [(14, 0.6), (17.5, 0.4), (18.2, 6), (16.4, 11.5), (13.6, 9.6), (13, 5)])))
    if "ahoge" in u: s.poly(u["ahoge"], (20.6, 4), (21.4, -1.4), (24.4, -5), (28, -4.6), (29.2, -1.6), (27.4, -1.4), (26.6, -2.8), (24.8, -2.6), (23.4, 0), (23.2, 5))
    for f in own.get("front", []): on_front(s, lambda s: f(s, False))
    for f in own.get("wear", []): f(s, False)


def side_hair(s, u, p):
    """The hair behind her: everything that hangs from the back of the head."""
    h, d, st, wind, ph = u["hair"], dark(u["hair"]), u["style"], p["wind"], p["wave"]
    tip = u.get("tips")
    a = -78 * wind
    if st in ("long", "wavy"):
        a, l, curly = -74 * wind, (26 - 5 * wind) * p["hair"], st == "wavy"
        for x, y, w, da in ((12, 14, 7.6, 7), (9, 14, 9, 0), (5.8, 10, 8.4, -7)):
            lock(s, h, x, y, a + da, l - (y < 12), w, curl=-4, wave=11 if curly else 8, ph=ph, tip=tip, belly=0.55, start=0.9, curls=curly)
        for x, da in ((10.4, 4), (7, -3)): lock(s, d, x, 15, a + da, l - 6, 1.5, curl=-4, wave=11 if curly else 8, ph=ph)
    elif st == "pony":  # high, at the back
        lock(s, h, 6, 5, -84 - 26 * wind, 26 - 2 * wind, 10, curl=78 - 54 * wind, wave=13, ph=ph, belly=0.4, line=d)
        lock(s, h, 6, 5, -76 - 26 * wind, 21 - 2 * wind, 8, curl=80 - 50 * wind, wave=13, ph=ph, belly=0.4)
    elif st == "sidetail":
        lock(s, h, 6.4, 6, -62 - 26 * wind, 21, 8, curl=50 - 40 * wind, wave=13, ph=ph, line=d)
        lock(s, h, 6.4, 6, -52 - 26 * wind, 17, 7, curl=50 - 40 * wind, wave=13, ph=ph)
    elif st == "low":
        lock(s, h, 6.4, 19, -30 - 48 * wind, 19, 8.4, curl=16, wave=13, ph=ph, line=d)
        lock(s, h, 6.4, 19, -20 - 48 * wind, 14, 7, curl=16, wave=13, ph=ph)
    if st in ("bob", "low", "pony", "sidetail"):
        for x, l, da in ((12, 13, 4), (9, 14, -4), (5.6, 13, -12)): lock(s, h, x, 13, a * 0.5 + da, l, 8, curl=-10, wave=9, ph=ph, belly=0.5)
        lock(s, d, 8, 15, a * 0.5 - 2, 10, 1.4, curl=-10, wave=9, ph=ph)
    elif st == "messy":
        for x, y, l, da in ((12, 14, 13, 8), (9.5, 14, 15, -6), (6.5, 12, 15, -20), (5, 9, 11, -40)): lock(s, h, x, y, a * 0.45 + da, l, 7.4, curl=-22, wave=9, ph=ph, belly=0.35)
        lock(s, d, 8, 15, a * 0.45 - 10, 11, 1.4, curl=-22, wave=9, ph=ph)


def side_tail_hair(s, u, p, far):
    """Twin tails, or a puff on each side."""
    h, d = u["hair"], dark(u["hair"])
    if far: h = dark(h, 0.18)
    a, ph = -74 * p["wind"], p["wave"] + (1.2 if far else 0)
    x, y = (10, 5) if far else (5.5, 8)
    if u["style"] == "puffs":
        a = -8 - 58 * p["wind"]
        lock(s, h, x - 0.5, y + 1, a, 17, 11.5, curl=8, wave=10, ph=ph, start=0.4, blunt=0.45, belly=0.6, curls=True)
        return lock(s, d, x - 1, y + 4, a, 11, 2, curl=8, wave=10, ph=ph)
    lock(s, h, x, y, a - 8, 25.4, 9, curl=6, wave=14, ph=ph, tip=u.get("tips"), line=None if far else d)
    lock(s, h, x, y, a - 2, 22, 7, curl=14, wave=14, ph=ph)


def side_tail(s, u, p, at, up=0):
    h, a = u["hair"], -34 - 44 * p["wind"] + p["tail"] - up
    x, y = at
    for da, l, w in ((9, 15, 4.6), (-7, 16, 5), (0, 19, 6)): lock(s, h, x, y, a - 22 + da, l, w, curl=20, wave=15, ph=p["wave"] + 0.8, start=0.5, tip=u.get("tips"), line=dark(h) if da == 0 else None)


# ---- her clothes, in the units of the front view's body: hips at (16, 35), neck at y = 22.4, her front on the right

def side_skirt(s, c, hem=None, under=None, wide=10.5, low=41.0, top=32.6, pleats=True, flare=1.0, sway=0, short=0, stripes=(), panel=None, bars=None):
    """stripes: (color, from, to) as parts of the length; panel: (color, from, to) as parts of the width, 0 = back, 1 = front;
    bars: the color of broad stripes from waist to hem."""
    low -= short
    b, f = 16 - wide * 0.86 * flare + sway, 16 + wide * 0.8 * flare + sway
    at = lambda k, t: ((11.4 + 9 * k) * (1 - t) + (b + (f - b) * k) * t, top + (low - top - (0.8 if k in (0, 1) else 0)) * t)
    if under: s.poly(under, at(0, 0.8), at(1, 0.8), at(1, 1.2), at(0.5, 1.18), at(0, 1.2))
    s.poly(c, at(0, 0), at(1, 0), at(1, 1), at(0.5, 1), at(0, 1))
    if panel: s.poly(panel[0], at(panel[1], 0), at(panel[2], 0), at(panel[2], 1), at(panel[1], 1))
    if pleats:
        for k in (0.2, 0.42, 0.64, 0.84): s.poly(bars or dark(c, 0.2), at(k, 0.15), at(k + 0.07 + 0.05 * bool(bars), 0.15), at(k + 0.06 + 0.06 * bool(bars), 1), at(k, 1))
    for color, t0, t1 in (*stripes, *([(hem, 1 - 1.9 / (low - top), 1)] if hem else [])): s.poly(color, at(0, t0), at(1, t0), at(1, t1), at(0.5, t1), at(0, t1))


def side_torso(s, c, low=35.0):
    s.poly(c, (12.4, 22.4), (19, 22.4), (21, 26.4), (20.2, 30), (20.4, low), (11.4, low), (11, 27))
    s.poly(dark(c, 0.16), (12.4, 22.4), (13.4, 22.4), (12.4, 27), (12.8, low), (11.4, low), (11, 27))


def around(s, c, y, h=1.6):
    """A band around her, over what is there: a belt, a corset, a stripe."""
    s.only = True; s.rect(c, 8, y, 16, h); s.only = None


def draw_side(cell, u, n):
    name = next(k for k, v in UMAS.items() if v is u)
    look, own, p = LOOKS[name], SIDES[name], POSES[cell]
    u = {**u, "id": name}
    s = Cell(n, SIDE_CELL)
    body = turned(16, 35, p["lean"], p["hip"])
    neck = body(16, 22.4)
    # Whole units, so the pixels of her face are the same in every frame.
    head = turned(16, 22, p["tilt"], (round(neck[0] + p["head"][0]), round(neck[1] + p["head"][1])))
    skirt = turned(16, 35, p["lean"] + p["skirt"], p["hip"])
    shoulder, far_shoulder = body(15.4 - p["open"], 25.4), body(17 + p["open"], 25.4)
    leg_at = p["hip"]

    arm(s, look, far_shoulder, p["farm"], True, 0.5 if p["open"] or p["hook"] else 1.0); s.layer()
    if u["style"] in ("tails", "puffs"): s.at = head; side_tail_hair(s, u, p, True); s.layer()
    if "coat" in own:  # its tails fly behind her, and behind her legs
        c = own["coat"]
        a, l, (x, y) = -10 - 47 * p["wind"], c["low"] - 31 + 5 * p["wind"], skirt(12.6, 32.4)
        l = min(l, (45 - y) / math.cos(math.radians(a)))  # not down to the ground
        for da, dl, ph in ((-16, 0, 0.7), (0, -1, 0)):
            lock(s, dark(c["c"], 0.12) if da else c["c"], x, y, a + da, l + dl, 11, curl=-8, wave=9, ph=p["wave"] + ph, start=0.6, blunt=0.85, belly=0.75, hem=c.get("hem") or c.get("trim"), trim=c.get("trim"))
        s.layer()
    leg(s, look, leg_at, p["far"], True, p["legs"], own.get("shorts")); s.layer()
    side_tail(s, u, p, (skirt if "skirt" in own else body)(10.4, 33.4), 14 * p["wind"] if "coat" in own else 0); s.layer()
    leg(s, look, leg_at, p["near"], False, p["legs"], own.get("shorts")); s.layer()
    if "skirt" in own: s.at = skirt; side_skirt(s, **own["skirt"], **{k: p[k] for k in ("flare", "sway", "short")})
    s.at = body
    side_torso(s, own["torso"], own.get("low", 35.0))
    if "shorts" in own: s.poly(own["shorts"][0], (11.4, 33), (20.4, 33), (20.6, 36), (11.2, 36))
    own["top"](s)
    if "coat" in own:  # its near side, over her hip
        c = own["coat"]
        s.poly(c["c"], (11, 30), (17.4, 31), (16.6, 35), (14, 38), (8.6, 37.4)); s.poly(c.get("trim") or dark(c["c"]), (17.4, 31), (16.6, 35), (14, 38), (13, 38), (15.6, 35), (16.4, 31))
    s.layer()
    if "cape" in own:
        c, l, w = own["cape"]
        s.at = body
        a = -12 - 68 * p["wind"]
        lock(s, c, 12.4, 24, a, l, w, curl=-16, wave=15, ph=p["wave"], start=0.45, blunt=0.7, belly=0.72, line=dark(c)); s.layer()

    def near_arm():
        arm(s, look, shoulder, p["arm"], False)
        if "pads" in own: s.at = body; s.poly(own["pads"], (12.2, 23), (17.6, 22.4), (18.8, 25.6), (12, 26.2))
        s.layer()
        if p["hook"]:  # her other hand holds this arm
            limb(s, look["sleeve"], body(20.2, 31), body(20.6, 27), 4.2, 4); limb(s, look.get("hand", SKIN), body(20.6, 25.6), body(20.6, 24.8), 3.8, 3.8); s.layer()
    if not p["over"]: near_arm()
    s.at = head
    side_hair(s, u, p)
    s.at = head
    side_head(s, u, p); s.layer()
    if u["style"] in ("tails", "puffs"):
        s.at = head
        side_tail_hair(s, u, p, False); s.layer()
        s.at = head
        for f in own.get("tie", []): f(s, False)
        s.layer()
    if p["over"]: near_arm()
    if p["sweat"]:
        x, y = head(*p["sweat"])
        s.poly("#8fd4f4", (x + 0.5, y - 3), (x + 2, y), (x + 1.5, y + 1.5), (x - 0.5, y + 1.5), (x - 1, y)); s.layer()
    s.px = s.under
    return s


# What each of them wears, from the side. torso, skirt, shorts, coat, cape, pads: see draw_side. top: paints the rest of the body.
# On the head: between the ears, front (drawn like in the front view, and turned with the head), wear, tie (on a twin tail).

def moved(f, dx, dy=0.0):
    """Something of the front view, at another place."""
    def g(s, back):
        at = s.at
        s.at = lambda x, y: at(x + dx, y + dy)
        f(s, back)
        s.at = at
    return g


def vest(s, c, x=17.0, y=22.4, low=33.0): s.poly(c, (x, y), (19, y), (21, 26.4), (20.3, 30), (20.3, low), (x, low))  # what shows where a jacket is open
def side_collar(s, c): s.poly(c, (10.8, 22), (20, 22), (21.4, 26.4), (17.4, 28.4), (10.4, 27.2))

def t_special(s):
    s.poly("#5b3a63", (17.4, 22.4), (19, 22.4), (21, 26.4), (20.6, 29), (17, 29)); s.poly("#ee7cc0", (15.8, 22.4), (17.4, 22.4), (17.2, 29), (15.4, 29))
    around(s, "#5b3a63", 28.4, 6); bow("#6a86cc", 20, 24.6, 0.7)(s, False)

def t_suzuka(s): side_collar(s, "#3fa564"); around(s, "#3fa564", 32.4, 1.8); bow("#33304a", 20, 26, 0.8)(s, False); s.rect(GOLD, 19, 23.6, 1.4, 1)
def t_teio(s): around(s, "#3a6fdc", 28, 6.4); vest(s, "#f590b8", 17.6, low=29.6); s.rect(WHITE, 18.4, 30, 2, 4.4); buttons(s, GOLD, (16.6,), (29.4, 32))
def t_mcqueen(s): vest(s, WHITE, 17.6); s.poly("#5cbcb8", (18.4, 22.6), (19.4, 22.4), (21, 26.4), (20.6, 29), (18.4, 28.6)); s.rect("#5cbcb8", 17.6, 31, 3, 1); buttons(s, GOLD, (15.6,), (27, 30))
def t_goldship(s): s.rect(GOLD, 17.2, 25, 1, 8); buttons(s, GOLD, (19,), (28, 30.4)); around(s, "#6b3f2c", 32.4, 1.8); s.rect(GOLD, 18.4, 32.3, 1.8, 2); bow("#9c1428", 20, 24.6, 0.9)(s, False)
def t_vodka(s): vest(s, "#ffcf33", 17, low=29); vest(s, SKIN, 17, 29, 33); s.rect("#8fd8e0", 16.2, 22.4, 0.9, 10); around(s, "#6a625c", 32.8, 1.6); s.rect("#d8d4cc", 18.6, 32.7, 1.6, 1.8)

def t_scarlet(s):
    s.poly(WHITE, (11, 22), (20, 22), (21.4, 26.6), (17, 28), (10.6, 26.8)); buttons(s, GOLD, (18.2,), (29.4, 31.8)); bow("#26345c", 20, 24, 0.7)(s, False)

def t_rice(s): around(s, SKIN, 22, 2.6); around(s, "#1f1c30", 24.4, 1.5); s.ell("#5a74d8", 19.6, 26.2, 1.8, 1.7); s.rect("#7a2f55", 18.6, 28.4, 1, 5); around(s, "#7a4a34", 32.6, 1.6); s.rect(GOLD, 18.6, 32.5, 1.6, 1.8)

def t_bourbon(s):
    around(s, "#8a8d9c", 32.6, 1.6); s.rect("#c4c8d8", 13.6, 26.4, 1.6, 6); s.rect("#4a4c5a", 15, 22, 5, 1.8); s.poly("#f03cc8", (18.8, 24), (20.2, 24.4), (21, 29), (19.6, 31), (18.6, 29))
    s.poly("#6d7080", (6.8, 32), (13.4, 32.4), (14, 37), (11.6, 42.4), (9, 42.4), (6.4, 37)); s.ell("#f03cc8", 10.4, 35.8, 2, 2.3); s.ell("#ffd0f4", 10.4, 35.8, 0.9, 1)

def t_grass(s): side_collar(s, WHITE); s.poly("#33539c", (10.4, 25.4), (17.2, 26.8), (20.8, 25), (20.8, 25.9), (17.2, 27.8), (10.4, 26.3)); s.rect("#c9493f", 18.6, 25.8, 2.6, 1.4); bow(WHITE, 19.6, 32.4, 0.9)(s, False)
def t_elcondor(s): vest(s, "#f5c636", 16.6); s.rect("#f0d0b0", 15.7, 22.4, 1, 10); buttons(s, "#b87a1c", (18.4,), (26, 28.6)); around(s, "#7a4a30", 32.4, 1.6); s.rect(GOLD, 18.4, 32.3, 1.8, 1.8)
def t_oguri(s): side_collar(s, "#27406e"); s.poly("#cf3040", (18.8, 26), (20.4, 26), (20.4, 32), (18.6, 31)); s.poly("#ffc92e", (19.4, 23.2), (20.3, 25.2), (22.2, 25.4), (20.8, 26.8), (21.2, 28.8), (19.4, 27.8), (17.6, 28.8), (18, 26.8), (16.6, 25.4), (18.5, 25.2))
def t_tamamo(s): vest(s, "#2f55d0", 17, low=29); vest(s, SKIN, 17, 29, 33); s.poly(WHITE, (19.8, 23.6), (17.8, 26), (19, 26), (18, 28.4), (20.8, 25.6), (19.6, 25.6)); s.rect("#c93a3e", 16, 22.4, 1.2, 10); s.poly("#c93a3e", (11, 31.6), (17, 31.6), (17, 33), (11, 33)); around(s, "#c93a3e", 33, 1.4)
def t_rudolf(s): vest(s, "#f3ead8", 18.2, low=26); s.poly(GOLD, (12.4, 25.4), (17, 29), (20.8, 28), (20.8, 29.3), (17, 30.4), (12.2, 27)); buttons(s, GOLD, (18.2,), (30.8,)); around(s, GOLD, 32.7, 1.6)
def t_urara(s): s.rect("#d93a78", 17.4, 22.4, 1.1, 13); s.poly("#d93a78", (16.6, 22), (20, 22), (20.6, 25)); around(s, "#d93a78", 35.2, 1.6)
def t_nature(s): s.poly("#efdcc2", (14.6, 22), (20, 22), (20.8, 25.8), (16, 26)); s.rect("#c92f38", 16.4, 24.2, 5, 1); buttons(s, GOLD, (18.4,), (28.4, 31)); bow("#2f8a4c", 20, 25, 1.0)(s, False)
def t_cafe(s): vest(s, "#1f1c27", 16.8); s.poly(WHITE, (17.4, 22), (20, 22), (20.4, 24.8), (18.6, 25)); s.poly("#ffd23c", (19, 24), (20.4, 24), (20.9, 29), (19.8, 30.4), (18.8, 29)); around(s, "#1f1c27", 32.6, 1.5); s.rect(GOLD, 18.4, 32.4, 1.8, 1.8)
def t_tachyon(s): vest(s, "#e9c452", 16.4, low=35); s.poly("#3a3444", (17.2, 22), (20, 22), (20.8, 25), (18, 25.4)); s.poly("#d8a02c", (18.8, 25), (20.3, 25), (20.6, 28.6), (19.4, 29.6)); [s.rect(c, 13.8, y, 1.8, 1.2) for c, y in (("#4fb0e0", 28), ("#e8783c", 30), ("#4fb0e0", 32))]
def t_maruzen(s): s.poly("#6b3c2c", (17, 26), (21, 26), (20.4, 33.4), (17, 33.4)); side_collar(s, "#8a2a24"); s.rect("#ffc93a", 11, 25.6, 5, 0.9); buttons(s, GOLD, (18.6,), (29.6, 31.6)); bow(WHITE, 20, 27.2, 0.9)(s, False)
def t_kitasan(s): vest(s, "#d9a850", 16.8); s.poly(WHITE, (16.8, 27.8), (21, 27.8), (20.4, 31), (16.8, 29.6)); s.rect("#d8303a", 15.8, 22.4, 1.1, 10.6); around(s, WHITE, 32.4, 1.7); s.rect("#d8303a", 18.6, 32.4, 1.8, 1.7); s.ell("#d8303a", 12.4, 27.6, 2, 2.6)
def t_satono(s): vest(s, "#f6eeda", 17, 24, 29); s.poly("#33403a", (17, 22), (20, 22), (20.6, 25)); around(s, "#5a3c38", 28.6, 5.4); buttons(s, GOLD, (18.4,), (29.6, 31.6)); s.rect(GOLD, 19, 23.4, 1.2, 1.4)
def t_turbo(s): vest(s, "#2c2a34", 16.4, low=30.6); s.rect(WHITE, 18.6, 22.4, 0.9, 8); s.ell("#3fa0f0", 17.4, 33.4, 1.9, 1.9)
def t_bakushin(s): [around(s, "#f26a9e", 25 + 3 * i, 1.5) for i in range(3)]; vest(s, "#f26a9e", 17, 24, 35); buttons(s, GOLD, (18.4,), (27, 29.8, 32.4)); s.poly("#f0a82e", (17.8, 22.4), (20, 22.4), (20.8, 25.6))

def t_opera(s):
    s.poly("#ea6cb4", (16, 22.4), (17.6, 22.4), (17.4, 28), (15.8, 28)); s.poly("#6b2f80", (17.6, 22), (20, 22), (20.6, 25)); around(s, "#f0b23a", 27.6, 6.6); s.rect("#c47a1c", 17.6, 28, 0.9, 5.6)
    s.rect("#e0353f", 19.4, 24.6, 1.4, 1.4)


NAVY = "#27406e"
SIDES = {
    "special": dict(torso=WHITE, top=t_special, skirt=dict(c=WHITE, hem="#b05ccc", under="#8a45a8", wide=11.5), wear=[bow("#8a5ad8", 9.4, 2.2, 1.0), shape(WHITE, (6.4, 14), (11.6, 11.4), (11.8, 12.8), (6.4, 15.6))]),
    "suzuka": dict(torso=WHITE, top=t_suzuka, skirt=dict(c=WHITE, stripes=[("#3fa564", 0.48, 0.66), ("#3fa564", 0.82, 1)]), front=[band(WHITE, 3.4, 1.8)], wear=[shape("#ffd84a", (7.6, 5), (10.2, 5), (9.2, 10.8), (6.6, 10)), dot("#2f8a50", 9.2, 3.6, 2.7, "#7fd08a")]),
    "teio": dict(torso=WHITE, top=t_teio, skirt=dict(c=WHITE, hem="#3a6fdc"), pads="#c23a52", cape=("#c23a52", 11, 8), wear=[bow("#ee6fa6", 5.4, 5.4, 1.0), shape("#2f55b8", (10, 4), (14, 3.4), (13.8, 6), (10.4, 6.6)), shape(GOLD, (10, 6), (11.4, 5.8), (11, 8.8), (9.6, 8.6))]),
    "mcqueen": dict(torso="#2f2b36", top=t_mcqueen, skirt=dict(c="#3b3036", low=40, wide=8), coat=dict(c="#2f2b36", trim=GOLD, hem="#e6def2", low=44), wear=[bow("#5cc4c0", 9.4, 2.2, 0.9)]),
    "goldship": dict(torso="#d1283a", top=t_goldship, skirt=dict(c="#d1283a", hem=GOLD, wide=9.6, pleats=False), between=[moved(pillbox, 1.4)], wear=[bow("#3a2f8a", 9, 3.2, 0.9)]),
    "vodka": dict(torso="#35323f", top=t_vodka, shorts=("#2f2c38", 0.4), streak=[(21.6, 3.6), (23.6, 4.4), (25.2, 9), (24.6, 14.6), (22.8, 9.6)], wear=[shape("#ffcf33", (16.6, 1), (22.8, 3.2), (22.2, 4.8), (16, 2.6))]),
    "scarlet": dict(torso="#2f55b8", top=t_scarlet, skirt=dict(c="#2f55b8", hem=GOLD, wide=11, panel=(WHITE, 0.8, 1)), front=[tiara], tie=[dot("#5fb8f0", 6, 6.6, 3.2, "#a8dcfa"), dot("#5fb8f0", 4.4, 10.8, 2.2, "#a8dcfa")]),
    "rice": dict(torso="#2e3266", top=t_rice, skirt=dict(c="#2e3266", hem="#7a2f55", under="#1f1c30", wide=11.5), wear=[moved(tophat, 3.6, 0.6)]),
    "bourbon": dict(torso=WHITE, top=t_bourbon, skirt=dict(c="#cfe0ee", low=39, wide=8, pleats=False), front=[band(WHITE, 2.8, 1.9)], between=[shape("#e4e8f0", (21.4, 5), (24, -2.6), (28, -6), (27.4, 1), (24.6, 6)), shape("#9aa2b4", (24, 1), (26.6, -3), (26, 1), (24, 4))], wear=[dot("#4fd0f0", 10.2, 5, 1.9, "#c8f6ff")]),
    "grass": dict(torso="#33539c", top=t_grass, skirt=dict(c=WHITE, wide=10.8, stripes=[("#c9493f", 0.5, 0.68), ("#9fb4dc", 0.85, 1)]), wear=[shape("#c93a3e", (8.6, 5), (10.4, 5), (8.4, 12), (6.6, 11)), bow("#37406e", 9.2, 3.6, 0.9)]),
    "elcondor": dict(torso="#d93424", top=t_elcondor, skirt=dict(c="#5a4fa8", hem=WHITE, low=39.5, wide=8), coat=dict(c="#d93424", trim="#f0d0b0", low=45.5), mask=True, between=[dot("#4f2d25", 15.8, -3.6, 3.8), shape("#5a4fa8", (12.6, -2), (19.4, -2), (20, 1.4), (12, 1.4))], wear=[dot("#6a72d8", 9.6, 4, 1.8, WHITE)]),
    "oguri": dict(torso=WHITE, top=t_oguri, skirt=dict(c=NAVY, hem=GOLD, wide=10.8), front=[diamonds], wear=[shape("#5f9ae0", (8.4, 2), (14.4, 1), (14.6, 3), (8.6, 4))]),
    "tamamo": dict(torso="#3f86dc", top=t_tamamo, shorts=(WHITE, 1.0), front=[band("#3f86dc", 2.8, 1.8, "#c93a3e")], wear=[dot("#3f86dc", 9.6, 4.4, 3, "#7fb8f4")]),
    "rudolf": dict(torso="#1f6b4a", top=t_rudolf, skirt=dict(c="#1f6b4a", under="#f3e2bc", wide=10.2), cape=("#c42f38", 16, 8), pads=GOLD, wear=[shape("#4fc0a0", (8.8, 9), (10.2, 9), (9.8, 15.4), (8.6, 15.4))]),
    "urara": dict(torso=WHITE, low=36.6, top=t_urara, shorts=("#d93a78", 0.55), front=[band("#d9305f", 4.4, 1.8)], wear=[bow(WHITE, 5.4, 6, 1.0)]),
    "nature": dict(torso="#43302f", top=t_nature, skirt=dict(c="#43302f", under="#c92f38", wide=11), wear=[bow("#2f8a4c", 9.6, 4, 1.1, "#1f6a38")]),
    "cafe": dict(torso="#33415a", top=t_cafe, skirt=dict(c="#26232f", hem="#8a8698", low=40, wide=8.4), coat=dict(c="#33415a", trim="#d8b440", low=46), wear=[shape("#4fd0c0", (9, 6), (10.6, 5.6), (9.2, 12), (7.8, 11.6))]),
    "tachyon": dict(torso="#f2eee6", top=t_tachyon, skirt=dict(c="#e9c452", hem=dark("#e9c452"), low=39.6, wide=7.4, pleats=False), coat=dict(c="#f2eee6", trim="#cfc8bc", low=45.5), wear=[shape("#4fc0a0", (8.6, 12), (10, 12), (10, 15.6), (8.6, 15.6))]),
    "maruzen": dict(torso="#d8402a", top=t_maruzen, skirt=dict(c="#d8402a", wide=10.4, stripes=[("#ffc93a", 0.56, 0.7), ("#ffc93a", 0.86, 1)]), wear=[dot("#4f86c8", 9.6, 3.8, 1.8, WHITE)]),
    "kitasan": dict(torso="#2b3350", top=t_kitasan, skirt=dict(c=WHITE, hem="#2b3350", low=40, wide=9), coat=dict(c="#2b3350", trim="#d8303a", low=43), wear=[shape("#e0303a", (7.6, 5), (9, 5), (8.2, 12.6), (6.8, 12.4)), bow("#e0303a", 9, 4, 1.2, "#ffd0c4")]),
    "satono": dict(torso="#5a9a55", top=t_satono, skirt=dict(c="#5a9a55", hem=GOLD, under="#33403a", low=42.2, wide=12), wear=[moved(shape("#3f7a44", (1.6, 3), (6, 0), (10, 2.4), (6, 5.8)), 4.4, 0.6), moved(shape(GOLD, (2, 3), (9.6, 2.4), (9.4, 3.4), (2.6, 4)), 4.4, 0.6), dot("#fbf5ea", 7.4, 8.8, 2.4), dot("#fbf5ea", 7, 12.4, 1.9)]),
    "turbo": dict(torso=WHITE, top=t_turbo, skirt=dict(c=WHITE, hem="#d42a78", low=40, wide=8.4, pleats=False), tie=[moved(shape("#2c2a34", (0.4, 6), (1.6, -0.6), (4.6, 2.6), (5.4, 6)), 3, 3), moved(shape(WHITE, (1.6, 4.6), (2.2, 1.4), (3.4, 3), (3.6, 5)), 3, 3)]),
    "bakushin": dict(torso=WHITE, top=t_bakushin, shorts=("#3b3244", 0.55), pads=GOLD, front=[band("#e8a03a", 3.4, 1.2), dot("#f58ab4", 16, 4, 1.9, "#ffe07a")], wear=[bow("#8a4ac0", 9.2, 3.2, 0.8)]),
    "opera": dict(torso=WHITE, top=t_opera, skirt=dict(c=WHITE, hem="#f0a2d0", wide=11, bars="#ea6cb4"), cape=("#6b2f80", 19, 10), pads=GOLD, between=[moved(crown, 1)], wear=[dot("#4fc08a", 8.6, 1.6, 1.3)]),
}


def draw(cell, u, n):
    if cell in SIDE: return draw_side(cell, u, n)
    s = Cell(n)
    h = u["hair"]
    if cell == "tail":
        t = u.get("tips", h)
        s.poly(h, (12, 34), (6, 31.4), (0, 32), (-4, 36), (-5.6, 42), (-4, 48), (-1.6, 46), (0, 47.6), (1.6, 42), (3, 38.6), (7, 37.6), (12, 39))
        if t != h: s.only = True; s.rect(t, -8, 41, 12, 10); s.only = None
        s.poly(dark(h), (6, 34.6), (0, 35), (-2.6, 40), (-2.6, 45.6), (-1.6, 45.6), (-1, 40.6), (1, 36.6), (6, 36))
    elif cell == "behind":
        for f in u.get("behind", []): f(s, False)
        fall(s, u, False)
    elif cell in ("body", "bodyback"):
        u["body"](s, cell == "body")
    else:
        head(s, u, cell)
    return s


def pixel(u, scale=4, cells=CELLS):
    """The strip as rows of RGBA, outlined, `scale` pixels per unit."""
    strips = []
    for cell in cells:
        s = draw(cell, u, 1)
        px, w, h = s.px, s.w, s.h
        out = [None] * (w * h)
        for y in range(h):
            for x in range(w):
                i = y * w + x
                if px[i] is not None:
                    out[i] = px[i] + (255,)
                    continue
                near = [] if s.under else [px[j] for ok, j in ((x > 0, i - 1), (x < w - 1, i + 1), (y > 0, i - w), (y < h - 1, i + w)) if ok and px[j] is not None]
                out[i] = mix(LINE, near[0], 0.14) + (255,) if near else (0, 0, 0, 0)
        strips.append(out)
    rows = []
    for y in range(h):
        line = b"".join(bytes(c) * scale for st in strips for c in st[y * w:(y + 1) * w])
        rows += [line] * scale
    return w * scale * len(cells), rows


def flat(u, scale=2, over=3, cells=CELLS):
    n, strips = scale * over, []
    for cell in cells:
        s = draw(cell, u, n)
        w, h = s.w // over, s.h // over
        out = []
        for y in range(h):
            for x in range(w):
                got = [c for k in range(over) for c in s.px[(y * over + k) * s.w + x * over:(y * over + k) * s.w + (x + 1) * over] if c is not None]
                m = len(got)
                out.append((sum(c[0] for c in got) // m, sum(c[1] for c in got) // m, sum(c[2] for c in got) // m, 255 * m // (over * over)) if m else (0, 0, 0, 0))
        strips.append(out)
    return w * len(cells), [b"".join(bytes(c) for st in strips for c in st[y * w:(y + 1) * w]) for y in range(h)]


def png(path, w, rows):
    def chunk(kind, data): return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, len(rows), 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"".join(b"\0" + r for r in rows), 9)) + chunk(b"IEND", b""))


def below(got, n, scale):
    """The cells of a strip below each other instead of side by side."""
    w, rows = got
    one = w // n * 4
    return w // n, [r[i * one:(i + 1) * one] for i in range(n) for r in rows]


def one(job):
    out, name, motion = job
    u = UMAS[name]
    if motion:
        cells = [f"{motion}{f}" for f in range(8)]
        png(os.path.join(out, f"{name}-{motion}.png"), *below(pixel(u, cells=cells), 8, 4))
        png(os.path.join(out, f"{name}-{motion}-flat.png"), *below(flat(u, cells=cells), 8, 2))
        return f"{name}-{motion}"
    png(os.path.join(out, f"{name}.png"), *pixel(u))
    png(os.path.join(out, f"{name}-flat.png"), *flat(u))
    return name


class Page:
    """A picture to look at, put together from others."""

    def __init__(self, w, h, ground):
        self.w, self.h = w, h
        self.rows = [bytearray(bytes(ground + (255,)) * w) for _ in range(h)]

    def dot(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h: self.rows[y][x * 4:x * 4 + 4] = bytes(c) + b"\xff"

    def cell(self, s, x0, y0, z):
        """A drawn cell, each sample z pixels wide."""
        for y in range(s.h * z):
            for x in range(s.w * z):
                c = s.px[(y // z) * s.w + x // z]
                if c is not None: self.dot(x0 + x, y0 + y, c)

    def strip(self, w, rows, x0, y0, z):
        """What pixel() or flat() gave, z times as big."""
        for y in range(len(rows) * z):
            r, to = rows[y // z], self.rows[y0 + y]
            for x in range(w):
                a = r[x * 4 + 3]
                if a:
                    for i in range(x * z, x * z + z):
                        j = (x0 + i) * 4
                        for k in range(3): to[j + k] = (r[x * 4 + k] * a + to[j + k] * (255 - a)) // 255

    def save(self, path): png(path, self.w, [bytes(r) for r in self.rows])


def standing(page, name, x, y, k, flatly):
    """Her, from the front, put together like the mod does it."""
    u, a = UMAS[name], LOOKS.get(name, {})
    for cell in ("tail", "behind", "legs", "body", "head"):
        n = k if flatly else 1
        if cell == "legs":
            s = Cell(n)
            for lx in (10, 16.5):
                s.rect(a.get("legs", WHITE), lx, 38, 5.5, 10); s.rect(a.get("shoe", "#5a3a2e"), lx, 45, 5.5, 3)
            for ax in (3.5, 23.5): s.rect(a.get("sleeve", WHITE), ax, 24, 5, 11); s.rect(a.get("hand", SKIN), ax, 34, 5, 3)
        else: s = draw(cell, u, n)
        if not flatly:
            px, o = s.px, list(s.px)
            for j, c in enumerate(px):
                if c is None and any(0 <= m < len(px) and px[m] is not None for m in (j - 1, j + 1, j - s.w, j + s.w)): o[j] = LINE
            s.px = o
        page.cell(s, x, y, 1 if flatly else k)


def sheet(path, names):
    """Everyone, standing, to look at: pixel art above, flat below."""
    k, cols = 3, 12
    cw, ch = 46 * k, 66 * k
    page = Page(cw * min(cols, len(names)), ch * 2 * math.ceil(len(names) / cols), (134, 101, 90))
    for i, name in enumerate(names):
        for flatly in (0, 1): standing(page, name, (i % cols) * cw - 5 * k, (i // cols * 2 + flatly) * ch, k, flatly)
    page.save(path)


def side_rows(job):
    name, k, cells = job
    return pixel(UMAS[name], 1, cells), flat(UMAS[name], k, cells=cells)


def side_sheet(path, names, k, cells, styles=(0, 1)):
    """Per character a row of pixel art (0) and a flat one (1): standing (from the front), then the cells of the side view."""
    w, h = SIDE_CELL[0] * k, SIDE_CELL[1] * k
    page = Page(w * (len(cells) + 1), h * len(styles) * len(names), (112, 176, 88))
    with ProcessPoolExecutor(4) as pool:
        for i, strips in enumerate(pool.map(side_rows, [(n, k, cells) for n in names])):
            for j, flatly in enumerate(styles):
                y = (i * len(styles) + j) * h
                standing(page, names[i], 4 * k, y, k, flatly)
                page.strip(*strips[flatly], w, y, 1 if flatly else k)
    page.save(path)


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Draws the Uma Musume pictures of the office mod.")
    p.add_argument("out", nargs="?", help="folder to write the pictures to (none: only the sheets)")
    p.add_argument("--front", action="store_true", help="only the front and back view")
    p.add_argument("--side", action="store_true", help="only the side view (default: both views)")
    p.add_argument("--only", metavar="ID,ID", help="only these characters")
    p.add_argument("--sheet", metavar="PNG", help="also a picture of everyone from the front, to look at")
    p.add_argument("--side-sheet", metavar="PNG", help="also a picture of everyone from the side, to look at")
    p.add_argument("--only-sheet", action="store_true", help="write the sheets, but no pictures")
    p.add_argument("--zoom", type=int, default=2, help="pixels per unit in the side sheet (2)")
    p.add_argument("--style", choices=["pixel", "flat"], help="only this style in the side sheet (default: both)")
    p.add_argument("--cells", metavar="CELL,CELL", help="only these cells in the side sheet, e.g. run0,run1")
    a = p.parse_args()
    names = a.only.split(",") if a.only else list(UMAS)
    for name in names: name in UMAS or p.error(f"nobody is called {name}; there are {', '.join(UMAS)}")
    if a.sheet: sheet(a.sheet, names)
    if a.side_sheet: side_sheet(a.side_sheet, names, a.zoom, a.cells.split(",") if a.cells else SIDE, {"pixel": (0,), "flat": (1,)}.get(a.style, (0, 1)))
    if a.out and not a.only_sheet:
        os.makedirs(a.out, exist_ok=True)
        jobs = [(a.out, n, m) for n in names for m in ([] if a.side else [None]) + ([] if a.front else MOTIONS)]
        with ProcessPoolExecutor(6) as pool: print("drawn:", *pool.map(one, jobs))
