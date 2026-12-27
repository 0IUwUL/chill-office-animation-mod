// The office's open slots for a pack: a folder in packs/ that adds characters, people and views. Without one
// everything here answers "nothing", and the office is the plain one. packs/<id>/pack.js has a default export
// with some of these same keys; loadPacks() (awaited by main.js before anything else runs) puts them in.
//
// Packs may import the office's own files. Nothing in the office may import a pack's file, only this one.
import { div } from "gpui-kit";

const none = () => null;
export const pack = {
  id: null,
  // ---- names and looks (address: an agent's)
  casts: [["default", "Default", "The plain office people"]], // Settings > Characters: [id, label, what it says]
  roster: [], // characters to choose from: [{ id, name }]
  syncCast() {}, // (cast id, agents, saved roles): who is who, called before every sync
  toSave: none, // the roles to save when they changed, else null
  casting: () => false, // whether the agent window has a Character button
  castName: none, // (address) the name to show instead of the agent's own
  castLook: none, // (address) a look for `sprite` instead of the style's own
  roleOf: none, // (address) their character's id
  setRole() {}, // (address, id)
  castTitle: none, // (address) the same name with more about it, for tooltips
  part: () => div(), // one cell of a character's picture, for the styles' `sprite`
  portrait: () => div(), // (id) a head, 36 x 35 pixels
  // ---- more people than agents, see "Extra people" in sim.js. Also about(address): who belongs to that agent,
  // here or not: { id, name, short }, or null
  people: null,
  // ---- more places to look at than the office: { places: [[id, label]], on(): whether to offer them, draw(t, G) },
  // see renderGrounds in main.js
  grounds: null,
};

const plain = { ...pack };
const loaded = new Map(); // id -> what it puts into the slots; kept while it is switched off
let ids = [], sure = false, shown, busy = false; // ids: the installed ones, once sure; shown: the id of the one in the slots, or null
// There is one set of slots, so one pack at a time: the first that isn't off.
const wanted = (off) => ids.find((id) => !off?.includes(id)) ?? null;
export const works = (id) => loaded.has(id);
export const packOn = () => shown ?? null;
export const packsChanged = (off) => !busy && wanted(off) !== shown;

// The ids of the installed ones, from their folder. The order stays, so that the one that is on stays on.
export function foundPacks(list) { ids = [...ids.filter((id) => list.includes(id)), ...list.filter((id) => !ids.includes(id))]; sure = true; }

// Herdr can't wait for a folder to be listed while a mod starts (only for imports), so that begins with `maybe`: ids that may be
// installed. Whichever isn't there drops out. off: ids to leave out. empty(): called just before the slots change, to send home
// whoever a pack brought.
export async function loadPacks(maybe, off, empty = () => {}) {
  busy = true;
  if (maybe) ids = maybe;
  await null; // never in the middle of a render
  try { empty(); } catch (e) { console.log("office packs:", String(e?.stack ?? e)); }
  Object.assign(pack, plain); // before the import: a pack adds to what is in the slots then
  let id;
  while ((id = wanted(off)) && !loaded.has(id)) {
    try { loaded.set(id, (await import(`./packs/${id}/pack.js`)).default); }
    catch (e) {
      if (!sure && /cannot resolve/i.test(String(e))) { const gone = id; ids = ids.filter((x) => x !== gone); continue; }
      console.log(`office pack ${id}:`, String(e?.stack ?? e));
      break;
    }
  }
  Object.assign(pack, loaded.get(id) ?? {});
  shown = id;
  busy = false;
}