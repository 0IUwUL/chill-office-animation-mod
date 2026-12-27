// Office chrome: the top bar (Simple / Basic / V1 / V2 switch, full screen button) and an
// agent's window: what you can have its worker do. Pure builders: state comes in, clicks go out via `on`.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex, Input, Popover, Slider, SliderTrack, SliderIndicator, SliderThumb } from "gpui-base";
import { icon } from "./icons.js";
import { pack } from "./pack.js";

const SW_H = 22; // the switch pill
const MODES = [["simple", "Simple", 46], ["basic", "Basic", 42], ["animation", "V1", 34], ["lamp", "V2", 34]]; // saved as "animation" and "lamp"
const SW_W = MODES.reduce((n, m) => n + m[2], 2);
const LEFT = MODES.map((_, i) => MODES.slice(0, i).reduce((n, m) => n + m[2], 0));

// st = { mode: "simple" | "basic" | "animation" | "lamp", full, presence, narrow, opacity: percent }, on = { mode(mode, cx), full(cx), presence(p, cx), opacity(position), settings(), size(size, cx) }
// The Simple / Basic / V1 / V2 switch. id keeps the copies apart (the bar's and full screen's).
function modeSwitch(t, st, on, id) {
  const at = Math.max(0, MODES.findIndex((m) => m[0] === st.mode));

  // The thumb slides under the labels; the labels are the click targets.
  return div().id(id).relative().flex_none().w(SW_W).h(SW_H).rounded(SW_H / 2)
    .bg(t.surface).border(1).border_color(t.border)
    .child(div().absolute().top(2).left(2 + LEFT[at]).w(MODES[at][2] - 4).h(SW_H - 6).rounded((SW_H - 6) / 2)
      .id(`${id}-thumb`).bg(t.accent).transition("left", { duration: 180, easing: "ease-out" }).transition("width", { duration: 180, easing: "ease-out" }))
    .children(MODES.map(([mode, label, w], i) => {
      const on_ = i === at;
      return h_flex().id(`${id}-${mode}`).absolute().top(0).left(LEFT[i]).w(w).h(SW_H - 2)
        .items_center().justify_center().text_size(11).whitespace_nowrap()
        .text_color(on_ ? (t.accent_foreground ?? t.background) : t.muted)
        .when(on_, (e) => e.font_semibold())
        .child(label)
        .cursor_pointer()
        .when(Boolean(st.full) && mode === "simple", (e) => e.tooltip("Close full screen and show the plain list"))
        .when(!on_, (e) => e.hover((s) => s.text_color(t.foreground)))
        .on_click((_e, cx) => on.mode(mode, cx));
    }));
}

// The strip on top of the full screen office. st.where: the switch between the office and a pack's places (placeSwitch), or null.
// on = { mode(mode, cx), close() }
export function fullBar(t, st, on) {
  return h_flex().w_full().h(32).flex_none().px(8).gap(8).items_center().bg(t.chrome).border_b(1).border_color(t.border)
    .child(modeSwitch(t, { ...st, full: true }, on, "fsw"))
    .children(st.where ? [st.where] : [])
    .child(div().flex_1())
    .child(h_flex().id("office-close").flex_none().h(SW_H).px(8).gap(6).rounded(4).items_center().bg(t.surface).border(1).border_color(t.border)
      .text_size(11).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip("Back to the sidebar office").child("✕ Close full screen").on_click(() => on.close()));
}

export function bar(t, st, on) {
  const locked = Boolean(st.full), sw = modeSwitch(t, st, on, "sw");

  const full = h_flex().id("btn-full").flex_none().h(SW_H).px(8).rounded(4).items_center().justify_center()
    .bg(locked ? t.selected : t.surface).border(1).border_color(locked ? t.accent : t.border)
    .text_size(12).text_color(locked ? t.accent : t.muted)
    .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(locked ? "Close full screen (back to the sidebar office)" : "Open the office full screen")
    .child("⤢")
    .on_click((_e, cx) => on.full(cx));

  // "Stay": workers stay at their desk for as long as the session is open (idle too),
  // instead of only while the agent is working. They clock out when the session ends.
  const stay = st.presence === "session";
  const stayBtn = h_flex().id("btn-stay").flex_none().h(SW_H).px(7).rounded(4).items_center().gap(4)
    .bg(stay ? t.selected : t.surface).border(1).border_color(stay ? t.accent : t.border)
    .text_size(10).text_color(stay ? t.foreground : t.muted)
    .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(stay
      ? "Workers stay while their session is open (click: only while working)"
      : "Workers only come in while working (click: stay while the session is open)")
    .child(div().w(6).h(6).rounded_full().bg(stay ? t.accent : t.dim))
    .child("Stay")
    .on_click((_e, cx) => on.presence(stay ? "working" : "session", cx));

  const see = st.opacity < 100;
  const glass = h_flex().id("btn-opacity").flex_none().w(26).h(SW_H).rounded(4).items_center().justify_center()
    .bg(see ? t.selected : t.surface).border(1).border_color(see ? t.accent : t.border).text_color(see ? t.accent : t.muted)
    .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip(`Opacity (${st.opacity}%)`)
    .child(svg("mods/office/icons/opacity.svg").size(13))
    .on_click((e) => on.opacity(e?.position));

  const gear = h_flex().id("btn-settings").flex_none().w(26).h(SW_H).rounded(4).items_center().justify_center()
    .bg(t.surface).border(1).border_color(t.border).text_color(t.muted)
    .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
    .tooltip("Office settings")
    .child(svg("mods/office/icons/gear.svg").size(13))
    .on_click(() => on.settings());

  // The Agents section's header: a strong top edge marks the section (and the resize line
  // above it, between Spaces and Agents).
  return v_flex().id("office-bar-root").w_full().h(36).flex_none().on_size_change((size, cx) => on.size(size, cx))
    .child(div().w_full().h(3).bg(t.input))
    .child(h_flex().w_full().flex_1().px(st.narrow ? 6 : 10).gap(st.narrow ? 4 : 6).items_center()
      .bg(t.chrome).border_b(1).border_color(t.border)
      .when(!st.narrow, (e) => e.child(div().flex_none().whitespace_nowrap().text_size(10).font_semibold().text_color(t.muted).child("AGENTS")))
      .child(sw)
      .child(div().flex_1())
      .child(stayBtn)
      .child(full)
      .child(glass)
      .child(gear));
}

