// The office simulation, shared by every copy of the mod (sidebar, full screen, switch bar,
// agent cards): module scope is one per mod source version, so they all see this object.
//
// Each worker's plan is a timeline of segments with absolute times:
//   { kind: "stay", t0, t1, place, pose, ... }        standing/sitting somewhere
//   { kind: "move", t0, t1, from, to, pose, ... }     walking between two places
//   { kind: "gone", t0 }                              left the office (removed then)
// plus flags carried on every segment: out (invisible: outside), mode, activity, clockedIn,
// bubble, stamp, fast. Any copy draws the timeline at Date.now(), so all views agree and no
// copy has to "run" anything: decisions (random breaks, going crazy) are made by advance()
// when a segment marked next:"decide" ends, by whichever copy looks first.
//
// Extra people (a pack's, see pack.js): a worker with `of`, the address of the agent it belongs to. Its own key is
// made up ("t3k~uma"), it has no desk: home is beside that agent's one. pack.people plans for it with the functions
// exported here, and answers:
//   sync(now, fresh)       after the agents' own workers, on every look: who comes, goes, stops. true = something changed
//   tail(plan, w)          it got home: what it does there, ending in a segment marked next: "decide"
//   decide(w, t, next)     such a segment ended (next: its mark): plan on from t
//   look(w), name(w), tip(w)      for drawing, name plates and tooltips
//   where(agent, now)      a word for the agent's name plate while its person is away, or null
//   says(address, now)     what an agent says to its person: { text, until }, or null
// For a scene together it may plan the agent's own worker too (mode "instruct", which a blocked agent leaves at once).
//   kinds, cannot(w, kind, now), act(w, kind, now)      its own buttons in the agent window, like cannot() and action()
//   there(place, now), info(w, now)      for the views in pack.grounds and for the agent window

import { closeOverlay } from "herdr";
import { pack } from "./pack.js";
import { geometry, tripUnits, pos, crossings } from "./geometry.js";

const SPEED = 85; // sprite units per second
export const DOOR_MS = 420; // a door between rooms starts to open this long before someone walks through
export const PUNCH_MS = 900;
export const STAND_MS = 380;
export const FADE_MS = 420;
export const SEATS = 4; // lunch seats the plan knows about (views draw seat i % their seats)
// Usage % that sets off each disaster: the 5-hour limit an earthquake, the weekly limit the
// end of the world. Changed in the usage alerts dialog (shared "office.alerts").
export const ALERTS = { five: 90, week: 90, fiveOn: true, weekOn: true };
const DISASTER_MS = { quake: 7000, doom: 11000 };
// Desks are put away in steps once their worker has left (and set up the same way in reverse):
// things off the desk, folded into a panel, carried off. Times are ms since it began.
const CLOSE = [[450, "table"], [950, "panel"], [1400, "hidden"]];
const OPEN = [[50, "hidden"], [350, "panel"], [850, "table"]];
const LEAD_GRACE = 8000; // a lead keeps the office this long after the last helper leaves

export const active = (s) => s === "working" || s === "blocked";
export const rand = (a, b) => a + Math.random() * (b - a);
const BREAKS = [["water", 0.25], ["coffee", 0.2], ["lunch", 0.2], ["read", 0.2], ["outside", 0.15]];
// Breaks at the play corner, and the spots each needs. Only what the shown office has room for.
const PLAY = { arcade: ["arcade"], feed: ["feed"], pet: ["pet"], waterplant: ["waterplant"], pingpong: ["pongA", "pongB"] };
const pickBreak = () => {
  const fun = Object.keys(PLAY).filter((k) => PLAY[k].every((x) => Sim.spots.has(x)));
  if (fun.length && Math.random() < 0.15 + 0.06 * fun.length) return fun[Math.floor(Math.random() * fun.length)];
  let r = Math.random();
  for (const [k, p] of BREAKS) if ((r -= p) <= 0) return k;
  return "water";
};
export const clockText = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export const Sim = {
  order: [], // agent addresses in desk order (desk index = position)
  workers: new Map(), // address -> { addr, segs, held, lastStatus, crazyAt, cooldownUntil }
  agents: new Map(), // address -> AgentInfo, from the last sync
  ver: 0,
  seeded: false,
  lastSync: 0,
  cards: new Map(), // address -> agent card overlay id
  presence: "working", // "working": workers only while working; "session": while the session is open
  leads: new Map(), // address -> last time it had a helper; leads sit first in `order`
  born: new Map(), // address -> when its desk began to be set up
  closing: new Map(), // address -> when its desk began to be put away
  todo: new Map(), // helper address -> { lead, at, meet }: instructions still to give (meet: in a team meeting)
  usage: { five: null, week: null }, // Claude usage %, see usage/usage.js
  level: null, // null | "quake" | "doom": which limit is past its alert
  quake: null, // { t0, t1, kind, test } while a disaster is on
  nextQuake: null,
  paused: null, // a ping-pong game a disaster broke off: { players: [addresses], ms: still to play, played }
  debugWalk: false,
  crazyScale: 1, // < 1 shortens "going crazy" timers (test command)
  scene: null, // () => the geometry of the office on screen, for walking times; null: a typical one
  spots: new Set(), // the play corner spots that office has
  lounge: false, // the Lamp style: whoever isn't working waits in the break room, not at the desk
  waiters: [],
};

// Copies await this to hear about any change.
// One promise per version, shared by every waiter, so idle loops don't pile up resolvers.
export function changed() {
  return (Sim.next ??= new Promise((r) => Sim.waiters.push(r)));
}
export function bump() {
  Sim.ver++;
  Sim.next = null;
  const w = Sim.waiters;
  Sim.waiters = [];
  for (const r of w) r();
}

export const deskIndex = (addr) => Sim.order.indexOf(addr);
export const leadCount = () => Sim.order.filter((a) => Sim.leads.has(a)).length;
export const ref = () => Sim.scene?.() ?? geometry(320, 560, Math.max(Sim.order.length, 1), deskIndex, leadCount());
// Walking speed at which crossing the whole office takes about 7 seconds.
const tripLimit = (R) => (R.W + R.sceneH) / R.s / 7;
function asPoint(place) {
  const R = ref(), p = pos(R, place);
  return { k: "pt", nx: p.x / R.W, ny: p.y / R.sceneH };
}

// How much of a desk is there: "full", or a step of setting it up / putting it away, and when
// that changes next.
export function deskStage(addr, now) {
  const closing = Sim.closing.get(addr), t0 = closing ?? Sim.born.get(addr);
  if (t0 != null) for (const [until, stage] of closing != null ? CLOSE : OPEN) if (now - t0 < until) return { stage, until: t0 + until };
  return { stage: closing != null ? "hidden" : "full", until: Infinity };
}

