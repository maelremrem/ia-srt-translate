# SubCTRL v0.1.0

A private, browser-only SRT translator for Final Cut Pro and other video editors.

## Usage

1. Export SRT captions from your editor and import the file.
2. Confirm the detected source language and choose one or more targets.
3. Translate, review/edit the results, then export SRT or ZIP.

The subtitle text is never uploaded. The first run downloads public MarianMT ONNX weights from Hugging Face; subsequent runs can use Cache Storage. The production app also caches its runtime for offline use (subject to browser storage quotas/eviction). All captions stay in memory. Original IDs and timecodes are preserved. Formatting tags are removed from translated text and translations operate on individual cues, so review context and line breaks before importing.

## Models

Transformers.js 3.7.6, MarianMT INT8 (`dtype: q8`), single-threaded WASM compatible with GitHub Pages (no cross-origin isolation required). WebGPU is attempted by default when supported; the app falls back to WASM if initialization or inference fails. Chrome/Edge recommended. Safari GPU support varies by OS/browser.

French, English, Spanish, German and Italian. Direct pairs use the verified Xenova ONNX repositories; other pairs pivot through English. The verified encoder and merged decoder weights total roughly 106–129 MB per pair (plus tokenizer/config). Portuguese is not enabled yet because suitable direct ONNX repositories were not verified.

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
