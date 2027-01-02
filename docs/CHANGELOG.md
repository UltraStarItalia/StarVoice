# StarVoice — novità di ogni versione

## 0.8.29 — 2 gennaio 2027

### Editor
- ↩️ L'editor torna **da dove l'hai aperto**: se l'apri da Crea canzone, con ← o Esc torni a Crea canzone; dal Controllo canzoni torni al controllo; dalla libreria torni alla libreria.

## 0.8.28 — 2 gennaio 2027

### Lingue
- 🟩 StarVoice ora parla anche **Esperanto**: tutto il programma e la Guida completa. Si sceglie dalla finestra della lingua, con la bandiera verde dell'esperanto.

### Crea canzone
- 🌍 Più lingue per la voce: ora sono 23. Nuove: **giapponese, coreano, cinese, russo, ucraino, greco, turco, svedese, norvegese, danese, finlandese, ceco, ungherese e croato**. Nelle lingue asiatiche ogni carattere diventa una sillaba e le parole si scrivono attaccate; russo, ucraino, greco, giapponese (kana) e coreano vengono letti anche in lettere latine per mettere le sillabe a tempo.

### Correzioni
- 🇳🇱 La bandiera **olandese** era disegnata male (lasciava dei bordi vuoti): ora è giusta. Sistemate anche tedesca e polacca, e aggiunte le bandiere delle nuove lingue.

## 0.8.27 — 2 gennaio 2027

### Crea canzone
- 🕘 Nuovo elenco **Canzoni create**: le canzoni finite restano lì anche dopo aver chiuso StarVoice, con ✏️ per riaprirle nell'editor, 🎤 per cantarle, 📁 per la cartella e ✕ per toglierle dall'elenco (la canzone resta sul disco). Ognuna è «⏳ Da controllare» finché non la salvi nell'editor, poi diventa «✅ Controllata»; c'è anche il filtro «Solo da controllare». Nel menu, sul riquadro di Crea canzone, vedi quante sono ancora da controllare. (Idea di un tester, come in UltraStarCreatorTool.)

## 0.8.26 — 2 gennaio 2027