// ---- reading a timeline ----

export function current(w, now) {
  for (const s of w.segs) if (now < s.t1) return s;
  return w.segs[w.segs.length - 1];
}

// Where a worker is at time now, as a place (a fraction along its trip while walking).
export function placeAt(w, now, depth = 0) {
  const s = current(w, now);
  if (!s) return { k: "door" };
  if (s.kind !== "move") return s.place;
  const f = Math.max(0, Math.min(1, (now - s.t0) / Math.max(1, s.t1 - s.t0)));
  if (f >= 0.999) return s.to;
  const mid = { k: "mid", from: s.from, to: s.to, f };
  // Keep "mid of a mid of a mid" from nesting forever: flatten to a floor spot.
  if (nesting(mid) > 2) {
    return asPoint(mid);
  }
  return mid;
}
const nesting = (p) => (p?.k === "mid" ? 1 + Math.max(nesting(p.from), nesting(p.to)) : 0);

// ---- building plans ----

function walkMs(R, units, fast) {
  const speed = Math.max(SPEED, tripLimit(R)); // brisker in a big office
  // Running: twice as fast, but not a blur across a big office.
  return Math.max(120, (units / (fast ? Math.max(SPEED * 2, speed * 1.4) : speed)) * 1000);
}

export class Plan {
  constructor(w, t, start) {
    this.w = w;
    this.start = t;
    this.t = t;
    const s = current(w, t);
    this.place = start ?? placeAt(w, t);
    this.st = { out: s?.out ?? false, mode: s?.mode ?? "working", activity: s?.activity ?? null, clockedIn: s?.clockedIn ?? false, carry: null };
    this.segs = [];
    this.R = ref();
  }
  set(o) { Object.assign(this.st, o); return this; }
  stay(ms, pose, extra = {}) {
    this.segs.push({ kind: "stay", t0: this.t, t1: this.t + ms, place: this.place, pose, ...this.st, ...extra });
    this.t += ms;
    return this;
  }
  go(to, extra = {}) {
    const units = tripUnits(this.R, this.place, to);
    if (units < 0.5 && extra.ms == null) { this.place = to; return this; }
    const ms = extra.ms ?? walkMs(this.R, units, extra.fast);
    // Right beside a closed door: let it open first.
    const door = this.place.k === "mid" ? null : crossings(this.R, this.place, to)[0];
    const wait = door ? DOOR_MS - 60 - door.f * ms - (this.t - this.start) : 0;
    if (wait > 0) this.stay(wait, "stand", extra.bubble ? { bubble: extra.bubble } : {});
    this.segs.push({ kind: "move", t0: this.t, t1: this.t + ms, from: this.place, to, pose: "walk", ...this.st, ...extra });
    this.t += ms;
    this.place = to;
    return this;
  }
  gone() {
    this.segs.push({ kind: "gone", t0: this.t, t1: Infinity, place: this.place, pose: "walk", ...this.st, out: true });
    return this;
  }
  // Replace everything from this plan's start on; earlier segments are cut at the start.
  commit() {
    const t0 = this.start;
    this.w.segs = this.w.segs
      .filter((s) => s.t0 < t0)
      .map((s) => (s.t1 > t0 ? { ...s, t1: t0 } : s))
      .filter((s) => s.t1 > t0 - 2000)
      .map((s, i, all) => (i === all.length - 1 && s.t1 < t0 ? { ...s, t1: t0 } : s)) // looked late: no gap
      .concat(this.segs);
    return this;
  }
}

// When a worker seated and working next decides something: the next successful break roll
// (every 3-5 s, 40%), or the moment it's allowed to go crazy, whichever comes first.
function decideAt(w, t0) {
  let t = t0;
  do t += rand(3000, 5000); while (Math.random() >= 0.4);
  const crazy = Math.max(w.crazyAt ?? Infinity, w.cooldownUntil ?? 0);
  return Math.min(t, Math.max(crazy, t0 + 1500));
}

export const home = (w) => (w.of ? { k: "beside", a: w.of } : { k: "seat", a: w.addr });
const agentOf = (w) => Sim.agents.get(w.of ?? w.addr); // of an extra person: the one it belongs to
export const statusOf = (w) => agentOf(w)?.status;
const seatedPose = (w) => (active(statusOf(w)) ? "sit" : "idle");
const isSitting = (s) => s && s.kind === "stay" && (s.pose === "sit" || s.pose === "idle" || s.pose === "eat" || s.pose === "hide" || s.pose === "read");

// At home: decide again later while working, else stay until something changes.
function sitTail(p, w) {
  p.set({ mode: "working", activity: null, panic: false, carry: null });
  if (w.of) pack.people.tail(p, w);
  else if (statusOf(w) === "working") p.stay(decideAt(w, p.t) - p.t, "sit", { next: "decide" });
  else p.stay(Infinity, seatedPose(w));
}

export function toSeat(p, w, fast = false) {
  p.set({ out: false });
  p.go(home(w), { fast });
  sitTail(p, w);
}

export function standUp(p, w) {
  if (isSitting(current(w, p.t))) p.stay(300, "stand");
}

export function planSeated(w, now) {
  const p = new Plan(w, now, home(w));
  p.set({ out: false, clockedIn: true });
  sitTail(p, w);
  p.commit();
}

const ENTER_MS = 1250;
let doorFree = 0; // when the next one can come in
export function planArrive(w, now) {
  const p = new Plan(w, now, { k: "door" });
  p.set({ out: true, mode: "arriving", activity: null, clockedIn: false });
  // One at a time through the door and past the clock, when several come in together.
  const enter = Math.min(Math.max(now, doorFree), now + 6 * ENTER_MS);
  doorFree = enter + ENTER_MS;
  p.stay(80 + enter - now, "walk"); // drawn at the door first, so the walk-in animates
  p.set({ out: false });
  p.go({ k: "lobby" });
  p.go({ k: "clock" });
  p.stay(PUNCH_MS, "punch", { bubble: "in", stamp: clockText(p.t) });
  p.set({ clockedIn: true });
  toSeat(p, w);
  p.commit();
}

function planComeBack(w, now) {
  const p = new Plan(w, now);
  p.set({ mode: "arriving" });
  if (!p.st.clockedIn) {
    p.set({ out: false });
    p.go({ k: "clock" });
    p.stay(PUNCH_MS, "punch", { bubble: "in", stamp: clockText(p.t) });
    p.set({ clockedIn: true });
  }
  toSeat(p, w);
  p.commit();
}

