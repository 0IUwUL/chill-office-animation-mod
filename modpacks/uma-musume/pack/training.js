// What the trainees do all day (cast "Trainers", see cast.js): each one belongs to an agent, her trainer. They are
// extra people in sim.js: workers with `of`, whose timelines are planned here.
//
// A day: she comes in a moment after her trainer, with or without work, says hello, then mostly goes training and
// comes back. She stays as long as her trainer does.
// Every plan ends in a segment with a mark (next: "way", "session", ...), and decide() goes on from there. All that
// happens outside is planned once she is outside, so nothing before it can shift it: lanes stay hers alone, and
// two who race keep the same times.
import { Sim, Plan, current, rand, ref, home, statusOf, active, newWorker, standUp, toSeat, planArrive, planSeated, planLeave,
  planReturn, planBreak, freeSeat, taken, spotTaken, inGame, realName, SEATS, PUNCH_MS, clockText } from "../../sim.js";
import { tripUnits } from "../../geometry.js";
import { training, traineeOf } from "./cast.js";
import * as L from "./lines.js";

const KINDS = [
  ["speed", "Speed", "Sprint laps at the track"],
  ["stamina", "Stamina", "Swim at the beach"],
  ["power", "Power", "Pull a tire at the track"],
  ["guts", "Guts", "Run through the sand"],
  ["wisdom", "Wisdom", "Study a book beside the trainer"],
];
const PLACE = { speed: "track", power: "track", sprint: "track", stamina: "beach", guts: "beach" };
const OTHER = { speed: "power", power: "speed", stamina: "guts", guts: "stamina" }; // the second kind of the same place
// Lanes: which part of a place a kind needs, and how many fit there.
const AREA = { speed: "run", sprint: "run", power: "tire", stamina: "swim", guts: "sand", stretch: "side", cheer: "side" };
const LANES = { run: 4, tire: 2, swim: 3, sand: 3, side: 6 };
// Energy, 0-100: what a session costs, and what a ms of each kind of rest gives (a break +25, lunch +45).
const COST = { speed: 18, power: 22, stamina: 20, guts: 22, wisdom: 8, sprint: 10 };
const REST = { water: 25 / 3300, coffee: 25 / 2600, lunch: 45 / 7500, read: 25 / 10000, outside: 25 / 5000, arcade: 25 / 6500,
  feed: 25 / 3200, pet: 25 / 3400, waterplant: 25 / 3200, "ping-pong": 25 / 10000 };
const STANDING = 1.3 / 1000;
const TIRED = 25;
const WAY = 2500; // from the door to the track or the beach
const SAY = 2500;
const LATE = 4000; // a decision nobody looked in time for is made for now instead

const girls = new Map(); // agent address -> what we know about its trainee, see fresh state in sync()
const met = new Map(); // "address|address" -> { next: when these two may do something together, seen }
let clock = 0; // the time of the last sync

const keyOf = (addr) => `${addr}~uma`;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const chance = (p) => Math.random() < p;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const outside = (s) => Boolean(s?.out && s.mode === "training"); // at a training place, or on the way
const commit = (p) => { p.commit(); return true; };

// One of these lines, but not one she said lately; now and then one that only she would say. {}: her short name.
function say(h, list, own) {
  const mine = L.OWN[h.id] ?? {}, special = own && chance(0.25) && mine[own]?.[0];
  const fresh = list.filter((x) => !h.said.includes(x));
  const line = special && !h.said.includes(special) ? special : pick(fresh.length ? fresh : list);
  h.said = [...h.said, line].slice(-6);
  return line.replace("{}", mine.nick ?? "you");
}

// ---- energy: worked out from the timeline (h.v at the time h.t, and what the segments did since) ----

const resting = (s) => s.out || (s.use && s.use !== "fridge" && s.use !== "micro") || ["drink", "eat", "read"].includes(s.pose);
function perMs(s) {
  if (s.burn) return -s.burn;
  if (s.kind !== "stay") return 0;
  if (s.mode === "break") return s.activity === "chat" ? STANDING : resting(s) ? REST[s.activity] ?? 0 : 0;
  return s.mode === "working" || AREA[s.activity] === "side" ? STANDING : 0;
}
function energyAt(w, t) {
  const h = girls.get(w.of);
  if (!h) return w.v ?? 100; // on her way home for good
  let v = h.v;
  for (const s of w.segs) {
    const ms = Math.min(s.t1, t) - Math.max(s.t0, h.t);
    if (ms > 0) v = clamp(v + perMs(s) * ms, 0, 100);
  }
  return v;
}
function settle(w, t) {
  const h = girls.get(w.of);
  if (h && t > h.t) { h.v = w.v = energyAt(w, t); h.t = t; }
}

