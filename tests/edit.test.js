import test from "node:test";
import assert from "node:assert/strict";
import {
  timing,
  retime,
  spliceCue,
  serialize,
  lookupMemory,
  seriesInfo,
  mergeRules,
} from "../src/edit.js";
import { imported } from "../src/projects.js";
import { parseFile } from "../src/studio.js";
import { contextGroups, windowFor, sentenceUnits } from "../src/context.js";
function sample(id = "a") {
  const cues = ["Bonjour Marie", "Au revoir"].map((text, i) => ({
    id: String(i + 1),
    text,
    time: timing(i * 3, i * 3 + 2),
  }));
  return {
    id,
    version: 1,
    file: {
      name: "demo.srt",
      series: "Test",
      cues,
      original: cues.map((c) => c.text),
    },
    files: [],
    source: "fr",
    targets: ["en"],
    mode: "context",
    results: { en: ["Hello Mary", "Good bye"] },
    prefs: {
      gloss: "Mary=Marie",
      engine: "marian",
      llm: "qwen3:4b",
      register: "neutral",
    },
  };
}
test("retime keeps gaps and rejects reversed or overlapping intervals", () => {
  const {
    file: { cues },
  } = sample();
  assert.equal(
    retime(cues, 1, 2.4, 6)[1].time,
    "00:00:02,400 --> 00:00:06,000",
  );
  assert.throws(() => retime(cues, 1, 1, 6));
  assert.throws(() => timing(3, 3));
  assert.throws(() => timing(-2, 3));
});
test("split and merge preserve all languages and respect locks", () => {
  const { file, results } = sample();
  results.de = ["Hallo Marie", "Auf Wiedersehen"];
  const cut = spliceCue(file, results, 0, false, 1);
  assert.deepEqual(cut.results.de, ["Hallo", "Marie", "Auf Wiedersehen"]);
  assert.deepEqual(
    cut.file.cues.map((c) => c.id),
    ["1", "2", "3"],
  );
  const merged = spliceCue(cut.file, cut.results, 0, true);
  assert.equal(merged.results.en[0], "Hello\nMary");
  assert.equal(merged.file.cues[0].time, file.cues[0].time);
  file.cues[1].locks = ["de"];
  assert.throws(() => spliceCue(file, results, 0, true));
  assert.throws(() => spliceCue(file, results, 1, false));
});
test("explicit scenes stop sentence, group and sliding context", () => {
  const {
    file: { cues },
  } = sample();
  assert.equal(contextGroups(cues).length, 1);
  cues[1].scene = true;
  assert.equal(contextGroups(cues).length, 2);
  assert.deepEqual(windowFor(sentenceUnits(cues), 1, cues), [[1]]);
});
test("track formats round trip timing and text, FCPXML escapes and snaps to frames", () => {
  const {
    file: { cues },
  } = sample();
  const text = ["One & two,\nthree", "Good bye"];
  for (const ext of ["srt", "vtt", "ass"]) {
    const parsed = parseFile(serialize(ext, cues, text));
    assert.deepEqual(
      parsed.map((c) => c.text),
      text,
    );
    assert.deepEqual(
      parsed.map((c) => c.time),
      cues.map((c) => c.time),
    );
  }
  const xml = serialize("fcpxml", cues, text, "en", 24);
  assert.match(xml, /One &amp; two/);
  assert.match(xml, /duration="48\/24s" role="iTT.en"/);
  cues[1].time = timing(1, 3);
  assert.throws(() => serialize("fcpxml", cues, text));
  assert.throws(() => serialize("vtt", cues, ["", ""]));
});
test("series memory skips conflicts, unrelated shows and unapproved subtitles", () => {
  const a = sample(),
    b = sample("b"),
    c = sample("c");
  a.file.cues[0].locks = ["en"];
  a.file.cues[0].speaker = "Marie";
  b.results.en = ["", "Edited"];
  assert.deepEqual(lookupMemory([a], b, "en"), ["Hello Mary", "Edited"]);
  c.file.cues[0].locks = ["en"];
  c.results.en[0] = "Hi Mary";
  c.prefs.gloss = "Mary=Maria";
  assert.deepEqual(lookupMemory([a, c], b, "en"), ["", "Edited"]);
  assert.deepEqual(seriesInfo([a, c], "b", "Test"), {
    names: ["Marie"],
    rules: [],
  });
  c.file.series = "Unrelated";
  assert.deepEqual(seriesInfo([a, c], "b", "Test").rules, ["Mary=Marie"]);
  assert.equal(
    mergeRules("Mary=Marie", ["Mary=Maria", "Joe=Jo"]),
    "Mary=Marie\nJoe=Jo",
  );
});
test("project import creates an independent copy without activating local services", () => {
  const p = sample();
  Object.assign(p.prefs, {
    engine: "ollama",
    refine: true,
    downloadModel: "whisper",
  });
  const copy = imported(JSON.stringify(p));
  assert.notEqual(copy.id, p.id);
  assert.equal(copy.prefs.engine, "marian");
  assert.equal(copy.prefs.refine, false);
  assert.equal(copy.prefs.downloadModel, undefined);
  p.results.en.pop();
  assert.throws(() => imported(JSON.stringify(p)));
});
