import { build } from "vite";
import {
  readdirSync,
  writeFileSync,
  copyFileSync,
  readFileSync,
} from "node:fs";
await build({ base: "./" });
for (const [path, name] of [
  ["tesseract.js/dist/worker.min.js", "ocr.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "ocr-core.js"],
  [
    "@tesseract.js-data/ita/4.0.0_best_int/ita.traineddata.gz",
    "ita.traineddata.gz",
  ],
])
  copyFileSync("node_modules/" + path, "dist/" + name);
const licenses = [
  "tesseract.js",
  "tesseract.js-core",
  "lucide",
  "pdfjs-dist",
  "idb-keyval",
].map((pkg) => {
  const root = "node_modules/" + pkg + "/";
  return (
    pkg +
    "\n" +
    readFileSync(
      root + readdirSync(root).find((f) => /^licen[cs]e/i.test(f)),
      "utf8",
    )
  );
});
writeFileSync(
  "dist/licenses.txt",
  "Italian language data from @tesseract.js-data/ita (MIT), Tesseract tessdata (Apache 2.0)\n" +
    licenses.join("\n"),
);
const assets = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile())
  .map((x) => x.parentPath.replace(/^dist/, ".") + "/" + x.name);
writeFileSync(
  "dist/sw.js",
  `const key='rosy-${Date.now()}'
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
self.oninstall=e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./',...${JSON.stringify(assets)}].map(path=>new Request(new URL(path,self.registration.scope),{cache:"reload"})))))
self.onactivate=e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('rosy-')&&k!==key).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))
self.onfetch=e=>{if(e.request.url.startsWith(self.registration.scope))e.respondWith(caches.open(key).then(async c=>await c.match(e.request,{ignoreVary:true})||fetch(e.request)))}
`,
);