// Before planning from t on: whatever she did last goes on until then, so that the timeline has no gaps.
function upTo(w, t) {
  settle(w, t);
  const last = w.segs[w.segs.length - 1];
  if (last && last.t1 < t) last.t1 = t;
}

// ---- in the office ----

function settleDown(w, t) {
  const p = new Plan(w, t);
  p.set({ mode: "returning", activity: null });
  toSeat(p, w);
  return commit(p);
}

// She says something, then her trainer answers (says() reads `reply`).
const talk = (p, text, reply) => p.stay(2400, "stand", { text }).stay(SAY, "stand", { reply });

// Back at the desk. Called by sim.js too, whenever a plan of its own ends there.
function tail(p, w) {
  const h = girls.get(w.of), status = statusOf(w);
  if (!h || !status) { p.stay(3000, "stand", { next: "decide" }); return; }
  const asked = h.asked && h.want === "wisdom" && status !== "blocked";
  const { news } = h;
  h.news = null;
  if (!h.greeted) {
    h.greeted = true;
    talk(p, say(h, L.GREET.find(([until]) => new Date(p.t).getHours() < until)[1]), say(h, L.HELLO));
  } else if (news && status !== "blocked") {
    if (news.praise) talk(p, say(h, news.lines), say(h, L.PRAISE)); else p.stay(2400, "stand", { text: say(h, news.lines) });
  }
  if (asked) { study(p, h); return; }
  if (status === "blocked") { p.stay(3000, "stand", { text: say(h, L.WORRY) }).stay(rand(2000, 5000), "stand", { next: "decide" }); return; }
  const work = status === "working", ms = rand(4000, 9000) * Sim.crazyScale;
  const pose = pick(["stand", "stand", "stand", work ? "stand" : "idle", work ? "drink" : "idle"]);
  const talks = pose !== "drink" && ms > 3500 && chance(0.4);
  if (talks) p.stay(SAY, pose, { text: work ? say(h, L.HOME, "home") : say(h, L.QUIET) });
  p.stay(Math.max(800, talks ? ms - SAY : ms), pose, { next: "decide", ...(pose === "drink" ? { bubble: "drink" } : {}) });
}

// A training session in parts of about 6 s, every other one with a word.
function session(p, h, kind, ms, pose, extra, next, burn = COST[kind] / ms) {
  const n = Math.max(1, Math.round(ms / 6000)), quiet = Math.floor(rand(0, 2)), end = p.t + ms;
  for (let i = 1; i <= n; i++) {
    const until = i === n ? end : end - ms + ((i + rand(-0.15, 0.15)) * ms) / n;
    p.stay(until - p.t, pose, { ...extra, burn, text: i % 2 === quiet ? say(h, L.WORDS[kind], kind) : null, ...(i === n ? { next } : {}) });
  }
  h.last = kind;
}

function study(p, h) {
  h.asked = false;
  p.go(home(p.w));
  p.set({ mode: "training", activity: "wisdom", carry: null });
  session(p, h, "wisdom", rand(15000, 25000), "read", { doing: "studying" }, "studied");
}

// A break by herself (sim.js plans it): one that is possible now, and not the same as last time.
function takeBreak(w, h, t, energy) {
  const free = (k, ...spots) => spots.every((s) => Sim.spots.has(s) && !spotTaken(w, t, s)) && k;
  const table = freeSeat(t, "lunch", SEATS) >= 0;
  const kinds = energy < TIRED && table && h.pause !== "lunch" ? ["lunch"]
    : ["water", "outside", !taken(w, t, "prep") && "coffee", freeSeat(t, "couch", 2) >= 0 && "read", table && energy < 60 && "lunch",
      ...["arcade", "feed", "pet", "waterplant"].map((k) => free(k, k)), energy > 40 && chance(0.4) && free("pingpong", "pongA", "pongB")];
  h.pause = pick(kinds.filter((k) => k && k !== h.pause));
  planBreak(w, t, h.pause);
}

// What to train next: not the same as last time, and rather where somebody is already, most of all a special friend.
function pickKind(w, h, t) {
  const pool = KINDS.map(([k]) => k).filter((k) => k !== h.last), there = [];
  for (const o of Sim.workers.values()) {
    const s = o !== w && o.of ? current(o, t) : null, place = outside(s) && (s.ground ?? PLACE[s.activity]);
    if (place) there.push({ place, special: specialPair(w, o) });
  }
  const to = there.find((x) => x.special)?.place ?? (there.length ? pick(there).place : null);
  if (to && chance(there.some((x) => x.special) ? 0.85 : 0.5)) return pick(pool.filter((k) => PLACE[k] === to));
  return pick(pool);
}
const sessions = (energy) => 1 + Math.floor(rand(0, energy > 70 ? 3 : energy > 45 ? 2 : 1));

