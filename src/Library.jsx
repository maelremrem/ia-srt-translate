import {LicenseBadge} from "./Terms";
import {risk, licenseRecords, modelUrl} from "./licenses";
import { tr } from "./i18n";
import React, { useEffect, useState } from "react";
import { projects, previous, drop, imported } from "./projects";
import { engines, cacheId } from "./studio";
import { modelCatalog } from "./models";
import { Film, Trash2, FolderOpen } from "lucide-react";
export function Library({ open, newFile, download, current, remove }) {
  const [items, set] = useState([]),
    [query, filter] = useState(""),
    [error, fail] = useState(""),
    [versions, load] = useState([]);
  const refresh = () =>
    projects()
      .then((rows) => set(rows.sort((a, b) => b.updated - a.updated)))
      .catch((e) => fail(e.message));
  useEffect(() => {
    refresh();
  }, []);
  return (
    <section className="card shelf">
      <div className="bar">
        <h2>{tr("Bibliothèque", "Library")}</h2>
        <button onClick={newFile}>{tr("Nouveau projet", "New project")}</button>
        <label className="fileButton">
          {tr("Importer .subctrl", "Import .subctrl")}
          <input
            type="file"
            hidden
            accept=".subctrl"
            onChange={async (e) => {
              try {
                const f = e.target.files[0];
                if (f) open(imported(await f.text()));
              } catch (err) {
                fail(err.message);
              }
            }}
          />
        </label>
        <input
          placeholder={tr("Film, série ou épisode", "Film, series or episode")}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      {error && <p role="alert">{error}</p>}
      {versions.length > 0 && (
        <div className="bar">
          <b>{tr("Restaurer une copie", "Restore a copy")}</b>
          {versions.map((v, i) => (
            <button
              key={i}
              onClick={() => open({ ...v, id: crypto.randomUUID() })}
            >
              {new Date(v.updated).toLocaleString()}
            </button>
          ))}
          <button onClick={() => load([])}>{tr("Fermer", "Close")}</button>
        </div>
      )}
      {!items.length && (
        <p>
          {tr(
            "Les projets sont sauvegardés dans ce navigateur. Exportez un fichier .subctrl avant de changer d’appareil ou de vider les données du site.",
            "Projects are saved in this browser. Export a .subctrl file before switching devices or clearing site data.",
          )}
        </p>
      )}
      <div className="libraryGrid">
        {items
          .filter(({ file: f }) =>
            [f.title, f.name, f.series, f.season, f.episode]
              .join(" ")
              .toLowerCase()
              .includes(query.toLowerCase()),
          )
          .map((p) => {
            const f = p.file;
            return (
              <article key={p.id}>
                <button className="poster" onClick={() => open(p)}>
                  {f.thumb ? (
                    <img src={f.thumb} alt="" />
                  ) : (
                    <>
                      <Film />
                      {f.cues[0].text.slice(0, 75)}
                    </>
                  )}
                </button>
                <h3>{f.title || f.name}</h3>
                <p>
                  {f.series} {f.season && "S" + f.season}
                  {f.episode && " E" + f.episode} · {f.cues.length} segments ·{" "}
                  {new Date(p.updated).toLocaleDateString()}
                </p>
                <div className="bar">
                  <button onClick={() => open(p)}>
                    <FolderOpen />
                    {tr("Ouvrir", "Open")}
                  </button>
                  <button onClick={() => download(p)}>.subctrl</button>
                  <button
                    onClick={async () => {
                      const v = (await previous(p.id)) || [];
                      load(v);
                      fail(
                        v.length
                          ? ""
                          : tr(
                              "Aucune version enregistrée.",
                              "No saved versions.",
                            ),
                      );
                    }}
                  >
                    Versions
                  </button>
                  <button
                    aria-label={tr("Supprimer ", "Delete ") + f.name}
                    onClick={async () => {
                      if (
                        confirm(
                          tr(
                            "Supprimer ce projet et ses versions ?",
                            "Delete this project and its versions?",
                          ),
                        )
                      ) {
                        await drop(p.id);
                        remove(p.id);
                        load([]);
                        refresh();
                      }
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
              </article>
            );
          })}
      </div>
    </section>
  );
}
export function Models({
  professional,
  stats,
  select,
  download,
  busy,
  removeModel,
  inventory,
  status,
  stop,
  error,
}) {
  const [sizes, set] = useState({}),
    [usage, storage] = useState(null),
    [gpu, detect] = useState(false),
    [search, filter] = useState("");
  useEffect(() => {
    navigator.gpu
      ?.requestAdapter()
      .then((a) => detect(!!a))
      .catch(() => {});
  }, []);
  useEffect(() => {
    navigator.storage
      ?.estimate()
      .then(storage)
      .catch(() => {});
    async function check() {
      const cache = await caches.open("subctrl-models-v1"),
        sizes = {};
      for (const r of await cache.keys()) {
        const id = cacheId(r.url),
          response = await cache.match(r);
        if (!response || !id) continue;
        const info = (sizes[id] ||= { bytes: 0, weights: 0 });
        info.bytes += Number(response.headers.get("content-length")) || 0;
        if (r.url.endsWith(".onnx")) info.weights++;
      }
      set(sizes);
    }
    check().catch(() => {});
  }, [inventory, busy]);
  const list = [
    ["whisper", { id: "Xenova/whisper-tiny", mb: 42 }],
    ["speakers", { id: "onnx-community/pyannote-segmentation-3.0", mb: 6 }],
    ["m2m", { ...engines.m2m, mb: 485 }],
    ["nllb", { ...engines.nllb, mb: 640 }],
    ...Object.entries(modelCatalog),
  ];
  const unique = list.filter(
    ([, v], i) => list.findIndex(([, m]) => m.id === v.id) === i,
  );
  const fast = gpu && (navigator.deviceMemory || 0) >= 8;
  return (
    <section className="card shelf">
      <div className="bar">
        <h2>{tr("Modèles", "Models")}</h2>
        <input
          placeholder={tr("Rechercher un modèle", "Search models")}
          value={search}
          onChange={(e) => filter(e.target.value)}
        />
      </div>
      <div className="bar">
        <span>
          {navigator.hardwareConcurrency} CPU · {gpu ? "WebGPU" : "WASM"} ·{" "}
          {usage
            ? Math.round(usage.usage / 1e6) +
              tr(" Mo utilisés par ce site", " MB used by this site")
            : ""}
        </span>
        <button disabled={busy} onClick={() => select(fast&&!professional ? "m2m" : "marian")}>
          {tr("Suggestion ·", "Recommended ·")} {fast&&!professional ? "M2M100" : "MarianMT"}
        </button>
      </div>
      <p className="hint">
        {tr(
          "Tailles indicatives. Le stockage du site inclut les projets et le cache hors ligne. Une paire MarianMT se choisit via les langues du studio.",
          "Sizes are approximate. Site storage includes projects and offline cache. Set your language pair in the studio to use MarianMT.",
        )}
      </p>
      {stats.map((s, i) => (
        <p key={i}>{s}</p>
      ))}
      {busy && (
        <div className="bar">
          {status}
          <button onClick={stop}>{tr("Arrêter", "Stop")}</button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      {unique
        .filter(([, v]) => v.id.toLowerCase().includes(search.toLowerCase()))
        .sort(
          (a, b) =>
            Number(inventory.includes(b[1].id)) -
            Number(inventory.includes(a[1].id)),
        )
        .map(([k, v]) => {
          const info = sizes[v.id];
          return (
            <div key={v.id} className="modelLine bar">
              <b>
                {v.id}
                {k === "nllb"
                  ? tr(" · non commercial", " · non-commercial")
                  : ""}
              </b>
              <LicenseBadge id={v.id}/>
              <a href={modelUrl(v.id,licenseRecords[v.id].revision)} target="_blank" rel="noopener noreferrer">{tr("Licence / source","License / source")}</a>
              <span>
                {info?.weights >= (k === "speakers" ? 1 : 2)
                  ? tr("En cache", "Cached")
                  : inventory.includes(v.id)
                    ? tr("Partiel", "Partial")
                    : "~" + v.mb + tr(" Mo", " MB")}{" "}
                {info?.bytes > 1e6 &&
                  " · " +
                    Math.round(info.bytes / 1e6) +
                    tr(" Mo mesurés", " MB measured")}
              </span>
              {["nllb", "m2m"].includes(k) && (
                <button disabled={busy||(professional&&risk(v.id)!=="permissive")} onClick={() => select(k)}>
                  {tr("Choisir", "Select")}
                </button>
              )}
              <button disabled={busy||(professional&&risk(v.id)!=="permissive")} onClick={() => download(k)}>
                {tr("Télécharger", "Download")}
              </button>
              {inventory.includes(v.id) && (
                <button disabled={busy} onClick={() => removeModel(v.id)}>
                  {tr("Retirer", "Remove")}
                </button>
              )}
            </div>
          );
        })}
    </section>
  );
}