export function planLeave(w, now) {
  const p = new Plan(w, now);
  p.set({ mode: "leaving", activity: null });
  if (p.st.out) { p.gone().commit(); return; } // done while outside: went straight home
  p.set({ panic: false });
  const s = current(w, now);
  if (isSitting(s)) p.stay(STAND_MS, "stand", { bubble: "done" });
  // The session is over (not just idle): pack the desk into a box and take it along.
  if (!w.of && !Sim.agents.has(w.addr) && p.st.clockedIn) {
    p.go(home(w)); // from wherever they were
    p.stay(2000, "pack", { text: "packing up" });
    p.set({ carry: "box" });
  }
  if (p.st.clockedIn) {
    p.go({ k: "clock" });
    p.stay(PUNCH_MS, "punch", { bubble: "out", stamp: clockText(p.t) });
    p.set({ clockedIn: false });
  }
  p.go({ k: "lobby" });
  p.go({ k: "door" });
  p.set({ out: true });
  p.stay(FADE_MS, "walk");
  p.gone();
  p.commit();
}

export function planReturn(w, now, fast = false) {
  w.job = null;
  const p = new Plan(w, now);
  p.set({ mode: "returning", activity: null });
  standUp(p, w);
  toSeat(p, w, fast);
  p.commit();
}

// A lunch seat (or place on the couch) no current or future segment uses.
export function freeSeat(now, kind, n) {
  const used = new Set();
  for (const w of Sim.workers.values()) {
    for (const s of w.segs) {
      if (s.t1 <= now) continue;
      if (s.place?.k === kind) used.add(s.place.i);
      if (s.to?.k === kind) used.add(s.to.i);
    }
  }
  for (let i = 0; i < n; i++) if (!used.has(i)) return i;
  return -1;
}

// Whether someone else is at, or on the way to, one of these spots.
export function taken(w, now, ...ks) {
  for (const o of Sim.workers.values()) {
    if (o !== w && o.segs.some((s) => s.t1 > now && (ks.includes(s.place?.k) || ks.includes(s.to?.k)))) return true;
  }
  return false;
}

// Lunch: take something from the fridge, heat it in the microwave or make it at the counter,
// then carry the plate to the table.
function planLunch(p, w, now, i) {
  p.go({ k: "fridge" });
  p.stay(1500, "reach", { use: "fridge", text: "hmm…", doing: "getting lunch" });
  const counter = !taken(w, now, "prep"), micro = !taken(w, now, "micro");
  if (micro && (!counter || Math.random() < 0.6)) {
    p.set({ carry: "meal" });
    p.go({ k: "micro" });
    p.set({ carry: null });
    for (const left of [3, 2, 1]) p.stay(1000, "wait", { use: "micro", text: `0:0${left}`, doing: "heating lunch" });
    p.stay(700, "reach", { text: "ding!", doing: "heating lunch" });
    p.set({ carry: "hot" });
  } else if (counter) {
    p.set({ carry: "meal" });
    p.go({ k: "prep" });
    p.set({ carry: null });
    p.stay(3200, "chop", { bubble: "chop", doing: "making lunch" });
    p.set({ carry: "plate" });
  } else p.set({ carry: "plate" }); // kitchen's full: leftovers, cold
  p.go({ k: "lunch", i });
  p.set({ carry: null });
  p.stay(rand(6000, 9000), "eat", { bubble: "eat" });
  p.stay(300, "stand");
}

// Whether someone else is at, or on the way to, a play corner spot.
export function spotTaken(w, now, name) {
  if (Sim.paused && PLAY.pingpong.includes(name) && !Sim.paused.players.includes(w.addr)) return true; // they'll be back
  for (const o of Sim.workers.values()) {
    if (o !== w && o.segs.some((s) => s.t1 > now && ((s.place?.k === "spot" && s.place.s === name) || (s.to?.k === "spot" && s.to.s === name)))) return true;
  }
  return false;
}

// Why a colleague can't come and play when a person asks, in a few words; null when they can.
function cannotPlay(o, now) {
  const s = current(o, now);
  if (!s || !agentOf(o) || s.mode === "leaving") return "leaving";
  if (o.held || s.mode === "held") return "in the air";
  if (statusOf(o) === "blocked") return "needs you first";
  if (s.out) return "outside";
  if (inGame(o.addr, now)) return "playing already";
  if (Sim.todo.has(o.addr)) return "getting instructions";
  if (s.kind === "stay" && s.mode === "working" && s.place?.k === home(o).k) return null;
  return ["lounge", "returning", "break"].includes(s.mode) ? null : "busy";
}

// Everyone else in the office, as opponents for ping-pong: [{ addr, no: why not, or null }].
export const opponents = (addr, now = Date.now()) => [...Sim.order, ...[...Sim.workers.values()].filter((w) => w.of).map((w) => w.addr)]
  .filter((a) => a !== addr && Sim.workers.has(a) && agentOf(Sim.workers.get(a))).map((a) => ({ addr: a, no: cannotPlay(Sim.workers.get(a), now) }));

// Ping-pong with a colleague, or bouncing the ball alone. On their own they only ask someone who is
// working at their desk. When a person sends them (asked), `rival` is who with: an address, "solo",
// or nothing for anyone: first whoever has no work, then someone at a desk, then someone on a break.
function planPong(w, now, asked, rival) {
  const free = [...Sim.workers.values()].filter((o) => {
    if (o === w || cannotPlay(o, now)) return false;
    const s = current(o, now);
    return asked || (s.kind === "stay" && s.mode === "working" && statusOf(o) === "working" && !Sim.leads.has(o.addr));
  });
  const onBreak = (o) => current(o, now).mode === "break";
  const mate = rival === "solo" ? null
    : rival ? free.find((o) => o.addr === rival)
    : (asked && (free.find((o) => statusOf(o) !== "working" && !onBreak(o)) ?? free.find((o) => !onBreak(o)))) || free[0];
  const solo = rival === "solo";
  playPong([w, mate].filter(Boolean), now, { ms: mate ? rand(8000, 12000) : solo ? 8000 : 5000, hello: [mate ? "ready?" : solo ? "just me" : "nobody?", "ready!"] });
}

// To the table, play for ms, and back to the desk. played: how long this game already went on before;
// first: what they say before they set off.
function playPong(players, now, { ms, hello, played = 0, first = null }) {
  const mate = players.length > 1;
  const plans = players.map((x, i) => {
    const p = new Plan(x, now);
    p.set({ mode: "break", activity: "ping-pong", out: false, panic: false, carry: null });
    if (first) p.stay(900, "stand", { text: first[i] });
    else standUp(p, x);
    p.go({ k: "spot", s: i ? "pongB" : "pongA" });
    return [x, p];
  });
  const start = Math.max(...plans.map(([, p]) => p.t)) + 300;
  plans.forEach(([x, p], i) => {
    p.stay(start - p.t, "stand", { text: hello[i] });
    p.stay(ms, i ? "present" : "punch", { use: "pong", played, bubble: i ? null : mate ? "score" : "bounce" });
    p.stay(1100, "stand", { text: i ? "rematch!" : mate ? "good game" : "phew" });
    p.set({ mode: "returning", activity: null });
    toSeat(p, x);
    p.commit();
  });
}

