import { franc } from 'franc-min';
export const languages = {fr:'Français',en:'Anglais',es:'Espagnol',de:'Allemand',it:'Italien'};
const iso = {fra:'fr',eng:'en',spa:'es',deu:'de',ita:'it'};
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
  if (texts.length !== cues.length || texts.some(t=>typeof t !== 'string' || !t.trim())) throw new Error('Traduction incomplète.');
  return cues.map((c,i)=>[c.id,c.time,texts[i].trim().replace(/\r\n?/g,'\n').replace(/\n\s*\n/g,'\n')].join('\r\n').replace(/(?<!\r)\n/g,'\r\n')).join('\r\n\r\n')+'\r\n';
}
export function detectLanguage(cues) {
  return iso[franc(cues.map(c=>c.text.replace(/<[^>]*>/g,'')).join(' ').slice(0,10000), {only:Object.keys(iso),minLength:35})] || '';
}
export function baseName(name) {return name.replace(/\.srt$/i,'') || 'subtitles';}
export const demo = '1\n00:00:01,000 --> 00:00:04,000\nBonjour et bienvenue dans cette vidéo !\n\n2\n00:00:05,000 --> 00:00:08,000\nAujourd’hui, nous allons découvrir un nouveau projet.\n\n3\n00:00:09,000 --> 00:00:13,000\nMerci de nous avoir accompagnés. À bientôt !\n';
