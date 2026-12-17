import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  indexedDBLocalPersistence,
  browserLocalPersistence,
  browserSessionPersistence,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
} from "firebase/auth";
import {
  doc,
  getFirestore,
  onSnapshot,
  runTransaction,
} from "firebase/firestore";
import { get, set, update } from "./archive.js";
const owner = "9RufQ5FxofYf2CWvrD6ZElKdFbf2";
const administrator = "qJaf9icrnfSF2wbpJsXzB6zz1LR2";
export async function connect(config) {
  const main = document.querySelector("main");
  function waitForStep(message, delayed) {
    main.innerHTML =
      '<section><p></p><button hidden>Riprova</button></section>';
    const label = main.querySelector("p");
    const [retry] = main.querySelectorAll("button");
    label.textContent = message;
    retry.onclick = () => location.reload();

    function offerRetry() {
      label.textContent = delayed;
      retry.hidden = false;
    }
    const timer = setTimeout(offerRetry, 12000);
    return (failed = false) => {
      clearTimeout(timer);
      if (failed) offerRetry();
    };
  }
  const done = waitForStep("Verifica account…",
    "Verifica dell’account in attesa. Controlla la connessione e riprova.");
  let app, auth;
  try {
    app = initializeApp(config);
    // Email and password only. Keep the existing persistence order.
    auth = initializeAuth(app, {
      persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
    });
    await auth.authStateReady();
    done();
  } catch {
    done(true);
    return new Promise(() => {});
  }
  if (!auth.currentUser) {
    document.querySelector("main").innerHTML =
      `<section id="signIn"><h1>Accesso personale</h1><p>Accedi al tuo spazio di allenamento.</p>
       <form><label>Email<input type=email autocomplete=username required></label>
       <label>Password<input type=password autocomplete=current-password required></label>
       <button class="primary">Accedi</button><button type=button>Recupera password</button></form>
       <small>Archivio privato condiviso con l’amministratore.</small></section>`;
    const form = document.querySelector("form");
    form.onsubmit = async (e) => {
      e.preventDefault();
      try {
        await signInWithEmailAndPassword(auth, form[0].value, form[1].value);
        location.reload();
      } catch (error) {
        alert(
          [
            "auth/configuration-not-found",
            "auth/operation-not-allowed",
          ].includes(error.code)
            ? "Accesso email non ancora abilitato su Firebase."
            : "Accesso non riuscito. Controlla email, password e connessione.",
        );
      }
    };
    form[3].onclick = async () => {
      try {
        await sendPasswordResetEmail(auth, form[0].value);
        alert("Controlla la posta");
      } catch {
        alert("Verifica email e connessione");
      }
    };
    return new Promise(() => {});
  }
  const uid = auth.currentUser.uid;
  const exit = async () => {
    await signOut(auth);
    location.reload();
  };
  if (![owner, administrator].includes(uid)) {
    main.innerHTML = "<section>Account non autorizzato. <button>Esci</button></section>";
    main.querySelector("button").onclick = exit;
    return new Promise(() => {});
  }
  auth.onAuthStateChanged((user) => {
    if (user?.uid !== uid) location.reload();
  });
  const loaded = waitForStep("Account verificato · apertura dei dati…",
    "Apertura dei dati in attesa. Controlla la connessione e riprova.");
  try {
    const sync = await startSync(getFirestore(app), uid, exit, () => auth.currentUser);
    loaded();
    return sync;
  } catch (error) {
    main.innerHTML =
      "<section><p></p><button>Riprova</button><button>Esci</button></section>";
    main.querySelector("p").textContent =
      error.code === "permission-denied"
        ? "Account non autorizzato. Verifica utente e regole Firestore."
        : "Archivio non raggiungibile. Controlla la rete e ricarica la pagina.";
    main.querySelector("button").onclick = () => location.reload();
    main.querySelector("button:last-child").onclick = exit;
    loaded();
    return new Promise(() => {});
  }
}

