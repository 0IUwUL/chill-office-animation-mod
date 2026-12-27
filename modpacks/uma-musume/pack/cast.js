// Who the workers are (shared `office.cast`): "uma" = every agent is a character from Uma Musume; "trainers" =
// every agent is a trainer, an office person like always, with a character of their own as trainee (training.js).
// Helpers (agents started by another one) have no trainee. Every agent keeps its character for as long as it is
// around, and nobody gets one that is taken (past the end of the list: "Special Week 2").
//
// The pictures are in umas/: strips of cells per character (drawn by tools/draw-umas.py, see pictures.js). For the front
// view, arms and legs move, so each style's `sprite` draws those itself, in the colors here: sleeve, hand, legs, shoe,
// and thigh: bare skin above the socks. hair is for the narrow sidebar's dots.

export const CASTS = [
  ["uma", "Uma Musume", "Uma Musume looks and names"],
  ["trainers", "Trainers", "Each one trains an Uma Musume"],
];
const FAIR = "#ffe2cf", WHITE = "#f7f4f2";
const uma = (id, name, look) => ({ id, name, look: { uma: id, skin: FAIR, hand: FAIR, legs: WHITE, shoe: "#5a3a2e", ...look, shirt: look.sleeve } });
const UMAS = [
  uma("special", "Special Week", { hair: "#5b3340", sleeve: "#f7f4f2", legs: "#f7f4f2", shoe: "#b05ccc" }),
  uma("suzuka", "Silence Suzuka", { hair: "#e0733c", sleeve: "#3fa564", hand: "#4a4458", legs: "#4a4458", shoe: "#6b3f35" }),
  uma("teio", "Tokai Teio", { hair: "#7c3f38", sleeve: "#3a6fdc", hand: "#f7f4f2", legs: "#eef2fb", thigh: "#ffe2cf", shoe: "#dbe6f8" }),
  uma("mcqueen", "Mejiro McQueen", { hair: "#c3aeea", sleeve: "#2f2b36", legs: "#5cbcb8", thigh: "#ffe2cf", shoe: "#2f2b36" }),
  uma("goldship", "Gold Ship", { hair: "#d9d3e8", sleeve: "#ffe2cf", hand: "#f7f4f2", legs: "#f7f4f2", shoe: "#c42f38" }),
  uma("vodka", "Vodka", { hair: "#4d272c", sleeve: "#35323f", hand: "#d8e84a", legs: "#35323f", thigh: "#ffe2cf", shoe: "#26232e" }),
  uma("scarlet", "Daiwa Scarlet", { hair: "#a83e2c", sleeve: "#2f55b8", hand: "#f7f4f2", legs: "#f7f4f2", shoe: "#c4d4f2" }),
  uma("rice", "Rice Shower", { hair: "#3a2733", sleeve: "#8a2f4c", legs: "#5a2f3c", shoe: "#1f1c30" }),
  uma("bourbon", "Mihono Bourbon", { hair: "#a8484c", sleeve: "#8a8d9c", legs: "#f7f4f2", shoe: "#6d7080" }),
  uma("grass", "Grass Wonder", { hair: "#bf7d45", sleeve: "#33539c", legs: "#4a362e", shoe: "#e0c8b0" }),
  uma("elcondor", "El Condor Pasa", { hair: "#4f2d25", sleeve: "#d93424", legs: "#4a332e", shoe: "#d93424" }),
  uma("oguri", "Oguri Cap", { hair: "#cdced8", sleeve: "#f7f4f2", legs: "#4f4652", shoe: "#f7f4f2" }),
  uma("tamamo", "Tamamo Cross", { hair: "#bfbcc8", sleeve: "#3f86dc", legs: "#f7f4f2", shoe: "#2f55d0" }),
  uma("rudolf", "Symboli Rudolf", { hair: "#53302c", sleeve: "#1f6b4a", hand: "#f7f4f2", legs: "#2f2e33", shoe: "#1f1e22" }),
  uma("urara", "Haru Urara", { hair: "#f79bb8", sleeve: "#f7f4f2", hand: "#d9305f", legs: "#fbd8e0", thigh: "#ffe2cf", shoe: "#d9709a" }),
  uma("nature", "Nice Nature", { hair: "#b0382e", sleeve: "#efdcc2", legs: "#8a5a3c", thigh: "#ffe2cf", shoe: "#6b4028" }),
  uma("cafe", "Manhattan Cafe", { hair: "#2a2934", sleeve: "#33415a", hand: "#1f1c27", legs: "#26232f", shoe: "#d8d6e0" }),
  uma("tachyon", "Agnes Tachyon", { hair: "#93492e", sleeve: "#f2eee6", hand: "#f2eee6", legs: "#3a3340", shoe: "#f2eee6" }),
  uma("maruzen", "Maruzensky", { hair: "#a8503a", sleeve: "#d8402a", hand: "#ffc93a", legs: "#e0502c", shoe: "#6b3c2c" }),
  uma("kitasan", "Kitasan Black", { hair: "#322f3a", sleeve: "#2b3350", legs: "#2b3350", thigh: "#ffe2cf", shoe: "#d8303a" }),
  uma("satono", "Satono Diamond", { hair: "#ad8d76", sleeve: "#5a9a55", hand: "#f0cf9a", legs: "#53403f", shoe: "#f0e6da" }),
  uma("turbo", "Twin Turbo", { hair: "#2a66ea", sleeve: "#d42a78", sleeve2: "#9be830", legs: "#3a2f36", shoe: "#f0983a" }),
  uma("bakushin", "Sakura Bakushin O", { hair: "#7e3b34", sleeve: "#ffe2cf", hand: "#453a54", legs: "#f7f4f2", shoe: "#53506a" }),
  uma("opera", "T.M. Opera O", { hair: "#e0783a", sleeve: "#f7f4f2", hand: "#f0b23a", legs: "#f7f4f2", shoe: "#f0b23a" }),
];
const BY_ID = new Map(UMAS.map((u) => [u.id, u]));

