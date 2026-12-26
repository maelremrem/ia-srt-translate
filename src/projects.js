import { createStore, get, set, del, values, update } from "idb-keyval";
import { languages } from "./srt.js";
import { engines, range } from "./studio.js";
const store = createStore("subctrl-v1", "projects");
const versions = createStore("subctrl-history", "versions");
export const projects = () => values(store);
export const write = (p) => set(p.id, { ...p, updated: Date.now() }, store);
export const previous = (id) => get(id, versions);
export const drop = (id) => Promise.all([del(id, store), del(id, versions)]);
export const checkpoint = (p) =>
  update(
    p.id,
    (v = []) => [{ ...p, updated: Date.now() }, ...v].slice(0, 12),
    versions,
  );
export function imported(raw) {
  const p = JSON.parse(raw);
  const valid = (t) => typeof t === "string" && Object.hasOwn(languages, t);
  const str = (v) => typeof v === "string";
  function validate(item) {
    const { file, source = "", results = {}, targets = [] } = item;
    if (
      !results ||
      Array.isArray(results) ||
      typeof results !== "object" ||
      !str(source) ||
      !str(file.name) ||
      !Array.isArray(file.cues) ||
      !file.cues.length ||
      !Array.isArray(file.original) ||
      file.original.length !== file.cues.length ||
      !file.original.every(str) ||
      !Array.isArray(targets) ||
      !targets.every(valid) ||
      (source && !valid(source))
    )
      throw Error();
    for (const c of file.cues) {
      if (
        !str(c.id) ||
        !/^\d+$/.test(c.id) ||
        !str(c.text) ||
        !str(c.time) ||
        !/^\d{2,}:\d\d:\d\d[.,]\d{3}\s+-->\s+\d{2,}:\d\d:\d\d[.,]\d{3}(?:[ \t]+[^\n\r]+)?$/.test(
          c.time,
        ) ||
        !range(c).every(Number.isFinite) ||
        (c.locks !== undefined &&
          (!Array.isArray(c.locks) || !c.locks.every(valid))) ||
        (c.speaker !== undefined && !str(c.speaker))
      )
        throw Error();
    }
    for (const [k, v] of Object.entries(results))
      if (
        !valid(k) ||
        !Array.isArray(v) ||
        v.length !== file.cues.length ||
        !v.every(str)
      )
        throw Error();
    for (const k of ["series", "episode", "season", "title", "thumb"])
      if (file[k] !== undefined && !str(file[k])) throw Error();
    if (file.thumb && !file.thumb.startsWith("data:image/jpeg;base64,"))
      delete file.thumb;
  }
  try {
    if (
      p.version !== 1 ||
      !Array.isArray(p.files) ||
      !Object.hasOwn(engines, p.prefs.engine) ||
      !str(p.prefs.gloss) ||
      !str(p.prefs.llm) ||
      !str(p.prefs.register) ||
      !p.results ||
      !p.targets ||
      !str(p.source) ||
      !["segment", "sentence", "context", "sliding"].includes(p.mode)
    )
      throw Error();
    validate(p);
    p.files.forEach(validate);
    const { engine, llm, register, gloss, wrap, parallel } = p.prefs;
    if (!str(engine) || !["neutral", "informal", "formal"].includes(register))
      throw Error();
    p.id = crypto.randomUUID();
    p.prefs = {
      engine,
      llm,
      register,
      gloss,
      wrap: wrap === true,
      parallel: parallel === true,
      refine: false,
    };
    if (p.prefs.engine === "ollama") p.prefs.engine = "marian";
    return p;
  } catch {
    throw Error("Projet .subctrl invalide ou incompatible.");
  }
}