// An agent's window. What they can do, in groups: [kind, label, tooltip].
export const DOINGS = [
  ["Take a break", [
    ["water", "Water", "Get a drink of water"], ["coffee", "Coffee", "Make a coffee"], ["lunch", "Lunch", "Go and have lunch"],
    ["read", "Read", "Read a book on the couch"], ["outside", "Outside", "Go outside for a bit"]]],
  ["Have some fun", [
    ["arcade", "Arcade", "Play the arcade machine"], ["pingpong", "Ping-pong", "Play a colleague, or alone"], ["feed", "Feed fish", "Feed the fish"],
    ["pet", "Pet cat", "Pet the cat"], ["waterplant", "Plant", "Water the plant"]]],
];

// info = { name, status, statusColor, activity, doing: the kind they are busy with, atDesk, cannot(kind): why not, or null,
// locked: shown while they can't be sent anywhere, or null,
// rivals: null, or while picking who to play ping-pong with: [{ addr, name, color, doing, no: why not, or null }] },
// role: { id, name } of their character from a pack, or null,
// person: null, or the agent's extra person (see sim.js), who has a page of their own here: { name, short, on: that page is
//   open, here: in the office, energy: 0..100, trained, doing, kinds: what only they can do },
// roster: null, or while choosing another one: [{ id, name, by: who has it now }] },
// on = { action(kind, cx), work(cx), close(cx), pick(whether, cx), play(rival, cx), recast(whether, cx), cast(id, cx), person(whether, cx), watch(cx) }
export function agentWindow(t, info, on) {
  const detail = [info.status, info.activity, info.locked].filter(Boolean).join(" · ");
  // Every button stops the press so it doesn't drag the window.
  const pressable = (e, no, tip, onClick) => e.tooltip(no ?? tip).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .when(!no, (e) => e.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => onClick(cx)));

  const wide = (id, label, main, no, tip, onClick) => pressable(h_flex().id(id).flex_1().min_w(0).h(26).rounded(5)
    .items_center().justify_center().text_size(12).whitespace_nowrap().border(1)
    .bg(main ? t.selected : t.surface).border_color(main ? t.accent : t.border).text_color(no ? t.dim : t.foreground)
    .when(main, (e) => e.font_semibold()).child(label), no, tip, onClick);

  const mate = info.person, hers = Boolean(mate?.on);
  // Two pages: the agent's own, and its extra person's.
  const pages = () => h_flex().flex_none().h(22).rounded(11).bg(t.surface).border(1).border_color(t.border)
    .children([["Trainer", false], [mate.short, true]].map(([label, on_]) => pressable(h_flex().id(`card-page-${on_}`).h(20).px(9).rounded(10).items_center().text_size(11).whitespace_nowrap()
      .when(on_ === hers, (e) => e.bg(t.accent).font_semibold()).text_color(on_ === hers ? t.accent_foreground ?? t.background : t.muted).child(label), null, on_ ? mate.name : "The agent's own worker", (cx) => on.person(on_, cx))));
  const energy = (w) => div().flex_none().w(w).h(6).rounded(3).bg(t.input).overflow_hidden()
    .child(div().h(6).rounded(3).w(Math.round((w * mate.energy) / 100)).bg(mate.energy < 25 ? t.blocked ?? t.accent : t.accent));

  const tile = ([kind, label, tip]) => {
    const no = info.cannot(kind), busy = info.doing === kind;
    return pressable(v_flex().id(`card-${kind}`).flex_1().min_w(0).h(50).gap(5).rounded(5).items_center().justify_center()
      .bg(busy ? t.selected : t.surface).border(1).border_color(busy ? t.accent : t.border)
      .child(div().opacity(no && !busy ? 0.3 : 1).child(icon(kind)))
      .child(div().text_size(10).whitespace_nowrap().text_color(no && !busy ? t.dim : t.foreground).child(label)), busy ? "Doing this now" : no, tip, (cx) => (kind === "pingpong" ? on.pick(true, cx) : on.action(kind, cx)));
  };

  const page = v_flex().size_full().p(10).gap(8).bg(t.chrome)
    // Who: status dot and name, then what they are up to.
    .child(h_flex().w_full().h(28).flex_none().gap(8).items_center()
      .child(div().flex_none().w(8).h(8).rounded_full().bg(info.statusColor ?? t.dim))
      .child(v_flex().flex_1().min_w(0)
        .child(div().w_full().truncate().text_size(12).font_semibold().text_color(t.foreground).child(info.name ?? ""))
        .child(div().w_full().truncate().text_size(11).text_color(t.muted).child(detail)))
      .when(Boolean(mate), (e) => e.child(pages()))
      .child(pressable(h_flex().id("card-close").flex_none().w(22).h(22).rounded(4).items_center().justify_center().text_size(11).text_color(t.muted).child("✕"), null, "Close", (cx) => on.close(cx))));

  // Another character.
  if (info.roster && info.role) {
    return page
      .child(h_flex().w_full().h(22).flex_none().gap(8).items_center()
        .child(pressable(h_flex().id("cast-back").flex_none().h(22).px(8).rounded(4).items_center().text_size(11).bg(t.surface).border(1).border_color(t.border).text_color(t.foreground).child("‹ Back"), null, "Keep this one", (cx) => on.recast(false, cx)))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child(`Now ${info.role.name}. Pick another:`)))
      .children([0, 1, 2].map((r) => h_flex().w_full().flex_none().gap(3).children(info.roster.slice(r * 8, r * 8 + 8).map((c) => {
        const mine = c.id === info.role.id;
        return pressable(h_flex().id(`cast-${c.id}`).flex_1().min_w(0).h(43).rounded(5).items_center().justify_center().overflow_hidden()
          .bg(mine ? t.selected : t.surface).border(1).border_color(mine ? t.accent : t.border)
          .child(div().opacity(c.by ? 0.45 : 1).child(pack.portrait(c.id))), mine ? `${c.name} (now)` : null, c.by ? `${c.name} · swap with ${c.by}` : c.name, (cx) => on.cast(c.id, cx));
      }))));
  }

  // Who to play ping-pong with.
  if (info.rivals) {
    const no = info.cannot("pingpong"), some = info.rivals.some((r) => !r.no);
    return page
      .child(h_flex().w_full().h(22).flex_none().gap(8).items_center()
        .child(pressable(h_flex().id("pong-back").flex_none().h(22).px(8).rounded(4).items_center().text_size(11).bg(t.surface).border(1).border_color(t.border).text_color(t.foreground).child("‹ Back"), null, "Back to everything they can do", (cx) => on.pick(false, cx)))
        .child(icon("pingpong", 1.5))
        .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(no ? t.muted : t.foreground).child(no ?? "Play ping-pong with")))
      .child(h_flex().w_full().flex_none().gap(6)
        .child(wide("pong-any", "Anyone free", !no && some, no ?? (some ? null : "Nobody is free right now"), "Whoever has no work first", (cx) => on.play(null, cx)))
        .child(wide("pong-solo", "Solo", false, no, "Bounce the ball alone", (cx) => on.play("solo", cx))))
      .child(v_flex().id("pong-list").w_full().flex_1().min_h(0).overflow_y_scroll().gap(4)
        .when(!info.rivals.length, (e) => e.child(div().text_size(11).text_color(t.muted).child("Nobody else is in the office.")))
        .children(info.rivals.map((r) => {
          const off = no ?? r.no;
          return pressable(h_flex().id(`pong-${r.addr}`).w_full().h(26).flex_none().px(8).gap(8).rounded(5).items_center().bg(t.surface).border(1).border_color(t.border)
            .child(div().flex_none().w(7).h(7).rounded_full().bg(r.color).opacity(off ? 0.4 : 1))
            .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(off ? t.dim : t.foreground).child(r.name))
            .child(div().flex_none().text_size(11).text_color(off ? t.dim : t.muted).child(r.no ?? r.doing)), off && (no ?? `Can't play now: ${r.no}`), `Play ${r.name}`, (cx) => on.play(r.addr, cx));
        })));
  }

  // The agent's own page has the extra person in a line of its own; that person's page has more to do instead.
  const line = () => pressable(h_flex().id("card-mate").w_full().h(58).flex_none().gap(10).px(8).rounded(5).items_center().bg(t.surface).border(1).border_color(t.border)
    .child(pack.portrait(mate.id))
    .child(v_flex().flex_1().min_w(0).gap(1)
      .child(div().w_full().truncate().text_size(12).font_semibold().text_color(t.foreground).child(mate.name))
      .child(div().w_full().truncate().text_size(11).text_color(t.muted).child(mate.doing)))
    .when(mate.here, (e) => e.child(v_flex().flex_none().items_end().gap(4)
      .child(div().text_size(10).text_color(t.muted).child(`Energy ${Math.round(mate.energy)}%`)).child(energy(74)))), null, "What she can do", (cx) => on.person(true, cx));
  const first = hers ? wide("card-watch", "Watch training", true, null, "Show the track or the beach in the office view", (cx) => on.watch(cx))
    : wide("card-work", "Show work", true, null, "Open their terminal", (cx) => on.work(cx));
  const groups = hers ? [[`Training · energy ${Math.round(mate.energy)}% · ${mate.trained} done`, mate.kinds], ...DOINGS] : DOINGS;

  return page
    .child(h_flex().w_full().flex_none().gap(6)
      .child(first)
      .child(hers ? wide("card-desk", "Back to trainer", false, info.atDesk ? "She is there already" : info.cannot("desk"), "Call her back to the desk", (cx) => on.action("desk", cx))
        : wide("card-desk", "Back to desk", false, info.atDesk ? "Already at the desk" : info.cannot("desk"), "Send them back to the desk", (cx) => on.action("desk", cx)))
      .when(Boolean(info.role), (e) => e.child(wide("card-cast", "Character", false, null, `${info.role?.name}: pick another one`, (cx) => on.recast(true, cx)))))
    .when(Boolean(mate) && !hers, (e) => e.child(line()))
    .children(groups.map(([title, kinds]) => v_flex().w_full().flex_none().gap(4)
      .child(div().text_size(10).text_color(t.muted).child(title))
      .child(h_flex().w_full().gap(5).children(kinds.map(tile)))));
}

