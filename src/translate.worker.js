import { pipeline, env } from '@huggingface/transformers';
import { modelCatalog, createWork } from './models.js';
import { restoreStyle } from './srt.js';
import { contextGroups, translateGroup } from './context.js';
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
    return pipeline('translation',model,{device:d,dtype:'q8',revision:modelCatalog[pair].revision||'main',progress_callback:p=>{
      if(p.status==='progress'||p.status==='initiate'||p.status==='done') emit('download',{pair,file:p.file||'',progress:p.status==='done'?100:Math.max(0,Math.min(100,p.progress||0))});
    }});
  }
  try {return {pipe:await create(device),device};}
  catch(e) {if(device==='wasm') throw e; emit('fallback');return {pipe:await create('wasm'),device:'wasm'};}
}
self.onmessage = async ({data})=>{
 const {source,targets,texts,device,existing={},times=[],mode='context'}=data;
 let done=0;
 try {
  await configureCache();
  const work=createWork(source,targets,texts,existing);
  const groups=contextGroups(texts.map((text,i)=>({text,time:times[i]})),mode);
  const groupByIndex=new Map(groups.flatMap(g=>g.flat().map(i=>[i,g])));
  for(const node of work){
   node.groups=[...new Set(node.indices.map(i=>groupByIndex.get(i)))];
  }
  const total=work.reduce((n,step)=>n+step.groups.reduce((sum,g)=>sum+g.flat().length,0),0);
  const results=new Map([['',texts]]);
  for(const node of work){
   const {pair,key,parent,groups,outputs}=node;
   const sourceTexts=results.get(parent),output=[];
   let {pipe,device:active}=await load(pair,device);
   emit('ready',{pair,device:active});
   try{
    for(const group of groups){
     const indices=group.flat();
     const run=async text=>{
      const translated=await pipe((modelCatalog[pair].prefix||'')+text,{max_new_tokens:384,num_beams:1});
      const value=translated[0]?.translation_text?.trim();
      if(!value)throw new Error('Le modèle a retourné un texte vide.');
      return value;
     };
     const translate=()=>translateGroup(group,sourceTexts,pair,run);
     let values;
     try{values=await translate();}
     catch(e){
      if(active!=='webgpu')throw e;
      try{await pipe.dispose();}catch{}
      emit('fallback');
      ({pipe,device:active}=await load(pair,'wasm'));
      emit('ready',{pair,device:active});
      values=await translate();
     }
     for(const [j,index] of indices.entries()){
      output[index]=values[j];
      for(const [target,requested] of outputs){
       if(requested.has(index))emit('cue',{target,index,text:restoreStyle(texts[index],values[j])});
      }
      emit('progress',{done:++done,total,pair,device:active});
     }
    }
   }finally{await pipe.dispose();}
   results.set(key,output);
  }
  emit('complete');
 }catch(e){emit('error',{message:e?.message||String(e)});}
};
