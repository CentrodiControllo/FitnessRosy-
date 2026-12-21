import { Bell, BellOff, createElement, CircleCheck, X, Pencil } from "lucide";

const key = "rosy-rest-alerts";
let enabled = localStorage.getItem(key) === "on";
let audio,
  failure = false,
  armed = 0;
const supported = () =>
  "Notification" in window && "serviceWorker" in navigator;
const messageKey = "rosy-rest-message";
const phoneTextKey = "rosy-rest-phone-text";
const includeText = () => localStorage.getItem(phoneTextKey) === "on";
const defaultMessage = "Ottimo lavoro! È il momento della prossima serie.";
const message = () => localStorage.getItem(messageKey) || defaultMessage;
let hideTimer;
function dismiss() {
  clearTimeout(hideTimer);
  document.querySelector("#restNotice")?.remove();
}
function showNotice(text, preview = false) {
  dismiss();
  const notice = document.createElement("aside");
  notice.id = "restNotice";
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
  notice.innerHTML = `${createElement(CircleCheck).outerHTML}<div><b>${preview ? "Anteprima" : "Recupero terminato"}</b><p></p></div><button type="button" aria-label="Chiudi avviso">${createElement(X).outerHTML}</button>`;
  notice.querySelector("p").textContent = text;
  notice.querySelector("button").onclick = dismiss;
  const parent = document.querySelector("dialog[open]") || document.body;
  parent.append(notice);
  if (notice.showPopover) {
    notice.popover = "manual";
    notice.showPopover();
  }
  hideTimer = setTimeout(dismiss, 8000);
}
function notificationHint() {
  if (!supported()) return "Avviso in app: questo dispositivo non supporta le notifiche esterne.";
  if (Notification.permission === "denied") return "Avviso in app. Consenti le notifiche nelle impostazioni del sito sul dispositivo.";
  if (failure) return "Notifica esterna non disponibile al momento. L’avviso in app resta utilizzabile.";
  if (Notification.permission === "granted") return "Notifiche consentite. Il sistema può ritardarle a schermo bloccato.";
  return "Avviso in app. Puoi consentire le notifiche esterne con il pulsante qui sotto.";
}
function editMessage() {
  if (document.querySelector("#messageEditor")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "messageEditor";
  dialog.setAttribute("aria-labelledby", "messageTitle");
  dialog.innerHTML = `<form method="dialog"><h2 id="messageTitle">Avviso di fine recupero</h2>
  <small id="restPermissionStatus"></small>
  <button type="button" id="restPermission" hidden>Consenti notifiche</button>
  <label>Messaggio personale<input maxlength="100" autocomplete="off"></label>
  <small>In Fitness Rosy il messaggio rimane visibile per 8 secondi.</small>
  <label class="phoneChoice"><input id="phoneText" type="checkbox">Mostra il messaggio anche nelle notifiche del telefono</label>
  <small>Il testo potrebbe comparire sulla schermata di blocco. Se disattivi questa opzione, la notifica resta generica.</small>
  <button type="button" id="previewRest">Anteprima</button>
  <button type="button" id="resetRest">Testo iniziale</button>
  <div class="row"><button value="cancel">Annulla</button><button class="primary" value="save">Salva messaggio</button></div></form>`;
  const permissionButton = dialog.querySelector("#restPermission");
  function updatePermission() {
    dialog.querySelector("#restPermissionStatus").textContent = (enabled ? "Avviso attivo. " : "Avviso disattivato. ") + notificationHint();
    permissionButton.hidden = !supported() || Notification.permission !== "default";
  }
  permissionButton.onclick = async () => {
    try { await Notification.requestPermission(); failure = false; }
    catch { failure = true; }
    updatePermission(); refresh();
  };
  updatePermission();
  const input = dialog.querySelector("input:not([type=checkbox])");
  input.value = message();
  const phoneText = dialog.querySelector("#phoneText");
  phoneText.checked = includeText();
  const text = () => input.value.trim() || defaultMessage;
  dialog.querySelector("#previewRest").onclick = () => showNotice(text(), true);
  dialog.querySelector("#resetRest").onclick = () => {
    input.value = defaultMessage;
  };
  dialog.onclose = () => {
    if (dialog.returnValue === "save") {
      localStorage.setItem(phoneTextKey, phoneText.checked ? "on" : "off");
      localStorage.setItem(messageKey, text());
    }
    dialog.remove();
    dismiss();
  };
  document.body.append(dialog);
  dialog.showModal();
}
function unlock() {
  if (!enabled) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === "suspended") audio.resume().catch(() => {});
  } catch {
    /* Audio may not be available in embedded browsers. */
  }
}
function chime() {
  if (!audio || audio.state !== "running") return;
  for (const [offset, hz] of [
    [0, 660],
    [0.22, 880],
  ]) {
    const start = audio.currentTime + offset;
    const tone = audio.createOscillator(),
      gain = audio.createGain();
    tone.frequency.value = hz;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
    tone.connect(gain).connect(audio.destination);
    tone.start(start);
    tone.stop(start + 0.3);
  }
}
export function alertControl() {
  const label = enabled ? "Avviso recupero attivo · Disattiva" : "Avviso recupero disattivato · Attiva";
  return `<div class="restAlert"><div class="restActions"><button type="button" id="restAlert" aria-pressed="${enabled}" aria-label="${label}" title="${label}">${createElement(enabled ? Bell : BellOff).outerHTML}</button><button id="restCustomize" type="button" title="Personalizza messaggio e notifiche" aria-label="Personalizza messaggio e notifiche">${createElement(Pencil).outerHTML}</button></div></div>`;
}
function refresh() {
  const panel = document.querySelector(".restAlert");
  if (panel) panel.outerHTML = alertControl();
}
document.addEventListener("click", async (e) => {
  if (e.target.closest("#restCustomize")) {
    editMessage();
    return;
  }
  if (!e.target.closest("#restAlert")) {
    unlock();
    return;
  }
  enabled = !enabled;
  if (!enabled) dismiss();
  failure = false;
  localStorage.setItem(key, enabled ? "on" : "off");
  unlock();
  if (enabled && supported() && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      failure = true;
    }
  }
  refresh();
});
async function alertPhone(end) {
  if (document.visibilityState === "visible") {
    showNotice(message());
    chime();
    navigator.vibrate?.([180, 80, 180]);
  }
  if (!supported() || Notification.permission !== "granted") return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    if (!enabled || armed || Date.now() - end > 60000) return;
    if (!registration?.active) throw Error();
    const personal = includeText();
    await registration.showNotification(
      personal ? "Fitness Rosy · Recupero terminato" : "Fitness Rosy",
      {
        body: personal
          ? message()
          : "Recupero terminato. Puoi iniziare la prossima serie.",
        tag: "rosy-rest",
        renotify: document.visibilityState !== "visible",
        icon: new URL("./weights-192.png", document.baseURI).href,
        timestamp: end,
        silent:
          document.visibilityState === "visible" && audio?.state === "running",
      },
    );
  } catch {
    failure = true;
    refresh();
  }
}
export function checkRest(session) {
  const end = session?.paused == null ? session?.end : 0;
  if (
    (!end || end > Date.now()) &&
    document.querySelector("#restNotice") &&
    !document.querySelector("#messageEditor")
  )
    dismiss();
  if (!end) {
    armed = 0;
    return;
  }
  const remaining = end - Date.now();
  if (remaining > 0) {
    armed = end;
    return;
  }
  if (armed !== end) return;
  armed = 0;
  if (enabled && remaining >= -60000) alertPhone(end);
}
