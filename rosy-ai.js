import {askFitnessAI, promptFor} from "./rosy-ai-client.js";
const escapeAttr = value => String(value ?? "").replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll('"',"&quot;");
export const rosyAIButton = (kind,context) =>
  `<button type="button" data-rosy-ai="${kind}" data-ai-context="${escapeAttr(context)}">${kind==="exercise"?"Spiegazione IA":"Preparazione IA"}</button>`;
export function mountRosyAI(main,page,user){
  if(![1,2,4].includes(page))return;
  const section=document.createElement("section");
  section.className="rosy-ai";
  const heading=document.createElement("h2");heading.textContent="Assistente IA";
  section.append(heading);
  const note=document.createElement("small");
  note.textContent="GPT-6 Luna · Nessun dato dell’archivio viene inviato automaticamente.";
  section.append(note);
  if(!user){section.append(" Accedi online per usare l’assistente.");main.append(section);return;}
  if(page===4){
    const label=document.createElement("label");label.textContent="Codice utente per autorizzazione";
    const field=document.createElement("input");field.readOnly=true;field.value=user.uid;label.append(field);
    const copy=document.createElement("button");copy.type="button";copy.textContent="Copia codice utente";
    copy.onclick=async()=>{try{await navigator.clipboard.writeText(field.value);copy.textContent="Codice copiato";}catch{field.focus();field.select();copy.textContent="Copia il testo selezionato";}};
    section.append(label,copy);
  }
  for(const kind of page===4?["exercise","recipe"]:[page===1?"exercise":"recipe"]){
    const b=document.createElement("button");b.type="button";b.dataset.rosyAi=kind;b.textContent=kind==="exercise"?"Spiegazione esercizio IA":"Preparazione ricetta IA";section.append(b);
  }
  main.insertBefore(section,main.querySelector("h1")?.nextSibling||main.firstChild);
}
export function configureRosyAI(getUser){
  let dialog;
  document.addEventListener("click",event=>{
    const button=event.target.closest("button[data-rosy-ai]");
    if(!button||dialog?.open)return;
    const user=getUser();if(!user){alert("Accedi online per usare l’assistente IA.");return;}
    const kind=button.dataset.rosyAi;
    const exercise=kind==="exercise";
    dialog=document.createElement("dialog");dialog.className="rosy-ai-dialog";
    const title=document.createElement("h2");title.textContent=exercise?"Spiegazione esercizio":"Preparazione ricetta";
    const label=document.createElement("label");label.textContent=exercise?"Nome dell’esercizio":"Ingredienti previsti dal tuo piano";
    const input=document.createElement("textarea");input.rows=3;input.maxLength=1000;input.value=String(button.dataset.aiContext||"").slice(0,1000);input.placeholder=exercise?"Es. Lat machine":"Es. Riso, zucchine, pollo";label.append(input);
    const note=document.createElement("small");note.textContent="Verrà inviato solo il testo mostrato qui. Non inserire nomi personali, misure, documenti o dati sanitari. La richiesta non modifica il tuo piano.";
    const output=document.createElement("p");output.className="rosy-ai-output";output.setAttribute("role","status");output.setAttribute("aria-live","polite");
    const send=document.createElement("button");send.type="button";send.className="primary";send.textContent="Chiedi a GPT-6 Luna";
    const close=document.createElement("button");close.type="button";close.textContent="Chiudi";
    const row=document.createElement("div");row.className="row";row.append(send,close);
    dialog.append(title,label,note,row,output);document.body.append(dialog);
    // Keep this temporary form separate from the archive and its autosave handlers.
    for(const type of ["input","change"])dialog.addEventListener(type,e=>e.stopPropagation());
    let sending=false;
    close.onclick=()=>{if(!sending)dialog.close();};
    dialog.addEventListener("cancel",e=>{if(sending)e.preventDefault();});
    dialog.addEventListener("close",()=>{dialog.remove();dialog=null;},{once:true});
    send.onclick=async()=>{
      if(sending||getUser()?.uid!==user.uid)return;
      if(!navigator.onLine){output.textContent="Sei offline: serve una connessione.";return;}
      try{promptFor(kind,input.value);}catch(e){output.textContent=e.message;return;}
      sending=true;send.disabled=close.disabled=input.disabled=true;output.textContent="Richiesta in corso…";
      const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),60000);
      try{
        const result=await askFitnessAI({kind,context:input.value,user,signal:controller.signal});
        output.textContent=(result.complete?"":"Risposta parziale.\n")+result.text+(result.costNusd===null?"":"\n\nCosto stimato: $ "+(result.costNusd/1e9).toFixed(6));
      }catch(e){output.textContent=e.message+" Nessun nuovo invio automatico.";}
      finally{clearTimeout(timer);sending=false;close.disabled=false;send.hidden=true;}
    };
    dialog.showModal();
  });
}
