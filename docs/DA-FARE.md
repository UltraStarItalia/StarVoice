# StarVoice (programma per PC) — cose da fare

Versione attuale: **0.8.29** — novità in `docs/CHANGELOG.md`, formato dei file in `docs/FORMATO-TXT.md`

## Da fare subito (Gabriele)
- [x] Aggiornamento automatico: chiave delle firme nei Secrets di GitHub e chiave pubblica nel programma (dalla 0.8.0).
- [x] Copia `costruisci.yml (da sostituire in .github-workflows)` sopra `.github\workflows\costruisci.yml` (così ogni versione ha una sola Release con tutti i programmi), poi cancella la copia.
- [x] Release v0.8.3 doppia: sposta i file Linux nella bozza, cancella la Release con solo Linux (tieni il tag) e pubblica la bozza come «latest».
- [x] Repository pubblico su GitHub: https://github.com/UltraStarItalia/StarVoice (organizzazione UltraStarItalia, licenza GPL-3.0).
- [x] Prima versione pubblicata in Releases: v0.6.1 (il Mac si aggiunge quando GitHub ha un Mac libero: *Re-run failed jobs*).
- [x] Verifica in due passaggi su GitHub attiva.
- [x] Richiesta a SignPath Foundation: non accettata (dicembre 2026). Per la firma resta la strada del Microsoft Store (`docs/STORE.md`).
- [x] Scheda **Actions** → **Costruisci StarVoice** → **Run workflow** e scaricare il programma per Windows.
- [x] Provare: scegliere la cartella delle canzoni, aprire una canzone, attivare il microfono, cantare.
- [ ] Mandare il programma a chi lo prova con mixer e 4 microfoni.
- [x] Licenza del programma: GPL-3.0.

## Idee per dopo
- **Motore di Crea canzone, prossime migliorie** (analisi del 2/1/2027; decidere guardando i tempi dei passi nel log):
  - **Righe da controllare**: alla fine il motore dà un voto di sicurezza a ogni riga e l'editor segna in giallo quelle da guardare.
  - **Whisper a blocchi** (BatchedInferencePipeline di faster-whisper): 2-4 volte più veloce sulla scheda video, stesso risultato.
  - **RoFormer con meno sovrapposizione** (un quarto invece di metà): separazione circa 1,5 volte più veloce; confrontare a orecchio su 3-4 canzoni.
  - **Aligner in mezza precisione** (fp16) sulla scheda video: circa 2 volte più veloce; controllare le sillabe.
  - **Separazione migliore**: modelli RoFormer più recenti e RoFormer predefinito con la scheda video (controllare le licenze).
  - **Voce principale separata dai cori**: note giuste nei ritornelli con i cori.
  - **Whisper large-v3 al posto di turbo** quando non c'è il testo incollato.
  - **Coda sovrapposta**: la canzone dopo separa la voce mentre quella prima fa le note.
  - **Modelli caricati una volta** per tutta la coda (motore sempre acceso durante la coda).