let on = null, loaded = false, unsaved = false; // on: "uma", "trainers" or null
let roles = new Map(); // address -> "<id>" or "<id>#2"
let titles = new Map(); // address -> "S.S. Trainer", for the agents who have a trainee now
const parts = (role) => { const [id, n] = String(role ?? "").split("#"); return { who: BY_ID.get(id), n }; };
const fullName = ({ who, n }) => `${who.name}${n ? ` ${n}` : ""}`;

function start(addr) {
  let h = 2166136261;
  for (const c of addr) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) % UMAS.length;
}

// A role nobody here has; if possible also none that belongs to someone who may come back.
function pick(addr, taken) {
  const from = start(addr), away = new Set(roles.values());
  const ids = UMAS.map((_, i) => UMAS[(from + i) % UMAS.length].id);
  const free = ids.find((id) => !taken.has(id) && !away.has(id)) ?? ids.find((id) => !taken.has(id));
  if (free) return free;
  for (let n = 2; ; n++) for (const id of ids) if (!taken.has(`${id}#${n}`)) return `${id}#${n}`;
}

// "Silence Suzuka" -> "S.S.", "T.M. Opera O" -> "T.M.O.O."
export const initials = (name) => name.split(/[\s.]+/).filter(Boolean).map((w) => `${w[0].toUpperCase()}.`).join("");

// Trainers go by their trainee's initials. Two with the same ones: the later one is "T.T. Trainer 2".
function nameTrainers(addrs) {
  const was = titles, here = [...roles.keys()].filter((a) => addrs.includes(a));
  titles = new Map();
  // Whoever has a number already keeps it, so nobody is renamed while the other one is here.
  const taken = new Set();
  const title = (addr, n) => `${initials(parts(roles.get(addr)).who.name)} Trainer${n > 1 ? ` ${n}` : ""}`;
  for (const addr of here) {
    const old = was.get(addr), base = title(addr, 1);
    if (old && (old === base || old.startsWith(`${base} `)) && !taken.has(old)) { titles.set(addr, old); taken.add(old); }
  }
  for (const addr of here) {
    if (titles.has(addr)) continue;
    let n = 1;
    while (taken.has(title(addr, n))) n++;
    titles.set(addr, title(addr, n));
    taken.add(title(addr, n));
  }
}

// agents: everyone there is ({ address, parent }); saved: what toSave() gave last time.
export function syncCast(which, agents, saved) {
  on = CASTS.some(([id]) => id === which) ? which : null;
  if (!on) { titles.clear(); return; }
  if (!loaded) { roles = new Map(Object.entries(saved ?? {})); loaded = true; }
  const addrs = agents.filter((a) => on === "uma" || !a.parent).map((a) => a.address);
  const taken = new Set(), missing = [];
  for (const addr of addrs) {
    const role = roles.get(addr);
    if (role && parts(role).who && !taken.has(role)) taken.add(role);
    else missing.push(addr);
  }
  for (const addr of missing) {
    roles.delete(addr);
    const role = pick(addr, taken);
    taken.add(role);
    roles.set(addr, role);
    unsaved = true;
  }
  // Agents of a machine that is away keep theirs, but not forever.
  for (const addr of [...roles.keys()]) if (roles.size > 60 && !agents.some((a) => a.address === addr)) roles.delete(addr);
  if (on === "trainers") nameTrainers(addrs); else titles.clear();
}

// The roles, when they changed since the last call.
export function toSave() {
  if (!unsaved) return null;
  unsaved = false;
  return Object.fromEntries(roles);
}

// Everyone there is, to choose from: [{ id, name }].
export const ROSTER = UMAS.map(({ id, name }) => ({ id, name }));
export const casting = () => Boolean(on);
export const training = () => on === "trainers";
const has = (addr) => (on === "uma" || (on === "trainers" && titles.has(addr))) && Boolean(parts(roles.get(addr)).who);
export const roleOf = (addr) => (has(addr) ? parts(roles.get(addr)).who.id : null);

// Someone picked a character for an agent. Whoever has that one gets the agent's old one: they swap.
export function setRole(addr, id) {
  const old = roles.get(addr);
  if (!on || !BY_ID.has(id) || old === id) return;
  const holder = [...roles].find(([a, role]) => a !== addr && role === id)?.[0];
  if (holder && old) roles.set(holder, old);
  else if (holder) roles.delete(holder);
  roles.set(addr, id);
  unsaved = true;
}

// What an agent is called: the character, or for trainers "S.S. Trainer"; null = its own name.
export const castName = (addr) => (!has(addr) ? null : on === "trainers" ? titles.get(addr) : fullName(parts(roles.get(addr))));
export const castTitle = (addr) => (on === "trainers" && has(addr) ? `${titles.get(addr)} of ${fullName(parts(roles.get(addr)))}` : castName(addr));
export const castLook = (addr) => (on === "uma" && has(addr) ? parts(roles.get(addr)).who.look : null);

// An agent's trainee: { id, name, short: "S.S.", look }; null without the trainers, and for helpers.
export function traineeOf(addr) {
  if (on !== "trainers" || !has(addr)) return null;
  const p = parts(roles.get(addr));
  return { id: p.who.id, name: fullName(p), short: initials(p.who.name), look: p.who.look };
}