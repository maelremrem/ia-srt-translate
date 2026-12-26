import React, { useEffect, useRef, useState } from "react";
import { range, terms, engines } from "./studio";
import { plainText } from "./srt";
export function Player({ cues, values }) {
  const [url, set] = useState(""),
    [time, seek] = useState(0);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  const i = cues.findIndex((c) => {
    const [a, b] = range(c);
    return time >= a && time < b;
  });
  return (
    <details>
      <summary>Prévisualisation vidéo</summary>
      <input
        type="file"
        accept="video/*"
        aria-label="Vidéo locale"
        onChange={(e) => {
          if (e.target.files[0]) set(URL.createObjectURL(e.target.files[0]));
        }}
      />
      {url && (
        <div className="screen">
          <video
            controls
            src={url}
            onTimeUpdate={(e) => seek(e.target.currentTime)}
          />
          {i >= 0 && <div>{plainText(values?.[i] || cues[i].text)}</div>}
        </div>
      )}
    </details>
  );
}
export function Settings({ prefs, setPrefs, cues, busy }) {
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
      <label htmlFor="engine">Modèle</label>
      <select id="engine" {...bind("engine")}>
        {Object.entries(engines).map(([id, e]) => (
          <option key={id} value={id}>
            {e.label}
          </option>
        ))}
      </select>
      {prefs.engine === "ollama" ? (
        <>
          <p className="hint">
            Service local requis sur 127.0.0.1:11434 avec accès autorisé depuis
            cette page. Utilisez un modèle local.
          </p>
          <input aria-label="Modèle Ollama" {...bind("llm")} />
          <select aria-label="Registre" {...bind("register")}>
            <option value="neutral">Neutre</option>
            <option value="informal">Tutoiement</option>
            <option value="formal">Vouvoiement</option>
          </select>
        </>
      ) : (
        <p className="hint">
          {navigator.hardwareConcurrency} processeurs logiques ·{" "}
          {gpu ? "Adaptateur WebGPU détecté" : "WASM disponible"}
        </p>
      )}
      <details>
        <summary>Glossaire et finition</summary>
        <p className="hint">
          Remplacements dans la traduction, une règle par ligne. Respecte la
          casse et s’applique à toutes les langues.
        </p>
        <textarea
          rows={3}
          placeholder="New-York=New York"
          aria-label="Glossaire"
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
          <input type="checkbox" {...check("wrap")} /> Équilibrer les lignes
          longues
        </label>
        {prefs.engine === "marian" && (
          <label>
            <input type="checkbox" {...check("parallel")} /> Deux groupes en
            parallèle (WASM)
          </label>
        )}
      </details>
    </fieldset>
  );
}
