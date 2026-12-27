# Fitness Rosy

[Apri l’app](https://centrodicontrollo.github.io/FitnessRosy-/) · [Aggiorna](https://centrodicontrollo.github.io/FitnessRosy-/aggiorna.html)

Accedi con email e password. L’utente e l’amministratore condividono un solo archivio. Entrambi possono leggere e modificare piani, misure, storico e foto della testata. I PDF originali restano sul dispositivo che li importa. Usa un browser personale.

- In **Altro** importa un piano, conferma le righe e scegli il nome. **Personalizzazione** permette di scegliere una foto JPG, PNG, WebP o AVIF, regolare il ritaglio o ripristinare l’immagine originale. Il ritaglio compresso è incluso anche nei backup.
- In **Allenamento** scegli il giorno, la settimana e le serie. Usa la modalità prova per non registrare una sessione. In Home, **Continua** apre il primo giorno mancante. Le notifiche di recupero dipendono dalle impostazioni e dalla sospensione del browser.
- In **Alimentazione** crea i menu, consulta quelli salvati e prepara la spesa. In **Progressi** verifica i risultati.
- Attendi **Sincronizzato** prima di cambiare dispositivo. Dopo il primo accesso online puoi continuare offline con i dati già caricati. Non cancellare i dati del browser se hai modifiche in attesa.

## Sviluppo

Con Node 22.12+ esegui `npm ci`, `npm run build` e pubblica il contenuto di dist su gh-pages. Il progetto usa Firebase Auth email/password e Firestore Standard. Gli UID consentiti in cloud.js devono corrispondere a firestore.rules. Le regole vanno applicate nella console Firebase. Le credenziali personali e gli archivi privati non vanno mai inseriti nel repository.

Test logici con `node --test tests/*.test.js`. Per il collaudo con utenti fittizi avvia l’emulatore Firestore su 127.0.0.1:8897 con progetto demo-rosy vuoto e firestore.rules. Avvia `bash tests/demo.sh` e poi `python tests/accounts.py` con Playwright, Chromium e ReportLab. La configurazione simulata è generata in una cartella temporanea.

## Giorni della scheda

Prima dell’attivazione scegli **Importa scheda**. Il lettore riconosce le tabelle compatibili con intestazioni di giornata numerate da 1 a 7 o indicate da A a G. Controlla il riepilogo dei giorni e degli esercizi prima della conferma. Per scansioni e formati diversi usa l’OCR o correggi le righe nella bozza.

Dalla Home puoi scegliere i giorni presenti nella scheda attiva. Da lunedì ogni giornata completata conta una volta per l’obiettivo. Le ripetizioni restano nello storico e nelle statistiche. Continua apre il primo giorno mancante. Se cambi scheda riparte il conteggio per la scheda nuova.


## Assistente IA
Disponibile in Allenamento, Alimentazione e Altro. In Altro, copia il codice utente del singolo account Firebase per l'autorizzazione in ControlRoom (Fitness Rosy). Modello GPT-6 Luna, budget e costi condivisi, autorizzazioni per singola persona. Nessuna modifica all'archivio; invio esplicito del solo testo digitato. Il servizio non prescrive piani alimentari o allenamenti personalizzati.

Fitness Rosy è una PWA autonoma. Il pulsante Cambia account / Esci in alto e Esci in Altro usano la normale disconnessione Firebase, conservando eventuali modifiche non sincronizzate secondo la conferma esistente. Nessun accesso a ControlRoom è richiesto agli utenti di Rosy.

L’aggiornamento viene controllato all’avvio, al ritorno in primo piano e online, e ogni tre minuti mentre l’app è visibile. Il banner richiede una conferma manuale tramite Aggiorna; non attiva la nuova versione durante un allenamento o un’operazione in corso. Il sistema non cancella l’archivio locale o Firebase.

## Durata giornaliera della sessione (19 dicembre 2026)
Il timer Durata oggi conta dalla prima apertura della sessione nel giorno (continua se riaperta nello stesso giorno; riparte da zero se ripresa in un giorno diverso). Serie, carichi, identità della sessione e timer recupero restano invariati. Lo storico somma gli intervalli giornalieri fino all’ultima serie o conclusione; per sedute su più giorni è indicato un valore approssimativo, soprattutto per le sedute precedenti alla modifica. Le notifiche di recupero non cambiano.

## Correzione delle serie registrate (19 dicembre 2026)
Durante una sessione, premi la matita accanto al numero di una serie completata: puoi modificare peso e ripetizioni (anche lasciando le ripetizioni non registrate) oppure eliminare solo quella serie dopo conferma. Le altre serie, i carichi, la durata e il recupero di altre serie non cambiano. Se elimini l’ultima serie registrata, il suo recupero viene annullato. Il comando Annulla ultima serie resta invariato. Le sessioni già concluse non sono modificate. Se due dispositivi correggono contemporaneamente la stessa serie in modi incompatibili, si applica la gestione dei conflitti esistente.

## Diario allenamenti (20 dicembre 2026)
In Allenamento → Allenamenti completati, filtra per mese, giorno della scheda e settimana. Il riepilogo mostra sedute, tempo totale, durata media, serie e frequenza. Apri una seduta per il confronto dei carichi massimi con l’ultima seduta comparabile; apri un esercizio per serie, carichi, ripetizioni, record fino a quel giorno e grafico (3, 6 o tutte le sedute). Lo scorrimento è quello della pagina. Modifica abilita le matite sulle serie storiche per correggere kg e ripetizioni senza cambiare il numero di serie; Ripeti crea una nuova sessione; Elimina è un comando compatto con conferma esplicita. Il timer e le notifiche non sono modificati.

### Diario mensile e Progressi (20 dicembre 2026)
- Allenamenti raggruppati per mese: il primo mese si apre automaticamente, gli altri sono richiudibili. Prime 5 sedute visibili, altre 5 alla volta; filtri invariati. Totali comprendono anche le sedute non mostrate.
- Grafico del carico massimo visibile all'apertura dell'esercizio, con asse kg, date, carichi, record e variazione; prima registrazione mostrata senza inventare confronti. Grafici con più punti scorrono orizzontalmente.
- Progressi: frequenza e durata media negli ultimi sei mesi dal mese scelto, confronto con il mese precedente; selettore per esercizio, giorno e occorrenza, tabella ultime serie. Biblioteca IA e check personali conservati. Dati e sincronizzazione invariati.

- Biblioteca esercizi: pulsanti Spiegazione IA sempre a destra, nome a capo anche su schermi stretti.

### 21 dicembre 2026 — Riquadro allenamento compatto
Campanella (verde quando attiva) e matita nell’intestazione, accanto a Cambia account / Esci. Stato permessi e personalizzazione messaggio nel dialogo della matita. Ridotti margini e altezza del pannello giorno/settimana e dei controlli serie, peso e ripetizioni. Timer, dati, notifiche e logica delle serie invariati.

### 21 dicembre 2026 — Memoria del carico per serie
Il peso impostato manualmente in un esercizio diventa proposta delle serie successive. Ogni serie conserva i kg effettivi. Nella seduta seguente, se non si cambia il peso, sono riproposti i carichi registrati per le singole serie; vecchi zeri non espliciti non azzerano il carico positivo durante la seduta. Lo zero inserito volontariamente resta valido. Dati esistenti non riscritti.

### Archivio schede e diete
Data di rilascio PDF distinta dalla data di attivazione, modificabile; vecchi piani conservati. Nel nuovo allenamento, se l'esercizio ha lo stesso nome, si recuperano anche i carichi registrati in un altro giorno (senza confondere esercizi duplicati). Il giorno di origine è indicato.

- Interfaccia allenamento: Note e tecnica e Spiegazione IA affiancate; note aperte a tutta larghezza.

- Saluto in Home senza emoji: nome predefinito Rosy, con Admin per il ruolo di amministratore; Buongiorno/Buonasera secondo l'ora. Il nome personalizzato resta modificabile.


### Compatibilità importazione PDF — 25/12/2026
- Allenamento: riconosciuti schemi di serie composte `2x(5x5)`; ogni blocco corrisponde a una serie registrabile, con obiettivo e recuperi interni nelle note originali. Riconoscimento delle superserie mantenuto anche tra pagine; escluse le date di intestazione dalle note.
- Dieta: supporto a intestazioni aggiornate della tabella, rinvii alle alternative già presenti, spuntini opzionali senza due punti e assenza di terzo spuntino. Le quantità non definite vengono segnalate per verifica; non vengono inventate. Verificare sempre PDF e bozza prima dell'attivazione.
- Test automatici aggiunti per entrambe le variazioni. Backup codice e pubblicazione: `backup-import-pdf-20261225` e `backup-pubblicazione-import-pdf-20261225`.


### Contatore settimane di allenamento — 27/12/2026
- Home e Allenamento: contatore compatto per scheda attiva, giorni distinti completati e allenamenti extra. La settimana si chiude automaticamente al completamento di tutte le giornate previste, indipendentemente dal calendario. Con uno o più giorni completati si può scegliere Chiudi e confermare la chiusura incompleta. Le prove e le sessioni interrotte non contano.
- Storico settimane espandibile; le schede precedenti mantengono lo storico nell’archivio. I cicli precedenti all’aggiornamento vengono ricostruiti dallo storico in ordine cronologico (non è possibile ricostruire chiusure manuali mai registrate). Eventuali eliminazioni di sedute ricalcolano i conteggi. La progressione della scheda e i blocchi di ripetizioni restano separati.
- Sincronizzazione delle chiusure con l'archivio esistente; modifiche incompatibili sulla stessa scheda seguono il controllo conflitti già presente. Backup: `backup-cicli-settimane-20261227` e `backup-live-cicli-settimane-20261227`.

### Carichi per giorno di allenamento — 27/12/2026
- I carichi proposti e il confronto serie per serie seguono la stessa scheda e lo stesso giorno; se manca lo storico della scheda attiva, viene cercato lo stesso esercizio nello stesso giorno nelle schede precedenti. Solo in assenza di uno storico specifico viene suggerito il peso di un altro giorno, segnalato come tale. Le sedute già registrate non vengono modificate.
- Collaudo con dati fittizi: 50 kg Giorno 1 e 40 kg Giorno 3; cambio scheda, serie con pesi differenti, prove escluse e ripetizioni dello stesso esercizio. Backup: `backup-carichi-giorno-20261227` e `backup-live-carichi-giorno-20261227`.
