import React,{useEffect,useRef,useState,useMemo} from 'react'
import {range} from './studio'
import {stamp} from './edit'
import {plainText} from './srt'
import {Maximize,Play,Repeat,Scissors,Combine,ChevronsLeft,ChevronsRight,Undo2,Redo2} from 'lucide-react'
export async function decode(file){
 const ctx=new OfflineAudioContext(1,1,16000)
 const buffer=await ctx.decodeAudioData(await file.arrayBuffer())
 const mono=buffer.getChannelData(0)
 for(let ch=1;ch<buffer.numberOfChannels;ch++){
 const other=buffer.getChannelData(ch)
 for(let i=0;i<mono.length;i++)mono[i]+=other[i]
 }
 if(buffer.numberOfChannels>1)for(let i=0;i<mono.length;i++)mono[i]/=buffer.numberOfChannels
 return mono
}
export function Timeline({cues,values,index,choose,media,setMedia,busy,edit,history,undo,redo,metadata,sceneBatch}){
 const player=useRef(),box=useRef(),canvas=useRef(),drag=useRef(),scanner=useRef(),[time,setTime]=useState(0),[loop,setLoop]=useState(false),[span,zoom]=useState(40),[tmp,preview]=useState(null),[notice,note]=useState(''),[scanning,scan]=useState(false)
 const cue=cues[index]||cues[0], [a,b]=range(cue)
 const url=media?.url
 const ranges=useMemo(()=>cues.map(range),[cues])
 const start=Math.max(0,(a+b-span)/2),end=start+span
 const active=ranges.findIndex(([l,r])=>time>=l&&time<r)
 function seek(t){setTime(t);if(player.current&&Number.isFinite(player.current.duration))player.current.currentTime=Math.min(t,player.current.duration)}
 useEffect(()=>{seek(a)},[a,index,url])
 useEffect(()=>()=>{scanner.current?.abort()},[])
 useEffect(()=>{
 const c=canvas.current,g=c.getContext('2d'),samples=media?.audio
 g.clearRect(0,0,c.width,c.height)
 if(!samples)return
 g.fillStyle='#b79869'
 for(let x=0;x<c.width;x++){
 const from=Math.floor(16000*(start+x*span/c.width)),to=Math.min(samples.length,from+Math.ceil(span*16000/c.width))
 if(from>=to)break
 let peak=0
 for(let k=from;k<to;k+=Math.max(1,Math.floor((to-from)/120)))peak=Math.max(peak,Math.abs(samples[k]))
 const h=Math.max(1,Math.min(29,peak*50))
 g.fillRect(x,30-h,1,h*2)
 }
 },[start,span,media])
 function handle(e,j,side){
 e.stopPropagation()
 if(busy||scanning)return
 e.currentTarget.setPointerCapture(e.pointerId)
 drag.current={x:e.clientX,j,side,scale:span/canvas.current.clientWidth}
 }
 function move(e,finish){
 const d=drag.current
 if(!d)return
 const {j,side}=d,[l,r]=ranges[j],dt=(e.clientX-d.x)*d.scale
 const low=ranges[j-1]?.[1]||0,high=ranges[j+1]?.[0]??Infinity
 const delta=Math.max(low-l,Math.min(high-r,dt))
 const next=[side==='l'?Math.max(low,Math.min(r-.05,l+dt)):side==='r'?l:l+delta,side==='r'?Math.min(high,Math.max(l+.05,r+dt)):side==='l'?r:r+delta]
 if(finish){drag.current=null;preview(null);if(Math.abs(e.clientX-d.x)>2)edit('time',j,...next);choose(j);seek(next[0])}
 else preview({j,next})
 }
 function frame(v,width=160){
 const c=document.createElement('canvas');c.width=width;c.height=Math.round(width*9/16)
 c.getContext('2d').drawImage(v,0,0,c.width,c.height)
 return c
 }
 async function scenes(){
 if(scanning){scanner.current.abort();return}
 const v=document.createElement('video');v.muted=true;v.src=url
 const abort=new AbortController();scanner.current=abort;scan(true)
 function wait(event){return new Promise((ok,fail)=>{
 const timer=setTimeout(()=>done(false),6000)
 const done=success=>{clearTimeout(timer);v['on'+event]=null;v.onerror=null;abort.signal.onabort=null;success?ok():fail(Error('Analyse interrompue'))}
 v['on'+event]=()=>done(true);v.onerror=abort.signal.onabort=()=>done(false)
 })}
 try{
 await wait('loadeddata')
 let old;const found=[]
 for(let j=0;j<cues.length;j++){
 const t=(ranges[j][0]+ranges[j][1])/2
 if(t>=v.duration)break
 if(v.currentTime!==t){const ready=wait('seeked');v.currentTime=t;await ready}
 const data=frame(v,32).getContext('2d').getImageData(0,0,32,18).data
 if(old){
 let diff=0
 for(let k=0;k<data.length;k+=4)diff+=Math.abs(data[k]-old[k])+Math.abs(data[k+1]-old[k+1])+Math.abs(data[k+2]-old[k+2])
 if(diff/(32*18*3)>52)found.push(j)
 }
 old=data;note((j+1)+' / '+cues.length)
 }
 sceneBatch(found);note(found.length+' coupure(s) probable(s)')
 }catch(e){note(e.message)}finally{v.removeAttribute('src');v.load();scan(false)}
 }
 return <div className="cut">
 <div className="bar">
 <button disabled={!history.undo||busy} title="Annuler (Ctrl+Z)" onClick={undo}><Undo2/></button>
 <button disabled={!history.redo||busy} title="Rétablir (Ctrl+Y)" onClick={redo}><Redo2/></button>
 <button disabled={!index} aria-label="Segment précédent" onClick={()=>choose(index-1)}><ChevronsLeft/></button>
 <b>{index+1} / {cues.length}</b>
 <button disabled={index>=cues.length-1} aria-label="Segment suivant" onClick={()=>choose(index+1)}><ChevronsRight/></button>
 <button disabled={busy||scanning} onClick={()=>edit('split',index,time)}><Scissors/>Scinder</button>
 <button disabled={busy||scanning||index===cues.length-1} onClick={()=>edit('merge',index)}><Combine/>Fusionner</button>
 <label className="fileButton">Lier audio / vidéo<input type="file" accept="audio/*,video/*" aria-label="Média local" hidden onChange={e=>{if(e.target.files[0])setMedia(e.target.files[0])}}/></label>
 </div>
 {url&&<>
 <div className="screen" ref={box}>
 <video controls controlsList="nofullscreen" playsInline src={url} onLoadedData={e=>{const v=e.currentTarget;if(v.videoWidth)metadata({thumb:frame(v).toDataURL('image/jpeg',.72)});seek(a)}} onError={()=>note('Lecture indisponible pour ce codec.')} onTimeUpdate={e=>{
 const v=e.currentTarget
 if(loop&&!v.paused&&v.currentTime>=b){v.currentTime=a;return}
 setTime(v.currentTime)
 }} onEnded={()=>{if(loop){seek(a);player.current.play().catch(()=>{})}}} ref={player}/>
 {active>=0&&<div>{plainText(values?.[active]||cues[active].text)}</div>}
 </div>
 <div className="bar">
 <button onClick={()=>{seek(a);player.current.play().catch(e=>note(e.message))}}><Play/>Lire</button>
 <button aria-pressed={loop} onClick={()=>setLoop(!loop)}><Repeat/>Boucle</button>
 <button onClick={()=>box.current.requestFullscreen?.().catch(e=>note(e.message))}><Maximize/>Plein écran</button>
 {media.file.type.startsWith('video/')&&<button disabled={busy} onClick={scenes}>{scanning?'Interrompre':'Détecter les scènes'}</button>}
 <code>{stamp(time)}</code>
 </div></>}
 <div className="strip" onPointerMove={e=>move(e,false)} onPointerUp={e=>move(e,true)} onPointerCancel={()=>{preview(null);drag.current=null}}>
 <canvas width="1400" height="60" ref={canvas} onClick={e=>seek(start+span*(e.clientX-e.currentTarget.getBoundingClientRect().left)/e.currentTarget.clientWidth)}/>
 {ranges.map(([l,r],j)=>{
 if(r<=start||l>=end)return null
 if(tmp?.j===j)[l,r]=tmp.next
 return <div className={'block '+(index===j?'focus':'')} style={{left:(l-start)*100/span+'%',width:(r-l)*100/span+'%'}} key={j} title={cues[j].text} onPointerDown={e=>handle(e,j,'move')}><i onPointerDown={e=>handle(e,j,'l')}/>{cues[j].id}<i onPointerDown={e=>handle(e,j,'r')}/></div>
 })}
 <span style={{left:(time-start)*100/span+'%'}}/>
 </div>
 <div className="bar">
 <input aria-label="Début en secondes" key={'a'+index+a} type="number" step=".001" min="0" defaultValue={a.toFixed(3)} disabled={busy||scanning} onBlur={e=>{edit('time',index,e.target.valueAsNumber,b);e.target.value=a.toFixed(3)}}/>→
 <input aria-label="Fin en secondes" key={'b'+index+b} type="number" step=".001" defaultValue={b.toFixed(3)} disabled={busy||scanning} onBlur={e=>{edit('time',index,a,e.target.valueAsNumber);e.target.value=b.toFixed(3)}}/>s
 <select aria-label="Zoom" value={span} onChange={e=>zoom(+e.target.value)}>{[10,20,40,90,180].map(t=><option key={t} value={t}>{t} s</option>)}</select>
 <button disabled={busy||scanning} aria-pressed={!!cue.scene} onClick={()=>edit('meta',index,{scene:!cue.scene})}>Début de scène</button>
 {tmp&&<code>{tmp.next.map(t=>t.toFixed(3)).join(' → ')}</code>}
 </div>
 {(notice||media?.notice)&&<p className="hint">{notice||media.notice}</p>}
 </div>
}
