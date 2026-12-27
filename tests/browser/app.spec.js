import { test, expect } from "@playwright/test";
import {TERMS_KEY,TERMS_VERSION} from "../../src/licenses.js";
test.beforeEach(async({page})=>{
 await page.addInitScript(({key,version})=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({version,mode:"personal"}))},{key:TERMS_KEY,version:TERMS_VERSION})
});
test("import, detect, themes and configuration", async ({ page }) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Traduisez vos sous-titres." }),
  ).toBeVisible();
  await page.getByText("Essayer avec un fichier exemple").click();
  await expect(page.locator("#source")).toHaveValue("fr");
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: "Traduire", exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Changer le thème" }).click();
  const theme = await page.locator("html").getAttribute("data-theme");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "invalid.srt",
      mimeType: "text/plain",
      buffer: Buffer.from("bad file"),
    });
  await expect(page.getByRole("alert")).toContainText("Sous-titre invalide");
});
test("real WASM translation, exports and offline cache", async ({
  page,
  context,
}) => {
  test.skip(
    !process.env.REAL_MODEL,
    "Set REAL_MODEL=1 to download the actual ONNX model and test inference.",
  );
  test.setTimeout(300000);
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByLabel("Moteur local").selectOption("wasm");
  await page.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée", {
    timeout: 270000,
  });
  await expect(page.getByLabel("Traduction 1")).not.toHaveValue(
    "Bonjour et bienvenue dans cette vidéo !",
  );
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter EN .srt" }).click();
  expect((await dl).suggestedFilename()).toBe("exemple.en.srt");
  const zip = page.waitForEvent("download");
  await page.getByRole("button", { name: "ZIP", exact: true }).click();
  expect((await zip).suggestedFilename()).toBe("exemple-translations.zip");
  const keys = await page.evaluate(async () => {
    const cache = await caches.open("subctrl-models-v1");
    return (await cache.keys()).map((x) => x.url);
  });
  console.log("Model cache keys:", keys);
  expect(
    keys.some((x) => x.includes("encoder_model_quantized.onnx")),
  ).toBeTruthy();
  expect(
    keys.some((x) => x.includes("decoder_model_merged_quantized.onnx")),
  ).toBeTruthy();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await context.setOffline(true);
  await page.reload();
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByLabel("Moteur local").selectOption("wasm");
  await page.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée", {
    timeout: 90000,
  });
});
test("streamed cues, stop/resume and selective source correction", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage(data) {
        window.lastWork = data;
        this.timers = [];
        const send = (payload, delay) =>
          this.timers.push(
            setTimeout(() => this.onmessage?.({ data: payload }), delay),
          );
        const remaining = data.texts
          .map((_, i) => i)
          .filter((i) => !data.existing?.en?.[i]);
        remaining.forEach((index, j) =>
          send(
            { type: "cue", target: "en", index, text: "Translated " + index },
            400 + j * 900,
          ),
        );
        send({ type: "complete" }, 500 + remaining.length * 900);
      }
      terminate() {
        this.timers?.forEach(clearTimeout);
      }
    };
  });
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Translated 0");
  await expect(page.getByRole("button", { name: "Arrêter" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Exporter EN .srt" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Arrêter" }).click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Translated 0");
  await page.getByLabel("Traduction 1").fill("Manual edit");
  await page.getByRole("button", { name: "Compléter / reprendre" }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée");
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Manual edit");
  await page.getByLabel("Original 2").fill("Une phrase corrigée.");
  await expect(page.getByLabel("Traduction 2")).toHaveValue("");
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Manual edit");
  await expect(page.getByLabel("Traduction 3")).toHaveValue("Translated 2");
  await page.getByRole("button", { name: "Compléter / reprendre" }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée");
  const input = await page.evaluate(() => window.lastWork);
  expect(input.texts[1]).toBe("Une phrase corrigée.");
  expect(input.existing.en).toEqual(["Manual edit", "", "Translated 2"]);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Original", exact: true }).click();
  expect((await download).suggestedFilename()).toBe("exemple.original.srt");
  await page.getByLabel("Rechercher un sous-titre").fill("phrase corrigée");
  await expect(page.locator("tbody tr")).toHaveCount(1);
});
test("real Portuguese model with multiple targets", async ({ page }) => {
  test.skip(!process.env.REAL_MODEL, "Requires ONNX weights.");
  test.setTimeout(300000);
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByLabel("Moteur local").selectOption("wasm");
  await page.getByLabel("Langues cibles").fill("portugais");
  await page.locator(".language").filter({ hasText: "Portugais" }).click();
  await page.getByRole("button", { name: "Traduire en 2 langues" }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée", {
    timeout: 270000,
  });
  await page.locator(".tabs button").filter({ hasText: "Portugais" }).click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue(/bem.vind|vídeo/i);
  await expect(
    page.getByRole("button", { name: "Exporter PT .srt" }),
  ).toBeEnabled();
});
test("real WASM contextual translation keeps original subtitle timing", async ({
  page,
}) => {
  test.skip(!process.env.REAL_MODEL, "Requires ONNX weights.");
  test.setTimeout(300000);
  await page.goto("/");
  const source =
    "1\n00:00:01,000 --> 00:00:03,000\nJe pense que\n\n2\n00:00:03,000 --> 00:00:05,000\nnous allons réussir.\n\n3\n00:00:05,000 --> 00:00:08,000\nIl faut continuer.\n";
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "context.srt",
      mimeType: "text/plain",
      buffer: Buffer.from(source),
    });
  await page.locator("#source").selectOption("fr");
  await page.getByLabel("Moteur local").selectOption("wasm");
  await expect(page.getByLabel("Contexte de traduction")).toHaveValue(
    "context",
  );
  await page.getByRole("button", { name: "Traduire", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée", {
    timeout: 270000,
  });
  const parts = await page
    .locator('textarea[aria-label^="Traduction"]')
    .evaluateAll((els) => els.map((el) => el.value));
  console.log("Context output:", parts);
  expect(parts.every(Boolean)).toBeTruthy();
  expect(parts.slice(0, 2).join(" ")).toMatch(
    /think.*(?:succeed|success|make it)/i,
  );
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter EN .srt" }).click();
  const download = await pending;
  const stream = await download.createReadStream();
  let output = "";
  for await (const chunk of stream) output += chunk;
  expect(
    output.match(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/g),
  ).toEqual(
    source.match(/\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}/g),
  );
});
for (const engine of ["m2m", "nllb"])
  test("multilingual WASM " + engine, async ({ page }) => {
    test.skip(!process.env.REAL_MODEL);
    test.setTimeout(360000);
    await page.goto("/");
    await page.getByText("Essayer avec un fichier exemple").click();
    await page.locator("#engine").selectOption(engine);
    if(engine==="nllb")page.once("dialog",d=>d.accept());
    await page.getByLabel("Moteur local").selectOption("wasm");
    await page.getByRole("button", { name: "Traduire", exact: true }).click();
    await expect(
      page.locator("[role=alert], [role=status]").first(),
    ).toContainText(/terminée|interrompue/, { timeout: 330000 });
    console.log(
      engine,
      await page.locator(".progress-box,.error").allTextContents(),
      await page.getByLabel("Traduction 1").inputValue(),
    );
    await expect(page.getByLabel("Traduction 1")).toHaveValue(/welcome|video/i);
    await page.getByLabel("Cache des modèles").click();
    await page.getByRole("button", { name: /Retirer Xenova/ }).click();
    await expect(page.getByText("Cache vide")).toBeVisible();
  });