// The Lamp style's break room: two read on the couch, the rest stand around.
function planLounge(w, now) {
  let place = null;
  for (const [k, n] of [["couch", 2], ["lounge", 8]]) {
    const i = place ? -1 : freeSeat(now, k, n);
    if (i >= 0) place = { k, i };
  }
  if (!place) return false; // full: stay at the desk
  const p = new Plan(w, now);
  standUp(p, w);
  p.set({ mode: "lounge", activity: "lounge", out: false, carry: null });
  p.go(place);
  p.stay(Infinity, place.k === "couch" ? "read" : "idle", { doing: "in the break room", bubble: place.k === "couch" ? "read" : "rest" });
  p.commit();
  return true;
}

export function planBreak(w, now, kind, asked = false, rival = null) {
  if (PLAY[kind] && !PLAY[kind].every((x) => Sim.spots.has(x) && !spotTaken(w, now, x))) kind = "water";
  if (kind === "pingpong") { planPong(w, now, asked, rival); return; }
  const p = new Plan(w, now);
  standUp(p, w);
  let i = -1;
  if (kind === "lunch") {
    i = freeSeat(now, "lunch", SEATS);
    if (i < 0) kind = "water";
  }
  if (kind === "read") {
    i = freeSeat(now, "couch", 2);
    if (i < 0) kind = "coffee"; // the couch is full
  }
  if (kind === "coffee" && taken(w, now, "prep")) kind = "water";
  p.set({ mode: "break", activity: kind, out: false });
  if (kind === "water") {
    p.go({ k: "cooler" });
    p.stay(rand(2500, 4000), "drink", { bubble: "drink" });
  } else if (kind === "lunch") {
    planLunch(p, w, now, i);
  } else if (kind === "read") {
    // Pick a book, read it on the couch, put it back.
    p.go({ k: "bookcase" });
    p.stay(1400, "reach", { text: "hmm…", doing: "picking a book" });
    p.set({ carry: "book" });
    p.go({ k: "couch", i });
    p.stay(rand(8000, 12000), "read", { bubble: "read", doing: "reading", carry: null });
    p.stay(300, "stand");
    p.go({ k: "bookcase" });
    p.set({ carry: null });
    p.stay(600, "reach", { doing: "putting the book back" });
  } else if (kind === "arcade") {
    p.go({ k: "spot", s: "arcade" });
    p.stay(rand(5000, 8000), "reach", { use: "arcade", doing: "at the arcade" });
    p.stay(1300, "stand", { text: Math.random() < 0.5 ? "high score!" : "argh, again!", doing: "at the arcade" });
  } else if (kind === "feed") {
    p.go({ k: "spot", s: "feed" });
    p.stay(3200, "reach", { use: "tank", text: "dinner!", doing: "feeding the fish" });
  } else if (kind === "pet") {
    p.go({ k: "spot", s: "pet" });
    p.stay(3400, "stand", { use: "cat", doing: "petting the cat" });
  } else if (kind === "waterplant") {
    p.go({ k: "spot", s: "waterplant" });
    p.stay(3200, "punch", { use: "plant", text: "drink up", doing: "watering the plant" });
  } else if (kind === "coffee") {
    p.go({ k: "prep" });
    p.stay(2600, "reach", { use: "coffee", bubble: "brew" });
    p.set({ carry: "mug" }); // back to the desk with it
    p.stay(900, "stand", { text: "ahh" });
  } else {
    p.go({ k: "lobby" });
    p.go({ k: "door" });
    p.set({ out: true });
    p.stay(rand(4000, 6000), "walk");
  }
  p.set({ mode: "returning", activity: null });
  toSeat(p, w);
  p.commit();
}

// Long work: stands up, paces around at double speed, then rushes back.
function planCrazy(w, now) {
  const p = new Plan(w, now);
  p.stay(350, "stand", { bubble: "crazy" });
  p.set({ mode: "crazy", activity: "crazy", out: false });
  const others = Sim.order.filter((a) => a !== w.addr && Sim.agents.has(a));
  const spots = [{ k: "clock" }, { k: "cooler" }, { k: "lobby" }, { k: "hall", i: Math.floor(rand(0, SEATS)) },
    ...others.slice(0, 6).map((a) => ({ k: "aisle", a })), { k: "aisle", a: w.addr }];
  const n = 3 + Math.floor(Math.random() * 2);
  let last = null;
  for (let k = 0; k < n; k++) {
    let spot;
    do spot = spots[Math.floor(Math.random() * spots.length)]; while (spot === last && spots.length > 1);
    last = spot;
    p.go(spot, { fast: true, bubble: "crazy" });
  }
  w.cooldownUntil = p.t + rand(180000, 300000) * Sim.crazyScale;
  p.set({ mode: "returning", activity: null });
  toSeat(p, w, true);
  p.commit();
}

// ---- team leads ----

// An agent that starts a helper is promoted (and moves to the leads' room); without helpers
// it moves back. `from` is where its old desk was, since desks have already been re-packed.
function planMoveRoom(w, now, from, promoted) {
  const p = new Plan(w, now, from);
  p.set({ mode: "promoted", activity: null, out: false });
  p.stay(1600, "stand", { bubble: promoted ? "promoted" : "demoted" });
  toSeat(p, w);
  p.commit();
}

// Makes sure someone on a break is still there at `until`: lengthens what they're doing (seg)
// and moves the rest of their plan back.
function holdUntil(h, seg, until) {
  const by = until - seg.t1;
  if (by <= 0) return;
  for (const s of h.segs.slice(h.segs.indexOf(seg) + 1)) { s.t0 += by; s.t1 += by; }
  seg.t1 = until;
}

// The lead explains something to each helper, one at a time: at their desk, or wherever they are.
// Each step ends with next:"look", and looks at where the helper is by then, so it holds up when
// they wander off meanwhile. w.job = { a: helper, queue, at: where the lead is (a place's key),
// asked, checked, tries }.
const TALK = 3200;
const spotKey = (p) => (p.k === "seat" ? "seat" : `${p.k}${p.i ?? ""}`);
function planInstruct(w, now, helpers) {
  w.job = { a: helpers[0], queue: helpers.slice(1), at: null, tries: 0 };
  const p = new Plan(w, now);
  standUp(p, w);
  p.set({ mode: "instruct", activity: "instruct", out: false });
  lookFor(w, now, p);
}

