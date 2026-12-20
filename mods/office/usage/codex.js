// Codex usage: Codex CLI writes its plan limits into its own session files after each reply
// (<CODEX_HOME or ~/.codex>/sessions/<year>/<month>/<day>/rollout-*.jsonl, "token_count" lines).
// This only reads those lines: no login, no network, nothing of Codex's is changed. The format
// isn't documented by OpenAI, so anything unexpected counts as "no numbers".

import { exec, appHome } from "herdr";
import { platform } from "os";

// Prints "found" if Codex is there, then the last limit lines of its newest sessions.
const SCRIPT = `d="\${1:-\${CODEX_HOME:-$HOME/.codex}}"; [ -d "$d" ] || exit 0; echo found
  [ -d "$d/sessions" ] || exit 0
  find "$d/sessions" -type f -name 'rollout-*.jsonl' -mtime -8 -exec ls -t {} + | head -n 8 | while IFS= read -r f; do
    tail -c 2000000 "$f" | grep '"type":"token_count"' | grep '"rate_limits":{' | tail -n 20
  done; exit 0`;

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? v : null);

// The newest numbers of the main plan limit ("codex"; some models have a limit of their own).
export function newest(text) {
  let best = null;
  for (const line of text.split("\n")) {
    let e;
    try { e = JSON.parse(line); } catch { continue; }
    const r = e?.type === "event_msg" && e.payload?.type === "token_count" ? e.payload.rate_limits : null;
    const at = Date.parse(e?.timestamp) / 1000;
    if (!r || !(at > 0) || (r.limit_id ?? "codex") !== "codex" || (best && at < best.at)) continue;
    const out = { five: null, week: null, at };
    for (const [slot, w] of [["five", r.primary], ["week", r.secondary]]) {
      const used = num(w?.used_percent), minutes = num(w?.window_minutes);
      if (used == null) continue;
      // By the window's length: a plan can have only a weekly limit, and it comes first then.
      const key = minutes == null ? slot : minutes === 300 ? "five" : minutes === 10080 ? "week" : null;
      if (key) out[key] = { used, resets: num(w.resets_at) };
    }
    if (out.five || out.week) best = out;
  }
  return best;
}

// { found, text } for one machine. dir: another Codex folder, for tests.
export async function look(machine, dir = "") {
  const win = machine == null && /^win/i.test(platform());
  const r = win
    ? await exec("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File", `${appHome()}/mods/office/usage/codex.ps1`, ...(dir ? [dir] : [])], { timeout: 20000 })
    : await exec("sh", ["-c", SCRIPT, "office", dir], { on: machine, timeout: 15000 });
  if (r.code !== 0) throw new Error(r.stderr.trim().split("\n")[0] || `stopped with code ${r.code}`);
  return { found: /^found/.test(r.stdout), text: r.stdout };
}