// The switch between the office and a pack's places. It sits in a bar, never on the scene: there it would cover who walks by.
// st = { places: [[id, label]], at: the id shown, count: { id: how many people are there } }, on = { place(id) }
export function placeSwitch(t, st, on) {
  return h_flex().id("office-places").flex_none().h(20).rounded(10).overflow_hidden().bg(t.chrome).border(1).border_color(t.border)
    .children([["office", "Office"], ...st.places].map(([id, label]) => {
      const here = id === st.at, n = st.count[id];
      return h_flex().id(`place-${id}`).h(18).px(7).gap(4).rounded(9).items_center().text_size(10).whitespace_nowrap().cursor_pointer()
        .text_color(here ? t.accent_foreground ?? t.background : t.muted).when(here, (e) => e.bg(t.accent).font_semibold())
        .when(!here, (e) => e.hover((s) => s.text_color(t.foreground)))
        .tooltip(id === "office" ? "Show the office" : `Show the ${label.toLowerCase()}${n ? ` · ${n} training there` : ""}`)
        .child(label).when(Boolean(n), (e) => e.child(div().w(5).h(5).rounded_full().bg(here ? t.accent_foreground ?? t.background : t.accent)))
        .on_click(() => on.place(id));
    }));
}

// The strip above the sidebar office that holds that switch.
export const placeBar = (t, where) => h_flex().w_full().h(26).flex_none().px(6).items_center().justify_center().bg(t.chrome).border_b(1).border_color(t.border).child(where);

