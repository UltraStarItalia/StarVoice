# StarVoice — il karaoke di UltraStar Italia

Programma gratuito per cantare le canzoni UltraStar (file .txt + mp3) su **Windows, Mac e Linux**, con la grafica di [UltraStar Italia](https://ultrastar.altervista.org).

## Cosa fa (versione 0.4)
- **Crea canzone**: da un mp3 (o video) a un .txt già a tempo, con voce e base separate e note d'oro; poi si sistema nell'**editor** integrato.
- **Menu principale** a riquadri, spiegazioni a fumetto su ogni pulsante, video **dietro le note** come in UltraStar.
- Cerca le canzoni nelle tue cartelle (anche più cartelle), con copertine, lingua, duetti, video.
- Ricerca per artista o titolo, lettere A–Z, lingue con bandierine, ordinamenti, playlist, canzone a caso.
- Canto con note, testo che si colora, pallina, scia di attesa, giudizi a fine riga, punteggio come UltraStar (9.000 note + 1.000 bonus righe).
- Fino a **4 giocatori**: duello sulla stessa canzone o duetto con voce 1 e voce 2.
- **Microfoni gestiti dal programma**: ogni giocatore sceglie microfono e canale (mixer e interfacce a più canali, microfoni SingStar).
- Riconoscimento della voce preciso con filtro anti-errori, soglia, ritardo del microfono, calibrazione.
- Video della canzone, sfondo o copertina; se il .txt ha `#VOCALS` e `#INSTRUMENTAL`, cursore per abbassare la voce del cantante.
- Velocità rallentata, ripeti riga, indietro 5 s, barra del tempo cliccabile, versione corta (ritornello), modalità solo karaoke, webcam.
- La sincronia trovata con +/− si può **salvare nel file .txt** (viene tenuta una copia .bak).
- **Prima apertura guidata**: cartella, cantanti e microfoni, soglia del silenzio, ritardo misurato con dei bip.
- **Sentirsi in cuffia** con eco, **filtro karaoke** per abbassare la voce, **anteprima** passando sopra le canzoni.
- **Medley** di 5 ritornelli (ritornello trovato da solo se il .txt non lo indica), **record** e **statistiche** per cantante.

## Come si prova sul PC (Windows)
Serve Node.js e Rust (già installati sul PC di Gabriele).
```
npm install
npm run dev
```
Per creare l'installatore: `npm run build` (il file finisce in `src-tauri/target/release/bundle/`).

## Come si costruisce per tutti i sistemi
Su GitHub, scheda **Actions** → **Costruisci StarVoice** → **Run workflow**. Dopo circa 15 minuti trovi i programmi per Windows, Mac e Linux da scaricare.
Per una versione pubblica: crea un tag `v0.1.0` (GitHub Desktop: *History* → tasto destro sul commit → *Create Tag*), poi *Push*. Si crea una bozza di "Release" con tutti i file.

## Com'è fatto
- `ui/` — interfaccia (HTML, CSS, JavaScript), la stessa logica di "Canta" sul sito.
- `src-tauri/src/canzoni.rs` — ricerca e lettura dei .txt.
- `src-tauri/src/intonazione.rs` — riconoscimento della nota (scritto da zero, con prove automatiche).
- `src-tauri/src/microfoni.rs` — apertura di più microfoni/canali e analisi continua.
- `docs/` — analisi di UltraStar Deluxe, progetto e cose da fare.

Il codice è scritto da zero: da UltraStar Deluxe abbiamo preso solo le idee (vedi `docs/ANALISI-USDX.md`).

## Motore di Crea canzone
`motore/crea.py` (Python): Demucs per separare la voce, faster-whisper per le parole con i tempi, YIN per le note, pyphen per le sillabe. StarVoice lo installa da solo con `uv` nella cartella dati del programma (Python 3.11, torch 2.5.1). Prova senza modelli: `python motore/crea.py --ingresso canzone.wav --uscita out --prova-parole parole.json --senza-separazione`.
