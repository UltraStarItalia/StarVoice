# Aggiornamento automatico

Quando StarVoice si apre, guarda su GitHub se è uscita una versione nuova. Se c'è, la scarica in sottofondo e ne
controlla la firma. Quando è pronta, nel menu compare «È pronta la nuova versione… ⬆️ Aggiorna e riavvia».
Con «Più tardi» si continua a usare la versione di prima; la proposta torna al prossimo avvio.

- Su **Windows** l'installazione mostra solo una barra di avanzamento, poi StarVoice si riapre da solo.
- Su **Mac** e **Linux** (AppImage) il programma viene sostituito e riavviato.
- Non parte nella versione del **Microsoft Store**, che si aggiorna dallo Store, e quando provi il programma con `npm run dev`.
- Senza internet non succede niente: riprova al prossimo avvio. Nel log trovi le righe «Aggiornamenti: …».

StarVoice guarda il file `latest.json` dell'**ultima Release pubblicata**: finché la Release è una bozza, nessuno
riceve l'aggiornamento. Quando pubblichi la bozza, chi apre StarVoice la riceve.

## La chiave delle firme (una volta sola)

Gli aggiornamenti sono firmati con una chiave tua: StarVoice installa solo file firmati con quella chiave,
così nessun altro può spacciarsi per un aggiornamento.

1. Crea la cartella `G:\APP Ultrastar\Chiavi` (fuori dalla cartella di StarVoice, così non finisce mai su GitHub).
2. Nel terminale, dalla cartella `G:\APP Ultrastar\StarVoice`:
   ```
   npx tauri signer generate -w "G:\APP Ultrastar\Chiavi\starvoice-aggiornamenti.key"
   ```
   Ti chiede una password: scegline una e segnala nel tuo gestore delle password (puoi anche lasciarla vuota).
   Nascono due file:
   - `starvoice-aggiornamenti.key` → la chiave **privata**: non darla a nessuno e non incollarla in chat;
   - `starvoice-aggiornamenti.key.pub` → la chiave **pubblica**: va in `src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).
3. Su GitHub: repository StarVoice → **Settings → Secrets and variables → Actions → New repository secret**:
   - `TAURI_SIGNING_PRIVATE_KEY`: apri `starvoice-aggiornamenti.key` con il Blocco note, copia tutto e incollalo;
   - `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`: la password del punto 2 (se l'hai lasciata vuota, non serve).
4. Fai una **copia di sicurezza** della chiave privata (chiavetta o gestore delle password).
   Se la perdi, chi ha già StarVoice non potrà più ricevere aggiornamenti automatici e dovrà reinstallarlo a mano.

Da quel momento ogni Release costruita da GitHub contiene anche i file `.sig` e `latest.json`.

## Nota

Chi ha una versione **precedente alla 0.8.0** deve installare a mano la 0.8.0 una volta: da lì in poi gli aggiornamenti arrivano da soli.
