import { plainText } from "./srt.js";

const endOfSentence = /[.!?…。！？؟]["'»”’）)\]]*$/u;
const speaker = /^(?:[-–—]\s*|\[[^\]]+\]|\([^)]*\)|[^:]{1,24}:\s)/u;
const maxChars = 400;
const maxCues = 6;
const clean = (text) => plainText(text).replace(/\s+/gu, " ");
const seconds = (t) =>
  t
    .replace(",", ".")
    .split(":")
    .reduce((n, v) => n * 60 + Number(v), 0);
function separated(a, b) {
  if(b.scene)return true;
  const previous = a?.time?.match(/\d{2,}:\d{2}:\d{2}[,.]\d{3}/g);
  const next = b?.time?.match(/\d{2,}:\d{2}:\d{2}[,.]\d{3}/g);
  return (
    (previous &&
      next &&
      (seconds(next[0]) - seconds(previous[1]) > 2 ||
        seconds(next[0]) < seconds(previous[0]))) ||
    speaker.test(clean(b.text)) ||
    /^\[.*\]$/u.test(clean(a.text)) ||
    clean(a.text).includes("♪") ||
    clean(b.text).includes("♪")
  );
}
export function sentenceUnits(cues, mode = "context") {
  const units = [];
  for (let i = 0; i < cues.length; i++) {
    const unit = units.at(-1),
      text = clean(cues[i].text);
    if (
      mode === "segment" ||
      !unit ||
      separated(cues[i - 1], cues[i]) ||
      endOfSentence.test(clean(cues[i - 1].text)) ||
      unit.length >= maxCues ||
      unit.reduce((n, j) => n + clean(cues[j].text).length + 1, 0) +
        text.length >
        maxChars
    )
      units.push([i]);
    else unit.push(i);
  }
  return units;
}
export function contextGroups(cues, mode = "context") {
  const groups = [];
  for (const unit of sentenceUnits(cues, mode)) {
    const group = groups.at(-1),
      indices = group?.flat() || [];
    const all = [...indices, ...unit];
    if (
      mode !== "context" ||
      !group ||
      separated(cues[indices.at(-1)], cues[unit[0]]) ||
      all.length > maxCues ||
      all.reduce((n, j) => n + clean(cues[j].text).length + 1, 0) > maxChars
    )
      groups.push([unit]);
    else group.push(unit);
  }
  return groups;
}
export function affectedCues(before, after, index, mode) {
  const affected = new Set([index]);
  for (const cues of [before, after])
    for (const unit of sentenceUnits(cues, mode))
      if (unit.includes(index)) unit.forEach((i) => affected.add(i));
  return [...affected];
}
function sentences(text, lang) {
  if (typeof Intl.Segmenter === "function")
    return [
      ...new Intl.Segmenter(lang, { granularity: "sentence" }).segment(text),
    ]
      .map((s) => s.segment.trim())
      .filter(Boolean);
  return (
    text.match(
      /[^.!?…。！？؟]+[.!?…。！？؟]*["'»”’）)\]]*|[.!?…。！？؟]+/gu,
    ) || [text]
  )
    .map((s) => s.trim())
    .filter(Boolean);
}
export function redistribute(value, source, lang) {
  const text = value.trim();
  if (!text) return null;
  if (source.length === 1) return [text];
  let cuts = [];
  if (typeof Intl.Segmenter === "function") {
    cuts = [...new Intl.Segmenter(lang, { granularity: "word" }).segment(text)]
      .filter((s) => s.isWordLike && s.index > 0)
      .map((s) => s.index);
  } else
    cuts = [...text.matchAll(/\s+\S/gu)].map((m) => m.index + m[0].length - 1);
  if (cuts.length < source.length - 1) return null;
  const weights = source.map((t) => Math.max(1, Array.from(clean(t)).length)),
    total = weights.reduce((a, b) => a + b, 0);
  const parts = [];
  let start = 0,
    last = -1,
    acc = 0;
  for (let i = 0; i < source.length - 1; i++) {
    acc += weights[i];
    const ideal = (text.length * acc) / total;
    const end = cuts.length - (source.length - 1 - i);
    let best = last + 1;
    for (let j = best + 1; j <= end; j++)
      if (Math.abs(cuts[j] - ideal) < Math.abs(cuts[best] - ideal)) best = j;
    parts.push(text.slice(start, cuts[best]).trim());
    start = cuts[best];
    last = best;
  }
  parts.push(text.slice(start).trim());
  return parts.every(Boolean) ? parts : null;
}
export async function translateGroup(units, texts, pair, run) {
  const [source, target] = pair.split("-");
  const joined = (unit) => unit.map((i) => clean(texts[i])).join(" ");
  if (units.some((unit) => unit.some((i) => !clean(texts[i] || ""))))
    throw new Error("Sous-titre vide.");
  const input = units.map(joined);
  if (units.length > 1) {
    const value = await run(input.join(" "));
    const translated = sentences(value, target);
    const counts = input.map((t) => sentences(t, source).length);
    if (translated.length === counts.reduce((a, b) => a + b, 0)) {
      let offset = 0;
      const aligned = units.map((unit, i) => {
        const part = translated.slice(offset, offset + counts[i]).join(" ");
        offset += counts[i];
        return redistribute(
          part,
          unit.map((j) => texts[j]),
          target,
        );
      });
      if (aligned.every(Boolean)) return aligned.flat();
    }
  }
  const output = [];
  for (const unit of units) {
    const value = await run(joined(unit));
    const aligned = redistribute(
      value,
      unit.map((i) => texts[i]),
      target,
    );
    if (aligned) output.push(...aligned);
    else for (const i of unit) output.push(await run(clean(texts[i])));
  }
  return output;
}
export function windowFor(units, k, cues) {
  let left = k,
    right = k,
    size = units[k].reduce((n, i) => n + cues[i].text.length + 1, 0);
  const center = units[k];
  for (let d = 1; d <= 10; d++) {
    for (const j of [k - d, k + d]) {
      const u = units[j];
      if (!u || center[0] - u[0] > 10 || u.at(-1) - center.at(-1) > 10)
        continue;
      const cost = u.reduce((n, i) => n + cues[i].text.length + 1, 0);
      if (size + cost > maxChars) continue;
      if (j === left - 1 && !separated(cues[u.at(-1)], cues[units[left][0]]))
        left = j;
      else if (
        j === right + 1 &&
        !separated(cues[units[right].at(-1)], cues[u[0]])
      )
        right = j;
      else continue;
      size += cost;
    }
  }
  return units.slice(left, right + 1);
}
