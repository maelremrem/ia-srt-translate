import React,{useState,useRef,useEffect,useMemo} from 'react';
import {createRoot} from 'react-dom/client';
import {Upload,Languages,Sun,Moon,Download,FileText,Check,Lock,ArrowRight,Monitor,X,Github,ChevronDown,HardDrive,CircleAlert,RotateCcw,Captions,Zap,Search,ChevronLeft,ChevronRight,Pencil,RefreshCw} from 'lucide-react';
import JSZip from 'jszip';
import {parseSrt,serializeSrt,detectLanguage,languages,baseName,demo,cueMetrics,plainText} from './srt.js';
import {plan,route,modelCatalog,uniqueModels,isTranslated,completeTranslation,countTranslated,createWork,updateCue,invalidateCue} from './models.js';
import {affectedCues} from './context.js';
import './style.css';
const cacheName='subctrl-models-v1';
const pageSize=50;
function save(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function Metric({cue,text}){
 const m=cueMetrics(cue,text);
 return <small className={'metric '+(m.warning?'metric-warning':'')} title={m.warning?'Repère de relecture : plus de 42 caractères par ligne ou 20 caractères par seconde.':'Longueur et vitesse de lecture'}>{m.chars} car. · {m.cps} car/s {m.warning&&<CircleAlert size={12}/>}</small>;
}
function App(){
 const [theme,setTheme]=useState(()=>localStorage.getItem('subctrl-theme')||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
 const [file,setFile]=useState(null),[source,setSource]=useState(''),[targets,setTargets]=useState(['en']),[device,setDevice]=useState('auto'),[mode,setMode]=useState('context');
 const [results,setResults]=useState({}),[active,setActive]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[progress,setProgress]=useState(0),[error,setError]=useState(''),[drag,setDrag]=useState(false),[cached,setCached]=useState([]),[cacheOpen,setCacheOpen]=useState(false);
 const [languageQuery,setLanguageQuery]=useState(''),[query,setQuery]=useState(''),[filter,setFilter]=useState('all'),[page,setPage]=useState(0);
 const input=useRef(null),worker=useRef(null),importId=useRef(0),follow=useRef(true);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('subctrl-theme',theme)},[theme]);
 async function refreshCache(){try{const keys=await caches.keys();if(!keys.includes(cacheName)){setCached([]);return;}const urls=(await (await caches.open(cacheName)).keys()).map(x=>new URL(x.url).pathname.toLowerCase());setCached(Object.entries(modelCatalog).filter(([,m])=>['encoder_model_quantized.onnx','decoder_model_merged_quantized.onnx'].every(f=>urls.some(path=>path.includes('/'+m.id.toLowerCase()+'/resolve/'+(m.revision||'main').toLowerCase()+'/')&&path.endsWith('/'+f)))).map(([p])=>p));}catch{setCached([])}}
 useEffect(()=>{refreshCache();return()=>worker.current?.terminate()},[]);
 const cues=file?.cues||[],selected=targets.filter(t=>t!==source),view=selected.includes(active)?active:selected[0]||'';
 const complete=selected.filter(t=>completeTranslation(results[t],cues.length));
 const missing=selected.filter(t=>!completeTranslation(results[t],cues.length));
 const models=source?uniqueModels(plan(source,missing)):[];
 const pending=models.filter(m=>!cached.includes(m)),mb=Math.ceil(pending.reduce((n,m)=>n+modelCatalog[m].mb,0));
 const sourceValid=cues.length>0&&cues.every(c=>plainText(c.text));
 const doneCount=selected.reduce((sum,t)=>sum+countTranslated(results[t]),0);
 const changed=cues.filter((c,i)=>c.text!==file?.original[i]).length;
 const shownLanguages=Object.entries(languages).filter(([id,l])=>id!==source&&(targets.includes(id)||l.toLowerCase().includes(languageQuery.toLowerCase())||id.includes(languageQuery.toLowerCase())));
 const displayRows=useMemo(()=>cues.map((cue,index)=>({cue,index})).filter(({cue,index})=>{
  const translated=results[view]?.[index]||'';
  if(filter==='missing'&&isTranslated(translated))return false;
  if(filter==='review'&&(!isTranslated(translated)||!cueMetrics(cue,translated).warning))return false;
  const needle=query.trim().toLocaleLowerCase();
  return !needle||[cue.id,cue.time,cue.text,translated].some(t=>t.toLocaleLowerCase().includes(needle));
 }),[cues,results,view,query,filter]);
 const pageCount=Math.max(1,Math.ceil(displayRows.length/pageSize)),currentPage=Math.min(page,pageCount-1);
 function clearStatus(){setStatus('');setProgress(0);setError('');}
 function resetResults(){setResults({});setActive('');clearStatus();}
 function resetView(){setQuery('');setFilter('all');setPage(0);}
 function attach(name,raw){try{const parsed=parseSrt(raw),lang=detectLanguage(parsed);setFile({name,cues:parsed,original:parsed.map(c=>c.text)});setSource(lang);setTargets(v=>{const keep=v.filter(t=>t!==lang);return keep.length?keep:[lang==='en'?'fr':'en']});resetResults();resetView();}catch(e){setError(e.message);}}
 async function read(f){if(!f||busy)return;const id=++importId.current;try{const bytes=await f.arrayBuffer();if(id!==importId.current)return;const u=new Uint8Array(bytes);const enc=u[0]===255&&u[1]===254?'utf-16le':u[0]===254&&u[1]===255?'utf-16be':'utf-8';attach(f.name,new TextDecoder(enc,{fatal:true}).decode(bytes));}catch{setError('Encodage non reconnu. Exportez le fichier en UTF-8.');}}
 function changeSource(index,text){
  if(busy||cues[index].text===text)return;
  const next=cues.map((c,i)=>i===index?{...c,text}:c);
  setFile(f=>({...f,cues:next}));
  setResults(r=>affectedCues(cues,next,index,mode).reduce((result,i)=>invalidateCue(result,i),r));
  clearStatus();
 }
 function toggleTarget(id){setTargets(t=>t.includes(id)?t.filter(x=>x!==id):[...t,id]);clearStatus();}
 function stop(){worker.current?.terminate();worker.current=null;setBusy(false);setStatus('Traduction arrêtée · segments conservés.');refreshCache();}
 function start(restart=false){
  if(!source||!selected.length||!sourceValid||busy)return;
  const existing=restart?Object.fromEntries(Object.entries(results).filter(([t])=>!selected.includes(t))):results;
  const work=createWork(source,selected,cues.map(c=>c.text),existing);
  if(!work.length)return;
  if(restart)setResults(existing);
  clearStatus();setBusy(true);setStatus('Initialisation du moteur…');follow.current=true;setFilter('all');setQuery('');setPage(0);
  const w=new Worker(new URL('./translate.worker.js',import.meta.url),{type:'module'});worker.current=w;
  const finish=()=>{w.terminate();worker.current=null;setBusy(false);refreshCache();};
  w.onmessage=({data:d})=>{if(worker.current!==w)return;switch(d.type){
   case 'loading':setStatus('Chargement du modèle '+d.pair.toUpperCase()+' · '+d.device.toUpperCase());break;
   case 'download':setStatus('Modèle '+d.pair.toUpperCase()+' · '+d.file+' · '+Math.round(d.progress)+' %');break;
   case 'ready':setStatus('Traduction locale · '+d.device.toUpperCase());break;
   case 'fallback':setStatus('WebGPU indisponible, passage au mode WASM.');break;
   case 'progress':setProgress(Math.round(d.done/d.total*100));setStatus('Traduction '+d.pair.toUpperCase()+' · '+d.device.toUpperCase());break;
   case 'cue':setResults(r=>updateCue(r,d.target,d.index,d.text,cues.length));if(follow.current)setActive(d.target);break;
   case 'complete':setProgress(100);setStatus('Traduction terminée');finish();break;
   case 'error':setError('Traduction interrompue : '+d.message);setStatus('Segments déjà traduits conservés.');finish();break;
  }};
  w.onerror=e=>{setError(e.message||'Impossible de démarrer le moteur.');finish()};w.postMessage({source,targets:selected,texts:cues.map(c=>c.text),device,existing,times:cues.map(c=>c.time),mode});
 }
 const filename=t=>baseName(file.name)+'.'+t+'.srt';
 function exportOne(t){try{if(!complete.includes(t))throw new Error('Traduction incomplète.');save(new Blob([serializeSrt(cues,results[t])],{type:'text/plain;charset=utf-8'}),filename(t));}catch(e){setError(e.message);}}
 function exportSource(){try{save(new Blob([serializeSrt(cues)],{type:'text/plain;charset=utf-8'}),baseName(file.name)+'.original.srt');}catch(e){setError(e.message);}}
 async function exportZip(){try{const zip=new JSZip();complete.forEach(t=>zip.file(filename(t),serializeSrt(cues,results[t])));save(await zip.generateAsync({type:'blob'}),baseName(file.name)+'-translations.zip');}catch(e){setError(e.message);}}
 return <><header><div className="top"><a className="brand" href="./"><span className="logo"><Captions size={24}/></span>Sub<span>CTRL</span></a><div className="header-actions"><span className="local"><span className="dot"/> 100 % local</span><button className="icon-btn" title="Cache des modèles" aria-label="Cache des modèles" onClick={()=>{setCacheOpen(!cacheOpen);refreshCache()}}><HardDrive size={19}/></button><button className="icon-btn" aria-label="Changer le thème" title="Changer le thème" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={20}/>:<Moon size={20}/>}</button><a className="icon-btn" aria-label="GitHub" href="https://github.com/maelremrem/ia-srt-translate" target="_blank" rel="noreferrer"><Github size={20}/></a></div></div></header>
 <main><section className="intro"><h1>Traduisez vos sous-titres.</h1><p>Plusieurs langues, les mêmes timecodes. Directement dans votre navigateur.</p></section>
 {cacheOpen&&<section className="card cache"><div><h2>Modèles locaux</h2><p>{cached.length?uniqueModels(cached).map(p=>modelCatalog[p].id.replace('Xenova/opus-mt-','').toUpperCase()).join(' · '):'Aucun poids de modèle détecté dans le cache.'}</p></div><button className="secondary" disabled={busy} onClick={async()=>{try{await caches.delete(cacheName);await refreshCache();}catch(e){setError(e.message);}}}><RotateCcw size={15}/> Vider le cache</button></section>}
 <div className="workspace"><aside className="card settings"><h2><FileText size={19}/> Fichier source</h2>
 <input type="file" accept=".srt,application/x-subrip" ref={input} hidden onChange={e=>{read(e.target.files[0]);e.target.value='';}}/>
 {!file?<button className={'drop '+(drag?'drag':'')} onClick={()=>input.current.click()} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);read(e.dataTransfer.files[0])}}><span className="upload-icon"><Upload size={23}/></span><strong>Déposez un fichier SRT</strong><small>ou cliquez pour parcourir</small></button>:<div className="file-loaded"><span className="file-icon"><FileText size={22}/></span><div><strong>{file.name}</strong><small>{cues.length} sous-titres</small></div><button className="icon-btn" aria-label="Retirer le fichier" disabled={busy} onClick={()=>{++importId.current;setFile(null);resetResults();resetView();}}><X size={17}/></button></div>}
 {!file&&<button className="link-button" onClick={()=>attach('exemple.srt',demo)}>Essayer avec un fichier exemple <ArrowRight size={14}/></button>}
 <div className="rule"/><h2><Languages size={19}/> Langues</h2><label htmlFor="source">Langue d'origine</label><div className="select-wrap"><select id="source" disabled={busy} value={source} onChange={e=>{setSource(e.target.value);setTargets(t=>t.filter(x=>x!==e.target.value));resetResults();}}><option value="">Choisir une langue</option>{Object.entries(languages).map(([id,l])=><option key={id} value={id}>{l}</option>)}</select><ChevronDown size={16}/></div>
 <div className="label-row"><label htmlFor="language-search">Langues cibles</label><small>{selected.length} sélectionnée(s)</small></div>
 <div className="search-field"><Search size={16}/><input id="language-search" placeholder="Rechercher une langue" value={languageQuery} onChange={e=>setLanguageQuery(e.target.value)}/></div>
 <div className="language-grid language-scroll">{shownLanguages.map(([id,l])=><button key={id} disabled={busy} aria-pressed={targets.includes(id)} className={'language '+(targets.includes(id)?'selected':'')} onClick={()=>toggleTarget(id)}><span className="lang-code">{id.toUpperCase()}</span><span className="language-name">{l}</span>{targets.includes(id)&&<Check size={14}/>}</button>)}</div>
 <div className="rule"/><h2><Monitor size={19}/> Moteur local</h2><div className="select-wrap"><select aria-label="Moteur local" value={device} disabled={busy} onChange={e=>setDevice(e.target.value)}><option value="auto">Automatique (WebGPU / WASM)</option><option value="wasm">WASM · processeur</option><option value="webgpu">WebGPU · carte graphique</option></select><ChevronDown size={16}/></div>
 <label htmlFor="context">Contexte de traduction</label><div className="select-wrap"><select id="context" value={mode} disabled={busy} onChange={e=>{setMode(e.target.value);clearStatus();}}><option value="context">Élargi · jusqu’à 6 segments</option><option value="sentence">Phrases complètes</option><option value="segment">Segment par segment</option></select><ChevronDown size={16}/></div>
 <p className="hint context-note">{mode==='context'?'Traduit les phrases voisines ensemble, puis répartit le texte sur les timecodes d’origine.':mode==='sentence'?'Regroupe les segments qui composent une même phrase.':'Traduit chaque segment indépendamment.'} {mode!=='segment'&&'Relisez le découpage. Modifier une phrase partagée réinitialise ses traductions.'}{doneCount>0&&' Pour appliquer ce réglage aux résultats existants, utilisez Tout retraduire.'}</p>
 <p className="engine-note"><Zap size={15}/> MarianMT · INT8 {models.length>0&&('· '+(mb?'~'+mb+' Mo à télécharger':'poids en cache'))}</p>
 {source&&missing.some(t=>route(source,t).length>1)&&<p className="hint">Certaines traductions passent par l'anglais.</p>}
 {file&&!sourceValid&&<p className="hint warning">Complétez les segments source vides.</p>}
 {busy?<button className="primary stop" onClick={stop}><X size={17}/> Arrêter</button>:<button className="primary" disabled={!file||!source||!selected.length||!sourceValid||!missing.length} onClick={()=>start(false)}><Languages size={19}/> {doneCount&&missing.length?'Compléter / reprendre':!missing.length&&selected.length?'Traduit':('Traduire'+(selected.length>1?' en '+selected.length+' langues':''))}<ArrowRight size={18}/></button>}
 {!busy&&doneCount>0&&<button className="secondary restart" disabled={!sourceValid||!selected.length} onClick={()=>{if(window.confirm('Relancer toutes les traductions sélectionnées ? Les corrections manuelles de ces langues seront remplacées.'))start(true)}}><RefreshCw size={15}/> Tout retraduire</button>}
 <div className="privacy"><Lock size={15}/> Aucun sous-titre envoyé sur Internet.</div></aside>
 <section className="card preview"><div className="preview-head"><div><h2>Aperçu des sous-titres</h2><p>{file?cues.length+' segments · '+changed+' modifié(s) · timecodes conservés':'Importez un SRT pour commencer.'}</p></div><div className="preview-actions">{file&&<button className="secondary" disabled={!sourceValid} onClick={exportSource}><Download size={16}/> Original</button>}{complete.length>0&&<button className="secondary" onClick={exportZip}><Download size={16}/> ZIP</button>}</div></div>
 {error&&<div role="alert" className="error"><CircleAlert size={18}/><span>{error}</span><button className="icon-btn" aria-label="Fermer l'erreur" onClick={()=>setError('')}><X size={15}/></button></div>}
 {(busy||status)&&<div className="progress-box" role="status"><div><span>{status}</span><strong>{progress}%</strong></div><progress value={progress} max="100"/></div>}
 {!file?<div className="empty"><div className="empty-icon"><Captions size={37} strokeWidth={1.5}/></div><h3>Vos sous-titres, ici.</h3><p>Le texte original et les traductions apparaîtront côte à côte pour faciliter la relecture.</p></div>:<>
 <div className="tabs"><span className="tab source-tab">{languages[source]||'Original'} <small>Source</small></span>{selected.map(t=><button key={t} className={'tab '+(view===t?'current':'')} onClick={()=>{setActive(t);follow.current=false;setPage(0);}}>{languages[t]} {complete.includes(t)?<Check size={13}/>:<small>{countTranslated(results[t])}/{cues.length}</small>}</button>)}</div>
 <div className="review-toolbar"><div className="search-field"><Search size={15}/><input aria-label="Rechercher un sous-titre" placeholder="Rechercher un sous-titre…" value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}}/></div><select aria-label="Filtrer les sous-titres" value={filter} onChange={e=>{setFilter(e.target.value);setPage(0)}}><option value="all">Tous les segments</option><option value="missing">À traduire</option><option value="review">À vérifier (lisibilité)</option></select></div>
 <div className="table-scroll"><table><thead><tr><th>Timecode</th><th><span className="edit-heading">Original <Pencil size={12}/></span></th><th>{view?languages[view]:'Traduction'}</th></tr></thead><tbody>{displayRows.slice(currentPage*pageSize,(currentPage+1)*pageSize).map(({cue:c,index:i})=>{
 const text=results[view]?.[i]||'',edited=c.text!==file.original[i];
 return <tr key={i}><td><span className="cue-id">{c.id}</span><code>{c.time.split(/\s+-->\s+/)[0]}</code><code className="endtime">{c.time.split(/\s+-->\s+/)[1]}</code>{edited&&<button className="reset-cue" disabled={busy} title="Restaurer le texte importé" aria-label={'Restaurer original '+c.id} onClick={()=>changeSource(i,file.original[i])}><RotateCcw size={13}/> Restaurer</button>}</td><td><textarea className={edited?'source-edited':''} aria-label={'Original '+c.id} disabled={busy} dir="auto" rows={Math.max(2,Math.ceil(c.text.length/45))} value={c.text} onChange={e=>changeSource(i,e.target.value)}/><Metric cue={c} text={c.text}/></td><td>{view&&(isTranslated(text)||!busy)?<><textarea aria-label={'Traduction '+c.id} dir="auto" placeholder="À traduire" rows={Math.max(2,Math.ceil(text.length/45))} value={text} onChange={e=>setResults(r=>updateCue(r,view,i,e.target.value,cues.length))}/>{text&&<Metric cue={c} text={text}/>}</>:<span className="placeholder pending-cue">{busy?'En attente…':'—'}</span>}</td></tr>
 })}</tbody></table>{!displayRows.length&&<p className="no-rows">Aucun segment correspondant.</p>}</div>
 <div className="pagination"><small>{displayRows.length?currentPage*pageSize+1:0}–{Math.min((currentPage+1)*pageSize,displayRows.length)} sur {displayRows.length} segments</small><div><button className="icon-btn" aria-label="Page précédente" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}><ChevronLeft size={17}/></button><span>{currentPage+1}/{pageCount}</span><button className="icon-btn" aria-label="Page suivante" disabled={currentPage>=pageCount-1} onClick={()=>setPage(currentPage+1)}><ChevronRight size={17}/></button></div></div>
 <div className="export-bar"><span>{complete.length===selected.length&&selected.length>0?<Check size={16}/>:<Languages size={16}/>} {doneCount}/{cues.length*selected.length} segments · {complete.length}/{selected.length} langues</span><button className="secondary" disabled={!complete.includes(view)} onClick={()=>exportOne(view)}><Download size={16}/> Exporter {view?.toUpperCase()} .srt</button></div></>}
 </section></div><footer><span>SubCTRL <span className="version">v0.3.0</span></span><span>Traduction sur votre appareil · Aucun compte requis</span></footer></main></>;
}
createRoot(document.getElementById('root')).render(<App/>);
if(import.meta.env.PROD&&'serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>{});