function lookFor(w, now, p = new Plan(w, now)) {
  const job = w.job, h = Sim.workers.get(job.a), name = agentName(Sim.agents.get(job.a));
  if (!h || !Sim.agents.has(job.a) || ++job.tries > 9) { nextTalk(w, now); return; }
  const doing = `looking for ${name}`, s = current(h, p.t);
  const again = (ms, pose = "stand", extra = {}) => { p.stay(ms, pose, { next: "look", ...extra }); p.commit(); };
  const toDesk = () => { p.go({ k: "beside", a: job.a }, job.asked ? { doing } : {}); job.at = "seat"; };
  const settled = s.kind === "stay" && !s.out && (s.place?.k === "seat" ? s.mode === "working" : ["drink", "eat", "read"].includes(s.pose));
  if (job.at == null) { toDesk(); again(150); return; }
  if (settled && spotKey(s.place) === job.at) {
    // Here they are. No wandering off until the lead is done.
    if (s.next === "decide") s.t1 = Math.max(s.t1, p.t + TALK + 1500);
    else if (Number.isFinite(s.t1)) holdUntil(h, s, p.t + TALK + 400);
    p.stay(TALK, "instruct", { bubble: "instruct", target: job.a, next: "more" });
    p.commit();
    return;
  }
  if (s.mode !== "break") {
    // At their desk, or on the way there.
    if (job.at !== "seat") { toDesk(); again(150); return; }
    again(settled ? 100 : 900, "stand", { doing: `waiting for ${name}` });
    return;
  }
  if (!job.asked) {
    job.asked = true;
    p.stay(1300, "stand", { text: `where's ${name.length > 12 ? "everyone" : name}?`, doing });
  }
  // The part of their break they can be found at: sitting, drinking, reading.
  const spot = h.segs.find((x) => x.kind === "stay" && x.t1 > p.t && !x.out && ["drink", "eat", "read"].includes(x.pose));
  if (spot && job.at !== spotKey(spot.place)) {
    p.go({ k: "near", p: spot.place }, { doing });
    job.at = spotKey(spot.place);
    holdUntil(h, spot, p.t + 1500);
    again(Math.max(700, spot.t0 + 200 - p.t), "stand", { text: spot.t0 > p.t + 1500 ? "hmm…" : "there you are", doing: `found ${name}` });
  } else if (!spot && !job.checked) {
    job.checked = true; // outside, or nearly back: look in the break room, then wait at the desk
    p.go({ k: "hall", i: 1 }, { doing });
    p.stay(1200, "stand", { text: "not here…", doing });
    toDesk();
    again(300, "stand", { doing });
  } else again(1200, "stand", { doing: `waiting for ${name}` });
}

// On to the next helper, or back to the desk.
function nextTalk(w, now) {
  const queue = (w.job?.queue ?? []).filter((a) => Sim.agents.has(a) && Sim.workers.has(a));
  w.job = null;
  if (queue.length) planInstruct(w, now, queue);
  else planReturn(w, now);
}

// A team meeting: everyone gathers at the whiteboard in the lead room, the lead goes through the
// plan, and they all walk back to their desks.
function planMeeting(lead, now, team) {
  const plans = [lead, ...team].map((w, i) => {
    const p = new Plan(w, now);
    standUp(p, w);
    p.set({ mode: "meeting", activity: "meeting", out: false, carry: null });
    p.go(i ? { k: "meet", i: i - 1, n: team.length } : { k: "present" }, i ? {} : { text: "team meeting!" });
    return [w, p];
  });
  const start = Math.max(...plans.map(([, p]) => p.t)) + 400, end = start + 6500 + Math.min(4, team.length) * 900;
  plans.forEach(([w, p], i) => {
    p.stay(start - p.t, "stand", i ? {} : { text: "team meeting!" });
    if (i) p.stay(end - start, "listen", { bubble: "listen", nth: i });
    else p.stay(end - start, "present", { bubble: "present" });
    p.stay(900 + i * 250, "stand", { text: i ? "on it!" : "let's go!" });
    p.set({ mode: "returning", activity: null });
    toSeat(p, w);
    p.commit();
  });
}

// Starts meetings with new helpers, and sends leads to helpers who got new instructions.
function instructions(now) {
  const here = (w) => w && !w.held && current(w, now);
  const atDesk = (w) => {
    const s = here(w);
    return Boolean(s && s.kind === "stay" && s.mode === "working" && s.place?.k === "seat");
  };
  const leads = new Map(); // lead -> { meet: [], talk: [], newest }
  for (const [addr, job] of [...Sim.todo]) {
    if (now - job.at > 90000 || !Sim.agents.has(addr) || !Sim.agents.has(job.lead)) { Sim.todo.delete(addr); continue; }
    const e = leads.get(job.lead) ?? { meet: [], talk: [], newest: 0 };
    e[job.meet ? "meet" : "talk"].push(addr);
    e.newest = Math.max(e.newest, job.at);
    leads.set(job.lead, e);
  }
  const busy = [...Sim.workers.values()].some((w) => here(w)?.mode === "meeting");
  let ch = false;
  for (const [addr, e] of leads) {
    const lead = Sim.workers.get(addr);
    if (statusOf({ addr }) === "blocked" || !atDesk(lead)) continue;
    if (e.meet.length) {
      // Wait until every new helper has arrived, and a moment for more to turn up.
      if (busy || ch || now - e.newest < 1500 || !e.meet.every((x) => atDesk(Sim.workers.get(x)))) continue;
      const team = Sim.order.filter((x) => Sim.agents.get(x)?.parent === addr && statusOf({ addr: x }) !== "blocked").map((x) => Sim.workers.get(x))
        .filter((w) => atDesk(w) || (here(w)?.mode === "break" && !here(w).out));
      for (const x of e.meet) Sim.todo.delete(x);
      if (team.length) { planMeeting(lead, now, team); ch = true; }
      continue;
    }
    const ready = e.talk.filter((x) => { const w = Sim.workers.get(x); return atDesk(w) || here(w)?.mode === "break"; });
    if (!ready.length) continue;
    for (const x of ready) Sim.todo.delete(x);
    planInstruct(lead, now, ready);
    ch = true;
  }
  return ch;
}

// ---- disasters (a usage limit past its alert) ----

// The desks moved while w was on a walk (segment s): the shortest way may be another one now, so they
// go on from where they are, at place, to where they were going. units(to): how far that is, as a
// fraction of the whole walk before.
export function walkOn(w, s, now, place, units) {
  const i = w.segs.indexOf(s);
  if (i < 0 || w.held) return;
  const left = s.t1 - now, need = (units(s.to) * (s.t1 - s.t0)) / 1.5, late = Math.max(0, need - left); // at most half as fast again
  w.segs = [...w.segs.slice(0, i), { ...s, t1: now }, { ...s, t0: now, t1: s.t1 + late, from: place },
    ...w.segs.slice(i + 1).map((x) => ({ ...x, t0: x.t0 + late, t1: x.t1 + late }))];
}

