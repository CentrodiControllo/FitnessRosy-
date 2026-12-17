const key='rosy-1797525230982'
self.onnotificationclick=e=>{
  if(e.notification.tag!=="rosy-rest")return;
  e.notification.close();
  e.waitUntil((async()=>{
    const tabs=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const app=tabs.find(tab=>tab.url.startsWith(self.registration.scope));
    if(app)return app.focus();
    return self.clients.openWindow(self.registration.scope);
  })());
}
self.onmessage=e=>{if(e.data==="activate-rosy")e.waitUntil(self.skipWaiting())}
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./',...["./192.png","./512.png","./aggiorna.html","./app.webmanifest","./index.html","./ita.traineddata.gz","./licenses.txt","./ocr-core.js","./ocr.js","./weights-180.png","./weights-192.png","./weights-48.png","./weights-512.png","./weights-maskable.png","./assets/archive-jg5SFbgd.js","./assets/cloud-B6bO1iVw.js","./assets/fit-0-ZmXz0YSE.webp","./assets/fit-1-CBjawlsg.webp","./assets/fit-2-DnvM9pN7.webp","./assets/fit-3-fze0C5GG.webp","./assets/index-CGJhmVNg.js","./assets/index-CJNPHJX7.js","./assets/index-CrvYOFQ8.css","./assets/pdf-B75MOh95.js","./assets/pdf.worker.min-iDqQPrd3.mjs"]].map(path=>new Request(new URL(path,self.registration.scope),{cache:"reload"})))))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rosy-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{if(e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(async c=>await c.match(e.request,{ignoreVary:true})||fetch(e.request)))}
