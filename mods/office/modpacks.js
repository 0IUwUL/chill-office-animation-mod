// The Modpacks tab: the list, install, update, remove, and switch on or off. Each modpack is a package of its own in modpacks/ of
// the office's GitHub repository, with its own installer; modpacks/modpack.ps1 and .sh get it from the main branch and run that.
// What there is comes from modpacks/index.json on main, when someone presses Reload. Nothing is downloaded or looked up otherwise.
//
// Shared: `office.packList` = { at, list, fresh: ids that were new } from the last reload, `office.packsOff` = ids that are installed but
// off, `office.packJob` = { id, doing, from, at } while one is worked on. Its files changing reloads this mod, so the end of a job
// may be seen by a new copy that never started it: look() then tells from the files.

import { exec, readTextFile, appHome, shared, setShared } from "herdr";
import * as fs from "fs/promises";
import { platform } from "os";
import * as updates from "./updates.js";

// Known without ever asking GitHub. id: the folder in packs/ here; folder: in modpacks/ of the repository.
const BUILT_IN = [
  { id: "uma", folder: "uma-musume", name: "Uma Musume", size: "7 MB", version: "0", what: "24 characters, trainers with trainees, and a track and a beach to train at. Unofficial, non-commercial fan work." },
];
const JOB = "office.packJob", OFF = "office.packsOff", LIST = "office.packList";
const LATE = 5 * 60000; // a job takes no longer than this
const DOWNLOAD = "https://codeload.github.com", RAW = "https://raw.githubusercontent.com";
const base = () => appHome().replace(/\\/g, "/");
const packsDir = () => `${base()}/mods/office/packs`;

let running = false; // by this copy of the mod
const problems = new Map(); // id -> what went wrong last time
export const problem = (id) => problems.get(id) ?? null;
export const job = () => shared(JOB) ?? null;
export const off = () => shared(OFF) ?? [];
// The office has room for one at a time: switching one on switches the others off. ids: every installed one.
export function setOn(id, on, ids) { setShared(OFF, on ? ids.filter((x) => x !== id) : [...new Set([...off(), id])]); }

// The list is a file from the internet, and ids and folders become paths: take only what looks right.
const NAME = /^[a-z0-9][a-z0-9-]{0,39}$/, VERSION = /^\d+(\.\d+){0,3}$/;
function entry(x) {
  if (!x || !NAME.test(x.id ?? "") || !NAME.test(x.folder ?? "") || typeof x.name !== "string" || !VERSION.test(x.version ?? "")) return null;
  return { id: x.id, folder: x.folder, version: x.version, name: x.name.slice(0, 40), what: String(x.what ?? "").slice(0, 300), size: /^\d+ [KM]B$/.test(x.size ?? "") ? x.size : null };
}

// The ids that may be installed, without looking.
export const known = () => [...new Set([...BUILT_IN, ...(shared(LIST)?.list ?? [])].map((p) => p.id))];

// The ids of the installed ones.
export async function installed() {
  try {
    if (!(await fs.exists(packsDir()))) return [];
    const ids = (await fs.readdir(packsDir())).filter((id) => NAME.test(id)).sort();
    const real = await Promise.all(ids.map((id) => fs.exists(`${packsDir()}/${id}/pack.js`)));
    return ids.filter((_id, i) => real[i]);
  } catch { return BUILT_IN.map((p) => p.id); } // a folder it may not list: try the known ones
}

// Every modpack there is, on GitHub as far as known and here: { id, folder, name, what, size, latest: the version on GitHub or null,
// version: null when it isn't installed, "0" when it doesn't say, update: whether there is a newer one,
// needs: the office version it wants when this one is too old, fresh: new since the reload before }
export async function look() {
  const [ids, office] = await Promise.all([installed(), updates.installed()]);
  const listed = shared(LIST)?.list ?? BUILT_IN, fresh = shared(LIST)?.fresh ?? [];
  const about = new Map(await Promise.all(ids.map(async (id) => {
    let says;
    try { says = JSON.parse(await readTextFile(`${packsDir()}/${id}/version.json`)); } catch { /* an old one without */ }
    return [id, { version: "0", ...entry({ folder: id, name: id, version: "0", ...says, id }) }];
  })));
  const list = [...listed, ...ids.filter((id) => !listed.some((p) => p.id === id)).map((id) => ({ ...about.get(id), version: "0" }))].map((p) => {
    const version = about.get(p.id)?.version ?? null, latest = p.version === "0" ? null : p.version;
    const update = Boolean(version && latest && updates.newer(latest, version));
    return { ...p, version, latest, update, needs: latest && (!version || update) && updates.newer(latest, office.version) ? latest : null, fresh: !version && fresh.includes(p.id) };
  });
  const j = job();
  if (j && !running) {
    const now = list.find((p) => p.id === j.id)?.version ?? null;
    if (j.doing === "remove" ? now == null : now != null && now !== j.from) setShared(JOB, null);
    else if (Date.now() - j.at > LATE) { problems.set(j.id, "It didn't finish. Try again."); setShared(JOB, null); }
  }
  return list;
}

// Gets the list from GitHub. Rejects with what to tell the person.
export const reloadedAt = () => shared(LIST)?.at ?? null;
export async function reload() {
  const { repo } = await updates.installed();
  if (!repo) throw new Error("No GitHub repository set yet");
  const r = await fetch(`${RAW}/${repo}/main/modpacks/index.json`).catch(() => { throw new Error("Couldn't reach GitHub"); });
  if (r.status === 404) throw new Error("There is no list of modpacks on GitHub's main branch yet");
  if (!r.ok) throw new Error(`GitHub answered with error ${r.status}`);
  let list;
  try { list = JSON.parse(await r.text()).modpacks.slice(0, 50).map(entry).filter(Boolean); } catch { throw new Error("The list on GitHub can't be read"); }
  list = list.filter((p, i) => list.findIndex((q) => q.id === p.id) === i);
  const before = new Set([...(shared(LIST)?.list ?? BUILT_IN).map((p) => p.id), ...(await installed())]);
  setShared(LIST, { at: Date.now(), list, fresh: list.filter((p) => !before.has(p.id)).map((p) => p.id) });
}

// doing: "install", "update" or "remove"
export async function start(p, doing) {
  if (job()) return;
  running = true;
  problems.delete(p.id);
  const was = off();
  setShared(JOB, { id: p.id, doing, from: p.version, at: Date.now() });
  let error = null;
  try {
    if (doing === "install") setOn(p.id, true, await installed());
    const { repo } = await updates.installed(), win = /^win/i.test(platform());
    if (!repo && doing !== "remove") throw new Error("No GitHub repository set in version.json");
    const script = `${base()}/mods/office/modpacks/modpack.${win ? "ps1" : "sh"}`;
    const args = [doing === "remove" ? "remove" : "install", base(), p.id, p.folder, `${DOWNLOAD}/${repo}/${win ? "zip" : "tar.gz"}/refs/heads/main`];
    const r = win ? await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", script, ...args], { timeout: LATE })
      : await exec("sh", [script, ...args], { timeout: LATE });
    if (r.code !== 0) error = (r.stdout.trim() || r.stderr.trim() || `It stopped with error ${r.code}`).slice(0, 260);
  } catch (e) { error = String(e?.message ?? e); }
  if (error) { problems.set(p.id, error); setShared(OFF, was); }
  running = false;
  setShared(JOB, null);
}
