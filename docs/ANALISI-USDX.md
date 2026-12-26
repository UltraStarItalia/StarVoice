# Analisi di UltraStar Deluxe (dicembre 2026)

Studio del codice di UltraStar Deluxe (github.com/UltraStar-Deluxe/USDX, ultima modifica 24/12/2026, circa 137.000 righe di Free Pascal in 206 file) per capire **come funziona** e decidere cosa rifare nel nostro programma.

> Regola del progetto: da UltraStar Deluxe prendiamo **solo le idee** (cosa fa e perché). Il codice del nostro programma è scritto da zero, senza copiare né tradurre il loro (che è sotto licenza GPL). Il formato dei file .txt è uno standard pubblico e lo usiamo liberamente.

---

## 1. Come è fatto

| Parte | Dove sta in USDX | A cosa serve |
|---|---|---|
| Lettura canzoni | `USong`, `USongs`, `UFiles` | legge i .txt, cerca le canzoni nelle cartelle |
| Microfoni | `URecord`, `UAudioInput_*` | apre i microfoni, riconosce la nota |
| Punteggio | `UNote`, `UScreenSingController` | confronta voce e note, calcola i punti |
| Tempo | `UBeatTimer` | trasforma il tempo della musica in "battute" |
| Grafica del canto | `USingScores`, `UScreenSingView`, `ULyrics` | note, testo, giudizi, barre |
| Party | `UParty`, `UPartyTournament`, `game/plugins/*.usdx` (Lua) | modalità di gioco a squadre |
| Playlist e jukebox | `UPlaylist`, `UScreenJukebox*` | code di canzoni, ascolto |
| Statistiche e record | `UDataBase` (SQLite) | record per canzone, statistiche |
| Opzioni | `UIni`, `UScreenOptions*` | oltre 100 impostazioni |
| Editor | `UScreenEdit*` | correggere i .txt |

È un programma che disegna tutto da sé con OpenGL e usa librerie esterne per audio (PortAudio/SDL), video (FFmpeg), webcam (OpenCV) e script (Lua).

---

## 2. Riconoscimento della voce — come lo fa

- Considera solo **49 note possibili**, da Do2 (65 Hz) a Do6 (1046 Hz).
- Per ogni nota calcola quanto il suono "assomiglia a se stesso" spostato di un periodo di quella nota (metodo detto *differenza media circolare*), poi sceglie la nota che assomiglia di più.
- Prima controlla il **volume di picco**: se è sotto la soglia scelta (8 livelli, dal 5% al 60%), considera il suono rumore e non lo analizza.
- Del risultato usa soprattutto la nota **senza ottava** (Do, Re, Mi…): l'ottava giusta viene "spostata" vicino alla nota del brano. Così uomini e donne possono cantare la stessa canzone.

**Pro:** semplice e robusto. **Contro:** prova solo note intere (non sa se sei un po' crescente o calante), con poche ripetizioni sulle note basse; nessun filtro contro letture sbagliate isolate.

**Cosa facciamo noi:** un riconoscimento più preciso, sul periodo reale del suono (metodo tipo YIN, che già usiamo in "Canta"), con mediana delle ultime letture contro i salti, e un'indicazione di quanto sei crescente o calante (utile per una barra di intonazione). Teniamo l'idea della soglia di volume e quella dell'ottava libera.

---

## 3. Tempo, battute e ritardo del microfono

- Il tempo della canzone viene trasformato in **battute**: `battuta = (tempo − GAP) × BPM × 4 / 60` (nel file il BPM è "a quarti").
- Il punteggio non si calcola istante per istante ma **battuta per battuta**: a ogni battuta completa si guarda la voce in quel momento.
- Il **ritardo del microfono** (opzione "Mic Delay") sposta indietro la battuta usata per giudicare la voce: la voce detta adesso viene confrontata con la nota di qualche millisecondo prima. Esiste anche un ritardo audio/video (AV Delay).

**Cosa facciamo noi:** stesso principio (lo abbiamo già messo in "Canta" con il cursore del ritardo), più una **calibrazione automatica del ritardo**: il programma fa un "bip" e misura dopo quanto lo sente nel microfono.

---

## 4. Punteggio

- Totale massimo **10.000 punti**: 9.000 per le note e 1.000 di bonus righe.
- Ogni battuta di nota vale `9.000 ÷ (battute totali pesate)`; le **note d'oro valgono doppio** e finiscono in un conteggio a parte (punti d'oro); i **rap** contano se c'è voce, qualunque nota sia; le **freestyle** non contano.
- **Difficoltà:** tolleranza di 2 semitoni (facile), 1 (media), 0 (difficile). Può essere scelta per giocatore.
- **Bonus riga:** a fine riga si calcola la "perfezione" (punti presi ÷ punti possibili, con un piccolo margine di 2 punti per non pretendere la perfezione assoluta). Il bonus è uguale per tutte le righe (1.000 ÷ numero di righe) moltiplicato per la perfezione.
- **Giudizio a comparsa** a fine riga su 9 livelli (da "Pessimo" a "Perfetto") e una **barra di valutazione** che si muove.
- A fine canzone: punti note, punti d'oro, bonus righe, totale e un titolo (da "Stonato" a "Superstar").

