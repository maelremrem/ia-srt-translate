import { pipeline, env } from '@huggingface/transformers';
import { modelCatalog, route } from './models.js';
env.allowLocalModels = false;
env.useBrowserCache = false;
async function configureCache(){
  try { env.customCache = await caches.open('subctrl-models-v1'); env.useCustomCache = true; }
  catch { env.useCustomCache = false; }
}
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = new URL('../ort/', self.location.href).href;
const emit = (type, data={})=>self.postMessage({type,...data});
async function load(pair, requested) {
  const model = modelCatalog[pair].id;
  let device = requested==='wasm'?'wasm':'webgpu';
  if(device==='webgpu') {
    try { if(!navigator.gpu || !await navigator.gpu.requestAdapter()) device='wasm'; }
    catch {device='wasm';}
  }
  async function create(d) {
    emit('loading',{pair,device:d});
    return pipeline('translation',model,{device:d,dtype:'q8',progress_callback:p=>{
      if(p.status==='progress'||p.status==='initiate'||p.status==='done') emit('download',{pair,file:p.file||'',progress:p.status==='done'?100:Math.max(0,Math.min(100,p.progress||0))});
    }});
  }
  try {return {pipe:await create(device),device};}
  catch(e) {if(device==='wasm') throw e; emit('fallback');return {pipe:await create('wasm'),device:'wasm'};}
}
self.onmessage = async ({data})=>{
  const {source,targets,texts,device} = data;
  const paths=targets.map(t=>route(source,t));
  const results=new Map([['',texts]]);
  const total=[...new Set(paths.flatMap(path=>path.map((_,i)=>path.slice(0,i+1).join('/'))))].length*texts.length;
  let done=0;
  try {
    await configureCache();
    for(let ti=0;ti<targets.length;ti++) {
      const path=paths[ti];
      for(let j=0;j<path.length;j++) {
        const pair=path[j],key=path.slice(0,j+1).join('/');
        if(results.has(key)) continue;
        const input=results.get(path.slice(0,j).join('/'));
        let {pipe,device:active}=await load(pair,device);
        emit('ready',{pair,device:active});
        const output=[];
        try {
          for(const text of input) {
            const run=async()=> {
              const translated=await pipe(text.replace(/<[^>]*>/g,'').replace(/\n/g,' '),{max_new_tokens:384,num_beams:1});
              const value=translated[0]?.translation_text?.trim();
              if(!value) throw new Error('Le modèle a retourné un texte vide.');
              return value;
            };
            let value;
            try {value=await run();}
            catch(e) {
              if(active!=='webgpu') throw e;
              try {await pipe.dispose();} catch {}
              emit('fallback');
              ({pipe,device:active}=await load(pair,'wasm'));
              emit('ready',{pair,device:active});
              value=await run();
            }
            output.push(value);
            emit('progress',{done:++done,total,pair,device:active});
          }
        } finally {await pipe.dispose();}
        results.set(key,output);
      }
      emit('result',{target:targets[ti],texts:results.get(path.join('/'))});
    }
    emit('complete');
  } catch(e) {emit('error',{message:e?.message||String(e)});}
};