function atHome(w, h, t) {
  const status = statusOf(w), energy = energyAt(w, t);
  h.asked = false;
  if (status === "blocked") { settleDown(w, t); return; }
  if (energy < TIRED || (!h.waits && chance(energy > 70 ? 0.15 : energy > 45 ? 0.2 : 0.35))) { h.waits = 0; takeBreak(w, h, t, energy); return; }
  // Ready to go, but her trainer is away from the desk: she waits a little for her plan.
  if (h.waits < 3 && !canBrief(w, t)) {
    const p = new Plan(w, t), ms = rand(3000, 5000) * Sim.crazyScale;
    p.stay(ms, "stand", { next: "decide", text: h.waits++ ? null : say(h, L.PLAN.wait) });
    p.commit();
    return;
  }
  h.waits = 0;
  h.left = sessions(energy);
  goTo(w, h, t, pickKind(w, h, t));
}

function studyNow(w, h, t, brief) {
  const p = new Plan(w, t);
  p.set({ mode: "returning", activity: null, out: false, brief });
  standUp(p, w);
  if (brief) briefing(p.set({ mode: "training", activity: "wisdom", carry: null, panic: false }), w, h, t, "wisdom", h.asked);
  study(p, h);
  p.commit();
}

// ---- the training plan ----

// Her trainer has a moment: at the desk, or in the break room without work (V2).
function canBrief(w, t) {
  const boss = Sim.workers.get(w.of), b = boss && !boss.held && current(boss, t);
  if (!b || w.held || Sim.quake || inGame(boss.addr, t) || Sim.todo.has(boss.addr)) return false;
  return b.kind === "stay" && !b.out && (b.mode === "lounge" || (b.mode === "working" && b.place?.k === "seat"));
}

// Before she goes: her trainer gets up and stands beside her with the clipboard, says what to train and how, she nods and
// answers, and gets the plan to take along. The same words at the same times in both timelines; `brief` marks them, so
// that apart() notices when one of the two is called away. quick: the person sent her, so without the details.
function briefing(p, w, h, t, kind, quick) {
  const boss = Sim.workers.get(w.of), q = new Plan(boss, t), plan = L.PLAN[kind];
  standUp(q.set({ brief: true }), boss);
  q.set({ mode: "instruct", activity: "brief", out: false, carry: null, doing: "planning" });
  p.go(home(w));
  q.go({ k: "aisle", a: w.of });
  const start = Math.max(p.t + (quick ? 900 : 2000), q.t + 250), ask = say(h, L.PLAN.ask);
  p.stay(start - p.t, "stand", { text: ask });
  q.stay(start - q.t, "stand");
  const both = (ms, his, hers) => { q.stay(ms, ...his); p.stay(ms, ...hers); };
  both(2100, ["instruct", { bubble: "plan", text: say(h, plan.what) }], ["listen"]);
  if (!quick) {
    both(2700, ["instruct", { bubble: "plan", text: say(h, plan.how) }], ["listen"]);
    both(2000, ["instruct"], ["stand", { text: say(h, plan.yes) }]);
  }
  both(1500, ["give", { bubble: "plan", text: say(h, L.PLAN.give) }], ["stand"]);
  p.set({ carry: "plan" });
  both(1600, ["stand"], ["cheer", { text: say(h, L.PLAN.off[kind] ?? L.OFF[PLACE[kind]]) }]);
  p.set({ brief: false });
  q.set({ brief: false }).stay(1900, "wave", { text: say(h, L.PLAN.luck[kind] ?? L.LUCK) });
  q.set({ mode: "returning", activity: null, doing: undefined });
  toSeat(q, boss);
  q.commit();
}

// One of the two was called away (or carried off) in the middle of it: she goes with what she has heard, or her trainer goes back.
function apart(now) {
  let changed = false;
  const inIt = (w) => Boolean(w && !w.held && current(w, now)?.brief);
  for (const w of Sim.workers.values()) {
    if (!inIt(w) || inIt(Sim.workers.get(w.of ?? keyOf(w.addr)))) continue;
    if (!w.of) planReturn(w, now);
    else if (girls.has(w.of)) goTo(w, girls.get(w.of), now, current(w, now).activity, false);
    else continue;
    changed = true;
  }
  return changed;
}

// ---- outside: the track and the beach ----

// Off to a training, with a plan from her trainer if there is time for it; from outside straight on, without coming in first.
function goTo(w, h, t, kind, brief = canBrief(w, t)) {
  h.want = kind;
  h.tries = 0;
  h.rest = null;
  const s = current(w, t), p = new Plan(w, t);
  if (s.out) brief = false;
  if (kind === "wisdom") { studyNow(w, h, t, brief); return; }
  if (!s.out) standUp(p.set({ brief }), w);
  p.set({ mode: "training", activity: kind, carry: null, panic: false });
  if (!s.out) {
    if (brief) { briefing(p, w, h, t, kind, h.asked); p.go({ k: "lobby" }); }
    else p.stay(1500, "stand", { text: say(h, L.OFF[PLACE[kind]]) }).go({ k: "lobby" }, { reply: say(h, L.LUCK) });
    p.go({ k: "door" });
    p.set({ out: true, carry: null });
  }
  p.stay(WAY, "walk", { ground: null, next: "way" });
  p.commit();
}