**Cosa facciamo noi:** stesso schema (è quello che i giocatori conoscono), con le tre voci separate nella schermata finale, più le nostre aggiunte: grafico precisione riga per riga, righe da ripassare, percentuale note d'oro.

---

## 5. Formato dei file .txt

Supportato da USDX (e da noi): `#TITLE #ARTIST #BPM #GAP #MP3/#AUDIO #VIDEO #VIDEOGAP #COVER #BACKGROUND #START #END #PREVIEWSTART #MEDLEYSTARTBEAT #MEDLEYENDBEAT #CALCMEDLEY #RELATIVE #P1 #P2 (#DUETSINGERP1/P2) #GENRE #EDITION #CREATOR #LANGUAGE #TAGS #YEAR #VOCALS #INSTRUMENTAL #VERSION #ENCODING`.

Righe di note: `: inizio durata tono testo` con tipi `:` normale, `*` oro, `F` libera, `R` rap, `G` rap d'oro; `- battuta` = fine frase; `P1`/`P2` = voce del duetto; `E` = fine. Il tono 0 è il Do centrale (Do4).

Novità del formato 1.1.0 da gestire bene: `#AUDIO` al posto di `#MP3`, `#VOCALS` e `#INSTRUMENTAL` (tracce separate di voce e base), valori multipli separati da virgola in genere/lingua/creatore/tag, file in UTF-8.

**Cosa facciamo noi:** lettore del formato completo, tollerante con i file "sporchi" che ci sono sul forum (BOM, codifiche vecchie, spazi), e se ci sono `#VOCALS` e `#INSTRUMENTAL` un **cursore per abbassare la voce del cantante** (cosa che con YouTube non si può fare).

---

## 6. Medley e canzone corta

- Se il .txt ha `#MEDLEYSTARTBEAT`/`#MEDLEYENDBEAT` usa quelli.
- Altrimenti cerca il **ritornello da solo**: confronta le frasi del testo e trova la serie più lunga di frasi che si ripete identica (almeno 4 frasi). Da lì parte il medley e dura **almeno 40 secondi**.
- Entrata in dissolvenza di 8 secondi e uscita di 2.
- Il medley mette in fila fino a 5 canzoni; la "canzone corta" (party) usa circa metà canzone.

**Cosa facciamo noi:** la stessa idea di ricerca del ritornello (scritta da zero), così il medley funziona anche sulle canzoni senza dati medley (oggi sul forum li hanno solo 247 su 2.321 con video).

---

## 7. Party mode (modalità di gioco)

In USDX sono script Lua separati. Le modalità:

| Modalità | In breve |
|---|---|
| Duello | uno contro uno |
| Duello a squadre | si passa il microfono, conta il totale di squadra |
| Al buio | note nascoste |
| Senza testo | testo nascosto |
| Buio totale | note e testo nascosti |
| Senza accompagnamento | si canta senza musica |
| Fino a 2000 / 5000 / 7000 | vince chi arriva prima a quei punti (anche "al buio") |
| +500 / +1000 al buio | vince chi stacca l'altro di quei punti |
| Resisti | tenere la valutazione sopra una linea più a lungo possibile |
| Canzone breve | duello veloce su metà canzone |
| Medley | ritornelli in fila |
| Hardcore | regole più severe |
| Torneo | eliminazione diretta tra più giocatori |

**Cosa facciamo noi (più avanti, già segnato):** le stesse modalità ma come semplici "regole" dentro il programma, senza script esterni, con squadre, turni e classifica della serata.

---

## 8. Altre funzioni da portare

- **Fino a 6 giocatori** (anche su due schermi in USDX). Noi: fino a 4–6 microfoni, ognuno con dispositivo e canale.
- **Sentirsi in cuffia** (Voice Passthrough) e **volume voci/effetti/anteprima**.
- **Anteprima** della canzone quando la scegli (da `#PREVIEWSTART`).
- **Click di aiuto** sulle note (Click Assist) e **battito** (Beat Click) per chi impara.
- **Jukebox**: ascolto con testo, senza punteggio.
- **Ricerca, ordinamenti e "schede"** per artista, titolo, genere, lingua, anno, edizione.
- **Record e statistiche** salvati in un piccolo database.
- **Webcam** come sfondo.
- **Temi grafici.**
- **Editor** dei .txt (più avanti: per ora c'è il nostro controllo .txt online).

## 9. Cosa fa male (e possiamo fare meglio)

- Grafica e menu datati, pensati per tastiera; pochi aiuti per chi inizia.
- Configurazione dei microfoni complicata.
- Nessuna calibrazione automatica di ritardo e soglia.
- Nessun legame con una community: niente download dal forum, niente classifiche condivise (WorldParty le aveva).
- Riconoscimento della voce "a semitoni interi" senza filtri.
- Per vedere la voce del cantante più bassa servono tracce separate che quasi nessuno ha.

## 10. Le nostre idee "2026"

1. Grafica come il sito UltraStar Italia, menu semplici, anche con mouse e touch.
2. Prima apertura guidata: scegli la cartella delle canzoni, scegli i microfoni, calibrazione automatica.
3. Collegamento al forum: cercare e scaricare canzoni (quando gli utenti avranno il permesso), segnalare errori, classifiche.
4. Stessa logica di "Canta" web, così sito e programma si comportano uguale.
5. Programmi per Windows, Mac e Linux costruiti in automatico.
