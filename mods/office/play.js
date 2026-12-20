// The play corner: arcade machine, fish tank, ping-pong table, office cat and a plant to water.
// Every style draws these same props. Where they stand comes from the geometry: L.props (top left
// corners); whether one is in use comes from what workers are doing, so it always ends with them.

import { div } from "gpui-kit";

const LINE = "#2a1a1f";
const GLIDE = { duration: 450, easing: "ease-in-out" }; // moving along when desks rearrange
const rect = (x, y, w, h, c) => div().absolute().left(x).top(y).w(w).h(h).bg(c);

// use: Set of the props in use. flat: no outlines (the Basic style). p: pixels per art pixel.
export function playProps(L, use, { p = L.p, o = L.o, flat = false } = {}) {
  const at = L.props ?? {};
  const box = (x, y, w, h, c) => (flat ? rect(x, y, w, h, c).rounded(2) : rect(x, y, w, h, c).border(o).border_color(LINE)).overflow_hidden();
  const b = flat ? 0 : o; // what a box's border takes from its inside
  const hold = (name, { x, y }, w, h) => div().id(`prop-${name}`).transition("left", GLIDE).transition("top", GLIDE).absolute().left(Math.round(x)).top(Math.round(y)).w(p(w)).h(p(h));
  const out = [];

  if (at.arcade) {
    const on = use.has("arcade");
    out.push(hold("arcade", at.arcade, 13, 25)
      .child(box(0, 0, p(13), p(25), "#5a3f8c")
        .child(rect(p(1.5) - b, p(1.5) - b, p(10), p(3), "#e5c07b").child(rect(p(1), p(1), p(8), p(1), "#c0563c")))
        .child(rect(p(1.5) - b, p(5.5) - b, p(10), p(7.5), "#221e30")
          .child(rect(p(1), p(1), p(8), p(5.5), on ? "#2d6f8f" : "#2b3f78").loop("opacity", { from: on ? 0.55 : 0.7, to: 1, period: on ? 260 : 1000 })
            .children([["#ff6b7d", 1], ["#7fe08a", 3.5], ["#ffcf5a", 6]].map(([c, x], i) => div().absolute().left(p(x)).w(p(1)).h(p(1)).bg(c)
              .loop("top", { from: p(1), to: p(on ? 3 : 1.5), period: (on ? 420 : 1700) + i * 130 })))
            .child(div().absolute().top(p(4)).w(p(2)).h(Math.max(1, p(0.8))).bg("#f4f1ea").loop("left", { from: p(1), to: p(5), period: on ? 620 : 2600 }))))
        .child(rect(p(3.5), p(19.5), p(5), p(3), "#3d2a63")))
      .child(box(-p(0.5), p(14.5), p(14), p(3), "#7a5bb5")
        .children([["#e8483f", 2], ["#ffcf5a", 7], ["#6fb0e0", 10]].map(([c, x], i) => {
          const dot = div().absolute().left(p(x)).w(p(1.2)).h(p(1)).bg(c);
          return on ? dot.loop("top", { from: p(0.4), to: p(1.2), period: 350 + i * 90 }) : dot.top(p(0.4));
        }))));
  }

  if (at.tank) {
    const on = use.has("tank"), inW = p(17) - 2 * b, inH = p(12) - 2 * b;
    const fish = (c, y, period, from, to) => div().absolute().w(p(3)).h(p(2)).top(p(on ? y - 1.5 : y))
      .loop("left", { from: p(on ? 5.5 : from), to: p(on ? 9 : to), period: on ? period / 4 : period })
      .child(rect(p(0.8), 0, p(2.2), p(1.8), c)).child(rect(0, p(0.4), p(1), p(1), c));
    out.push(hold("tank", at.tank, 17, 22)
      .child(box(p(0.5), p(11.5), p(16), p(10.5), "#74472a").child(rect(p(8) - b, 0, Math.max(1, o), p(10), "#5c3a2e")))
      .child(box(0, 0, p(17), p(12), "#3f8fb8")
        .child(rect(0, 0, inW, p(1), "#bfe6f7")).child(rect(0, inH - p(1.5), inW, p(1.5), "#d9b98a"))
        .child(rect(p(2), inH - p(5), p(1), p(4), "#4f9142")).child(rect(p(13), inH - p(6), p(1), p(5), "#6cb056"))
        .child(fish("#ff9f43", 3.5, 4000, 1, 11)).child(fish("#ffd98a", 6.5, 5500, 11, 2))
        .children([0, 1, 2].map((i) => div().absolute().left(p(5 + i * 3)).top(0).w(Math.max(1, p(0.7))).h(inH)
          .loop("opacity", { from: 0.9, to: 0.1, period: 2400 + i * 350 })
          .child(div().absolute().left(0).w(Math.max(1, p(0.7))).h(Math.max(1, p(0.7))).bg("#e6f4ff").loop("top", { from: p(8), to: p(1.5), period: 2400 + i * 350 }))))
        .when(on, (e) => e.children([0, 1, 2].map((i) => div().absolute().left(p(6 + i * 2)).w(Math.max(1, p(0.8))).h(Math.max(1, p(0.8))).bg("#c8643c")
          .loop("top", { from: p(1), to: p(4), period: 1300 + i * 260 }))))));
  }

  if (at.pong) {
    const on = use.has("pong");
    const bat = (x, y) => div().absolute().left(p(x)).w(p(3)).h(p(3.5)).child(rect(0, 0, p(3), p(2.5), "#e8483f")).child(rect(p(1), p(2.5), p(1), p(1), "#c99a62")).top(p(y));
    out.push(hold("pong", at.pong, 42, 16)
      .child(rect(p(4), p(4), p(1.5), p(12), LINE)).child(rect(p(36.5), p(4), p(1.5), p(12), LINE))
      .child(box(0, 0, p(42), p(5), "#2f7d5b").child(rect(p(1), p(1.8), p(40) - 2 * b, Math.max(1, p(0.5)), "#f4f1ea")).child(rect(0, p(3.5), p(42), p(1.5), "#225c43")))
      .child(rect(p(20.5), -p(2.5), p(1), p(6), "#f4f1ea"))
      .when(!on, (e) => e.child(rect(p(7), p(1), p(3), p(2), "#e8483f")).child(rect(p(32), p(1), p(3), p(2), "#e8483f")).child(rect(p(13), p(1), p(1), p(1), "#f4f1ea")))
      .when(on, (e) => e.child(bat(-1, 0).loop("top", { from: -p(9), to: -p(7), period: 450 })).child(bat(40, 0).loop("top", { from: -p(7), to: -p(9), period: 450 }))
        .child(div().absolute().top(-p(7)).w(p(1.2)).h(p(6)).loop("left", { from: p(2), to: p(39), period: 900, easing: "linear" })
          .child(div().absolute().left(0).w(p(1.2)).h(p(1.2)).bg("#ffffff").loop("top", { from: p(3), to: p(0.5), period: 450 })))));
  }

  if (at.plant) {
    const on = use.has("plant"), wiggle = Math.max(1, p(0.6));
    out.push(hold("plant", at.plant, 12, 22)
      .child(div().absolute().top(0).w(p(12)).h(p(15)).loop("left", { from: 0, to: wiggle, period: on ? 420 : 3200 })
        .child(box(0, p(5), p(5), p(7), "#4f9142")).child(box(p(7), p(4), p(5), p(7), "#4f9142"))
        .child(box(p(3), 0, p(6), p(14), "#6cb056")).child(rect(p(5), p(3), p(1), p(8), "#4f9142")))
      .child(box(p(2), p(13), p(8), p(9), "#c8643c").child(rect(0, p(5), p(8), p(2), "#a44f2e"))));
    // The can stands beside it, or pours from the hand of whoever waters (on the left).
    const cx = at.plant.x + p(on ? -3 : 13), cy = at.plant.y + p(on ? 1 : 17);
    if (on || !at.plant.tight) out.push(hold("can", { x: cx, y: cy }, 8, 5)
      .child(rect(p(on ? 5 : -1), p(on ? 1.5 : 1), p(2), p(1), "#6fb0e0")).child(box(p(1), 0, p(5), p(5), "#6fb0e0")).child(rect(p(2), p(1), p(3), p(1), "#bfe0f5"))
      .when(on, (e) => e.children([0, 1, 2].map((i) => div().absolute().left(p(6 + i * 0.7)).w(Math.max(1, p(0.6))).h(p(1.2)).bg("#8fd3ff")
        .loop("top", { from: p(3), to: p(8), period: 500 + i * 110, easing: "ease-in" })))));
  }

  if (at.cat) {
    const on = use.has("cat"), fur = "#e0a13c", dark = "#b87a24";
    const face = (x, y) => div().absolute().left(p(x)).top(p(y)).w(p(5)).h(p(5.5))
      .child(rect(p(0.3), 0, p(1.2), p(1.5), dark)).child(rect(p(3.5), 0, p(1.2), p(1.5), dark)).child(box(0, p(1), p(5), p(4.5), fur))
      .children([1.2, 3].map((e) => rect(p(e), p(on ? 2.5 : 3.2), Math.max(1, p(0.7)), on ? Math.max(1, p(1)) : Math.max(1, p(0.5)), LINE)));
    out.push(hold("cat", at.cat, 14, 8)
      .child(box(0, p(4), p(14), p(3.5), "#4f8fc0").child(rect(0, 0, p(14), p(1), "#8ec5ea")))
      .when(!on, (e) => e
        .child(div().absolute().left(p(4.5)).w(p(7.5)).h(p(4.5)).loop("top", { from: p(1), to: p(1) - Math.max(1, p(0.4)), period: 2400 })
          .child(box(0, 0, p(7.5), p(4.5), fur)).children([2, 4].map((x) => rect(p(x), o, p(0.8), p(2), dark))))
        .child(div().absolute().left(p(10.5)).w(p(2.5)).h(p(1.2)).bg(dark).loop("top", { from: p(3.8), to: p(3), period: 1900 }))
        .child(face(1.2, 0.5))
        .child(div().absolute().left(p(5)).top(-p(3) - 8).text_size(Math.max(9, p(3))).text_color("#f6e7c8").opacity(0.8).frames(["", "z", "zz", "zzz", "zz", ""], 620)))
      .when(on, (e) => e.child(box(p(4.5), -p(2), p(5), p(7), fur)).child(rect(p(6), -p(0.5), p(2), p(4), "#f6e7c8"))
        .child(div().absolute().left(p(9)).w(p(1.2)).h(p(4)).bg(dark).loop("top", { from: p(0.5), to: -p(0.5), period: 500 }))
        .child(face(4.5, -7))
        .child(div().absolute().left(p(5)).w(p(5)).h(p(4)).loop("top", { from: -p(11), to: -p(16), period: 1500 })
          .child(rect(0, p(0.5), p(2), p(1.5), "#ff6b7d")).child(rect(p(2.5), p(0.5), p(2), p(1.5), "#ff6b7d"))
          .child(rect(0, p(1.2), p(4.5), p(1.2), "#ff6b7d")).child(rect(p(1.2), p(2.2), p(2), p(1.2), "#ff6b7d")))));
  }
  return out;
}
