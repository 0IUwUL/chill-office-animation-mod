// Draws the Uma Musume pictures in umas/ (made by tools/draw-umas.py; who is who: cast.js).
//   <id>.png, <id>-flat.png            seen from the front and back, for the office (CELLS)
//   <id>-<motion>.png, <id>-<motion>-flat.png  seen from the side, looking right, for the track and beach (MOTIONS)
//   fx-<name>.png, fx-<name>-flat.png  dust, sand, dirt and water flying up, in step with those (tools/draw-gear.py)
//   gear-tire.png, gear-tire-flat.png  the tire she pulls, with its rope, in step with "pull" (tools/draw-gear.py)
// "flat" is the smooth drawing, for the Basic style and for small scales.
import { div, image } from "gpui-kit";
import { v_flex } from "gpui-base";

const FOLDER = "mods/office/packs/uma/umas/";

// ---- front and back: a strip of cells, 56 x 64 units each; the worker's own box starts at (12, 12) in a cell
const CELLS = ["tail", "behind", "body", "bodyback", "head", "blink", "scared", "headback"];
const W = 56, H = 64, AT = 12;
const strip = (id, name, w, h, flat) => image(`${FOLDER}${id}${flat ? "-flat" : ""}.png`).absolute().top(0).left(-CELLS.indexOf(name) * w).w(w * CELLS.length).h(h);

// One cell, placed for a worker's box whose left top corner is (x, y). k(units) = its size in pixels;
// flat: the smooth drawing (also better below one pixel per unit); tall: show no more than this many units of the box.
export function part(id, name, k, { x = 0, y = 0, flat = false, tall = null } = {}) {
  const w = k(W), h = k(H);
  return div().absolute().left(x - k(AT)).top(y - k(AT)).w(w).h(tall == null ? h : k(AT + tall)).overflow_hidden().child(strip(id, name, w, h, flat));
}

// Head and ears, 36 x 35 pixels.
export function portrait(id) {
  const look = (name) => div().absolute().left(-10).top(-3).w(W).h(H).overflow_hidden().child(strip(id, name, W, H, false));
  return div().relative().flex_none().w(36).h(35).overflow_hidden().child(look("behind")).child(look("head"));
}

// ---- from the side: a film per motion, 8 cells of 64 x 72 units below each other; her box of 32 x 48 units starts at (18, 20) in a cell
const SW = 64, SH = 72, SX = 18, SY = 20, FRAMES = 8;
const ROUND = [0, 1, 2, 3, 4, 5, 6, 7];
// How each one plays: which cells, one after the other and over again (a cell may stay a while), and what flies up around her.
const MOTIONS = {
  run: { fx: "dust" }, slog: { fx: "sand" }, pull: { fx: "dirt" }, swim: { fx: "splash" }, cheer: {},
  stretch: { order: [0, 1, 2, 3, 3, 2, 3, 3, 2, 1, 0, 7, 4, 5, 6, 6, 5, 6, 6, 5, 4, 7] },
};

// A film plays without redrawing, forward: frames() is the only thing in Herdr that steps through a list by itself,
// but it steps through texts. So below the film stands an unseen text, held at the bottom, whose number of lines
// changes: every line more pushes the film up by one cell.
const lines = ROUND.map((i) => "\n".repeat(i) + ".");
const film = (file, order, ms, w, h) => div().absolute().left(0).top(0).w(w).h(h).overflow_hidden()
  .child(v_flex().absolute().left(0).bottom(-h * FRAMES).w(w)
    .child(image(`${FOLDER}${file}.png`).flex_none().w(w).h(h * FRAMES))
    .child(div().flex_none().w(w).text_size(2).line_height(`${h}px`).text_color("#00000000").frames(order.map((i) => lines[i]), ms)));

// Her moving picture, for a box whose left top corner is (x, y). motion: one of MOTIONS; ms: how long a cell is shown;
// id: null for only what flies up, fx: null for only her; from: which cell to begin with, so that not everybody is in step (all films share one clock).
export function side(id, motion, k, { x = 0, y = 0, flat = false, ms = 60, from = 0, fx = MOTIONS[motion].fx } = {}) {
  const w = Math.round(k(SW)), h = Math.round(k(SH)), { order = ROUND } = MOTIONS[motion], at = from % order.length, end = flat ? "-flat" : "";
  const turned = [...order.slice(at), ...order.slice(0, at)];
  return div().absolute().left(x - k(SX)).top(y - k(SY)).w(w).h(h)
    .children(id ? [film(`${id}-${motion}${end}`, turned, ms, w, h)] : [])
    .children(fx ? [film(`fx-${fx}${end}`, turned, ms, w, h)] : []);
}

// The tire, for the same box as `side` with "pull": its cells begin 50 units left of that box.
export function tire(k, { flat = false, ms = 125, from = 0 } = {}) {
  const w = Math.round(k(SW)), h = Math.round(k(SH)), at = from % FRAMES;
  return div().absolute().left(-k(50)).top(-k(SY)).w(w).h(h).child(film(`gear-tire${flat ? "-flat" : ""}`, [...ROUND.slice(at), ...ROUND.slice(0, at)], ms, w, h));
}