// The lanes of this part of a place that nobody else needs before t1; hers alone when she can stay in it.
// me: she, and who else will make room. not: more lanes to leave out.
function freeLanes(ground, area, t0, t1, me, not = []) {
  const used = new Set(not);
  let own = -1; // she stays in the one she has
  for (const w of Sim.workers.values()) {
    const last = w.segs[w.segs.length - 1];
    for (const s of w.segs) {
      if (!s.out || s.ground !== ground || AREA[s.activity] !== area || s.t0 >= t1 || (s.t1 <= t0 && s !== last)) continue;
      if (me.includes(w)) { if (w === me[0]) own = s.lane; } else used.add(s.lane);
    }
  }
  return own >= 0 && !used.has(own) ? [own] : [...Array(LANES[area]).keys()].filter((i) => !used.has(i));
}
const freeLane = (...where) => pick(freeLanes(...where)) ?? -1;

// What every segment at a place says: who is where, since when and until when.
const spot = (ground, lane, t0, t1, w = null) => ({ ground, lane, from: t0, till: t1, with: w?.addr ?? null, text: null });

// On the sidelines for a while. words: [ms, text or null] one after the other. False when it is full there.
function aside(w, h, t, ground, kind, words, next, partner = null, own = null) {
  const ms = words.reduce((n, [x]) => n + x, 0), lane = own ?? freeLane(ground, "side", t, t + ms, [w]);
  if (lane < 0) return false;
  const p = new Plan(w, t), s = current(w, t);
  if (s.burn && s.activity === h.want && s.till - t > 3000) h.rest = { ms: Math.max(6000, s.till - t), burn: s.burn }; // the session she leaves for this
  p.set({ mode: "training", activity: kind, out: true });
  words.forEach(([x, text], i) => p.stay(x, "walk", { ...spot(ground, lane, t, t + ms, partner), text, ...(i === words.length - 1 ? { next } : {}) }));
  return commit(p);
}

// She is there and free. mark: "way" just arrived, "session" one is finished, "again" back from the sidelines.
function atPlace(w, h, t, mark) {
  if (mark === "session") { h.trained++; h.left--; h.done = h.last; h.asked = false; h.rest = null; }
  const status = statusOf(w), energy = energyAt(w, t), ground = PLACE[h.want];
  if (status === "blocked" || (!h.asked && (h.left <= 0 || energy < TIRED))) { comeBack(w, h, t); return; }
  if (mark === "session") {
    h.want = OTHER[h.want];
    h.tries = 0;
    if (chance(0.4) && aside(w, h, t, ground, "stretch", [[rand(4000, 6000), say(h, L.WORDS.stretch, "stretch")]], "again")) return;
  }
  const ms = h.rest?.ms ?? rand(25000, 45000);
  let lane = freeLane(ground, AREA[h.want], t, t + ms, [w]);
  if (lane < 0 && h.tries++ < 3) {
    const cheers = chance(0.5);
    if (aside(w, h, t, ground, cheers ? "cheer" : "stretch", [[3000, say(h, L.FULL)], [3000, cheers ? say(h, L.WORDS.cheer) : null]], "again")) return;
  }
  if (lane < 0) { h.want = OTHER[h.want]; h.rest = null; lane = freeLane(ground, AREA[h.want], t, t + ms, [w]); }
  if (lane < 0) { comeBack(w, h, t); return; }
  const p = new Plan(w, t);
  p.set({ mode: "training", activity: h.want, out: true });
  session(p, h, h.want, ms, "walk", spot(ground, lane, t, t + ms), "session", h.rest?.burn);
  h.rest = null;
  p.commit();
}

// Home to her trainer. hurry: they need her.
function comeBack(w, h, t, hurry = false) {
  const s = current(w, t), p = new Plan(w, t, { k: "door" });
  if (hurry && s.ground) p.set({ activity: s.activity === "sprint" ? "speed" : s.activity }).stay(1500, "walk", { ...spot(s.ground, s.lane, s.from, t + 1500), text: say(h, L.SORRY) });
  h.news = hurry || !(h.done || h.tries) ? null : { lines: L.RESULT[h.done ?? "none"], praise: Boolean(h.done) };
  h.done = null;
  p.set({ mode: "training", activity: null, out: true });
  p.stay(hurry ? 900 : 2200, "walk", { ground: null, back: true });
  p.set({ mode: "returning", out: false });
  p.go({ k: "lobby" });
  p.go(home(w), { fast: hurry, text: say(h, hurry ? L.COMING : L.BACK) });
  toSeat(p, w, hurry);
  p.commit();
}

