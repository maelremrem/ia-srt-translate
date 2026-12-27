import {Terms, LicenseBadge, riskLabel} from "./Terms";
import {TERMS_KEY, TERMS_VERSION, validTerms, requiredModels, checkPolicy, risk, engineRisk, engineIds, licenseRecords} from "./licenses";
import { tr, setLocale, en } from "./i18n";
import { Timeline, decode } from "./Timeline";
import { Library, Models } from "./Library";
import { projects, write, checkpoint, imported } from "./projects";
import {
  retime,
  spliceCue,
  serialize,
  speakers,
  lookupMemory,
  seriesInfo,
  mergeRules,
} from "./edit";
import { Settings } from "./Panel";
import { cacheId, parseFile, issues, engines } from "./studio";
import React, { useState, useRef, useEffect, useMemo } from "react";
import { createRoot } from "react-dom/client";
import {
  Upload,
  Languages,
  Sun,
  Moon,
  Download,
  FileText,
  Check,
  Lock,
  ArrowRight,
  Monitor,
  X,
  Github,
  ChevronDown,
  HardDrive,
  CircleAlert,
  RotateCcw,
  Captions,
  Zap,
  Search,
  ChevronLeft,
  ChevronRight,
  Pencil,
  RefreshCw,
} from "lucide-react";
import JSZip from "jszip";
import {
  parseSrt,
  serializeSrt,
  detectLanguage,
  languages as frenchNames,
  baseName,
  demo,
  cueMetrics,
  plainText,
} from "./srt.js";
import {
  plan,
  route,
  modelCatalog,
  uniqueModels,
  isTranslated,
  completeTranslation,
  countTranslated,
  createWork,
  updateCue,
  invalidateCue,
} from "./models.js";
import { affectedCues } from "./context.js";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource-variable/manrope";
import "./style.css";
import "./workspace.css";
const cacheName = "subctrl-models-v1";
const pageSize = 50;
function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function Metric({ cue, text }) {
  const m = cueMetrics(cue, text);
  return (
    <small
      className={"metric " + (m.warning ? "metric-warning" : "")}
      title={
        m.warning
          ? tr(
              "Repère de relecture : plus de 42 caractères par ligne ou 20 caractères par seconde.",
              "Review if a line exceeds 42 characters or 20 characters per second.",
            )
          : tr("Longueur et vitesse de lecture", "Length and reading speed")
      }
    >
      {m.chars} {tr("car. ·", "chars ·")} {m.cps} {tr("car/s", "chars/s")}{" "}
      {m.warning && <CircleAlert size={12} />}
    </small>
  );
}
const defaults = {
  engine: "marian",
  llm: "qwen3:4b",
  register: "neutral",
  gloss: "",
  wrap: false,
  parallel: false,
  refine: false,
};
const names = new Intl.DisplayNames(["en"], { type: "language" });
const englishNames = Object.fromEntries(
  Object.keys(frenchNames).map((k) => [k, names.of(k)]),
);
function App() {
  const [locale, changeLocale] = useState(en ? "en" : "fr");
  const languages = en ? englishNames : frenchNames;
  const [terms,setTerms]=useState(()=>{try{const v=JSON.parse(localStorage.getItem(TERMS_KEY));return validTerms(v)?v:null}catch{return null}})
  const [termsOpen,openTerms]=useState(!terms)
  const [ollamaReviewed,reviewOllama]=useState('')
  const professional=terms?.mode==='professional'
  function authorize(data){
    const reason=checkPolicy(data,terms,ollamaReviewed)
    if(reason){
      setAuto(false)
      if(reason==='terms')openTerms(true)
      setError(reason==='professional'?tr('Mode professionnel : au moins un modèle sélectionné est non commercial ou sa licence ONNX est non confirmée. Consultez les conditions.','Professional mode: at least one selected model is non-commercial or its ONNX license is unconfirmed. See terms.'):reason==='ollama'?tr('Consultez et confirmez la licence du modèle Ollama dans les réglages.','Inspect and confirm the Ollama model license in settings.'):tr('Acceptez les conditions avant de continuer.','Accept the terms before continuing.'))
      return false
    }
    if(requiredModels(data).some(id=>risk(id)==='restricted')&&!window.confirm(tr('NLLB-200 — CC BY-NC 4.0. Usage non commercial uniquement. Confirmez que votre utilisation est non commerciale.','NLLB-200 — CC BY-NC 4.0. Non-commercial use only. Confirm that your use is non-commercial.'))){setAuto(false);return false}
    return true
  }
  function policyData(){return {terms,ollamaReviewed,restrictedConfirmed:true}}

  useEffect(() => {
    document.title = tr(
      "SubCTRL — Traduction de sous-titres",
      "SubCTRL — Subtitle translation",
    );
  }, [locale]);
  const [prefs, setPrefs] = useState(defaults),
    [files, setFiles] = useState([]),
    [inventory, setInventory] = useState([]),
    [replacement, setReplacement] = useState(""),
    [stats, setStats] = useState([]),
    [auto, setAuto] = useState(false);
  const { engine } = prefs;
  useEffect(()=>{reviewOllama('')},[prefs.llm]);
  const [draft, setDraft] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("subctrl-project"));
    } catch {
      return null;
    }
  });
  const [storageError, setStorageError] = useState(false);

  const [theme, setTheme] = useState(
    () => localStorage.getItem("subctrl-theme") || "dark",
  );
  const [file, setFile] = useState(null),
    [source, setSource] = useState(""),
    [targets, setTargets] = useState(["en"]),
    [device, setDevice] = useState("auto"),
    [mode, setMode] = useState("context");
  const [results, setResults] = useState({}),
    [active, setActive] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [progress, setProgress] = useState(0),
    [error, setError] = useState(""),
    [drag, setDrag] = useState(false),
    [cached, setCached] = useState([]),
    [cacheOpen, setCacheOpen] = useState(false);
  const [languageQuery, setLanguageQuery] = useState(""),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("all"),
    [page, setPage] = useState(0);
  const input = useRef(null),
    worker = useRef(null),
    importId = useRef(0),
    follow = useRef(true);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", theme === "dark" ? "#151412" : "#f4f1eb");
    localStorage.setItem("subctrl-theme", theme);
  }, [theme]);
  async function refreshCache() {
    try {
      const keys = await caches.keys();
      const requests = keys.includes(cacheName)
        ? await (await caches.open(cacheName)).keys()
        : [];
      setInventory([
        ...new Set(requests.map((r) => cacheId(r.url)).filter(Boolean)),
      ]);
      if (!keys.includes(cacheName)) {
        setCached([]);
        return;
      }
      const urls = (await (await caches.open(cacheName)).keys()).map((x) =>
        new URL(x.url).pathname.toLowerCase(),
      );
      setCached(
        Object.entries(modelCatalog)
          .filter(([, m]) =>
            [
              "encoder_model_quantized.onnx",
              "decoder_model_merged_quantized.onnx",
            ].every((f) =>
              urls.some(
                (path) =>
                  path.includes(
                    "/" +
                      m.id.toLowerCase() +
                      "/resolve/" +
                      (m.revision || "main").toLowerCase() +
                      "/",
                  ) && path.endsWith("/" + f),
              ),
            ),
          )
          .map(([p]) => p),
      );
    } catch {
      setCached([]);
    }
  }
  useEffect(() => {
    refreshCache();
    return () => worker.current?.terminate();
  }, []);
  const cues = file?.cues || [],
    selected = targets.filter((t) => t !== source),
    view = selected.includes(active) ? active : selected[0] || "";
  const [area, navigate] = useState("studio"),
    [id, setId] = useState(() => crypto.randomUUID()),
    [index, selectIndex] = useState(0),
    [media, setMedia] = useState(null),
    [format, setFormat] = useState("srt"),
    [fps, setFps] = useState(25),
    [audioLang, setAudioLang] = useState(""),
    [diarize, setDiarize] = useState(false),
    [alternate, setAlternate] = useState("m2m"),
    [choices, setChoices] = useState([]),
    [message, notify] = useState(""),
    [install, setInstall] = useState(null);
  const history = useRef({ past: [], future: [] }),
    job = useRef(0);
  const snapshot = {
    version: 1,
    id,
    file,
    source,
    targets,
    results,
    files,
    prefs,
    mode,
  };
  const [related, setRelated] = useState({ names: [], rules: [] });
  useEffect(() => {
    let stale = false;
    setRelated({ names: [], rules: [] });
    if (!file?.series?.trim()) return;
    const timer = setTimeout(
      () =>
        projects()
          .then((rows) => {
            if (!stale) setRelated(seriesInfo(rows, id, file.series));
          })
          .catch((e) => {
            if (!stale) setError(e.message);
          }),
      300,
    );
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [id, file?.series, area]);
  const characters = useMemo(
    () => [...new Set([...speakers(cues), ...related.names])],
    [cues, related],
  );
  const locked = (i, lang = view) => cues[i]?.locks?.includes(lang);
  function record() {
    const h = history.current;
    h.past = [...h.past.slice(-49), { file, results, index }];
    h.future = [];
  }
  function travel(from, to) {
    const h = history.current,
      x = h[from].pop();
    if (!x) return;
    h[to].push({ file, results, index });
    setFile(x.file);
    setResults(x.results);
    choose(x.index);
    setChoices([]);
    clearStatus();
  }
  const undo = () => travel("past", "future"),
    redo = () => travel("future", "past");
  function choose(i) {
    selectIndex(i);
    setPage(Math.floor(i / pageSize));
    setFilter("all");
    setQuery("");
  }
  function metadata(values) {
    setFile((f) => ({ ...f, ...values }));
  }
  function edit(op, i, x, y) {
    if (busy) return;
    try {
      let next;
      if (op === "time")
        next = { file: { ...file, cues: retime(cues, i, x, y) }, results };
      else if (op === "meta")
        next = {
          file: {
            ...file,
            cues: cues.map((c, j) => (i === j ? { ...c, ...x } : c)),
          },
          results,
        };
      else next = spliceCue(file, results, i, op === "merge", x);
      record();
      setFile(next.file);
      setResults(next.results);
      setChoices([]);
      clearStatus();
      choose(i);
    } catch (e) {
      setError(e.message);
    }
  }
  function setText(i, text) {
    if (locked(i)) return;
    if (!busy) record();
    setResults((r) => updateCue(r, view, i, text, cues.length));
  }
  function sceneBatch(indices) {
    const marks = new Set(indices);
    record();
    metadata({
      cues: cues.map((c, i) => (marks.has(i) ? { ...c, scene: true } : c)),
    });
  }
  function clearEdit() {
    job.current++;
    setMedia(null);
    selectIndex(0);
    setChoices([]);
    notify("");
    history.current = { past: [], future: [] };
  }
  function openProject(p) {
    ++importId.current;
    clearEdit();
    setFile(p.file);
    setFiles(p.files || []);
    setId(p.id || crypto.randomUUID());
    setResults(p.results);
    setSource(p.source);
    setPrefs({ ...defaults, ...p.prefs });
    setTargets(p.targets);
    setMode(p.mode);
    setActive("");
    setDraft(null);
    resetView();
    clearStatus();
    navigate("studio");
  }
  function fresh() {
    try {
      localStorage.removeItem("subctrl-project");
    } catch {}
    ++importId.current;
    clearEdit();
    setFile(null);
    setFiles([]);
    setId(crypto.randomUUID());
    setSource("");
    setPrefs(defaults);
    resetResults();
    resetView();
    setDraft(null);
    navigate("studio");
  }
  function downloadProject(p) {
    save(
      new Blob([JSON.stringify(p)], { type: "application/json" }),
      baseName(p.file.name) + ".subctrl",
    );
  }
  async function go(next) {
    if (busy && area !== next) return;
    if (file && next === "library") {
      try {
        await write(snapshot);
      } catch (e) {
        setError(e.message);
        return;
      }
    }
    navigate(next);
    setCacheOpen(false);
    refreshCache();
  }
  function remember() {
    checkpoint(snapshot)
      .then(() => notify(tr("Version enregistrée", "Version saved")))
      .catch((e) => setError(e.message));
  }
  async function memory() {
    try {
      const rows = lookupMemory(await projects(), snapshot, view);
      const n = countTranslated(rows) - countTranslated(results[view]);
      if (n > 0) {
        record();
        setResults({ ...results, [view]: rows });
      }
      notify(
        n +
          tr(
            " correspondance(s) exacte(s) ajoutée(s).",
            " exact matches added.",
          ),
      );
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    const handle = (e) => {
      e.preventDefault();
      setInstall(e);
    };
    window.addEventListener("beforeinstallprompt", handle);
    return () => window.removeEventListener("beforeinstallprompt", handle);
  }, []);
  useEffect(() => {
    const hot = (e) => {
      if (
        !file ||
        area !== "studio" ||
        busy ||
        e.target.closest("input,textarea,select,[contenteditable]") ||
        !(e.ctrlKey || e.metaKey)
      )
        return;
      const k = e.key.toLowerCase();
      if (k === "z" || k === "y") {
        e.preventDefault();
        if (k === "y" || e.shiftKey) redo();
        else undo();
      }
    };
    window.addEventListener("keydown", hot);
    return () => window.removeEventListener("keydown", hot);
  });
  useEffect(
    () => () => {
      if (media?.url) URL.revokeObjectURL(media.url);
    },
    [media?.url],
  );
  useEffect(() => {
    setChoices([]);
  }, [index, view]);
  async function linkMedia(f) {
    const item = {
      file: f,
      url: URL.createObjectURL(f),
      notice: "Décodage audio…",
    };
    setMedia(item);
    try {
      const audio = await decode(f);
      setMedia((m) => (m === item ? { ...item, audio, notice: "" } : m));
    } catch {
      setMedia((m) =>
        m === item
          ? {
              ...item,
              notice: "Piste audio illisible. Essayez un fichier WAV.",
            }
          : m,
      );
    }
  }
  function extra(data, onDone) {
    if(!authorize(data))return;
    const w = new Worker(new URL("./translate.worker.js", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    setBusy(true);
    clearStatus();
    setStatus(tr("Initialisation…", "Initializing…"));
    const close = () => {
      w.terminate();
      worker.current = null;
      setBusy(false);
      refreshCache();
    };
    w.onerror = (e) => {
      close();
      setError(e.message || tr("Erreur du moteur", "Engine error"));
      setStatus("");
    };
    w.onmessage = ({ data: d }) => {
      if (w !== worker.current) return;
      if (d.type === "download")
        setStatus(d.file + " · " + Math.round(d.progress) + " %");
      if (d.type === "speechProgress") {
        setStatus(
          d.phase === "whisper"
            ? "Transcription · " + d.count + " segments"
            : tr("Repérage des voix", "Identifying speakers"),
        );
        setProgress(d.progress);
      }
      if (d.type === "error") {
        close();
        setStatus("");
        setError(d.message);
      }
      if (["transcript", "complete"].includes(d.type)) {
        close();
        setStatus("");
        onDone(d);
      }
      if (d.type === "cue") onDone(d);
    };
    w.postMessage({...data,...policyData()}, data.audio ? [data.audio.buffer] : []);
  }
  async function transcribe(f) {
    if (!f || busy || !authorize({transcription:true,diarize})) return;
    const token = ++job.current;
    setBusy(true);
    clearStatus();
    setStatus(tr("Décodage audio…", "Decoding audio…"));
    try {
      const audio = await decode(f);
      if (token !== job.current) return;
      const peaks = audio.slice();
      extra({ audio, language: audioLang, diarize }, (d) => {
        if (d.type !== "transcript") return;
        const name = f.name.replace(/\.[^.]+$/, "") + ".srt";
        openProject({
          file: { name, cues: d.cues, original: d.cues.map((c) => c.text) },
          results: {},
          source: d.lang,
          targets: targets.some((t) => t !== d.lang)
            ? targets.filter((t) => t !== d.lang)
            : [d.lang === "en" ? "fr" : "en"],
          prefs,
          mode,
        });
        setMedia({ file: f, url: URL.createObjectURL(f), audio: peaks });
        if (d.warning) setError(d.warning);
      });
    } catch {
      if (token === job.current) {
        setBusy(false);
        setStatus("");
        setError(
          tr(
            "Décodage impossible. Essayez WAV ou MP3.",
            "Decoding failed. Try WAV or MP3.",
          ),
        );
      }
    }
  }
  function compare() {
    const i = index;
    setChoices([]);
    const run = (engine, next) =>
      extra(
        {
          ...prefs,
          characters,
          engine,
          refine: false,
          source,
          targets: [view],
          texts: cues.map((c) => c.text),
          times: cues.map((c) => c.time),
          scenes: cues.map((c) => c.scene),
          mode,
          device,
          existing: { [view]: cues.map((_, j) => (i === j ? "" : "skip")) },
        },
        (d) => {
          if (d.type === "cue")
            setChoices((rows) => [
              ...rows,
              { engine, text: d.text, i, lang: view },
            ]);
          if (d.type === "complete") {
            const revised = d.changes?.find(
              (c) => c.index === i && c.target === view,
            );
            if (revised)
              setChoices((rows) =>
                rows.map((r) =>
                  r.engine === engine ? { ...r, text: revised.text } : r,
                ),
              );
            if (next) next();
          }
        },
      );
    run(engine, () => run(alternate));
  }
  function downloadModel(key) {
    extra({ downloadModel: key }, () =>
      setStatus(tr("Téléchargement terminé", "Download complete")),
    );
  }
  function exportTrack(lang) {
    try {
      const rows = lang ? results[lang] : cues.map((c) => c.text);
      const data = serialize(format, cues, rows, lang || source, fps);
      save(
        new Blob([data], { type: "text/plain;charset=utf-8" }),
        baseName(file.name) + "." + (lang || "original") + "." + format,
      );
    } catch (e) {
      setError(e.message);
    }
  }

  const report = useMemo(() => {
    const variants = new Map();
    for (const [i, c] of cues.entries()) {
      const key = plainText(c.text),
        value = results[view]?.[i]?.trim();
      if (!value) continue;
      if (!variants.has(key)) variants.set(key, new Set());
      variants.get(key).add(value);
    }
    return cues.map((c, i) => {
      const list = issues(c, results[view]?.[i], cues[i - 1], view).map((t) =>
        en
          ? {
              Manquant: "Missing",
              Lisibilité: "Readability",
              "Texte inchangé": "Unchanged text",
              "Longueur atypique": "Unusual length",
              "Chiffres différents": "Different numbers",
              Minutage: "Timing",
              Registre: "Register",
            }[t] || t
          : t,
      );
      if (variants.get(plainText(c.text))?.size > 1)
        list.push(tr("Traductions divergentes", "Inconsistent translations"));
      return list;
    });
  }, [file, results, view, locale]);
  function removeModel(id) {
    (async () => {
      const cache = await caches.open(cacheName);
      for (const request of await cache.keys())
        if (cacheId(request.url) === id) await cache.delete(request);
      await refreshCache();
    })().catch((e) => setError(e.message));
  }
  function switchTo(item, batch = false) {
    clearEdit();
    setFiles((old) => [
      ...old.filter((x) => x !== item),
      { file, source, targets, results },
    ]);
    setFile(item.file);
    setSource(item.source || source);
    setTargets(batch ? targets : item.targets || targets);
    setResults(item.results || {});
    resetView();
    clearStatus();
  }
  useEffect(() => {
    if (!file) return;
    const saveDraft = () => {
      write(snapshot)
        .then(() => setStorageError(false))
        .catch(() => setStorageError(true));
      try {
        localStorage.setItem(
          "subctrl-project",
          JSON.stringify({
            id,
            version: 1,
            file,
            source,
            targets,
            results,
            files,
            prefs,
            mode,
          }),
        );
      } catch {
        try {
          localStorage.removeItem("subctrl-project");
        } catch {}
      }
    };
    const timer = setTimeout(saveDraft, 300);
    window.addEventListener("pagehide", saveDraft);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", saveDraft);
    };
  }, [id, file, source, targets, results, files, prefs, mode]);
  useEffect(() => {
    if (auto && !busy) {
      if (!source || !sourceValid || !selected.length) {
        setAuto(false);
        return;
      }
      if (missing.length) {
        start();
        return;
      }
      const next = files.find(
        (x) =>
          (!x.source || x.source === source) &&
          selected.some(
            (t) => !completeTranslation(x.results?.[t], x.file.cues.length),
          ),
      );
      if (next) switchTo(next, true);
      else setAuto(false);
    }
  }, [auto, busy, file, results]);
  const complete = selected.filter((t) =>
    completeTranslation(results[t], cues.length),
  );
  const missing = selected.filter(
    (t) => !completeTranslation(results[t], cues.length),
  );
  const models = source ? uniqueModels(plan(source, missing)) : [];
  const pending = models.filter((m) => !cached.includes(m)),
    mb = Math.ceil(pending.reduce((n, m) => n + modelCatalog[m].mb, 0));
  const sourceValid = cues.length > 0 && cues.every((c) => plainText(c.text));
  const doneCount = selected.reduce(
    (sum, t) => sum + countTranslated(results[t]),
    0,
  );
  const changed = cues.filter((c, i) => c.text !== file?.original[i]).length;
  const shownLanguages = Object.entries(languages).filter(
    ([id, l]) =>
      id !== source &&
      (targets.includes(id) ||
        l.toLowerCase().includes(languageQuery.toLowerCase()) ||
        id.includes(languageQuery.toLowerCase())),
  );
  const displayRows = useMemo(
    () =>
      cues
        .map((cue, index) => ({ cue, index }))
        .filter(({ cue, index }) => {
          const translated = results[view]?.[index] || "";
          if (filter === "missing" && isTranslated(translated)) return false;
          if (filter === "quality" && !report[index].length) return false;
          if (
            filter === "review" &&
            (!isTranslated(translated) || !cueMetrics(cue, translated).warning)
          )
            return false;
          const needle = query.trim().toLocaleLowerCase();
          return (
            !needle ||
            [cue.id, cue.time, cue.text, translated].some((t) =>
              t.toLocaleLowerCase().includes(needle),
            )
          );
        }),
    [cues, results, view, query, filter],
  );
  const pageCount = Math.max(1, Math.ceil(displayRows.length / pageSize)),
    currentPage = Math.min(page, pageCount - 1);
  function clearStatus() {
    setStatus("");
    setProgress(0);
    setError("");
  }
  function resetResults() {
    setResults({});
    setActive("");
    clearStatus();
  }
  function resetView() {
    setQuery("");
    setFilter("all");
    setPage(0);
  }
  function attach(name, raw) {
    try {
      const parsed = parseFile(raw),
        lang = detectLanguage(parsed);
      clearEdit();
      setId(crypto.randomUUID());
      setFiles([]);
      setPrefs({ ...prefs, gloss: "" });
      setFile({ name, cues: parsed, original: parsed.map((c) => c.text) });
      setSource(lang);
      setTargets((v) => {
        const keep = v.filter((t) => t !== lang);
        return keep.length ? keep : [lang === "en" ? "fr" : "en"];
      });
      resetResults();
      resetView();
    } catch (e) {
      setError(e.message);
    }
  }
  async function read(list) {
    if (!list.length || busy) return;
    const id = ++importId.current;
    try {
      if (list.length === 1) {
        const f = list[0];
        if (/\.subctrl$/i.test(f.name)) {
          const p = imported(await f.text());
          if (id === importId.current) openProject(p);
          return;
        }
        if (
          !/\.(srt|vtt|ass)$/i.test(f.name) &&
          (/^(video|audio)\//.test(f.type) ||
            /\.(wav|mp3|mp4|mov|m4a|webm|flac)$/i.test(f.name))
        )
          return transcribe(f);
      }
      const items = await Promise.all(
        [...list].map(async (f) => {
          const bytes = await f.arrayBuffer(),
            u = new Uint8Array(bytes);
          const enc =
            u[0] === 255 && u[1] === 254
              ? "utf-16le"
              : u[0] === 254 && u[1] === 255
                ? "utf-16be"
                : "utf-8";
          const raw = new TextDecoder(enc, { fatal: true }).decode(bytes),
            parsed = parseFile(raw);
          return {
            raw,
            file: {
              name: f.name,
              cues: parsed,
              original: parsed.map((c) => c.text),
            },
          };
        }),
      );
      if (id !== importId.current) return;
      attach(items[0].file.name, items[0].raw);
      setFiles(items.slice(1).map(({ file }) => ({ file })));
      setDraft(null);
    } catch (e) {
      setError(e.message);
    }
  }
  function changeSource(index, text) {
    if (busy || cues[index].text === text) return;
    record();
    setChoices([]);
    const next = cues.map((c, i) => (i === index ? { ...c, text } : c));
    setFile((f) => ({ ...f, cues: next }));
    setResults((r) =>
      affectedCues(cues, next, index, mode).reduce(
        (result, i) =>
          Object.fromEntries(
            Object.entries(invalidateCue(result, i)).map(([t, list]) => [
              t,
              locked(i, t) ? result[t] : list,
            ]),
          ),
        r,
      ),
    );
    clearStatus();
  }
  function toggleTarget(id) {
    setTargets((t) =>
      t.includes(id) ? t.filter((x) => x !== id) : [...t, id],
    );
    clearStatus();
  }
  function stop() {
    job.current++;
    setAuto(false);
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setStatus(
      tr(
        "Traitement arrêté · segments conservés.",
        "Stopped · completed segments kept.",
      ),
    );
    refreshCache();
  }
  function start(restart = false, only = null, benchmark = false) {
    if (!source || !selected.length || !sourceValid || busy) return;
    const chosen = only === null && !benchmark ? selected : [view];
    if(!authorize({...prefs,source,targets:chosen}))return;
    const existing = benchmark
      ? {}
      : only !== null
        ? {
            ...results,
            [view]: cues.map((_, i) =>
              i === only ? "" : results[view]?.[i] || "skip",
            ),
          }
        : restart
          ? Object.fromEntries(
              Object.entries(results).map(([t, v]) => [
                t,
                selected.includes(t)
                  ? v.map((text, i) => (locked(i, t) ? text : ""))
                  : v,
              ]),
            )
          : results;
    const work = createWork(
      source,
      chosen,
      cues.map((c) => c.text),
      existing,
    );
    if (!work.length) {
      setStatus(
        tr("Tous les segments sont verrouillés.", "All segments are locked."),
      );
      return;
    }
    if (!benchmark) record();
    if (restart) setResults(existing);
    clearStatus();
    setBusy(true);
    setStatus(tr("Initialisation du moteur…", "Starting engine…"));
    follow.current = true;
    setFilter("all");
    setQuery("");
    setPage(0);
    const w = new Worker(new URL("./translate.worker.js", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    const finish = () => {
      w.terminate();
      worker.current = null;
      setBusy(false);
      refreshCache();
    };
    w.onmessage = ({ data: d }) => {
      if (worker.current !== w) return;
      switch (d.type) {
        case "loading":
          setStatus(
            tr("Chargement du modèle ", "Loading model ") +
              d.pair.toUpperCase() +
              " · " +
              d.device.toUpperCase(),
          );
          break;
        case "download":
          setStatus(
            tr("Modèle ", "Model ") +
              d.pair.toUpperCase() +
              " · " +
              d.file +
              " · " +
              Math.round(d.progress) +
              " %",
          );
          break;
        case "ready":
          setStatus(
            tr("Traduction locale · ", "Local translation · ") +
              d.device.toUpperCase(),
          );
          break;
        case "fallback":
          setStatus(
            tr(
              "WebGPU indisponible, passage au mode WASM.",
              "WebGPU unavailable. Switching to WASM.",
            ),
          );
          break;
        case "progress":
          setProgress(Math.round((d.done / d.total) * 100));
          setStatus(
            tr("Traduction ", "Translation ") +
              d.pair.toUpperCase() +
              " · " +
              d.device.toUpperCase() +
              (d.elapsed
                ? " · ~" +
                  Math.ceil(
                    ((d.elapsed / 1000) * (d.total - d.done)) / d.done,
                  ) +
                  tr(" s restantes", " s left")
                : ""),
          );
          break;
        case "cue":
          if (benchmark) break;
          setResults((r) =>
            updateCue(r, d.target, d.index, d.text, cues.length),
          );
          if (follow.current) setActive(d.target);
          break;
        case "revision":
          setStatus(
            tr("Révision Ollama · ", "Ollama review · ") + (d.index + 1),
          );
          break;
        case "complete":
          if (!benchmark && d.changes?.length)
            setResults((old) => {
              const next = { ...old };
              for (const t of chosen) next[t] = [...(old[t] || [])];
              for (const c of d.changes)
                if (next[c.target][c.index] === c.previous)
                  next[c.target][c.index] = c.text;
              return next;
            });
          if (d.elapsed)
            setStats((prev) =>
              [
                (benchmark ? "Test · " : "") +
                  engines[engine].label +
                  " · " +
                  (d.backend || device) +
                  " · " +
                  source +
                  " → " +
                  chosen.join(", ") +
                  " · " +
                  (d.elapsed / 1000).toFixed(1) +
                  " s · " +
                  d.done +
                  " segments · " +
                  d.hits +
                  tr(" réutilisations", " reused"),
                ...prev,
              ].slice(0, 6),
            );
          setProgress(100);
          setStatus(
            benchmark
              ? tr(
                  "Test terminé · voir Performances",
                  "Test complete · see Performance",
                )
              : tr("Traduction terminée", "Translation complete"),
          );
          finish();
          break;
        case "error":
          setAuto(false);
          setError(
            tr("Traduction interrompue : ", "Translation interrupted · ") +
              d.message,
          );
          setStatus(
            tr(
              "Segments déjà traduits conservés.",
              "Existing translations kept.",
            ),
          );
          finish();
          break;
      }
    };
    w.onerror = (e) => {
      setAuto(false);
      setError(
        e.message ||
          tr("Impossible de démarrer le moteur.", "Cannot start the engine."),
      );
      finish();
    };
    w.postMessage({
      ...prefs,
      ...policyData(),
      characters,
      speakers: cues.map((c) => c.speaker),
      source,
      targets: chosen,
      texts: (benchmark ? cues.slice(0, 3) : cues).map((c) => c.text),
      device,
      existing,
      times: cues.map((c) => c.time),
      scenes: cues.map((c) => c.scene),
      mode,
    });
  }
  const filename = (t) =>
    baseName(file.name).replace(/[\\/]/g, "_") + "." + t + ".srt";
  async function exportZip() {
    try {
      const zip = new JSZip();
      complete.forEach((t) =>
        zip.file(
          filename(t).replace(/srt$/, format),
          serialize(format, cues, results[t], t, fps),
        ),
      );
      files.forEach((x, i) => {
        for (const [lang, rows] of Object.entries(x.results || {})) {
          if (
            x.targets?.includes(lang) &&
            completeTranslation(rows, x.file.cues.length)
          )
            zip.file(
              i +
                2 +
                "-" +
                baseName(x.file.name).replace(/[\\/]/g, "_") +
                "." +
                lang +
                "." +
                format,
              serialize(format, x.file.cues, rows, lang, fps),
            );
        }
      });
      save(
        await zip.generateAsync({ type: "blob" }),
        baseName(file.name) + "-translations.zip",
      );
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <header>
        <div className="top">
          <a className="brand" href="./">
            <span className="logo">
              <Captions size={24} />
            </span>
            Sub<span>CTRL</span>
          </a>
          <nav>
            {[
              ["studio", "Studio"],
              ["library", tr("Bibliothèque", "Library")],
              ["models", tr("Modèles", "Models")],
            ].map(([key, title]) => (
              <button
                key={key}
                aria-pressed={key === area}
                disabled={busy}
                onClick={() => go(key)}
              >
                {title}
              </button>
            ))}
          </nav>
          <div className="header-actions">
            <select
              aria-label="Interface"
              value={locale}
              onChange={(e) => {
                setLocale(e.target.value);
                changeLocale(e.target.value);
              }}
            >
              <option value="fr">FR</option>
              <option value="en">EN</option>
            </select>
            {install && (
              <button
                className="secondary"
                onClick={() => {
                  install.prompt();
                  setInstall(null);
                }}
              >
                {tr("Installer", "Install")}
              </button>
            )}
            <span className="local">
              <span className="dot" /> {tr("100 % local", "100% local")}
            </span>
            <button
              className="icon-btn"
              disabled={busy}
              title={tr("Cache des modèles", "Model cache")}
              aria-label={tr("Cache des modèles", "Model cache")}
              onClick={() => {
                if (area !== "studio") navigate("studio");
                setCacheOpen(!cacheOpen);
                refreshCache();
              }}
            >
              <HardDrive size={19} />
            </button>
            <button
              className="icon-btn"
              aria-label={tr("Changer le thème", "Switch theme")}
              title={tr("Changer le thème", "Switch theme")}
              onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
            >
              {theme === "dark" ? <Sun size={20} /> : <Moon size={20} />}
            </button>
            <a
              className="icon-btn"
              aria-label="GitHub"
              href="https://github.com/maelremrem/ia-srt-translate"
              target="_blank"
              rel="noreferrer"
            >
              <Github size={20} />
            </a>
          </div>
        </div>
      </header>
      <main>
        {area === "library" && (
          <Library
            open={openProject}
            newFile={fresh}
            download={downloadProject}
            current={id}
            remove={(key) => {
              if (key === id) {
                fresh();
                navigate("library");
              }
              if (key === id || draft?.id === key) {
                localStorage.removeItem("subctrl-project");
                setDraft(null);
              }
            }}
          />
        )}
        {area === "models" && (
          <Models
            {...{ stats, busy, removeModel, inventory, status, stop, error }}
            professional={professional}
            download={downloadModel}
            select={(engine) => {
              setPrefs({ ...prefs, engine });
              navigate("studio");
            }}
          />
        )}
        <div hidden={area !== "studio"}>
          {!file && (
            <section className="intro">
              <div className="intro-copy">
                <h1>
                  {tr("Traduisez vos", "Translate your")}{" "}
                  <span>{tr("sous-titres.", "subtitles.")}</span>
                </h1>
                <p>
                  {tr(
                    "Plusieurs langues, les mêmes timecodes. Directement dans votre navigateur.",
                    "Multiple languages, same timecodes. Right in your browser.",
                  )}
                </p>
              </div>
              <div className="filmstrip" aria-hidden="true">
                <div className="film-frame">
                  <Captions size={58} strokeWidth={1.2} />
                </div>
              </div>
            </section>
          )}
          {cacheOpen && (
            <section className="card cache">
              <div>
                <h2>{tr("Modèles locaux", "Local models")}</h2>
                <p>
                  {tr(
                    "Les poids partagés sont retirés pour toutes les langues concernées.",
                    "Shared weights will be removed for all affected languages.",
                  )}
                </p>
                {inventory.map((id) => (
                  <button
                    key={id}
                    className="secondary"
                    disabled={busy}
                    onClick={() => removeModel(id)}
                  >
                    {tr("Retirer", "Remove")} {id} ×
                  </button>
                ))}
                {!inventory.length && <p>{tr("Cache vide", "Empty cache")}</p>}
              </div>
              <button
                className="secondary"
                disabled={busy}
                onClick={async () => {
                  try {
                    await caches.delete(cacheName);
                    await refreshCache();
                  } catch (e) {
                    setError(e.message);
                  }
                }}
              >
                <RotateCcw size={15} /> {tr("Vider le cache", "Clear cache")}
              </button>
            </section>
          )}
          <div className="workspace">
            <aside className="card settings">
              <h2>
                <FileText size={19} /> {tr("Fichier source", "Source file")}
              </h2>
              <input
                type="file"
                multiple
                accept=".srt,.vtt,.ass,.subctrl,audio/*,video/*,application/x-subrip"
                ref={input}
                hidden
                onChange={(e) => {
                  read(e.target.files);
                  e.target.value = "";
                }}
              />
              {!file ? (
                <button
                  className={"drop " + (drag ? "drag" : "")}
                  disabled={busy}
                  onClick={() => input.current.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    read(e.dataTransfer.files);
                  }}
                >
                  <span className="upload-icon">
                    <Upload size={23} />
                  </span>
                  <strong>
                    {tr(
                      "Déposez vos sous-titres ou un média",
                      "Drop subtitles or media here",
                    )}
                  </strong>
                  <small>
                    {tr(
                      "SRT, VTT, ASS, .subctrl · audio ou vidéo",
                      "SRT, VTT, ASS, .subctrl · audio or video",
                    )}
                  </small>
                </button>
              ) : (
                <div className="file-loaded">
                  <span className="file-icon">
                    <FileText size={22} />
                  </span>
                  <div>
                    <strong>{file.name}</strong>
                    <small>
                      {cues.length} {tr("sous-titres", "subtitles")}
                    </small>
                  </div>
                  <button
                    className="icon-btn"
                    aria-label={tr("Retirer le fichier", "Remove file")}
                    disabled={busy}
                    onClick={() => {
                      if (
                        !confirm(
                          tr(
                            "Fermer le projet ? Il restera dans la bibliothèque.",
                            "Close this project? It will remain in the library.",
                          ),
                        )
                      )
                        return;
                      write(snapshot)
                        .then(fresh)
                        .catch((e) => setError(e.message));
                      return;
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>
              )}
              {!file && (
                <details>
                  <summary>
                    {tr(
                      "Transcription Whisper · audio / vidéo",
                      "Whisper transcription · audio / video",
                    )}
                  </summary>
                  <p className="hint">
                    {tr(
                      "Un média à la fois. Décodage en mémoire, selon les codecs du navigateur.",
                      "One file at a time. Decoded in memory using browser codecs.",
                    )}
                  </p>
                  <select
                    disabled={busy}
                    aria-label={tr("Langue audio", "Audio language")}
                    value={audioLang}
                    onChange={(e) => setAudioLang(e.target.value)}
                  >
                    <option value="">
                      {tr("Détection automatique", "Auto-detect")}
                    </option>
                    {Object.entries(languages).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <label>
                    <input
                      disabled={busy}
                      type="checkbox"
                      checked={diarize}
                      onChange={(e) => setDiarize(e.target.checked)}
                    />
                    {tr(
                      "Repérer les voix par blocs de 10 s (PyAnnote)",
                      "Identify voices in 10 s blocks (PyAnnote)",
                    )}
                  </label>
                  <button
                    disabled={busy}
                    className="secondary"
                    onClick={() => input.current.click()}
                  >
                    {tr("Importer et transcrire", "Import and transcribe")}
                  </button>
                </details>
              )}
              {!file && draft && (
                <>
                  <button
                    className="secondary restart"
                    onClick={() => {
                      openProject(draft);
                    }}
                  >
                    {tr("Reprendre", "Resume")} {draft.file.name}
                  </button>
                  <button
                    className="link-button"
                    onClick={() => {
                      localStorage.removeItem("subctrl-project");
                      setDraft(null);
                    }}
                  >
                    {tr("Masquer la reprise", "Hide draft")}
                  </button>
                </>
              )}
              {file && (
                <p className="hint">
                  {storageError
                    ? tr(
                        "Stockage indisponible. Exportez avant de fermer.",
                        "Storage unavailable. Export before closing.",
                      )
                    : tr(
                        "Sauvegarde locale · bibliothèque",
                        "Saved locally · library",
                      )}
                </p>
              )}
              {files.map((x, i) => (
                <button
                  key={i}
                  className="link-button"
                  disabled={busy}
                  onClick={() => switchTo(x)}
                >
                  {x.file.name}{" "}
                  {x.targets?.every((t) =>
                    completeTranslation(x.results[t], x.file.cues.length),
                  )
                    ? "✓"
                    : ""}
                </button>
              ))}
              {!file && !busy && (
                <button
                  className="link-button"
                  onClick={() => attach("exemple.srt", demo)}
                >
                  {tr("Essayer avec un fichier exemple", "Try a sample file")}{" "}
                  <ArrowRight size={14} />
                </button>
              )}
              <div className="rule" />
              <h2>
                <Languages size={19} /> {tr("Langues", "Languages")}
              </h2>
              <label htmlFor="source">
                {tr("Langue d'origine", "Source language")}
              </label>
              <div className="select-wrap">
                <select
                  id="source"
                  disabled={busy}
                  value={source}
                  onChange={(e) => {
                    if (
                      Object.keys(results).length &&
                      !confirm(
                        tr(
                          "Changer de langue effacera les traductions, y compris les verrouillages. Continuer ?",
                          "Changing the language will clear translations, including locked segments. Continue?",
                        ),
                      )
                    )
                      return;
                    clearStatus();
                    history.current = { past: [], future: [] };
                    if (file)
                      metadata({
                        cues: cues.map((c) => ({ ...c, locks: [] })),
                      });
                    setSource(e.target.value);
                    setTargets((t) => t.filter((x) => x !== e.target.value));
                    resetResults();
                  }}
                >
                  <option value="">
                    {tr("Choisir une langue", "Choose a language")}
                  </option>
                  {Object.entries(languages).map(([id, l]) => (
                    <option key={id} value={id}>
                      {l}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} />
              </div>
              <div className="label-row">
                <label htmlFor="language-search">
                  {tr("Langues cibles", "Target languages")}
                </label>
                <small>
                  {selected.length} {tr("sélectionnée(s)", "selected")}
                </small>
              </div>
              <div className="search-field">
                <Search size={16} />
                <input
                  id="language-search"
                  placeholder={tr("Rechercher une langue", "Search languages")}
                  value={languageQuery}
                  onChange={(e) => setLanguageQuery(e.target.value)}
                />
              </div>
              <div className="language-grid language-scroll">
                {shownLanguages.map(([id, l]) => (
                  <button
                    key={id}
                    disabled={busy}
                    aria-pressed={targets.includes(id)}
                    className={
                      "language " + (targets.includes(id) ? "selected" : "")
                    }
                    onClick={() => toggleTarget(id)}
                  >
                    <span className="lang-code">{id.toUpperCase()}</span>
                    <span className="language-name">{l}</span>
                    {targets.includes(id) && <Check size={14} />}
                  </button>
                ))}
              </div>
              {busy ? (
                <button className="primary stop" onClick={stop}>
                  <X size={17} /> {tr("Arrêter", "Stop")}
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={
                    !file ||
                    !source ||
                    !selected.length ||
                    !sourceValid ||
                    !missing.length
                  }
                  onClick={() => start(false)}
                >
                  <Languages size={19} />{" "}
                  {doneCount && missing.length
                    ? tr("Compléter / reprendre", "Complete / resume")
                    : !missing.length && selected.length
                      ? tr("Traduit", "Translated")
                      : tr("Traduire", "Translate") +
                        (selected.length > 1
                          ? " en " + selected.length + " langues"
                          : "")}
                  <ArrowRight size={18} />
                </button>
              )}
              <div className="rule" />
              <h2>
                <Monitor size={19} /> {tr("Moteur local", "Local engine")}
              </h2>
              <Settings {...{ prefs, setPrefs, cues, busy, professional, ollamaReviewed, reviewOllama }} />
              {engine==='marian'&&source&&selected.length>0&&<div className="license-route">{[...new Set(plan(source,selected).map(k=>modelCatalog[k].id))].map(id=><p key={id} className="hint">{id}<br/><LicenseBadge id={id}/></p>)}</div>}
              <button className="terms-link" disabled={busy} onClick={()=>openTerms(true)}>{tr('Licences des modèles','Model licenses')} · {professional?tr('Professionnel','Professional'):tr('Personnel','Personal')}</button>
              <div hidden={engine === "ollama"}>
                <div className="select-wrap">
                  <select
                    aria-label={tr("Moteur local", "Local engine")}
                    value={device}
                    disabled={busy}
                    onChange={(e) => setDevice(e.target.value)}
                  >
                    <option value="auto">
                      {tr(
                        "Automatique (WebGPU / WASM)",
                        "Automatic (WebGPU / WASM)",
                      )}
                    </option>
                    <option value="wasm">
                      {tr("WASM · processeur", "WASM · CPU")}
                    </option>
                    <option value="webgpu">
                      {tr("WebGPU · carte graphique", "WebGPU · GPU")}
                    </option>
                  </select>
                  <ChevronDown size={16} />
                </div>
              </div>
              <label htmlFor="context">
                {tr("Contexte de traduction", "Translation context")}
              </label>
              <div className="select-wrap">
                <select
                  id="context"
                  value={mode}
                  disabled={busy}
                  onChange={(e) => {
                    setMode(e.target.value);
                    clearStatus();
                  }}
                >
                  <option value="sliding">
                    {tr(
                      "Cinéma · ±10 segments max.",
                      "Cinema · up to ±10 segments",
                    )}
                  </option>
                  <option value="context">
                    {tr(
                      "Équilibré · jusqu’à 6 segments",
                      "Balanced · up to 6 segments",
                    )}
                  </option>
                  <option value="sentence">
                    {tr("Phrases complètes", "Full sentences")}
                  </option>
                  <option value="segment">
                    {tr(
                      "Rapide · segment par segment",
                      "Fast · individual segments",
                    )}
                  </option>
                </select>
                <ChevronDown size={16} />
              </div>
              <p className="hint context-note">
                {mode === "sliding"
                  ? tr(
                      "Fenêtre glissante limitée à 400 caractères autour de la phrase.",
                      "Sliding window of up to 400 characters around each sentence.",
                    )
                  : mode === "context"
                    ? tr(
                        "Traduit les phrases voisines ensemble, puis répartit le texte sur les timecodes d’origine.",
                        "Translates adjacent sentences together, then redistributes text across the original timecodes.",
                      )
                    : mode === "sentence"
                      ? tr(
                          "Regroupe les segments qui composent une même phrase.",
                          "Combines segments from the same sentence.",
                        )
                      : tr(
                          "Traduit chaque segment indépendamment.",
                          "Translates each segment independently.",
                        )}{" "}
                {mode !== "segment" &&
                  tr(
                    "Relisez le découpage. Modifier une phrase partagée réinitialise ses traductions.",
                    "Check line breaks. Editing a shared sentence resets its translations.",
                  )}
                {doneCount > 0 &&
                  tr(
                    " Pour appliquer ce réglage aux résultats existants, utilisez Tout retraduire.",
                    " Use Retranslate all to apply this setting to existing translations.",
                  )}
              </p>
              <p className="engine-note">
                <Zap size={15} />{" "}
                {engine !== "marian" ? (
                  engines[engine].label +
                  (inventory.includes(engines[engine].id)
                    ? tr(" · en cache", " · cached")
                    : engine === "ollama"
                      ? ""
                      : tr(
                          " · plusieurs centaines de Mo",
                          " · several hundred MB",
                        ))
                ) : (
                  <>
                    MarianMT · INT8{" "}
                    {models.length > 0 &&
                      "· " +
                        (mb
                          ? "~" +
                            mb +
                            tr(" Mo à télécharger", " MB to download")
                          : tr("poids en cache", "cached weights"))}
                  </>
                )}
              </p>
              {engine === "marian" &&
                source &&
                missing.some((t) => route(source, t).length > 1) && (
                  <p className="hint">
                    {tr(
                      "Certaines traductions passent par l'anglais.",
                      "Some translations go through English.",
                    )}
                  </p>
                )}
              {file && !sourceValid && (
                <p className="hint warning">
                  {tr(
                    "Complétez les segments source vides.",
                    "Fill in empty source segments.",
                  )}
                </p>
              )}
              {!busy && doneCount > 0 && (
                <button
                  className="secondary restart"
                  disabled={!sourceValid || !selected.length}
                  onClick={() => {
                    if (
                      window.confirm(
                        tr(
                          "Relancer toutes les traductions sélectionnées ? Les traductions non verrouillées seront remplacées.",
                          "Retranslate all selected languages? Unlocked translations will be replaced.",
                        ),
                      )
                    )
                      start(true);
                  }}
                >
                  <RefreshCw size={15} />{" "}
                  {tr("Tout retraduire", "Retranslate all")}
                </button>
              )}
              {files.length > 0 && (
                <button
                  className="secondary restart"
                  disabled={busy || !sourceValid || !source || !selected.length}
                  onClick={() => setAuto(true)}
                >
                  {tr(
                    "Traduire le lot · même langue source",
                    "Translate batch · same source language",
                  )}
                </button>
              )}
              <button
                className="link-button"
                disabled={busy || !sourceValid || !source || !view}
                onClick={() => start(false, null, true)}
              >
                {tr("Tester le modèle sur 3 segments", "Test on 3 segments")}
              </button>
              {stats.length > 0 && (
                <details>
                  <summary>
                    {tr(
                      "Performances · chargement inclus",
                      "Performance · includes loading",
                    )}
                  </summary>
                  {stats.map((v, i) => (
                    <p key={i} className="hint">
                      {v}
                    </p>
                  ))}
                </details>
              )}
              <div className="privacy">
                <Lock size={15} />{" "}
                {tr(
                  "Aucun sous-titre envoyé sur Internet.",
                  "Subtitles stay on this device.",
                )}
              </div>
            </aside>
            <section className="card preview">
              <div className="preview-head">
                <div>
                  <h2>{tr("Aperçu des sous-titres", "Subtitle preview")}</h2>
                  <p>
                    {file
                      ? cues.length +
                        " segments · " +
                        changed +
                        tr(" modifié(s)", " edited")
                      : tr(
                          "Importez des sous-titres pour commencer.",
                          "Import subtitles to get started.",
                        )}
                  </p>
                </div>
                <div className="preview-actions">
                  {file && (
                    <>
                      <select
                        aria-label={tr("Format d’export", "Export format")}
                        value={format}
                        onChange={(e) => setFormat(e.target.value)}
                      >
                        {["srt", "vtt", "ass", "fcpxml"].map((f) => (
                          <option key={f} value={f}>
                            {f.toUpperCase()}
                          </option>
                        ))}
                      </select>
                      {format === "fcpxml" && (
                        <select
                          aria-label={tr("Cadence", "Frame rate")}
                          value={fps}
                          onChange={(e) => setFps(+e.target.value)}
                        >
                          {[24, 25, 30, 50, 60].map((f) => (
                            <option key={f} value={f}>
                              {f} fps
                            </option>
                          ))}
                        </select>
                      )}
                    </>
                  )}
                  {file && (
                    <button
                      className="secondary"
                      disabled={!sourceValid}
                      onClick={() => exportTrack(null)}
                    >
                      <Download size={16} /> Original
                    </button>
                  )}
                  {complete.length > 0 && (
                    <button className="secondary" onClick={exportZip}>
                      <Download size={16} />{" "}
                      {files.length ? tr("ZIP du lot", "Batch ZIP") : "ZIP"}
                    </button>
                  )}
                </div>
              </div>
              {error && (
                <div role="alert" className="error">
                  <CircleAlert size={18} />
                  <span>{error}</span>
                  <button
                    className="icon-btn"
                    aria-label={tr("Fermer l'erreur", "Dismiss error")}
                    onClick={() => setError("")}
                  >
                    <X size={15} />
                  </button>
                </div>
              )}
              {(busy || status) && (
                <div className="progress-box" role="status">
                  <div>
                    <span>{status}</span>
                    <strong>{progress}%</strong>
                  </div>
                  <progress value={progress} max="100" />
                </div>
              )}
              {!file ? (
                <div className="empty">
                  <div className="empty-icon">
                    <Captions size={37} strokeWidth={1.5} />
                  </div>
                  <h3>
                    {tr("Vos sous-titres, ici.", "Your subtitles go here.")}
                  </h3>
                  <p>
                    {tr(
                      "Le texte original et les traductions apparaîtront côte à côte pour faciliter la relecture.",
                      "The original text and translations will appear side by side for review.",
                    )}
                  </p>
                </div>
              ) : (
                <>
                  <div className="bar project">
                    <b>{file.title || file.name}</b>
                    <button onClick={remember}>
                      {tr("Enregistrer une version", "Save version")}
                    </button>
                    <button onClick={() => downloadProject(snapshot)}>
                      {tr("Exporter .subctrl", "Export .subctrl")}
                    </button>
                    {message && <small>{message}</small>}
                  </div>
                  {area === "studio" && (
                    <Timeline
                      {...{
                        cues,
                        index,
                        choose,
                        media,
                        busy,
                        edit,
                        undo,
                        redo,
                        metadata,
                        sceneBatch,
                      }}
                      setMedia={linkMedia}
                      values={results[view]}
                      history={{
                        undo: history.current.past.length,
                        redo: history.current.future.length,
                      }}
                    />
                  )}
                  <div className="tools">
                    <details>
                      <summary>
                        {tr("Film et personnages", "Film and characters")}
                      </summary>
                      <div className="bar">
                        {[
                          ["title", tr("Titre", "Title")],
                          ["series", tr("Série", "Series")],
                          ["season", tr("Saison", "Season")],
                          ["episode", tr("Épisode", "Episode")],
                        ].map(([key, label]) => (
                          <label key={key}>
                            {label}
                            <input
                              disabled={busy}
                              value={file[key] || ""}
                              onChange={(e) =>
                                metadata({ [key]: e.target.value })
                              }
                            />
                          </label>
                        ))}
                        <label>
                          {tr("Personnage ·", "Character ·")} {index + 1}
                          <input
                            disabled={busy}
                            list="names"
                            key={index + "-" + cues[index].speaker}
                            defaultValue={cues[index].speaker || ""}
                            onBlur={(e) => {
                              if (
                                e.target.value !== (cues[index].speaker || "")
                              )
                                edit("meta", index, {
                                  speaker: e.target.value,
                                });
                            }}
                          />
                        </label>
                        <datalist id="names">
                          {characters.map((v) => (
                            <option key={v}>{v}</option>
                          ))}
                        </datalist>
                        <button
                          disabled={
                            busy ||
                            mergeRules(prefs.gloss, related.rules) ===
                              prefs.gloss
                          }
                          onClick={() => {
                            setPrefs({
                              ...prefs,
                              gloss: mergeRules(prefs.gloss, related.rules),
                            });
                            notify(
                              tr("Glossaire complété", "Glossary updated"),
                            );
                          }}
                        >
                          {tr(
                            "Charger le glossaire de la série",
                            "Load series glossary",
                          )}
                        </button>
                        <button
                          disabled={busy || !file.series || !source || !view}
                          onClick={memory}
                        >
                          {tr(
                            "Réutiliser les traductions verrouillées de la série",
                            "Reuse locked translations from this series",
                          )}
                        </button>
                      </div>
                      <p className="hint">{characters.join(" · ")}</p>
                    </details>
                    <details>
                      <summary>
                        {tr("Comparer les modèles", "Compare models")}
                      </summary>
                      <div className="bar">
                        {engines[engine].label} +{" "}
                        <select
                          aria-label={tr(
                            "Modèle de comparaison",
                            "Comparison model",
                          )}
                          disabled={busy}
                          value={alternate}
                          onChange={(e) => setAlternate(e.target.value)}
                        >
                          {Object.entries(engines).map(([k, m]) => (
                            <option key={k} value={k} disabled={professional&&k!=="marian"&&engineRisk(k)!=="permissive"}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                        <button
                          disabled={
                            busy ||
                            !sourceValid ||
                            !source ||
                            !view ||
                            engine === alternate
                          }
                          onClick={compare}
                        >
                          {tr("Comparer le segment", "Compare segment")}{" "}
                          {index + 1}
                        </button>
                      </div>
                      <div className="variants">
                        {choices
                          .filter((c) => c.i === index && c.lang === view)
                          .map((c) => (
                            <article key={c.engine}>
                              <b>{engines[c.engine].label}</b>
                              <p dir="auto">{c.text}</p>
                              <button
                                disabled={busy || locked(index)}
                                className="secondary"
                                onClick={() => setText(index, c.text)}
                              >
                                {tr("Utiliser", "Use")}
                              </button>
                            </article>
                          ))}
                      </div>
                    </details>
                  </div>

                  <div className="tools">
                    <details>
                      <summary>
                        {tr("Révision ·", "Review ·")}{" "}
                        {report.filter((r) => r.length).length}{" "}
                        {tr("à vérifier", "to check")}
                      </summary>
                      <p className="hint">
                        {tr(
                          "Utilisez la recherche pour remplacer dans toute la traduction affichée.",
                          "Use search to replace text across the current translation.",
                        )}
                      </p>
                      <input
                        placeholder={tr("Remplacer par…", "Replace with…")}
                        value={replacement}
                        onChange={(e) => setReplacement(e.target.value)}
                      />
                      <button
                        className="secondary"
                        disabled={
                          busy || !query.trim() || !view || !results[view]
                        }
                        onClick={() => {
                          if (
                            confirm(
                              tr(
                                "Remplacer toutes les occurrences exactes de « ",
                                "Replace all exact matches of « ",
                              ) +
                                query +
                                " » ?",
                            )
                          ) {
                            record();
                            setResults((r) => ({
                              ...r,
                              [view]: r[view].map((v, i) =>
                                locked(i)
                                  ? v
                                  : v.replaceAll(query, () => replacement),
                              ),
                            }));
                          }
                        }}
                      >
                        {tr("Tout remplacer", "Replace all")}
                      </button>
                      <button
                        className="secondary"
                        onClick={() =>
                          save(
                            new Blob([
                              JSON.stringify(
                                cues.map((c, i) => ({
                                  id: c.id,
                                  time: c.time,
                                  issues: report[i],
                                })),
                                null,
                                2,
                              ),
                            ]),
                            "controle-" + view + ".json",
                          )
                        }
                      >
                        {tr("Rapport qualité", "Quality report")}
                      </button>
                    </details>
                  </div>
                  <div className="tabs">
                    <span className="tab source-tab">
                      {languages[source] || "Original"} <small>Source</small>
                    </span>
                    {selected.map((t) => (
                      <button
                        key={t}
                        className={"tab " + (view === t ? "current" : "")}
                        onClick={() => {
                          setActive(t);
                          follow.current = false;
                          setPage(0);
                        }}
                      >
                        {languages[t]}{" "}
                        {complete.includes(t) ? (
                          <Check size={13} />
                        ) : (
                          <small>
                            {countTranslated(results[t])}/{cues.length}
                          </small>
                        )}
                      </button>
                    ))}
                  </div>
                  <div className="review-toolbar">
                    <div className="search-field">
                      <Search size={15} />
                      <input
                        aria-label={tr(
                          "Rechercher un sous-titre",
                          "Search subtitles",
                        )}
                        placeholder={tr(
                          "Rechercher un sous-titre…",
                          "Search subtitles…",
                        )}
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPage(0);
                        }}
                      />
                    </div>
                    <select
                      aria-label={tr(
                        "Filtrer les sous-titres",
                        "Filter subtitles",
                      )}
                      value={filter}
                      onChange={(e) => {
                        setFilter(e.target.value);
                        setPage(0);
                      }}
                    >
                      <option value="all">
                        {tr("Tous les segments", "All segments")}
                      </option>
                      <option value="missing">
                        {tr("À traduire", "Untranslated")}
                      </option>
                      <option value="quality">
                        {tr("Toutes les alertes", "All warnings")}
                      </option>
                      <option value="review">
                        {tr("À vérifier (lisibilité)", "Check readability")}
                      </option>
                    </select>
                  </div>
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Timecode</th>
                          <th>
                            <span className="edit-heading">
                              Original <Pencil size={12} />
                            </span>
                          </th>
                          <th>
                            {view
                              ? languages[view]
                              : tr("Traduction", "Translation")}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayRows
                          .slice(
                            currentPage * pageSize,
                            (currentPage + 1) * pageSize,
                          )
                          .map(({ cue: c, index: i }) => {
                            const text = results[view]?.[i] || "",
                              edited = c.text !== file.original[i];
                            return (
                              <tr
                                key={i}
                                className={index === i ? "picked" : ""}
                                onFocus={() => selectIndex(i)}
                              >
                                <td>
                                  <button
                                    className="cue-id"
                                    onClick={() => selectIndex(i)}
                                  >
                                    {c.scene ? "◆ " : ""}
                                    {c.id} {c.speaker}
                                  </button>
                                  <code>{c.time.split(/\s+-->\s+/)[0]}</code>
                                  <code className="endtime">
                                    {c.time.split(/\s+-->\s+/)[1]}
                                  </code>
                                  {edited && (
                                    <button
                                      className="reset-cue"
                                      disabled={busy}
                                      title={tr(
                                        "Restaurer le texte importé",
                                        "Restore imported text",
                                      )}
                                      aria-label={
                                        tr(
                                          "Restaurer original ",
                                          "Restore original ",
                                        ) + c.id
                                      }
                                      onClick={() =>
                                        changeSource(i, file.original[i])
                                      }
                                    >
                                      <RotateCcw size={13} />{" "}
                                      {tr("Restaurer", "Restore")}
                                    </button>
                                  )}
                                  {view && source && (
                                    <button
                                      className="reset-cue"
                                      disabled={
                                        busy || !sourceValid || locked(i)
                                      }
                                      onClick={() => {
                                        if (
                                          !text ||
                                          confirm(
                                            tr(
                                              "Remplacer cette traduction ?",
                                              "Replace this translation?",
                                            ),
                                          )
                                        )
                                          start(false, i);
                                      }}
                                    >
                                      {tr("Retraduire", "Retranslate")}
                                    </button>
                                  )}
                                </td>
                                <td>
                                  <textarea
                                    className={edited ? "source-edited" : ""}
                                    aria-label={"Original " + c.id}
                                    disabled={busy}
                                    dir="auto"
                                    rows={Math.max(
                                      2,
                                      Math.ceil(c.text.length / 45),
                                    )}
                                    value={c.text}
                                    onChange={(e) =>
                                      changeSource(i, e.target.value)
                                    }
                                  />
                                  <Metric cue={c} text={c.text} />
                                </td>
                                <td>
                                  {view && (isTranslated(text) || !busy) ? (
                                    <>
                                      <textarea
                                        aria-label={
                                          tr("Traduction ", "Translation ") +
                                          c.id
                                        }
                                        dir="auto"
                                        placeholder={tr(
                                          "À traduire",
                                          "Untranslated",
                                        )}
                                        rows={Math.max(
                                          2,
                                          Math.ceil(text.length / 45),
                                        )}
                                        value={text}
                                        readOnly={!!locked(i)}
                                        onChange={(e) =>
                                          setText(i, e.target.value)
                                        }
                                      />
                                      {text && (
                                        <>
                                          <button
                                            className="reset-cue"
                                            disabled={busy}
                                            aria-pressed={!!locked(i)}
                                            onClick={() =>
                                              edit("meta", i, {
                                                locks: locked(i)
                                                  ? c.locks.filter(
                                                      (k) => k !== view,
                                                    )
                                                  : [...(c.locks || []), view],
                                              })
                                            }
                                          >
                                            <Lock size={12} />
                                            {locked(i)
                                              ? tr("Déverrouiller", "Unlock")
                                              : tr("Verrouiller", "Lock")}
                                          </button>
                                          <Metric cue={c} text={text} />
                                          <small className="warning">
                                            {report[i].join(" · ")}
                                          </small>
                                        </>
                                      )}
                                    </>
                                  ) : (
                                    <span className="placeholder pending-cue">
                                      {busy
                                        ? tr("En attente…", "Pending…")
                                        : "—"}
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                    {!displayRows.length && (
                      <p className="no-rows">
                        {tr(
                          "Aucun segment correspondant.",
                          "No matching segments.",
                        )}
                      </p>
                    )}
                  </div>
                  <div className="pagination">
                    <small>
                      {displayRows.length ? currentPage * pageSize + 1 : 0}–
                      {Math.min(
                        (currentPage + 1) * pageSize,
                        displayRows.length,
                      )}{" "}
                      {tr("sur", "of")} {displayRows.length} segments
                    </small>
                    <div>
                      <button
                        className="icon-btn"
                        aria-label={tr("Page précédente", "Previous page")}
                        disabled={currentPage === 0}
                        onClick={() => setPage(currentPage - 1)}
                      >
                        <ChevronLeft size={17} />
                      </button>
                      <span>
                        {currentPage + 1}/{pageCount}
                      </span>
                      <button
                        className="icon-btn"
                        aria-label={tr("Page suivante", "Next page")}
                        disabled={currentPage >= pageCount - 1}
                        onClick={() => setPage(currentPage + 1)}
                      >
                        <ChevronRight size={17} />
                      </button>
                    </div>
                  </div>
                  <div className="export-bar">
                    <span>
                      {complete.length === selected.length &&
                      selected.length > 0 ? (
                        <Check size={16} />
                      ) : (
                        <Languages size={16} />
                      )}{" "}
                      {doneCount}/{cues.length * selected.length} segments ·{" "}
                      {complete.length}/{selected.length}{" "}
                      {tr("langues", "languages")}
                    </span>
                    <button
                      className="secondary"
                      disabled={!complete.includes(view)}
                      onClick={() => exportTrack(view)}
                    >
                      <Download size={16} /> {tr("Exporter", "Export")}{" "}
                      {view?.toUpperCase()} .{format}
                    </button>
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
        <footer>
          <div className="footer-legal">
            <a className="terms-link" href="./LICENSE.txt" target="_blank" rel="noopener noreferrer">{tr("Licence GPLv3", "GPLv3 license")}</a>
            <a className="terms-link" href={__SUBCTRL_SOURCE_URL__} target="_blank" rel="noopener noreferrer">{tr("Code source","Source code")}</a>
            <button className="terms-link" disabled={busy} onClick={()=>openTerms(true)}>{tr("Conditions d’utilisation","Terms of use")}</button>
          </div>
          <span>
            SubCTRL <span className="version">v1.0.1</span>
          </span>
          <span>
            {tr(
              "Traduction sur votre appareil · Aucun compte requis",
              "On-device translation · No account required",
            )}
          </span>
        </footer>
      </main>
      {termsOpen&&<Terms accepted={terms} locale={locale} setLanguage={code=>{setLocale(code);changeLocale(code)}} onClose={()=>openTerms(false)} onAccept={value=>{try{localStorage.setItem(TERMS_KEY,JSON.stringify(value))}catch{};setTerms(value);reviewOllama('');openTerms(false);if(value.mode==='professional'){setPrefs(p=>({...p,engine:'marian',refine:false}));setAlternate('marian')}}}/>}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
