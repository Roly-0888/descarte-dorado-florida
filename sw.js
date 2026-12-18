const CACHE='descarte-dorado-v22';
const CORE=['./','./index.html','./app.js','./manifest.json','./www/history-data.csv.gz','./www/icon.svg','./www/descarte-dorado-icon-512.png','./www/descarte-dorado-plantilla-pronostico.png'];
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE)));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('descarte-dorado-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request;
 const url=new URL(req.url);
 const fresh=req.mode==='navigate'||url.pathname.endsWith('/app.js')||url.pathname.endsWith('/index.html');
 if(fresh){
  e.respondWith(fetch(req).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));return res;}).catch(()=>caches.match(req,{ignoreSearch:true})));
 }else{
  e.respondWith(caches.match(req).then(r=>r||fetch(req)));
 }
});