test("resume draft and remove only one model", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByLabel("Traduction 1").fill("Edited");
  await page.evaluate(async () => {
    const cache = await caches.open("subctrl-models-v1");
    for (const id of ["one", "two"])
      await cache.put(
        "https://huggingface.co/Xenova/" + id + "/resolve/main/config.json",
        new Response("{}"),
      );
  });
  await page.reload();
  await page.getByText("Reprendre exemple.srt").click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Edited");
  await page.getByLabel("Cache des modèles").click();
  await page.getByText(/Retirer Xenova\/one/).click();
  await expect(page.getByText(/Retirer Xenova\/one/)).toHaveCount(0);
  await expect(page.getByText(/Retirer Xenova\/two/)).toBeVisible();
});
test("batch, selective retry and non-destructive benchmark", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage(data) {
        for (const [index, text] of data.texts.entries())
          if (!data.existing.en?.[index])
            this.onmessage({
              data: { type: "cue", target: "en", index, text: "EN " + text },
            });
        this.onmessage({
          data: {
            type: "complete",
            done: data.texts.length,
            elapsed: 100,
            hits: 0,
          },
        });
      }
      terminate() {}
    };
  });
  await page.goto("/");
  await page
    .locator("input[multiple]")
    .setInputFiles(
      ["one", "two"].map((name) => ({
        name: name + ".srt",
        mimeType: "text/plain",
        buffer: Buffer.from(
          "1\n00:00:00,000 --> 00:00:03,000\nBonjour " + name,
        ),
      })),
    );
  await page.locator("#source").selectOption("fr");
  await page.getByText(/Traduire le lot/).click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("EN Bonjour two");
  await page.getByLabel("Traduction 1").fill("Manual");
  await page.getByText("Tester le modèle sur 3 segments").click();
  await expect(page.getByText(/Test terminé/)).toBeVisible();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Manual");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Retraduire", exact: true }).click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("EN Bonjour two");
  await page.getByRole("button", { name: /one.srt/ }).click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("EN Bonjour one");
});

