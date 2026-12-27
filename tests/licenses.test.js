import {test} from 'node:test'
import assert from 'node:assert/strict'
import {modelCatalog} from '../src/models.js'
import {engines} from '../src/studio.js'
import {TERMS_VERSION,licenseRecords,speechIds,risk,requiredModels,checkPolicy} from '../src/licenses.js'
const pro={version:TERMS_VERSION,mode:'professional'},personal={version:TERMS_VERSION,mode:'personal'}
test('all built-in model IDs covered by exact audited revisions',()=>{
 const ids=new Set([...Object.values(modelCatalog).map(m=>m.id),...Object.values(engines).flatMap(m=>m.id?[m.id]:[]),...Object.values(speechIds)])
 assert.equal(ids.size,46)
 assert.deepEqual([...ids].sort(),Object.keys(licenseRecords).sort())
 for(const m of Object.values(modelCatalog))assert.equal(m.revision,licenseRecords[m.id].revision)
 for(const m of Object.values(engines).filter(m=>m.id))assert.equal(m.revision,licenseRecords[m.id].revision)
 assert.equal([...ids].filter(id=>risk(id)==='permissive').length,3)
})
test('professional filter checks every pivot, transcription, compare and download path',()=>{
 assert.equal(checkPolicy({engine:'marian',source:'en',targets:['pt']},pro),'')
 assert.equal(checkPolicy({engine:'marian',source:'fr',targets:['pt']},pro),'professional')
 assert.equal(checkPolicy({engine:'m2m',source:'fr',targets:['en']},pro),'professional')
 assert.equal(checkPolicy({engine:'marian',source:'en',targets:['pt'],refine:true,llm:'foo'},pro),'professional')
 assert.equal(checkPolicy({downloadModel:'nllb'},pro),'professional')
 assert.equal(checkPolicy({downloadModel:'en-de'},pro),'professional')
 assert.equal(checkPolicy({audio:true,diarize:true},pro),'')
 assert.equal(checkPolicy({downloadModel:'unknown'},pro),'professional')
})
test('unaccepted or old terms block inference; local model name must be reviewed',()=>{
 assert.equal(checkPolicy({downloadModel:'whisper'},null),'terms')
 assert.equal(checkPolicy({downloadModel:'whisper'},{...pro,version:'old'}),'terms')
 assert.equal(checkPolicy({engine:'ollama',llm:'one'},personal,{model:'two',license:'test'}),'ollama')
 assert.equal(checkPolicy({engine:'ollama',llm:'one'},personal,{model:'one',license:'test'}),'')
 assert.equal(checkPolicy({engine:'ollama',llm:'one'},pro,{model:'one',license:'test'}),'professional')
})
