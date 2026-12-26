import {
  AutoProcessor,
  AutoModelForAudioFrameClassification,
  pipeline,
  Tensor,
} from "@huggingface/transformers";
import { languages } from "./srt.js";
import { timing } from "./edit.js";
import { range } from "./studio.js";
export const speechModels = {
  whisper: {
    id: "Xenova/whisper-tiny",
    revision: "5332fcc35e32a33b86612b9a57a89be7906102b1",
  },
  speakers: {
    id: "onnx-community/pyannote-segmentation-3.0",
    revision: "733a93b6473d019a773298e08cefa686894b1854",
  },
};
const rate = 16000;
async function detect(pipe, audio) {
  const { input_features } = await pipe.processor(audio.subarray(0, rate * 30));
  const { lang_to_id, decoder_start_token_id } = pipe.model.generation_config;
  const { logits } = await pipe.model({
    input_features,
    decoder_input_ids: new Tensor(
      "int64",
      BigInt64Array.of(BigInt(decoder_start_token_id)),
      [1, 1],
    ),
  });
  const [token] = Object.entries(lang_to_id).sort(
    (a, b) => logits.data[b[1]] - logits.data[a[1]],
  )[0];
  const code = token.slice(2, -2);
  if (!Object.hasOwn(languages, code))
    throw Error(
      "Langue détectée hors catalogue (" +
        code +
        "). Choisissez la langue manuellement.",
    );
  return code;
}
async function identify(audio, cues, options, notify) {
  const spec = speechModels.speakers;
  const model = await AutoModelForAudioFrameClassification.from_pretrained(
    spec.id,
    { ...options, revision: spec.revision, dtype: "fp32", device: "wasm" },
  );
  try {
    const processor = await AutoProcessor.from_pretrained(spec.id, {
      revision: spec.revision,
    });
    let i = 0;
    for (let start = 0; start < audio.length; start += 10 * rate) {
      const chunk = audio.subarray(start, start + 10 * rate);
      if (chunk.length < rate / 4) break;
      const { logits } = await model(await processor(chunk));
      const [segments] = processor.post_process_speaker_diarization(
        logits,
        chunk.length,
      );
      const t = start / rate;
      while (i < cues.length) {
        const [a, b] = range(cues[i]);
        if ((a + b) / 2 >= t + 10) break;
        const scores = segments
          .map((s) => ({
            ...s,
            overlap: Math.min(b, t + s.end) - Math.max(a, t + s.start),
          }))
          .sort((a, b) => b.overlap - a.overlap);
        if (scores[0]?.overlap > 0)
          cues[i].speaker = "B" + (t / 10 + 1) + " · V" + (scores[0].id + 1);
        i++;
      }
      notify("speechProgress", {
        phase: "speakers",
        progress: Math.round((100 * start) / audio.length),
      });
    }
  } finally {
    await model.dispose();
  }
}
export async function speech(data, notify) {
  const { audio, language, diarize } = data;
  const { id, revision } = speechModels.whisper;
  const options = {
    device: "wasm",
    dtype: "q8",
    revision,
    progress_callback: (p) => {
      if (p.status === "progress")
        notify("download", {
          pair: "ASR",
          file: p.file,
          progress: p.progress || 0,
        });
    },
  };
  const pipe = await pipeline("automatic-speech-recognition", id, options);
  const cues = [];
  let lang = language;
  try {
    if (!lang) lang = await detect(pipe, audio);
    for (let start = 0; start < audio.length;) {
      let end = Math.min(audio.length, start + rate * 28);
      if (end < audio.length) {
        let min = Infinity;
        for (let j = end - 3 * rate; j < start + rate * 28; j += 800) {
          let power = 0;
          for (let k = j; k < j + 800; k++) power += audio[k] ** 2;
          if (power < min) {
            min = power;
            end = j + 400;
          }
        }
      }
      const clip = audio.subarray(start, end);
      if (clip.length > rate / 5 && clip.some((x) => Math.abs(x) > 0.003)) {
        const out = await pipe(clip, {
          language: lang,
          task: "transcribe",
          return_timestamps: true,
        });
        const parts = out.chunks?.length
          ? out.chunks
          : [{ timestamp: [0, null], text: out.text }];
        for (const p of parts) {
          const a = Math.max(
            start / rate + (p.timestamp[0] || 0),
            cues.length ? range(cues.at(-1))[1] : 0,
          );
          const b = Math.min(
            end / rate,
            start / rate + (p.timestamp[1] ?? clip.length / rate),
          );
          if (!p.text.trim() || b - a < 0.02) continue;
          cues.push({
            id: String(cues.length + 1),
            time: timing(a, b),
            text: p.text.trim(),
          });
        }
      }
      start = end;
      notify("speechProgress", {
        phase: "whisper",
        progress: Math.round((100 * end) / audio.length),
        count: cues.length,
      });
    }
  } finally {
    await pipe.dispose();
  }
  if (!cues.length) throw Error("Aucun dialogue détecté.");
  let warning = "";
  if (diarize)
    try {
      await identify(audio, cues, options, notify);
    } catch (e) {
      warning = "Voix indisponibles · " + e.message;
    }
  notify("transcript", { cues, lang, warning });
}