test("cinema theme fonts are local, responsive and available offline", async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const externalFonts = [];
  page.on("request", (req) => {
    if (
      req.resourceType() === "font" &&
      !req.url().startsWith("http://127.0.0.1:4173/")
    )
      externalFonts.push(req.url());
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  const loadFonts = () =>
    page.evaluate(async () => {
      const [title, body] = await Promise.all([
        document.fonts.load('700 36px "Barlow Condensed"', "Sous-titres"),
        document.fonts.load('400 14px "Manrope Variable"', "Sous-titres"),
      ]);
      return (
        title.length > 0 &&
        body.length > 0 &&
        [...title, ...body].every((f) => f.status === "loaded")
      );
    });
  expect(await loadFonts()).toBe(true);
  await page.getByText("Essayer avec un fichier exemple").click();
  await expect(page.getByLabel("Traduction 1")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    390,
  );
  await page.getByLabel("Changer le thème").click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await page.evaluate(
    async () => await navigator.serviceWorker.ready.then(() => true),
  );
  await context.setOffline(true);
  await page.reload();
  expect(await loadFonts()).toBe(true);
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  expect(externalFonts).toEqual([]);
});
test("studio editing, history, locks and project library", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  const first = page.getByLabel("Traduction 1", { exact: true });
  await first.fill("Custom");
  await page.getByRole("button", { name: "Verrouiller", exact: true }).click();
  await expect(first).toHaveAttribute("readonly", "");
  await page.getByLabel("Original 1", { exact: true }).fill("Salut !");
  await expect(first).toHaveValue("Custom");
  await page.getByRole("button", { name: "Déverrouiller" }).click();
  await page.getByText("Scinder", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page.getByText("Fusionner", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(3);
  await page.getByTitle("Annuler (Ctrl+Z)").click();
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page.getByText("Enregistrer une version").click();
  await expect(page.getByText("Version enregistrée")).toBeVisible();
  await page.getByText("Bibliothèque", { exact: true }).click();
  await page.getByText("Versions", { exact: true }).click();
  await expect(page.getByText("Restaurer une copie")).toBeVisible();
  await page.getByText("Ouvrir", { exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(4);
  await page.getByLabel("Format d’export").selectOption("fcpxml");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Original", exact: true }).click();
  expect((await download).suggestedFilename()).toMatch(/fcpxml$/);
});
test("real local speech recognition and speaker segmentation", async ({
  page,
}) => {
  test.skip(!process.env.REAL_MODEL);
  test.setTimeout(290000);
  const { default: speech } = await import("mespeak");
  const { createRequire } = await import("node:module");
  const require = createRequire(import.meta.url);
  speech.loadConfig(require("mespeak/src/mespeak_config.json"));
  speech.loadVoice(require("mespeak/voices/en/en-us.json"));
  const wav = Buffer.from(
    speech.speak(
      "Hello and welcome to the movie studio. Today we are going to translate a short video.",
      { rawdata: "array", speed: 145 },
    ),
  );
  await page.goto("/");
  await page.getByText(/Transcription Whisper/).click();
  await page.getByLabel(/Repérer les voix/).check();
  await page
    .locator("input[multiple]")
    .setInputFiles({ name: "speech.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.locator("[role=alert],tbody tr").first()).toBeVisible({
    timeout: 260000,
  });
  console.log(
    "ASR",
    await page.locator(".error,.cue-id").allTextContents(),
    await page
      .locator('textarea[aria-label^="Original"]')
      .evaluateAll((els) => els.map((e) => e.value)),
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.locator("#source")).toHaveValue("en");
  await expect(page.locator("tbody .cue-id").first()).toContainText("V");
  await expect(page.getByLabel("Original 1", { exact: true })).toHaveValue(
    /hello|welcome|movie|studio|video/i,
  );
});
test("English UI, timeline drag and portable project with locks", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByLabel("Interface").selectOption("en");
  await page.getByText("Try a sample file").click();
  const first = page.getByLabel("Translation 1", { exact: true });
  await first.fill("Custom");
  await page.getByRole("button", { name: "Lock", exact: true }).click();
  const bar = page.locator(".strip .block").first();
  await bar.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await bar.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 10, y + height / 2, { steps: 4 });
  await page.mouse.up();
  const changed = await page.getByLabel("Start in seconds").inputValue();
  expect(+changed).toBeGreaterThan(1);
  const download = page.waitForEvent("download");
  await page.getByText("Export .subctrl", { exact: true }).click();
  const path = await (await download).path();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  const { readFile } = await import("node:fs/promises");
  await page
    .locator("input[multiple]")
    .setInputFiles({
      name: "demo.subctrl",
      mimeType: "application/json",
      buffer: await readFile(path),
    });
  await expect(first).toHaveValue("Custom");
  await expect(first).toHaveAttribute("readonly", "");
  await expect(page.getByLabel("Start in seconds")).toHaveValue(changed);
  await page.getByLabel("Interface").selectOption("fr");
  await expect(page.getByLabel("Traduction 1", { exact: true })).toHaveValue(
    "Custom",
  );
});
test("series glossary, character names and approved translations", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByText("Glossaire et finition").click();
  await page.getByLabel("Glossaire", { exact: true }).fill("Mary=Marie");
  await page.getByLabel("Traduction 1").fill("Custom");
  await page.getByRole("button", { name: "Verrouiller", exact: true }).click();
  await page.getByText("Film et personnages").click();
  await page.getByLabel("Série", { exact: true }).fill("Studio");
  await page.getByLabel(/Personnage ·/).fill("Marie");
  await page.getByLabel(/Personnage ·/).blur();
  await page.getByRole("button", { name: "Bibliothèque" }).click();
  await page
    .getByRole("button", { name: "Nouveau projet", exact: true })
    .click();
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByText("Film et personnages").click();
  await page.getByLabel("Série", { exact: true }).fill("Studio");
  await page.getByText("Charger le glossaire de la série").click();
  await expect(page.getByLabel("Glossaire", { exact: true })).toHaveValue(
    "Mary=Marie",
  );
  await expect(page.locator("#names option")).toHaveText("Marie");
  await page
    .getByText("Réutiliser les traductions verrouillées de la série")
    .click();
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Custom");
  await expect(page.getByLabel("Traduction 2")).toHaveValue("");
});
test("local Ollama protocol, review, scene boundaries and locked retranslations", async ({
  page,
}) => {
  const prompts = [];
  await page.route("http://127.0.0.1:11434/api/show",async route=>route.fulfill({headers:{"Access-Control-Allow-Origin":"*"},json:{license:"Test model license"}}));
  await page.route("http://127.0.0.1:11434/api/generate", async (route) => {
    const req = route.request();
    if (req.method() === "OPTIONS")
      return route.fulfill({
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "POST",
          "Access-Control-Allow-Headers": "content-type",
          "Access-Control-Allow-Private-Network": "true",
        },
      });
    const { prompt, system } = req.postDataJSON();
    const review = system.startsWith("Revise");
    if (review) prompts.push(JSON.parse(prompt));
    await route.fulfill({
      headers: { "Access-Control-Allow-Origin": "*" },
      json: { response: review ? "Revised" : "First pass" },
    });
  });
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.getByLabel("Traduction 1").fill("Keep me");
  await page.getByRole("button", { name: "Verrouiller", exact: true }).click();
  await page.getByLabel("Segment suivant").click();
  await page.getByText("Début de scène").click();
  await page.locator("#engine").selectOption("ollama");
  await page.getByText("Consulter la licence Ollama",{exact:true}).click();
  await page.getByLabel("J’ai vérifié les droits pour ce modèle et cet usage.").check();
  await page.locator("#context").selectOption("segment");
  await page.getByLabel(/Seconde passe/).check();
  page.once("dialog", (d) => d.accept());
  await page.getByText("Tout retraduire", { exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Traduction terminée");
  await expect(page.getByLabel("Traduction 1")).toHaveValue("Keep me");
  await expect(page.getByLabel("Traduction 2")).toHaveValue("Revised");
  expect(prompts).toHaveLength(2);
  expect(prompts[0].context).toHaveLength(2);
});
test("model comparison is opt-in and respects a locked cue", async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage(data) {
        const index = data.existing.en.indexOf("");
        this.onmessage({
          data: {
            type: "cue",
            target: "en",
            index,
            text: data.engine + " result",
          },
        });
        this.onmessage({ data: { type: "complete" } });
      }
      terminate() {}
    };
  });
  await page.goto("/");
  await page.getByText("Essayer avec un fichier exemple").click();
  await page.keyboard.press("Shift+ArrowRight");
  await page.getByText("Comparer les modèles").click();
  await page.getByText("Comparer le segment 2").click();
  await expect(page.locator(".variants article")).toHaveCount(2);
  await expect(page.getByLabel("Traduction 2")).toHaveValue("");
  await page.locator(".variants button").last().click();
  await expect(page.getByLabel("Traduction 2")).toHaveValue("m2m result");
  await page.getByRole("button", { name: "Verrouiller", exact: true }).click();
  await page.getByText("Comparer le segment 2").click();
  await expect(page.locator(".variants button").first()).toBeDisabled();
});
