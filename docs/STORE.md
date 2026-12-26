# StarVoice nel Microsoft Store

Nello Store StarVoice viene firmato da Microsoft: niente avviso «Windows ha protetto il PC» e aggiornamenti automatici per chi lo installa da lì.
Il pacchetto MSIX si crea da solo su GitHub (vedi `strumenti/msix/`): non va firmato, lo firma Microsoft dopo il controllo.

## Passi (una volta sola)

1. **Account sviluppatore (gratis)**: <https://storedeveloper.microsoft.com> › *Get started for free* › **Individual developer**. Accedi con un account Microsoft personale e verifica l'identità con un documento e un selfie.
2. **Prenota il nome**: in Partner Center › *Apps and games* › *New product* › **MSIX or PWA app** › nome `StarVoice` (se è già preso: `StarVoice Karaoke`).
3. **Copia i tre valori dell'identità**: nel prodotto › *Product management* › **Product identity**:
   - `Package/Identity/Name` (es. `12345UltraStarItalia.StarVoice`)
   - `Package/Identity/Publisher` (inizia con `CN=`)
   - `Package/Properties/PublisherDisplayName`
   Non sono segreti: compaiono dentro ogni pacchetto.
4. **Mettili su GitHub**: repository › *Settings* › *Secrets and variables* › *Actions* › scheda **Variables** › *New repository variable*, tre volte:
   - `MSIX_NOME` = Package/Identity/Name
   - `MSIX_EDITORE` = Package/Identity/Publisher
   - `MSIX_NOME_EDITORE` = Package/Properties/PublisherDisplayName
