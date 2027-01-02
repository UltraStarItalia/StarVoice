# StarVoice — il karaoke di UltraStar Italia

Programma gratuito per cantare le canzoni UltraStar (file .txt + mp3) su **Windows, Mac e Linux**, fatto dalla community di [UltraStar Italia](https://ultrastar.altervista.org).

**Versione attuale: 0.8.29** — tutte le novità sono in [`docs/CHANGELOG.md`](docs/CHANGELOG.md).

## Cosa fa

**Cantare**
- Note che scorrono, testo che si colora, pallina, giudizi a ogni riga, combo e punteggio come in UltraStar (risultati su 8 livelli, da «Prova microfono» a «StarVoice!»). Il punteggio sta sopra il testo, dove guardano gli occhi.
- Tutti i tipi di nota di UltraStar: normali, d'oro, libere e rap (più scure, senza punti). Supporto a `#START`, `#END`, `#GAP`, duetti `P1`/`P2`.
- Se il testo parte subito, un conto alla rovescia lascia il tempo di leggere la prima riga.
- Fino a **4 giocatori**: sfida sulla stessa canzone o duetto con voce 1 e voce 2. Ognuno ha la sua difficoltà.
- **Microfoni furbi**: il ritardo si misura da solo mentre canti, la musica delle casse viene ignorata, i microfoni nuovi vanno da soli ai giocatori.
- **Microfoni gestiti dal programma**: mixer e interfacce a più canali, microfoni per PlayStation e il **telefono come microfono**, senza app, inquadrando un codice QR.
- Video della canzone dietro le note, anche **in diretta da YouTube** (riga `#VIDEOURL`) senza scaricarlo. Se manca l'mp3 la musica può arrivare dal video YouTube.
- **Riascolta l'esibizione** (da attivare nelle opzioni): a fine canzone ti senti sopra la musica e salvi il file.
- Pausa con la barra spaziatrice o con un clic sullo schermo.
- Velocità rallentata, ripeti riga, versione corta (ritornello), solo karaoke, webcam, sentirsi in cuffia con eco.
- Volumi separati di musica e voce del cantante, per le canzoni con voce e base separate.

**Divertirsi in compagnia**
- **Party** con sfide a turni, squadre ed eliminazione; **Medley** a scelta (quante canzoni, lingue, generi, anni); **Jukebox** per le feste.
- **Coda con «chi canta»** e **telefono come telecomando**.
- **Gioca sulla TV senza cavi**: il browser della TV (per esempio LG) apre StarVoice dalla rete di casa.
- **Profili** per ogni persona della famiglia, con avatar, PIN facoltativo, record e progressi separati.
- **Copia dei tuoi dati** in un file, per passare a un PC nuovo senza perdere profili, record, trofei e playlist.
- Trofei, record e statistiche per ogni cantante.

**Imparare e migliorare**
- **Impara a cantare**: 29 lezioni in 7 livelli con il microfono che corregge in tempo reale, test della voce e riscaldamento.
- **La tua voce**: estensione su una tastiera, progressi settimana per settimana e canzoni della libreria adatte alla tua voce.

**Le tue canzoni**
- Programma in **italiano, inglese, francese, spagnolo, tedesco ed esperanto**.
- Libreria con copertine, ricerca (anche senza accenti), lettere A–Z, lingue con bandierine, filtri per genere, edizione e decennio, preferiti, playlist; le canzoni nuove compaiono da sole e quelle spostate si ricollegano a record e playlist.
- **Crea canzone**: da un mp3 (o un video) a un .txt già a tempo, con voce e base separate e note d'oro: ogni sillaba messa sulla voce, note trovate con l'intelligenza artificiale (intonazione controllata da due modelli, note pulite e portate nella tonalità), duetti e canzoni in due lingue, **23 lingue** della voce (anche giapponese, coreano, cinese, russo e greco). Il testo si cerca online (consigliato) o si ricava dalla voce; anche l'anno e la copertina si trovano online con un clic. Mentre lavora puoi mettere **in coda** altre canzoni, che partono da sole una dopo l'altra; quelle finite restano nell'elenco **Canzoni create**, da riaprire nell'editor quando hai tempo. Con una scheda video NVIDIA tutti i passi usano la scheda (a video vedi per ogni passo se lavora la scheda video o il processore). Poi si sistema nell'**editor** integrato, che alla fine riporta a Crea canzone.
- **Controlla le canzoni**: trova e corregge gli errori dei file .txt.

**Per tutti**
- In italiano, inglese, francese, spagnolo e tedesco.
- Modalità TV a schermo intero, joypad, tastiera.
- **Guida completa** dentro il programma (tasto F1): tutte le funzioni spiegate in 16 capitoli, con ricerca e stampa in PDF.
- Pagina **Assistenza** con il registro (log) da mandare sul forum se qualcosa non va.
- Si aggiorna da solo e, prima di aggiornare, mostra le novità.

## Scaricare il programma
Le versioni pronte da installare si trovano nella pagina **Releases** di questo progetto (Windows `.msi`/`.exe`, Mac `.dmg`, Linux `.AppImage`/`.deb`).

I programmi per ora non sono firmati con un certificato: Windows al primo avvio mostra «Windows ha protetto il PC»: premi *Ulteriori informazioni* e poi *Esegui comunque*. Sul Mac, la prima volta il sistema blocca StarVoice: apri *Impostazioni di Sistema › Privacy e sicurezza* e, in fondo, premi *Apri comunque*.

Dalla versione 0.8.0 StarVoice si **aggiorna da solo**: all'avvio scarica la versione nuova e propone «Aggiorna e riavvia» (dettagli in [`docs/AGGIORNAMENTI.md`](docs/AGGIORNAMENTI.md)).

Per aiuto, domande e canzoni: il forum di [UltraStar Italia](https://ultrastar.altervista.org).

## Provarlo dal codice
Servono [Node.js](https://nodejs.org) e [Rust](https://rustup.rs).
```
npm install
npm run dev
```
Per creare l'installatore sul proprio PC: `npm run build` (il file finisce in `src-tauri/target/release/bundle/`).

## Costruirlo per tutti i sistemi
Su GitHub, scheda **Actions** → **Costruisci StarVoice** → **Run workflow**: alla fine si scaricano i programmi per Windows, Mac e Linux.
Per pubblicare una versione: crea un tag che inizia con `v` (per esempio `v0.7.0`; in GitHub Desktop: *History* → tasto destro sul commit → *Create Tag*), poi *Push*. Si crea una bozza di «Release» con tutti i file.

## Com'è fatto
- `ui/` — interfaccia (HTML, CSS, JavaScript), con le traduzioni in `ui/js/lingue.js` (si genera da `strumenti/traduzioni*.tsv` con `python3 strumenti/costruisci_lingue.py`).
- `strumenti/manuale/` — i testi della Guida completa nelle 6 lingue; `python3 strumenti/costruisci_manuale.py` li controlla e crea `ui/js/manuale-testi.js`.
- `src-tauri/src/` — il cuore in Rust: ricerca e lettura dei .txt (`canzoni.rs`), riconoscimento della nota (`intonazione.rs`), microfoni e registrazione (`microfoni.rs`), telefono come microfono (`telefono.rs`), gioco sulla TV (`tv.rs`), video (`video.rs`), registro (`registro.rs`).
- `motore/` — il motore di Crea canzone (vedi sotto).
- `docs/` — novità, formato dei file .txt (`FORMATO-TXT.md`), analisi di UltraStar Deluxe e cose da fare.

Il codice è scritto da zero: da UltraStar Deluxe abbiamo preso solo le idee (vedi `docs/ANALISI-USDX.md`).

## Motore di Crea canzone
Python, nella cartella `motore/`:
- `crea.py` — il percorso completo: voce, parole, sillabe a tempo, note, .txt (anche duetti e canzoni in due lingue);
- `allinea.py` — mette ogni sillaba al momento giusto con l'**aligner di Tune Studio** (allineamento forzato CTC, Viterbi scritto qui);
- `note.py` — intonazione con **FCPE** e note con **GAME** di openvpi;
- `roformer.py` — separazione migliore facoltativa con **Mel-Band RoFormer**;
- `sillabe.py` — sillabe con pyphen, più le regole dell'inglese cantato;
- `modelli.py` — scarica e controlla i modelli.

Separazione normale con Demucs, parole con faster-whisper. Se un modello manca si usa il metodo di prima (tempi di Whisper, intonazione YIN). StarVoice installa tutto da solo con `uv` nella cartella dati del programma (Python 3.11, torch 2.5.1, onnxruntime). Prova senza modelli: `python motore/crea.py --ingresso canzone.wav --uscita out --prova-parole parole.json --senza-separazione`.

**Modelli e licenze** (non fanno parte del codice di StarVoice, vengono scaricati dall'installazione):
- aligner di Tune Studio (MMS di Meta addestrato sul canto) — CC BY-NC 4.0, solo uso non commerciale — https://huggingface.co/tuneperfect/tunestudio-aligner
- FCPE — MIT — https://huggingface.co/tuneperfect/fcpe-onnx
- GAME di openvpi — CC BY-NC-SA 4.0, solo uso non commerciale — https://github.com/openvpi/GAME
- Mel-Band RoFormer di Kimberley Jensen (ONNX di audiojs) — MIT — https://huggingface.co/audiojs/mel-roformer
- Demucs (MIT) e Whisper (MIT)

Idee prese da Ultrastar Creator Tool di Reto Küpfer (https://github.com/retotito/UltrastarCreatorTool) e da ctc-forced-aligner (il "jolly" prima di ogni parola); il codice di StarVoice è scritto da zero.

## Privacy
StarVoice non manda dati a nessuno: voce, profili e record restano sul tuo PC. Vedi l'[informativa sulla privacy](docs/PRIVACY.md).

## Licenza
StarVoice è software libero: puoi usarlo, studiarlo, modificarlo e ridistribuirlo secondo la licenza **GNU GPL versione 3 o successiva** (vedi [`LICENSE`](LICENSE)). Chi distribuisce una versione modificata deve rendere disponibile anche il suo codice, con la stessa licenza.