// ---- the settings dialog: three tabs, Office, Modpacks and AI usage ----

const TABS = [["office", "Office"], ["modpacks", "Modpacks"], ["usage", "AI usage"]];
const button = (t, id, label, onClick, { w = 22, main = false, off = false } = {}) => h_flex().id(id).flex_none().w(w).h(22).rounded(4).items_center().justify_center()
  .bg(main ? t.accent : t.surface).border(1).border_color(main ? t.accent : t.border).text_size(11).text_color(main ? t.accent_foreground ?? t.background : t.foreground)
  .when(off, (e) => e.opacity(0.5))
  .when(!off, (e) => e.cursor_pointer().hover((s) => s.opacity(0.8)).on_click((_e, cx) => onClick(cx))).child(label);
const toggle = (t, id, value, onClick) => h_flex().id(id).flex_none().relative().w(30).h(16).rounded(8).cursor_pointer().bg(value ? t.accent : t.input)
  .on_click((_e, cx) => onClick(cx))
  .child(div().id(`${id}-knob`).absolute().top(2).left(value ? 16 : 2).w(12).h(12).rounded_full().bg(t.background).transition("left", { duration: 150, easing: "ease-out" }));
const dialogPage = () => v_flex().size_full().p(14).gap(12);
const dialogHead = (t, title, on) => h_flex().w_full().flex_none().items_center()
  .child(div().flex_1().text_size(13).font_semibold().text_color(t.foreground).child(title))
  .child(button(t, "set-close", "✕", () => on.close()));
