# SubCTRL v1.0.1

A private, browser-only SRT translator for Final Cut Pro and other video editors.

## Software license

Copyright (C) 2026 Maël REMREM (maelremrem). SubCTRL source code is licensed under the [GNU General Public License, version 3 only (GPL-3.0-only)](LICENSE). Commercial use is permitted under the GPL; distribution of covered modifications or compiled copies must comply with its source-code and licensing requirements. Third-party software, fonts, model weights and conversions remain subject to their own licenses and notices.

## Model licenses

See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for all 46 audited ONNX and upstream models, pinned revisions and official license links. On first use, accept the versioned bilingual terms and choose personal/non-commercial or professional mode. In professional mode the only translation route currently approved by the conservative filter is English → Portuguese (plus Whisper and PyAnnote for speech). The 42 missing conversion license declarations, NLLB and dynamic Ollama are blocked. Existing cached files are not proof of permission; pinning all audited revisions may trigger a fresh download. In personal mode check rights for the intended use before proceeding. Previously generated/imported text is not certified by the filter. Review the local Ollama license for the selected model before use.

## Usage

1. Export SRT captions from your editor and import the file.
2. Confirm the detected source language and choose one or more targets.
3. Translate, review/edit the results, then export SRT or ZIP.

The subtitle text is never uploaded. The first run downloads public MarianMT ONNX weights from Hugging Face; subsequent runs can use Cache Storage. The production app also caches its runtime for offline use (subject to browser storage quotas/eviction). The library uses IndexedDB. A localStorage copy allows quick resume. Closing a project keeps it in the library. Splitting or merging renumbers cues. Simple enclosing formatting tags are restored; mixed inline formatting and cross-cue alignment require manual review.

## SubCTRL Studio 1.0

- **Studio** accepts SRT, WebVTT, ASS, .subctrl and browser-decodable audio/video. Choose French or English in the header. Some engine diagnostics remain in French.
- Whisper Tiny (WASM, q8) transcribes local media. Language detection uses up to 30 seconds from the start. Select the language manually for silent introductions. Optional PyAnnote segmentation labels the dominant voice per cue within independent 10-second blocks. B2 · V1 does not identify the same person as B1 · V1. Review names and timings. Decoding the entire track in RAM can limit long videos. Try a WAV extract for unsupported codecs.
- Link a video for a waveform, looping, full screen and subtitle preview. Space toggles playback outside controls. Shift + left/right selects adjacent cues. Drag a bar or edge, or use the seconds fields. Split at the playhead or midpoint. Ctrl/Cmd+Z and Ctrl/Cmd+Shift+Z undo and redo outside text fields. Scene detection samples frames near subtitles. Confirm boundaries manually.
- Compare two engines on a cue before applying a suggestion. Lock reviewed translations per language. Series titles must match exactly for character suggestions, glossary import and translation reuse. The latter requires an identical source cue and a unique locked translation in the same language pair. Conflicts are skipped. Existing rules take priority.
- Optional Ollama review sends dialogue, nearby context, characters and glossary to a local model on 127.0.0.1:11434. Allow the exact app origin in Ollama. External project imports disable this integration by default.
- **Library** stores project metadata, a thumbnail and up to 12 explicit version checkpoints per project. Restore creates a copy. Export .subctrl before clearing site data. Media files and model weights are excluded. Link media again after reopening.
- **Models** supports downloads, removal, estimated sizes and hardware suggestions. Cache models while online before going offline. Install via the browser or the in-app button where available.
- Export individual tracks or a ZIP in SRT, VTT, ASS or FCPXML 1.10. FCPXML generates a 1080p gap with iTT captions at 24, 25, 30, 50 or 60 fps. Timings are rounded to frames. Overlaps prevent XML export. Validate the import in your Final Cut Pro version. Use SRT to retain millisecond timestamps.

## Models

Transformers.js 3.7.6, MarianMT INT8 (`dtype: q8`), single-threaded WASM compatible with GitHub Pages (no cross-origin isolation required). WebGPU is attempted by default when supported; the app falls back to WASM if initialization or inference fails. Chrome/Edge recommended. Safari GPU support varies by OS/browser.

Direct pairs use the verified Xenova ONNX repositories; other pairs pivot through English. Encoder and merged decoder weights total roughly 101–129 MB per model (plus tokenizer/config). The multilingual Romance model enables Catalan and Galician. English-to-Portuguese uses a dedicated quantized MarianMT model (about 348 MB), pinned to an immutable ONNX revision, to improve quality; Portuguese-to-English uses the Romance model. No regional variant is guaranteed.