// ---- together ----

const PAIRS = new Map(L.PAIRS.map((x) => [x.ids.join(), x]));
const idOf = (w) => girls.get(w.of)?.id;
const specialPair = (a, b) => PAIRS.get(`${idOf(a)},${idOf(b)}`) ?? PAIRS.get(`${idOf(b)},${idOf(a)}`) ?? null;

// A friendly race side by side, over at the same moment.
function race(a, b, t, words) {
  const ms = rand(10000, 14000), la = freeLane("track", "run", t, t + ms, [a, b]), lb = freeLane("track", "run", t, t + ms, [b, a], [la]);
  if (la < 0 || lb < 0) return false;
  const first = Math.floor(rand(0, 2)), slot = (ms - 4000) / words.length;
  const plan = [[1200, "ready?", null], [900, null, "go!"], ...words.map((x, i) => [slot, i % 2 ? null : x, i % 2 ? x : null]),
    [1900, pick(first ? L.LOST : L.WON), pick(first ? L.WON : L.LOST)]];
  [[a, b, la], [b, a, lb]].forEach(([w, o, lane], me) => {
    const h = girls.get(w.of), p = new Plan(w, t);
    p.set({ mode: "training", activity: "sprint", out: true });
    plan.forEach(([x, ...texts], i) => p.stay(x, "walk", { ...spot("track", lane, t, t + ms, o), text: texts[me], burn: COST.sprint / ms, ...(i === plan.length - 1 ? { next: "session" } : {}) }));
    p.commit();
    h.want = h.last = "speed";
    h.rest = null;
  });
  return true;
}

// Both on the sidelines, taking turns.
const turns = (words, me) => words.map((x, i) => [2400, i % 2 === me ? x : null]);
function chat(a, b, t, ground, words) {
  const ms = words.length * 2400, la = freeLane(ground, "side", t, t + ms, [a, b]), lb = freeLane(ground, "side", t, t + ms, [b, a], [la]);
  if (la < 0 || lb < 0) return false;
  const [ha, hb] = [a, b].map((w) => girls.get(w.of));
  ha.tries = hb.tries = 0;
  aside(a, ha, t, ground, "stretch", turns(words, 0), "again", b, la);
  return aside(b, hb, t, ground, "stretch", turns(words, 1), "again", a, lb);
}

// a stops to cheer for b, who goes on, and says thanks.
function cheerFor(a, b, t, ground) {
  const h = girls.get(a.of);
  if (!aside(a, h, t, ground, "cheer", [[2600, say(h, L.WORDS.cheer)], [2200, null], [2600, say(h, L.WORDS.cheer)]], "again", b)) return false;
  label(b, t + 2600, t + 4800, { text: pick(L.THANKS) });
  return true;
}

// Adds something to what is planned between two times, without moving any of it.
function label(w, t0, t1, extra) {
  w.segs = w.segs.flatMap((s) => {
    const from = Math.max(s.t0, t0), to = Math.min(s.t1, t1);
    if (from >= to) return [s];
    return [{ ...s, t1: from, next: undefined }, { ...s, t0: from, t1: to, ...extra, next: to < s.t1 ? undefined : s.next }, { ...s, t0: to }].filter((x) => x.t1 > x.t0);
  });
}

// a comes over to b's desk for a chat.
function chatAtDesk(a, b, t, words) {
  const R = ref(), way = tripUnits(R, home(b), { k: "lobby" });
  const beside = { k: "mid", from: home(b), to: { k: "lobby" }, f: Math.min(0.9, 20 / Math.max(1, way)) }; // a step away from her
  const plans = [[a, b], [b, a]].map(([w, o]) => {
    const p = new Plan(w, t), extra = { with: o.addr, doing: `chatting with ${name(o)}` };
    standUp(p, w);
    p.set({ mode: "break", activity: "chat" });
    if (w === a) p.go(beside, extra);
    return { w, p, extra };
  });
  const start = Math.max(...plans.map(({ p }) => p.t)) + 300;
  plans.forEach(({ w, p, extra }, me) => {
    p.stay(start - p.t, "stand", extra);
    for (const [ms, text] of turns(words, me)) p.stay(ms, "stand", { ...extra, text });
    p.set({ mode: "returning", activity: null });
    toSeat(p, w);
    p.commit();
  });
  return true;
}

