import {Timeline,decode} from './Timeline'
import {Library,Models} from './Library'
import {projects,write,checkpoint,drop,imported} from './projects'
import {retime,spliceCue,serialize,speakers,lookupMemory} from './edit'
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
  languages,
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
          ? "Repère de relecture : plus de 42 caractères par ligne ou 20 caractères par seconde."
          : "Longueur et vitesse de lecture"
      }
    >
      {m.chars} car. · {m.cps} car/s {m.warning && <CircleAlert size={12} />}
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
};
function App() {
  const [prefs, setPrefs] = useState(defaults),
    [files, setFiles] = useState([]),
    [inventory, setInventory] = useState([]),
    [replacement, setReplacement] = useState(""),
    [stats, setStats] = useState([]),
    [auto, setAuto] = useState(false);
  const { engine } = prefs;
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
 const [area,navigate]=useState('studio'),[id,setId]=useState(()=>crypto.randomUUID()),[index,selectIndex]=useState(0),[media,setMedia]=useState(null),[format,setFormat]=useState('srt'),[fps,setFps]=useState(25),[audioLang,setAudioLang]=useState(''),[diarize,setDiarize]=useState(false),[alternate,setAlternate]=useState('m2m'),[choices,setChoices]=useState([]),[message,notify]=useState(''),[install,setInstall]=useState(null)
 const history=useRef({past:[],future:[]}),job=useRef(0)
 const snapshot={version:1,id,file,source,targets,results,files,prefs,mode}
 const locked=(i,lang=view)=>cues[i]?.locks?.includes(lang)
 function record(){
 const h=history.current
 h.past=[...h.past.slice(-49),{file,results,index}]
 h.future=[]
 }
 function travel(from,to){
 const h=history.current,x=h[from].pop()
 if(!x)return
 h[to].push({file,results,index});setFile(x.file);setResults(x.results);choose(x.index);setChoices([]);clearStatus()
 }
 const undo=()=>travel('past','future'),redo=()=>travel('future','past')
 function choose(i){
 selectIndex(i);setPage(Math.floor(i/pageSize));setFilter('all');setQuery('')
 }
 function metadata(values){setFile(f=>({...f,...values}))}
 function edit(op,i,x,y){
 if(busy)return
 try{
 let next
 if(op==='time')next={file:{...file,cues:retime(cues,i,x,y)},results}
 else if(op==='meta')next={file:{...file,cues:cues.map((c,j)=>i===j?{...c,...x}:c)},results}
 else next=spliceCue(file,results,i,op==='merge',x)
 record();setFile(next.file);setResults(next.results);setChoices([]);clearStatus();choose(i)
 }catch(e){setError(e.message)}
 }
 function setText(i,text){
 if(locked(i))return
 if(!busy)record()
 setResults(r=>updateCue(r,view,i,text,cues.length))
 }
 function sceneBatch(indices){
 const marks=new Set(indices)
 record();metadata({cues:cues.map((c,i)=>marks.has(i)?{...c,scene:true}:c)})
 }
 function clearEdit(){
 job.current++;setMedia(null);selectIndex(0);setChoices([]);notify('');history.current={past:[],future:[]}
 }
 function openProject(p){
 ++importId.current;clearEdit();setFile(p.file);setFiles(p.files||[]);setId(p.id||crypto.randomUUID())
 setResults(p.results);setSource(p.source);setPrefs({...defaults,...p.prefs});setTargets(p.targets);setMode(p.mode);setActive('');setDraft(null)
 resetView();clearStatus();navigate('studio')
 }
 function fresh(){
 ++importId.current;clearEdit();setFile(null);setFiles([]);setId(crypto.randomUUID());setSource('');setPrefs(defaults);resetResults();resetView();setDraft(null);navigate('studio')
 }
 function downloadProject(p){
 save(new Blob([JSON.stringify(p)],{type:'application/json'}),baseName(p.file.name)+'.subctrl')
 }
 async function go(next){
 if(busy&&area!==next)return
 if(file&&next==='library'){
 try{await write(snapshot)}catch(e){setError(e.message);return}
 }
 navigate(next);setCacheOpen(false);refreshCache()
 }
 function remember(){
 checkpoint(snapshot).then(()=>notify('Version enregistrée')).catch(e=>setError(e.message))
 }
 async function memory(){
 try{
 const rows=lookupMemory(await projects(),snapshot,view)
 const n=countTranslated(rows)-countTranslated(results[view])
 if(n>0){record();setResults({...results,[view]:rows})}
 notify(n+' correspondance(s) exacte(s) ajoutée(s).')
 }catch(e){setError(e.message)}
 }
 useEffect(()=>{
 const handle=e=>{e.preventDefault();setInstall(e)}
 window.addEventListener('beforeinstallprompt',handle)
 return ()=>window.removeEventListener('beforeinstallprompt',handle)
 },[])
 useEffect(()=>{
 const hot=e=>{
 if(!file||area!=='studio'||busy||e.target.closest('input,textarea,select,[contenteditable]')||!(e.ctrlKey||e.metaKey))return
 const k=e.key.toLowerCase()
 if(k==='z'||k==='y'){e.preventDefault();if(k==='y'||e.shiftKey)redo();else undo()}
 }
 window.addEventListener('keydown',hot);return()=>window.removeEventListener('keydown',hot)
 })
 useEffect(()=>()=>{if(media?.url)URL.revokeObjectURL(media.url)},[media?.url])
 useEffect(()=>{setChoices([])},[index,view])
 async function linkMedia(f){
 const token=++job.current
 const item={file:f,url:URL.createObjectURL(f),notice:'Décodage audio…'}
 setMedia(item)
 try{const audio=await decode(f);if(token===job.current)setMedia({...item,audio,notice:''})}
 catch{if(token===job.current)setMedia({...item,notice:'Piste audio illisible. Essayez un fichier WAV.'})}
 }
 function extra(data,onDone){
 const w=new Worker(new URL('./translate.worker.js',import.meta.url),{type:'module'})
 worker.current=w
 setBusy(true);clearStatus();setStatus('Initialisation…')
 const close=()=>{w.terminate();worker.current=null;setBusy(false);refreshCache()}
 w.onerror=e=>{close();setError(e.message||'Erreur du moteur');setStatus('')}
 w.onmessage=({data:d})=>{
 if(w!==worker.current)return
 if(d.type==='download')setStatus(d.file+' · '+Math.round(d.progress)+' %')
 if(d.type==='speechProgress'){setStatus(d.phase==='whisper'?'Transcription · '+d.count+' segments':'Repérage des voix');setProgress(d.progress)}
 if(d.type==='error'){close();setStatus('');setError(d.message)}
 if(['transcript','complete'].includes(d.type)){close();setStatus('');onDone(d)}
 if(d.type==='cue')onDone(d)
 }
 w.postMessage(data,data.audio?[data.audio.buffer]:[])
 }
 async function transcribe(f){
 if(!f||busy)return
 const token=++job.current
 setBusy(true);clearStatus();setStatus('Décodage audio…')
 try{
 const audio=await decode(f)
 if(token!==job.current)return
 const peaks=audio.slice()
 extra({audio,language:audioLang,diarize},d=>{
 if(d.type!=='transcript')return
 const name=f.name.replace(/\.[^.]+$/,'')+'.srt'
 openProject({file:{name,cues:d.cues,original:d.cues.map(c=>c.text)},results:{},source:d.lang,targets:targets.some(t=>t!==d.lang)?targets.filter(t=>t!==d.lang):[d.lang==='en'?'fr':'en'],prefs,mode})
 setMedia({file:f,url:URL.createObjectURL(f),audio:peaks})
 if(d.warning)setError(d.warning)
 })
 }catch{if(token===job.current){setBusy(false);setStatus('');setError('Décodage impossible. Essayez WAV ou MP3.')}}
 }
 function compare(){
 const i=index
 setChoices([])
 const run=(engine,next)=>extra({...prefs,engine,refine:false,source,targets:[view],texts:cues.map(c=>c.text),times:cues.map(c=>c.time),scenes:cues.map(c=>c.scene),mode,device,existing:{[view]:cues.map((_,j)=>i===j?'':'skip')}},d=>{
 if(d.type==='cue')setChoices(rows=>[...rows,{engine,text:d.text,i,lang:view}])
 if(d.type==='complete'&&next)next()
 })
 run(engine,()=>run(alternate))
 }
 function downloadModel(key){
 extra({downloadModel:key},()=>setStatus('Téléchargement terminé'))
 }
 function exportTrack(lang){
 try{
 const rows=lang?results[lang]:cues.map(c=>c.text)
 const data=serialize(format,cues,rows,lang||source,fps)
 save(new Blob([data],{type:'text/plain;charset=utf-8'}),baseName(file.name)+'.'+(lang||'original')+'.'+format)
 }catch(e){setError(e.message)}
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
      const list = issues(c, results[view]?.[i], cues[i - 1], view);
      if (variants.get(plainText(c.text))?.size > 1)
        list.push("Traductions divergentes");
      return list;
    });
  }, [file, results, view]);
  function removeModel(id) {
    (async () => {
      const cache = await caches.open(cacheName);
      for (const request of await cache.keys())
        if (cacheId(request.url) === id) await cache.delete(request);
      await refreshCache();
    })().catch((e) => setError(e.message));
  }
  function switchTo(item, batch = false) {clearEdit();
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
      write(snapshot).then(()=>setStorageError(false)).catch(()=>setStorageError(true))
      try {
        localStorage.setItem(
          "subctrl-project",
          JSON.stringify({
            id, version:1, file,
            source,
            targets,
            results,
            files,
            prefs,
            mode,
          }),
        );
        setStorageError(false);
      } catch {
        setStorageError(true);
      }
    };
    const timer = setTimeout(saveDraft, 300);
    window.addEventListener("pagehide", saveDraft);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pagehide", saveDraft);
    };
  }, [id,file, source, targets, results, files, prefs, mode]);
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
      clearEdit();setId(crypto.randomUUID());setFiles([]);setPrefs({...prefs,gloss:""});setFile({ name, cues: parsed, original: parsed.map((c) => c.text) });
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
      if(list.length===1){
        const f=list[0]
        if(/\.subctrl$/i.test(f.name)){const p=imported(await f.text());if(id===importId.current)openProject(p);return}
        if(!/\.(srt|vtt|ass)$/i.test(f.name)&&(/^(video|audio)\//.test(f.type)||/\.(wav|mp3|mp4|mov|m4a|webm|flac)$/i.test(f.name)))return transcribe(f)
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
    record();setChoices([]);const next = cues.map((c, i) => (i === index ? { ...c, text } : c));
    setFile((f) => ({ ...f, cues: next }));
    setResults((r) =>
      affectedCues(cues, next, index, mode).reduce(
        (result, i) => Object.fromEntries(Object.entries(invalidateCue(result,i)).map(([t,list])=>[t,locked(i,t)?result[t]:list])),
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
  function stop() {job.current++;
    setAuto(false);
    worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setStatus("Traitement arrêté · segments conservés.");
    refreshCache();
  }
  function start(restart = false, only = null, benchmark = false) {
    if (!source || !selected.length || !sourceValid || busy) return;
    const chosen = only === null && !benchmark ? selected : [view];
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
              Object.entries(results).map(([t,v])=>[t,selected.includes(t)?v.map((text,i)=>locked(i,t)?text:""):v]),
            )
          : results;
    const work = createWork(
      source,
      chosen,
      cues.map((c) => c.text),
      existing,
    );
    if (!work.length){setStatus("Tous les segments sont verrouillés.");return}
    if(!benchmark)record();
    if (restart) setResults(existing);
    clearStatus();
    setBusy(true);
    setStatus("Initialisation du moteur…");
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
            "Chargement du modèle " +
              d.pair.toUpperCase() +
              " · " +
              d.device.toUpperCase(),
          );
          break;
        case "download":
          setStatus(
            "Modèle " +
              d.pair.toUpperCase() +
              " · " +
              d.file +
              " · " +
              Math.round(d.progress) +
              " %",
          );
          break;
        case "ready":
          setStatus("Traduction locale · " + d.device.toUpperCase());
          break;
        case "fallback":
          setStatus("WebGPU indisponible, passage au mode WASM.");
          break;
        case "progress":
          setProgress(Math.round((d.done / d.total) * 100));
          setStatus(
            "Traduction " +
              d.pair.toUpperCase() +
              " · " +
              d.device.toUpperCase() +
              (d.elapsed
                ? " · ~" +
                  Math.ceil(
                    ((d.elapsed / 1000) * (d.total - d.done)) / d.done,
                  ) +
                  " s restantes"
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
        case "revision":setStatus("Révision Ollama · "+(d.index+1));break;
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
                  " réutilisations",
                ...prev,
              ].slice(0, 6),
            );
          setProgress(100);
          setStatus(
            benchmark
              ? "Test terminé · voir Performances"
              : "Traduction terminée",
          );
          finish();
          break;
        case "error":
          setAuto(false);
          setError("Traduction interrompue : " + d.message);
          setStatus("Segments déjà traduits conservés.");
          finish();
          break;
      }
    };
    w.onerror = (e) => {
      setAuto(false);
      setError(e.message || "Impossible de démarrer le moteur.");
      finish();
    };
    w.postMessage({
      ...prefs,
      source,
      targets: chosen,
      texts: (benchmark ? cues.slice(0, 3) : cues).map((c) => c.text),
      device,
      existing,
      times: cues.map((c) => c.time),scenes:cues.map(c=>c.scene),
      mode,
    });
  }
  const filename = (t) => baseName(file.name) + "." + t + ".srt";
  async function exportZip() {
    try {
      const zip = new JSZip();
      complete.forEach((t) =>
        zip.file(filename(t).replace(/srt$/,format), serialize(format,cues,results[t],t,fps)),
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
                "."+format,
              serialize(format,x.file.cues,rows,lang,fps),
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
          <nav>{[['studio','Studio'],['library','Bibliothèque'],['models','Modèles']].map(([key,title])=><button key={key} aria-pressed={key===area} disabled={busy} onClick={()=>go(key)}>{title}</button>)}</nav>
          <div className="header-actions">
          {install&&<button className="secondary" onClick={()=>{install.prompt();setInstall(null)}}>Installer</button>}
            <span className="local">
              <span className="dot" /> 100 % local
            </span>
            <button
              className="icon-btn"
              title="Cache des modèles"
              aria-label="Cache des modèles"
              onClick={() => {
                if(area!=="studio")navigate("studio");setCacheOpen(!cacheOpen);
                refreshCache();
              }}
            >
              <HardDrive size={19} />
            </button>
            <button
              className="icon-btn"
              aria-label="Changer le thème"
              title="Changer le thème"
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
        {area==='library'&&<Library open={openProject} newFile={fresh} download={downloadProject} current={id} remove={key=>{if(key===id){fresh();navigate('library')}if(key===id||draft?.id===key){localStorage.removeItem("subctrl-project");setDraft(null)}}}/>}
        {area==='models'&&<Models {...{stats,busy,removeModel,inventory,status,stop,error}} download={downloadModel} select={engine=>{setPrefs({...prefs,engine});navigate('studio')}}/>}
        <div hidden={area!=='studio'}>
        {!file&&<section className="intro">
          <div className="intro-copy">
            <h1>
              Traduisez vos <span>sous-titres.</span>
            </h1>
            <p>
              Plusieurs langues, les mêmes timecodes. Directement dans votre
              navigateur.
            </p>
          </div>
          <div className="filmstrip" aria-hidden="true">
            <div className="film-frame">
              <Captions size={58} strokeWidth={1.2} />
            </div>
          </div>
        </section>}
        {cacheOpen && (
          <section className="card cache">
            <div>
              <h2>Modèles locaux</h2>
              <p>
                Les poids partagés sont retirés pour toutes les langues
                concernées.
              </p>
              {inventory.map((id) => (
                <button
                  key={id}
                  className="secondary"
                  disabled={busy}
                  onClick={() => removeModel(id)}
                >
                  Retirer {id} ×
                </button>
              ))}
              {!inventory.length && <p>Cache vide</p>}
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
              <RotateCcw size={15} /> Vider le cache
            </button>
          </section>
        )}
        <div className="workspace">
          <aside className="card settings">
            <h2>
              <FileText size={19} /> Fichier source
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
                disabled={busy} onClick={() => input.current.click()}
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
                <strong>Déposez vos sous-titres ou un média</strong>
                <small>SRT, VTT, ASS, .subctrl · audio ou vidéo</small>
              </button>
            ) : (
              <div className="file-loaded">
                <span className="file-icon">
                  <FileText size={22} />
                </span>
                <div>
                  <strong>{file.name}</strong>
                  <small>{cues.length} sous-titres</small>
                </div>
                <button
                  className="icon-btn"
                  aria-label="Retirer le fichier"
                  disabled={busy}
                  onClick={() => {
                    if (
                      !confirm(
                        "Fermer le projet ? Il restera dans la bibliothèque.",
                      )
                    )
                      return;
                    write(snapshot).then(fresh).catch(e=>setError(e.message));return;
                  }}
                >
                  <X size={17} />
                </button>
              </div>
            )}
            {!file&&<details><summary>Transcription Whisper · audio / vidéo</summary>
            <p className="hint">Un média à la fois. Décodage en mémoire, selon les codecs du navigateur.</p>
            <select disabled={busy} aria-label="Langue audio" value={audioLang} onChange={e=>setAudioLang(e.target.value)}><option value="">Détection automatique</option>{Object.entries(languages).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
            <label><input disabled={busy} type="checkbox" checked={diarize} onChange={e=>setDiarize(e.target.checked)}/>Repérer les voix par blocs de 10 s (PyAnnote)</label>
            <button disabled={busy} className="secondary" onClick={()=>input.current.click()}>Importer et transcrire</button></details>}
            {!file && draft && (
              <>
                <button
                  className="secondary restart"
                  onClick={() => {
                    openProject(draft);
                  }}
                >
                  Reprendre {draft.file.name}
                </button>
                <button
                  className="link-button"
                  onClick={() => {
                    localStorage.removeItem("subctrl-project");
                    setDraft(null);
                  }}
                >
                  Masquer la reprise
                </button>
              </>
            )}
            {file && (
              <p className="hint">
                {storageError
                  ? "Stockage indisponible. Exportez avant de fermer."
                  : "Sauvegarde locale · bibliothèque"}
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
                Essayer avec un fichier exemple <ArrowRight size={14} />
              </button>
            )}
            <div className="rule" />
            <h2>
              <Languages size={19} /> Langues
            </h2>
            <label htmlFor="source">Langue d'origine</label>
            <div className="select-wrap">
              <select
                id="source"
                disabled={busy}
                value={source}
                onChange={(e) => {
                  if(Object.keys(results).length&&!confirm("Changer de langue effacera les traductions, y compris les verrouillages. Continuer ?"))return;clearStatus();history.current={past:[],future:[]};if(file)metadata({cues:cues.map(c=>({...c,locks:[]}))});setSource(e.target.value);
                  setTargets((t) => t.filter((x) => x !== e.target.value));
                  resetResults();
                }}
              >
                <option value="">Choisir une langue</option>
                {Object.entries(languages).map(([id, l]) => (
                  <option key={id} value={id}>
                    {l}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </div>
            <div className="label-row">
              <label htmlFor="language-search">Langues cibles</label>
              <small>{selected.length} sélectionnée(s)</small>
            </div>
            <div className="search-field">
              <Search size={16} />
              <input
                id="language-search"
                placeholder="Rechercher une langue"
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
                <X size={17} /> Arrêter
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
                  ? "Compléter / reprendre"
                  : !missing.length && selected.length
                    ? "Traduit"
                    : "Traduire" +
                      (selected.length > 1
                        ? " en " + selected.length + " langues"
                        : "")}
                <ArrowRight size={18} />
              </button>
            )}
            <div className="rule" />
            <h2>
              <Monitor size={19} /> Moteur local
            </h2>
            <Settings {...{ prefs, setPrefs, cues, busy }} />
            <div hidden={engine === "ollama"}>
              <div className="select-wrap">
                <select
                  aria-label="Moteur local"
                  value={device}
                  disabled={busy}
                  onChange={(e) => setDevice(e.target.value)}
                >
                  <option value="auto">Automatique (WebGPU / WASM)</option>
                  <option value="wasm">WASM · processeur</option>
                  <option value="webgpu">WebGPU · carte graphique</option>
                </select>
                <ChevronDown size={16} />
              </div>
            </div>
            <label htmlFor="context">Contexte de traduction</label>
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
                <option value="sliding">Cinéma · ±10 segments max.</option>
                <option value="context">Équilibré · jusqu’à 6 segments</option>
                <option value="sentence">Phrases complètes</option>
                <option value="segment">Rapide · segment par segment</option>
              </select>
              <ChevronDown size={16} />
            </div>
            <p className="hint context-note">
              {mode === "sliding"
                ? "Fenêtre glissante limitée à 400 caractères autour de la phrase."
                : mode === "context"
                  ? "Traduit les phrases voisines ensemble, puis répartit le texte sur les timecodes d’origine."
                  : mode === "sentence"
                    ? "Regroupe les segments qui composent une même phrase."
                    : "Traduit chaque segment indépendamment."}{" "}
              {mode !== "segment" &&
                "Relisez le découpage. Modifier une phrase partagée réinitialise ses traductions."}
              {doneCount > 0 &&
                " Pour appliquer ce réglage aux résultats existants, utilisez Tout retraduire."}
            </p>
            <p className="engine-note">
              <Zap size={15} />{" "}
              {engine !== "marian" ? (
                engines[engine].label +
                (inventory.includes(engines[engine].id)
                  ? " · en cache"
                  : engine === "ollama"
                    ? ""
                    : " · plusieurs centaines de Mo")
              ) : (
                <>
                  MarianMT · INT8{" "}
                  {models.length > 0 &&
                    "· " +
                      (mb ? "~" + mb + " Mo à télécharger" : "poids en cache")}
                </>
              )}
            </p>
            {engine === "marian" &&
              source &&
              missing.some((t) => route(source, t).length > 1) && (
                <p className="hint">
                  Certaines traductions passent par l'anglais.
                </p>
              )}
            {file && !sourceValid && (
              <p className="hint warning">
                Complétez les segments source vides.
              </p>
            )}
            {!busy && doneCount > 0 && (
              <button
                className="secondary restart"
                disabled={!sourceValid || !selected.length}
                onClick={() => {
                  if (
                    window.confirm(
                      "Relancer toutes les traductions sélectionnées ? Les traductions non verrouillées seront remplacées.",
                    )
                  )
                    start(true);
                }}
              >
                <RefreshCw size={15} /> Tout retraduire
              </button>
            )}
            {files.length > 0 && (
              <button
                className="secondary restart"
                disabled={busy || !sourceValid || !source || !selected.length}
                onClick={() => setAuto(true)}
              >
                Traduire le lot · même langue source
              </button>
            )}
            <button
              className="link-button"
              disabled={busy || !sourceValid || !source || !view}
              onClick={() => start(false, null, true)}
            >
              Tester le modèle sur 3 segments
            </button>
            {stats.length > 0 && (
              <details>
                <summary>Performances · chargement inclus</summary>
                {stats.map((v, i) => (
                  <p key={i} className="hint">
                    {v}
                  </p>
                ))}
              </details>
            )}
            <div className="privacy">
              <Lock size={15} /> Aucun sous-titre envoyé sur Internet.
            </div>
          </aside>
          <section className="card preview">
            <div className="preview-head">
              <div>
                <h2>Aperçu des sous-titres</h2>
                <p>
                  {file
                    ? cues.length +
                      " segments · " +
                      changed +
                      " modifié(s)"
                    : "Importez des sous-titres pour commencer."}
                </p>
              </div>
              <div className="preview-actions">
              {file&&<><select aria-label="Format d’export" value={format} onChange={e=>setFormat(e.target.value)}>{['srt','vtt','ass','fcpxml'].map(f=><option key={f} value={f}>{f.toUpperCase()}</option>)}</select>{format==='fcpxml'&&<select aria-label="Cadence" value={fps} onChange={e=>setFps(+e.target.value)}>{[24,25,30,50,60].map(f=><option key={f} value={f}>{f} fps</option>)}</select>}</>}
                {file && (
                  <button
                    className="secondary"
                    disabled={!sourceValid}
                    onClick={()=>exportTrack(null)}
                  >
                    <Download size={16} /> Original
                  </button>
                )}
                {complete.length > 0 && (
                  <button className="secondary" onClick={exportZip}>
                    <Download size={16} /> {files.length ? "ZIP du lot" : "ZIP"}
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
                  aria-label="Fermer l'erreur"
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
                <h3>Vos sous-titres, ici.</h3>
                <p>
                  Le texte original et les traductions apparaîtront côte à côte
                  pour faciliter la relecture.
                </p>
              </div>
            ) : (
              <>
<div className="bar project">
<b>{file.title||file.name}</b>
<button onClick={remember}>Enregistrer une version</button>
<button onClick={()=>downloadProject(snapshot)}>Exporter .subctrl</button>
{message&&<small>{message}</small>}
</div>
<Timeline {...{cues,index,choose,media,busy,edit,undo,redo,metadata,sceneBatch}} setMedia={linkMedia} values={results[view]} history={{undo:history.current.past.length,redo:history.current.future.length}}/>
<div className="tools">
<details><summary>Film et personnages</summary>
<div className="bar">
{[['title','Titre'],['series','Série'],['season','Saison'],['episode','Épisode']].map(([key,label])=><label key={key}>{label}<input disabled={busy} value={file[key]||''} onChange={e=>metadata({[key]:e.target.value})}/></label>)}
<label>Personnage · {index+1}<input disabled={busy} list="names" key={index+'-'+cues[index].speaker} defaultValue={cues[index].speaker||''} onBlur={e=>{if(e.target.value!==(cues[index].speaker||''))edit('meta',index,{speaker:e.target.value})}}/></label>
<datalist id="names">{speakers(cues).map(v=><option key={v}>{v}</option>)}</datalist>
<button disabled={busy||!file.series||!source||!view} onClick={memory}>Réutiliser les traductions verrouillées de la série</button>
</div>
<p className="hint">{speakers(cues).join(' · ')}</p>
</details>
<details><summary>Comparer les modèles</summary>
<div className="bar">{engines[engine].label} + <select value={alternate} onChange={e=>setAlternate(e.target.value)}>{Object.entries(engines).map(([k,m])=><option key={k} value={k}>{m.label}</option>)}</select>
<button disabled={busy||!sourceValid||!source||!view||engine===alternate} onClick={compare}>Comparer le segment {index+1}</button></div>
<div className="variants">{choices.filter(c=>c.i===index&&c.lang===view).map(c=><article key={c.engine}><b>{engines[c.engine].label}</b><p dir="auto">{c.text}</p><button disabled={busy||locked(index)} className="secondary" onClick={()=>setText(index,c.text)}>Utiliser</button></article>)}</div>
</details>
</div>

                <div className="tools">

                  <details>
                    <summary>
                      Révision · {report.filter((r) => r.length).length} à
                      vérifier
                    </summary>
                    <p className="hint">
                      Utilisez la recherche pour remplacer dans toute la
                      traduction affichée.
                    </p>
                    <input
                      placeholder="Remplacer par…"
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
                            "Remplacer toutes les occurrences exactes de « " +
                              query +
                              " » ?",
                          )
                        )
                          {record();setResults((r) => ({
                            ...r,
                            [view]: r[view].map((v,i) => locked(i)?v:
                              v.replaceAll(query, () => replacement),
                            ),
                          }));}
                      }}
                    >
                      Tout remplacer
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
                      Rapport qualité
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
                      aria-label="Rechercher un sous-titre"
                      placeholder="Rechercher un sous-titre…"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setPage(0);
                      }}
                    />
                  </div>
                  <select
                    aria-label="Filtrer les sous-titres"
                    value={filter}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(0);
                    }}
                  >
                    <option value="all">Tous les segments</option>
                    <option value="missing">À traduire</option>
                    <option value="quality">Toutes les alertes</option>
                    <option value="review">À vérifier (lisibilité)</option>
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
                        <th>{view ? languages[view] : "Traduction"}</th>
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
                            <tr key={i} className={index===i?"picked":""} onFocus={()=>selectIndex(i)}>
                              <td>
                                <button className="cue-id" onClick={()=>selectIndex(i)}>{c.scene?"◆ ":""}{c.id} {c.speaker}</button>
                                <code>{c.time.split(/\s+-->\s+/)[0]}</code>
                                <code className="endtime">
                                  {c.time.split(/\s+-->\s+/)[1]}
                                </code>
                                {edited && (
                                  <button
                                    className="reset-cue"
                                    disabled={busy}
                                    title="Restaurer le texte importé"
                                    aria-label={"Restaurer original " + c.id}
                                    onClick={() =>
                                      changeSource(i, file.original[i])
                                    }
                                  >
                                    <RotateCcw size={13} /> Restaurer
                                  </button>
                                )}
                                {view && source && (
                                  <button
                                    className="reset-cue"
                                    disabled={busy || !sourceValid||locked(i)}
                                    onClick={() => {
                                      if (
                                        !text ||
                                        confirm("Remplacer cette traduction ?")
                                      )
                                        start(false, i);
                                    }}
                                  >
                                    Retraduire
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
                                      aria-label={"Traduction " + c.id}
                                      dir="auto"
                                      placeholder="À traduire"
                                      rows={Math.max(
                                        2,
                                        Math.ceil(text.length / 45),
                                      )}
                                      value={text} readOnly={!!locked(i)} onChange={e=>setText(i,e.target.value)}
                                    />
                                    {text && (
                                      <>
                                        <button className="reset-cue" disabled={busy} aria-pressed={!!locked(i)} onClick={()=>edit('meta',i,{locks:locked(i)?c.locks.filter(k=>k!==view):[...(c.locks||[]),view]})}><Lock size={12}/>{locked(i)?"Déverrouiller":"Verrouiller"}</button>
                                        <Metric cue={c} text={text} />
                                        <small className="warning">
                                          {report[i].join(" · ")}
                                        </small>
                                      </>
                                    )}
                                  </>
                                ) : (
                                  <span className="placeholder pending-cue">
                                    {busy ? "En attente…" : "—"}
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                  {!displayRows.length && (
                    <p className="no-rows">Aucun segment correspondant.</p>
                  )}
                </div>
                <div className="pagination">
                  <small>
                    {displayRows.length ? currentPage * pageSize + 1 : 0}–
                    {Math.min((currentPage + 1) * pageSize, displayRows.length)}{" "}
                    sur {displayRows.length} segments
                  </small>
                  <div>
                    <button
                      className="icon-btn"
                      aria-label="Page précédente"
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
                      aria-label="Page suivante"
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
                    {complete.length}/{selected.length} langues
                  </span>
                  <button
                    className="secondary"
                    disabled={!complete.includes(view)}
                    onClick={() => exportTrack(view)}
                  >
                    <Download size={16} /> Exporter {view?.toUpperCase()} .{format}
                  </button>
                </div>
              </>
            )}
          </section>
        </div>
        </div><footer>
          <span>
            SubCTRL <span className="version">v1.0.0</span>
          </span>
          <span>Traduction sur votre appareil · Aucun compte requis</span>
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker.register("./sw.js").catch(() => {});
