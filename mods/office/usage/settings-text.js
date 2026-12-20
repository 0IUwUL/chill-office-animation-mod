// Changes one top-level entry of a JSON settings file and leaves every other character as it was:
// the person's order, spacing and line endings stay theirs.

const STRING = /"(?:[^"\\]|\\.)*"/y;

function stringEnd(text, i) {
  STRING.lastIndex = i;
  if (!STRING.test(text)) throw new Error("not valid JSON");
  return STRING.lastIndex;
}
function space(text, i) {
  while (i < text.length && " \t\r\n\uFEFF".includes(text[i])) i++;
  return i;
}
function valueEnd(text, i) {
  if (text[i] === '"') return stringEnd(text, i);
  if (text[i] !== "{" && text[i] !== "[") {
    while (i < text.length && !",}] \t\r\n".includes(text[i])) i++;
    return i;
  }
  let depth = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === '"') { i = stringEnd(text, i); continue; }
    if (c === "{" || c === "[") depth++;
    if (c === "}" || c === "]") depth--;
    i++;
    if (depth === 0) return i;
  }
  throw new Error("not valid JSON");
}

// The top-level entries: { key, start, value, end } as positions in the text.
function entries(text) {
  const open = space(text, 0);
  if (text[open] !== "{") throw new Error("not a JSON object");
  const list = [];
  let i = space(text, open + 1);
  while (text[i] === '"') {
    const start = i, keyEnd = stringEnd(text, i);
    const value = space(text, space(text, keyEnd) + 1);
    const end = valueEnd(text, value);
    list.push({ key: JSON.parse(text.slice(start, keyEnd)), start, value, end });
    i = space(text, end);
    if (text[i] === ",") i = space(text, i + 1);
  }
  return { open, list };
}

// value undefined removes the entry. Throws rather than return anything but exactly that change.
export function setEntry(text, key, value) {
  const source = text?.trim() ? text : "{}\n";
  const clean = (s) => s.replace(/^\uFEFF/, "");
  const before = JSON.parse(clean(source));
  const { open, list } = entries(source);
  const nl = source.includes("\r\n") ? "\r\n" : "\n";
  const indent = list.length ? (/\n([ \t]+)$/.exec(source.slice(open + 1, list[0].start))?.[1] ?? "  ") : "  ";
  const at = list.findIndex((e) => e.key === key), e = list[at];
  const written = value === undefined ? "" : JSON.stringify(value, null, indent).split("\n").join(nl + indent);
  let out;
  if (value === undefined) {
    if (!e) return source;
    out = at + 1 < list.length ? source.slice(0, e.start) + source.slice(list[at + 1].start)
      : at > 0 ? source.slice(0, list[at - 1].end) + source.slice(e.end)
      : source.slice(0, open + 1) + source.slice(space(source, e.end));
  } else if (e) out = source.slice(0, e.value) + written + source.slice(e.end);
  else {
    const entry = `${nl}${indent}${JSON.stringify(key)}: ${written}`;
    out = list.length ? `${source.slice(0, open + 1)}${entry},${source.slice(open + 1)}`
      : `${source.slice(0, open + 1)}${entry}${nl}${source.slice(space(source, open + 1))}`;
  }
  const after = JSON.parse(clean(out));
  const same = JSON.stringify(after[key]) === JSON.stringify(value);
  delete after[key]; delete before[key];
  if (!same || JSON.stringify(after) !== JSON.stringify(before)) throw new Error("could not change the file safely");
  return out;
}

// What differs between two texts, as UTF-8 byte counts around the changed middle, so a change on
// another machine can be sent without sending the rest of the file along.
export function diff(a, b) {
  let p = 0, s = 0;
  while (p < a.length && p < b.length && a[p] === b[p]) p++;
  while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
  // Not in the middle of a character made of two units.
  const low = (text, i) => { const c = text.charCodeAt(i); return c >= 0xdc00 && c <= 0xdfff; };
  if (p > 0 && (low(a, p) || low(b, p))) p--;
  if (s > 0 && low(a, a.length - s)) s--;
  return { head: bytes(a.slice(0, p)), tail: bytes(a.slice(a.length - s)), cut: a.slice(p, a.length - s), put: b.slice(p, b.length - s), size: bytes(a) };
}
export function bytes(text) {
  let n = 0;
  for (const c of text) { const v = c.codePointAt(0); n += v < 0x80 ? 1 : v < 0x800 ? 2 : v < 0x10000 ? 3 : 4; }
  return n;
}
