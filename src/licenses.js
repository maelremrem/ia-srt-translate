import audit from './model-audit.json' with {type:'json'}
import {modelCatalog,plan} from './models.js'
export const TERMS_VERSION='2026-12-27.1'
export const TERMS_KEY='subctrl-terms'
export const licenseRecords=audit
export const speechIds={whisper:'Xenova/whisper-tiny',speakers:'onnx-community/pyannote-segmentation-3.0'}
export const engineIds={m2m:'Xenova/m2m100_418M',nllb:'Xenova/nllb-200-distilled-600M',ollama:'ollama'}
export const URLs={'apache-2.0':'https://www.apache.org/licenses/LICENSE-2.0','cc-by-4.0':'https://creativecommons.org/licenses/by/4.0/','cc-by-nc-4.0':'https://creativecommons.org/licenses/by-nc/4.0/','mit':'https://opensource.org/license/mit'}
export const modelUrl=(id,rev)=>'https://huggingface.co/'+id+'/tree/'+rev
export function risk(id){
 const m=audit[id]
 if(m?.onnxLicense==='cc-by-nc-4.0'||m?.baseLicense==='cc-by-nc-4.0')return 'restricted'
 if(m?.onnxLicense===m?.baseLicense&&['apache-2.0','cc-by-4.0','mit'].includes(m?.onnxLicense))return 'permissive'
 return 'unknown'
}
export function engineRisk(engine){
 return engine==='marian'?'unknown':risk(engineIds[engine])
}
export function requiredModels(data){
 if(data.downloadModel){
  const k=data.downloadModel
  return [speechIds[k]||engineIds[k]||modelCatalog[k]?.id||k]
 }
 if(data.audio||data.transcription)return [speechIds.whisper,...(data.diarize?[speechIds.speakers]:[])]
 const engine=data.engine||'marian'
 const ids=engine==='marian'?plan(data.source,data.targets||[]).map(k=>modelCatalog[k].id):[engineIds[engine]||engine]
 if(data.refine)ids.push('ollama')
 return [...new Set(ids)]
}
export function validTerms(value){
 return value?.version===TERMS_VERSION&&['personal','professional'].includes(value.mode)
}
export function checkPolicy(data,terms,ollamaReviewed){
 const ids=requiredModels(data)
 if(!validTerms(terms))return 'terms'
 if(terms.mode==='professional'&&ids.some(id=>risk(id)!=='permissive'))return 'professional'
 if(ids.includes('ollama')&&(!data.llm||ollamaReviewed?.model!==data.llm))return 'ollama'
 return ''
}
