// Service worker updates are explicit: checking never reloads or changes data.
export async function watchRosyUpdates({
  nav=globalThis.navigator, doc=globalThis.document, win=globalThis.window,
  now=Date.now, schedule=(fn,ms)=>setInterval(fn,ms),
  cancel=id=>clearInterval(id), offer,
}={}){
  const sw=nav?.serviceWorker;
  if(!sw)return;
  const reg=await sw.register("./sw.js",{updateViaCache:"none"});
  let lastCheck=-Infinity, checking=false, controller=sw.controller;
  const observed=new WeakSet();
  function showWaiting(){
    if(reg.waiting && (sw.controller || reg.active))offer();
  }
  function watchInstalling(){
    const worker=reg.installing;
    if(worker&&!observed.has(worker)){
      observed.add(worker);
      worker.addEventListener("statechange",()=>{
        showWaiting();
        // Some browsers expose waiting only after the statechange callback.
        if(worker.state==="installed"&&(sw.controller||reg.active))offer();
      });
    }
    showWaiting();
  }
  async function check(force=false){
    if(doc.visibilityState==="hidden"||nav.onLine===false)return;
    watchInstalling();
    if(reg.waiting||checking||(!force&&now()-lastCheck<15000))return;
    checking=true;lastCheck=now();
    try{await reg.update();}
    catch{/* Offline or temporary failure: try again on resume/reconnect. */}
    finally{checking=false;watchInstalling();}
  }
  const visible=()=>{if(doc.visibilityState!=="hidden")void check();};
  const online=()=>void check(true);
  const controlled=()=>{
    if(controller&&sw.controller&&controller!==sw.controller)offer();
    controller=sw.controller;
    showWaiting();
  };
  reg.addEventListener("updatefound",watchInstalling);
  sw.addEventListener("controllerchange",controlled);
  doc.addEventListener("visibilitychange",visible);
  for(const name of ["focus","pageshow"])win.addEventListener(name,visible);
  win.addEventListener("online",online);
  const timer=schedule(visible,3*60*1000);
  watchInstalling();
  await check(true);
  return ()=>{
    cancel(timer);
    reg.removeEventListener("updatefound",watchInstalling);
    sw.removeEventListener("controllerchange",controlled);
    doc.removeEventListener("visibilitychange",visible);
    for(const name of ["focus","pageshow"])win.removeEventListener(name,visible);
    win.removeEventListener("online",online);
  };
}
export function offerRosyUpdate(beforeUpdate=()=>true){
  if(document.querySelector("#upgrade"))return;
  const link=document.createElement("a");
  link.id="upgrade";
  link.href="./aggiorna.html";
  link.setAttribute("role","button");
  link.textContent="Nuova versione disponibile – Aggiorna";
  link.addEventListener("click",event=>{
    if(!beforeUpdate())event.preventDefault();
  });
  document.querySelector("header")?.after(link);
}
