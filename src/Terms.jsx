import React,{useEffect,useRef,useState} from 'react'
import {tr} from './i18n'
import {licenseRecords,risk,URLs,modelUrl,TERMS_VERSION} from './licenses'
export const riskLabel=id=>({permissive:tr('Usage commercial possible sous conditions','Commercial use possible subject to terms'),restricted:tr('Non commercial uniquement','Non-commercial only'),unknown:tr('Licence ONNX non confirmée','ONNX license unconfirmed')})[risk(id)]
export function LicenseBadge({id}){
 const m=licenseRecords[id]
 return <span className={'license-badge '+risk(id)}>{m?.onnxLicense?.toUpperCase()||tr('ONNX : non déclarée','ONNX: undeclared')} · {riskLabel(id)}</span>
}
const link=(url,caption)=><a href={url} target="_blank" rel="noopener noreferrer">{caption}</a>
export function Terms({accepted,onAccept,onClose,locale,setLanguage}){
 const ref=useRef(null)
 const [mode,setMode]=useState(accepted?.mode||'professional'),[agree,setAgree]=useState(false),[search,setSearch]=useState('')
 useEffect(()=>{const d=ref.current;d.showModal();return()=>d.close()},[])
 return <dialog ref={ref} className="terms-dialog" aria-labelledby="terms-title" onCancel={e=>{e.preventDefault();if(accepted)onClose()}}>
 <div className="bar"><h2 id="terms-title">{tr('Conditions d’utilisation','Terms of use')}</h2><select aria-label="Interface language" value={locale} onChange={e=>setLanguage(e.target.value)}><option value="fr">FR</option><option value="en">EN</option></select></div>
 <p className="hint">{tr('Version','Version')} {TERMS_VERSION} · {tr('Audit des 46 conversions ONNX et modèles d’origine.','Audit of 46 ONNX conversions and their upstream models.')}</p>
 <p>{tr('SubCTRL télécharge les modèles auprès de leurs hébergeurs. Chaque modèle reste soumis à sa propre licence. Vous devez disposer des droits nécessaires sur les fichiers, les modèles et les résultats utilisés, et respecter les obligations d’attribution et de redistribution.','SubCTRL downloads models from their hosts. Each model remains subject to its own license. You must have the necessary rights to your files, models and use of outputs and comply with attribution and redistribution obligations.')}</p>
 <p>{tr('NLLB-200 est réservé aux usages non commerciaux au sens de CC BY-NC 4.0. Un usage interne en entreprise peut être commercial. Une licence absente ou incertaine ne vaut pas autorisation.','NLLB-200 is limited to non-commercial purposes under CC BY-NC 4.0. Internal business use may be commercial. A missing or uncertain license does not constitute permission.')}</p>
 <p>{tr('Le mode professionnel bloque les licences non commerciales, les conversions sans licence déclarée et les modèles Ollama non vérifiables. Actuellement, seuls anglais → portugais, Whisper et PyAnnote y sont disponibles. En mode personnel, vérifiez les permissions avant chaque utilisation concernée.','Professional mode blocks non-commercial licenses, conversions without a declared license, and unverified Ollama models. Currently only English → Portuguese, Whisper and PyAnnote are available in this mode. In personal mode, verify permissions before each affected use.')}</p>
 <p>{tr('Les résultats de l’audit sont informatifs et peuvent évoluer. Le logiciel est fourni en l’état dans les limites du droit applicable. Aucune acceptation ne remplace une autorisation du titulaire des droits.','This audit is informational and may change. The software is provided as is to the extent permitted by applicable law. Acceptance does not replace permission from the rights holder.')}</p>
 <details open><summary>{tr('Licences et sources des modèles','Model licenses and sources')}</summary>
 <input aria-label={tr('Rechercher une licence','Search licenses')} placeholder={tr('Rechercher un modèle','Search models')} value={search} onChange={e=>setSearch(e.target.value)}/>
 <div className="license-list">{Object.entries(licenseRecords).filter(([id,m])=>(id+' '+m.baseLicense+' '+m.onnxLicense).toLowerCase().includes(search.toLowerCase())).map(([id,m])=><article key={id}><b>{id}</b><LicenseBadge id={id}/><small>{tr('Origine','Upstream')}: {m.baseLicense?.toUpperCase()||'—'} · {tr('Conversion','Conversion')}: {m.onnxLicense?.toUpperCase()||tr('non déclarée','undeclared')}</small><div className="bar">{link(modelUrl(id,m.revision),'ONNX ↗')}{link(modelUrl(m.base,m.baseRevision),tr('Modèle d’origine ↗','Upstream ↗'))}{URLs[m.baseLicense]&&link(URLs[m.baseLicense],m.baseLicense.toUpperCase())}{m.onnxLicense&&m.onnxLicense!==m.baseLicense&&link(URLs[m.onnxLicense],m.onnxLicense)}</div></article>)}</div>
 </details>
 <p>Ollama · {tr('Licence propre à chaque modèle, tag et fichier local. Consultez le texte renvoyé par /api/show et les conditions du fournisseur.','License depends on each model, tag and local artifact. Review the text returned by /api/show and the provider terms.')} {link('https://ollama.com/library','Ollama Library')} · {link('https://docs.ollama.com/api/show','API show')}</p>
 <p>{link('./LICENSE.txt',tr('Licence GPLv3','GPLv3 license'))} · {link(__SUBCTRL_SOURCE_URL__,tr('Code source','Source code'))} · {link('https://github.com/maelremrem/ia-srt-translate/blob/main/THIRD_PARTY_NOTICES.md','THIRD_PARTY_NOTICES.md')} · {link('https://github.com/openai/whisper/blob/main/LICENSE','Whisper MIT')} · {link('https://huggingface.co/pyannote/segmentation-3.0/blob/main/LICENSE','PyAnnote MIT')}</p>
 <fieldset><legend>{tr('Type d’utilisation','Usage mode')}</legend>
 <label><input type="radio" name="license-mode" checked={mode==='professional'} onChange={()=>{setMode('professional');setAgree(false)}}/> {tr('Professionnel / commercial (filtrage prudent)','Professional / commercial (conservative filtering)')}</label>
 <label><input type="radio" name="license-mode" checked={mode==='personal'} onChange={()=>{setMode('personal');setAgree(false)}}/> {tr('Personnel / non commercial','Personal / non-commercial')}</label>
 </fieldset>
 <label className="terms-agree"><input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/> {tr('J’ai lu ces conditions et je m’engage à vérifier et respecter les licences applicables.','I have read these terms and agree to verify and comply with applicable licenses.')}</label>
 <div className="bar"><button className="secondary" disabled={!agree} onClick={()=>onAccept({version:TERMS_VERSION,mode,acceptedAt:new Date().toISOString()})}>{tr('Accepter et continuer','Accept and continue')}</button>{accepted&&<button onClick={onClose}>{tr('Fermer','Close')}</button>}</div>
 </dialog>
}
export function OllamaLicense({model,reviewed,onReview}){
 const [result,setResult]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState('')
 async function inspect(){
 setLoading(true);setResult(null);setError('');onReview('')
 try{
 const response=await fetch('http://127.0.0.1:11434/api/show',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({model}),redirect:'error',signal:AbortSignal.timeout(10000)})
 if(!response.ok)throw Error('HTTP '+response.status)
 const data=await response.json()
 setResult({model,license:typeof data.license==='string'?data.license:''})
 }catch(e){setError(e.message)}finally{setLoading(false)}
 }
 return <div className="ollama-license"><p className="hint">{tr('Licence variable. Le texte local ne prouve pas les droits de ce modèle.','Variable license. Local metadata does not prove the rights for this model.')}</p><button className="secondary" disabled={!model||loading} onClick={inspect}>{tr('Consulter la licence Ollama','Inspect Ollama license')}</button>{error&&<p className="warning">{error}</p>}{result?.model===model&&<><pre>{result.license||tr('Aucune licence renvoyée. Vérifiez auprès du fournisseur.','No license returned. Check with the provider.')}</pre><label><input type="checkbox" checked={reviewed?.model===model&&reviewed?.license===result.license} onChange={e=>onReview(e.target.checked?result:null)}/> {tr('J’ai vérifié les droits pour ce modèle et cet usage.','I verified rights for this model and this use.')}</label></>}</div>
}
