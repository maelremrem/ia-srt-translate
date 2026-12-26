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
