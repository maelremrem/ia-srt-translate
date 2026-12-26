import { franc } from 'franc-min';
export const languages = {fr:'Français',en:'Anglais',es:'Espagnol',de:'Allemand',it:'Italien',pt:'Portugais',nl:'Néerlandais',ru:'Russe',zh:'Chinois',ar:'Arabe',uk:'Ukrainien',sv:'Suédois',fi:'Finnois',cs:'Tchèque',da:'Danois',vi:'Vietnamien',id:'Indonésien',hi:'Hindi',hu:'Hongrois',ro:'Roumain',ca:'Catalan',gl:'Galicien'};
const iso = {fra:'fr',eng:'en',spa:'es',deu:'de',ita:'it',por:'pt',nld:'nl',rus:'ru',cmn:'zh',arb:'ar',ukr:'uk',swe:'sv',fin:'fi',ces:'cs',dan:'da',vie:'vi',ind:'id',hin:'hi',hun:'hu',ron:'ro',cat:'ca',glg:'gl'};
const timing = /^\d{2,}:\d{2}:\d{2}[,.]\d{3}\s+-->\s+\d{2,}:\d{2}:\d{2}[,.]\d{3}(?:\s+.*)?$/;
export function parseSrt(raw) {
  const clean = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  if (!clean) throw new Error('Le fichier est vide.');
  return clean.split(/\n[ \t]*\n+/).map((block, i) => {
    const [id, time, ...lines] = block.split('\n');
    if (!/^\d+$/.test(id.trim()) || !timing.test(time?.trim() || '') || !lines.join('').trim())
      throw new Error('Sous-titre invalide à la section ' + (i+1) + '.');
    return {id:id.trim(), time:time.trim(), text:lines.join('\n')};
  });
}
export function serializeSrt(cues, texts = cues.map(c=>c.text)) {
  if (texts.length !== cues.length || Array.from({length:cues.length},(_,i)=>texts[i]).some(t=>typeof t !== 'string' || !t.trim())) throw new Error('Certains sous-titres sont vides ou incomplets.');
  return cues.map((c,i)=>[c.id,c.time,texts[i].trim().replace(/\r\n?/g,'\n').replace(/\n\s*\n/g,'\n')].join('\r\n').replace(/(?<!\r)\n/g,'\r\n')).join('\r\n\r\n')+'\r\n';
}
export function detectLanguage(cues) {
  return iso[franc(cues.map(c=>c.text.replace(/<[^>]*>/g,'')).join(' ').slice(0,10000), {only:Object.keys(iso),minLength:35})] || '';
}
export function baseName(name) {return name.replace(/\.(srt|vtt|ass)$/i,'') || 'subtitles';}
export const demo = '1\n00:00:01,000 --> 00:00:04,000\nBonjour et bienvenue dans cette vidéo !\n\n2\n00:00:05,000 --> 00:00:08,000\nAujourd’hui, nous allons découvrir un nouveau projet.\n\n3\n00:00:09,000 --> 00:00:13,000\nMerci de nous avoir accompagnés. À bientôt !\n';

export function plainText(text){return text.replace(/<[^>]*>/g,'').replace(/\n/g,' ').trim();}
export function restoreStyle(original,translation){
 const match=original.trim().match(/^(<(i|b|u)>)([\s\S]*)(<\/\2>)$/i);
 if(!match||new RegExp('<\\/?'+match[2]+'>','i').test(match[3]))return translation;
 return match[1]+restoreStyle(match[3],translation)+match[4];
}
export function cueDuration(cue){
 const toSeconds=t=>{const [h,m,s]=t.replace(',','.').split(':').map(Number);return h*3600+m*60+s;};
 const [start,end]=cue.time.match(/\d{2,}:\d{2}:\d{2}[,.]\d{3}/g)||[];
 return start&&end?Math.max(0,toSeconds(end)-toSeconds(start)):0;
}
export function cueMetrics(cue,text){
 const stripped=text.replace(/<[^>]*>/g,'');
 const chars=Array.from(stripped.replace(/\n/g,' ')).length;
 const duration=cueDuration(cue);
 const cps=duration?Math.round(chars/duration*10)/10:0;
 const maxLine=Math.max(0,...stripped.split('\n').map(l=>Array.from(l).length));
 return {chars,cps,maxLine,warning:cps>20||maxLine>42};
}