const tabs = (t, tab, on) => h_flex().w_full().flex_none().gap(16).border_b(1).border_color(t.border).children(TABS.map(([key, label]) => div().id(`set-tab-${key}`).pb(6)
  .border_b(2).border_color(key === tab ? t.accent : "#00000000").text_size(12).text_color(key === tab ? t.foreground : t.muted)
  .cursor_pointer().hover((s) => s.text_color(t.foreground)).child(label).on_click((_e, cx) => on.tab(key, cx))));

// The opacity slider with its number. o = { slider: its SliderState, percent, no: why it can't be changed here, or null }
const opacitySlider = (t, o) => h_flex().flex_none().gap(8).items_center()
  .child(div().w(130).child(Slider.new(o.slider).child(SliderTrack.new(o.slider).flex().items_center().h(22).w_full().cursor_pointer().child(
    SliderIndicator.new(o.slider).relative().w_full().h(4).rounded(2).bg(t.input).range_style((fill) => fill.rounded(2).bg(t.accent))
      .child(SliderThumb.new(o.slider).size(12).rounded(6).bg(t.foreground).ml(-6).mt(-4))))))
  .child(div().flex_none().w(34).text_size(12).text_right().text_color(t.foreground).child(`${o.percent}%`));

// What the opacity button in the bar opens.
export function opacityPopup(t, o) {
  return v_flex().size_full().px(14).py(10).gap(4).justify_center()
    .child(div().text_size(12).text_color(t.foreground).child("Opacity"))
    .child(o.no || !o.slider ? div().text_size(11).text_color(t.muted).child(o.no ?? "") : opacitySlider(t, o));
}

// The Office tab. st = { mode, full, presence, cast, casts: [[id, label, what it says]], fast, floor, update: see updates.js, or null; checking },
// opacity: see opacitySlider,
// on = { tab(tab, cx), mode(mode, cx), presence(p, cx), cast(id, cx), full(cx), test(kind), fast(cx), floor(cx), check(cx), close() }
export function officeSettings(t, st, on) {
  const row = (title, what, control) => h_flex().w_full().gap(12).items_center()
    .child(v_flex().flex_1().min_w(0)
      .child(div().text_size(12).text_color(t.foreground).child(title))
      .child(div().w_full().truncate().text_size(11).text_color(t.muted).child(what)))
    .child(control);
  const stay = st.presence === "session";
  const modes = h_flex().flex_none().gap(4).children(MODES.map(([mode, label, w]) =>
    button(t, `set-mode-${mode}`, label, (cx) => on.mode(mode, cx), { w: w + 10, main: mode === st.mode })));
  const u = st.update, have = u ? `Version ${u.version}` : "";
  const news = st.checking ? "Looking at main on GitHub…"
    : u?.state === "new" ? `${u.latest} is on main, you have ${u.version}`
    : u?.state === "same" ? `${have} is up to date`
    : u?.state === "none" ? `${have} · no GitHub repository set yet`
    : u?.state === "error" ? u.error : have;
  const o = st.opacity;
  return dialogPage().child(dialogHead(t, "Office settings", on)).child(tabs(t, "office", on))
    .child(row("Mode", st.full ? "The style of the full screen office" : "List, flat or pixel art", modes))
    .when(st.casts.length > 1, (e) => e.child(row("Characters", st.casts.find(([id]) => id === st.cast)?.[2] ?? "", h_flex().flex_none().gap(4).children(st.casts.map(([id, label]) =>
      button(t, `set-cast-${id}`, label, (cx) => on.cast(id, cx), { w: label.length * 6 + 18, main: id === st.cast }))))))
    .child(row("Opacity", o.no ?? "See-through window, solid text", o.no || !o.slider ? div() : opacitySlider(t, o)))
    .child(row("Stay at the desk", stay ? "Workers stay while their session is open" : "Workers only come in while working", toggle(t, "set-stay", stay, (cx) => on.presence(stay ? "working" : "session", cx))))
    .child(row("Full screen", "The office in its own tab", button(t, "set-full", st.full ? "Close" : "Open", (cx) => on.full(cx), { w: 60 })))
    .child(div().w_full().h(1).flex_none().bg(t.border))
    .child(row(u?.state === "new" ? "Update available" : "Updates", news, button(t, "set-update", "Check", (cx) => on.check(cx), { w: 60, off: st.checking }))
      .when(u?.state === "new", (e) => e.tooltip(`Get the new version from github.com/${u.repo} and run its installer, or ask Claude to`)))
    .child(row("Try a disaster", "Set off by your usage alerts", h_flex().flex_none().gap(4)
      .child(button(t, "set-quake", "Earthquake", () => on.test("quake"), { w: 78 })).child(button(t, "set-doom", "End of the world", () => on.test("doom"), { w: 104 }))))
    .child(row("Freak out sooner", "For testing: 10 times faster, until Herdr restarts", toggle(t, "set-fast", st.fast, on.fast)))
    .child(row("Show walkable floor", "For testing: where workers can walk, until Herdr restarts", toggle(t, "set-floor", st.floor, on.floor)));
}