// Whoever finds no seat gets water instead (sim.js), then there is nothing to talk about.
function lunchTogether(a, b, t, words) {
  planBreak(a, t, "lunch");
  planBreak(b, t, "lunch");
  const [x, y] = [a, b].map((w) => w.segs.find((s) => s.t0 >= t && s.pose === "eat"));
  const from = Math.max(x?.t0 ?? 0, y?.t0 ?? Infinity) + 300, slot = Math.min(2200, (Math.min(x?.t1 ?? 0, y?.t1 ?? 0) - from) / words.length);
  if (slot > 1200) words.forEach((text, i) => label(i % 2 ? b : a, from + i * slot, from + (i + 1) * slot, { text }));
  return true;
}

// Two who are at the same place with a moment for each other: what they do. False when there is no room for it.
function meet(a, b, t, ground, pair, m) {
  const words = (kind, list) => (m.words = pick((pair?.[kind] ?? list).filter((x, _, all) => x !== m.words || all.length === 1))); // not what they said last time
  if (ground === "office") {
    const hungry = energyAt(a, t) < 75 && energyAt(b, t) < 75 && [a, b].every((w) => girls.get(w.of).pause !== "lunch") && freeSeat(t, "lunch", SEATS - 1) >= 0;
    if (hungry && chance(pair?.lunch ? 0.7 : 0.4)) {
      for (const w of [a, b]) girls.get(w.of).pause = "lunch";
      return lunchTogether(a, b, t, words("lunch", L.CHAT.lunch));
    }
    const table = ["pongA", "pongB"].every((s) => Sim.spots.has(s) && !spotTaken(a, t, s) && !spotTaken(b, t, s));
    if (table && chance(0.25)) { planBreak(a, t, "pingpong", false, b.addr); return true; }
    return chatAtDesk(a, b, t, words("talk", L.CHAT.office));
  }
  const fit = energyAt(a, t) > TIRED && energyAt(b, t) > TIRED;
  if (ground === "track" && fit && chance(pair?.like === "rivals" ? 0.8 : 0.6) && race(a, b, t, words("race", L.RACE))) return true;
  const busy = [a, b].filter((w) => { const s = current(w, t); return s.burn && s.till - t > 9000; });
  if (busy.length && chance(0.4)) { const runner = pick(busy); return cheerFor(runner === a ? b : a, runner, t, ground); }
  return chat(a, b, t, ground, words("talk", L.CHAT[ground]));
}

// Whether she has a moment for somebody, and where: "office", "track", "beach" or null.
function freeAt(w, t) {
  const s = current(w, t);
  if (w.held || !s || s.with || s.t1 <= t || statusOf(w) === "blocked" || inGame(w.addr, t)) return null;
  if (t < girls.get(w.of).social) return null;
  if (outside(s)) return s.ground && s.activity !== "sprint" ? s.ground : null;
  return s.kind === "stay" && s.mode === "working" && s.next === "decide" ? "office" : null;
}

// Every pair that is at the same place gets a chance every 20-40 s; special pairs always take it.
function meetings(now) {
  const list = [...Sim.workers.values()].filter((w) => w.of && girls.has(w.of)).map((w) => ({ w, at: freeAt(w, now) })).filter((x) => x.at);
  let changed = false;
  for (const x of list) for (const y of list) {
    if (x.w.of >= y.w.of || !x.at || x.at !== y.at) continue;
    const key = `${x.w.of}|${y.w.of}`, m = met.get(key) ?? { next: 0, seen: 0 };
    // Just met: not in the first moment, but at home they only have a few seconds.
    if (now - m.seen > 3000) m.next = Math.max(m.next, now + (x.at === "office" ? rand(0, 2500) : rand(4000, 12000)));
    m.seen = now;
    met.set(key, m);
    if (now < m.next) continue;
    m.next = now + rand(20000, 40000);
    const pair = specialPair(x.w, y.w);
    if (!pair && !chance(0.35)) continue;
    const [a, b] = pair ? (idOf(x.w) === pair.ids[0] ? [x.w, y.w] : [y.w, x.w]) : chance(0.5) ? [x.w, y.w] : [y.w, x.w];
    if (!meet(a, b, now, x.at, pair, m)) continue;
    for (const w of [a, b]) girls.get(w.of).social = now + (pair ? rand(25000, 40000) : rand(40000, 60000));
    x.at = y.at = null;
    changed = true;
  }
  return changed;
}

// ---- keeping up with the trainers ----

// Those whose partner in a race or a chat has gone go on with their own things.
function letDown(now) {
  let changed = false;
  for (const w of Sim.workers.values()) {
    const h = girls.get(w.of), s = h && !w.held && current(w, now);
    if (!s?.with || s.activity === "cheer" || s.t1 <= now) continue;
    if (Sim.workers.get(s.with)?.segs.some((x) => x.with === w.addr && x.t1 > now)) continue;
    if (outside(s)) atPlace(w, h, now, "again"); else settleDown(w, now);
    changed = true;
  }
  return changed;
}

