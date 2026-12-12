/* Staff Profile service worker: app shell + Quran audio cached on the device so everything works offline. */
const V='sp-20261212c';
const SHELL=['./','./index.html','./manifest.webmanifest','./sync-auth.js','./firebase-app-compat.js','./firebase-auth-compat.js','./firebase-firestore-compat.js'];
const AUD=['001','009-001','017-001','019-001','020-001','034-001','035-001','036','047','048','055','056','067','087','089','092'].map(n=>'quran/'+n+'.mp3');

self.addEventListener('install',()=>{
  self.skipWaiting();
  self.__precache=(async()=>{
    const c=await caches.open(V);
    await Promise.all(SHELL.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})));
    await Promise.all(AUD.map(u=>c.add(new Request(u,{cache:'reload'})).catch(()=>{})));
  })();
});
self.addEventListener('activate',e=>{
  e.waitUntil((async()=>{
    for(const k of await caches.keys())if(k!==V)await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',e=>{
  const req=e.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url);
  if(url.origin!==self.location.origin)return;           /* external hosts (fallback audio, firebase, youtube) go straight to the network */
  if(/\.mp3$/i.test(url.pathname)){                       /* audio: cache first, so it plays with no network */
    e.respondWith((async()=>{
      const c=await caches.open(V);
      const hit=await c.match(req,{ignoreSearch:true});
      if(hit)return hit;
      try{const r=await fetch(req);if(r&&r.ok)c.put(req,r.clone());return r}catch(err){return new Response('',{status:504,statusText:'offline'})}
    })());
    return;
  }
  e.respondWith((async()=>{                                /* page + scripts: network first (cache:'no-store' so the browser HTTP cache never wins), cache only as an offline fallback */
    try{
      const r=await fetch(req.mode==='navigate'?new Request(req.url,{cache:'no-store'}):new Request(req,{cache:'no-store'}));
      if(r&&r.ok&&(r.type==='basic'||r.type==='default')){const c=await caches.open(V);c.put(req,r.clone())}
      return r;
    }catch(err){
      const c=await caches.open(V);
      const hit=(await c.match(req,{ignoreSearch:true}))||(await c.match('./index.html'));
      if(hit)return hit;
      return new Response('',{status:504,statusText:'offline'});
    }
  })());
});