// The desks moved: walks planned before that may have become much longer or shorter, so those still to
// come get the time they need now. Not what people do together at set times (games, meetings).
export function retime(now) {
  const R = ref();
  for (const w of Sim.workers.values()) {
    if (w.held || !w.segs.some((s) => s.t0 > now && s.kind === "move")) continue;
    let late = 0;
    w.segs = w.segs.map((s) => {
      if (s.t0 <= now) return s;
      let more = 0;
      if (s.kind === "move" && s.ms == null && s.activity !== "ping-pong" && ["break", "returning", "leaving", "lounge", "arriving", "panic", "crazy", "training"].includes(s.mode)) {
        const was = s.t1 - s.t0, ms = walkMs(R, tripUnits(R, s.from, s.to), s.fast);
        if (ms > was * 1.2 || ms < was * 0.6) more = ms - was;
      }
      const moved = late || more ? { ...s, t0: s.t0 + late, t1: s.t1 + late + more } : s;
      late += more;
      return moved;
    });
  }
}

// The office on screen has changed scale: runs timed for the old one would be a blur, so end them.
export function endRuns(now) {
  for (const w of Sim.workers.values()) {
    const s = !w.held && current(w, now);
    if (!s || s.kind !== "move") continue;
    if (s.mode === "crazy" || s.mode === "returning") planReturn(w, now);
    else if (s.mode === "panic") { if (Sim.quake && now < Sim.quake.t1 - 600) panicRun(w, now, Sim.quake.t1); else planReturn(w, now); }
  }
}

function panicRun(w, t, until) {
  const p = new Plan(w, t);
  p.stay(150, "stand", { bubble: "panic" });
  p.set({ mode: "panic", activity: "panic", out: false, panic: true });
  const spots = [{ k: "clock" }, { k: "cooler" }, { k: "lobby" }, { k: "hall", i: Math.floor(rand(0, SEATS)) },
    ...Sim.order.filter((a) => Sim.agents.has(a)).slice(0, 8).map((a) => ({ k: "aisle", a }))];
  let last = null;
  for (let k = 0; k < 14 && p.t < until - 600; k++) {
    let spot;
    do spot = spots[Math.floor(Math.random() * spots.length)]; while (spot === last && spots.length > 1);
    last = spot;
    p.go(spot, { fast: true, bubble: "panic" });
  }
  p.set({ mode: "returning", activity: null, panic: false });
  toSeat(p, w, true);
  p.commit();
}

function panicHide(w, t, until) {
  const p = new Plan(w, t);
  p.set({ mode: "panic", activity: "panic", out: false });
  p.go(home(w), { fast: true, bubble: "panic" });
  p.stay(Math.max(400, until - p.t), "hide", { bubble: "eek" });
  p.set({ mode: "working" });
  sitTail(p, w);
  p.commit();
}

// A disaster comes first: whoever plays ping-pong panics like the rest, and the game waits for them.
function pauseGame(now) {
  const left = (w) => w.segs.find((s) => s.t1 > now && s.use === "pong");
  const players = [...Sim.workers.values()].filter((w) => !w.held && left(w)).sort((a, b) => (left(a).pose === "punch" ? 0 : 1) - (left(b).pose === "punch" ? 0 : 1));
  if (!players.length) return; // nobody plays, or they were just saying goodbye
  const s = left(players[0]), from = Math.max(s.t0, now);
  Sim.paused = { players: players.map((w) => w.addr), ms: Math.max(3000, s.t1 - from), played: (s.played ?? 0) + from - s.t0 };
}

// It is over: back to the table, if everyone who played still can.
function resumeGame(now) {
  const g = Sim.paused;
  Sim.paused = null;
  if (!g) return;
  const players = g.players.map((a) => Sim.workers.get(a));
  const can = players.every((w) => {
    const s = w && !w.held && agentOf(w) && statusOf(w) !== "blocked" && current(w, now);
    return s && !s.out && ["panic", "returning", "working", "lounge"].includes(s.mode) && PLAY.pingpong.every((x) => Sim.spots.has(x) && !spotTaken(w, now, x));
  });
  if (!can) return; // they are on their way to their desks already
  const mate = players.length > 1;
  playPong(players, now, { ms: g.ms, played: g.played, first: ["phew…", "is it over?"], hello: g.played ? [mate ? "where were we?" : "where was I?", "my serve!"] : [mate ? "ready?" : "just me", "ready!"] });
}

function startQuake(now, kind, test = false) {
  pauseGame(now);
  Sim.quake = { t0: now, t1: now + DISASTER_MS[kind], kind, test };
  for (const w of Sim.workers.values()) {
    const s = current(w, now);
    if (!s || w.held || s.out || s.kind === "gone" || s.mode === "arriving" || s.mode === "leaving") continue;
    if (Math.random() < (kind === "doom" ? 0.7 : 0.5)) panicRun(w, now, Sim.quake.t1);
    else panicHide(w, now, Sim.quake.t1);
  }
}

// Schedules and starts disasters; true when something changed.
function quakes(now) {
  let ch = false;
  if (Sim.quake && now >= Sim.quake.t1) { Sim.quake = null; resumeGame(now); ch = true; }
  if (!Sim.level) {
    if (Sim.nextQuake != null) { Sim.nextQuake = null; ch = true; }
    return ch;
  }
  if (Sim.nextQuake == null) { Sim.nextQuake = now + rand(8000, 20000); return ch; }
  if (!Sim.quake && now >= Sim.nextQuake) {
    startQuake(now, Sim.level);
    // A different gap each time: the next one comes 25-60 s after this one ends.
    Sim.nextQuake = Sim.quake.t1 + rand(25000, 60000);
    ch = true;
  }
  return ch;
}

// ---- keeping up with the agents ----

// of: see "Extra people" on top.
export function newWorker(addr, of = null) {
  const w = { addr, of, segs: [], held: false, lastStatus: null, crazyAt: Infinity, cooldownUntil: 0 };
  Sim.workers.set(addr, w);
  return w;
}

function startStretch(w, a, now) {
  // A new stretch of continuous work: going crazy becomes possible after 1-2 minutes.
  w.crazyAt = (a.since ?? now) + rand(60000, 120000) * Sim.crazyScale;
}

// Whether an agent's worker should be in the office. Helpers and their leads always are.
const wantAgent = (a) => Sim.presence === "session" || active(a.status) || Boolean(a.parent) || Sim.leads.has(a.address);

