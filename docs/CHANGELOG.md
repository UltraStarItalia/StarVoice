# StarVoice — novità di ogni versione

## 0.6.2 — 27 dicembre 2026

### Correzioni
- Mac: il programma ha una firma «di base» (senza Apple), così sui Mac con processore Apple non compare più «l'app è danneggiata» ma l'avviso normale da sbloccare. Testi del permesso del microfono aggiornati e aggiunto quello per la rete di casa.

## 0.6.1 — 26 dicembre 2026

### Novità
- 📜 StarVoice è **open source** con licenza **GNU GPL 3 o successiva** (file `LICENSE`).
- 🔏 Preparata la **firma gratuita dei programmi per Windows** con SignPath Foundation (`docs/CODE-SIGNING.md`) e l'**informativa sulla privacy** (`docs/PRIVACY.md`).
- 🛒 Preparato il pacchetto per il **Microsoft Store** (`docs/STORE.md`, `strumenti/msix/`).

### Correzioni
- La costruzione automatica su GitHub non partiva (mancava il comando «tauri» in `package.json`).

## 0.6.0 — 25 dicembre 2026

### Novità
- 🌐 **Video online da YouTube** (formato **StarVoice txt 1.2**, vedi `docs/FORMATO-TXT.md`):
  - nuova riga `#VIDEOURL` nel file .txt: il video si guarda in diretta, senza scaricarlo, così le canzoni occupano meno spazio;
  - il video resta muto e segue l'audio, anche quando la canzone va in pausa, salta o è rallentata;
  - in Impostazioni › Opzioni di gioco scegli tra «Prima il video sul PC», «Prima il video online» e «Mai online»;
  - il link si inserisce nell'editor (campo «🌐 Video YouTube») e in Crea canzone;
  - nella libreria c'è l'etichetta «🌐 video online» e il filtro «con video» conta anche questi;
  - viene letta anche la vecchia forma `#VIDEO:v=…` dei file di usdb;
  - avvisi chiari se manca internet o se il video non si può vedere fuori da YouTube.