- **Impara a cantare più preciso**: nel riconoscimento in diretta (intonazione.rs) un controllo degli errori d'ottava sulle ultime letture (come fa RMVPE nel motore, ma leggero); RMVPE/FCPE veri non vanno bene in diretta (troppo pesanti e servono il motore installato).
- **Versione online** (decisa l'1/1/2027, da fare quando StarVoice è stabile): al posto del prototipo «Canta» del forum (`forum/ext/ultrastar/canta/`, visibile solo a ultrastar e albi.archimede), una pagina web che usa **il codice di StarVoice** per la schermata di canto (gira già nel browser con «Gioca sulla TV»). Dal forum arrivano solo l'elenco delle canzoni e i video YouTube; aperta prima ai tester, poi agli iscritti. Canta resta com'è fino ad allora.

## Da provare nella 0.8.29 (Gabriele)
- [ ] Crea una canzone, premi ✏️ per aprirla nell'editor, poi ← (o Esc): torni a Crea canzone. Aprendo l'editor dalla libreria, invece, torni alla libreria.

## Da provare nella 0.8.28 (Gabriele)
- [ ] Nella finestra della lingua scegli **Esperanto** (bandiera verde con la stella): menu, pagine e Guida completa sono in esperanto. Se conosci qualcuno che parla esperanto, fagli dare un'occhiata ai testi.
- [ ] In Crea canzone la tendina della lingua ha le nuove lingue con le bandiere; la bandiera olandese ora è giusta.
- [ ] Crea una canzone giapponese o russa e guarda nell'editor come sono divise le sillabe.

## Da provare nella 0.8.27 (Gabriele)
- [ ] Crea una canzone, chiudi StarVoice e riaprilo: in Crea canzone c'è «🕘 Canzoni create» con la canzone «⏳ Da controllare»; nel menu il riquadro Crea canzone dice «⏳ 1 da controllare».
- [ ] Aprila con ✏️, salva nell'editor, torna in Crea canzone: ora è «✅ Controllata» e il numero nel menu scende.

## Da provare nella 0.8.26 (Gabriele)
- [ ] Crea (o rifai) una canzone con testo tra parentesi, es. quella dei The Cranberries con «(always be in)»: quel pezzo ha le note libere (si vedono ma non danno punti), mentre «(Woa h-oh)» e «(thing that gets to me)», cantati dalla cantante, restano normali. Nel log «note libere (testo tra parentesi) N». Se sbaglia, dimmi quali pezzi.

## Da provare nella 0.8.25 (Gabriele)
- [ ] Crea canzone parte di nuovo: compare «Preparo la scheda video per tutti i passi» e poi la canzone si crea. Nel log: «Motore sistemato: onnxruntime-gpu…».

## Da provare nella 0.8.24 (Gabriele)
- [ ] Crea una canzone: la prima volta compare «Scarico il secondo modello dell'intonazione» (una volta sola).
- [ ] Nel log ci sono due righe nuove: «Crea canzone · tempi: …» (quanto dura ogni passo) e «Crea canzone · intonazione con FCPE + RMVPE … · tonalità …».
- [ ] Rifai una canzone già creata con la versione prima (Crea › Rifai) e confronta: meno note un'ottava sopra/sotto? meno note spezzettate?

## Da provare nella 0.8.23 (Gabriele)
- [ ] Crea canzone: «🔍 Cerca online» accanto alla copertina mostra le copertine; cliccane una, crea la canzone: nella cartella c'è «Artista - Titolo [CO].jpg» e in libreria si vede.
- [ ] Con più canzoni in coda, in alto il conto è giusto (es. la quarta di quattro: «4 / 4») e cresce se ne aggiungi altre mentre lavora.

## Da provare nella 0.8.22 (Gabriele)
- [ ] Crea canzone: scrivi artista e titolo, premi 🔍 accanto ad Anno. Prova con 3-4 canzoni (italiane, straniere, vecchie): l'anno è quello dell'uscita originale?

## Da provare nella 0.8.21 (Gabriele)
- [ ] Crea canzone: la prima volta compare «Preparo la scheda video per tutti i passi» (scarica circa 200 MB, una volta sola).
- [ ] Mentre lavora, accanto a ogni passo c'è «⚡ scheda video» o «🧮 processore», e sotto l'orologio la riga «Sto usando…». Sono tutti ⚡?
- [ ] In Gestione attività, durante «Separo la voce» e «Metto le sillabe a tempo», la scheda video lavora (colonna GPU alta) e il processore meno di prima.
- [ ] Il tempo totale di una canzone (prima 20-40 minuti): quanto ci mette adesso?
- [ ] Nel log (Assistenza › Salva il log) ci sono le righe «Crea canzone · …: scheda video (NVIDIA GeForce RTX 3060 Ti)».
- [ ] La canzone creata è buona come prima (sillabe a tempo, note).
- [ ] La cartella nuova si chiama «Artista - Titolo (StarVoice)».
- [ ] Metti 2-3 canzoni in coda, chiudi StarVoice a metà della prima, riaprilo: in Crea canzone la prima è «⏸️ Interrotta», premi «Riprendi la coda» e riparte senza rifare la separazione.

## Da provare nella 0.8.20 (Gabriele)
- [ ] Mentre canti, clic sullo schermo (note, testo o video): va in pausa; un altro clic riparte. I pulsanti in basso e i menu funzionano come prima, senza mettere in pausa. Prova anche con un video YouTube.

## Da provare nella 0.8.19 (Gabriele)
- [ ] Finestra del Medley: Invio fa partire il medley, Esc chiude.

## Da provare nella 0.8.18 (Gabriele)
- [ ] Medley: dal menu si apre la finestra; cambia quante canzoni, lingue, generi, anni; il conto si aggiorna; «Inizia il medley» parte con il numero scelto.
- [ ] Microfoni furbi con le casse: canta una canzone senza premere Calibra; dopo un po' deve comparire l'avviso «Il microfono sente la musica delle casse» e la musica non deve più fare punti.
- [ ] Ritardo automatico: con un microfono senza fili (o il telefono) canta una canzone intera; a fine canzone, se serviva, compare «🎯 Ho misurato il ritardo…» e in Impostazioni il ritardo è cambiato.
- [ ] Attacca un secondo microfono USB a canzone aperta: deve andare da solo al Giocatore 2 (se divideva il microfono con il Giocatore 1).

## Da provare nella 0.8.17 (Gabriele)
- [ ] Crea canzone: mentre ne crea una, «➕ Prepara un'altra canzone», compila e «➕ Metti in coda»; le canzoni partono da sole una dopo l'altra.
- [ ] Nella coda: ↑ e ✕ su quelle in attesa; 🎤 ✏️ 📁 su quelle pronte; esci e rientra: «▶ Riprendi la coda».

## Da provare nella 0.8.16 (Gabriele)
- [ ] Guida completa: scorrendo il testo, la barra in alto con 🏠 Menu e la ricerca restano ferme.

## Da provare nella 0.8.15 (Gabriele)
- [ ] Una canzone con note R: barre e testo più scuri, nessun punto su quelle note.
- [ ] Una canzone che parte a 0:00 con il testo: conto alla rovescia 3-2-1 prima della musica.
- [ ] Punteggio in basso a destra sopra il testo; Opzioni di gioco › Punteggio › In alto lo rimette su.
- [ ] Party › Squadre con 2 cantanti (uno per squadra) parte; con un nome mancante compare il riquadro rosso.
- [ ] Crea canzone con audio e copertina già nella cartella di destinazione: messaggio semplice al posto dell'errore in inglese.

## Da provare nella 0.8.14 (Gabriele)
- [ ] Menu › Come si gioca › 📖 Guida completa (oppure F1): capitoli, ricerca, stampa/PDF, lingue.
- [ ] Assistenza › 📖 Guida: apre il capitolo «Se qualcosa non va».

## Da provare nella 0.8.13 (Gabriele)
- [ ] Crea canzone: il riquadro «Il testo della canzone» è aperto da subito, con «⭐ Scelta consigliata» sul testo online.

## Da provare nella 0.8.12 (Gabriele)
- [ ] Apri nell'editor una canzone fatta con Crea canzone e salvala: nel .txt deve restare `#CREATOR:StarVoice` (senza «automatico, da controllare»).

## Da provare nella 0.8.11 (Gabriele)
- [ ] Canta «883 - Non me la menare» (righe una dietro l'altra): la riga nuova deve comparire in tempo, senza perdere le prime sillabe.

## Da provare nella 0.8.10 (Gabriele)
- [ ] Canta una canzone senza video con la sola copertina (es. l'Uomo Ragno): la copertina deve vedersi intera, con lo sfondo sfocato ai lati.

## Da provare nella 0.8.9 (Gabriele)
- [ ] Quando compare l'avviso della versione nuova (dalla 0.8.9 in poi), premi «📋 Novità»: devono comparire le novità dalla tua versione a quella nuova.

## Da provare nella 0.8.8 (Gabriele)
- [ ] Salva una canzone dall'editor e passala nel controllo .txt del sito: niente avvisi «spazio dopo la sillaba» né «valore consigliato» sui cambi riga.

## Da provare nella 0.8.7 (Gabriele)
- [ ] Canta una canzone con voce e base separate: 🎵 Base abbassa solo la musica, 🎙️ Voce solo la voce, 🔊 tutto insieme.
- [ ] Crea (o rifai) una canzone: le note d'oro devono stare sulle note tenute, di solito a fine riga, al massimo una per riga e uguali nei ritornelli.

## Da provare nella 0.8.6 (Gabriele)
- [ ] Rifai la prima canzone con «Parti da una canzone che hai già» (salta la separazione): l'ultima parola di ogni riga deve finire con la voce e la riga dopo comparire in tempo.

## Da provare nella 0.8.5 (Gabriele)
- [ ] Editor: Play, Pausa e di nuovo Play (deve ripartire da dove ti eri fermato); clic sulla riga dove non ci sono note e Play da lì; ⏮ per tornare all'inizio.

## Da provare nella 0.8.4 (Gabriele)
- [ ] Gioca sulla TV: il codice ha 6 cifre; prova «Scollega tutte le TV» e ricollega la TV.
- [ ] Libreria: cerca «perche» o «citta» senza accenti; prova i menu Genere, Edizione e Decennio.
- [ ] Impostazioni › Profili › «Salva una copia» e poi «Ripristina da una copia».
- [ ] Crea canzone › «Parti da una canzone che hai già» con una canzone fatta da StarVoice (ha voce e base): deve saltare la separazione.
- [ ] Stacca un microfono USB mentre canti: deve comparire l'avviso.

## Da provare nella 0.7.1 (Gabriele e il tester)
- [ ] Installazione del motore sul PC del tester (quello con l'errore WinError 10013): deve arrivare alla fine.
- [ ] Microfono USB: la barra del volume e le note devono muoversi come col telefono.
- [ ] Assistenza › Prova l'audio: i due suoni si sentono? Se no, mandare il log.

## Da provare nella 0.7.0 (Gabriele)
- [ ] Crea canzone › **Installa il motore** di nuovo (aggiorna e scarica i modelli nuovi, circa 1,7 GB).
- [ ] Crea una canzone con il testo incollato e controlla nell'editor se le sillabe sono a tempo (nella schermata finale deve comparire «🎯 sillabe a tempo»).
- [ ] Prova «👂 Ascolta la voce» e «🔍 Confronta i due testi», poi crea la canzone con uno dei due testi.
- [ ] Prova un **duetto** con `[P1: Nome]`, `[P2: Nome]` e `[Tutti]` nel testo.
- [ ] Prova una canzone in **due lingue** (es. italiano e inglese) con «Seconda lingua».
- [ ] Prova la **separazione migliore (RoFormer)** su una canzone con cori.
- [ ] Una canzone in inglese: controlla le sillabe ("time", "baby", "wanted").

## Da provare (Gabriele)
- [ ] Menu › **Crea canzone** › Installa il motore (10–30 minuti, circa 4 GB). Con scheda NVIDIA prova anche la spunta "scheda video".
- [ ] Creare 3 canzoni diverse: una lenta e chiara, una veloce, un rap. Una con il testo incollato (o "Cerca il testo online") e una senza.
- [ ] Aprirle nell'**editor** (✏️ sulla copertina nella libreria) e provare a sistemarle; dirmi cosa è scomodo.
- [ ] Segnarmi gli errori tipici (parole sbagliate, note spostate, righe troppo lunghe) per migliorare il motore.

## Da provare nella 0.6.0 (Gabriele)
- [ ] Telefono: in Impostazioni › Microfoni inquadra il QR, prova le schede 🎵 Canzoni (cerca, +, chi canta) e 🎮 Telecomando (frecce, OK, Indietro, Pausa).
- [ ] Coda: aggiungi 3 canzoni, scegli chi canta, salvale come playlist e ricaricala.
- [ ] Preferiti e «Cantate di recente» nella libreria.
- [ ] Copia una canzone nuova nella cartella con StarVoice aperto: deve comparire da sola in pochi secondi.
- [ ] Canta una canzone in 2: controlla colori, combo e la pagina dei risultati con i livelli.
- [ ] Impostazioni › Assistenza: «Salva il file sul desktop» e apri StarVoice-log.txt.
- [ ] TV LG: Impostazioni › Gioca sulla TV sul PC, poi sulla TV apri «Browser web», scrivi l'indirizzo e il codice. Prova una canzone con i telefoni come microfono e con un microfono del PC; se le note sembrano in ritardo, sulla TV fai «Misura il ritardo».
- [ ] Canzoni dal forum (G:\APP Ultrastar\Canzoni dal forum): aggiungi la cartella in libreria, canta 2-3 canzoni con «Audio da YouTube» e controlla che le note siano a tempo (tasti + e −).
- [ ] Profili: crea un secondo profilo con PIN, riavvia StarVoice, scegli il profilo, fai un record e controlla che l'altro profilo non lo veda.
- [ ] Riascolta: attivalo in Opzioni di gioco › «Riascolta l'esibizione», canta una canzone intera, a fine canzone premi «Riascolta» (la voce deve essere a tempo con la musica; se è in ritardo o in anticipo dimmelo), poi «Salva» e apri il file da Musica › StarVoice. Prova anche con un telefono come microfono.
- [ ] La tua voce: dopo 2-3 canzoni apri avatar in alto a destra › «La tua voce»: controlla estensione, grafico e canzoni adatte; prova il filtro «🎤 Per la tua voce» in libreria.
- [ ] Video online: metti un link YouTube in una canzone dall'editor e cantala.

## Fatto nella 0.5.0
- [x] **Lingue**: italiano, inglese, francese, spagnolo, tedesco (Impostazioni › Lingua). Titoli e testi delle canzoni non vengono tradotti. Nomi delle note per lingua (Do Re Mi / C D E).
- [x] **Modalità TV**: schermo intero e tutto più grande; F11 sempre attivo.
- [x] **Joypad**: frecce/levetta per muoversi, A conferma, B indietro, Start pausa.
- [x] **Libreria veloce**: libreria salvata su file, ricerca rapida anche con 12.000 canzoni, frecce della tastiera tra le copertine.
- [x] **Editor**: linea della voce vera e onda del volume sotto le note.
- [x] **Controllo canzoni** (libreria › 🩺 Controlla): file mancanti, BPM/GAP sbagliati, lettere rovinate, note sovrapposte, doppioni.
- [x] **Trofei** (23) con pagina Trofei e record e avviso quando ne sblocchi uno.
- [x] **Jukebox**: canzoni a caso una dopo l'altra con testo, senza punti (menu e libreria).
- [x] **Microfoni PlayStation**: riconosciuti da soli con "Configura per me" (blu = giocatore 1, rosso = giocatore 2) e guida per Windows.
- [x] Lingua scelta da una finestra con le bandiere; Prova la voce sempre aperta.
- [x] Menu: sopra le modalità di canto, sotto Impostazioni, Crea canzone e Come si gioca. Difficoltà anche in Impostazioni.
- [x] Pagine nuove: **Record** e **Spazio video** (con spiegazioni e pulizia).
- [x] Party a squadre: da 2 a 4 squadre, una colonna per squadra; lingue a scelta multipla (anche in libreria).
- [x] Pagina Opzioni di gioco (Impostazioni); Controllo canzoni con filtro a scelta multipla; formato schermo che funziona col video dietro alle note.
- [x] Tendine nello stile del programma con bandiere vere; pulsanti in alto tutti uguali; tooltip al posto giusto anche scorrendo.
- [x] **Party**: sfida a turni, squadre con 2 microfoni, eliminazione; classifica, podio e coriandoli.

## Da provare nella 0.5.0 (Gabriele)
- [ ] Cambiare lingua in Impostazioni › Lingua e girare un po' le pagine: segnarmi frasi rimaste in italiano o tradotte male.
- [ ] Un Party con 2–3 amici. Un joypad collegato al PC. La Modalità TV sul televisore.
- [ ] Libreria › 🩺 Controlla sulle tue cartelle vere.
- [ ] Collegare i microfoni per PlayStation e provare "✨ Configura per me" in Impostazioni › Microfoni.
- [ ] Provare il Jukebox durante una festa.
- [ ] **Video online**: in una canzone di prova incolla un link YouTube nell'editor (campo «🌐 Video YouTube»), salva e canta. Provare le tre scelte in Impostazioni › Opzioni di gioco › Video da internet, e anche con internet staccato. Controllare che il video resti a tempo e cosa succede con un video che ha la pubblicità.
- [ ] **Impara a cantare** (menu › riquadro «Impara a cantare»): 29 lezioni in 7 livelli più il riscaldamento di 5 minuti. Fare prima «Il test della tua voce». Provare con e senza «Ho le cuffie». Segnare esercizi troppo difficili, frasi poco chiare e punteggi strani.
- [ ] **Telefono come microfono**: Impostazioni › Microfoni › «Collega un telefono». Inquadrare il codice col telefono (stesso Wi-Fi), accettare l'avviso «connessione non privata», toccare «Tocca per iniziare». Se Windows chiede il permesso di rete: Consenti. Provare con 2 telefoni e regolare «Ritardo in più dei telefoni».

## Fatto (dopo la prima prova)
- [x] Riconoscimento della voce più veloce (suono ridotto a 16 kHz prima dell'analisi) e senza "buchi": se la voce c'è, una nota la dà sempre (come UltraStar).
- [x] Punteggio a battute come UltraStar: una battuta è presa se in quella battuta hai cantato la nota giusta. Difficoltà predefinita Facile (±2 semitoni), e difficoltà diversa per ogni giocatore.
- [x] Impostazioni › Microfoni: solo cantanti e microfoni (non riparte tutta la guida).
- [x] Musica di sottofondo nel menu (creata dal programma, niente diritti), accendibile/spegnibile in Impostazioni.
- [x] Suoni anche nella guida e in tutte le pagine quando ti muovi con la tastiera o confermi.
- [x] Indietro con Esc, Backspace o Maiusc premuto da solo; nel canto il primo Esc mette in pausa.
- [x] Pulsante ⏻ Esci nel menu (Esc nel menu chiede se uscire).
- [x] Video AVI/DivX/Xvid/WMV/MPEG: convertiti una volta sola in MP4 (ffmpeg scaricato da solo la prima volta).
- [x] Le canzoni nuove si trovano da sole a ogni avvio; pulsante ↻ Aggiorna nella libreria.

## Fatto nella 0.4.0
- [x] **Crea canzone**: da mp3 o video a .txt già a tempo. Voce e base separate (Demucs), parole con i tempi (Whisper turbo), note misurate dalla voce, sillabe divise per lingua, BPM e GAP calcolati, note d'oro automatiche, ritornello per Medley e anteprima, copertina e video.
- [x] Motore installato da StarVoice in una sua cartella (uv + Python 3.11), senza installazioni a mano; si disinstalla con un pulsante. Opzione scheda video NVIDIA.
- [x] Testo giusto facoltativo: incollato o cercato su LRCLIB; StarVoice prende i tempi dalla voce e le parole e gli a capo dal testo.
- [x] **Editor** delle canzoni: rullo delle note con mouse e tastiera, sillabe modificabili, note oro/libere/rap, dividi/unisci/aggiungi, a capo e unione righe, GAP, ascolto della riga con nota guida e solo voce, annulla/rifai, duetti (Tutti/Voce 1/Voce 2), salvataggio con copia .bak.

## Fatto nella 0.3.0
- [x] Nuovo nome: **StarVoice** (prima "Canta"), nuova icona con stella e microfono.
- [x] Menu principale a riquadri con effetti, spiegazione in basso, tasti freccia/Invio/Esc e suoni del menu.
- [x] Spiegazioni a fumetto su tutti i pulsanti, con il tasto rapido quando c'è.
- [x] Video **dietro le note** come in UltraStar (si può tornare a "sopra le note"), luce del video regolabile, comandi che spariscono mentre canti.
- [x] Schermata di partenza con copertina, titolo e pulsante grande; lampo dorato sui "Perfetto!".
- [x] Caratteri Outfit e Inter (licenza OFL), sfondo ad aurora, pannelli in vetro.

## Fatto nella 0.2.0
- [x] Prima apertura guidata: cartella, cantanti con nomi e microfoni, misura del silenzio (soglia), misura del ritardo con 6 bip.
- [x] Sentirsi in cuffia con eco, gestito dal programma.
- [x] Filtro karaoke per abbassare la voce del cantante anche senza tracce separate.
- [x] Anteprima della canzone passando sopra con il mouse (#PREVIEWSTART o circa a un terzo).
- [x] Ricerca automatica del ritornello (versione corta) e Medley di 5 canzoni con punteggio totale.
- [x] Record per canzone (classifica dei primi 10) e statistiche per cantante.

## Prossime versioni
- [ ] Crea canzone: duetti proposti in automatico (riconoscere due voci diverse), allineamento più fine delle sillabe, BPM con cambi di tempo.
- [ ] Editor: forma d'onda della voce sotto le note, intonazione cantata disegnata sopra (per correggere a colpo d'occhio), cambio BPM.
- [ ] Microsoft Store (firma gratis): segui `docs/STORE.md` (account gratuito, nome «StarVoice», 3 variabili su GitHub, poi invio del .msix). L'informativa sulla privacy va pubblicata sul sito.
- [ ] Idee da valutare: pubblicare sul forum la canzone creata con un clic; classifica online; caricamento delle canzoni create dalla community.
- [ ] Torneo (il Party con sfida, squadre ed eliminazione c'è già).
- [ ] **Coda di Crea canzone**: metti in fila più canzoni da creare e StarVoice le fa una dopo l'altra (per esempio di notte).
- [ ] Collegamento al forum: cercare e scaricare canzoni, classifiche.
- [ ] Firma digitale dei programmi (Windows/Mac) per evitare gli avvisi di sicurezza: SignPath ha detto no, resta il Microsoft Store.

## Prossime idee (quelle che nessuno ha) — in ordine
- [ ] **Il pubblico col telefono**: chi non canta inquadra il codice e diventa pubblico. Applausi ed emoji che volano sullo schermo, voto finale dell'esibizione migliore.
- [ ] **La canzone nella tua voce**: misurare fin dove arriva la voce di chi canta e alzare o abbassare la base apposta per lui.
- [ ] **Sfida il tuo fantasma**: durante il canto si vede la linea della propria esibizione migliore su quella canzone.
- [ ] **L'allenatore dopo la canzone**: consigli semplici ("sulle note alte cali un po'") e ripetizione rallentata della riga difficile.
- [ ] **Il video ricordo**: dalla webcam, un video breve dei momenti migliori con testo, punti e giudizi, pronto per WhatsApp.
- [ ] **La seconda voce**: melodia in armonia creata da sola, per cantare a due voci.
