const CACHE='descarte-dorado-v43';
self.addEventListener('install',e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','./index.html','./app.js','./native-share.bundle.js','./manifest.json','./history-data.csv.gz','./history-data.csv','./icon.svg','./descarte-dorado-icon-512.png','./descarte-dorado-plantilla-pronostico.png','./file_00000000d15081f5920af22809da0299.png','./file_000000002b9c81f59d2845edb6ea2482.png'])));});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('descarte-dorado-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const req=e.request,url=new URL(req.url);
 const fresh=req.mode==='navigate'||url.pathname.endsWith('/app.js')||url.pathname.endsWith('/native-share.bundle.js')||url.pathname.endsWith('/index.html');
 if(fresh){e.respondWith(fetch(req,{cache:'no-store'}).then(res=>{const copy=res.clone();caches.open(CACHE).then(c=>c.put(req,copy));return res;}).catch(()=>caches.match(req,{ignoreSearch:true})));}
 else e.respondWith(caches.match(req).then(r=>r||fetch(req)));
});
