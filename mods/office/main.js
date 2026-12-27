// Office: an animated office where every agent is a worker with a desk.
//
// One mod, six roles (by props), all sharing the simulation in sim.js:
//   {bar:true}   the Simple | Basic | Animation switch and the full-screen button (sidebar top)
//   (none)       the sidebar office
//   {full:true}  the full-screen office (a large window overlay)
//   {card:addr}  an agent's window: what you can have its worker do (person: true = opened on its extra person)
//   {opacity:true} the opacity slider (the bar's button)
//   {settings:"office"|"usage"} the settings dialog, opened on that tab (the gear, or the board on the wall)
//
// Three styles draw it: Basic (the simple flat office: geometry-basic.js, art-basic.js), V1
// ("animation", pixel art: geometry.js, art.js) and V2 ("lamp", lamplight: geometry-lamp.js, art-lamp.js). Anything
// added to one belongs in the others too. play.js draws the play corner for all of them.
//
// Views never run the simulation; they draw its timelines at Date.now() and wake at the
// next corner or segment end. Motion is native: left/top/opacity transitions per leg,
// loops for limbs, frames for bubbles.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, SliderState } from "gpui-base";
import {
  agents, terminals, spaces, focused, run, theme, settings, setAgentOrder, checking, props, layout, panes,
  openOverlay, closeOverlay, machines, shared, setShared, nextCommand, window as appWindow,
} from "herdr";
import { DOOR_MS, endRuns, walkOn, retime,
  Sim, changed, bump, sync, current, deskStage, canAct, inGame, canOpen, cannot, opponents, action, lift, drop, active, agentName, realName,
  clockText, deskIndex, FADE_MS, ALERTS, leadCount, toggleDebugWalk, toggleCrazyTest, testDisaster,
} from "./sim.js";
import { geometry, pos, pathPoints, sampleWay, sampleRoute, crossings, nearestWalkable, corridors, clamp } from "./geometry.js";
import { geometry as basicGeometry } from "./geometry-basic.js";
import { geometry as lampGeometry } from "./geometry-lamp.js";
import * as pixelArt from "./art.js";
import * as basicArt from "./art-basic.js";
import * as lampArt from "./art-lamp.js";
import { playProps } from "./play.js";
import * as ui from "./ui.js";
import * as usage from "./usage/usage.js";
import * as updates from "./updates.js";
import * as opacity from "./opacity.js";
import * as modpacks from "./modpacks.js";
import { pack, loadPacks, foundPacks, packsChanged, packOn, works } from "./pack.js";

await loadPacks(modpacks.known(), modpacks.off()); // names, people and views of a pack, when there is one

const DESK_GLIDE = 450;
const CUT_MS = 460; // the fade to a new scale or style
// What the play corner breaks are called on name plates.
const PLAYING = { feed: "fish tank", pet: "cat", waterplant: "plant" };

// In the order the "switch style" command goes through them.
const STYLES = new Map([
  ["basic", { art: basicArt, geometry: basicGeometry }],
  ["animation", { art: pixelArt, geometry }],
  ["lamp", { art: lampArt, geometry: lampGeometry }],
]);
const styleNow = () => (STYLES.has(shared("office.style")) ? shared("office.style") : "animation");
const artNow = () => STYLES.get(styleNow()).art;
const castNow = () => (pack.casts.some(([id]) => id === shared("office.cast")) ? shared("office.cast") : "default");
const nextCast = () => pack.casts[(pack.casts.findIndex(([id]) => id === castNow()) + 1) % pack.casts.length][0];
const lookFor = (art, t, addr) => pack.castLook(addr) ?? art.lookOf(t, addr);
const lookOfWorker = (art, t, w) => (w.of && pack.people.look(w)) || lookFor(art, t, w.of ?? w.addr);
// Their name, and with a cast on also which agent it is.
const fullName = (a) => (a && pack.castName(a.address) ? `${pack.castTitle(a.address)} (${realName(a)})` : agentName(a));
// An agent's extra person (see sim.js), and what anyone in the office is called.
const personOf = (addr) => [...Sim.workers.values()].find((w) => w.of === addr) ?? null;
const nameOf = (key) => { const w = Sim.workers.get(key), a = Sim.agents.get(key); return w?.of ? pack.people.name(w) : a ? `${Sim.leads.has(key) ? "★ " : ""}${agentName(a)}` : key; };

// What the office views show: "office", or one of the pack's places.
let view = "office";
const RAIL = 150; // a sidebar office narrower than this is only a row of dots
const places = () => (pack.grounds?.on() ? pack.grounds.places : []);
const viewNow = () => (places().some(([id]) => id === view) ? view : "office");
function lookAt(id) { view = id; bump(); }
const nextStyle = () => { const ids = [...STYLES.keys()]; return ids[(ids.indexOf(styleNow()) + 1) % ids.length]; };

// What the Lamp layout needs of each desk: its project (the space), and whether it is a small one
// (no work, and its worker isn't at it or on the way back to it). A desk keeps what it had while its worker packs up.
const deskInfo = new Map();
function atOwnDesk(addr) {
  const w = Sim.workers.get(addr), s = w && current(w, Date.now()), p = s?.kind === "move" ? s.to : s?.place;
  return p?.k === "seat" && p.a === addr;
}
function desksNow() {
  for (const addr of deskInfo.keys()) if (!Sim.order.includes(addr)) deskInfo.delete(addr);
  return Sim.order.map((addr) => {
    const a = Sim.agents.get(addr);
    if (a) deskInfo.set(addr, { project: a.project ?? "", small: !active(a.status) && !Sim.leads.has(addr) && !atOwnDesk(addr) });
    return deskInfo.get(addr) ?? { project: "", small: false };
  });
}
const sceneFor = (style, W, H) => STYLES.get(style).geometry(W, H, Sim.order.length, deskIndex, leadCount(), desksNow());

function findNode(node, id) {
  if (!node) return null;
  if (node.id === id) return node;
  for (const c of node.children ?? []) {
    const f = findNode(c, id);
    if (f) return f;
  }
  return null;
}

// ---- sidebar mode (Simple = stock agents list; the others = the office, in that style) ----

function sidebarMode() {
  const office = findNode(layout(), "office");
  return office && !office.hidden ? styleNow() : "simple";
}

function applyMode(mode) {
  const L = layout();
  if (!findNode(L, "office") || !findNode(L, "agents")) return;
  if (mode !== "simple") {
    if (mode !== styleNow()) setShared("office.style", mode);
    run("layout.hide", { id: "agents" });
    run("layout.show", { id: "office" });
  } else {
    run("layout.hide", { id: "office" });
    run("layout.show", { id: "agents" });
  }
}

// Full screen is the office as its own tab, beside the terminals. Its pane says it's open,
// which also holds across restarts (mod panes are saved with their tab).
const fullPane = () => panes().find((p) => p.mod === "office");
const fullOpen = () => Boolean(fullPane());

let cameFrom = null; // the tab that was open before it
function openFull() {
  const p = fullPane();
  if (p) { run("tab.select", { id: p.tab }); return; }
  cameFrom = focused()?.tab;
  afterFull = null;
  applyMode("simple");
  run("tab.new", { name: "Office", mod: "office", props: { full: true } });
  bump();
}

let afterFull = null; // what the sidebar shows once full screen is closed (null: the office)
function closeFull() {
  const p = fullPane();
  if (!p) return;
  // Back to the tab it was opened from, not whichever is next to it.
  if (focused()?.tab === p.tab && panes().some((x) => x.tab === cameFrom)) run("tab.select", { id: cameFrom });
  run("pane.close", { pane: p.pane });
}
const toggleFull = () => (fullOpen() ? closeFull() : openFull());
// Picking a mode: in full screen that changes its style, and Simple closes it.
function pickMode(mode) {
  if (!fullOpen()) applyMode(mode);
  else if (mode === "simple") { afterFull = "simple"; closeFull(); }
  else setShared("office.style", mode);
}

// Everything sync needs from the app: everyone in the office, the Stay option, AI usage.
const alertPrefs = () => ({ ...ALERTS, ...(shared("office.alerts") ?? {}) });

// Agents, plus the helper agents they started (terminals with a parent that report a status;
// a plain program an agent runs isn't a helper).
// An extra tab on a session that lives in another space (see showWork) is only a second view of
// it, not another agent. Its command says which session it shows.
const HISTORY = "400"; // lines of history it starts with
const VIEW = new RegExp(`\\bhc\\W+attach\\W+((?:[\\w.-]+/)?t\\w+)\\W+--history\\W+${HISTORY}\\b`);
const machineOf = (addr) => (addr.includes("/") ? addr.split("/")[0] : null);
function viewOf(x) {
  const to = VIEW.exec((x?.argv ?? []).join(" "))?.[1];
  return !to ? null : machineOf(x.address) && !machineOf(to) ? `${machineOf(x.address)}/${to}` : to;
}
const viewsOf = (addr) => new Set(terminals().filter((x) => viewOf(x) === addr).map((x) => x.address));

