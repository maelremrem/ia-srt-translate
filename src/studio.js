import { parseSrt, plainText, cueMetrics } from "./srt.js";
export const engines = {
  marian: { label: "MarianMT · par paire" },
  m2m: {
    id: "Xenova/m2m100_418M",
    label: "M2M100 · 418M",
    revision: "9c374f0b7aca709787cea97b047bfbbd1559d177",
  },
  nllb: {
    id: "Xenova/nllb-200-distilled-600M",
    label: "NLLB-200 · 600M (non commercial)",
    revision: "261c31d1a5732c67cdd16d80e8d6088507c7ccea",
  },
  ollama: { label: "Ollama · localhost" },
};
const codes = Object.fromEntries(
  "fr fra_Latn en eng_Latn es spa_Latn de deu_Latn it ita_Latn pt por_Latn nl nld_Latn ru rus_Cyrl zh zho_Hans ar arb_Arab uk ukr_Cyrl sv swe_Latn fi fin_Latn cs ces_Latn da dan_Latn vi vie_Latn id ind_Latn hi hin_Deva hu hun_Latn ro ron_Latn ca cat_Latn gl glg_Latn"
    .match(/\w+ \w+/g)
    .map((x) => x.split(" ")),
);
export function options(engine, pair) {
  const [a, b] = pair.split("-");
  return engine === "nllb"
    ? { src_lang: codes[a], tgt_lang: codes[b] }
    : engine === "m2m"
      ? { src_lang: a, tgt_lang: b }
      : {};
}
export function parseFile(raw) {
  const s = raw
    .replace(/^\uFEFF/, "")
    .replace(/\r/g, "")
    .trim();
  if (/^WEBVTT/.test(s)) {
    const blocks = s
      .split(/\n[ \t]*\n+/)
      .slice(1)
      .filter((b) => !/^(NOTE|STYLE|REGION)\b/.test(b));
    return parseSrt(
      blocks
        .map((b, i) => {
          const lines = b.split("\n");
          if (!lines[0].includes("-->")) lines.shift();
          const t = lines.shift()?.split(/\s+-->\s+/);
          if (t.length !== 2) throw Error("Timecode VTT invalide");
          return [
            i + 1,
            t
              .map((x) =>
                x
                  .split(/\s/)[0]
                  .replace(/^(\d\d:\d\d\.)/, "00:$1")
                  .replace(".", ","),
              )
              .join(" --> "),
            ...lines,
          ].join("\n");
        })
        .join("\n\n"),
    );
  }
  if (/^\[Events\]/im.test(s)) {
    const stamp = (t) =>
      t
        .trim()
        .replace(/^(\d):/, "0$1:")
        .replace(/\.(\d\d)$/, ",$10");
    return parseSrt(
      (s.match(/^Dialogue:.*$/gim) || [])
        .map((line, i) => {
          const [_, a, b, ...rest] = line.split(",");
          return [
            i + 1,
            stamp(a) + " --> " + stamp(b),
            rest
              .slice(6)
              .join(",")
              .replace(/\{[^}]*\}/g, "")
              .replace(/\\[nN]/g, "\n")
              .replace(/\\h/g, " "),
          ].join("\n");
        })
        .join("\n\n"),
    );
  }
  return parseSrt(s);
}
export function range(c) {
  return c.time
    .match(/\d+:\d+:\d+[,.]\d+/g)
    .slice(0, 2)
    .map((t) =>
      t
        .replace(",", ".")
        .split(":")
        .reduce((n, v) => 60 * n + Number(v), 0),
    );
}
export function terms(cues) {
  const counts = new Map();
  for (const c of cues)
    for (const word of plainText(c.text).match(/\p{Lu}[\p{L}-]{2,}/gu) || [])
      counts.set(word, (counts.get(word) || 0) + 1);
  return [...counts]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 20);
}
export function wrap(text) {
  if (text.includes("\n") || text.length <= 42 || /[<>]/.test(text))
    return text;
  const cuts = [...text.matchAll(/\s+/g)].map((m) => m.index);
  if (!cuts.length) return text;
  const i = cuts.sort(
    (a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2),
  )[0];
  return text.slice(0, i) + "\n" + text.slice(i).trim();
}
export function issues(c, t, previous, lang) {
  if (!t?.trim()) return ["Manquant"];
  const a = plainText(c.text),
    b = plainText(t),
    r = [];
  if (cueMetrics(c, t).warning || t.split("\n").length > 2)
    r.push("Lisibilité");
  if (a === b && a.length > 12) r.push("Texte inchangé");
  if (a.length > 15 && (b.length < a.length * 0.25 || b.length > a.length * 3))
    r.push("Longueur atypique");
  if (String(a.match(/\d+/g)) !== String(b.match(/\d+/g)))
    r.push("Chiffres différents");
  if (
    range(c)[1] <= range(c)[0] ||
    (previous && range(previous)[1] > range(c)[0])
  )
    r.push("Minutage");
  if (
    lang === "fr" &&
    /\b(tu|toi|tes)\b/i.test(b) &&
    /\b(vous|votre)\b/i.test(b)
  )
    r.push("Registre");
  return r;
}
export function polish(value, gloss, autoWrap) {
  let out = value;
  for (const line of gloss.split("\n")) {
    const [from, to] = line.split("=").map((v) => v.trim());
    if (from && to)
      out = out
        .split(/(<[^>]+>)/g)
        .map((v, i) => (i % 2 ? v : v.replaceAll(from, () => to)))
        .join("");
  }
  return autoWrap ? wrap(out) : out;
}
export function cacheId(url) {
  return new URL(url).pathname.match(/^\/([^/]+\/[^/]+)\/resolve\//)?.[1];
}
