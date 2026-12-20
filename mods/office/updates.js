// Is there a newer version of this mod? Compares version.json here with the one on the master branch
// of its GitHub repository ("repo": "owner/name"). Only looks, and only when asked: it installs nothing.

import { readTextFile, appHome } from "herdr";

const FILE = "mods/office/version.json";
const BRANCH = "master";

const numbers = (v) => (/^\d+(\.\d+)*$/.test(v ?? "") ? v.split(".").map(Number) : null);
export function newer(a, b) {
  const x = numbers(a), y = numbers(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

export async function installed() {
  const v = JSON.parse((await readTextFile(`${appHome().replace(/\\/g, "/")}/${FILE}`)) ?? "{}");
  return { version: numbers(v.version) ? v.version : "0", repo: /^[\w.-]+\/[\w.-]+$/.test(v.repo ?? "") ? v.repo : null };
}

// { state: "new" | "same" | "none" (no repository set) | "error", version, latest, repo, error }
export async function check(here, base = "https://raw.githubusercontent.com") {
  if (!here.repo) return { ...here, state: "none" };
  const fail = (error) => ({ ...here, state: "error", error });
  let text;
  try {
    const r = await fetch(`${base}/${here.repo}/${BRANCH}/${FILE}`);
    if (r.status === 404) return fail("Not found on master. Is the repository public?");
    if (!r.ok) return fail(`GitHub answered with error ${r.status}`);
    text = await r.text();
  } catch { return fail("Couldn't reach GitHub"); }
  let latest;
  try { latest = JSON.parse(text).version; } catch { /* said below */ }
  if (!numbers(latest)) return fail("The version on master can't be read");
  return { ...here, latest, state: newer(latest, here.version) ? "new" : "same" };
}