import { getDocFromServer } from "firebase/firestore";
async function encode(data) {
  const json = JSON.stringify(shared(data));
  if (!globalThis.CompressionStream) return json;
  const bytes = new Uint8Array(
    await new Response(
      new Blob([json]).stream().pipeThrough(new CompressionStream("gzip")),
    ).arrayBuffer(),
  );
  let binary = "";
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return "gz:" + btoa(binary);
}
async function decode(body) {
  if (body.startsWith("gz:")) {
    const bytes = Uint8Array.from(atob(body.slice(3)), (c) => c.charCodeAt(0));
    body = await new Response(
      new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")),
    ).text();
  }
  return shared(validated(JSON.parse(body)));
}

import {
  fresh,
  shared,
  localize,
  equal,
  reconcile,
  Ambiguous,
} from "./reconciliation.js";

const token = () => crypto.randomUUID();
function validated(data) {
  if (
    !data ||
    !Array.isArray(data.plans) ||
    data.plans.length !== 2 ||
    !data.plans.every(Array.isArray) ||
    !["history", "checks", "menu"].every((k) => Array.isArray(data[k]))
  )
    throw Error("Archivio non valido");
  return data;
}
function queueChange(r, data) {
  const previous = shared(r.data);
  const result = { ...r, data };
  if (equal(previous, shared(data))) return result; // Local PDF change only.
  if (!r.pending) result.base = previous;
  result.pending = token();
  return result;
}
function accept(r, server, incoming) {
  if (!server || server.rev <= r.rev || server.rev < (r.conflict || 0))
    return r; // late listener or transaction echo
  const clean = { rev: server.rev, data: localize(incoming, r.data) };
  if (r.alternatives) clean.alternatives = r.alternatives;
  if (!r.pending || r.pending === server.id || equal(shared(r.data), incoming))
    return clean;
  if (r.sent === server.id) {
    // A newer keystroke was saved while this write was on the wire.
    return { ...clean, data: r.data, base: incoming, pending: r.pending };
  }
  try {
    const merged = reconcile(r.base, shared(r.data), incoming);
    return queueChange(clean, localize(merged, r.data));
  } catch (e) {
    if (!(e instanceof Ambiguous)) throw e;
    return { ...r, conflict: server.rev };
  }
}