- 📱 **Telefono come microfono**: inquadri il codice QR in Impostazioni › Microfoni e canti con il telefono, senza app. Fino a 4 telefoni, anche insieme ai microfoni veri. Sul telefono vedi testo, punti, giudizi e una lancetta che indica se sei intonato.
- 🎓 **Impara a cantare**: 29 lezioni in 7 livelli (corpo e respiro, la tua voce, intonazione, vocalizzi, scale e salti, tempo ed espressione, prime canzoni) e un riscaldamento di 5 minuti. Il microfono corregge in tempo reale, c'è il test della voce, le stelle per ogni lezione, un grafico dei progressi e il diploma finale.
- 📄 **Pagine della libreria**: numeri cliccabili, prima e ultima pagina, scelta di quante canzoni mostrare (24, 48, 60, 96 o tutte), barra piccola anche in alto, tasti PagSu e PagGiù. Torni sempre alla pagina dove eri.
- ⭐ **Giudizi a ogni riga come in UltraStar** («Perfetto!», «Ottimo!»…): al centro della corsia di ogni cantante. Nel duetto uno compare sopra e uno sotto.
- 🎨 **Schermo del canto rinnovato**: le note hanno il colore del cantante, con bordo chiaro e riflesso; accanto al nome c'è un cerchio con l'iniziale.
- 🔥 **Combo**: conta le note giuste di fila e lo mostra accanto al punteggio.
- 🏆 **Risultati con 8 livelli** (da «Prova microfono» a «StarVoice!»), combo massimo, righe perfette e note d'oro prese.
- ❤️ **Preferiti, cantate di recente e playlist**: cuore sulle copertine, filtri in cima alla libreria, playlist salvate da riusare.
- 📋 **Coda con «chi canta»**: per ogni canzone scegli il cantante; prima che parta appare «🎤 Tocca a: …».
- 🎮 **Telefono come telecomando**: dal telefono cerchi le canzoni, le metti in coda scegliendo chi canta e ti muovi nei menu. Si può usare anche senza microfono («Solo canzoni e telecomando»).
- 🔄 **Canzoni nuove senza riavviare**: se aggiungi o cambi canzoni nelle cartelle, la libreria si aggiorna da sola.
- 🗑️ **Cancella il log**: in Impostazioni › Assistenza c'è il pulsante per cancellare il log (anche la parte vecchia), con conferma a doppio tocco.
- 🎧 **Riascolta l'esibizione** (spento all'inizio: si attiva in Opzioni di gioco › Riascolta l'esibizione): mentre canti StarVoice registra la voce di ogni microfono (anche dei telefoni). A fine canzone premi «Riascolta» per sentirti sopra la musica, regola voce e musica e premi «Salva»: il file WAV va in Musica › StarVoice.
- 🎤 **La tua voce**: una pagina per ogni profilo (avatar in alto a destra › La tua voce) con l'estensione su una tastiera (dove canti meglio e fin dove arrivi, voce probabile), i progressi settimana per settimana e le canzoni della tua libreria adatte alla tua voce. In libreria c'è il nuovo filtro «🎤 Per la tua voce».
- 🎤 **Duetti più puliti**: «Prossima riga tra…» ora sta accanto al nome del giocatore, sul bordo della sua corsia, e non copre più le note in arrivo. I nomi di serie («Giocatore 1», «Giocatore 2»…) sopra le corsie ora si traducono.
- ⚡ **Controllo generale**: la libreria ordina e cerca molto più in fretta con migliaia di canzoni (per artista da 0,6 s a 0,04 s con 10.000 canzoni). Cambiando profilo con la memoria piena i record non si possono più perdere. Il cielo stellato del menu non sparisce più ridimensionando la finestra con le animazioni ridotte.
- 👤 **Profili**: ogni persona ha i suoi record, i progressi di «Impara a cantare», i preferiti e le scelte di gioco. Avatar disegnati o una foto, PIN di 4 cifre facoltativo. Con più profili all'avvio compare «Chi canta?»; si cambia profilo con l'avatar in alto a destra. Impostazioni › Profili.
- 🎵 **Audio da YouTube**: se nella cartella manca l'mp3 ma il txt ha un link YouTube (#VIDEOURL), la musica arriva dal video, con note e punti a tempo. Si attiva in Impostazioni › Opzioni di gioco; se l'mp3 c'è, si usa sempre l'mp3. In libreria le canzoni hanno il segno «🌐 audio da YouTube» o «⚠️ manca l'mp3».
- 👥 I duetti scritti con P3 («cantano tutti e due») ora si leggono bene.
- 📺 **Gioca sulla TV senza cavi**: il browser della TV (per esempio LG) apre StarVoice dalla rete di casa, con un codice di 4 cifre la prima volta. La TV mostra il programma e suona musica e video, il PC ascolta i microfoni (anche i telefoni) e manda la voce alla TV. Impostazioni › Gioca sulla TV.
- 🛟 **Assistenza e registro (log)**: il programma annota avvii, errori e chiusure improvvise. In Impostazioni › Assistenza salvi il file sul desktop o lo copi, da mandare per farti aiutare. Il nome utente del PC viene nascosto.
- 🎬 Video di presentazione del programma (`docs/StarVoice.mp4`).

### Migliorie
- Barre delle note più spesse e più facili da seguire.
- L'altezza delle barre delle note segue la difficoltà di ogni cantante: più grossa su Facile (accetta 2 semitoni), sottile su Difficile.
- Più spazio tra i comandi e la barra con l'onda della canzone.
- Nel duetto la scritta «Prossima riga» compare solo al cantante che aspetta.
- Menu: aggiunto il riquadro «Impara a cantare» nella riga in basso.

### Correzioni
- Righe gialle che restavano sullo schermo delle note dopo un cambio di formato o di zoom.
- La pallina si fermava a metà dell'ultima sillaba: ora arriva in fondo.

## 0.5.0

Lingue (italiano, inglese, francese, spagnolo, tedesco), Modalità TV, joypad, libreria veloce, editor con la voce e l'onda, Controllo canzoni, 23 trofei, Jukebox, guida ai microfoni per PlayStation, pagine Record e Spazio video, Party a 2–4 squadre, Opzioni di gioco, tendine con le bandiere. L'elenco completo è in `docs/DA-FARE.md`, nella sezione «Fatto nella 0.5.0».