const STATUSES = ["working", "blocked", "done", "idle"];
function everyone() {
  const views = new Set(terminals().filter(viewOf).map((x) => x.address));
  const list = agents().filter((a) => !views.has(a.address));
  const known = new Map(list.map((a) => [a.address, a]));
  const kids = terminals().filter((x) => x.parent && !views.has(x.address) && x.state === "live" && (known.has(x.address) || STATUSES.includes(x.status)));
  const ids = new Set([...known.keys(), ...kids.map((x) => x.address)]);
  const helpers = new Map(kids.filter((x) => ids.has(x.parent)).map((x) => [x.address, x]));
  // Names the person gave: the pane's, else the space's and the tab's. Two agents that would be
  // called the same also get their tab's number.
  const places = new Map(spaces().flatMap((s) => s.tabs.map((tab) => [tab.id, [s.named && s.name, tab.named && tab.name].filter(Boolean).join(" · ")])));
  const given = (a) => a.pane_name || helpers.get(a.address)?.name || places.get(a.tab) || "";
  const count = new Map();
  for (const a of list) count.set(given(a), (count.get(given(a)) ?? 0) + 1);
  const label = (a) => (given(a) && count.get(given(a)) > 1 && !a.pane_name ? `${given(a)} · ${a.tab_name}` : given(a));
  const out = list.map((a) => { const h = helpers.get(a.address); return { ...a, label: label(a), project: a.space_name ?? "", ...(h ? { parent: h.parent, turn: h.turn } : {}) }; });
  for (const [address, x] of helpers) {
    if (!known.has(address)) out.push({ address, parent: x.parent, turn: x.turn, status: x.status, label: x.name ?? x.program?.name ?? address, program: x.program, title: "" });
  }
  // A helper without a tab of its own belongs to the project of whoever started it.
  const by = new Map(out.map((a) => [a.address, a]));
  for (const a of out) for (let up = a, n = 0; up && a.project == null && n < 8; n++) { up = by.get(up.parent); a.project = up?.project; }
  return out;
}
// Before a modpack is switched off: the same as going back to the plain people.
function emptyPacks() {
  const roles = pack.toSave();
  if (roles) setShared("office.roles", roles);
  pack.syncCast("default", [], null);
  pack.people?.sync(Date.now(), false);
}
export function syncNow(now = Date.now()) {
  if (packsChanged(modpacks.off())) loadPacks(null, modpacks.off(), emptyPacks).then(() => { syncNow(); bump(); });
  Sim.lounge = styleNow() === "lamp";
  const all = everyone();
  pack.syncCast(castNow(), all, shared("office.roles"));
  return sync(all, now, { presence: shared("office.presence") === "session" ? "session" : "working", usage: usage.percentages(now), alerts: alertPrefs() });
}

function openSettings(tab = "office") {
  const links = usage.state().links.filter((l) => l.state !== "none").length;
  openOverlay({ mod: "office", kind: "dialog", width: 420, height: Math.max(548, 424 + 26 * links), props: { settings: tab } });
}

// Just under the button: `at` is where it was clicked.
const POPUP = { w: 200, h: 68 };
function openOpacity(at) {
  const zoom = Number(settings()?.zoom) || 1;
  openOverlay({ mod: "office", kind: "popup", width: POPUP.w, height: POPUP.h, props: { opacity: true },
    ...(at ? { at: { x: Math.max(8, at.x - (POPUP.w * zoom) / 2), y: at.y + 16 * zoom } } : {}) });
}

// Whether an agent's terminal is already showing in the main area.
function onScreen(addr) {
  const tab = focused()?.tab;
  const shown = panes().filter((p) => p.tab === tab);
  const views = viewsOf(addr);
  const p = shown.find((x) => x.terminal === addr || views.has(x.terminal));
  return Boolean(p && (p.zoomed || !shown.some((x) => x.zoomed)));
}

// An agent's session, as a tab beside the ones on screen. The shown space stays: a session of another
// space gets an extra tab here that shows it live (closing that tab leaves the session alone).
function showWork(addr) {
  const here = onScreen(addr);
  const space = spaces().find((s) => s.id === focused()?.space);
  const tabs = new Set((space?.tabs ?? []).map((x) => x.id));
  const own = panes().find((p) => p.terminal === addr);
  const views = viewsOf(addr);
  const seen = own && (!space || tabs.has(own.tab)) ? own : panes().find((p) => tabs.has(p.tab) && views.has(p.terminal));
  const machine = machineOf(addr), at = space?.machine ?? null;
  if (seen) {
    if (!here) run("tab.select", { id: seen.tab });
    run("pane.focus", { pane: seen.pane });
  } else if (space && !own && machine === at) run("terminal.keep", { terminal: addr }); // a helper: gets its own tab here
  else if (space && (machine === at || at == null)) {
    const name = realName(Sim.agents.get(addr));
    run("tab.new", { name, space: space.id, argv: ["hc", "attach", at == null ? addr : addr.slice(machine.length + 1), "--history", HISTORY] });
  } else if (own) run("agent.focus", { terminal: addr }); // this space's machine can't reach it: go there
  else run("terminal.peek", { terminal: addr });
  if (here) { Sim.flash = { addr, until: Date.now() + 2500 }; bump(); }
}

// The session of an extra tab has ended: close the tab too.
const ended = new Map();
function tidyViews(now) {
  const all = terminals(), ready = new Set(machines().filter((m) => m.layout === "ready").map((m) => m.name));
  for (const x of all) {
    const to = x.state === "live" ? viewOf(x) : null;
    if (!to) continue;
    const pane = panes().find((p) => p.terminal === x.address);
    if (!pane || !ready.has(machineOf(to)) || all.some((y) => y.address === to && y.state === "live")) { ended.delete(x.address); continue; }
    if (!ended.has(x.address)) ended.set(x.address, now);
    else if (now - ended.get(x.address) > 2500) { ended.delete(x.address); run("pane.close", { pane: pane.pane }); }
  }
}

// There is one agent window: opening another agent replaces it. It has no `key`, because Herdr
// opens a named window where the last one was. spot = { x: their middle, y: just above them, and when
// known: below: just under them, side: how far to stay beside them, minX, maxX, maxY: the view's edges }.
const CARD = { w: 350, h: 240, more: 66 }; // more: with an extra person
function cardPlace(spot, w, h) {
  const { minX = 8, maxX = Infinity, maxY = Infinity } = spot;
  const across = (x) => Math.max(minX, Math.min(x, maxX - w - 8));
  if (spot.y - h >= 8) return { x: across(spot.x - w / 2), y: spot.y - h };
  if (spot.below == null) return { x: across(spot.x - w / 2), y: 8 };
  if (spot.below + h <= maxY) return { x: across(spot.x - w / 2), y: spot.below };
  // No room above or below: beside them.
  const right = spot.x + spot.side;
  return { x: right + w + 8 <= maxX ? right : Math.max(8, spot.x - spot.side - w), y: Math.max(8, Math.min(spot.y, maxY - h - 8)) };
}
function closeCards() {
  for (const id of Sim.cards.values()) closeOverlay(id);
  Sim.cards.clear();
}
function openCard(addr, spot, tab, person = false) {
  closeCards();
  const zoom = Number(settings()?.zoom) || 1, h = CARD.h + (pack.people?.about(addr) ? CARD.more : 0);
  const id = openOverlay({
    mod: "office", kind: "window", width: CARD.w, height: h, props: { card: addr, tab, person },
    ...(spot ? { at: cardPlace(spot, CARD.w * zoom, h * zoom) } : {}),
  });
  Sim.cards.set(addr, id);
}

// What a worker is up to, in words.
function activityOf(addr, now) {
  const a = Sim.agents.get(addr), w = Sim.workers.get(addr), s = w && current(w, now);
  return !w ? (a ? "not at work" : "gone")
    : w.of && (s?.mode === "training" || s?.mode === "working") ? pack.people.info(w, now).doing
    : s?.mode === "held" ? "in the air"
    : s?.mode === "crazy" ? "freaking out"
    : s?.mode === "meeting" ? "in a team meeting"
    : s?.mode === "instruct" ? (s.doing ?? "instructing the team")
    : s?.mode === "promoted" ? "changing rooms"
    : s?.mode === "break" ? (s.doing ?? { water: "getting water", coffee: "getting coffee", lunch: "at lunch", read: "reading", outside: "outside", "ping-pong": "playing ping-pong", arcade: "off to the arcade", feed: "feeding the fish", pet: "off to see the cat", waterplant: "watering the plant" }[s.activity] ?? "on a break")
    : s?.mode === "lounge" ? "in the break room"
    : s?.mode === "arriving" ? "clocking in"
    : s?.mode === "leaving" ? "clocking out"
    : s?.mode === "returning" ? (w.of ? "on her way back" : "heading to desk")
    : "at desk";
}

