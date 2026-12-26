import React,{useEffect,useState} from 'react'
import {projects,previous,drop,imported} from './projects'
import {engines,cacheId} from './studio'
import {modelCatalog} from './models'
import {Film,Trash2,FolderOpen} from 'lucide-react'
export function Library({open,newFile,download,current,remove}){
 const [items,set]=useState([]),[query,filter]=useState(''),[error,fail]=useState(''),[versions,load]=useState([])
 const refresh=()=>projects().then(rows=>set(rows.sort((a,b)=>b.updated-a.updated))).catch(e=>fail(e.message))
 useEffect(()=>{refresh()},[])
 return <section className="card shelf">
 <div className="bar"><h2>Bibliothèque</h2><button onClick={newFile}>Nouveau projet</button>
 <label className="fileButton">Importer .subctrl<input type="file" hidden accept=".subctrl" onChange={async e=>{try{const f=e.target.files[0];if(f)open(imported(await f.text()))}catch(err){fail(err.message)}}}/></label>
 <input placeholder="Film, série ou épisode" value={query} onChange={e=>filter(e.target.value)}/></div>
 {error&&<p role="alert">{error}</p>}
 {versions.length>0&&<div className="bar"><b>Restaurer une copie</b>{versions.map((v,i)=><button key={i} onClick={()=>open({...v,id:crypto.randomUUID()})}>{new Date(v.updated).toLocaleString()}</button>)}<button onClick={()=>load([])}>Fermer</button></div>}
 {!items.length&&<p>Les projets sont sauvegardés dans ce navigateur. Exportez un fichier .subctrl avant de changer d’appareil ou de vider les données du site.</p>}
 <div className="libraryGrid">{items.filter(({file:f})=>[f.title,f.name,f.series,f.season,f.episode].join(' ').toLowerCase().includes(query.toLowerCase())).map(p=>{
 const f=p.file
 return <article key={p.id}><button className="poster" onClick={()=>open(p)}>{f.thumb?<img src={f.thumb} alt=""/>:<><Film/>{f.cues[0].text.slice(0,75)}</>}</button>
 <h3>{f.title||f.name}</h3><p>{f.series} {f.season&&'S'+f.season}{f.episode&&' E'+f.episode} · {f.cues.length} segments · {new Date(p.updated).toLocaleDateString()}</p>
 <div className="bar"><button onClick={()=>open(p)}><FolderOpen/>Ouvrir</button><button onClick={()=>download(p)}>.subctrl</button>
 <button onClick={async()=>{const v=await previous(p.id)||[];load(v);fail(v.length?'':'Aucune version enregistrée.')}}>Versions</button>
 <button aria-label={'Supprimer '+f.name} onClick={async()=>{if(confirm('Supprimer ce projet et ses versions ?')){await drop(p.id);remove(p.id);load([]);refresh()}}}><Trash2/></button></div></article>
 })}</div></section>
}
export function Models({stats,select,download,busy,removeModel,inventory,status,stop,error}){
 const [sizes,set]=useState({}),[usage,storage]=useState(null),[gpu,detect]=useState(false),[search,filter]=useState('')
 useEffect(()=>{navigator.gpu?.requestAdapter().then(a=>detect(!!a)).catch(()=>{})},[])
 useEffect(()=>{
 navigator.storage?.estimate().then(storage).catch(()=>{})
 async function check(){
 const cache=await caches.open('subctrl-models-v1'),sizes={}
 for(const r of await cache.keys()){
 const id=cacheId(r.url),response=await cache.match(r)
 if(!response||!id)continue
 const info=sizes[id]||={bytes:0,weights:0}
 info.bytes+=Number(response.headers.get('content-length'))||0
 if(r.url.endsWith('.onnx'))info.weights++
 }
 set(sizes)
 }
 check().catch(()=>{})
 },[inventory,busy])
 const list=[['whisper',{id:'Xenova/whisper-tiny',mb:42}],['speakers',{id:'onnx-community/pyannote-segmentation-3.0',mb:6}],['m2m',{...engines.m2m,mb:485}],['nllb',{...engines.nllb,mb:640}],...Object.entries(modelCatalog)]
 const unique=list.filter(([,v],i)=>list.findIndex(([,m])=>m.id===v.id)===i)
 const fast=gpu&&(navigator.deviceMemory||0)>=8
 return <section className="card shelf">
 <div className="bar"><h2>Modèles</h2><input placeholder="Rechercher un modèle" value={search} onChange={e=>filter(e.target.value)}/></div>
 <div className="bar"><span>{navigator.hardwareConcurrency} CPU · {gpu?'WebGPU':'WASM'} · {usage?Math.round(usage.usage/1e6)+' Mo utilisés par ce site':''}</span>
 <button disabled={busy} onClick={()=>select(fast?'m2m':'marian')}>Suggestion · {fast?'M2M100':'MarianMT'}</button></div>
 <p className="hint">Tailles indicatives. Le stockage du site inclut les projets et le cache hors ligne. Une paire MarianMT se choisit via les langues du studio.</p>
 {stats.map((s,i)=><p key={i}>{s}</p>)}
 {busy&&<div className="bar">{status}<button onClick={stop}>Arrêter</button></div>}{error&&<p role="alert">{error}</p>}
 {unique.filter(([,v])=>v.id.toLowerCase().includes(search.toLowerCase())).sort((a,b)=>Number(inventory.includes(b[1].id))-Number(inventory.includes(a[1].id))).map(([k,v])=>{
 const info=sizes[v.id]
 return <div key={v.id} className="modelLine bar"><b>{v.id}{k==='nllb'?' · non commercial':''}</b>
 <span>{info?.weights>=(k==='speakers'?1:2)?'En cache':inventory.includes(v.id)?'Partiel':'~'+v.mb+' Mo'} {info?.bytes>1e6&&' · '+Math.round(info.bytes/1e6)+' Mo mesurés'}</span>
 {['nllb','m2m'].includes(k)&&<button disabled={busy} onClick={()=>select(k)}>Choisir</button>}
 <button disabled={busy} onClick={()=>download(k)}>Télécharger</button>
 {inventory.includes(v.id)&&<button disabled={busy} onClick={()=>removeModel(v.id)}>Retirer</button>}</div>
 })}
 </section>
}
