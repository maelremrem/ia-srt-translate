import test from 'node:test';
import assert from 'node:assert/strict';
import {parseSrt,serializeSrt,detectLanguage,demo} from '../src/srt.js';
import {route,plan,modelCatalog} from '../src/models.js';
test('BOM, CRLF, multiple lines and exact timing',()=>{
 const cues=parseSrt('\uFEFF5\r\n00:00:01,001 --> 00:00:03,002\r\nBonjour\r\nle monde\r\n\r\n9\r\n00:00:04,000 --> 00:00:05,000\r\nSalut');
 assert.equal(cues[0].text,'Bonjour\nle monde');
 assert.deepEqual(parseSrt(serializeSrt(cues,['Hello\nworld','Hi'])),cues.map((c,i)=>({...c,text:['Hello\nworld','Hi'][i]})));
});
test('reject invalid and incomplete subtitles',()=>{assert.throws(()=>parseSrt('invalid'));assert.throws(()=>serializeSrt(parseSrt(demo),['x']));assert.throws(()=>serializeSrt(parseSrt(demo),['x','','y']));});
test('source detection',()=>assert.equal(detectLanguage(parseSrt(demo)),'fr'));
test('direct, pivot, deduplication',()=>{assert.deepEqual(route('fr','es'),['fr-es']);assert.deepEqual(route('it','de'),['it-en','en-de']);assert.deepEqual(plan('it',['fr','de']),['it-en','en-fr','en-de']);assert.ok(modelCatalog['en-fr']);});
import {languages,restoreStyle,cueMetrics} from '../src/srt.js';
import {createWork,updateCue,invalidateCue,completeTranslation,uniqueModels} from '../src/models.js';
test('every advertised language can route to every other',()=>{
 for(const a of Object.keys(languages))for(const b of Object.keys(languages))if(a!==b)assert.ok(route(a,b).length);
 assert.ok(modelCatalog['en-pt'].id.endsWith('opus-mt-tc-big-en-pt'));
 assert.equal(uniqueModels(['en-pt','en-ca','en-gl']).length,2);
});
test('incremental work shares pivot and skips previously translated segments',()=>{
 const work=createWork('fr',['en','pt','ca'],['a','b','c'],{en:['edited','','already'],pt:['','translated','']});
 assert.deepEqual(work.map(n=>n.pair),['fr-en','en-pt','en-ca']);
 assert.deepEqual(work[0].indices,[0,1,2]);
 assert.deepEqual([...work[0].outputs.get('en')],[1]);
 assert.deepEqual(work[1].indices,[0,2]);
 assert.deepEqual(work[2].indices,[0,1,2]);
});
test('cue edits preserve other segments and block incomplete export',()=>{
 let r=updateCue({},'en',2,'last',3);
 r=updateCue(r,'en',0,'first',3);
 assert.deepEqual(r.en,['first','','last']);
 assert.equal(completeTranslation(r.en,3),false);
 r=updateCue(r,'en',1,'middle',3);
 assert.equal(completeTranslation(r.en,3),true);
 assert.deepEqual(invalidateCue(r,1).en,['first','','last']);
 assert.throws(()=>serializeSrt(parseSrt(demo),Array(3)));
});
test('whole-cue style and reading metrics',()=>{
 assert.equal(restoreStyle('<i><b>Salut</b></i>','Hello'),'<i><b>Hello</b></i>');
 assert.equal(restoreStyle('<i>Salut</i> le monde <i>encore</i>','Hello world again'),'Hello world again');
 assert.equal(cueMetrics({time:'00:00:00,000 --> 00:00:02,000'},'1234567890').cps,5);
});

import {contextGroups,sentenceUnits,affectedCues,redistribute,translateGroup} from '../src/context.js';
const contextualCues = [
 {text:'Je pense que',time:'00:00:01,000 --> 00:00:02,000'},
 {text:'nous allons réussir.',time:'00:00:02,000 --> 00:00:04,000'},
 {text:'Il faut continuer.',time:'00:00:04,000 --> 00:00:05,000'},
 {text:'- Bonjour !',time:'00:00:05,000 --> 00:00:06,000'},
 {text:'À bientôt.',time:'00:00:10,000 --> 00:00:11,000'}
];
test('context groups respect sentence, speaker, gap and size boundaries',()=>{
 assert.deepEqual(contextGroups(contextualCues),[[[0,1],[2]],[[3]],[[4]]]);
 assert.deepEqual(contextGroups(contextualCues,'sentence'),[[[0,1]],[[2]],[[3]],[[4]]]);
 assert.deepEqual(contextGroups(contextualCues,'segment'),[[[0]],[[1]],[[2]],[[3]],[[4]]]);
 assert.ok(contextGroups(Array.from({length:20},()=>({text:'Word.'}))).every(g=>g.flat().length<=6));
 assert.deepEqual(affectedCues(contextualCues,contextualCues,1,'context'),[1,0]);
 assert.deepEqual(affectedCues(contextualCues,contextualCues,2,'context'),[2]);
});
test('context inference sends the joined passage and preserves sentence boundaries',async()=>{
 const calls=[];
 const result=await translateGroup([[0,1],[2]],contextualCues.map(c=>c.text),'fr-en',async text=>{
  calls.push(text);return 'I think we will succeed. We must carry on.';
 });
 assert.deepEqual(calls,['Je pense que nous allons réussir. Il faut continuer.']);
 assert.equal(result.slice(0,2).join(' '),'I think we will succeed.');
 assert.equal(result[2],'We must carry on.');
 assert.equal(result.length,3);
});
test('uncertain sentence alignment falls back to smaller phrases',async()=>{
 const calls=[];
 const result=await translateGroup([[0,1],[2]],contextualCues.map(c=>c.text),'fr-en',async text=>{
  calls.push(text);
  return calls.length===1?'Combined sentence.':calls.length===2?'I think we will succeed.':'Keep going.';
 });
 assert.equal(calls.length,3);
 assert.equal(result.slice(0,2).join(' '),'I think we will succeed.');
 assert.equal(result[2],'Keep going.');
});
test('short outputs fall back to individual cues; Unicode text is not lost',async()=>{
 const result=await translateGroup([[0,1]],['a','b'],'en-fr',async t=>t==='a b'?'Oui':t==='a'?'Un':'Deux');
 assert.deepEqual(result,['Un','Deux']);
 const chinese='我认为我们会成功。';
 const parts=redistribute(chinese,['Je pense','que nous allons réussir.'],'zh');
 assert.equal(parts.join(''),chinese);
 assert.equal(parts.length,2);
});
import {parseFile,options,polish,issues} from '../src/studio.js'
import {windowFor} from '../src/context.js'
test('VTT and ASS import',()=>{
 assert.equal(parseFile('WEBVTT\n\n00:01.000 --> 00:02.000\nHello')[0].time,'00:00:01,000 --> 00:00:02,000')
 assert.equal(parseFile('[Events]\nDialogue: 0,0:00:01.15,0:00:02.10,Default,,0,0,0,,Hello, world')[0].text,'Hello, world')
})
test('sliding window and second pass',()=>{
 const cues=Array.from({length:30},()=>({text:'Hi.'}))
 assert.equal(windowFor(sentenceUnits(cues),12,cues).length,21)
 assert.equal(polish('Hello Tom','Tom=Bob',false),'Hello Bob')
 assert.equal(options('nllb','fr-en').src_lang,'fra_Latn')
 assert.ok(issues(contextualCues[0],'Number 2').includes('Chiffres différents'))
})
