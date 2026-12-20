// Claude usage: how much of the 5-hour and weekly plan limits is used.
//
// Claude Code gives these numbers to its statusline command, and nothing else has to be asked: no
// token, no network. Connecting a machine puts meter.sh / meter.ps1 there and points Claude Code's
// statusline at it; the meter saves the numbers and then runs the statusline the person had.
// read() collects them from every connected machine into shared "office.usage":
//   { five: { used, resets } | null, week: ..., at, links: [{ machine, state, path, own, error }] }
// state: "on" | "off" | "none" (no Claude Code there) | "error". Times are epoch seconds.

import { exec, readTextFile, writeTextFile, appHome, home, machines, shared, setShared } from "herdr";
import * as fs from "fs/promises";
import { platform } from "os";
import { setEntry, diff } from "./settings-text.js";
import * as codex from "./codex.js";

const KEY = "office.usage";
const KEEP_S = 8 * 86400; // a week's numbers are no use after the week
const slash = (p) => p.replace(/\\/g, "/");
const isWindows = () => /^win/i.test(platform());
const winDir = () => `${slash(appHome())}/data/office/usage`;
const source = (name) => readTextFile(`${slash(appHome())}/mods/office/usage/${name}`).then((s) => {
  if (!s) throw new Error(`${name} is missing from the office mod`);
  return s.replace(/\r\n/g, "\n");
});
const isOurs = (command) => /(herdr-office\/usage\/meter\.sh|data\/office\/usage\/meter\.ps1)/.test(slash(command ?? ""));

async function sh(machine, script, args = []) {
  const r = await exec("sh", ["-c", script, "office", ...args], { on: machine, timeout: 15000 });
  if (r.code !== 0) throw new Error(r.stderr.trim().split("\n")[0] || `stopped with code ${r.code}`);
  return r.stdout;
}

// ---- the two kinds of machine ----

const POSIX_DIR = 'd="$HOME/.local/share/herdr-office/usage"';
const posix = {
  async settingsPath(machine) {
    return (await sh(machine, 'c="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"; [ -d "$c" ] && printf %s "$c/settings.json"; exit 0')).trim() || null;
  },
  // The command to put in settings.json.
  async install(machine, own, previous) {
    const dir = await sh(machine, `${POSIX_DIR}; mkdir -p "$d" && cd "$d" || exit 1
      printf %s "$1" > meter.sh.new && mv -f meter.sh.new meter.sh || exit 1
      if [ -n "$2" ]; then printf '%s\\n' "$2" > then.sh; else rm -f then.sh; fi
      printf %s "$3" > previous.json; pwd`, [await source("meter.sh"), own, previous]);
    return `sh '${dir.trim().replace(/'/g, "'\\''")}/meter.sh'`;
  },
  previous: (machine) => sh(machine, `${POSIX_DIR}; cat "$d/previous.json" 2>/dev/null; exit 0`),
  remove: (machine) => sh(machine, `${POSIX_DIR}; cd "$d" 2>/dev/null || exit 0; rm -f meter.sh then.sh previous.json ./*.txt; cd / && rmdir "$d" 2>/dev/null; exit 0`),
  // Only the changed part is sent, and only if the file is still the one we read.
  async write(machine, path, before, after) {
    if (before == null) { await sh(machine, '[ ! -e "$1" ] && printf %s "$2" > "$1"', [path, after]); return; }
    const d = diff(before, after);
    await sh(machine, `f=$1
      changed() { echo "settings.json changed meanwhile, try again" >&2; exit 1; }
      [ "$(wc -c < "$f" | tr -d ' ')" = "$5" ] || changed
      [ "$(tail -c +$(($2 + 1)) "$f" | head -c $(($5 - $2 - $3)); echo .)" = "$4." ] || changed
      cp -p "$f" "$f.before-herdr-office" || exit 1
      { head -c "$2" "$f.before-herdr-office"; printf %s "$6"; tail -c "$3" "$f.before-herdr-office"; } > "$f"`,
    [path, String(d.head), String(d.tail), d.cut, String(d.size), d.put]);
  },
  lines: (machine) => sh(machine, `${POSIX_DIR}; cd "$d" 2>/dev/null || exit 0; find . -name '*.txt' -mtime +8 -exec rm -f {} +; cat ./*.txt 2>/dev/null; exit 0`),
};

