import React,{useState,useRef,useEffect} from 'react';
import {createRoot} from 'react-dom/client';
import {Upload,Languages,Sun,Moon,Download,FileText,Check,Lock,ArrowRight,Monitor, X, Github, ChevronDown, HardDrive, CircleAlert, RotateCcw, Captions, Zap} from 'lucide-react';
import JSZip from 'jszip';
import {parseSrt,serializeSrt,detectLanguage,languages,baseName,demo} from './srt.js';
import {plan,route,modelCatalog} from './models.js';
import './style.css';
const cacheName='subctrl-models-v1';
function save(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
function App(){
 const [theme,setTheme]=useState(()=>localStorage.getItem('subctrl-theme')|| (matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'));
 const [file,setFile]=useState(null),[source,setSource]=useState(''),[targets,setTargets]=useState(['en']),[device,setDevice]=useState('auto');
 const [results,setResults]=useState({}),[active,setActive]=useState(''),[busy,setBusy]=useState(false),[status,setStatus]=useState(''),[progress,setProgress]=useState(0),[error,setError]=useState(''),[drag,setDrag]=useState(false),[cached,setCached]=useState([]),[cacheOpen,setCacheOpen]=useState(false);
 const input=useRef(null),worker=useRef(null),importId=useRef(0);
 useEffect(()=>{document.documentElement.dataset.theme=theme;localStorage.setItem('subctrl-theme',theme)},[theme]);
 async function refreshCache(){try{const keys=await caches.keys();if(!keys.includes(cacheName)){setCached([]);return;}const urls=(await (await caches.open(cacheName)).keys()).map(x=>x.url);setCached(Object.entries(modelCatalog).filter(([,m])=>['encoder_model_quantized.onnx','decoder_model_merged_quantized.onnx'].every(f=>urls.some(u=>{const path=new URL(u).pathname.toLowerCase();return path.includes('/'+m.id.toLowerCase()+'/')&&path.endsWith('/'+f)}))).map(([p])=>p));}catch{setCached([])}}
 useEffect(()=>{refreshCache();return()=>worker.current?.terminate()},[]);
 const cues=file?.cues||[], selected=targets.filter(t=>t!==source), models=source?plan(source,selected):[], available=Object.keys(results);
 const pending=models.filter(m=>!cached.includes(m)), mb=Math.ceil(pending.reduce((n,m)=>n+modelCatalog[m].mb,0));
 function resetResults(){setResults({});setActive('');setStatus('');setProgress(0);setError('');}
 function attach(name,raw){try{const parsed=parseSrt(raw);const lang=detectLanguage(parsed);setFile({name,cues:parsed});setSource(lang);setTargets(v=>{const keep=v.filter(t=>t!==lang);return keep.length?keep:[lang==='en'?'fr':'en']});resetResults();}catch(e){setError(e.message);}}
 async function read(f){if(!f||busy)return;const id=++importId.current;try{const bytes=await f.arrayBuffer();if(id!==importId.current)return;const u=new Uint8Array(bytes);const enc=u[0]===255&&u[1]===254?'utf-16le':u[0]===254&&u[1]===255?'utf-16be':'utf-8';attach(f.name,new TextDecoder(enc,{fatal:true}).decode(bytes));}catch{setError('Encodage non reconnu. Exportez le fichier en UTF-8.');}}
 function stop(){worker.current?.terminate();worker.current=null;setBusy(false);setStatus('Traduction arrêtée.');refreshCache();}
 function start(){if(!source||!selected.length||!cues.length||busy)return;resetResults();setBusy(true);setStatus('Initialisation du moteur…');const w=new Worker(new URL('./translate.worker.js',import.meta.url),{type:'module'});worker.current=w;
 const finish=()=>{w.terminate();worker.current=null;setBusy(false);refreshCache();};
 w.onmessage=({data:d})=>{if(worker.current!==w)return;switch(d.type){
 case 'loading':setStatus('Chargement du modèle '+d.pair.toUpperCase()+' · '+d.device.toUpperCase());break;
 case 'download':setStatus('Modèle '+d.pair.toUpperCase()+' · '+d.file+' · '+Math.round(d.progress)+' %');break;
 case 'ready':setStatus('Traduction locale · '+d.device.toUpperCase());break;
 case 'fallback':setStatus('WebGPU indisponible, passage au mode WASM.');break;
 case 'progress':setProgress(Math.round(d.done/d.total*100));setStatus('Traduction '+d.pair.toUpperCase()+' · '+d.device.toUpperCase());break;
 case 'result':setResults(r=>({...r,[d.target]:d.texts}));setActive(a=>a||d.target);break;
 case 'complete':setProgress(100);setStatus('Traduction terminée');finish();break;
 case 'error':setError('Traduction interrompue : '+d.message);setStatus('');finish();break;
 }};
 w.onerror=e=>{setError(e.message||'Impossible de démarrer le moteur.');finish()};w.postMessage({source,targets:selected,texts:cues.map(c=>c.text),device});
 }
 const filename=t=>baseName(file.name)+'.'+t+'.srt';
 function exportOne(t){try{save(new Blob([serializeSrt(cues,results[t])],{type:'text/plain;charset=utf-8'}),filename(t));}catch(e){setError(e.message);}}
 async function exportZip(){try{const zip=new JSZip();available.forEach(t=>zip.file(filename(t),serializeSrt(cues,results[t])));save(await zip.generateAsync({type:'blob'}),baseName(file.name)+'-translations.zip');}catch(e){setError(e.message);}}
 return <><header><div className="top"><a className="brand" href="./"><span className="logo"><Captions size={24}/></span>Sub<span>CTRL</span></a><div className="header-actions"><span className="local"><span className="dot"/> 100 % local</span><button className="icon-btn" title="Cache des modèles" aria-label="Cache des modèles" onClick={()=>{setCacheOpen(!cacheOpen);refreshCache()}}><HardDrive size={19}/></button><button className="icon-btn" aria-label="Changer le thème" title="Changer le thème" onClick={()=>setTheme(theme==='dark'?'light':'dark')}>{theme==='dark'?<Sun size={20}/>:<Moon size={20}/>}</button><a className="icon-btn" aria-label="GitHub" href="https://github.com/maelremrem/ia-srt-translate" target="_blank" rel="noreferrer"><Github size={20}/></a></div></div></header>
 <main><section className="intro"><h1>Traduisez vos sous-titres.</h1><p>Plusieurs langues, les mêmes timecodes. Directement dans votre navigateur.</p></section>
 {cacheOpen&&<section className="card cache"><div><h2>Modèles locaux</h2><p>{cached.length?cached.map(p=>p.toUpperCase()).join(' · '):'Aucun poids de modèle détecté dans le cache.'}</p></div><button className="secondary" disabled={busy} onClick={async()=>{try{await caches.delete(cacheName);await refreshCache();}catch(e){setError(e.message);}}}><RotateCcw size={15}/> Vider le cache</button></section>}
 <div className="workspace"><aside className="card settings"><h2><FileText size={19}/> Fichier source</h2>
 <input type="file" accept=".srt,application/x-subrip" ref={input} hidden onChange={e=>{read(e.target.files[0]);e.target.value='';}}/>
 {!file?<button className={'drop '+(drag?'drag':'')} onClick={()=>input.current.click()} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);read(e.dataTransfer.files[0])}}><span className="upload-icon"><Upload size={23}/></span><strong>Déposez un fichier SRT</strong><small>ou cliquez pour parcourir</small></button>:<div className="file-loaded"><span className="file-icon"><FileText size={22}/></span><div><strong>{file.name}</strong><small>{cues.length} sous-titres</small></div><button className="icon-btn" aria-label="Retirer le fichier" disabled={busy} onClick={()=>{++importId.current;setFile(null);resetResults();}}><X size={17}/></button></div>}
 {!file&&<button className="link-button" onClick={()=>attach('exemple.srt',demo)}>Essayer avec un fichier exemple <ArrowRight size={14}/></button>}
 <div className="rule"/><h2><Languages size={19}/> Langues</h2><label htmlFor="source">Langue d'origine</label><div className="select-wrap"><select id="source" disabled={busy} value={source} onChange={e=>{setSource(e.target.value);setTargets(t=>t.filter(x=>x!==e.target.value));resetResults();}}><option value="">Choisir une langue</option>{Object.entries(languages).map(([id,l])=><option key={id} value={id}>{l}</option>)}</select><ChevronDown size={16}/></div>
 <label>Langues cibles</label><div className="language-grid">{Object.entries(languages).filter(([id])=>id!==source).map(([id,l])=><button key={id} disabled={busy} aria-pressed={targets.includes(id)} className={'language '+(targets.includes(id)?'selected':'')} onClick={()=>{setTargets(t=>t.includes(id)?t.filter(x=>x!==id):[...t,id]);resetResults();}}><span className="lang-code">{id.toUpperCase()}</span>{l}{targets.includes(id)&&<Check size={15}/>}</button>)}</div>
 <div className="rule"/><h2><Monitor size={19}/> Moteur local</h2><div className="select-wrap"><select aria-label="Moteur local" value={device} disabled={busy} onChange={e=>setDevice(e.target.value)}><option value="auto">Automatique (WebGPU / WASM)</option><option value="wasm">WASM · processeur</option><option value="webgpu">WebGPU · carte graphique</option></select><ChevronDown size={16}/></div>
 <p className="engine-note"><Zap size={15}/> MarianMT · INT8 {models.length>0&&('· '+(mb?'~'+mb+' Mo à télécharger':'poids en cache'))}</p>
 {source&&selected.some(t=>route(source,t).length>1)&&<p className="hint">Certaines traductions passent par l'anglais.</p>}
 {busy?<button className="primary stop" onClick={stop}><X size={17}/> Arrêter</button>:<button className="primary" disabled={!file||!source||!selected.length} onClick={start}><Languages size={19}/> Traduire {selected.length>1?'en '+selected.length+' langues':''}<ArrowRight size={18}/></button>}
 <div className="privacy"><Lock size={15}/> Aucun sous-titre envoyé sur Internet.</div></aside>
 <section className="card preview"><div className="preview-head"><div><h2>Aperçu des sous-titres</h2><p>{file?cues.length+' segments · timecodes conservés':'Importez un SRT pour commencer.'}</p></div>{available.length>0&&<button className="secondary" onClick={exportZip}><Download size={16}/> ZIP</button>}</div>
 {error&&<div role="alert" className="error"><CircleAlert size={18}/><span>{error}</span><button className="icon-btn" aria-label="Fermer l'erreur" onClick={()=>setError('')}><X size={15}/></button></div>}
 {(busy||status)&&<div className="progress-box" role="status"><div><span>{status}</span><strong>{progress}%</strong></div><progress value={progress} max="100"/></div>}
 {!file?<div className="empty"><div className="empty-icon"><Captions size={37} strokeWidth={1.5}/></div><h3>Vos sous-titres, ici.</h3><p>Le texte original et les traductions apparaîtront côte à côte pour faciliter la relecture.</p></div>:<><div className="tabs"><span className="tab source-tab">{languages[source]||'Original'} <small>Source</small></span>{selected.map(t=><button key={t} className={'tab '+(active===t?'current':'')} disabled={!results[t]} onClick={()=>setActive(t)}>{languages[t]} {results[t]&&<Check size={13}/>}</button>)}</div><div className="table-scroll"><table><thead><tr><th>Timecode</th><th>Original</th><th>{active?languages[active]:'Traduction'}</th></tr></thead><tbody>{cues.map((c,i)=><tr key={i}><td><span className="cue-id">{c.id}</span><code>{c.time.split(/\s+-->\s+/)[0]}</code><code className="endtime">{c.time.split(/\s+-->\s+/)[1]}</code></td><td className="original">{c.text}</td><td>{active&&results[active]?<textarea aria-label={'Traduction '+c.id} rows={Math.max(2,Math.ceil(results[active][i].length/45))} value={results[active][i]} onChange={e=>setResults(r=>({...r,[active]:r[active].map((v,j)=>j===i?e.target.value:v)}))}/>:<span className="placeholder">—</span>}</td></tr>)}</tbody></table></div>{available.length>0&&<div className="export-bar"><span><Check size={16}/> {available.length} traduction(s) prête(s)</span><button className="secondary" disabled={!active} onClick={()=>exportOne(active)}><Download size={16}/> Exporter {active?.toUpperCase()} .srt</button></div>}</>}
 </section></div><footer><span>SubCTRL <span className="version">v0.1.0</span></span><span>Traduction sur votre appareil · Aucun compte requis</span></footer></main></>;
}
createRoot(document.getElementById('root')).render(<App/>);
if(import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