// Who leads a team now. Returns [worker, where its desk was, promoted?] for those changing
// rooms; must run before desks are re-ordered.
function updateLeads(list, now, fresh) {
  const has = new Set(list.filter((a) => a.parent).map((a) => a.parent));
  const moves = [];
  const note = (addr, promoted) => {
    const w = Sim.workers.get(addr), s = w && current(w, now);
    if (!fresh && s && !w.held && s.kind === "stay" && s.place?.k === "seat") moves.push([w, asPoint(s.place), promoted]);
  };
  const was = new Set(Sim.leads.keys());
  for (const addr of has) if (!was.has(addr)) note(addr, true);
  const done = [...was].filter((addr) => !has.has(addr)
    && (Sim.agents.has(addr) ? now - Sim.leads.get(addr) > LEAD_GRACE : !Sim.workers.has(addr) && !Sim.order.includes(addr)));
  for (const addr of done) note(addr, false);
  for (const addr of done) Sim.leads.delete(addr);
  for (const addr of has) Sim.leads.set(addr, now);
  return { moves, changed: done.length > 0 || [...has].some((a) => !was.has(a)) };
}

// Brings the office in line with agents() and their helpers. Cheap and idempotent: every
// copy calls it on render and in its wake loop. Helpers are in the list too, with `parent`
// (the agent that started them) and `turn` (goes up with every instruction).
//   opts.presence  "working" | "session" (the Stay option)
//   opts.usage     { five, week } Claude usage % (null when unknown)
//   opts.alerts    see ALERTS
export function sync(list, now = Date.now(), opts = {}) {
  Sim.agents = new Map(list.map((a) => [a.address, a]));
  let ch = false;
  if (opts.presence && opts.presence !== Sim.presence) { Sim.presence = opts.presence; ch = true; }
  if (opts.usage) {
    const { five, week } = opts.usage, al = { ...ALERTS, ...opts.alerts };
    if (five !== Sim.usage.five || week !== Sim.usage.week) { Sim.usage = { five, week }; ch = true; }
    const level = al.weekOn && week != null && week >= al.week ? "doom" : al.fiveOn && five != null && five >= al.five ? "quake" : null;
    if (level !== Sim.level) { Sim.level = level; ch = true; }
  }
  const fresh = !Sim.seeded || now - Sim.lastSync > 2000;

  const rooms = updateLeads(list, now, fresh);
  if (rooms.changed) ch = true;
  for (const a of list) if (!Sim.order.includes(a.address)) { Sim.order.push(a.address); if (!fresh) Sim.born.set(a.address, now); ch = true; }
  for (const addr of Sim.order) {
    if (Sim.agents.has(addr)) Sim.closing.delete(addr);
    else if (!Sim.workers.has(addr) && !Sim.closing.has(addr) && !fresh) { Sim.closing.set(addr, now); ch = true; } // nobody left: put the desk away
  }
  const CLOSED = CLOSE[CLOSE.length - 1][0], OPENED = OPEN[OPEN.length - 1][0];
  for (const [addr, t0] of Sim.born) if (now - t0 >= OPENED) { Sim.born.delete(addr); ch = true; }
  const keep = Sim.order.filter((addr) => Sim.agents.has(addr) || Sim.workers.has(addr) || (Sim.closing.has(addr) && now - Sim.closing.get(addr) < CLOSED));
  for (const addr of [...Sim.closing.keys()]) if (!keep.includes(addr)) Sim.closing.delete(addr);
  const order = [...keep.filter((a) => Sim.leads.has(a)), ...keep.filter((a) => !Sim.leads.has(a))];
  if (order.join() !== Sim.order.join()) { Sim.order = order; ch = true; }
  for (const [w, from, promoted] of rooms.moves) planMoveRoom(w, now, from, promoted);

  for (const a of list) {
    const st = a.status;
    const want = wantAgent(a);
    let w = Sim.workers.get(a.address);
    if (want && !w) {
      w = newWorker(a.address);
      if (st === "working") startStretch(w, a, now);
      if (fresh) planSeated(w, now); else planArrive(w, now);
      ch = true;
    } else if (w && !w.held) {
      const s = current(w, now);
      const mode = s?.mode;
      if (st === "working" && w.lastStatus !== "working") startStretch(w, a, now);
      if (want && mode === "leaving") { planComeBack(w, now); ch = true; }
      else if (!want && mode !== "leaving") { planLeave(w, now); ch = true; }
      else if (st === "blocked" && w.lastStatus !== "blocked" && (mode === "break" || mode === "crazy" || mode === "returning" || mode === "instruct" || mode === "meeting")) {
        planReturn(w, now, true); // needs you: hurry back
        ch = true;
      } else if (st !== w.lastStatus && mode !== "leaving") {
        // Status changed: the plan's final sit (now or after the current walk) decides again
        // while working, waits while blocked, and relaxes (idle pose) otherwise.
        const last = w.segs[w.segs.length - 1];
        if (last && last.kind === "stay" && last.place?.k === "seat" && (last.pose === "sit" || last.pose === "idle")) {
          last.pose = active(st) ? "sit" : "idle";
          if (st === "working") { last.t1 = decideAt(w, Math.max(last.t0, now)); last.next = "decide"; }
          else { last.t1 = Infinity; delete last.next; }
          ch = true;
        }
      }
    }
    // The Lamp style: no work, no reason to sit at the desk; and back to it when there is some.
    if (w && !w.held) {
      const s = current(w, now), rest = Sim.lounge && !active(st) && !Sim.leads.has(a.address);
      if (s?.mode === "lounge" && !rest) { planReturn(w, now, st === "blocked"); ch = true; }
      else if (rest && want && s?.mode === "working" && s.kind === "stay" && s.place?.k === "seat" && now >= (w.deskUntil ?? 0) && planLounge(w, now)) ch = true;
    }
    if (w && a.parent) {
      // A new helper: a team meeting. A new turn for one: its lead comes over to explain.
      const turn = a.turn ?? 0;
      if (w.turn == null ? !fresh : turn > w.turn) Sim.todo.set(a.address, { lead: a.parent, at: now, meet: w.turn == null || Boolean(Sim.todo.get(a.address)?.meet) });
      w.turn = turn;
    }
    if (w) w.lastStatus = st;
  }

  for (const [addr, w] of Sim.workers) {
    if (!w.of && !Sim.agents.has(addr) && !w.held && current(w, now)?.mode !== "leaving") { planLeave(w, now); ch = true; }
  }
  for (const [addr, id] of Sim.cards) {
    if (!Sim.agents.has(addr)) { closeOverlay(id); Sim.cards.delete(addr); }
  }
  if (pack.people?.sync(now, fresh)) ch = true;
  Sim.seeded = true;
  Sim.lastSync = now;
  if (advance(now)) ch = true;
  if (ch) bump();
  return ch;
}