const POINT_MS = 1150, POINTS = ["0 : 0", "1 : 0", "1 : 1", "2 : 1", "3 : 1", "3 : 2", "4 : 2", "4 : 3", "4 : 4", "5 : 4", "6 : 4"]; // ping-pong

export default class Office extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.role = p.bar ? "bar" : p.settings ? "settings" : p.opacity ? "opacity" : p.card ? "card" : p.full ? "full" : "office";
    this.size = checking() ? { width: 320, height: 460 } : null;
    this.tab = p.settings;
    this.person = Boolean(p.person); // an agent's window: showing its extra person
    this.mounted = new Set(); // workers already drawn once in this view
    this.seen = -1;
    this.nextWake = Infinity;
    this.pointer = null;
    this.press = null;
    this.drag = null;
    this.minute = clockText();
    if (checking()) return;
    if (this.role === "bar") {
      this.wasFull = fullOpen();
      cx.spawn(async () => foundPacks(await modpacks.installed())); // one that no list knows
    }
    // Still open after the mod was updated: known again, so the next one replaces it.
    if (this.role === "card" && p.overlay && !Sim.cards.has(p.card)) Sim.cards.set(p.card, p.overlay);
    if (this.role === "settings" || this.role === "opacity") this.makeSlider();
    if (this.role === "settings") {
      cx.spawn(async (cx) => { this.update ??= await updates.installed(); cx.notify(); });
      // The modpacks' files; again while their tab is open or one is being worked on.
      cx.spawn(async (cx) => {
        for (;;) {
          if (!this.packs || this.tab === "modpacks" || modpacks.job()) {
            const was = JSON.stringify([this.packs, this.packJob]);
            this.packs = await modpacks.look();
            foundPacks(this.packs.filter((p) => p.version != null).map((p) => p.id));
            this.packJob = modpacks.job();
            if (JSON.stringify([this.packs, this.packJob]) !== was) cx.notify();
          }
          await cx.sleep(1000);
        }
      });
      // How often to check the usage: only digits stay, and nothing counts before Save.
      this.unit = usage.every().unit;
      const field = (this.every = InputState.new({ value: String(usage.every().n) }));
      field.on("change", (_e, cx) => {
        const typed = field.value(), ok = usage.digits(typed, this.unit);
        if (ok !== typed) field.set_value(ok);
        this.everySaved = false;
        cx.notify();
      });
      field.on("focus", (_e, cx) => { this.everyFocus = true; cx.notify(); });
      field.on("blur", (_e, cx) => { this.everyFocus = false; cx.notify(); });
      field.on("submit", (_e, cx) => this.saveEvery(cx));
    }

    // Wake on any change to the simulation, at this view's next corner, or once a second.
    cx.spawn(async (cx) => {
      for (;;) {
        const wait = clamp(this.nextWake - Date.now(), 8, p.tab ? 150 : 1000);
        let kick;
        const kicked = new Promise((r) => { kick = r; });
        this.kick = kick;
        await Promise.race([changed(), cx.sleep(wait), kicked]);
        this.kick = null;
        // Opened in full screen: it goes when another tab comes up.
        if (p.card && p.tab && focused()?.tab !== p.tab) { closeOverlay(p.overlay); return; }
        const now = Date.now();
        // Keep the simulation current even when nothing redraws (sync also advances), so
        // "last synced" stays fresh and a newly working agent walks in rather than appearing.
        syncNow(now);
        const minute = clockText(now);
        if (Sim.ver !== this.seen || now >= this.nextWake - 4 || minute !== this.minute) {
          this.minute = minute;
          // A hidden copy may never render to set these again: don't spin on a stale wake.
          this.nextWake = Infinity;
          this.seen = Sim.ver;
          cx.notify();
        }
        if (this.role === "bar") {
          this.keepModesApart();
          opacity.follow();
          tidyViews(now);
          const roles = pack.toSave();
          if (roles) setShared("office.roles", roles);
        }
      }
    });

    // The bar is always there: it collects the usage numbers, and looks at the connections now and then.
    if (this.role === "bar") {
      cx.spawn(async (cx) => {
        // Claude's numbers as often as the person chose; connections and Codex once a minute at most.
        const last = { claude: 0, links: 0, codex: 0 }, due = (k, ms) => Date.now() - last[k] >= ms - 50 && Boolean(last[k] = Date.now());
        for (;;) {
          if (appWindow()?.visible !== false) {
            if (due("claude", usage.everyMs())) await usage.read({ links: due("links", 60000) }).catch((e) => console.log("office usage:", String(e)));
            if (due("codex", 60000)) await usage.readCodex().catch((e) => console.log("office codex:", String(e)));
          }
          await cx.sleep(1000); // short, so that a new choice counts at once
        }
      });
      cx.spawn(async (cx) => {
        for (;;) {
          const c = String(await nextCommand()).replace(/^office\./, "");
          if (c === "toggle") { if (!fullOpen()) applyMode(sidebarMode() === "simple" ? styleNow() : "simple"); }
          else if (c === "style") setShared("office.style", nextStyle());
          else if (c === "cast") setShared("office.cast", nextCast());
          else if (c === "full") toggleFull();
          else if (c === "stay") setShared("office.presence", shared("office.presence") === "session" ? "working" : "session");
          else if (c === "debugWalk") toggleDebugWalk();
          else if (c === "crazyTest") toggleCrazyTest();
          else if (c === "quakeTest") testDisaster("quake");
          else if (c === "doomTest") testDisaster("doom");
          else if (c === "settings") openSettings();
          else if (c === "alerts") openSettings("usage");
          cx.notify();
        }
      });
    }
  }

  // Dragging shows the number; letting go changes the window.
  makeSlider() {
    this.slider = SliderState.new({ min: 0, max: 100, step: 5, value: opacity.percent() });
    this.slider.on("change", (_v, cx) => cx.notify());
    this.slider.on("release", (v, cx) => {
      this.opacityError = null;
      cx.spawn(async (cx) => {
        await opacity.setPercent(v).catch((e) => { this.opacityError = String(e?.message ?? e); });
        cx.notify();
      });
    });
  }

  opacityInfo() {
    return { slider: this.slider, percent: this.slider?.value() ?? 100, no: this.opacityError ?? (opacity.possible() ? null : "Only in your own layouts, like Office") };
  }

  async close(_cx) {
    if (this.drag) this.letGo(); // closed mid-drag: put the worker down
    if (this.role === "full") {
      // Closing the full-screen tab: back to the sidebar office, or the list when that was picked.
      applyMode(afterFull ?? styleNow());
      bump();
    }
    if (this.role === "card") {
      const addr = props()?.card;
      if (addr && Sim.cards.get(addr) === props()?.overlay) Sim.cards.delete(addr);
    }
  }

  closeCard() {
    const addr = props()?.card;
    const id = props()?.overlay ?? Sim.cards.get(addr);
    this.closing = true;
    if (id) closeOverlay(id);
    Sim.cards.delete(addr);
  }

  // Never both lists in the sidebar, never neither.
  keepModesApart() {
    const L = layout();
    const office = findNode(L, "office"), list = findNode(L, "agents");
    if (!office || !list) return;
    const full = fullOpen();
    // The full-screen tab just went away: back to Animation.
    if (this.wasFull && !full) {
      this.wasFull = false;
      applyMode(afterFull ?? styleNow());
      return;
    }
    this.wasFull = full;
    // A switch is two steps (hide one, show the other): only correct a mismatch that is
    // still there on the next check, so we never "fix" the moment in between.
    const wrong = (full && !office.hidden) || Boolean(office.hidden) === Boolean(list.hidden);
    if (wrong && this.wrongSeen) applyMode("simple");
    this.wrongSeen = wrong;
  }

  wakeAt(t) {
    if (t < this.nextWake) {
      this.nextWake = t;
      this.kick?.();
    }
  }

  render(cx) {
    const now = Date.now();
    if (!checking()) syncNow(now);
    this.seen = Sim.ver;
    this.nextWake = Infinity;
    const raw = theme(), t = opacity.solid(raw);
    if (this.role === "bar") return this.renderBar({ ...t, chrome: raw.chrome }, now);
    if (this.role === "opacity") return ui.opacityPopup(t, this.opacityInfo());
    if (this.role === "card") return this.renderCard(t, now);
    if (this.role === "settings") return this.tab === "usage" ? this.renderUsage(t, now) : this.tab === "modpacks" ? this.renderModpacks(t) : this.renderSettings(t);
    const office = this.renderOffice(cx, t, now);
    // Office, Track or Beach: in the bar on top, or in a strip of its own above the sidebar office. Never on the scene.
    const full = this.role === "full", where = places().length ? ui.placeSwitch(t, { places: places(), at: viewNow(), count: this.countAt(now) }, { place: lookAt }) : null;
    if (!full && (!where || !this.size || this.size.width < RAIL)) return office;
    if (!full) return v_flex().size_full().child(ui.placeBar({ ...t, chrome: raw.chrome }, where)).child(div().w_full().flex_1().min_h(0).child(office));
    return v_flex().size_full()
      .child(ui.fullBar({ ...t, chrome: raw.chrome }, { mode: styleNow(), where }, { mode: (m, cx) => { pickMode(m); cx.notify(); }, close: () => closeFull() }))
      .child(div().w_full().flex_1().min_h(0).child(office));
  }

  // ---- the settings dialog ----

  settingsActions() {
    return {
      tab: (tab, cx) => { this.tab = tab; cx.notify(); },
      test: (kind) => testDisaster(kind),
      close: () => closeOverlay(props()?.overlay),
    };
  }

  renderSettings(t) {
    const full = fullOpen();
    return ui.officeSettings(t, { mode: full ? styleNow() : sidebarMode(), full, presence: Sim.presence, cast: castNow(), casts: pack.casts, fast: Sim.crazyScale !== 1, floor: Sim.debugWalk, opacity: this.opacityInfo(), update: this.update, checking: this.checkingUpdate }, {
      ...this.settingsActions(),
      mode: (m, cx) => { pickMode(m); cx.notify(); },
      presence: (p, cx) => { setShared("office.presence", p); syncNow(); cx.notify(); },
      cast: (id, cx) => { setShared("office.cast", id); syncNow(); bump(); cx.notify(); },
      full: () => { closeOverlay(props()?.overlay); toggleFull(); },
      fast: (cx) => { toggleCrazyTest(); cx.notify(); },
      floor: (cx) => { toggleDebugWalk(); cx.notify(); },
      check: (cx) => {
        this.checkingUpdate = true;
        cx.notify();
        cx.spawn(async (cx) => {
          const here = await updates.installed();
          const late = cx.sleep(15000).then(() => ({ ...here, state: "error", error: "GitHub took too long to answer" }));
          this.update = await Promise.race([updates.check(here), late]);
          this.checkingUpdate = false;
          bump();
          cx.notify();
        });
      },
    });
  }

  renderModpacks(t) {
    const job = modpacks.job(), list = this.packs ?? [], at = modpacks.reloadedAt();
    const again = async (cx) => { this.packs = await modpacks.look(); bump(); cx.notify(); }; // bump: a notify alone may wait for the next redraw
    return ui.modpackSettings(t, {
      ask: this.packAsk ?? null,
      reload: { busy: Boolean(this.packLooking), error: this.packError ?? null, at: at && (new Date(at).toDateString() === new Date().toDateString() ? clockText(at) : new Date(at).toLocaleDateString()) },
      list: list.map((p) => ({ ...p, on: p.version != null && packOn() === p.id, works: works(p.id), used: castNow() !== "default",
        doing: job?.id === p.id ? job.doing : null, busy: Boolean(job), problem: modpacks.problem(p.id) })),
    }, {
      ...this.settingsActions(),
      ask: (p, cx) => { this.packAsk = p; cx.notify(); },
      on: (p, on, cx) => { modpacks.setOn(p.id, on, list.filter((q) => q.version != null).map((q) => q.id)); syncNow(); bump(); cx.notify(); },
      start: (p, doing, cx) => {
        this.packAsk = null;
        cx.notify();
        cx.spawn(async (cx) => { await modpacks.start(p, doing); await again(cx); });
      },
      reload: (cx) => {
        this.packLooking = true;
        this.packError = null;
        cx.notify();
        cx.spawn(async (cx) => {
          const late = cx.sleep(15000).then(() => { throw new Error("GitHub took too long to answer"); });
          await Promise.race([modpacks.reload(), late]).catch((e) => { this.packError = String(e?.message ?? e); });
          late.catch(() => {});
          this.packLooking = false;
          await again(cx);
        });
      },
    });
  }

  // After picking an AI: draw the change, then get its numbers right away.
  readNow(cx) {
    syncNow();
    bump();
    cx.notify();
    cx.spawn(async (cx) => { await usage.readCodex().catch(() => {}); syncNow(); bump(); cx.notify(); });
  }

  // What the number field and the unit say: can it be saved, and is it new?
  everyDraft() {
    const n = Number(this.every.value()), unit = this.unit, now = usage.every();
    return { n, unit, ok: n >= usage.UNITS[unit].min, changed: n !== now.n || unit !== now.unit };
  }
  saveEvery(cx) {
    const { n, unit, ok, changed } = this.everyDraft();
    if (!ok || !changed) return;
    usage.setEvery(n, unit);
    this.everySaved = true;
    cx.notify();
  }

  renderUsage(t, now) {
    const set = (patch, cx) => { setShared("office.alerts", { ...alertPrefs(), ...patch }); syncNow(); cx.notify(); };
    const u = usage.current(), followed = usage.followed();
    const limits = Object.fromEntries(["five", "week"].map((k) => [k, { used: Sim.usage[k], left: usage.until(u[k]?.resets, now) }]));
    this.wakeAt(now + 30000); // the time left
    return ui.usageSettings(t, {
      ...alertPrefs(), limits, ask: this.ask, busy: this.busy, problem: this.problem,
      providers: usage.PROVIDERS, followed, shown: usage.PROVIDERS.find((p) => p.id === (this.provider ?? followed)),
      every: { field: this.every, focus: this.everyFocus, ...this.everyDraft(), saved: this.everySaved, open: Boolean(this.unitOpen), units: usage.UNITS },
      board: usage.board(), reads: usage.wanted("codex"), seen: (usage.current("codex").seen ?? []).map((l) => ({ ...l, name: usage.machineName(l.machine) })),
      links: usage.state().links.filter((l) => l.state !== "none").map((l) => ({ ...l, name: usage.machineName(l.machine) })),
    }, {
      ...this.settingsActions(), set,
      units: (open, cx) => { this.unitOpen = open; cx.notify(); },
      unit: (unit, cx) => {
        this.unitOpen = false;
        this.unit = unit;
        this.everySaved = false;
        this.every.set_value(usage.digits(this.every.value(), unit)); // 60 minutes at most
        cx.notify();
      },
      save: (cx) => this.saveEvery(cx),
      show: (id, cx) => { this.provider = id; cx.notify(); },
      follow: (id, cx) => { setShared("office.provider", id); this.readNow(cx); },
      board: (id, cx) => { setShared("office.board", id); this.readNow(cx); },
      ask: (l, cx) => { this.ask = l; this.problem = null; cx.notify(); },
      go: (cx) => {
        const l = this.ask;
        this.busy = true;
        cx.notify();
        cx.spawn(async (cx) => {
          try { await (l.state === "on" ? usage.disconnect : usage.connect)(l.machine); this.ask = null; }
          catch (e) { this.problem = String(e?.message ?? e); }
          await usage.read({ links: true }).catch(() => {});
          this.busy = false;
          cx.notify();
        });
      },
    });
  }

  // ---- the switch bar ----

  renderBar(t, now) {
    for (const w of Sim.workers.values()) {
      const s = current(w, now);
      if (s && Number.isFinite(s.t1) && s.t1 > now) this.wakeAt(s.t1);
    }
    const full = fullOpen();
    return ui.bar(t, { mode: full ? styleNow() : sidebarMode(), full, presence: Sim.presence, narrow: this.barW != null && this.barW < 410, opacity: opacity.percent() }, {
      settings: () => openSettings(),
      opacity: (at) => openOpacity(at),
      size: (size, cx) => { this.barW = size.width / (Number(settings()?.zoom) || 1); cx.notify(); },
      mode: (m, cx) => { pickMode(m); cx.notify(); },
      full: (cx) => { toggleFull(); cx.notify(); },
      presence: (p, cx) => { setShared("office.presence", p); syncNow(); cx.notify(); },
    });
  }

  // Clicking a worker or a desk opens their window. The sidebar office shows their session too; full
  // screen stays where it is, and the window's "Show work" goes there.
  clickAgent(key, click) {
    const spot = this.above(key, click), of = Sim.workers.get(key)?.of, addr = of ?? key;
    if (this.role !== "full" && !of) showWork(addr);
    openCard(addr, spot, this.role === "full" ? focused()?.tab : undefined, Boolean(of));
  }

  // ---- an agent's window ----

  renderCard(t, now) {
    const addr = props()?.card, a = Sim.agents.get(addr);
    // Its extra person, here or not: the window has a page for each of the two.
    const who = a && pack.people?.about(addr), other = who && personOf(addr), hers = Boolean(who && this.person);
    const w = hers ? other : Sim.workers.get(addr), key = hers ? other?.addr : addr;
    const s = w && current(w, now), more = other && pack.people.info(other, now);
    if (s && Number.isFinite(s.t1) && s.t1 > now) this.wakeAt(s.t1);
    this.wakeAt(now + 1000); // who is where changes what is free
    return ui.agentWindow(t, {
      name: hers ? `${who.name} (${realName(a)})` : `${Sim.leads.has(addr) ? "★ " : ""}${!a ? addr : who ? `${agentName(a)} (${realName(a)})` : fullName(a)}`,
      status: a?.status ?? "gone",
      statusColor: a ? t[a.status] ?? t.dim : t.dim,
      activity: hers && !w ? "not here yet" : activityOf(key, now),
      person: !who ? null : { ...who, on: hers, here: Boolean(other), energy: more?.energy ?? 100, trained: more?.trained ?? 0, doing: other ? activityOf(other.addr, now) : active(a.status) ? "on her way to the office" : "comes when there is work", kinds: pack.people.kinds },
      rivals: !this.picking || !key ? null : opponents(key, now).map(({ addr: o, no }) => {
        const b = Sim.agents.get(o), doing = activityOf(o, now);
        return { addr: o, no, name: nameOf(o), color: t[b?.status] ?? t.dim, doing: doing === "at desk" && b && !active(b.status) ? "asleep" : doing };
      }),
      // The characters to choose from, with who has them now.
      role: a && pack.roleOf(addr) ? { id: pack.roleOf(addr), name: who?.name ?? pack.castName(addr) } : null,
      roster: !this.recasting ? null : pack.roster.map((c) => ({ ...c, by: [...Sim.agents.values()].filter((b) => b.address !== addr && pack.roleOf(b.address) === c.id).map(realName).join(", ") })),
      doing: s?.mode === "training" ? more?.kind : s?.mode === "break" ? String(s.activity).replace("-", "") : null,
      atDesk: s?.mode === "working",
      locked: key && inGame(key, now) ? "free after the game" : null,
      cannot: (kind) => (key ? cannot(key, kind, now) : "She isn't in the office yet"),
    }, {
      work: () => { closeCards(); showWork(addr); },
      person: (on, cx) => { this.person = on; this.picking = this.recasting = false; cx.notify(); },
      watch: (cx) => { lookAt((other && pack.people.info(other, Date.now()).place) || places()[0][0]); cx.notify(); },
      action: (kind, cx) => { if (key) action(key, kind, Date.now()); cx.notify(); },
      pick: (on, cx) => { this.picking = on; cx.notify(); },
      recast: (on, cx) => { this.recasting = on; cx.notify(); },
      cast: (id, cx) => { pack.setRole(addr, id); syncNow(); this.recasting = false; bump(); cx.notify(); },
      play: (rival, cx) => { if (key && action(key, "pingpong", Date.now(), rival)) this.picking = false; cx.notify(); },
      close: () => this.closeCard(),
    });
  }

  // ---- the office (sidebar or full screen) ----

  renderOffice(cx, t, now) {
    const zoom = Number(settings()?.zoom) || 1;
    const full = this.role === "full";
    const art = artNow(), C = art.palette(t);
    let root = div().id("office-root").size_full().relative().overflow_hidden().bg(C.floor)
      .on_size_change((size, cx) => {
        this.size = { width: size.width / zoom, height: size.height / zoom };
        cx.notify();
      });
    if (!this.size) return root;

    const order = Sim.order;
    const W = this.size.width, H = this.size.height;
    if (order.length) setAgentOrder(order.filter((a) => Sim.agents.get(a)?.pane));
    if (W < RAIL && !full) {
      this.mounted = new Set(); // the scene is gone: workers start fresh when it returns
      return root.child(this.rail(cx, t, now));
    }

    const style = styleNow(), L = (this.L = sceneFor(style, W, H));
    // Walks are timed, and breaks picked, for the office that is on screen.
    Sim.scene = () => sceneFor(style, W, H);
    Sim.spots = new Set(Object.keys(L.spots));
    // The other style is another drawing altogether: nobody should glide over from the old one.
    if (art !== this.artWas) this.mounted = new Set();
    this.artWas = art;
    if (viewNow() !== "office") return this.renderGrounds(root, t, style, now);
    this.ground = null;
    const overflow = L.sceneH > H + 1;
    this.noteLayout(L, style, now);
    // Wrapping in (or out of) the scroll area re-creates every element: draw them fresh.
    if (overflow !== this.overflowWas) this.mounted = new Set();
    this.overflowWas = overflow;
    this.drawn = new Set();
    const shown = focused()?.agent;
    const minuteEnd = Math.ceil((now + 1) / 60000) * 60000;
    this.wakeAt(minuteEnd);

    // What every worker is doing right now.
    const live = [];
    for (const w of Sim.workers.values()) {
      const s = current(w, now);
      if (!s || s.kind === "gone") continue;
      live.push({ w, s, a: Sim.agents.get(w.of ?? w.addr) });
    }
    const stats = {
      minute: clockText(now),
      doorOpen: live.some(({ s }) => s.kind === "move" && (s.to?.k === "door" || s.from?.k === "door")),
      punching: live.some(({ s }) => s.pose === "punch"),
      outside: live.filter(({ s }) => s.out && s.mode === "break").length,
      drinking: live.some(({ s }) => s.pose === "drink"),
      use: new Set(live.map(({ s }) => s.use).filter(Boolean)), // kitchen appliances in use
      dark: settings()?.dark !== false,
      doors: new Set(), // the open ones, by id
      meeting: live.some(({ s }) => s.pose === "present" && s.bubble === "present"),
    };
    // Doors between rooms open a moment before someone walks through, and close behind them.
    for (const s of live.flatMap(({ w }) => w.segs)) {
      if (s.kind !== "move" || s.out || s.t0 > now + 2000 || s.t1 < now - 400) continue;
      for (const { id, f } of crossings(L, s.from, s.to)) {
        const at = s.t0 + f * (s.t1 - s.t0), open = at - DOOR_MS, shut = at + 380;
        if (now >= open && now < shut) stats.doors.add(id);
        if (now < shut) this.wakeAt(now < open ? open : shut);
      }
    }
    const list = [...Sim.agents.values()];
    const waiting = list.filter((a) => a.status === "blocked").length;
    const atWork = list.filter((a) => active(a.status)).length;
    const onBreak = live.filter(({ w, s }) => !w.of && (s.mode === "break" || s.mode === "crazy")).length;
    const used = Sim.usage, al = alertPrefs();
    // The AIs on the board; only the one the alerts follow has alert marks.
    const ais = usage.onBoard().map(({ id, name }) => {
      const meter = usage.current(id), pct = usage.percentages(now, id), main = id === usage.followed();
      const connected = id === "codex" ? meter.seen.some((l) => l.found) : meter.links.some((l) => l.state === "on");
      const row = (k, label, short) => ({ label, short, used: pct[k], at: al[k], on: main && al[`${k}On`], left: usage.until(meter[k]?.resets, now, true) });
      return {
        name, main, rows: [row("five", "5h", "5h"), row("week", "week", "wk")],
        note: pct.five != null || pct.week != null ? null : connected ? "after the next reply" : id === "codex" ? "no Codex found" : "click to connect",
      };
    });
    const boardTip = ais.length > 1
      ? `AI usage · ${ais.map((a) => `${a.name}: ${a.note ?? a.rows.filter((r) => r.used != null).map((r) => `${r.label} ${Math.round(r.used)}%`).join(", ")}`).join(" · ")}`
      : `${ais[0].name} usage`;
    const usageText = Sim.level === "doom" ? `week ${Math.round(used.week)}%` : Sim.level === "quake" ? `5h ${Math.round(used.five)}%` : "";
    stats.doom = Sim.level === "doom" || Sim.quake?.kind === "doom";
    stats.boardW = art.boardWidth(L);
    stats.statusText = list.length === 0 ? "no agents"
      : [usageText && `⚠ ${usageText}`, waiting && `${waiting} need${waiting === 1 ? "s" : ""} you`, `${atWork} at work`, onBreak && `${onBreak} on break`].filter(Boolean).join(" · ");
    stats.statusWarn = waiting > 0 || Boolean(usageText);
    const clock = new Date(now);
    Object.assign(stats, { atWork, hour: clock.getHours() + clock.getMinutes() / 60, needs: list.filter((a) => a.status === "blocked").map((a) => agentName(a)) });

    // A disaster: the whole office shakes while one is on.
    const shaking = Boolean(Sim.quake && now >= Sim.quake.t0 && now < Sim.quake.t1);
    const age = shaking ? now - Sim.quake.t0 : 0;
    const raging = shaking && age >= 50 && now < Sim.quake.t1 - 500; // fades in and out around this
    if (shaking) this.wakeAt(age < 50 ? Sim.quake.t0 + 50 : raging ? Sim.quake.t1 - 500 : Sim.quake.t1);
    if (shaking && Sim.quake.kind === "doom") {
      const wave = Sim.quake.t0 + Math.floor(age / art.WAVE.ms) * art.WAVE.ms;
      for (const at of [art.WAVE.fall, art.WAVE.hit, art.WAVE.ms]) if (wave + at > now) { this.wakeAt(wave + at); break; }
    }
    if (Sim.flash && Sim.flash.until > now) this.wakeAt(Sim.flash.until);
    // Helpers whose lead is explaining something to them right now.
    const listening = new Set(live.filter(({ s }) => s.pose === "instruct").map(({ s }) => s.target));
    if (Sim.nextQuake != null && Sim.nextQuake > now) this.wakeAt(Sim.nextQuake);

    const held = this.drag ? live.find(({ w }) => w.addr === this.drag) : null;
    const eaters = new Map();
    for (const { w, s } of live) {
      if (s.kind === "stay" && s.place?.k === "lunch" && s.pose === "eat") eaters.set(s.place.i % L.seats, { skin: lookOfWorker(art, t, w).skin });
    }

    // Whoever prepares food stands behind the counter; everyone else walks in front of it.
    const cooking = Boolean(L.counterTop) && live.some(({ s }) => s.pose === "chop");
    // Further back first, so people in the aisle pass behind those at their desks.
    const depth = ({ s }) => (s.kind === "move" ? sampleRoute(L, s.from, s.to, clamp((now + 8 - s.t0) / Math.max(1, s.t1 - s.t0), 0, 1)).pos : pos(L, s.place)).y;
    const crowd = live.filter((x) => x !== held).sort((a, b) => depth(a) - depth(b));
    // The Lamp style dims everything but the desks that need you (and their workers), drawn after it.
    const lit = new Set(art.dim ? list.filter((a) => a.status === "blocked").map((a) => a.address) : []);
    const chairs = (on) => order.map((addr, i) => {
      if (lit.has(addr) !== on) return null;
      const c = L.cell(i), away = ["panel", "hidden"].includes(deskStage(addr, now).stage);
      return art.chair(t, L, { id: `chair-${addr}`, cx: c.cx, r: c.r, occupied: Sim.workers.has(addr), away, small: c.small, status: Sim.agents.get(addr)?.status });
    }).filter(Boolean);
    const people = (on) => crowd.filter((x) => lit.has(x.w.of ?? x.w.addr) === on).map((x) => this.worker(t, L, x, now, listening));
    const desks = (on) => order.map((addr, i) => (lit.has(addr) === on ? this.desk(t, L, addr, i, now, shown) : null)).filter(Boolean);
    this.plates = []; // name plates drawn apart from their desks (art.plate), filled by desk()
    this.bubbles = []; // filled by worker(), drawn over the desks
    this.targets = []; // the same: what you click and drag, exactly over each sprite
    const scene = div().id(`office-scene-${this.cut?.n ?? 0}`).relative().w(W).h(L.sceneH)
      .when(shaking, (e) => e.loop("left", { from: -2.5, to: 2.5, period: 110 }))
      .on_window_mouse_move((e, cx) => this.onMove(e, cx, zoom))
      .on_window_mouse_up("left", (_e, cx) => this.onUp(cx))
      .child(art.floor(t, L, stats))
      .child(art.wall(t, L, stats))
      .when(stats.boardW > 0, (e) => e.child((ais.length > 1 ? art.usageTable(t, L, stats.boardW, ais) : art.usageBoard(t, L, stats.boardW, ais[0].rows, ais[0].note, ais[0].name))
        .tooltip(`${boardTip} · click for details and alerts`).on_click(() => openSettings("usage"))))
      .child(art.leadRoom(t, L, stats))
      .child(art.breakroom(t, L, stats))
      .when(!cooking, (e) => e.child(art.counter(t, L, stats)))
      .children(playProps(L, stats.use, style === "basic" ? { p: L.u, o: 1, flat: true } : {}))
      .child(art.emptyState(t, L).id("office-empty").opacity(order.length ? 0 : 1).transition("opacity", { duration: 400, easing: "ease-in-out" }))
      .children(chairs(false))
      .children(Array.from({ length: L.seats }, (_, i) => art.lunchChair(t, L, i)))
      .children(people(false))
      .children(desks(false))
      .when(Boolean(art.doorframe), (e) => e.child(art.doorframe(t, L, stats))) // people pass behind it
      .when(cooking, (e) => e.child(art.counter(t, L, stats)))
      .child(art.lunchTable(t, L, eaters))
      .children(this.bubbles.splice(0)) // of those drawn so far
      .when(Boolean(art.dim), (e) => e.child(art.dim(t, L, lit.size > 0)).children(chairs(true)).children(people(true)).children(desks(true)).children(this.plates))
      .children(this.bubbles)
      .children(this.targets)
      .when(Sim.debugWalk, (e) => e.child(art.walkDebug(t, L, corridors(L))))
      .when(shaking, (e) => e.child(Sim.quake.kind === "doom"
        ? art.doom(t, L, { age, on: raging, text: `⚠ END OF THE WORLD · ${Sim.quake.test ? "test" : `weekly usage ${Math.round(used.week ?? 0)}%`}` })
        : art.quake(t, L, { on: raging, text: `⚠ EARTHQUAKE · ${Sim.quake.test ? "test" : `5-hour usage ${Math.round(used.five ?? 0)}%`}` })))
      .when(Boolean(held), (e) => e.children(this.heldWorker(t, L, held)))
      .when(Boolean(this.cut) && now - this.cut.t0 < CUT_MS, (e) => {
        this.wakeAt(now < this.cut.t0 + 16 ? this.cut.t0 + 16 : this.cut.t0 + CUT_MS);
        return e.child(div().id(`office-cut-${this.cut.n}`).absolute().left(0).top(0).w(W).h(L.sceneH).bg(C.board)
          .opacity(now < this.cut.t0 + 16 ? 1 : 0).transition("opacity", { duration: CUT_MS - 60, easing: "ease-out" }));
      });

    this.mounted = this.drawn; // only workers drawn this time count as on screen next time
    return root
      .child(overflow ? div().id("office-scroll").size_full().overflow_y_scroll().child(scene) : scene)
      .when(overflow, (e) => e.child(h_flex().absolute().bottom(4).right(8).px(6).h(16).rounded(8).bg(t.popover ?? t.surface)
        .border(1).border_color(t.border).items_center().text_size(9).text_color(t.muted).child(`${order.length} desks · scroll ↓`)));
  }

  // How many people are at each of the pack's places.
  countAt(now) { return Object.fromEntries(places().map(([id]) => [id, pack.people?.there(id, now).length ?? 0])); }

  // One of the pack's places instead of the office: its view draws everything, from who is there.
  renderGrounds(root, t, style, now) {
    if (this.drag) { this.letGo(); this.press = null; }
    this.L = this.laid = null; // no office on screen: windows open at the click, and everyone is drawn fresh later
    this.mounted = new Set();
    const place = viewNow(), { width: W, height: H } = this.size, clock = new Date(now);
    if (this.ground?.place !== place || this.ground.style !== style) this.ground = { place, style, memo: {} };
    for (const w of Sim.workers.values()) {
      const s = current(w, now);
      if (s && Number.isFinite(s.t1) && s.t1 > now) this.wakeAt(s.t1);
    }
    const scene = pack.grounds.draw(t, {
      place, style, W, H, now, hour: clock.getHours() + clock.getMinutes() / 60, people: pack.people.there(place, now), art: artNow(),
      memo: this.ground.memo, wakeAt: (at) => this.wakeAt(at), open: (key, e) => this.clickAgent(key, e?.position),
      tip: (key) => { const w = Sim.workers.get(key); return w ? `${pack.people.tip(w)} · click: what she can do` : ""; },
    });
    const shaking = Boolean(Sim.quake && now >= Sim.quake.t0 && now < Sim.quake.t1);
    if (shaking) this.wakeAt(Sim.quake.t1);
    return root.child(div().id(`ground-${place}-${style}`).absolute().left(0).top(0).w(W).h(H).overflow_hidden()
      .when(shaking, (e) => e.loop("left", { from: -2.5, to: 2.5, period: 110 })).child(scene));
  }

  // When desks rearrange, everyone glides with them for a moment, walkers included (placeWorker).
  // A new scale or style is another picture altogether: that one fades in instead.
  noteLayout(L, style, now) {
    const was = this.laid;
    const key = [...Sim.order, L.brTop, L.hallY, ...Sim.order.map((_, i) => { const c = L.cell(i); return `${c.cx},${L.aisleY(c.r)}`; }), ...Object.values(L.spots).map((s) => `${s.x},${s.y}`), L.floor?.key].join();
    this.laid = { key, style, s: L.s, W: L.W, H: L.H, sceneH: L.sceneH };
    const walks = this.walks;
    this.walks = new Map(); // addr -> { s, way } for those walking now, filled by placeWorker()
    if (!was || (was.key === key && was.style === style && was.s === L.s)) return;
    retime(now);
    const sized = was.W !== L.W || was.H !== L.H; // being resized by hand: just follow
    if (was.style !== style || (!sized && Math.abs(L.s / was.s - 1) > 0.04)) {
      this.cut = { n: (this.cut?.n ?? 0) + 1, t0: now };
      this.mounted = new Set();
      this.glideUntil = 0;
      endRuns(now);
    } else {
      this.glideUntil = now + DESK_GLIDE;
      // On an open floor the way itself may change: walk on from where they are.
      for (const [addr, { s, way }] of L.floor && walks ? walks : []) {
        const w = Sim.workers.get(addr);
        if (!w || current(w, now) !== s || !way.legs.length) continue;
        const at = sampleWay(way, clamp((now - s.t0) / Math.max(1, s.t1 - s.t0), 0, 1)).pos;
        const place = { k: "pt", nx: at.x / was.W, ny: at.y / (sized ? was.sceneH : L.sceneH) };
        walkOn(w, s, now, place, (to) => pathPoints(L, place, to).total / Math.max(1, way.total));
      }
    }
  }

  desk(t, L, addr, i, now, shown) {
    const art = artNow();
    const c = L.cell(i);
    const a = Sim.agents.get(addr);
    const w = Sim.workers.get(addr);
    const s = w && current(w, now);
    const atDesk = s && s.kind === "stay" && s.place?.k === "seat" && s.pose === "sit";
    const status = a?.status ?? null;
    const typing = Boolean(atDesk && status === "working");
    const away = Boolean(a && active(status) && !atDesk);
    const name = `${Sim.leads.has(addr) ? "★ " : a?.parent ? "↳ " : ""}${agentName(a)}`;
    const { stage, until } = deskStage(addr, now);
    if (Number.isFinite(until)) this.wakeAt(until);
    const packing = s?.pose === "pack", packed = s?.carry === "box";
    // While its extra person is away, the plate says where, in turn with the name.
    const where = pack.people?.where(addr, now), named = where ? [name, name, name, where, where] : name;
    const plateText = !a ? (packing ? "packing up…" : "leaving…")
      : Sim.flash?.addr === addr && Sim.flash.until > now ? "on screen ▸"
      : s?.mode === "meeting" ? `${name} · meeting`
      : s?.mode === "instruct" ? `${name} · ${s.doing ?? "instructing"}`
      : s?.mode === "promoted" ? name
      : s?.mode === "held" ? `${name} (in the air)`
      : s?.mode === "panic" ? `${name} · ${s.pose === "hide" ? "hiding!" : "panicking!"}`
      : s?.mode === "crazy" ? `${name} · freaking out`
      : s?.mode === "break" ? `${name} · ${s.doing ?? PLAYING[s.activity] ?? s.activity}`
      : named;
    const width = c.w ?? L.cellW;
    const info = {
      id: `desk-${addr}`, x: c.x, r: c.r, w: width, bottom: c.bottom, small: c.small,
      plateText, status, statusColor: art.statusColor(t, status), tile: a?.program?.tile ?? t.accent, lead: Sim.leads.has(addr),
      hasAgent: Boolean(a), active: active(status), typing, away,
      focused: Boolean(a && a.address === shown),
      onScreen: Boolean(a && onScreen(addr)),
      item: art.DESK_ITEMS[art.hash(`desk${addr}`) % art.DESK_ITEMS.length],
      skin: lookFor(art, t, addr).skin,
      showName: width > 46, stage, packing, packed,
    };
    let el = art.desk(t, L, info);
    if (art.plate) this.plates.push(art.plate(t, L, info));
    if (a) {
      el = el.cursor_pointer()
        .tooltip(`${fullName(a)} — ${a.parent ? `helper of ${agentName(Sim.agents.get(a.parent))}` : Sim.leads.has(addr) ? "team lead" : a.program?.name ?? "agent"} · ${status}${onScreen(addr) ? " · on screen now" : ""}`)
        .on_click((e) => this.clickAgent(addr, e?.position));
    }
    return el;
  }

  // Just above a worker's head (and its bubble), in window pixels; else above the click.
  above(addr, click) {
    const L = this.L, o = this.origin, zoom = Number(settings()?.zoom) || 1, now = Date.now();
    const w = Sim.workers.get(addr), s = w && current(w, now);
    if (!L || !o || !s || s.out || s.kind === "gone") return click ? { x: click.x, y: click.y - 16 } : null;
    const p = s.kind === "move" ? sampleRoute(L, s.from, s.to, clamp((now - s.t0) / Math.max(1, s.t1 - s.t0), 0, 1)).pos : pos(L, s.place);
    return { x: o.x + p.x * zoom, y: o.y + (p.y - L.tallH - 26 * (L.big ?? 1)) * zoom, below: o.y + (p.y + L.u(22)) * zoom, side: L.u(26) * zoom,
      ...(o.x > CARD.w * zoom ? { minX: o.x + 8, maxX: o.x + L.W * zoom } : {}), maxY: o.y + this.size.height * zoom };
  }

  // Where a worker should be drawn now, the transition to get there, and when to look again.
  placeWorker(L, w, s, now) {
    let p, dur, ease;
    if (s.kind === "move" && L.floor) this.walks.set(w.addr, { s, way: pathPoints(L, s.from, s.to) });
    const first = !this.mounted.has(w.addr);
    if (s.kind === "move" && !first && now < (this.glideUntil ?? 0) - 1) {
      // The route has just moved: glide to where they will be on it once the desks have settled.
      const end = this.glideUntil;
      p = sampleRoute(L, s.from, s.to, clamp((end - s.t0) / Math.max(1, s.t1 - s.t0), 0, 1)).pos;
      dur = end - now;
      ease = "ease-in-out";
      this.wakeAt(Math.min(end, s.t1));
    } else if (s.kind === "move") {
      // A few ms ahead: woken just before a corner, go on to the next leg instead of stopping at it.
      const f = clamp((now + 8 - s.t0) / Math.max(1, s.t1 - s.t0), 0, 1);
      const smp = sampleRoute(L, s.from, s.to, f);
      const legEndT = s.t0 + smp.legEndF * (s.t1 - s.t0);
      if (first) {
        // Opening mid-walk: appear where they are, then walk the rest of this leg.
        p = smp.pos;
        dur = 1;
        this.wakeAt(now + 16);
      } else {
        p = smp.legEnd;
        dur = Math.max(1, legEndT - now);
        this.wakeAt(Math.min(legEndT, s.t1));
      }
      ease = s.ms != null ? "ease-out" : "linear";
    } else {
      p = pos(L, s.place);
      dur = DESK_GLIDE;
      ease = "ease-in-out";
      if (Number.isFinite(s.t1)) this.wakeAt(s.t1);
    }
    if (s.pose === "lifted") p = { x: p.x, y: p.y - L.u(8) };
    if (s.pose === "hide") p = { x: p.x, y: p.y + L.hideDy }; // ducked behind the desk (the sprite crouches too)
    if (s.pose === "chop" && L.counterTop) p = { x: p.x - L.p(2), y: L.counterTop + L.p(9) }; // steps behind the counter
    return { left: Math.round(p.x - L.halfW), top: Math.round(p.y - L.tallH), dur, ease, first };
  }

  worker(t, L, { w, s, a }, now, listening) {
    const art = artNow();
    const at = this.placeWorker(L, w, s, now);
    this.drawn.add(w.addr);
    // Stepping behind the counter is a walk too.
    const stepping = s.pose === "chop" && Boolean(L.counterTop) && now < s.t0 + DESK_GLIDE;
    if (stepping) this.wakeAt(s.t0 + DESK_GLIDE);
    const pose = s.kind === "move" || stepping ? "walk" : s.pose;
    const status = a?.status;
    const atHome = s.kind === "stay" && s.place?.k === "seat" && (s.pose === "sit" || s.pose === "idle");
    const look = lookOfWorker(art, t, w);
    const clickable = canOpen(w.addr) && !s.out;
    const draggable = canAct(w.addr, now);
    const says = !w.of && s.kind === "stay" && !s.out && !s.bubble && !s.text ? pack.people?.says(w.addr, now) : null; // to its extra person
    if (says) this.wakeAt(says.until);
    const bubble = this.bubble(t, L, says ? { ...s, text: says.text } : s, status, atHome, listening.has(w.addr));
    const move = { duration: at.dur, easing: at.ease };
    const placed = (id, up = 0) => div().id(id).absolute().left(at.left).top(at.top - up).w(L.halfW * 2).h(L.tallH)
      .transition("left", move).transition("top", move)
      .opacity(s.out ? 0 : 1).transition("opacity", { duration: FADE_MS, easing: "ease-in-out" });
    // Its bubble moves along in a layer of its own (always there, so the two never drift).
    this.bubbles.push(placed(`bubble-${w.addr}`, look.uma ? L.u(3) : 0).when(Boolean(bubble), (e) => e.child(bubble)));
    this.targets.push(placed(`target-${w.addr}`).when(clickable, (e) => e.cursor_grab()
      .border(1).border_color("#00000000").rounded(3).hover((s) => s.border_color(art.palette(t).gold))
      .tooltip(`${w.of ? pack.people.tip(w) : fullName(a)} · click: ${this.role === "full" || w.of ? "what they can do" : "open the session"}${draggable ? " · drag: pick up" : ""}`)
      .on_mouse_down("left", (ev, cx) => {
        this.press = { addr: w.addr, x: ev.position.x, y: ev.position.y };
        cx.stop_propagation();
      })));
    return placed(`worker-${w.addr}`)
      .child(art.sprite(t, L, look, pose, {
        lead: Sim.leads.has(w.addr), carry: s.carry,
        blocked: atHome && status === "blocked", stepMs: s.fast ? 190 : 380, crazy: s.mode === "crazy", panic: Boolean(s.panic),
      }));
  }

  bubble(t, L, s, status, atHome, listening) {
    const art = artNow();
    const { paper: pop, ink, gold, red, white } = art.palette(t);
    const onGold = "#2b1d14", slow = (...words) => words.flatMap((x) => [x, x, x, x]);
    if (s.bubble === "promoted") return art.tag(t, L, { text: "★ TEAM LEAD!", bg: gold, fg: onGold });
    if (s.bubble === "demoted") return art.tag(t, L, { text: "good job, team", bg: pop, fg: ink });
    if (s.bubble === "instruct") return art.tag(t, L, { frames: ["do this", "do this", "then that", "then that", "got it?", "got it?"], bg: gold, fg: onGold });
    if (s.bubble === "plan") return art.tag(t, L, { text: s.text, bg: gold, fg: onGold });
    if (s.bubble === "present") return art.tag(t, L, { frames: slow("the plan:", "you: this", "you: that", "questions?"), bg: gold, fg: onGold });
    if (s.bubble === "listen") return art.tag(t, L, { frames: s.nth % 2 ? slow("…", "ok", "hm", "got it") : slow("hm", "…", "me?", "ok!"), bg: pop, fg: ink });
    if (listening && s.kind === "stay" && !s.out) return art.tag(t, L, { frames: ["hm", "hm", "ok", "ok", "on it!", "on it!"], bg: pop, fg: ink });
    if (s.bubble === "panic") return art.tag(t, L, { frames: ["AAH!", "help!", "AAAH!!", "run!"], bg: red, fg: white, pulse: true });
    if (s.bubble === "eek") return art.tag(t, L, { frames: ["eek", "!!", "eek!"], bg: red, fg: white });
    if (s.bubble === "in" || s.bubble === "out") return art.slip(t, L, `${s.bubble === "in" ? "IN" : "OUT"} ${s.stamp ?? ""}`);
    if (s.bubble === "done") return art.tag(t, L, { text: "✓", bg: pop, fg: "#2f7d46" });
    if (s.bubble === "drink") return art.tag(t, L, { frames: ["sip", "sip", "ahh"], bg: pop, fg: ink });
    if (s.text) return art.tag(t, L, { text: s.text, bg: pop, fg: ink });
    if (s.bubble === "chop") return art.tag(t, L, { frames: ["chop", "chop chop"], bg: pop, fg: ink });
    if (s.bubble === "brew") return art.tag(t, L, { frames: ["brr", "brrr", "brrrr"], bg: pop, fg: ink });
    if (s.bubble === "read") return art.tag(t, L, { frames: slow("…", "oh!", "haha", "…"), bg: pop, fg: ink });
    if (s.bubble === "rest") return art.tag(t, L, { frames: slow("…", "ahh", "…", "hm"), bg: pop, fg: ink, side: true });
    if (s.bubble === "score") {
      // Counted from how long they have played, so a game that was broken off goes on where it was.
      const now = Date.now(), n = Math.floor((now - s.t0 + (s.played ?? 0)) / POINT_MS);
      this.wakeAt(s.t0 - (s.played ?? 0) + (n + 1) * POINT_MS);
      return art.tag(t, L, { text: POINTS[clamp(n, 0, POINTS.length - 1)], bg: gold, fg: onGold });
    }
    if (s.bubble === "bounce") return art.tag(t, L, { frames: ["tok", "tok", "tok…", "tok"], bg: pop, fg: ink });
    if (s.bubble === "eat") return art.tag(t, L, { frames: ["nom", "nom nom", "yum"], bg: pop, fg: ink });
    if (s.bubble === "crazy") return art.tag(t, L, { frames: ["!!", "argh", "!!!", "why?!"], bg: red, fg: white, pulse: true });
    if (atHome && status === "blocked") return art.tag(t, L, { text: "!", bg: red, fg: white, pulse: true, side: true });
    if (atHome && status === "working") return art.WORK_DOTS ? art.tag(t, L, { frames: ["•", "••", "•••", "••"], bg: pop, fg: ink }) : null;
    if (atHome && (s.pose === "idle" || status === "idle" || status === "done")) return art.tag(t, L, { frames: ["z", "zz", "zzz", "zz"], bg: pop, fg: ink, side: true });
    return null;
  }

  // The worker being dragged in this view: follows the pointer, can't go into the wall.
  heldPoint(L) {
    const H = L.tallH;
    const p = this.pointer ?? { x: L.W / 2, y: L.floorTop + H };
    const x = clamp(p.x, L.u(8), L.W - L.u(8));
    // Feet stay below the baseboard: the wall is solid.
    const feet = clamp(p.y - L.u(4) + H, L.floorTop + 4, L.sceneH - 4);
    return { x, feet };
  }

  heldWorker(t, L, { w }) {
    const u = L.u, art = artNow();
    const { x, feet } = this.heldPoint(L);
    const top = Math.round(feet - L.tallH);
    const shadowY = Math.min(L.sceneH - 4, feet + u(10));
    return [
      div().absolute().left(Math.round(x) - u(7)).top(Math.round(shadowY)).w(u(14)).h(u(3)).bg("#000000").opacity(0.25),
      div().id(`held-${w.addr}`).absolute().left(Math.round(x - L.halfW)).top(top).cursor_grabbing()
        .child(art.sprite(t, L, lookOfWorker(art, t, w), "lifted", { lead: Sim.leads.has(w.addr) }))
        .child(art.tag(t, L, { text: "?!", bg: art.palette(t).paper, fg: art.palette(t).ink })),
    ];
  }

  onMove(e, cx, zoom) {
    if (!e.local_position) return;
    this.pointer = { x: e.local_position.x / zoom, y: e.local_position.y / zoom };
    this.origin = { x: e.position.x - e.local_position.x, y: e.position.y - e.local_position.y }; // the scene's corner in the window
    // Button released outside the window: forget the press, put down anyone held.
    if ((this.press || this.drag) && e.pressed_button !== "left") {
      this.press = null;
      if (this.drag) this.letGo();
      cx.notify();
      return;
    }
    if (this.press && !this.drag) {
      const dx = (e.position.x - this.press.x) / zoom, dy = (e.position.y - this.press.y) / zoom;
      if (Math.hypot(dx, dy) > 4 && lift(this.press.addr)) {
        this.drag = this.press.addr;
        cx.notify();
      }
    } else if (this.drag) cx.notify();
  }

  onUp(cx) {
    if (this.drag) {
      this.letGo();
      this.press = null;
      cx.notify();
    } else if (this.press) {
      const addr = this.press.addr;
      const at = { x: this.press.x, y: this.press.y };
      this.press = null;
      if (canOpen(addr)) this.clickAgent(addr, at);
      cx.notify();
    }
  }

  // Drop the dragged worker: land where the feet are, then step onto the nearest floor.
  letGo() {
    const addr = this.drag;
    this.drag = null;
    const L = this.L;
    if (!addr || !L) return;
    const { x, feet } = this.heldPoint(L);
    const floor = nearestWalkable(L, x, feet);
    drop(addr, { k: "pt", nx: x / L.W, ny: feet / L.sceneH }, { k: "pt", nx: floor.x / L.W, ny: floor.y / L.sceneH });
  }

  // Narrow sidebar rail: a head per agent, colored by status.
  rail(cx, t, now) {
    const art = artNow();
    if (this.drag) {
      // Narrowed mid-drag: the scene (and its mouse-up) is gone, so put them down.
      this.letGo();
      this.press = null;
    }
    this.L = null; // no scene: windows open at the click
    return v_flex().size_full().items_center().gap(6).pt(8).children(Sim.order.filter((addr) => Sim.agents.has(addr)).map((addr) => {
      const a = Sim.agents.get(addr);
      const color = art.statusColor(t, a.status);
      return div().id(`rail-${addr}`).relative().w(18).h(18).rounded_full().bg(pack.castLook(addr)?.hair ?? art.lookOf(t, addr).skin)
        .border(2).border_color(color).cursor_pointer().tooltip(`${fullName(a)} · ${a.status}`)
        .when(a.status === "blocked", (e) => e.loop("opacity", { from: 0.4, to: 1, period: 800 }))
        .on_click((e) => this.clickAgent(addr, e?.position));
    }));
  }
}
