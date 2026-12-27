// The Uma Musume pack: fills the office's open slots (../../pack.js). Delete this folder and the office is plain again.
import { CASTS, ROSTER, syncCast, toSave, casting, training, castName, castTitle, castLook, roleOf, setRole, traineeOf } from "./cast.js";
import { part, portrait } from "./pictures.js";
import { pack } from "../../pack.js";
import { people } from "./training.js";
import { grounds } from "./grounds.js";

export default {
  id: "uma",
  casts: [...pack.casts, ...CASTS], roster: ROSTER,
  syncCast, toSave, casting, castName, castTitle, castLook, roleOf, setRole,
  part, portrait,
  people: { ...people, about: traineeOf },
  grounds: { ...grounds, on: training },
};