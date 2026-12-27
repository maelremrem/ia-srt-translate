import audit from './model-audit.json' with {type:'json'}
const sizes = {
 'fr-en':107.47,'en-fr':107.47,'en-es':113.11,'es-en':113.11,'en-de':106.02,'de-en':106.02,'en-it':128.57,'it-en':128.92,'fr-es':123.21,'fr-de':109.16,'es-fr':123.21,'de-fr':109.16,
 'en-nl':115.2,'nl-en':115.2,'en-ru':110.56,'ru-en':110.56,'en-zh':113.11,'zh-en':113.11,'en-ar':110.85,'ar-en':110.88,
 'en-uk':109.6,'uk-en':109.6,'en-sv':104.31,'sv-en':104.31,'en-fi':113.11,'fi-en':107.62,'en-cs':110.55,'cs-en':110.55,
 'en-da':106.87,'da-en':106.87,'en-vi':101.48,'vi-en':101.54,'en-id':102.62,'id-en':102.62,'en-hi':109.98,'hi-en':109.13,'en-hu':110.56,'hu-en':110.56,
 'en-ro':107.5
};
export const modelCatalog = Object.fromEntries(Object.entries(sizes).map(([pair,mb])=>[pair,{id:'Xenova/opus-mt-'+pair,mb}]));
for(const [lang,tag] of Object.entries({ca:'ca',gl:'gl'})){
 modelCatalog['en-'+lang]={id:'Xenova/opus-mt-en-ROMANCE',mb:113.11,prefix:'>>'+tag+'<< '};
 modelCatalog[lang+'-en']={id:'Xenova/opus-mt-ROMANCE-en',mb:113.11};
}
modelCatalog['ro-en']={id:'Xenova/opus-mt-ROMANCE-en',mb:113.11};
modelCatalog['pt-en']={id:'Xenova/opus-mt-ROMANCE-en',mb:113.11};
modelCatalog['en-pt']={id:'client-onnx-hub/opus-mt-tc-big-en-pt',revision:'9fd5fde23074f8b5d44e6525753db67c35792785',mb:348.2};
for(const spec of Object.values(modelCatalog))spec.revision=audit[spec.id].revision;
export function route(source,target) {
 if(source===target) return [];
 const direct=source+'-'+target;
 if(modelCatalog[direct]) return [direct];
 const legs=[source+'-en','en-'+target];
 if(legs.every(p=>modelCatalog[p]))return legs;
 throw new Error('Paire de langues non disponible.');
}
export function plan(source,targets){return [...new Set(targets.flatMap(t=>route(source,t)))];}
export function uniqueModels(pairs){return [...new Map(pairs.map(p=>[modelCatalog[p].id,p])).values()];}
export const isTranslated = t=>typeof t==='string'&&t.trim().length>0;
export function countTranslated(values=[]){return values.filter(isTranslated).length;}
export function completeTranslation(values,count){return count>0&&Array.from({length:count},(_,i)=>isTranslated(values?.[i])).every(Boolean);}
export function createWork(source,targets,texts,existing={}){
 const nodes=new Map();
 for(const target of targets){
  const indices=texts.map((_,i)=>i).filter(i=>!isTranslated(existing[target]?.[i]));
  if(!indices.length)continue;
  const path=route(source,target);
  for(let j=0;j<path.length;j++){
   const parent=path.slice(0,j).join('/'),key=path.slice(0,j+1).join('/');
   if(!nodes.has(key))nodes.set(key,{key,parent,pair:path[j],indices:new Set(),outputs:new Map()});
   const node=nodes.get(key);
   indices.forEach(i=>node.indices.add(i));
   if(j===path.length-1)node.outputs.set(target,new Set(indices));
  }
 }
 return [...nodes.values()].map(n=>({...n,indices:[...n.indices].sort((a,b)=>a-b)}));
}
export function updateCue(results,target,index,text,count){
 const list=Array.from({length:count},(_,i)=>results[target]?.[i]??'');
 list[index]=text;
 return {...results,[target]:list};
}
export function invalidateCue(results,index){
 return Object.fromEntries(Object.entries(results).map(([target,values])=>[target,values.map((v,i)=>i===index?'':v)]));
}