### Crea canzone
- 🎶 Il testo **tra parentesi tonde** diventa **note libere** (si vedono ma non danno punti, niente note d'oro) solo quando è chiaramente il coro, es. «in doubt **(always be in)**». Per ogni pezzo tra parentesi il motore guarda tre indizi della voce principale: Whisper l'ha sentito, l'intonazione è chiara, il volume è normale. Basta un indizio e resta normale (es. «(Woa h-oh)» o «(thing that gets to me)» cantati dalla cantante): nel dubbio non cambia niente, e nell'editor si può rendere libero a mano. Una parentesi dimenticata vale solo fino a fine riga.

## 0.8.25 — 2 gennaio 2027

### Correzioni
- 🔧 **Crea canzone non partiva** con la scheda video: il motore cercava onnxruntime-gpu 1.20.1, che non esiste. Ora usa la 1.20.2.
- 🛟 Se la preparazione della scheda video per tutti i passi non riesce, la canzone si crea lo stesso (quei passi vanno col processore) e la volta dopo si riprova, invece di fermarsi con un errore.

## 0.8.24 — 2 gennaio 2027

### Crea canzone: note più giuste
- 🎯 **Intonazione più sicura**: oltre a FCPE ora la misura anche **RMVPE**, un secondo modello molto usato per il canto. Dove sono d'accordo si usa la media; dove uno dei due sbaglia di un'ottava vince quello che segue la melodia intorno. Se i due non vanno d'accordo quasi mai, resta FCPE come prima. Le note di GAME un'ottava sopra o sotto la voce vengono riportate all'ottava giusta. La prima volta il motore scarica il nuovo modello.
- 🧹 **Note più pulite**: i pezzetti «~» della stessa altezza dentro una sillaba diventano una nota sola; il motore trova la tonalità della canzone e, solo se è chiara, porta nella scala le note brevissime fuori tonalità in mezzo a note giuste (di solito un errore di mezzo tono). I passaggi cromatici voluti restano.
- ⏱️ **Tempi nel log**: quanto è durato ogni passo (voce, parole, sillabe, note…), la tonalità trovata e quante note sono state corrette.

## 0.8.23 — 2 gennaio 2027

### Crea canzone
- 🖼️ Accanto alla copertina c'è **🔍 Cerca online**: mostra le copertine trovate su iTunes (grandi, 1000×1000) e su MusicBrainz (Cover Art Archive), con album e anno. Clicchi quella che ti piace e viene scaricata quando la canzone viene creata. Se non si scarica, la canzone si crea lo stesso, senza copertina.
- 🔢 Il conto della coda in alto era sbagliato (la quarta di quattro diceva «4 / 3»): ora dice «4 / 4» e si aggiorna se aggiungi canzoni mentre lavora.

## 0.8.22 — 2 gennaio 2027

### Crea canzone
- 🔍 Accanto all'**Anno** c'è un pulsante che lo **cerca online** da artista e titolo: prima su MusicBrainz (l'anno della prima uscita), se no su iTunes. Se la canzone è uscita più volte (raccolte, ristampe) prende l'anno più vecchio.

## 0.8.21 — 2 gennaio 2027

### Crea canzone più veloce con la scheda video
- ⚡ Con la scheda video NVIDIA ora usano la scheda **tutti** i passi: anche la separazione migliore (RoFormer), le **sillabe a tempo** e le **note**, che prima andavano solo con il processore. Il risultato è lo stesso, cambia solo la velocità. La prima volta il motore scarica un pezzo in più (circa 200 MB).
- 🔧 Whisper (le parole) ora trova le librerie della scheda video che arrivano con PyTorch: prima in alcuni PC ripiegava sul processore senza dirlo.
- 🛟 Se la scheda video si ferma (per esempio memoria piena), quel passo continua da solo con il processore.
- 💾 **La coda si salva**: se chiudi StarVoice o spegni il PC con delle canzoni in coda, alla riapertura le ritrovi in Crea canzone con «▶ Riprendi la coda». Quella interrotta è segnata «⏸️ Interrotta» e riparte da dove era arrivata: i passi già fatti (voce separata, parole, sillabe) non si rifanno.
- 📁 La cartella della canzone creata ora si chiama «Artista - Titolo **(StarVoice)**», così si riconosce subito. I file dentro restano «Artista - Titolo». Rifacendo una canzone già «(StarVoice)», la nuova va in «(StarVoice 2)» e l'originale non si tocca.
- 👀 **A video** accanto a ogni passo vedi «⚡ scheda video» o «🧮 processore», e sotto l'orologio il nome della scheda. Le stesse informazioni finiscono nel **log**.

## 0.8.20 — 2 gennaio 2027

### Canto
- 🖱️ Mentre canti, un **clic sullo schermo** (note, testo o video) mette in **pausa**; un altro clic fa ripartire. I pulsanti e i menu funzionano come prima.

## 0.8.19 — 2 gennaio 2027

### Medley
- ⌨️ Nella finestra del Medley **Invio** fa partire il medley ed **Esc** la chiude.

## 0.8.18 — 1 gennaio 2027

### Medley a scelta
- 🎶 Scegliendo **Medley** si apre una finestra: **quante canzoni** (da 2 a 30), **lingue**, **generi**, **anni** ed **edizioni**, oppure solo **preferiti**, **duetti**, canzoni **con il video** o con il ritornello indicato nel .txt. Vedi subito quante canzoni vanno bene; poi le pesco a caso. Le scelte restano salvate per la prossima volta.

### Microfoni più furbi
- 🎯 **Ritardo misurato mentre canti**: StarVoice confronta la tua voce con le note e, se il microfono arriva in ritardo (microfoni senza fili, mixer, telefono), lo corregge da solo durante la canzone. A fine canzone salva il ritardo giusto nelle impostazioni.
- 🔊 **Musica delle casse ignorata da sola**: nelle parti senza note il programma ascolta cosa sente il microfono e impara a non dare punti alla musica che rientra dalle casse, anche senza premere «Calibra».
- 🎙️ **Microfoni assegnati da soli**: se il microfono scelto non è collegato, ne prende uno libero; se ne attacchi uno nuovo, anche a canzone aperta, va da solo al giocatore che non ne ha o che lo divideva con un altro.

### Guida
- Aggiornati i capitoli Modi di gioco, Microfoni e «Se qualcosa non va», in tutte le lingue.

## 0.8.17 — 1 gennaio 2027

### Crea canzone
- 📋 **Coda delle canzoni**: mentre una canzone viene creata, con **➕ Prepara un'altra canzone** compili la prossima (file, artista, titolo, testo, opzioni) e la **metti in coda**. Partono da sole una dopo l'altra.
- Nell'elenco vedi quelle in attesa (↑ per anticiparle, ✕ per toglierle), quella in corso con la percentuale e quelle pronte, con 🎤 Prova, ✏️ Editor e 📁 Cartella. Se una non riesce c'è la spiegazione semplice e ↻ per rimetterla in coda, e la coda va avanti con le altre.
- Se esci dalla pagina la canzone in corso si ferma, ma la coda resta salvata: quando torni premi **▶ Riprendi la coda**. **Annulla** ferma solo quella in corso.
- Con una canzone sola non cambia niente: alla fine c'è la solita schermata «Canzone pronta!».

## 0.8.16 — 1 gennaio 2027

### Guida completa
- 📌 La barra in alto (titolo, **🏠 Menu**, **🖨️ Stampa**) e la ricerca restano **ferme**: scorre solo il testo, così il pulsante per tornare indietro è sempre a portata di mano.

## 0.8.15 — 1 gennaio 2027

Correzioni dalle prove di un tester.

### Canto
- 🎤 **Note rap (R e G)**: ora sono più scure, sia le barre sia il testo, e **non danno punti**, come in USCE. Servono per esempio per parole che si vedono ma non si cantano.
- ⏳ Se il testo parte subito (nei primi 2,5 secondi), prima della musica c'è un **conto alla rovescia** per leggere la prima riga.
- 🏅 Il **punteggio** sta in basso a destra, subito sopra il testo, dove guardano gli occhi. In **Opzioni di gioco › Punteggio** puoi rimetterlo in alto.
- 🎙️ «Attiva microfono» diventa **«Prova il microfono»**: i microfoni si accendono comunque da soli quando inizi a cantare, il pulsante serve solo a provarli prima.

### Party
- ⚠️ Se manca qualcosa, premendo «Inizia il Party» l'errore compare **bene in vista**, in un riquadro rosso, e il pulsante trema (prima era una scritta piccola che poteva restare fuori dallo schermo).
- 👥 Nelle **Squadre** basta **un cantante per squadra** (prima ne servivano almeno 4 in tutto).
- I nomi lasciati vuoti non spostano più i cantanti nella squadra sbagliata.

### Crea canzone
- Quando la creazione non riesce, al posto delle righe tecniche in inglese c'è una **spiegazione semplice** di cosa è successo e cosa fare. Il testo tecnico va nel log e resta in «Dettagli per l'assistenza».

## 0.8.14 — 1 gennaio 2027

### Guida completa
- 📖 Nuova **Guida completa** dentro il programma: 16 capitoli con tutte le funzioni di StarVoice (canto, libreria, Party, microfoni e telefono, opzioni, profili e trofei, Impara a cantare, Crea canzone, editor, TV, video, aggiornamenti e assistenza) e una sezione «Se qualcosa non va».
- In italiano, inglese, francese, spagnolo e tedesco, segue la lingua del programma.
- 🔎 Ricerca con le parole evidenziate, indice dei capitoli sempre visibile e pulsante **🖨️ Stampa** per stamparla o salvarla in PDF.
- Si apre da «Come si gioca» › **📖 Guida completa**, con il tasto **F1** nel menu e da Assistenza › **📖 Guida**.

## 0.8.13 — 31 dicembre 2026

### Crea canzone
- 📝 **Il riquadro del testo è sempre aperto**: prima era nascosto e bisognava aprirlo, ma il testo giusto è quello che fa riuscire bene la canzone.
- ⭐ Il «Testo online o incollato» è segnato come **scelta consigliata** (è già scelto all'inizio); il «Testo sentito dalla voce» funziona, ma è meno preciso.

## 0.8.12 — 31 dicembre 2026

### Editor
- ✅ **Via «automatico, da controllare» dopo il controllo**: le canzoni fatte con Crea canzone hanno `#CREATOR:StarVoice (automatico, da controllare)`. Quando le salvi dall'editor la scritta tra parentesi sparisce e resta `#CREATOR:StarVoice`.

## 0.8.11 — 31 dicembre 2026

### Canto
- ⏩ **Cambio riga in tempo nelle canzoni con le righe attaccate**: prima la riga finita restava sullo schermo ancora 3 battute anche se la riga dopo era già cominciata, e le prime sillabe arrivavano prima della pagina nuova. Ora, se la riga dopo comincia subito, la pagina cambia appena finisce l'ultima nota (al massimo 1 battuta prima della riga nuova).

## 0.8.10 — 31 dicembre 2026

### Canto
- 🖼️ **La copertina non viene più tagliata**: quando una canzone non ha il video e usa la copertina (quadrata), ora si vede intera al centro, con dietro la stessa immagine ingrandita e sfocata. Le immagini di sfondo larghe (16:9) continuano a riempire tutto lo schermo.

## 0.8.9 — 31 dicembre 2026

### Aggiornamenti
- 📋 **Pulsante «Novità» nell'avviso di aggiornamento**: mostra cosa cambia con la nuova versione. Se hai saltato qualche versione, le vedi tutte, dalla tua a quella nuova. Le novità arrivano da GitHub, quindi serve internet.

## 0.8.8 — 31 dicembre 2026

### Crea canzone ed editor
- 🔤 **I .txt ora passano il controllo del sito senza avvisi su spazi e cambi riga**: lo spazio tra le parole va davanti alla parola dopo (« parola», come nei vecchi editor UltraStar) e il «-» del cambio riga si calcola con la stessa regola del controllo .txt di ultrastar.altervista.org. Vale per Crea canzone e per i salvataggi dell'editor.

## 0.8.7 — 31 dicembre 2026

### Crea canzone
- ⭐ **Note d'oro più sensate**: prima venivano messe sulle note un po' più lunghe, anche in mezzo alla riga e due attaccate. Ora vanno solo sulle note tenute davvero (molto più lunghe delle altre della riga), di preferenza alla fine della riga o prima di una pausa, al massimo una per riga. Le righe che si ripetono (il ritornello) hanno l'oro sempre sulla stessa sillaba.

### Canto
- 🎚️ **Volume della musica e della voce separati**: nelle canzoni con voce e base separate, abbassare la musica ora abbassa solo la base e lascia la voce del cantante com'è (prima abbassava tutto). Il cursore 🎙️ Voce continua a regolare solo la voce, e in queste canzoni c'è anche il cursore 🔊 generale, che alza e abbassa tutto insieme.

## 0.8.6 — 31 dicembre 2026

### Crea canzone
- ✂️ **L'ultima parola di ogni riga non si allunga più troppo**: prima la nota durava anche durante l'eco (il riverbero che resta nella voce separata), a volte fino alla riga dopo, e il testo successivo compariva in ritardo. Ora la nota finisce quando il volume della voce scende a metà, cioè quando il cantante smette davvero.
- ↩️ Il cambio di riga ora arriva al massimo 0,4 secondi dopo la fine della riga, così il testo della riga dopo si legge prima di doverlo cantare.

## 0.8.5 — 31 dicembre 2026

### Editor
- ⏸ **Pausa vera**: «Ascolta la riga» ora mette in pausa e, premendo di nuovo, riparte da dove ti eri fermato (prima ripartiva dall'inizio della riga). Il nuovo pulsante ⏮ (o il tasto Home) torna all'inizio della riga.
- 🟡 **Cursore da spostare col mouse**: clicca sullo spazio vuoto della riga, o sulla striscia in basso, e il cursore giallo va lì; puoi anche trascinarlo dalla maniglia in alto. Premi Play e senti l'audio da quel punto (anche «Da qui in poi»). Se la musica sta già suonando, salta subito lì.

## 0.8.4 — 31 dicembre 2026

### Sicurezza
- 📺 **Gioca sulla TV più sicuro**: il codice ora ha 6 cifre; dopo 3 tentativi sbagliati bisogna aspettare (sempre di più, fino a 5 minuti) e dopo 8 il codice cambia da solo. I tentativi sbagliati finiscono nel log. Nuovo link «Scollega tutte le TV»: le TV già entrate dovranno rimettere il codice.
- 📁 Dalla TV si possono aprire solo le canzoni delle cartelle scelte sul PC, e dalla TV non si possono più cambiare gap, video o file delle canzoni.

### Correzioni
- 🔤 Salvando dall'editor (o cambiando gap e intestazione) un .txt vecchio in Windows-1252 resta in Windows-1252: gli accenti non si rovinano più negli altri programmi. I file UTF-8 restano UTF-8 (con la riga `#ENCODING` giusta).
- 🎤 Se un microfono si stacca mentre canti, compare un avviso (e la canzone non salta più nel Jukebox). Se il microfono salvato non c'è, StarVoice avvisa e usa quello predefinito; avvisa anche se due giocatori usano lo stesso microfono e lo stesso canale.
- 🗂️ **Canzoni spostate**: se sposti o rinomini una cartella di canzoni, record, preferiti, playlist e profili si ricollegano da soli alla nuova posizione.
- 🧠 Crea canzone: se la scheda video non ce la fa, la separazione della voce riprova da sola con il processore. Dopo un errore del motore si può subito ripartire, senza riavviare StarVoice.

### Novità
- 🔎 La ricerca non bada agli accenti: «perche» trova «Perché» (libreria, Controllo canzoni e «Parti da una canzone che hai già»).
- 🎼 **Filtri per genere, edizione e decennio** nella libreria (compaiono solo se le canzoni hanno #GENRE, #EDITION o #YEAR).
- ⏹️ Supporto a **#END**: la canzone finisce al punto indicato nel .txt, come in UltraStar Deluxe.
- 💾 **Copia dei tuoi dati** (Impostazioni › Profili): salva in un file profili, record, trofei, preferiti, playlist e impostazioni, e ripristinali su un PC nuovo.
- 🔁 «Parti da una canzone che hai già»: se la canzone ha già voce e base separate, StarVoice le usa e salta la separazione (molto più veloce).
- 🛡️ Telefono e TV: se dopo un po' non si collega niente, StarVoice spiega come permettere StarVoice nel firewall di Windows.
- 🔘 Pulsanti tutti alti uguali, con icona e testo centrati, in tutto il programma.

## 0.8.3 — 31 dicembre 2026

### Correzioni
- 🧠 Crea canzone si fermava alla fine con «No module named 'requests'»: a faster-whisper mancava una libreria (le versioni nuove di huggingface_hub non la portano più). Ora si installa, e chi ha già il motore viene sistemato da solo alla prossima canzone (pochi secondi, serve internet). In più il controllo di Whisper si fa all'inizio: se qualcosa non va, l'errore arriva subito e non dopo mezz'ora.

### Novità
- 📚 **Rifare una canzone che hai già**: in Crea canzone, «Parti da una canzone che hai già» prende l'mp3, il titolo, la copertina e il testo dal .txt di una canzone della libreria (anche i duetti) e rifà sillabe a tempo e note. La nuova versione va nella cartella «Artista - Titolo (StarVoice)»: l'originale non viene toccato. Per piccole correzioni resta l'editor (✏️ nella libreria).
- 📁 **Motore dove vuoi**: prima di installarlo si può scegliere un altro disco o un'altra cartella (per esempio se C: è quasi pieno). StarVoice ci crea la cartella `StarVoice-motore`, mostra lo spazio libero e avvisa se non basta. Per spostarlo dopo: disinstalla e reinstalla.
- ⏱️ Crea canzone: oltre al tempo passato mostra quanto manca (si aggiorna man mano) e l'ora in cui finisce, già dal 2%.

## 0.8.2 — 31 dicembre 2026

### Correzioni
- 📶 Avanzamento dell'installazione: i GB scaricati venivano contati due volte su alcuni PC Windows (il traffico passa anche dalle schede di rete virtuali). Ora conta solo la scheda di rete principale, e il numero dei GB scaricati non supera mai il totale.
- 🎵 Crea canzone: cliccando sul riquadro non si apriva più la finestra per scegliere l'mp3, la copertina o la cartella (errore della 0.8.1). Ora si apre di nuovo.

## 0.8.1 — 31 dicembre 2026

### Novità
- 📶 **Installazione del motore con avanzamento**: una barra mostra quanto è stato scaricato, la percentuale, la velocità e il tempo che manca (circa).

### Correzioni
- 🧠 Il modello delle parole (Whisper) non si scaricava: StarVoice cercava un nome sbagliato su Hugging Face e riceveva «401 Unauthorized». Ora il nome del modello è scritto nel programma.

## 0.8.0 — 30 dicembre 2026

### Novità
- ⬆️ **Aggiornamento automatico**: quando si apre, StarVoice guarda su GitHub se è uscita una versione nuova, la scarica in sottofondo e controlla che sia firmata da UltraStar Italia. Quando è pronta, il menu propone «Aggiorna e riavvia» (oppure «Più tardi»). Non riguarda la versione del Microsoft Store, che si aggiorna dallo Store. Come funziona e come si prepara la chiave delle firme: `docs/AGGIORNAMENTI.md`.

### Da sapere
- Chi ha una versione precedente installa a mano la 0.8.0 una volta sola: da lì in poi gli aggiornamenti arrivano da soli.

## 0.7.1 — 30 dicembre 2026

### Correzioni
- 📥 **Installazione del motore**: se Windows, il firewall o l'antivirus bloccano gli scaricamenti di Python (errore «WinError 10013»), i modelli si scaricano con curl, che è già dentro Windows. Anche Demucs e Whisper ora passano da qui. Se un file resta a metà, al nuovo tentativo riparte da dove era.
- 🎤 **Microfoni USB deboli**: molti microfoni dicono di avere due canali ma ne usano uno solo; prima venivano mescolati e la voce arrivava a metà. Ora si usa il canale dove c'è la voce. In più c'è il **volume automatico** per i microfoni del PC: se la voce arriva debole viene alzata (fino a 8 volte) senza alzare il rumore di fondo. Il telefono non cambia.
- 🔊 **Prova dell'audio** in Assistenza: due suoni di prova per capire se l'audio di StarVoice arriva alle casse, con i dati che finiscono nel log. Se l'audio resta bloccato, adesso viene scritto nel log.

## 0.7.0 — 28 dicembre 2026

### Novità in Crea canzone
- 🎯 **Sillabe a tempo con l'aligner**: ogni sillaba del testo viene messa sulla voce ascoltandola lettera per lettera (modello di Tune Studio). Prima i tempi venivano da Whisper e le sillabe erano divise in parti uguali.
- 🎵 **Note più giuste**: l'intonazione si misura con **FCPE**, una rete fatta per il canto, e le note si trovano con **GAME** di openvpi, riga per riga. Meno errori di ottava e meno note "ballerine"; i vocalizzi su una sillaba diventano due note con "~".
- 👂 **Due testi affiancati**: a sinistra il testo online o incollato, a destra quello sentito dalla voce (pulsante «Ascolta la voce»). «Confronta i due testi» colora le parole diverse; scegli quale usare. La voce separata e le parole restano pronte, così poi la creazione è più veloce.
- ✨ **Separazione migliore facoltativa** (Mel-Band RoFormer): molto più pulita con voci sovrapposte e cori, più lenta. Il modello (464 MB) si scarica la prima volta che la scegli.
- 👥 **Duetti**: nel testo scrivi `[P1]` o `[P1: Nome]`, `[P2]` e `[Tutti]` prima delle righe (oppure `P1:` all'inizio della riga): il .txt esce già come duetto, con i nomi.
- 🌍 **Canzoni in due lingue**: nuova scelta «Seconda lingua». Ogni frase viene riconosciuta nella sua lingua (Whisper altrimenti la traduceva) e divisa in sillabe con le regole giuste.
- 🇬🇧 **Sillabe inglesi come si cantano**: la "e" muta non fa sillaba ("time", "love"), "-es" e "-ed" solo dopo certi suoni ("wish-es", "want-ed"), le parole corte si dividono ("ba-by", "o-ver"). In italiano la vocale iniziale si stacca ("a-mo-re").
- 🔢 I numeri nel testo si leggono come si cantano ("12" → "dodici") per metterli a tempo.

### Da sapere
- Il motore va **aggiornato** (pulsante «Installa il motore»): riparte da dove era e scarica circa 1,7 GB di modelli nuovi.
- L'aligner e GAME sono gratuiti **solo per uso non commerciale** (StarVoice è gratuito, quindi va bene). Licenze nel `README.md`.
- Se un modello manca o non va, Crea canzone usa il metodo di prima, senza fermarsi.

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
