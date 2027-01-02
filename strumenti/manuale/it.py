# Guida completa di StarVoice - testo italiano.
# Ogni capitolo: (id, icona, titolo, [(sottotitolo, [paragrafi])]).
# Nei paragrafi: **grassetto**, [Tasto] diventa un tasto, "- " all'inizio fa un elenco puntato.
CAPITOLI = [
 ("inizio", "⭐", "Benvenuto in StarVoice", [
  ("Che cos'è", [
   "StarVoice è il karaoke di **UltraStar Italia**: canti sulle canzoni UltraStar (un file .txt con testo e note, più l'mp3 e spesso il video) e il microfono capisce se prendi le note giuste. Più sei intonato e a tempo, più punti fai.",
   "Puoi cantare da solo o fino a 4 insieme, fare tornei con gli amici, imparare a cantare da zero, creare canzoni nuove dal tuo mp3 e correggerle nell'editor.",
  ]),
  ("Cosa ti serve", [
   "- Un PC con Windows.",
   "- Un microfono: va bene quello USB, quello per PlayStation, un microfono con mixer, oppure il **telefono** (senza app da installare).",
   "- Le canzoni UltraStar: le trovi sul forum di UltraStar Italia (ultrastar.altervista.org/forum).",
   "- Le cuffie non sono obbligatorie, ma aiutano: con le casse il microfono sente anche la musica.",
  ]),
  ("Il primo avvio", [
   "La prima volta StarVoice ti guida in **4 passi** (circa 2 minuti):",
   "- **Canzoni**: scegli la cartella dove tieni le canzoni. Altre cartelle le aggiungi dopo.",
   "- **Cantanti e microfoni**: quante persone cantano, i loro nomi e il microfono di ognuno. Qui c'è anche la **Prova la voce**, un piccolo gioco di un minuto che controlla che il microfono capisca bene le tue note.",
   "- **Silenzio**: stai zitto 3 secondi, così il programma impara il rumore della stanza.",
   "- **Ritardo**: il programma suona 6 bip e misura quanto ci mette la tua voce ad arrivare.",
   "Puoi rifare questi passi quando vuoi da **Impostazioni › Microfoni**.",
  ]),
 ]),
 ("menu", "🧭", "Muoversi nel programma", [
  ("Mouse, tastiera e joypad", [
   "Tutto si usa con il mouse, ma anche solo con la tastiera, comodo quando giochi dal divano:",
   "- [↑] [↓] [←] [→] muovi tra i riquadri e i pulsanti.",
   "- [Invio] scegli.",
   "- [Esc] torni indietro (dal menu principale chiede se vuoi uscire).",
   "- [F11] oppure [Alt]+[Invio] mettono o tolgono lo schermo intero, in qualsiasi momento.",
   "Fermati con il mouse sopra un pulsante: compare un fumetto che spiega a cosa serve e, se c'è, il suo tasto rapido.",
  ]),
  ("Il menu principale", [
   "- **Canta**: la tua libreria di canzoni.",
   "- **Medley**: ritornelli uno dopo l'altro, con il punteggio totale alla fine. Scegli tu quante canzoni (da 2 a 30), lingue, generi, anni ed edizioni, oppure solo preferiti, duetti o canzoni con il video. Se il .txt non indica il ritornello, lo trova il programma.",
   "- **Party**: sfide e tornei tra amici.",
   "- **Trofei e record**: i premi sbloccati e le classifiche.",
   "- **Impostazioni**, **Crea canzone**, **Impara a cantare**, **Come si gioca**.",
   "In alto a destra c'è l'avatar del profilo in uso: toccalo per cambiare chi canta.",
  ]),
  ("Modalità TV", [
   "In **Impostazioni › Modalità TV** il programma parte a schermo intero e tutto diventa più grande, per leggere bene da lontano.",
  ]),
  ("Lingua", [
   "StarVoice parla italiano, inglese, francese, spagnolo, tedesco ed esperanto. La cambi in **Impostazioni › Lingua**. I titoli e i testi delle canzoni non vengono mai tradotti.",
  ]),
 ]),
 ("canzoni", "📚", "Le canzoni e la libreria", [
  ("Le cartelle delle canzoni", [
   "StarVoice cerca le canzoni nelle cartelle che gli indichi. Ogni canzone è una cartella con dentro almeno il file **.txt** e l'audio (di solito **.mp3**); possono esserci anche il video, la copertina e lo sfondo.",
   "Aggiungi o togli cartelle da **Impostazioni › Cartelle** o dal pulsante **📁 Cartelle** della libreria. Se copi canzoni nuove, premi **↻ Aggiorna** per ritrovarle.",
  ]),
  ("Cercare e ordinare", [
   "- Scrivi nella ricerca per trovare una canzone: puoi cercare in artista e titolo, solo nell'artista o solo nel titolo.",
   "- Ordina per artista, per titolo, per le aggiunte più recenti, per anno o per i tuoi record.",
   "- Filtra per lingua, genere, edizione (per esempio SingStar Italian Party) e decennio.",
   "- **👥 Solo duetti** e **🎬 Solo con video** mostrano solo quelle canzoni.",
   "- Con **🔊 Anteprima** accesa, fermandoti su una copertina senti un pezzo della canzone.",
   "- Il ♥ aggiunge la canzone ai **preferiti** del tuo profilo.",
  ]),
  ("Coda e playlist", [
   "Con il **＋** sulla copertina metti la canzone in **coda**. Le canzoni della coda partono una dopo l'altra. Nel pannello **📋 Playlist** puoi cambiarne l'ordine, scegliere chi canta ognuna e salvarle come **playlist** da riusare un'altra volta.",
   "In **Opzioni di gioco › Playlist** scegli se a fine canzone si passa da soli alla prossima (dopo 10 secondi) o se ci si ferma.",
  ]),
  ("Controllo canzoni", [
   "Dalla libreria, **🩺 Controlla** cerca i problemi nei file delle tue canzoni: audio o video mancanti, note sovrapposte, canzoni doppie e altro. I risultati sono divisi in errori, avvisi e consigli; da ognuno puoi aprire la canzone nell'editor per sistemarla.",
  ]),
 ]),
 ("cantare", "🎤", "Cantare", [
  ("Prima di iniziare", [
   "Scelta la canzone, prima di partire puoi decidere quanti giocatori cantano, il microfono e il canale di ognuno, e la **difficoltà** di ogni giocatore:",
   "- **Facile**: va bene anche se sbagli di 2 semitoni (consigliata per cominciare).",
   "- **Media**: va bene se sbagli di 1 semitono.",
   "- **Difficile**: solo la nota giusta.",
   "Il microfono si accende da solo quando premi **▶ Inizia a cantare** (oppure [Invio]). Se vuoi provarlo prima, premi **🎙️ Prova il microfono** e guarda muoversi la barra del tuo volume. Se il testo parte subito, prima della musica c'è un conto alla rovescia per leggere la prima riga.",
  ]),
  ("Le note sullo schermo", [
   "Le barre che scorrono sono le note da cantare: **più sono in alto, più la nota è acuta**. Il tuo segno mostra dove sta la tua voce: quando è sulla barra, la nota si riempie del tuo colore.",
   "Non importa l'ottava: se canti la stessa nota più in alto o più in basso (per esempio una donna su una canzone di un uomo), vale lo stesso.",
   "- Le **note d'oro** valgono il doppio: quando le prendi brillano e fanno scintille.",
   "- Le **note libere** non danno punti: cantale come vuoi.",
   "- Le **note rap** sono più scure: si leggono ma non danno punti.",
   "La **pallina** (se accesa) salta da una sillaba all'altra e ti aiuta a seguire il ritmo.",
  ]),
  ("Il punteggio", [
   "Ogni canzone vale fino a **10.000 punti**: 9.000 per le note e 1.000 di bonus per le righe cantate bene. Alla fine di ogni riga compare un giudizio, fino a **Perfetto!**.",
   "A fine canzone vedi il punteggio, la precisione riga per riga e il tuo **livello**, da «Prova microfono» (sotto 2.000 punti) fino a «StarVoice!» (da 9.500 in su). Da lì puoi ricantarla, sceglierne un'altra a caso o tornare alla libreria.",
   "Il punteggio sta in basso a destra, subito sopra il testo; in **Opzioni di gioco › Punteggio** puoi spostarlo in alto.",
  ]),
  ("Tasti durante il canto", [
   "- [Spazio] pausa. Anche un clic sullo schermo di gioco mette in pausa, e un altro clic fa ripartire.",
   "- [R] ripeti la riga.",
   "- [←] indietro di 5 secondi.",
   "- [F] oppure [Alt]+[Invio] schermo intero.",
   "- [+] e [−] sincronia.",
   "- [Esc] torna alla libreria.",
   "Sulla barra in basso vedi le parti da cantare: cliccaci sopra per saltare in quel punto.",
  ]),
  ("Sincronia", [
   "Se il testo arriva prima o dopo la musica, correggi con i pulsanti della **Sincronia**: testo in anticipo → **+**, testo in ritardo → **−** (10 o 100 millisecondi alla volta). Poi **💾 Salva nel .txt** la scrive per sempre nel file della canzone (resta anche una copia .bak).",
  ]),
  ("Volume, velocità e schermo", [
   "- **🔊** volume generale e volume della musica. Se la canzone ha la voce del cantante separata, **🎙️ Voce** alza o abbassa solo quella.",
   "- **Velocità** 1×, 0,75× o 0,5×: rallenta la canzone per impararla.",
   "- Video piccolo, medio o grande, e la forma dell'area di gioco (tutto lo schermo, 16:9, 21:9 o 32:9, utile sugli schermi molto larghi).",
  ]),
  ("Con le casse, senza cuffie", [
   "Con le casse il microfono sente anche la musica, che potrebbe fare punti da sola. Premi **🎚️ Calibra** e stai zitto 8 secondi mentre suona la musica: il programma impara a ignorarla. Di solito però non serve: mentre canti StarVoice ascolta cosa arriva al microfono nelle parti senza note e impara da solo a ignorare la musica.",
  ]),
 ]),
 ("modi", "🎲", "Modi di gioco", [
  ("Dal menu principale", [
   "- **Medley**: ritornelli uno dopo l'altro, con il punteggio totale alla fine. Scegli tu quante canzoni e quali (vedi «Il menu principale»).",
   "- **A caso**: una canzone pescata a caso dalla libreria, per quando non sai cosa cantare.",
   "- **Jukebox**: le canzoni partono da sole, a caso, con video e testo ma senza punti. Musica di sottofondo per una festa: chi vuole canta.",
   "- **Duetti**: solo le canzoni a due voci, ognuno canta la sua parte.",
  ]),
  ("Dalle opzioni", [
   "- **Solo karaoke**: solo il testo grande, senza note né punti.",
   "- **Corta (ritornello)**: si canta solo il ritornello, circa un minuto e mezzo.",
  ]),
 ]),
 ("party", "🎉", "Party: sfide tra amici", [
  ("I giochi", [
   "- **⚔️ Sfida a turni** (2–8 cantanti, 1 microfono): ognuno canta da solo, a turno, una canzone diversa. Dopo i giri scelti vince chi ha più punti.",
   "- **👥 Squadre** (2–8 cantanti, 2–4 microfoni): da 2 a 4 squadre, basta un cantante per squadra; a ogni giro un cantante per squadra canta la stessa canzone, insieme, e i punti vanno alla squadra.",
   "- **🔥 Eliminazione** (3–8 cantanti, 1 microfono): a ogni giro tutti cantano la stessa canzone, uno alla volta. Chi fa meno punti esce; l'ultimo rimasto vince.",
  ]),
  ("Come si prepara", [
   "- Scegli il gioco.",
   "- Scrivi chi gioca. Nelle squadre, con ◀ e ▶ sposti un cantante nella squadra accanto.",
   "- Scegli i giri (da 1 a 5), le canzoni (tutte o solo di una lingua), la durata (ritornello o canzone intera) e la difficoltà.",
   "- Premi **🎉 Inizia il Party**.",
   "Prima di ogni turno puoi **🔀 cambiare canzone** o **⏭ saltarla**. Alla fine ci sono classifica, podio e coriandoli, e puoi rigiocare con gli stessi.",
  ]),
 ]),
 ("microfoni", "🎙️", "Microfoni", [
  ("Scegliere i microfoni", [
   "Da **Impostazioni › Microfoni** scegli quante persone cantano e, per ognuna, nome, microfono e **canale**. Con un mixer o una scheda audio a più canali, ogni microfono può essere un canale diverso dello stesso dispositivo.",
   "Parla in ogni microfono: la sua barra deve muoversi e accanto compare la nota. Se il microfono scelto non c'è, StarVoice ne prende uno libero; se ne colleghi uno nuovo, anche a canzone aperta, va da solo a chi non ne ha o a chi lo divide con un altro giocatore.",
  ]),
  ("Microfoni per PlayStation", [
   "I microfoni per PlayStation (blu e rosso, anche senza fili) funzionano senza installare niente: il PC li vede come **un solo microfono con due canali**, blu = canale 1, rosso = canale 2.",
   "Il passo più importante: in Windows apri le proprietà del microfono (Impostazioni › Sistema › Audio › Altre impostazioni audio › Registrazione), scheda **Avanzate**, e scegli un formato a **2 canali**. Con 1 canale i due microfoni si mescolano.",
   "Poi in StarVoice scegli 2 cantanti e premi **✨ Configura per me**. La guida completa, passo per passo, è nella pagina dei microfoni.",
  ]),
  ("Il telefono come microfono", [
   "Niente microfono? Usa il telefono, fino a 4 telefoni, senza installare app:",
   "- Collega il telefono allo stesso Wi-Fi del PC.",
   "- In **Impostazioni › Microfoni** premi **📱 Collega un telefono** e inquadra il codice.",
   "- La prima volta il telefono avvisa che la connessione non è privata: tocca «Avanzate» e poi «Procedi» (su iPhone «Mostra dettagli» e poi «Visita il sito»). È normale: il collegamento resta dentro casa tua.",
   "- Tocca «Tocca per iniziare» e permetti il microfono.",
   "Se Windows chiede il permesso per la rete, scegli «Consenti». Il telefono sente la voce un po' più tardi: se le note risultano sempre in ritardo, alza il **ritardo in più dei telefoni**.",
   "Il telefono può fare anche da **telecomando**: cerchi le canzoni, le metti in coda e muovi i menu.",
  ]),
  ("Le regolazioni", [
   "- **Soglia del microfono**: sotto questo volume i suoni vengono ignorati. Stando zitti, la barra del volume deve restare sotto la tacca bianca.",
   "- **Ritardo del microfono**: compensa il tempo tra la tua voce e quando il programma la sente. Si misura con i bip; con microfoni senza fili o mixer prova tra 150 e 250 millisecondi. In più StarVoice lo misura da solo mentre canti: se trova un ritardo migliore lo usa subito e a fine canzone lo salva.",
   "- **Sentirti in cuffia**: la tua voce passa nelle cuffie con un po' di eco, come al karaoke. Con le casse meglio di no, perché fischia.",
  ]),
 ]),
 ("opzioni", "⚙️", "Opzioni di gioco", [
  ("Cosa si può scegliere", [
   "In **Impostazioni › Opzioni di gioco** trovi tutte le scelte del canto in un posto solo. Valgono per tutte le canzoni, si salvano da sole e puoi cambiarle anche prima di cantare.",
   "- **Video**: dietro le note (riempie lo schermo, come in UltraStar) o sopra le note. **Luce del video** lo scurisce per leggere meglio.",
   "- **Giocatori**, **difficoltà**, **modalità** (con punteggio o solo karaoke) e **durata** (intera o ritornello).",
   "- **Pallina** che salta sulle sillabe e **webcam** (ti vedi in un riquadro mentre canti).",
   "- **Punteggio**: in basso, sopra il testo, oppure in alto.",
   "- **Playlist**: passa da sola alla prossima o si ferma.",
  ]),
  ("Video e audio da YouTube", [
   "Alcune canzoni hanno il link a un video YouTube (riga #VIDEOURL nel .txt): il video si guarda in diretta senza scaricarlo, così la canzone occupa meno spazio. Scegli se preferire il video sul PC, quello online, o mai online.",
   "Serve internet (circa 50–150 MB per canzone), possono comparire pubblicità di YouTube e alcuni video non si possono vedere fuori da YouTube: in quel caso canti con lo sfondo.",
   "Se in una cartella manca l'mp3, puoi far arrivare anche la musica da YouTube. Se la connessione rallenta o parte una pubblicità, note e punti si fermano e ripartono con il video.",
  ]),
  ("Riascolta l'esibizione", [
   "È spento finché non lo attivi tu. Se lo attivi, mentre canti StarVoice registra la voce di ogni microfono: a fine canzone premi **Riascolta** per sentirti sopra la musica e **Salva** per tenerla (va nella cartella Musica › StarVoice). La registrazione resta solo sul tuo PC e la canzone dopo la sostituisce. Non si registra nel Party, nel Jukebox e se cambi la velocità.",
  ]),
 ]),
 ("profili", "👤", "Profili, trofei e record", [
  ("I profili", [
   "Un profilo per ogni persona, con i suoi record, i progressi di Impara a cantare, i preferiti e le sue scelte di gioco. Con un solo profilo StarVoice entra sempre con quello; con due o più, all'avvio chiede **«Chi canta?»**.",
   "Come avatar puoi scegliere un disegno o una tua foto. Con un **PIN** di 4 cifre nessun altro può entrare nel tuo profilo, modificarlo o cancellarlo (così, per esempio, i bambini non cancellano i tuoi record).",
   "Restano in comune per tutti: cartelle delle canzoni, microfoni, ritardo e classifica generale.",
  ]),
  ("Copia dei tuoi dati", [
   "In **Profili › 💾 Salva una copia** metti in un file profili, record, trofei, preferiti, playlist e impostazioni. Ti serve per passare a un PC nuovo o per non perderli se reinstalli Windows. Con **📂 Ripristina da una copia** li rimetti. Le canzoni non sono nella copia: restano nelle loro cartelle.",
  ]),
  ("Trofei", [
   "Cantando sblocchi **23 trofei**: la prima canzone, 10, 50 e 100 canzoni, i punteggi alti, i duetti, il Medley, le canzoni in tre lingue, un'ora di canto, il Party, Crea canzone, l'editor e altri ancora. Nella pagina Trofei vedi quelli presi e quelli che mancano, con cosa serve per sbloccarli.",
  ]),
  ("Record e la tua voce", [
   "**Record e statistiche** mostra i risultati di ogni cantante e i 10 punteggi più alti. **La tua voce** mostra fin dove arriva la tua voce, come stai migliorando e le canzoni più adatte a te. Questi dati restano solo sul tuo PC.",
  ]),
 ]),
 ("impara", "🎓", "Impara a cantare", [
  ("Il percorso", [
   "Un corso passo passo per chi parte da zero, con il microfono che ti corregge mentre canti. Le lezioni sono divise in 7 livelli:",
   "- 🧘 Il corpo è il tuo strumento: postura, respiro e sostegno.",
   "- 🎵 Scopri la tua voce: note alte e basse, la tua voce sullo schermo, il test della voce.",
   "- 🎯 Stare sulla nota: copiare una nota e tenerla ferma, allenare l'orecchio.",
   "- 🎼 I primi vocalizzi: gli esercizi che fanno tutti i cantanti.",
   "- 🪜 Scale e salti: la scala Do Re Mi e i salti tra le note.",
   "- 🎭 Tempo ed espressione: ritmo, legato e staccato, piano e forte, dove respirare.",
   "- 🎤 Le prime canzoni: melodie vere.",
   "Ogni lezione si sblocca finendo la precedente. Se sei già pratico, **🔓 Sono già pratico: sblocca tutto**.",
  ]),
  ("Consigli", [
   "- Fai prima il **📏 test della voce**: gli esercizi vengono spostati sulle note comode per te.",
   "- Con **🎧 Ho le cuffie** il pianoforte suona insieme a te; senza cuffie prima ascolti, poi canti.",
   "- Il pulsante **🔥 Riscaldamento** scalda la voce prima di cantare.",
   "Gli esercizi seguono il metodo dei maestri di canto per principianti, ma non sostituiscono un insegnante: se senti dolore o fastidio alla gola, fermati e riposa la voce.",
  ]),
 ]),
 ("crea", "✨", "Crea canzone", [
  ("Cosa fa", [
   "Parti da un file audio o video (mp3, m4a, ogg, flac, wav, mp4, mkv, webm) e StarVoice crea da solo la canzone UltraStar: separa la voce dalla musica, riconosce parole e note, mette le sillabe a tempo, aggiunge le note d'oro e scrive il .txt. L'intonazione la misurano due modelli che si controllano a vicenda, e alla fine le note vengono pulite: pezzetti uniti e note brevissime fuori tonalità corrette. Poi la rifinisci nell'editor.",
  ]),
  ("Il motore (solo la prima volta)", [
   "Per ascoltare e capire la canzone StarVoice usa programmi di intelligenza artificiale gratuiti (Demucs, Whisper e altri). La prima volta li scarica in una sua cartella, senza toccare il resto del computer:",
   "- ci vogliono 15–40 minuti, a seconda della connessione;",
   "- servono circa 6 GB (circa 10 GB con la scheda video NVIDIA); puoi scegliere un altro disco se C: è pieno;",
   "- internet serve solo per installare, poi funziona anche senza;",
   "- con una scheda video NVIDIA recente la canzone si crea 5–10 volte più in fretta. Mentre lavora, accanto a ogni passo vedi «⚡ scheda video» o «🧮 processore».",
   "Il motore si toglie con **🗑️ Disinstalla il motore**: le canzoni create restano.",
  ]),
  ("Creare una canzone", [
   "- Trascina il file nel riquadro (o cliccaci per sceglierlo) e scrivi artista, titolo e anno. Con **🔍** accanto all'anno lo cerco io online.",
   "- Scegli la lingua (o lascia che la riconosca da sola) e, se serve, una seconda lingua. Ci sono 23 lingue, anche giapponese, coreano, cinese, russo e greco: nelle lingue asiatiche ogni carattere diventa una sillaba.",
   "- **Il testo** è la parte più importante: premi **🔎 Cerca il testo online** o incollalo tu. È la **scelta consigliata**: le parole saranno giuste e le righe andranno a capo dove vai a capo tu. Il **👂 testo sentito dalla voce** funziona, ma è meno preciso. **🔍 Confronta i due testi** mostra dove sono diversi.",
   "- Le righe tra parentesi quadre, tipo [Ritornello], vengono saltate.",
   "- Premi **✨ Crea la canzone**. Ci vogliono alcuni minuti: puoi lasciare il programma a lavorare.",
  ]),
  ("Più canzoni in coda", [
   "Mentre una canzone viene creata puoi già preparare le prossime: premi **➕ Prepara un'altra canzone**, scegli il file, scrivi artista e titolo, cerca il testo e scegli le opzioni come sempre, poi premi **➕ Metti in coda**.",
   "Le canzoni partono da sole, una dopo l'altra. Nella **📋 Coda delle canzoni** vedi quelle in attesa (con ↑ per anticiparle e ✕ per toglierle), quella in corso e quelle pronte, con 🎤 per cantarle, ✏️ per correggerle e 📁 per aprire la cartella. Se una non riesce, c'è la spiegazione e ↻ per rimetterla in coda.",
   "Se esci dalla pagina, la canzone in corso si ferma ma le altre restano in coda: quando torni premi **▶ Riprendi la coda**. **Annulla** ferma solo quella in corso. Vale anche se chiudi StarVoice o spegni il PC: la coda resta salvata e la canzone interrotta riparte da dove era arrivata (i passi già fatti non si rifanno). Le canzoni finite restano nell'elenco **🕘 Canzoni create** (anche dopo aver chiuso StarVoice), con ✏️ per riaprirle nell'editor quando hai tempo: diventano «✅ Controllata» quando le salvi. Nel menu, sul riquadro di Crea canzone, vedi quante sono ancora da controllare.",
  ]),
  ("Duetti e opzioni", [
   "Per un duetto scrivi **[P1]** (o **[P1: Nome]**) prima delle righe del primo cantante, **[P2]** per il secondo e **[Tutti]** per le righe cantate insieme. Il testo **tra parentesi tonde** diventa note libere (si vedono ma non danno punti) solo quando il motore è sicuro che lo canta il coro: Whisper non l'ha sentito, l'intonazione è confusa e il volume è basso. Nel dubbio resta normale; nell'editor puoi cambiarlo a mano.",
   "- **Separazione della voce**: normale, oppure migliore ma più lenta.",
   "- **Precisione**: veloce, consigliata o massima (molto più lenta).",
   "- Puoi aggiungere un video YouTube e una copertina, e scegliere dove salvare la canzone. Con **🔍 Cerca online** vedi le copertine trovate su internet e scegli quella che ti piace.",
  ]),
  ("Rifare una canzone che hai già", [
   "Con **📚 Parti da una canzone che hai già** StarVoice prende audio e testo di una canzone della libreria e rifà tempi e note. La nuova versione va in una cartella a parte: l'originale resta com'è.",
  ]),
  ("Il risultato", [
   "È una prima versione fatta da sola: ascoltala e sistema nell'editor le parole sbagliate e le note fuori posto. Le canzoni chiare vengono quasi perfette; rap e voci molto effettate hanno bisogno di più ritocchi.",
  ]),
 ]),
 ("editor", "✏️", "L'editor", [
  ("A cosa serve", [
   "Nell'editor correggi note, testo e tempi di una canzone. Lo apri dal ✏️ sulla copertina nella libreria, dal controllo canzoni o dopo Crea canzone.",
   "In alto ci sono titolo, artista, anno, lingua e video YouTube. **GAP** sposta tutta la canzone prima o dopo la musica; **BPM** di solito non si cambia.",
  ]),
  ("Ascoltare", [
   "- **▶ Ascolta la riga** ([Spazio]) e **⏩ Da qui in poi** ([Invio]).",
   "- Velocità 1×, 0,75× o 0,5× per sentire meglio.",
   "- **🔔 Suona le note**: mentre ascolti suona anche la nota scritta, per capire se è giusta.",
   "- **〰️ Mostra la voce**: la linea azzurra è la nota cantata davvero; le note devono starci sopra.",
   "- **🎙️ Solo voce**: senti solo il cantante (se la canzone ha la voce separata).",
  ]),
  ("Modificare", [
   "Clicca una sillaba per sceglierla e scrivi per correggerla. Lo spazio alla fine di una sillaba separa le parole.",
   "- Tipo di nota: normale, **⭐ oro**, libera o rap.",
   "- **✂️ Dividi** una nota in due sillabe, **🔗 Unisci** due note, **＋ Nota** ne aggiunge una.",
   "- **↵ A capo qui**, **⤵ Unisci righe** e le frecce ⇠ ⇢ per spostare il confine delle righe.",
   "- Nei duetti scegli per ogni riga chi canta: Voce 1, Voce 2 o Tutti, e dai un nome alle voci.",
   "- Trascina una nota per spostarla, tira il bordo destro per allungarla.",
  ]),
  ("Tasti dell'editor", [
   "- [←] [→] nota prima / dopo; [Pag↑] [Pag↓] riga prima / dopo.",
   "- [↑] [↓] nota più alta / più bassa.",
   "- [Maiusc]+[←] [→] sposta nel tempo; [Ctrl]+[←] [→] allunga / accorcia.",
   "- [Home] torna all'inizio della riga; [G] nota d'oro.",
   "- [Ctrl]+[Z] annulla; [Ctrl]+[S] salva.",
  ]),
 ]),
 ("tv", "📺", "Giocare sulla TV", [
  ("Senza cavi", [
   "La TV mostra StarVoice e suona la musica, il PC ascolta i microfoni. Da **Impostazioni › Gioca sulla TV**:",
   "- Sulla TV apri il **browser web** (sulle LG: tasto 🏠 del telecomando, poi «Browser web»). La TV deve essere sulla stessa rete del PC.",
   "- Nella barra in alto scrivi l'indirizzo che vedi sul PC, anche i due punti e il numero dopo.",
   "- Scrivi il codice: basta la prima volta.",
  ]),
  ("Consigli", [
   "- Come microfoni usa i telefoni o quelli collegati al PC.",
   "- Sul telecomando: frecce e OK per muoverti, «Indietro» per tornare.",
   "- La TV aggiunge un po' di ritardo: sulla TV apri Impostazioni › Microfoni e premi «Misura il ritardo».",
   "- Lascia StarVoice aperto sul PC, anche ridotto a icona.",
   "Se la TV non apre l'indirizzo, di solito è il firewall di Windows: scegli «Consenti» nella finestra «Sicurezza di Windows» e controlla che la rete del PC sia «Privata».",
  ]),
 ]),
 ("video", "🎬", "Video vecchi e spazio", [
  ("Video da convertire", [
   "Alcune canzoni hanno video in formati vecchi (AVI, DivX, MPG) che il programma non sa mostrare. StarVoice li converte in MP4 una volta sola. Puoi mettere il video convertito nella **cartella della canzone** (consigliato: funziona anche in UltraStar, il .txt viene aggiornato e resta una copia .bak) o in una cartella di StarVoice, senza toccare i file della canzone.",
   "La prima volta serve il convertitore **ffmpeg**, gratuito, che StarVoice scarica solo nella sua cartella.",
  ]),
  ("Spazio video", [
   "In **Impostazioni › Spazio video** vedi quanto spazio occupano il convertitore e i video convertiti, e puoi cancellarli. Non si rovina niente: se servono di nuovo, il video si riconverte da solo.",
  ]),
 ]),
 ("aiuto", "🩺", "Aggiornamenti e assistenza", [
  ("Aggiornamenti", [
   "All'avvio StarVoice controlla se c'è una versione nuova. Se c'è, compare un avviso: **⬆️ Aggiorna e riavvia** la installa, **📋 Novità** mostra cosa cambia (anche nelle versioni che hai saltato), **Più tardi** rimanda.",
  ]),
  ("Assistenza", [
   "Se qualcosa non funziona, in **Impostazioni › Assistenza** premi **💾 Salva il log sul Desktop**. Il log è il registro di cosa fa il programma e degli errori; non contiene password né il tuo nome utente di Windows.",
   "Poi apri un messaggio sul forum ultrastar.altervista.org, nella sezione di StarVoice, allega il file e scrivi cosa stavi facendo quando è successo il problema.",
   "Nella stessa pagina ci sono due **suoni di prova** per controllare che l'audio funzioni.",
  ]),
  ("La tua privacy", [
   "La tua voce non viene mai inviata su internet: il microfono serve solo a dare i punti. Profili, record e registrazioni restano sul tuo PC.",
  ]),
 ]),
 ("problemi", "🛠️", "Se qualcosa non va", [
  ("Il microfono non mi sente", [
   "Controlla in **Impostazioni › Microfoni** di aver scelto il microfono giusto e che la sua barra si muova quando parli. Controlla anche che Windows permetta l'uso del microfono (Impostazioni › Privacy › Microfono). Se la barra si muove poco, rifai la misura del silenzio.",
  ]),
  ("Le note risultano sempre in ritardo", [
   "Di solito StarVoice lo corregge da solo dopo una decina di secondi di canto, e a fine canzone salva il ritardo giusto. Se non basta, rifai la misura del **ritardo** (Impostazioni › Microfoni) o alzalo a mano. Con i telefoni alza il ritardo in più dei telefoni.",
  ]),
  ("Il testo non è a tempo con la musica", [
   "È la canzone: usa la **sincronia** con [+] e [−] mentre canti, poi **💾 Salva nel .txt**.",
  ]),
  ("La musica fa punti da sola", [
   "Usi le casse: premi **🎚️ Calibra** prima di cantare, oppure usa le cuffie. Puoi anche alzare la soglia del microfono.",
  ]),
  ("Con i microfoni per PlayStation si muovono tutte e due le barre", [
   "In Windows il microfono è impostato a 1 canale: mettilo a **2 canali** (vedi il capitolo «Microfoni»).",
  ]),
  ("Non sento niente", [
   "In **Assistenza** premi i suoni di prova. Se non senti nessuno dei due, in Windows apri Impostazioni › Sistema › Audio › Mixer volume, cerca StarVoice (o «Microsoft Edge WebView2») e controlla che il volume non sia a zero. Poi riapri StarVoice.",
  ]),
  ("Una canzone non compare", [
   "Controlla che la sua cartella stia dentro una delle cartelle delle canzoni e premi **↻ Aggiorna** nella libreria. Il **🩺 Controllo canzoni** ti dice se nel file c'è qualcosa che non va.",
  ]),
  ("Non ho trovato la risposta", [
   "Scrivi sul forum di UltraStar Italia allegando il log (vedi «Aggiornamenti e assistenza»): ti aiutiamo volentieri.",
  ]),
 ]),
]