export async function startSync(db, uid, exit, readCurrentUser = () => null) {
  const key = "rosy-user-" + uid,
    ref = doc(db, "users", owner);
  // Preserve a device-local copy before upgrading the old record format.
  const existing = await get(key);
  if (existing?.data && !existing.schema)
    await update(key + "-before-sync-v2", (old) => old ?? existing);
  let record = existing;
  if (!record) {
    const first = (await getDocFromServer(ref)).data();
    const initial = first
      ? { rev: first.rev, data: await decode(first.body) }
      : { rev: 0 };
    if (initial.data)
      await update(key + "-before-sync-v2", (old) => old ?? initial);
    await update(key, (old) => (record = old ?? { ...initial, schema: 2 }));
  }
  let closed = false,
    sending = false,
    again = false,
    confirmed = false,
    queue = Promise.resolve();
  let subscription,
    delivery,
    timer,
    unlisten,
    retry,
    problem = "",
    saving = 0;
  let shown = structuredClone(record.data || fresh());
  let notified = false,
    storageFailure = false;
  const bus =
    typeof BroadcastChannel === "function"
      ? new BroadcastChannel(key + "-sync")
      : null;
  const blocked = () => !!(record.conflict || record.alternatives?.length);
  function status() {
    const value = storageFailure
      ? "Salvataggio locale non riuscito · esporta backup"
      : blocked()
        ? "Conflitto · apri Altro"
        : !navigator.onLine
          ? record.pending
            ? "Offline · in attesa"
            : "Offline"
          : problem ||
            (record.pending
              ? "In attesa"
              : confirmed
                ? "Sincronizzato · PDF locali"
                : "Connessione…");
    const node = document.querySelector("#status");
    const label = (uid === administrator ? "Admin · " : "") + value;
    if (node.textContent !== label) node.textContent = label;
  }
  function deliver() {
    clearTimeout(delivery);
    if (closed || storageFailure || !subscription) return;
    const data = record.data || fresh();
    const changed = !equal(shown, data);
    if (!changed && notified === blocked()) return;
    if (saving || !subscription(structuredClone(data), changed)) {
      delivery = setTimeout(deliver, 450);
      return;
    }
    shown = structuredClone(data);
    notified = blocked();
  }
  function notify() {
    status();
    clearTimeout(delivery);
    delivery = setTimeout(deliver, 0);
  }
  function serial(fn) {
    const work = queue.then(fn);
    queue = work.catch(() => {});
    return work;
  }
  // Read, merge and persist in a single IndexedDB transaction across tabs.
  function mutate(fn) {
    return serial(async () => {
      let next,
        changed = false;
      await update(key, (old) => {
        if (!old) throw Error("Archivio locale assente");
        next = fn(old);
        changed = next !== old;
        if (changed) next.schema = 2;
        return next;
      });
      record = next;
      if (changed && !closed) bus?.postMessage("refresh");
      notify();
    });
  }
  function refresh() {
    return serial(async () => {
      const latest = await get(key);
      if (latest) record = latest;
      notify();
    });
  }
  function schedule(delay = 400) {
    clearTimeout(timer);
    if (!closed && navigator.onLine) timer = setTimeout(flush, delay);
  }
  function failed(e) {
    problem =
      e.code === "permission-denied"
        ? "Accesso negato · copia locale"
        : "Errore · modifiche locali in attesa";
    status();
  }
  async function receive(server) {
    if (closed) return;
    if (!server) {
      if (record.rev > 0) {
        problem = "Archivio remoto assente · copia locale";
        status();
        return;
      }
    } else {
      if (!Number.isSafeInteger(server.rev) || server.rev < 1)
        throw Error("Revisione non valida");
      if (server.rev > record.rev) {
        const incoming = await decode(server.body);
        await mutate((r) => accept(r, server, incoming));
      } else if (server.rev < record.rev) return;
    }
    confirmed = true;
    problem = "";
    notify();
    if (record.pending && !blocked()) schedule();
  }
  async function send() {
    await refresh();
    if (closed || !record.pending || record.alternatives || !navigator.onLine)
      return;
    if (record.conflict) {
      // Recheck after a user corrects a previously incompatible edit.
      await receive((await getDocFromServer(ref)).data());
      return;
    }
    const { rev, pending: id, data } = record;
    const body = await encode(data);
    if (new TextEncoder().encode(body).length >= 700000) {
      problem = "Spazio esaurito · esporta il backup";
      status();
      return;
    }
    await mutate((r) =>
      r.pending === id && r.sent !== id ? { ...r, sent: id } : r,
    );
    if (closed || record.pending !== id || record.rev !== rev || blocked())
      return;
    const write = { rev: rev + 1, id, body };
    // Firestore may run this callback repeatedly. No side effects before commit.
    const result = await runTransaction(db, async (tx) => {
      const current = (await tx.get(ref)).data();
      if (current?.id === id || (current?.rev ?? 0) !== rev) return current;
      tx.set(ref, write);
      return write;
    });
    if ((result?.rev ?? 0) < rev) {
      problem = "Revisione remota precedente · copia locale";
      status();
      return;
    }
    await receive(result);
  }
  async function flush() {
    if (closed || !navigator.onLine) return;
    if (sending) {
      again = true;
      return;
    }
    sending = true;
    try {
      if (navigator.locks) await navigator.locks.request(key + "-writer", send);
      else await send();
    } catch (e) {
      failed(e);
    } finally {
      sending = false;
      if (again) {
        again = false;
        schedule();
      }
    }
  }
  function listen() {
    if (closed || unlisten) return;
    unlisten = onSnapshot(
      ref,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        receive(snap.data()).catch(failed);
      },
      (e) => {
        unlisten = null;
        failed(e);
        clearTimeout(retry);
        retry = setTimeout(listen, 30000);
      },
    );
  }
  function resume() {
    if (closed) return;
    listen();
    refresh()
      .then(() => {
        if (record.pending && !blocked()) schedule(0);
      })
      .catch(failed);
  }
  if (bus)
    bus.onmessage = () => {
      // Don't bypass the debounce for each keystroke from another tab.
      refresh()
        .then(() => {
          if (record.pending && !blocked() && !sending) schedule();
        })
        .catch(failed);
    };
  window.addEventListener("online", resume);
  window.addEventListener("offline", () => {
    confirmed = false;
    status();
  });
  window.addEventListener("pageshow", resume);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resume();
    else if (record.pending) schedule(0);
  });
  const poll = setInterval(resume, 15000);
  status();
  listen();
  if (record.pending) schedule();
  return {
    key,
    admin: uid === administrator,
    aiUser: () => {
      const user = readCurrentUser();
      return user?.uid === uid ? user : null;
    },
    initial: structuredClone(shown),
    async fits(data) {
      return new TextEncoder().encode(await encode(data)).length < 700000;
    },
    subscribe(fn) {
      subscription = fn;
      notify();
    },
    get empty() {
      return record.rev === 0 && !record.pending;
    },
    get conflict() {
      return blocked();
    },
    get alternatives() {
      return record.alternatives || [];
    },
    async keepLocalBranch() {
      // Resolve only the competing browser copies. Firestore still needs a
      // normal transaction against the original ancestor before any upload.
      const before = record;
      await set(key + "-resolution-" + token(), before);
      await mutate((r) => {
        if (
          r.rev !== before.rev ||
          r.pending !== before.pending ||
          !equal(r.alternatives, before.alternatives)
        )
          throw Error("Dati cambiati, riprova.");
        const { alternatives, ...rest } = r;
        return rest;
      });
      schedule(0);
    },
    async reloadServer() {
      const server = (await getDocFromServer(ref)).data();
      if (!server) throw Error("Copia remota assente");
      const incoming = await decode(server.body);
      const before = record;
      await set(key + "-precedente", before.data);
      await set(key + "-resolution-" + token(), before);
      await mutate((r) => {
        if (
          r.rev !== before.rev ||
          r.pending !== before.pending ||
          server.rev < r.rev ||
          !equal(r.alternatives, before.alternatives) ||
          !equal(r.data, before.data)
        )
          throw Error("Dati cambiati, riprova.");
        return { rev: server.rev, data: localize(incoming, r.data) };
      });
      closed = true;
      location.reload();
    },
    async save(data) {
      if (closed) return;
      const snapshot = structuredClone(data);
      if (!storageFailure && equal(snapshot, shown)) return;
      const base = shown;
      shown = snapshot;
      saving++;
      try {
        await mutate((r) => {
          if (equal(r.data, base) || (!r.data && equal(base, fresh())))
            return queueChange(r, snapshot);
          let merged;
          try {
            merged = reconcile(shared(base), shared(snapshot), shared(r.data));
          } catch (e) {
            if (!(e instanceof Ambiguous)) throw e;
            // A second tab made a genuinely incompatible edit. Retain both.
            return {
              ...queueChange(r, snapshot),
              alternatives: [...(r.alternatives || []), r.data],
            };
          }
          return queueChange(r, localize(merged, snapshot, r.data));
        });
        storageFailure = false;
        status();
        if (record.pending && !record.alternatives) schedule();
      } catch (e) {
        if (shown === snapshot) shown = base;
        storageFailure = true;
        status();
        throw e;
      } finally {
        saving--;
      }
    },
    async logout() {
      await queue;
      if (
        record.pending &&
        !confirm(
          "Modifiche non sincronizzate. Resteranno sul dispositivo fino al prossimo accesso con questo account. Uscire?",
        )
      )
        throw Error("Uscita annullata");
      closed = true;
      unlisten?.();
      bus?.close();
      clearInterval(poll);
      await exit();
    },
  };
}

