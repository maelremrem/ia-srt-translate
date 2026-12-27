import {OllamaLicense} from "./Terms";
import {engineRisk} from "./licenses";
import { tr } from "./i18n";
import React, { useEffect, useState } from "react";
import { terms, engines } from "./studio";

export function Settings({ prefs, setPrefs, cues, busy, professional, ollamaReviewed, reviewOllama }) {
  const bind = (k) => ({
    value: prefs[k],
    onChange: (e) => setPrefs((p) => ({ ...p, [k]: e.target.value })),
  });
  const check = (k) => ({
    checked: prefs[k],
    onChange: (e) => setPrefs((p) => ({ ...p, [k]: e.target.checked })),
  });
  const [gpu, setGPU] = useState(false);
  useEffect(() => {
    navigator.gpu
      ?.requestAdapter()
      .then((a) => setGPU(Boolean(a)))
      .catch(() => {});
  }, []);
  return (
    <fieldset disabled={busy}>
      <label htmlFor="engine">{tr("Modèle", "Model")}</label>
      <select id="engine" {...bind("engine")}>
        {Object.entries(engines).map(([id, e]) => (
          <option key={id} value={id} disabled={professional&&id!=="marian"&&engineRisk(id)!=="permissive"}>
            {id === "marian"
              ? tr("MarianMT · licence selon paire", "MarianMT · license varies by pair")
              : (id==="nllb"?tr("NLLB-200 · non commercial","NLLB-200 · non-commercial"):e.label) + (id==="m2m"?tr(" · licence ONNX non déclarée"," · ONNX license undeclared"):id==="ollama"?tr(" · licence à vérifier"," · verify license"):"")}
          </option>
        ))}
      </select>
      <label>
        <input type="checkbox" disabled={professional} {...check("refine")} />{" "}
        {tr("Seconde passe via Ollama local", "Second pass with local Ollama")}
      </label>
      {prefs.engine === "ollama" || prefs.refine ? (
        <>
          <p className="hint">
            {tr(
              "Service local requis sur 127.0.0.1:11434 avec accès autorisé depuis cette page. Utilisez un modèle local.",
              "Requires a local service at 127.0.0.1:11434 with access allowed from this page. Use a local model.",
            )}
          </p>
          <input
            aria-label={tr("Modèle Ollama", "Ollama model")}
            {...bind("llm")}
          />
          <OllamaLicense key={prefs.llm} model={prefs.llm} reviewed={ollamaReviewed} onReview={reviewOllama}/>
          <select aria-label={tr("Registre", "Register")} {...bind("register")}>
            <option value="neutral">{tr("Neutre", "Neutral")}</option>
            <option value="informal">{tr("Tutoiement", "Informal")}</option>
            <option value="formal">{tr("Vouvoiement", "Formal")}</option>
          </select>
        </>
      ) : (
        <p className="hint">
          {navigator.hardwareConcurrency}{" "}
          {tr("processeurs logiques ·", "logical cores ·")}{" "}
          {gpu
            ? tr("Adaptateur WebGPU détecté", "WebGPU adapter detected")
            : tr("WASM disponible", "WASM available")}
        </p>
      )}
      <details>
        <summary>
          {tr("Glossaire et finition", "Glossary and finishing")}
        </summary>
        <p className="hint">
          {tr(
            "Remplacements dans la traduction, une règle par ligne. Respecte la casse et s’applique à toutes les langues.",
            "Case-sensitive replacements in the translation. One rule per line, applied to all languages.",
          )}
        </p>
        <textarea
          rows={3}
          placeholder="New-York=New York"
          aria-label={tr("Glossaire", "Glossary")}
          {...bind("gloss")}
        />
        {terms(cues).map(([word, n]) => (
          <button
            className="chip"
            key={word}
            onClick={() =>
              setPrefs((p) => ({
                ...p,
                gloss: (p.gloss + "\n" + word + "=" + word).trim(),
              }))
            }
          >
            {word} ×{n}
          </button>
        ))}
        <label>
          <input type="checkbox" {...check("wrap")} />{" "}
          {tr("Équilibrer les lignes longues", "Balance long lines")}
        </label>
        {prefs.engine === "marian" && (
          <label>
            <input type="checkbox" {...check("parallel")} />{" "}
            {tr(
              "Deux groupes en parallèle (WASM)",
              "Two groups in parallel (WASM)",
            )}
          </label>
        )}
      </details>
    </fieldset>
  );
}