// The Modpacks tab. st = { ask: the one whose removal is asked about, or null; reload: { busy, at: when, as text, or null, error };
// list: [{ id, name, what, size, version: null = not installed, latest, update, needs, fresh (see look() in modpacks.js), on, works: it has
// loaded, used: its characters are chosen, doing: "install" | "update" | "remove" | null, busy: any of them is worked on, problem }] },
// on = { reload(cx), start(p, doing, cx), ask(p | null, cx), on(p, on, cx), tab(tab, cx), close() }
const DOING_PACK = { install: "Downloading and installing…", update: "Downloading the update…", remove: "Removing…" };
export function modpackSettings(t, st, on) {
  const small = (text, color = t.muted) => div().w_full().text_size(11).text_color(color).child(text);
  if (st.ask) {
    const p = st.ask;
    return dialogPage().child(dialogHead(t, `Remove ${p.name}?`, on))
      .child(v_flex().w_full().flex_1().min_h(0).gap(8)
        .child(small("The office goes back to its office people. To only pause the modpack, switch it off instead."))
        .child(small("Its folder moves to backups in Herdr's folder. Installing it again downloads it from GitHub.")))
      .child(h_flex().w_full().flex_none().gap(8).justify_end()
        .child(button(t, "mp-cancel", "Cancel", (cx) => on.ask(null, cx), { w: 70 }))
        .child(button(t, "mp-go", "Remove", (cx) => on.start(p, "remove", cx), { w: 86, main: true })));
  }
  const card = (p) => {
    const has = p.version != null, version = p.version === "0" ? "" : ` · version ${p.version}`;
    const state = p.doing ? DOING_PACK[p.doing] : !has ? "Not installed" : !p.on ? `Off${version}` : p.works ? `On${version}` : `Installed, but it didn't start${version}`;
    return v_flex().w_full().flex_none().p(12).gap(10).rounded(6).border(1).border_color(t.border).bg(t.chrome)
      .child(h_flex().w_full().gap(12).items_center()
        .child(v_flex().flex_1().min_w(0)
          .child(h_flex().gap(6).items_center().child(div().text_size(12).font_semibold().text_color(t.foreground).child(p.name))
            .when(p.fresh, (e) => e.child(div().px(5).rounded(4).bg(t.accent).text_size(9).font_semibold().text_color(t.accent_foreground ?? t.background).child("NEW"))))
          .child(small(state, has && p.on && p.works && !p.doing ? t.accent : t.muted)))
        .child(has ? div().id(`mp-switch-${p.id}`).flex_none().when(p.busy, (e) => e.opacity(0.5)).tooltip(p.on ? "Switch it off, but keep it installed" : "Switch it on. One modpack is on at a time")
            .child(toggle(t, `mp-on-${p.id}`, p.on, (cx) => { if (!p.busy) on.on(p, !p.on, cx); }))
          : button(t, `mp-install-${p.id}`, "Install", (cx) => on.start(p, "install", cx), { w: 70, main: true, off: p.busy || Boolean(p.needs) })))
      .child(small(p.what))
      .when(!has && !p.needs && Boolean(p.size), (e) => e.child(small(`Downloads about ${p.size} from the office's GitHub page.`)))
      .when(Boolean(p.needs), (e) => e.child(small(`${has ? `Version ${p.latest}` : "It"} needs office ${p.needs} or newer. Update the office first.`, t.foreground)))
      .when(has && p.on && p.works && !p.used && !p.doing, (e) => e.child(small("Nobody uses it yet: pick who works there under Office > Characters.", t.foreground)))
      .when(Boolean(p.problem) && !p.doing, (e) => e.child(small(p.problem, t.blocked)))
      .when(has, (e) => e.child(h_flex().w_full().gap(6).items_center()
        .child(div().flex_1().min_w(0).text_size(11).text_color(t.muted).child(p.update ? `Version ${p.latest} is out` : p.latest ? "Up to date" : ""))
        .when(p.update, (e) => e.child(button(t, `mp-update-${p.id}`, "Update", (cx) => on.start(p, "update", cx), { w: 70, main: true, off: p.busy || Boolean(p.needs) })))
        .child(button(t, `mp-remove-${p.id}`, "Remove", (cx) => on.ask(p, cx), { w: 62, off: p.busy }))));
  };
  const r = st.reload, count = (n, one, many) => (n ? [`${n} ${n > 1 ? many : one}`] : []);
  const news = [...count(st.list.filter((p) => p.fresh).length, "new modpack", "new modpacks"), ...count(st.list.filter((p) => p.update).length, "update", "updates")];
  return dialogPage().child(dialogHead(t, "Office settings", on)).child(tabs(t, "modpacks", on))
    .child(small("Optional extras for the office. Each is a separate package, and nothing is installed until you choose it."))
    .child(small("Modpacks run code on your computer, with the same rights as you. Only install ones you trust.", t.foreground))
    .child(h_flex().w_full().flex_none().gap(12).items_center()
      .child(div().flex_1().min_w(0).text_size(11).text_color(r.error && !r.busy ? t.blocked : news.length ? t.foreground : t.muted)
        .child(r.busy ? "Looking at GitHub…" : r.error ?? (!r.at ? "See if there are new modpacks or updates" : `${news.join(", ") || "Nothing new"} · looked ${r.at}`)))
      .child(button(t, "mp-reload", "Reload list", (cx) => on.reload(cx), { w: 80, off: r.busy })))
    .child(v_flex().id("mp-list").w_full().flex_1().min_h(0).overflow_y_scroll().gap(10).children(st.list.map(card)));
}

