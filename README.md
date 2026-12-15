# Fitness Rosy

[Apri l’app](https://centrodicontrollo.github.io/FitnessRosy-/) · [Aggiorna](https://centrodicontrollo.github.io/FitnessRosy-/aggiorna.html)

Accedi con email e password. L’utente e l’amministratore condividono un solo archivio. Entrambi possono leggere e modificare piani, misure, storico e foto della testata. I PDF originali restano sul dispositivo che li importa. Usa un browser personale.

- In **Altro** importa un piano, conferma le righe e scegli il nome. **Personalizzazione** permette di scegliere una foto JPG, PNG, WebP o AVIF, regolare il ritaglio o ripristinare l’immagine originale. Il ritaglio compresso è incluso anche nei backup.
- In **Allenamento** scegli il giorno, la settimana e le serie. Usa la modalità prova per non registrare una sessione. In Home, **Continua** apre il primo giorno mancante. Le notifiche di recupero dipendono dalle impostazioni e dalla sospensione del browser.
- In **Alimentazione** crea i menu, consulta quelli salvati e prepara la spesa. In **Progressi** verifica i risultati.
- Attendi **Sincronizzato** prima di cambiare dispositivo. Dopo il primo accesso online puoi continuare offline con i dati già caricati. Non cancellare i dati del browser se hai modifiche in attesa.

## Sviluppo

Con Node 22.12+ esegui `npm ci`, `npm run build` e pubblica il contenuto di dist su gh-pages. Il progetto usa Firebase Auth email/password e Firestore Standard. Gli UID consentiti in cloud.js devono corrispondere a firestore.rules. Le regole vanno applicate nella console Firebase. Le credenziali personali e gli archivi privati non vanno mai inseriti nel repository.

Test logici con `node --test tests/*.test.js`. Per il collaudo con utenti fittizi avvia l’emulatore Firestore su 127.0.0.1:8897 con progetto demo-rosy vuoto e firestore.rules. Avvia `bash tests/demo.sh` e poi `python tests/accounts.py` con Playwright e Chromium. La configurazione simulata è generata in una cartella temporanea.