// Makes the decisions whose time has come, and removes workers who left.
export function advance(now = Date.now()) {
  let ch = quakes(now);
  const shaking = Sim.quake && now < Sim.quake.t1;
  for (const [addr, w] of [...Sim.workers]) {
    for (let guard = 0; guard < 6; guard++) {
      const last = w.segs[w.segs.length - 1];
      if (!last) break;
      if (last.kind === "gone") {
        if (now >= last.t0) {
          Sim.workers.delete(addr);
          if (!w.of && !Sim.agents.has(addr)) Sim.closing.set(addr, now);
          ch = true;
        }
        break;
      }
      if (!last.next || last.t1 > now || w.held || shaking) break;
      let t = last.t1;
      if (w.of) {
        pack.people.decide(w, now - t > 60000 ? now : t, last.next);
        ch = true;
        continue;
      }
      if (last.next !== "decide") {
        if (now - t > 2000) t = now;
        if (last.next === "look" && w.job) lookFor(w, t); else nextTalk(w, t);
        ch = true;
        continue;
      }
      if (now - t > 60000) t = now; // missed a lot (asleep): decide from now
      const a = Sim.agents.get(addr);
      if (a?.status === "working") {
        if (t >= w.crazyAt && t >= w.cooldownUntil) planCrazy(w, t);
        else planBreak(w, t, pickBreak());
      } else planSeated(w, t);
      ch = true;
    }
  }
  for (const w of Sim.workers.values()) {
    const s = !w.held && current(w, now);
    if (s && s.pose === "instruct" && s.target && !Sim.agents.has(s.target)) { planReturn(w, now); ch = true; } // they left
  }
  if (!shaking && instructions(now)) ch = true;
  return ch;
}

// ---- what people can do ----

// In a game of ping-pong, from setting off to the table until the last word: nobody can send them
// anywhere else, or pick them up, until it is over.
export function inGame(addr, now = Date.now()) {
  if (Sim.paused?.players.includes(addr)) return true; // only until the disaster is over
  return Boolean(Sim.workers.get(addr)?.segs.some((s) => s.t1 > now && s.activity === "ping-pong"));
}

export function canAct(addr, now = Date.now()) {
  const w = Sim.workers.get(addr);
  if (!w || !agentOf(w) || w.held || inGame(addr, now)) return false;
  const m = current(w, now)?.mode;
  return m === "working" || m === "lounge" || m === "break" || m === "returning" || m === "crazy" || m === "instruct" || m === "training";
}

// Whether clicking the worker should open its agent.
export function canOpen(addr) {
  const w = Sim.workers.get(addr);
  return Boolean(w && !w.held && agentOf(w));
}

// Why a worker can't do this now, in a few words; null when they can.
export function cannot(addr, kind, now = Date.now()) {
  if (inGame(addr, now)) return "Wait until the ping-pong game is over";
  if (!canAct(addr, now)) return "Only while they are in the office and free";
  const w = Sim.workers.get(addr);
  if (w.of && pack.people.kinds.some(([k]) => k === kind)) return pack.people.cannot(w, kind, now);
  if (PLAY[kind]) {
    if (!PLAY[kind].every((x) => Sim.spots.has(x))) return "No room for this in the office right now";
    if (PLAY[kind].some((x) => spotTaken(w, now, x))) return "Someone is there already";
  }
  if (kind === "lunch" && freeSeat(now, "lunch", SEATS) < 0) return "The lunch table is full";
  if (kind === "read" && freeSeat(now, "couch", 2) < 0) return "The couch is full";
  if (kind === "coffee" && taken(w, now, "prep")) return "Someone is at the coffee machine";
  return null;
}

// From the agent window: a break (water, coffee, lunch, read, outside, or one of PLAY), or "desk".
// rival: who to play ping-pong with, see planPong.
export function action(addr, kind, now = Date.now(), rival = null) {
  if (cannot(addr, kind, now)) return false;
  if (rival && rival !== "solo" && opponents(addr, now).find((o) => o.addr === rival)?.no !== null) return false;
  const w = Sim.workers.get(addr);
  if (w.of && pack.people.kinds.some(([k]) => k === kind)) pack.people.act(w, kind, now);
  else if (kind === "desk") { planReturn(w, now); w.deskUntil = now + 60000; }
  else planBreak(w, now, kind, true, rival);
  bump();
  return true;
}

// Picked up: frozen where they were, dangling, until dropped.
export function lift(addr, now = Date.now()) {
  const w = Sim.workers.get(addr);
  if (!w || !canAct(addr, now)) return false;
  const s = current(w, now);
  const place = placeAt(w, now);
  w.segs = [{ kind: "stay", t0: now, t1: Infinity, place, pose: "lifted", out: false, mode: "held", activity: null, clockedIn: s?.clockedIn ?? true }];
  w.held = true;
  bump();
  return true;
}

// Let go at `at` (where the feet were), landing on `floor` (the nearest walkable spot).
export function drop(addr, at, floor, now = Date.now()) {
  const w = Sim.workers.get(addr);
  if (!w) return;
  w.held = false;
  const p = new Plan(w, now, at);
  p.set({ mode: "returning", out: false, activity: null });
  p.stay(50, "lifted");
  p.go(floor, { ms: 240, pose: "stand" });
  p.stay(260, "stand");
  const stays = agentOf(w) && (w.of || wantAgent(agentOf(w)));
  if (stays) toSeat(p, w);
  p.commit();
  if (!stays) planLeave(w, p.t);
  bump();
}

// Debug/test switches (palette commands).
export function toggleDebugWalk() { Sim.debugWalk = !Sim.debugWalk; bump(); }
export function testDisaster(kind) { if (!Sim.quake) { startQuake(Date.now(), kind, true); bump(); } }
export function toggleCrazyTest() {
  Sim.crazyScale = Sim.crazyScale === 1 ? 0.1 : 1;
  const now = Date.now();
  for (const w of Sim.workers.values()) {
    const a = Sim.agents.get(w.addr);
    w.cooldownUntil = 0;
    if (a?.status === "working") startStretch(w, a, now);
  }
  bump();
  return Sim.crazyScale !== 1;
}

// ---- names ----
// What the person named it (`label`, worked out in main.js from pane, space and tab names), else
// what the program calls its work, like the stock agents list.

const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]️?(?=\s)|(?!(?:\p{Emoji}️|[#*]⃣))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();
// With a cast of a pack (pack.js) everyone goes by their character's name; `realName` is the agent's own.
export const agentName = (a) => (a && pack.castName(a.address)) || realName(a);
export function realName(a) {
  if (!a) return "";
  if (a.label || a.pane_name) return a.label || a.pane_name;
  const live = clean(a.title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((a.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const prog = a.program?.name;
  const telling = live && live !== a.address && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== a.program?.key;
  if (telling) return live;
  return /^\d+$/.test(a.tab_name ?? "") ? `${a.space_name} · ${a.tab_name}` : a.tab_name || a.space_name || a.address;
}