// The mark at the end of a plan was reached.
function decide(w, t, next) {
  const h = girls.get(w.of), at = clock - t > LATE ? clock : t;
  upTo(w, at);
  if (!h || !statusOf(w)) { planLeave(w, at); return; }
  if (next === "way" || next === "session" || next === "again") atPlace(w, h, at, next);
  else if (next === "studied") { h.trained++; h.news = { lines: L.RESULT.wisdom, praise: chance(0.5) }; settleDown(w, at); }
  else atHome(w, h, at);
}

// Her trainer needs the person at the keyboard: she drops everything and comes to look.
function call(w, h, s, now) {
  upTo(w, now);
  h.news = null;
  h.asked = false;
  if (outside(s)) comeBack(w, h, now, true); else planReturn(w, now, true);
}

// She was on her way out, but her trainer is back.
function turnBack(w, h, now) {
  upTo(w, now);
  const p = new Plan(w, now);
  p.set({ mode: "arriving", activity: null });
  h.news = { lines: L.STILL };
  if (!p.st.clockedIn) {
    p.go({ k: "clock" });
    p.stay(PUNCH_MS, "punch", { bubble: "in", stamp: clockText(p.t) });
    p.set({ clockedIn: true });
  }
  toSeat(p, w);
  p.commit();
}

function sendHome(w, now) { upTo(w, now); planLeave(w, now); }

function sync(now, fresh) {
  clock = now;
  let changed = false;
  if (!training()) {
    for (const [key, w] of Sim.workers) if (w.of) { Sim.workers.delete(key); changed = true; }
    girls.clear();
    met.clear();
    return changed;
  }
  for (const a of Sim.agents.values()) if (lookAfter(a, now, fresh)) changed = true;
  for (const w of Sim.workers.values()) {
    // Her agent is gone, or a helper now.
    if (!w.of || girls.has(w.of) && Sim.agents.has(w.of)) continue;
    const s = current(w, now);
    if (!w.held && s && s.mode !== "leaving") { sendHome(w, now); changed = true; }
  }
  for (const addr of girls.keys()) if (!Sim.agents.has(addr)) forget(addr);
  if (apart(now)) changed = true;
  if (letDown(now)) changed = true;
  if (!Sim.quake && meetings(now)) changed = true;
  return changed;
}
function forget(addr) {
  girls.delete(addr);
  for (const key of met.keys()) if (key.split("|").includes(addr)) met.delete(key);
}

// One agent and its trainee. True when something changed.
function lookAfter(a, now, fresh) {
  const who = traineeOf(a.address), key = keyOf(a.address);
  let w = Sim.workers.get(key), h = girls.get(a.address), changed = false;
  if (!who) { if (h) forget(a.address); return false; }
  if (!h) {
    h = {
      id: who.id, v: 100, t: now, trained: 0, // energy v at time t; finished sessions
      start: null, wait: 0, // since when her trainer is in, how long after that she comes
      want: null, left: 0, tries: 0, asked: false, // this trip: what to train, sessions left, waits for a lane, sent by the person
      last: null, done: null, pause: null, // last training begun, last one finished on this trip, last break
      rest: null, social: 0, // what is left of a session broken off for somebody; no more of that before this time
      greeted: false, news: null, called: false, said: [], waits: 0, // news: what to tell when back home
    };
    girls.set(a.address, h);
  } else if (h.id !== who.id) { Object.assign(h, { id: who.id, v: 100, t: now, trained: 0, said: [] }); changed = true; }
  const boss = Sim.workers.get(a.address), at = boss && current(boss, now), away = !at || at.mode === "leaving";
  if (away) h.start = null;
  else if (h.start == null && at.mode !== "arriving") { h.start = now; h.wait = rand(8000, 15000); }
  if (!w) {
    if (h.start == null || Sim.quake || !(fresh || now >= h.start + h.wait * Sim.crazyScale)) return changed;
    w = newWorker(key, a.address);
    w.who = who;
    Object.assign(h, { v: fresh ? rand(50, 95) : 100, t: now, greeted: fresh, news: null, called: false, want: null, asked: false, done: null });
    if (fresh) planSeated(w, now); else planArrive(w, now);
    return true;
  }
  w.who = who;
  settle(w, now);
  const s = current(w, now);
  if (w.held || !s) return changed;
  if (away) { if (s.mode === "leaving") return changed; sendHome(w, now); return true; }
  if (s.mode === "leaving") {
    if (s.out) return changed;
    turnBack(w, h, now);
    return true;
  }
  if (a.status !== "blocked" && h.called) {
    h.called = false;
    if (a.status === "working" && s.mode === "working") { h.news = { lines: L.RELIEF }; upTo(w, now); settleDown(w, now); return true; }
  }
  if (Sim.quake || ["panic", "arriving"].includes(s.mode) || inGame(w.addr, now)) return changed;
  if (a.status === "blocked" && !h.called) { h.called = true; call(w, h, s, now); return true; }
  return changed;
}

