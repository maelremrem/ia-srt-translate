import { range } from "./studio.js";
import { languages, serializeSrt, plainText } from "./srt.js";
export function stamp(t) {
  const ms = Math.round(t * 1000);
  if (!Number.isSafeInteger(ms) || ms < 0) throw Error("Timecode invalide");
  const d = (n) => String(Math.floor(n)).padStart(2, "0");
  return (
    d(ms / 3600000) +
    ":" +
    d((ms / 60000) % 60) +
    ":" +
    d((ms / 1000) % 60) +
    "," +
    String(ms % 1000).padStart(3, "0")
  );
}
export function timing(a, b) {
  if (Math.round(b * 1000) <= Math.round(a * 1000))
    throw Error("La fin doit suivre le début.");
  return stamp(a) + " --> " + stamp(b);
}
export function retime(cues, i, a, b) {
  const time = timing(a, b);
  if (
    (i && a < range(cues[i - 1])[1] - 0.0001) ||
    (cues[i + 1] && b > range(cues[i + 1])[0] + 0.0001)
  )
    throw Error("Chevauchement avec un segment voisin.");
  return cues.map((c, j) => (i === j ? { ...c, time } : c));
}
function splitText(text, ratio) {
  const s = text.trim(),
    near = s.length * ratio;
  const pos = [...s.matchAll(/\s+/g)].sort(
    (a, b) => Math.abs(a.index - near) - Math.abs(b.index - near),
  )[0]?.index;
  if (pos) return [s.slice(0, pos), s.slice(pos).trim()];
  const chars = Array.from(s),
    p = Math.max(
      1,
      Math.min(chars.length - 1, Math.round(chars.length * ratio)),
    );
  return [chars.slice(0, p).join(""), chars.slice(p).join("")];
}
export function spliceCue(file, results, i, merge, at) {
  const { cues } = file,
    c = cues[i],
    next = cues[i + 1],
    [a, b] = range(c);
  if (merge && !next) throw Error("Dernier segment");
  if (c.locks?.length || (merge && next.locks?.length))
    throw Error("Déverrouillez les segments avant de modifier leur découpage.");
  const cut = at > a && at < b ? at : (a + b) / 2;
  const replace = (rows, values) => [
    ...rows.slice(0, i),
    ...values,
    ...rows.slice(i + (merge ? 2 : 1)),
  ];
  const parts = merge
    ? [
        {
          ...c,
          text: c.text + "\n" + next.text,
          time: timing(a, range(next)[1]),
        },
      ]
    : splitText(c.text, (cut - a) / (b - a)).map((text, j) => ({
        ...c,
        scene: j ? false : c.scene,
        text,
        time: j ? timing(cut, b) : timing(a, cut),
      }));
  if (parts.some((p) => !p.text.trim())) throw Error("Segment trop court");
  const out = {};
  for (const [lang, rows] of Object.entries(results)) {
    const x = rows[i] || "",
      y = rows[i + 1] || "";
    const values = merge
      ? [x.trim() && y.trim() ? x + "\n" + y : ""]
      : splitText(x, (cut - a) / (b - a));
    out[lang] = replace(
      rows,
      values.every((v) => v.trim()) ? values : values.map(() => ""),
    );
  }
  return {
    file: {
      ...file,
      cues: replace(cues, parts).map((v, j) => ({ ...v, id: String(j + 1) })),
      original: replace(
        file.original,
        parts.map((p) => p.text),
      ),
    },
    results: out,
  };
}
export function serialize(format, cues, rows, lang = "fr", fps = 25) {
  const srt = serializeSrt(cues, rows);
  if (format === "srt") return srt;
  const stampV = (t) => stamp(t).replace(",", ".");
  const blocks = cues.map((c, i) => ({
    text: rows[i].trim().replace(/\r/g, ""),
    times: range(c),
  }));
  if (format === "vtt")
    return (
      "WEBVTT\n\n" +
      blocks
        .map(
          ({ text, times }) =>
            times.map(stampV).join(" --> ") +
            "\n" +
            text.replace(/\n\s*\n/g, "\n"),
        )
        .join("\n\n") +
      "\n"
    );
  if (format === "ass") {
    const assTime = (t) =>
      stamp(Math.round(t * 100) / 100)
        .replace(/^0(?=\d:)/, "")
        .slice(0, -1)
        .replace(",", ".");
    return (
      "[Script Info]\nScriptType: v4.00+\nPlayResX: 1920\nPlayResY: 1080\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,54,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,60,60,64,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n" +
      blocks
        .map(
          ({ text, times }) =>
            "Dialogue: 0," +
            times.map(assTime).join(",") +
            ",Default,,0,0,0,," +
            text
              .replace(/[{}]/g, "")
              .replace(
                /<(\/?)([ibu])>/gi,
                (_, end, tag) =>
                  "{\\" + tag.toLowerCase() + (end ? "0" : "1") + "}",
              )
              .replace(/\n/g, "\\N"),
        )
        .join("\n") +
      "\n"
    );
  }
  if (format !== "fcpxml" || ![24, 25, 30, 50, 60].includes(fps))
    throw Error("Format invalide");
  const frame = (t) => Math.round(t * fps),
    time = (n) => n + "/" + fps + "s";
  let end = 0;
  const captions = blocks
    .map(({ text, times: [a, b] }) => {
      const start = frame(a);
      if (start < end)
        throw Error("Corrigez les chevauchements avant l’export FCPXML.");
      end = Math.max(start + 1, frame(b));
      const escaped = text
        .replace(/<[^>]*>/g, "")
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;");
      return (
        '<caption lane="1" offset="' +
        time(start) +
        '" duration="' +
        time(end - start) +
        '" role="iTT.' +
        (Object.hasOwn(languages, lang) ? lang : "und") +
        '"><text placement="bottom">' +
        escaped +
        "</text></caption>"
      );
    })
    .join("\n");
  return (
    '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE fcpxml>\n<fcpxml version="1.10"><resources><format id="r1" frameDuration="1/' +
    fps +
    's" width="1920" height="1080"/></resources><library><event name="SubCTRL"><project name="SubCTRL"><sequence format="r1" duration="' +
    time(end) +
    '" tcStart="0s" tcFormat="NDF"><spine><gap offset="0s" start="0s" duration="' +
    time(end) +
    '">' +
    captions +
    "</gap></spine></sequence></project></event></library></fcpxml>"
  );
}
export function speakers(cues) {
  return [
    ...new Set(
      cues
        .flatMap((c) => [
          c.speaker,
          ...[
            ...plainText(c.text).matchAll(
              /(?:^|\s-\s)([\p{Lu}][\p{L} .'-]{0,30}):/gu,
            ),
          ].map((m) => m[1]),
        ])
        .filter(Boolean),
    ),
  ];
}
export function lookupMemory(projects, current, lang) {
  const memory = new Map();
  for (const p of projects) {
    if (
      !current.file.series ||
      p.file.series !== current.file.series ||
      p.id === current.id ||
      p.source !== current.source
    )
      continue;
    p.file.cues.forEach((c, i) => {
      const text = p.results[lang]?.[i],
        key = c.text.trim();
      if (text?.trim() && c.locks?.includes(lang))
        memory.set(
          key,
          memory.has(key) && memory.get(key) !== text ? null : text,
        );
    });
  }
  return current.file.cues.map(
    (c, i) => current.results[lang]?.[i] || memory.get(c.text.trim()) || "",
  );
}
export function seriesInfo(projects, id, series) {
  const matches = projects.filter(
    (p) => series && p.id !== id && p.file.series === series,
  );
  const names = new Set(),
    terms = new Map();
  for (const p of matches) {
    for (const name of speakers(p.file.cues))
      if (!/^B\d+ · V\d+$/.test(name)) names.add(name);
    for (const line of p.prefs.gloss.split("\n")) {
      const [key, value] = line.split("=").map((x) => x.trim());
      if (key && value)
        terms.set(
          key,
          terms.has(key) && terms.get(key) !== value ? null : value,
        );
    }
  }
  return {
    names: [...names],
    rules: [...terms].filter(([, v]) => v).map((pair) => pair.join("=")),
  };
}
export function mergeRules(gloss, rules) {
  const existing = new Set(
    gloss.split("\n").map((l) => l.split("=")[0].trim()),
  );
  return [gloss, ...rules.filter((l) => !existing.has(l.split("=")[0]))]
    .filter(Boolean)
    .join("\n");
}
