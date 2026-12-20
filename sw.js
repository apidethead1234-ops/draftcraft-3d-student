'use strict';
// Update only this application's cache; preserve the PWA scope and origin storage.
const RELEASE='2.2.0', SCOPE=self.registration.scope;
const PREFIX='kru-apidet-draftcraft:'+SCOPE+':', CACHE=PREFIX+RELEASE;
const ASSETS=['index.html','manifest.webmanifest','icon-192.png','icon-512.png'];
const canonical=name=>new URL(name,SCOPE).href;
const INDEX=canonical('index.html');
self.addEventListener('install',event=>event.waitUntil((async()=>{
  try {
    const responses=await Promise.all(ASSETS.map(async name=>{
      const url=new URL(name,SCOPE);url.searchParams.set('dc-release',RELEASE);
      const res=await fetch(url.href,{cache:'no-store',credentials:'same-origin'});
      if(!res.ok)throw new Error('Incomplete release: '+name);
      if(name==='index.html'&&!(await res.clone().text()).includes('<meta name="draftcraft-release" content="'+RELEASE+'">'))throw new Error('Release not ready yet');
      return [canonical(name),res];
    }));
    const cache=await caches.open(CACHE);
    await Promise.all(responses.map(([url,res])=>cache.put(url,res)));
    await self.skipWaiting();
  }catch(err){
    // A CDN may briefly serve mismatched release files. Keep the last working version.
    await caches.delete(CACHE);throw err;
  }
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await self.clients.claim();
  for(const name of await caches.keys())if(name.startsWith(PREFIX)&&name!==CACHE)await caches.delete(name);
})()));
self.addEventListener('message',event=>{
  if(event.data&&event.data.type==='GET_RELEASE'&&event.ports[0])event.ports[0].postMessage({release:RELEASE});
});
self.addEventListener('fetch',event=>{
  const req=event.request, url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin||!url.href.startsWith(SCOPE))return;
  const cacheRead=async name=>(await caches.open(CACHE)).match(canonical(name));
  // The installed release serves a coherent HTML and asset set, including the original link
  // and the manifest's historical start_url. A later worker installs atomically.
  if(req.mode==='navigate'&&(url.pathname===new URL(SCOPE).pathname||url.pathname===new URL(INDEX).pathname)){
    event.respondWith((async()=>await cacheRead('index.html')||await fetch(INDEX,{cache:'no-store'}))());return;
  }
  const name=ASSETS.find(n=>new URL(canonical(n)).pathname===url.pathname);
  if(name)event.respondWith((async()=>await cacheRead(name)||await fetch(req,{cache:'no-store'}))());
});