5. **Costruisci**: *Actions* › *Costruisci StarVoice* › *Run workflow*. In fondo alla pagina, in *Artifacts*, c'è **starvoice-microsoft-store** con il file `.msix`.
6. **Invia allo Store**: nel prodotto › *Start your submission*:
   - *Pricing and availability*: gratis, tutti i mercati.
   - *Properties*: categoria **Musica**; spunta che l'app accede a dati personali (il microfono) e metti il link all'informativa sulla privacy.
   - *Age ratings*: rispondi al questionario (niente violenza; c'è accesso a internet per i video di YouTube).
   - *Packages*: carica il file `.msix`.
   - *Store listings*: italiano e inglese, testi qui sotto; almeno una schermata (1920×1080).
   - *Submission options* › *Notes for certification*: il testo qui sotto.
7. Il controllo di Microsoft dura di solito pochi giorni. Le versioni dopo: nuovo `.msix` (il numero di versione deve crescere) › nuova submission.

## Testi della scheda

**Nome**: StarVoice

**Descrizione breve (IT)**: Il karaoke gratuito di UltraStar Italia: canta con note, testo e punteggio, anche in compagnia.

**Descrizione (IT)**
StarVoice è il karaoke gratuito della community UltraStar Italia. Apri le tue canzoni UltraStar (file .txt + mp3) e canta seguendo le note: il microfono riconosce la tua voce e ti dà i punti, riga per riga.

• Fino a 4 cantanti: sfida sulla stessa canzone o duetto.
• Microfoni USB, mixer a più canali, microfoni per PlayStation e il telefono come microfono, senza app.
• Video della canzone dietro le note, anche in diretta da YouTube.
• Party, Medley e Jukebox per le feste; coda con «chi canta» e telefono come telecomando.
• Gioca sulla TV senza cavi, dalla rete di casa.
• Profili per tutta la famiglia, con record, trofei e progressi.
• Impara a cantare: 29 lezioni con il microfono che ti corregge.
• La tua voce: estensione, progressi e canzoni adatte a te.
• Crea canzone: da un mp3 a un file karaoke a tempo, poi lo sistemi nell'editor.
• In italiano, inglese, francese, spagnolo e tedesco.

Le canzoni non sono incluse: StarVoice legge quelle che hai nelle tue cartelle. Aiuto e community: ultrastar.altervista.org

**Caratteristiche (una per riga, max 20)**
Karaoke con note, testo e punteggio
Fino a 4 cantanti, duetti e sfide
Telefono come microfono
Video da YouTube dietro le note
Party, Medley e Jukebox
Gioca sulla TV dalla rete di casa
Profili con record e trofei
Lezioni di canto con il microfono
Crea canzone da un mp3
5 lingue

**Parole chiave**: karaoke, UltraStar, cantare, microfono, canzoni, party, duetto, lezioni di canto

**Short description (EN)**: The free karaoke from UltraStar Italia: sing with notes, lyrics and scores, also with friends.

**Description (EN)**
StarVoice is the free karaoke from the UltraStar Italia community. Open your UltraStar songs (.txt + mp3 files) and sing along with the notes: the microphone recognises your voice and scores you line by line.

• Up to 4 singers: battle on the same song or duet.
• USB microphones, multi-channel mixers, PlayStation microphones and your phone as a microphone, no app needed.
• Song videos behind the notes, also streamed live from YouTube.
• Party, Medley and Jukebox for parties; queue with "who sings" and phone as a remote.
• Play on the TV without cables, over your home network.
• Profiles for the whole family, with records, trophies and progress.
• Learn to sing: 29 lessons with the microphone correcting you.
• Your voice: range, progress and songs that suit you.
• Create song: from an mp3 to a timed karaoke file, then fine-tune it in the editor.
• In Italian, English, French, Spanish and German.

Songs are not included: StarVoice reads the ones in your folders. Help and community: ultrastar.altervista.org

## Note per il controllo (Notes for certification)

StarVoice is a karaoke desktop app (Tauri/WebView2). No account or login is needed.
- runFullTrust: it is a classic desktop app that reads the user's song folders (.txt, .mp3, video) chosen by the user and writes recordings to Music\StarVoice.
- microphone: to recognise the singer's pitch and score the song (audio is processed on the PC and is never sent anywhere).
- webcam: optional, shows the singer behind the notes (never recorded or sent).
- internetClient: YouTube embedded videos (official player) and song covers.
- internetClientServer / privateNetworkClientServer: optional features "phone as microphone" and "play on the TV", which open a small server on the local network only, protected by a code shown on the PC.
To test: on first start choose any folder; you can use the built-in lessons ("Impara a cantare") without songs. Songs in UltraStar format can be downloaded from the UltraStar community.

## Informativa sulla privacy

Il testo completo (italiano e inglese) è in [`PRIVACY.md`](PRIVACY.md); per lo Store si può usare il link a quella pagina su GitHub. Versione breve:

**Informativa sulla privacy di StarVoice**

StarVoice è un programma gratuito di UltraStar Italia. Questa informativa spiega quali dati usa.

- **Microfono e webcam**: la voce serve per riconoscere le note e dare i punti; l'immagine della webcam (facoltativa) si vede solo sullo schermo. Audio e video vengono elaborati sul tuo PC e non vengono inviati a nessuno.
- **Registrazioni**: se attivi «Riascolta l'esibizione», la voce viene registrata sul tuo PC; la canzone dopo la sostituisce. I file salvati vanno nella cartella Musica › StarVoice e restano tuoi.
- **Profili, record e impostazioni**: restano sul tuo PC. Non c'è nessun account e niente viene caricato su server di UltraStar Italia.
- **Telefono come microfono e Gioca sulla TV**: funzionano solo nella rete di casa, tra i tuoi dispositivi, con un codice mostrato sul PC.
- **Internet**: StarVoice si collega a YouTube solo per mostrare i video (con il lettore ufficiale di YouTube, che segue l'informativa di Google) e, per «Crea canzone», scarica i componenti necessari. Non usa pubblicità né strumenti di tracciamento.
- **Registro (log)**: il programma annota errori e avvii sul tuo PC; lo invii tu solo se chiedi aiuto, e il nome utente del PC viene nascosto.

Per domande: ultrastaritalia@gmail.com