// The AI usage tab. st = { providers, shown: the one whose page is open, followed: the id the office uses,
// board: the id of the one on the wall board, or "all"; reads: whether Codex is being looked at,
// seen: [{ name, found, error }] (Codex per machine), five, week, fiveOn, weekOn (the alerts), limits: { five: { used, left }, week },
// links: [{ name, state, path, own, error }], ask: the link being changed, busy, problem },
// every: { field: the number's InputState, focus, n, unit, ok: high enough, changed: not saved yet, saved: just now,
// open: the unit list, units } for how often to check,
// on = { units(open, cx), unit(unit, cx), save(cx), tab(tab, cx), show(id, cx), follow(id, cx), board(id, cx), set(patch, cx), test(kind), ask(link | null, cx), go(cx), close() }
export function usageSettings(t, st, on) {
  const btn = (...args) => button(t, ...args);
  const head = (title) => dialogHead(t, title, on);
  const small = (text, color = t.muted) => div().w_full().text_size(11).text_color(color).child(text);
  const page = dialogPage;

  if (st.ask) {
    const l = st.ask, off = l.state === "on";
    return page().child(head(`${off ? "Disconnect" : "Connect"} ${l.name === "This computer" ? "this computer" : l.name}?`))
      .child(v_flex().w_full().flex_1().min_h(0).gap(8)
        .child(small(off
          ? "Puts your Claude Code statusline back the way it was, and deletes the office's script and saved numbers there."
          : "Claude Code tells its statusline how much of your plan is used. This points that one setting at a small script that saves the numbers for the office. Nothing is sent anywhere."))
        .child(small(`File: ${l.path}`, t.foreground))
        .child(small("The file as it was is kept beside it, ending in .before-herdr-office."))
        .when(!off, (e) => e.child(small(l.own ? `Your own statusline keeps working: ${l.own}` : "You have no statusline now, and none will show.")))
        .when(Boolean(st.problem), (e) => e.child(small(st.problem, t.blocked))))
      .child(h_flex().w_full().flex_none().gap(8).justify_end()
        .child(btn("us-cancel", "Cancel", (cx) => on.ask(null, cx), { w: 70, off: st.busy }))
        .child(btn("us-go", st.busy ? "Working…" : off ? "Disconnect" : "Connect", (cx) => on.go(cx), { w: 86, main: true, off: st.busy })));
  }

  const row = (key, title, what, kind) => {
    const at = st[key], active = st[`${key}On`], { used, left } = st.limits[key];
    const step = (by) => (cx) => on.set({ [key]: Math.max(10, Math.min(100, at + by)) }, cx);
    return v_flex().w_full().gap(5)
      .child(h_flex().w_full().items_center()
        .child(div().flex_1().text_size(12).text_color(t.foreground).child(title))
        .child(div().flex_none().text_size(11).text_color(t.muted).child(used == null ? "no numbers yet" : [`${Math.round(used)}% used`, left && `resets in ${left}`].filter(Boolean).join(" · "))))
      .child(div().w_full().h(6).rounded(3).bg(t.surface).overflow_hidden()
        .child(div().h(6).rounded(3).bg(used != null && active && used >= at ? t.blocked : t.accent).w(392 * Math.min(100, used ?? 0) / 100)))
      .child(h_flex().w_full().gap(6).items_center()
        .child(toggle(t, `al-${key}`, active, (cx) => on.set({ [`${key}On`]: !active }, cx)))
        .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(active ? t.muted : t.dim).child(what))
        .child(btn(`al-${key}-down`, "−", step(-5)))
        .child(div().flex_none().w(36).text_size(12).text_center().text_color(active ? t.foreground : t.dim).child(`${at}%`))
        .child(btn(`al-${key}-up`, "+", step(5)))
        .child(btn(`al-${key}-test`, "Test", () => on.test(kind), { w: 38 })));
  };
  const { shown } = st, mine = shown.id === st.followed;
  const line = () => div().w_full().h(1).flex_none().bg(t.border);
  const spot = (color) => div().flex_none().w(7).h(7).rounded_full().bg(color);
  const place = (color, name, what) => h_flex().w_full().h(22).gap(6).items_center().child(spot(color))
    .child(div().flex_none().text_size(12).text_color(t.foreground).child(name))
    .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.muted).child(what));
  // How often to check: a number, and seconds or minutes from a list.
  const often = () => {
    const { field, focus, unit, ok, changed, open, units } = st.every;
    const trigger = h_flex().id("every-unit").w(86).h(24).px(8).rounded(4).items_center().cursor_pointer().bg(t.surface).border(1).border_color(open ? t.accent : t.border)
      .text_size(12).text_color(t.foreground).hover((s) => s.bg(t.hover)).child(div().flex_1().child(units[unit].name)).child(div().flex_none().text_size(9).text_color(t.muted).child("▼"));
    const list = () => v_flex().w(86).mt(2).p(3).gap(1).rounded(5).bg(t.popover ?? t.surface).border(1).border_color(t.border).shadow_md()
      .children(Object.entries(units).map(([id, { name }]) => h_flex().id(`every-${id}`).w_full().h(22).px(5).rounded(3).items_center().cursor_pointer()
        .text_size(12).text_color(t.foreground).when(id === unit, (e) => e.bg(t.selected)).hover((s) => s.bg(t.hover)).child(name).on_click((_e, cx) => on.unit(id, cx))));
    return h_flex().w_full().h(24).flex_none().gap(6).items_center()
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child("Check for new numbers every"))
      .child(Input.new(field).flex_none().w(52).h(24).px(8).rounded(4).items_center().bg(t.surface).border(1).border_color(focus ? t.accent : t.border).text_size(12).text_color(t.foreground))
      .child(Popover.new("every-units").open(open).on_open_change((o, cx) => on.units(o, cx)).anchor("top_left").trigger(trigger).when(open, (e) => e.content(list())))
      .child(btn("every-save", "Save", (cx) => on.save(cx), { w: 48, main: ok && changed, off: !ok || !changed }));
  };
  const oftenNote = () => {
    const { n, unit, ok, changed, saved, units } = st.every, words = (n) => `${n} ${n === 1 ? units[unit].name.slice(0, -1) : units[unit].name}`;
    const [text, color] = !ok ? [`At least ${words(units[unit].min)}.`, t.blocked] : changed ? ["Not saved yet.", t.foreground] : saved ? [`Saved. Checking every ${words(n)}.`, good]
      : ["New numbers come with each Claude reply (Pro and Max plans).", t.muted];
    return div().text_size(10).text_color(color).child(text);
  };
  const good = t.ansi2 ?? t.accent;
  const body = page().child(head("Office settings")).child(tabs(t, "usage", on))
    .child(h_flex().w_full().flex_none().gap(4).items_center()
      .child(div().flex_1().min_w(0).truncate().text_size(12).text_color(t.foreground).child("Board on the wall"))
      .children([...st.providers, { id: "all", name: "All" }].map((p) =>
        btn(`board-${p.id}`, p.name, (cx) => on.board(p.id, cx), { w: p.name.length * 6 + 16, main: p.id === st.board }))))
    .child(line())
    .child(h_flex().w_full().flex_none().gap(4).children(st.providers.map((p) =>
      btn(`ai-${p.id}`, p.name, (cx) => on.show(p.id, cx), { w: p.name.length * 6 + 12, main: p.id === shown.id }))));

  return body
    .when(mine, (e) => e.child(row("five", "5-hour limit", "Earthquake from", "quake")).child(row("week", "Weekly limit", "End of the world from", "doom")))
    .when(!mine, (e) => e.child(h_flex().w_full().gap(12).items_center()
      .child(div().flex_1().min_w(0).text_size(12).text_color(t.foreground).child(`Use ${shown.name} for the alerts`))
      .child(btn("ai-follow", "Use", (cx) => on.follow(shown.id, cx), { w: 60, main: true }))))
    .child(line())
    .when(shown.id === "claude", (e) => e
      .child(v_flex().w_full().gap(4).children(st.links.map((l, i) => place(l.state === "on" ? good : l.state === "error" ? t.blocked : t.dim, l.name, l.state === "on" ? "connected" : l.state === "error" ? l.error : "not connected")
        .when(l.state !== "error", (e) => e.child(btn(`us-link-${i}`, l.state === "on" ? "Disconnect" : "Connect", (cx) => on.ask(l, cx), { w: 76, main: l.state === "off" }))))))
      .child(often())
      .child(oftenNote()))
    .when(shown.id === "codex", (e) => e
      .when(st.reads, (e) => e.child(v_flex().w_full().gap(4).children(st.seen.map((l) => place(l.found ? good : l.error ? t.blocked : t.dim, l.name, l.found ? "Codex found" : l.error || "no Codex here")))))
      .child(small("Reads the limits Codex CLI saves in its own session files. Changes nothing there, and sends nothing anywhere. Needs a ChatGPT plan; new numbers come within a minute of a reply.")));
}
