// How see-through the window is (0 to 100%), for the settings dialog. Herdr can only do this from the
// layout file: `window_blur` lets the desktop through (blurred), `colors` says how much of it. Backgrounds lie on top
// of each other, so only the lowest one (`canvas`) gets the percentage and the others become clear.
//
// Shared `office.opacity` = { layout, percent, before: the layout's own entries } own: the person's in settings.json } while it is under 100. Back at 100
// the layout file is again exactly as it was.

import { layout, readTextFile, writeTextFile, appHome, settings, shared, setShared, theme, themes } from "herdr";
import { setEntry } from "./usage/settings-text.js";

const KEY = "office.opacity";
const ENTRIES = ["window_blur", "colors", "terminal_opacity"];
const SHIPPED = ["main", "terminals", "win98"]; // Herdr puts its own layouts back on every start
const CLEAR = "00";

const state = () => (shared(KEY)?.layout === shared("layout") ? shared(KEY) : null);
export const percent = () => state()?.percent ?? 100;
export const possible = () => !SHIPPED.includes(shared("layout"));

// The colors as they are without any of this: the layout's own, the person's, the theme's.
// (settings().colors won't do: Herdr mixes the layout's in, so ours too.)
function plain(before, own) {
  const named = layout()?.theme ?? settings()?.theme, light = settings()?.dark === false;
  const name = (typeof named === "object" ? named?.[light ? "light" : "dark"] : named) ?? (light ? "paper" : "graphite");
  const from = themes().find((x) => x.name === name)?.colors ?? {}, now = theme();
  const color = (k) => String(before?.colors?.[k] ?? own?.[k] ?? from[k] ?? now[k]).slice(0, 7);
  return { canvas: color("canvas"), chrome: color("chrome"), background: color("background") };
}
function colorsAt(percent, before, own) {
  const c = plain(before, own);
  return { ...before?.colors, canvas: c.canvas + Math.round(percent * 2.55).toString(16).padStart(2, "0"), chrome: c.chrome + CLEAR, background: c.background + CLEAR };
}

let last = Promise.resolve(), busy = 0;
export function setPercent(percent) {
  busy++;
  const job = last.then(() => write(Math.max(0, Math.min(100, Math.round(percent))))).finally(() => { busy--; });
  last = job.catch(() => {});
  return job;
}
const json = (text) => JSON.parse((text ?? "{}").replace(/^\uFEFF/, ""));
async function write(percent) {
  if (!possible()) throw new Error("Herdr's own layouts can't be changed");
  const name = shared("layout"), path = `${appHome().replace(/\\/g, "/")}/layouts/${name}.json`;
  const text = await readTextFile(path);
  if (!text) throw new Error(`layouts/${name}.json is not there`);
  const now = json(text), mine = state()?.own ?? json(await readTextFile(`${appHome().replace(/\\/g, "/")}/settings.json`)).colors ?? {};
  const before = state()?.before ?? Object.fromEntries(ENTRIES.filter((k) => k in now).map((k) => [k, now[k]]));
  const want = percent === 100 ? before : { window_blur: true, colors: colorsAt(percent, before, mine), terminal_opacity: 0 };
  const out = ENTRIES.reduce((t, k) => (JSON.stringify(now[k]) === JSON.stringify(want[k]) ? t : setEntry(t, k, want[k])), text);
  if (out !== text) await writeTextFile(path, out, text);
  setShared(KEY, percent === 100 ? null : { layout: name, percent, before, own: mine });
}

// Now and then (the bar): another theme, or the layout file replaced by an update, gets the same percentage.
let off = 0;
export function follow() {
  const s = state();
  if (!s || busy) { off = 0; return; }
  const have = layout()?.colors ?? {}, want = colorsAt(s.percent, s.before, s.own);
  const same = ["canvas", "chrome", "background"].every((k) => String(have[k]).toLowerCase() === want[k].toLowerCase());
  off = same ? 0 : off + 1;
  if (off % 10 === 3) setPercent(s.percent).catch((e) => console.log("office opacity:", String(e)));
}

// The theme for the office's own windows, furniture and text on colors, which stay solid. `floor` and `wall`:
// what Basic paints there, clear like the rest of the window.
export function solid(t) {
  if (!state()) return t;
  const opaque = (c) => String(c).slice(0, 7);
  return { ...t, canvas: opaque(t.canvas), chrome: opaque(t.chrome), background: opaque(t.background), floor: "#00000000", wall: "#00000000" };
}