const cache='little-things-BUILD_ID'
self.addEventListener('install',e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(['/','/manifest.webmanifest','/icon-180.png','/icon-192.png','/icon-512.png',/*assets*/]))))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('little-things-')&&k!==cache).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{
 const r=e.request,u=new URL(r.url)
 if(r.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return
 if(r.mode==='navigate'){e.respondWith(fetch(r).catch(()=>caches.match('/')));return}
 e.respondWith(caches.match(r).then(hit=>hit||fetch(r).then(res=>{if(res.ok&&u.pathname.startsWith('/assets/')){const copy=res.clone();caches.open(cache).then(c=>c.put(r,copy))};return res})))
})
