import {Resvg} from '@resvg/resvg-js';
import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';
import {readdirSync, mkdirSync, copyFileSync, writeFileSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
const ortDir = 'node_modules/onnxruntime-web/dist';
const runtime = () => ({
  name:'local-ort-and-offline',
  configureServer(server){
    server.middlewares.use('/LICENSE.txt',(_req,res)=>{res.setHeader('Content-Type','text/plain; charset=utf-8');res.end(readFileSync('LICENSE'));});
    server.middlewares.use('/ort/',(req,res,next)=>{
      const name=req.url.slice(1).split('?')[0];
      if(!/^ort-wasm-simd-threaded(?:\.jsep)?\.(?:wasm|mjs)$/.test(name))return next();
      res.setHeader('Content-Type',name.endsWith('.wasm')?'application/wasm':'text/javascript');
      res.end(readFileSync(join(ortDir,name)));
    });
  },
  closeBundle(){
    const out='dist';
    copyFileSync('LICENSE',join(out,'LICENSE.txt'));
    mkdirSync(join(out,'ort'),{recursive:true});
    for(const f of readdirSync(ortDir).filter(f=>/^ort-wasm-simd-threaded(?:\.jsep)?\.(?:wasm|mjs)$/.test(f)))copyFileSync(join(ortDir,f),join(out,'ort',f));
    for(const width of [192,512])writeFileSync(join(out,'icon'+width+'.png'),new Resvg(readFileSync('public/favicon.svg'),{fitTo:{mode:'width',value:width}}).render().asPng());
    const files=readdirSync(out,{recursive:true,withFileTypes:true}).filter(x=>x.isFile()&&x.name!=='sw.js').map(x=>join(x.parentPath||x.path,x.name).replace(/^dist\//,'')).sort();
    const version=createHash('sha256');for(const file of files)version.update(readFileSync(join(out,file)));
    const cache='subctrl-shell-'+version.digest('hex').slice(0,12);
    writeFileSync(join(out,'sw.js'),`const CACHE=${JSON.stringify(cache)},FILES=${JSON.stringify(files.map(f=>'./'+f))};
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./',...FILES])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('subctrl-shell-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||!e.request.url.startsWith(self.registration.scope))return;e.respondWith(caches.open(CACHE).then(async c=>{if(e.request.mode==='navigate'){try{return await fetch(e.request)}catch{return await c.match('./index.html')}}return (await c.match(e.request))||fetch(e.request)}))});`);
  }
});
export default defineConfig({base:'./',define:{__SUBCTRL_SOURCE_URL__:JSON.stringify('https://github.com/maelremrem/ia-srt-translate/tree/'+(process.env.GITHUB_SHA||'main'))},plugins:[react(),runtime()],worker:{format:'es'},build:{target:'es2022'}});
