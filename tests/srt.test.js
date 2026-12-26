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