// ---- the agent window ----

function cannot(w, kind, now) {
  const s = current(w, now), ground = PLACE[kind];
  if (!girls.has(w.of)) return "She is on her way home";
  if (statusOf(w) === "blocked") return "Her trainer needs you first";
  if (Sim.quake) return "Not during a disaster";
  if (s?.mode === "training" && (s.activity === "sprint" ? "speed" : s.activity) === kind) return "Training already";
  if (energyAt(w, now) < 10) return "Too tired: let her rest first";
  return ground && !freeLanes(ground, AREA[kind], now, now + 1, [w]).length ? "All lanes are taken" : null;
}

function act(w, kind, now) {
  const h = girls.get(w.of);
  if (!h) return;
  upTo(w, now);
  const s = current(w, now);
  h.asked = true;
  h.left = sessions(energyAt(w, now));
  if (outside(s) && s.ground && s.ground === PLACE[kind]) { h.want = kind; h.tries = 0; h.rest = null; atPlace(w, h, now, "again"); }
  else if (outside(s) && kind === "wisdom") { h.want = kind; comeBack(w, h, now); } // tail() goes on with the book
  else goTo(w, h, now, kind);
  apart(now);
  letDown(now);
}

const DOING = { speed: "sprinting at the track", power: "pulling a tire at the track", stamina: "swimming at the beach", guts: "running through the sand", wisdom: "studying" };
function doing(w, s) {
  const mate = s.with && Sim.workers.has(s.with) ? name(Sim.workers.get(s.with)) : null;
  if (w.held) return "in the air";
  if (outside(s)) {
    if (!s.ground) return s.back ? "on her way back" : "on the way out";
    const at = s.ground === "track" ? "at the track" : "at the beach";
    if (s.activity === "sprint") return `racing ${mate ?? "somebody"} ${at}`;
    if (s.activity === "stretch") return mate ? `chatting with ${mate} ${at}` : `stretching ${at}`;
    if (s.activity === "cheer") return `cheering ${mate ? `for ${mate} ` : ""}${at}`;
    return DOING[s.activity];
  }
  if (s.brief) return "getting her training plan";
  if (s.mode === "training") return s.kind === "move" || s.activity !== "wisdom" ? `off to the ${PLACE[s.activity]}` : DOING.wisdom;
  if (s.mode === "working") return statusOf(w) === "blocked" ? "waiting with her trainer" : "at her trainer's desk";
  if (s.mode === "returning") return "on her way back";
  if (s.mode === "arriving") return "coming in";
  if (s.mode === "leaving") return "going home";
  return s.doing ?? (s.mode === "panic" ? "panicking" : "on a break");
}

// place: also while she is on the way there. kind: as the buttons call it.
const BUTTON = { sprint: "speed", "ping-pong": "pingpong", chat: null, stretch: null, cheer: null, panic: null };
function info(w, now) {
  const s = current(w, now), h = girls.get(w.of);
  if (!s || !h) return { energy: energyAt(w, now), doing: "going home", place: null, trained: 0, kind: null };
  const kind = s.mode === "training" || s.mode === "break" ? s.activity : null;
  return { energy: energyAt(w, now), doing: doing(w, s), place: outside(s) ? s.ground : null, trained: h.trained, kind: kind in BUTTON ? BUTTON[kind] : kind };
}

const name = (w) => w.who?.name ?? "";
function there(place, now) {
  const out = [];
  for (const w of Sim.workers.values()) {
    const s = w.of && w.who ? current(w, now) : null;
    if (!outside(s) || s.ground !== place) continue;
    out.push({ key: w.addr, id: w.who.id, name: w.who.name, kind: s.activity, lane: s.lane, t0: s.from, t1: s.till, energy: energyAt(w, now), text: s.text, with: s.with });
  }
  return out;
}
// agent: itself, or its address.
function where(agent, now) {
  const w = Sim.workers.get(keyOf(agent?.address ?? agent)), s = w && current(w, now);
  if (!outside(s)) return null;
  return s.ground ? `at the ${s.ground}` : s.back ? "on the way back" : "on the way out";
}
function says(address, now) {
  const w = Sim.workers.get(keyOf(address)), s = w && current(w, now);
  return s?.reply && now >= s.t0 && now < Math.min(s.t1, s.t0 + SAY) ? { text: s.reply, until: Math.min(s.t1, s.t0 + SAY) } : null;
}
function tip(w) {
  const a = Sim.agents.get(w.of);
  return a ? `${name(w)} · trainee of ${realName(a)}` : name(w);
}

export const people = { sync, tail, decide, look: (w) => w.who?.look ?? null, name, tip, where, says, kinds: KINDS, cannot, act, there, info };