Catalog: `src/models.js`. Model files confirmed through the Hugging Face repository tree API: `encoder_model_quantized.onnx`, `decoder_model_merged_quantized.onnx`. Model architecture and actual operator execution are separate checks; see the browser smoke test.

## Development

Requires Node.js 22+.
```sh
npm ci --ignore-scripts
npm run dev
npm test
npm run build
npm run preview
```

Browser tests:
```sh
npx playwright install chromium
npm run test:e2e
REAL_MODEL=1 npm run test:e2e
```

The optional real-model test downloads French-to-English ONNX weights and verifies inference and both export types. It runs in a separate GitHub Actions workflow.

## GitHub Pages

In Settings > Pages, choose **GitHub Actions** as the source. Push to main or manually run the Deploy SubCTRL workflow. The Vite build uses relative asset paths and bundles the ONNX WASM runtime locally.

Expected project URL: https://maelremrem.github.io/ia-srt-translate/

## Docker

```sh
docker build -t subctrl .
docker run --rm -p 8080:80 subctrl
```
For WebGPU and offline functionality outside localhost, serve through HTTPS.

## v0.2.0

- 22 languages (French, English, Spanish, German, Italian, Portuguese, Dutch, Russian, Chinese, Arabic, Ukrainian, Swedish, Finnish, Czech, Danish, Vietnamese, Indonesian, Hindi, Hungarian, Romanian, Catalan and Galician). All advertised routes are backed by checked encoder/merged decoder ONNX files. Catalan and Galician use the multilingual `en-ROMANCE`/`ROMANCE-en` models with explicit target language tokens; Portuguese uses dedicated English-to-Portuguese weights and the Romance-to-English model. All models run on demand.
- Results stream cue by cue, including per-language counters. Stop and resume keeps successful segments and manual corrections in memory. Selecting new targets does not erase existing results.
- Source text is editable; editing or restoring one cue invalidates only that cue's translations. The original edited file is separately exportable.
- Search, missing/readability filters, paging, and approximate characters-per-second / line length indicators (review heuristics, not universal standards).
- Simple whole-cue italic/bold/underline tags are reapplied; inline mixed styling and cross-cue context are not preserved. Re-review suggested translations. The browser test suite exercises actual French-to-English and Portuguese inference, exports, offline operation, and mocked incremental UI behavior.

## v0.3.0 — Contextual translation

- Default expanded context combines nearby sentences, up to 6 cues and approximately 400 characters per inference group, respecting gaps over 2 seconds and detected speaker changes.
- Complete-sentence mode joins unfinished sentences across cues; segment mode retains the original behavior.
- Sentence-level alignment is used when the translated sentence count matches. Otherwise the engine falls back to smaller sentences. Split sentences are redistributed at word boundaries according to source lengths; this is approximate, so review timing-sensitive text. If too few target words exist, fall back to individual cues.
- Existing completed translations are not overwritten on resume. Editing a source cue invalidates translations in its shared sentence (before and after the edit), including manual edits to that sentence. Use “Tout retraduire” to apply a new context mode to existing results.
- Models, cache, timecodes and local processing remain unchanged. This provides limited neighboring context, not document-level memory. A real ONNX browser test checks a sentence spread over two cues and the SRT timecodes.

## v0.8.0

- MarianMT, M2M100 and NLLB-200 (non-commercial only), quantized ONNX. GPU selection attempts WebGPU and retries on WASM. Model storage is shared across projects. Removing one repository clears all its cached revisions. Ollama requires an installed local model, CORS access for the app origin and browser permission for loopback. Only use locally hosted models.
- Multi-file batch uses a common source and targets. Import standard VTT or ASS Dialogue events as plain subtitles. Source-specific metadata, styles and positioning are not exported. Outputs are SRT per file. Only the last project is saved, subject to browser quota. Video must be reselected.
- Sliding context spans up to ten neighboring cues each way, constrained by scene breaks and character budget. Review alignment. A final deterministic pass uses literal glossary replacements across targets and optional two-line wrapping. Candidate names and quality flags are heuristics. Ollama alone receives register instructions. No automatic guarantee of meaning or consistency.
- Runtime metrics include downloads. Inference reuse lasts one model step. Concurrent pairs of groups are optional for Marian WASM. No cloud API key required.

## v0.8.1

Cinema-inspired dark and warm light themes, Barlow Condensed titles, Manrope text and a refined subtitle editor. Fonts are self-hosted and included in the offline app cache.