const put = async (path, text) => { await fs.writeFile(path, text); };
const drop = async (path) => { if (await fs.exists(path)) await fs.unlink(path); };
const windows = {
  async settingsPath() {
    const r = await exec("cmd.exe", ["/d", "/c", "echo %CLAUDE_CONFIG_DIR%"]).catch(() => null);
    const set = r?.stdout.trim();
    const dir = slash(set && set !== "%CLAUDE_CONFIG_DIR%" ? set : `${home()}/.claude`);
    const r2 = await exec("cmd.exe", ["/d", "/c", "if", "exist", dir.replace(/\//g, "\\"), "echo", "yes"]);
    return r2.stdout.includes("yes") ? `${dir}/settings.json` : null;
  },
  async install(_machine, own, previous) {
    const dir = winDir();
    await fs.mkdir(dir, { recursive: true });
    await put(`${dir}/meter.ps1`, await source("meter.ps1"));
    // It may run in either shell, see meter.ps1.
    for (const name of ["then.sh", "then.ps1"]) own ? await put(`${dir}/${name}`, `${own}\n`) : await drop(`${dir}/${name}`);
    await put(`${dir}/previous.json`, previous);
    return `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${dir}/meter.ps1"`;
  },
  previous: () => readTextFile(`${winDir()}/previous.json`),
  async remove() {
    for (const n of await fs.readdir(winDir())) if (/^(meter\.ps1|then\.(sh|ps1)|previous\.json|.+\.txt)$/.test(n)) await drop(`${winDir()}/${n}`);
  },
  async write(_machine, path, before, after) {
    if (before != null) {
      const copy = `${path}.before-herdr-office`;
      await writeTextFile(copy, before, await readTextFile(copy));
    }
    await writeTextFile(path, after, before);
  },
  async lines() {
    const dir = winDir();
    if (!(await fs.exists(dir))) return "";
    const out = [];
    for (const n of await fs.readdir(dir)) {
      if (!n.endsWith(".txt")) continue;
      const line = await readTextFile(`${dir}/${n}`).catch(() => null);
      if (line && Number(line.split(" ")[0]) < Date.now() / 1000 - KEEP_S) await drop(`${dir}/${n}`);
      else if (line) out.push(line.trim());
    }
    return out.join("\n");
  },
};
const kind = (machine) => (machine == null && isWindows() ? windows : posix);

// ---- connecting ----

async function look(machine) {
  const path = await kind(machine).settingsPath(machine);
  if (!path) return { path: null };
  const text = await readTextFile(path, { on: machine });
  let line;
  try { line = text?.trim() ? JSON.parse(text.replace(/^\uFEFF/, "")).statusLine : undefined; } catch { throw new Error("settings.json is not valid JSON"); }
  return { path, text, line, on: isOurs(line?.command) };
}

async function link(machine) {
  try {
    const l = await look(machine);
    return l.path ? { machine, state: l.on ? "on" : "off", path: l.path, own: l.on ? null : l.line?.command ?? null } : { machine, state: "none" };
  } catch (e) {
    return { machine, state: "error", error: String(e?.message ?? e) };
  }
}

export async function connect(machine) {
  const l = await look(machine);
  if (!l.path) throw new Error("Claude Code isn't set up here");
  if (l.on) return;
  const command = await kind(machine).install(machine, l.line?.command ?? "", JSON.stringify(l.line ?? null));
  await kind(machine).write(machine, l.path, l.text, setEntry(l.text, "statusLine", { ...l.line, type: "command", command }));
}

export async function disconnect(machine) {
  const l = await look(machine);
  if (l.on) {
    const previous = JSON.parse((await kind(machine).previous(machine)) || "null");
    await kind(machine).write(machine, l.path, l.text, setEntry(l.text, "statusLine", previous ?? undefined));
  }
  await kind(machine).remove(machine);
}

// ---- reading ----

// The line that changed last, on any machine, is the newest news.
export function newest(text) {
  let best = null;
  for (const line of text.split("\n")) {
    const n = line.trim().split(/\s+/).map((v) => (v === "-" ? null : Number(v)));
    if (n.length !== 5 || !(n[0] > 0) || n.some(Number.isNaN)) continue;
    if (!best || n[0] >= best[0]) best = n;
  }
  if (!best) return null;
  const limit = (used, resets) => (used == null ? null : { used, resets });
  return { five: limit(best[1], best[2]), week: limit(best[3], best[4]), at: best[0] };
}

export async function read({ links = false } = {}) {
  const was = shared(KEY) ?? {};
  const names = machines().filter((m) => m.layout === "ready").map((m) => m.name);
  if (!names.includes(null)) names.unshift(null);
  const known = names.map((n) => (was.links ?? []).find((l) => l.machine === n));
  const now = links || known.some((l) => !l) ? await Promise.all(names.map(link)) : known;
  const texts = await Promise.all(now.map((l) => (l.state === "on" ? kind(l.machine).lines(l.machine).catch(() => "") : "")));
  const next = { ...(newest(texts.join("\n")) ?? { five: null, week: null, at: null }), links: now };
  if (JSON.stringify(next) !== JSON.stringify(was)) setShared(KEY, next);
}

// How often the saved numbers are collected (shared "office.every"): { n, unit: "s" | "m" }.
export const UNITS = { s: { name: "seconds", ms: 1000, min: 30, max: 3600 }, m: { name: "minutes", ms: 60000, min: 1, max: 60 } };
const fit = (n, unit) => Math.min(Math.max(n, UNITS[unit].min), UNITS[unit].max);
export function every() {
  const e = shared("office.every"), unit = UNITS[e?.unit] ? e.unit : "s";
  return Number.isInteger(e?.n) && e.n > 0 ? { n: fit(e.n, unit), unit } : { n: 30, unit: "s" };
}
export const everyMs = () => { const { n, unit } = every(); return n * UNITS[unit].ms; };
export const setEvery = (n, unit) => setShared("office.every", { n: fit(n, unit), unit });
// What someone typed, as a number that fits the unit: digits only. "" while the field is empty.
export function digits(text, unit) {
  const d = text.replace(/\D/g, "").replace(/^0+/, "").slice(0, 6);
  return d && String(Math.min(Number(d), UNITS[unit].max));
}

// ---- which AI the office follows: its board, alerts and disasters ----

// Only tools that let other programs see how much of the plan is used, without a login or key.
export const PROVIDERS = [{ id: "claude", name: "Claude" }, { id: "codex", name: "Codex" }];
export const followed = () => (shared("office.provider") === "codex" ? "codex" : "claude");
export const providerName = (id = followed()) => PROVIDERS.find((p) => p.id === id).name;
export const current = (id = followed()) => (id === "codex" ? shared("office.codex") ?? { five: null, week: null, at: null, seen: [] } : state());

// What the board on the wall shows: one AI in detail, or "all" of them side by side. Until the
// person picks, it is the one the alerts follow.
export const board = () => { const b = shared("office.board"); return b === "all" || PROVIDERS.some((p) => p.id === b) ? b : followed(); };
export const onBoard = () => PROVIDERS.filter((p) => board() === "all" || p.id === board());
export const wanted = (id) => followed() === id || onBoard().some((p) => p.id === id);

// Codex is only looked at while the office shows or follows it. dir: for tests.
export async function readCodex(dir) {
  if (!wanted("codex")) return;
  const was = shared("office.codex");
  const names = machines().filter((m) => m.layout === "ready").map((m) => m.name);
  if (!names.includes(null)) names.unshift(null);
  const all = await Promise.all(names.map((machine) => codex.look(machine, dir).then((r) => ({ machine, ...r }), (e) => ({ machine, found: false, text: "", error: String(e?.message ?? e) }))));
  const next = { ...(codex.newest(all.map((r) => r.text).join("\n")) ?? { five: null, week: null, at: null }), seen: all.map(({ machine, found, error }) => ({ machine, found, error })) };
  if (JSON.stringify(next) !== JSON.stringify(was)) setShared("office.codex", next);
}

// { five, week } percentages for the office; a window that has reset since starts at 0 again.
export function percentages(now = Date.now(), id = followed()) {
  const u = current(id);
  const of = (l) => (typeof l?.used !== "number" ? null : l.resets && l.resets * 1000 <= now ? 0 : l.used);
  return { five: of(u?.five), week: of(u?.week) };
}
export const state = () => shared(KEY) ?? { five: null, week: null, at: null, links: [] };
export const machineName = (m) => (m == null ? "This computer" : m.toUpperCase() === "WSL" ? "WSL" : m);

// "2h 10m", or with short: "2h"
export function until(resets, now = Date.now(), short = false) {
  const m = resets ? Math.ceil((resets * 1000 - now) / 60000) : 0;
  if (m <= 0) return "";
  const d = Math.floor(m / 1440), h = Math.floor(m / 60) % 24;
  if (short) return d ? `${d}d` : h ? `${h}h` : `${m}m`;
  return d ? `${d}d ${h}h` : h ? `${h}h ${m % 60}m` : `${m}m`;
}
