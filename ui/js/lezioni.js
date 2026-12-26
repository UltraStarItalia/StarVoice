/* StarVoice · Impara a cantare: il percorso delle lezioni.
 * Ogni lezione è una serie di passi. Tipi di passo:
 *  spiega      testo del maestro (paragrafi, punti, consiglio, attenzione)
 *  guida       azioni a tempo (rilassamento, postura)
 *  respiro     respirazione guidata (inspira / trattieni / espira)
 *  soffio      "sssss" il più a lungo possibile, misurato dal microfono
 *  libero      canta liberamente e guarda la tua voce (obiettivo: secondi o salita/discesa)
 *  pianoforte  tastiera da toccare per ascoltare le note
 *  estensione  test della voce: nota più bassa e più alta
 *  orecchio    quiz d'ascolto (più alta o più bassa, che salto è)
 *  canta       esercizio con le note (vocalizzi, scale, melodie): trasposto sulla tua voce
 *  ritmo       canta "ta" a tempo
 *  dinamica    messa di voce: piano → forte → piano sulla stessa nota
 * Le note degli esercizi sono semitoni rispetto alla nota di partenza (0).
 */
(function () {
	'use strict';
	/* nota: semitono, durata in battiti, sillaba */
	function N(s, d, t) { return { s: s, d: d, t: t || '' }; }
	/* scivolata da una nota a un'altra (sirena) */
	function G(s, a, d, t) { return { s: s, a: a, d: d, t: t || '' }; }
	/* pausa; R = pausa per respirare */
	function P(d) { return { p: d }; }
	function R(d) { return { p: d, respiro: true }; }
	/* stessa sillaba su una serie di note */
	function serie(note, d, t) { return note.map(function (s) { return N(s, d, t); }); }
	function sillabe(note, d, sill) { return note.map(function (s, i) { return N(s, d, sill[i % sill.length]); }); }

	var LIVELLI = [
		{
			id: 'corpo', ico: '🧘', titolo: 'Il corpo è il tuo strumento',
			desc: 'Postura, respiro e sostegno: le fondamenta di ogni cantante.',
			lezioni: [
				{
					id: 'postura', ico: '🧍', titolo: 'La postura', durata: 3,
					passi: [
						{ tipo: 'spiega', ico: '🧍', titolo: 'Il tuo corpo è lo strumento', testo: ['Un chitarrista ha la chitarra, un cantante ha il proprio corpo. Se il corpo è storto o rigido, anche la voce esce storta e rigida.', 'Prima di cantare, si impara a stare in piedi nel modo giusto. Sembra poco, ma cambia tutto.'] },
						{ tipo: 'spiega', ico: '📏', titolo: 'Come stare in piedi', punti: ['Piedi aperti come le spalle, il peso su tutti e due.', 'Ginocchia morbide, mai bloccate.', 'Bacino dritto: non spingere la pancia in avanti.', 'Spalle basse e rilassate, lontane dalle orecchie.', 'Testa dritta, come se un filo la tirasse dolcemente verso l\'alto.', 'Mento parallelo al pavimento: non alzarlo per le note alte.'], consiglio: 'Puoi cantare anche seduto: schiena dritta, lontana dallo schienale, piedi appoggiati a terra.' },
						{ tipo: 'guida', titolo: 'Proviamo insieme', azioni: [['Mettiti in piedi, piedi aperti come le spalle.', 6], ['Alza le spalle verso le orecchie… e lasciale cadere giù.', 6], ['Ancora una volta: su… e giù. Senti come si rilassano.', 6], ['Immagina il filo che tira la testa verso l\'alto. Allungati senza irrigidirti.', 8], ['Piega appena le ginocchia, poi raddrizzale senza bloccarle.', 6], ['Respira normalmente e resta così, comodo e dritto.', 8]] }
					]
				},
				{
					id: 'respiro', ico: '🌬️', titolo: 'Il respiro di pancia', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🌬️', titolo: 'Respirare come i cantanti', testo: ['Quando siamo agitati respiriamo "alto": si alzano le spalle e si gonfia il petto. Per cantare questo fiato non basta e irrigidisce il collo.', 'I cantanti respirano "basso", con il diaframma: è un muscolo sotto i polmoni. Quando inspiri scende, e la pancia e i fianchi si allargano.'], punti: ['Metti una mano sulla pancia, sopra l\'ombelico.', 'Inspira dal naso: la mano deve andare in fuori.', 'Le spalle non si muovono.', 'Espira piano dalla bocca: la pancia torna dentro da sola.'], consiglio: 'Se non ci riesci, prova da sdraiato: lì il respiro di pancia viene naturale.' },
						{ tipo: 'respiro', titolo: 'Respiro guidato', testo: 'Segui il cerchio. Inspira dal naso, gonfiando la pancia. Espira dalla bocca, piano.', schema: [['Inspira', 4], ['Trattieni', 2], ['Espira', 6]], giri: 4 },
						{ tipo: 'respiro', titolo: 'Respiro più lungo', testo: 'Ora l\'espirazione dura di più: fai uscire l\'aria lentamente, senza sgonfiarti di colpo.', schema: [['Inspira', 4], ['Trattieni', 3], ['Espira', 8]], giri: 3, attenzione: 'Se ti gira la testa, fermati e respira normalmente.' }
					]
				},
				{
					id: 'appoggio', ico: '💪', titolo: 'Il sostegno del fiato', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '💪', titolo: 'Che cos\'è il sostegno', testo: ['Respirare bene non basta: bisogna anche far uscire l\'aria con calma e in modo costante. I maestri lo chiamano "appoggio" o "sostegno".', 'È come soffiare piano su una candela senza spegnerla: la pancia e i fianchi restano aperti e frenano l\'aria, invece di svuotarsi tutto subito.'], consiglio: 'Una nota ferma e lunga nasce da un fiato fermo e lungo. Questo esercizio lo allena.' },
						{ tipo: 'soffio', titolo: 'Sssss… lungo', testo: 'Prendi un bel respiro di pancia, poi fai "sssss" come un serpente, più a lungo che puoi, con un suono sempre uguale. Il microfono misura quanto dura.', obiettivo: 12 },
						{ tipo: 'soffio', titolo: 'Ancora più lungo', testo: 'Riprova: questa volta tieni i fianchi aperti mentre soffi, come se volessero restare larghi. Non spingere: lascia uscire l\'aria piano.', obiettivo: 18 },
						{ tipo: 'spiega', ico: '🏆', titolo: 'Come migliorare', punti: ['All\'inizio 10 secondi sono già un buon risultato.', 'Con un po\' di pratica si arriva a 20–30 secondi.', 'Fai questo esercizio ogni giorno, anche fuori dal programma: bastano 2 minuti.'] }
					]
				},
				{
					id: 'relax', ico: '😌', titolo: 'Gola e viso rilassati', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '😌', titolo: 'Niente tensioni', testo: ['La voce nasce nella gola, ma la gola non deve mai lavorare "a forza". Mascella, lingua e collo devono essere morbidi.', 'Se senti la gola che tira o fa male, ti stai sforzando: fermati, bevi un po\' d\'acqua e riprendi più piano.'] },
						{ tipo: 'guida', titolo: 'Rilassiamo tutto', azioni: [['Fai un grande sbadiglio, lento. Senti come si apre la gola.', 8], ['Massaggia con le dita i muscoli della mascella, vicino alle orecchie.', 10], ['Apri e chiudi la bocca piano, lasciando cadere la mascella.', 8], ['Gira la testa lentamente a destra… e a sinistra.', 10], ['Inclina un orecchio verso la spalla, poi l\'altro.', 10], ['Muovi le labbra come un cavallo: "brrr" senza voce.', 8]] },
						{ tipo: 'spiega', ico: '👄', titolo: 'Le labbra vibranti', testo: ['Il "brrr" con le labbra è uno degli esercizi preferiti dai maestri di canto: scalda la voce senza sforzo e insegna a usare il fiato in modo costante.', 'Labbra morbide e chiuse, l\'aria le fa vibrare. Ora aggiungi la voce: viene un suono come un motorino.'], consiglio: 'Se le labbra non vibrano, premi leggermente le guance con le dita, ai lati della bocca.' },
						{ tipo: 'libero', titolo: 'Brrr con la voce', testo: 'Fai "brrr" con le labbra aggiungendo la voce, su una nota comoda. Il microfono ti sente: raggiungi 6 secondi di voce.', obiettivo: { secondi: 6 } }
					]
				}
			]
		},
		{
			id: 'voce', ico: '🎵', titolo: 'Scopri la tua voce',
			desc: 'Cos\'è una nota, come si vede la tua voce e fin dove arriva.',
			lezioni: [
				{
					id: 'note', ico: '🎹', titolo: 'Che cos\'è una nota', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🎵', titolo: 'Suoni alti e bassi', testo: ['Ogni suono è una vibrazione. Se vibra veloce lo sentiamo "alto" (acuto), come un uccellino. Se vibra lento lo sentiamo "basso" (grave), come un tuono.', 'Una nota è un suono a un\'altezza precisa. In Italia le note si chiamano Do, Re, Mi, Fa, Sol, La, Si. Dopo il Si si ricomincia da Do, un po\' più in alto.'], consiglio: 'Non serve sapere leggere la musica per cantare bene. Serve ascoltare.' },
						{ tipo: 'pianoforte', titolo: 'Ascolta le note', testo: 'Tocca i tasti e ascolta: da sinistra a destra le note salgono. I tasti neri sono le note "in mezzo" (i diesis, #).' },
						{ tipo: 'orecchio', titolo: 'Più alta o più bassa?', testo: 'Ascolta due note. La seconda è più alta o più bassa della prima?', modo: 'sugiu', salti: [4, 12], domande: 6 }
					]
				},
				{
					id: 'vedi', ico: '👀', titolo: 'La tua voce sullo schermo', durata: 3,
					passi: [
						{ tipo: 'spiega', ico: '👀', titolo: 'Guarda la tua voce', testo: ['Ora il microfono ti ascolta. Quando canti, una linea mostra la tua nota: più è in alto, più la nota è alta. Accanto vedi anche il suo nome.', 'Non preoccuparti di essere bravo: questa volta giochiamo e basta.'] },
						{ tipo: 'libero', titolo: 'Fai salire e scendere la linea', testo: 'Canta "aaa" su una nota comoda, poi prova a farla salire piano e a farla scendere. Arriva a muoverti di almeno 5 note.', obiettivo: { salita: 5 } }
					]
				},
				{
					id: 'test', ico: '📏', titolo: 'Il test della tua voce', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '📏', titolo: 'Fin dove arriva la tua voce?', testo: ['Ogni voce ha un suo spazio: dalla nota più bassa a quella più alta che riesci a fare comodamente. I maestri la chiamano "estensione".', 'Ora la misuriamo. Così tutti gli esercizi saranno nella tua zona: né troppo alti né troppo bassi.'], attenzione: 'Non sforzarti mai per arrivare più in alto o più in basso: conta la nota comoda, non quella urlata.' },
						{ tipo: 'estensione', titolo: 'Il test' }
					]
				},
				{
					id: 'sirena', ico: '🚨', titolo: 'La sirena', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🚨', titolo: 'Scivolare tra le note', testo: ['La sirena è un vocalizzo che fanno tutti i cantanti per scaldarsi: si scivola dal basso all\'alto e ritorno, senza "scalini", come la sirena di un\'ambulanza.', 'Si fa sulla "u" o con la bocca chiusa ("mmm"). Così la voce passa dalle note basse alle alte senza strappi.'], consiglio: 'Segui la linea con la voce. Se in alto la voce si spezza, va bene: è normale all\'inizio.' },
						{ tipo: 'canta', titolo: 'Sirena sulla "u"', testo: 'Segui la linea che sale e scende con una "uuu" morbida.', pattern: [G(0, 7, 4, 'u'), G(7, 0, 4, 'u'), P(1)], bpm: 72, giri: 3, partenza: 'basso', passo: 2, tol: 1.5 },
						{ tipo: 'canta', titolo: 'Sirena più ampia', testo: 'Ora la sirena è più ampia. Leggera, senza spingere.', pattern: [G(0, 12, 6, 'u'), G(12, 0, 6, 'u'), P(1)], bpm: 80, giri: 2, partenza: 'basso', passo: 1, tol: 1.5 }
					]
				}
			]
		},
		{
			id: 'intonazione', ico: '🎯', titolo: 'Stare sulla nota',
			desc: 'L\'intonazione: copiare una nota, tenerla ferma, sentire le differenze.',
			lezioni: [
				{
					id: 'copia', ico: '🦜', titolo: 'Copia la nota', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🦜', titolo: 'Ascolta e ripeti', testo: ['Cantare intonati vuol dire fare esattamente la nota giusta. Il primo passo è copiare una nota che senti.', 'Il pianoforte suona una nota, poi tocca a te: cantala sulla "a". La barra diventa verde quando sei giusto.'], consiglio: 'Prima di cantare, "pensa" la nota nella testa. Poi falla uscire senza spingere.' },
						{ tipo: 'canta', titolo: 'Copia la nota', testo: 'Ascolta la nota, poi ripetila sulla "a".', pattern: [N(0, 4, 'a'), P(1)], bpm: 80, giri: 6, partenza: 'caso', tol: 1 }
					]
				},
				{
					id: 'tieni', ico: '🧱', titolo: 'Tieni la nota ferma', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🧱', titolo: 'Una nota dritta', testo: ['Molti principianti trovano la nota giusta ma poi la voce "balla" su e giù. Una nota bella è ferma e dritta, come una riga tirata con il righello.', 'Il segreto è il sostegno del fiato che hai imparato: aria costante, pancia e fianchi aperti.'] },
						{ tipo: 'canta', titolo: 'Tieni la "o"', testo: 'Canta la nota sulla "o" e tienila ferma fino alla fine della barra.', pattern: [N(0, 8, 'o'), P(1)], bpm: 72, giri: 3, partenza: 'centro', passo: 2, tol: 0.8, ferma: true },
						{ tipo: 'canta', titolo: 'Più lunga', testo: 'Ora la nota è lunga. Respira bene prima di iniziare.', pattern: [N(0, 12, 'a'), P(1)], bpm: 72, giri: 2, partenza: 'centro', passo: -2, tol: 0.8, ferma: true }
					]
				},
				{
					id: 'orecchio', ico: '👂', titolo: 'Allena l\'orecchio', durata: 3,
					passi: [
						{ tipo: 'spiega', ico: '👂', titolo: 'Prima si ascolta, poi si canta', testo: ['Chi canta intonato prima di tutto sente bene le differenze tra le note. La buona notizia: l\'orecchio si allena, come un muscolo.'] },
						{ tipo: 'orecchio', titolo: 'Più alta o più bassa?', testo: 'Adesso le note sono più vicine: ascolta con attenzione.', modo: 'sugiu', salti: [1, 4], domande: 8 },
						{ tipo: 'orecchio', titolo: 'Uguali o diverse?', testo: 'Le due note sono uguali o diverse?', modo: 'uguale', salti: [1, 3], domande: 6 }
					]
				},
				{
					id: 'vicine', ico: '👣', titolo: 'Due note vicine', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '👣', titolo: 'Un passo alla volta', testo: ['Ora le note diventano due e poi tre, vicine tra loro, come i gradini di una scala.', 'Ascolta bene il "passo" tra una nota e l\'altra, poi rifallo con la voce.'] },
						{ tipo: 'canta', titolo: 'Su e giù di un passo', testo: 'Canta "ma - ma - ma" seguendo le note.', pattern: [N(0, 2, 'ma'), N(2, 2, 'ma'), N(0, 2, 'ma'), P(1)], bpm: 84, giri: 4, partenza: 'basso', passo: 1, tol: 1 },
						{ tipo: 'canta', titolo: 'Tre gradini', testo: 'Ora tre note: "ma - me - mi", poi si torna giù.', pattern: sillabe([0, 2, 4, 2, 0], 1.5, ['ma', 'me', 'mi', 'me', 'ma']).concat([P(1)]), bpm: 88, giri: 4, partenza: 'basso', passo: 1, tol: 1 }
					]
				}
			]
		},
		{
			id: 'vocalizzi', ico: '🎼', titolo: 'I primi vocalizzi',
			desc: 'Gli esercizi che fanno tutti i cantanti, ogni giorno.',
			lezioni: [
				{
					id: 'v3', ico: '3️⃣', titolo: 'Tre note: mi-e-a-o-u', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🎼', titolo: 'Che cos\'è un vocalizzo', testo: ['Un vocalizzo è un piccolo esercizio cantato su vocali o sillabe, senza parole. Si ripete salendo di mezzo tono ogni volta: così la voce si scalda piano piano, dal basso verso l\'alto.', 'Il pianoforte suona prima l\'accordo e le note, poi canti tu. Ogni giro parte un po\' più in alto.'], consiglio: 'Apri bene la bocca sulle vocali, come se sorridessi dentro.' },
						{ tipo: 'canta', titolo: 'Mi - e - a - o - u', testo: 'Cinque sillabe su tre note che salgono e scendono.', pattern: sillabe([0, 2, 4, 2, 0], 1, ['mi', 'e', 'a', 'o', 'u']).concat([P(1)]), bpm: 96, giri: 5, scendi: true, partenza: 'basso', passo: 1, tol: 1 }
					]
				},
				{
					id: 'v5', ico: '5️⃣', titolo: 'Cinque note sulla "a"', durata: 5,
					passi: [
						{ tipo: 'spiega', ico: '🖐️', titolo: 'Il vocalizzo delle cinque note', testo: ['È il vocalizzo più famoso: Do - Re - Mi - Fa - Sol - Fa - Mi - Re - Do. Cinque note su e giù, tutte legate, senza staccare la voce.', 'Prima lo facciamo con le labbra ("brrr"), che non stancano. Poi sulla "a".'] },
						{ tipo: 'canta', titolo: 'Brrr su cinque note', testo: 'Labbra vibranti con la voce, seguendo le note.', pattern: serie([0, 2, 4, 5, 7, 5, 4, 2, 0], 1, 'brr').concat([P(1)]), bpm: 104, giri: 4, partenza: 'basso', passo: 1, tol: 1.2 },
						{ tipo: 'canta', titolo: 'Cinque note sulla "a"', testo: 'Ora sulla "a", tutte legate come un\'unica linea.', pattern: serie([0, 2, 4, 5, 7, 5, 4, 2, 0], 1, 'a').concat([P(1)]), bpm: 104, giri: 5, scendi: true, partenza: 'basso', passo: 1, tol: 1 }
					]
				},
				{
					id: 'arpeggio', ico: '🪜', titolo: 'L\'arpeggio', durata: 5,
					passi: [
						{ tipo: 'spiega', ico: '🪜', titolo: 'Note che saltano', testo: ['Un arpeggio sono le note di un accordo cantate una dopo l\'altra: Do - Mi - Sol. Non sono più gradini vicini ma piccoli salti.', 'Pensa ogni nota prima di cantarla e "atterra" precisa, senza scivolare.'] },
						{ tipo: 'canta', titolo: 'No - no - no', testo: 'Arpeggio su "no", leggero.', pattern: serie([0, 4, 7, 4, 0], 1.5, 'no').concat([P(1)]), bpm: 96, giri: 4, partenza: 'basso', passo: 1, tol: 1 },
						{ tipo: 'canta', titolo: 'Fino all\'ottava', testo: 'Ora l\'arpeggio arriva fino al Do più alto, sulla "a". Non spingere in cima.', pattern: serie([0, 4, 7, 12, 7, 4, 0], 1, 'a').concat([P(1)]), bpm: 96, giri: 3, scendi: true, partenza: 'basso', passo: 1, tol: 1 }
					]
				},
				{
					id: 'staccato', ico: '😄', titolo: 'Ah ah ah: lo staccato', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '😄', titolo: 'La risata del cantante', testo: ['Lo staccato sono note brevi e staccate, come una risata: "ah - ah - ah". Ogni nota parte con una piccola spinta della pancia, non della gola.', 'Metti una mano sulla pancia: a ogni "ah" deve fare un piccolo saltello.'], attenzione: 'La gola resta morbida: la spinta viene solo dalla pancia.' },
						{ tipo: 'canta', titolo: 'Ah - ah - ah', testo: 'Note brevi e staccate, come una risata.', pattern: [N(0, 0.5, 'ah'), P(0.5), N(4, 0.5, 'ah'), P(0.5), N(7, 0.5, 'ah'), P(0.5), N(4, 0.5, 'ah'), P(0.5), N(0, 0.5, 'ah'), P(1.5)], bpm: 92, giri: 4, partenza: 'basso', passo: 1, tol: 1.2 }
					]
				},
				{
					id: 'vocali', ico: '🅰️', titolo: 'Le vocali pure', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🅰️', titolo: 'A, E, I, O, U', testo: ['In italiano si canta sulle vocali: sono loro a portare il suono. Una vocale "pura" resta uguale dall\'inizio alla fine, senza cambiare forma.', 'Cambia solo la forma della bocca e della lingua: la gola resta aperta come nello sbadiglio.'], punti: ['A: bocca aperta, lingua bassa.', 'E: un po\' meno aperta, sorriso leggero.', 'I: sorriso, ma senza stringere.', 'O: labbra a cerchio.', 'U: labbra in avanti, come per un bacio.'] },
						{ tipo: 'canta', titolo: 'Una nota, cinque vocali', testo: 'Stessa nota, cambia solo la vocale. Il suono deve restare uguale.', pattern: [N(0, 2, 'a'), N(0, 2, 'e'), N(0, 2, 'i'), N(0, 2, 'o'), N(0, 2, 'u'), P(1)], bpm: 84, giri: 3, partenza: 'centro', passo: 1, tol: 1, ferma: true }
					]
				}
			]
		},
		{
			id: 'scale', ico: '🪜', titolo: 'Scale e salti',
			desc: 'La scala Do Re Mi e i salti tra le note: la grammatica della melodia.',
			lezioni: [
				{
					id: 'scala', ico: '🎹', titolo: 'La scala Do Re Mi', durata: 5,
					passi: [
						{ tipo: 'spiega', ico: '🎹', titolo: 'Otto note in fila', testo: ['La scala è la fila delle note: Do Re Mi Fa Sol La Si Do. Quasi tutte le canzoni sono fatte con queste note.', 'Tra Mi e Fa e tra Si e Do il passo è più corto (mezzo tono). Il tuo orecchio lo sente già, anche se non lo sai.'], consiglio: 'In questi esercizi "Do" è sempre la nota da cui parti, anche quando il pianoforte suona più in alto o più in basso.' },
						{ tipo: 'canta', titolo: 'La scala che sale', testo: 'Canta i nomi delle note salendo.', pattern: sillabe([0, 2, 4, 5, 7, 9, 11, 12], 1, ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do']).concat([P(1)]), bpm: 88, giri: 2, partenza: 'basso', passo: 2, tol: 1, nomi: true },
						{ tipo: 'canta', titolo: 'Su e giù', testo: 'Ora sali e torna giù.', pattern: sillabe([0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0], 1, ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si', 'Do', 'Si', 'La', 'Sol', 'Fa', 'Mi', 'Re', 'Do']).concat([P(1)]), bpm: 100, giri: 2, partenza: 'basso', passo: 1, tol: 1, nomi: true }
					]
				},
				{
					id: 'terze', ico: '🦘', titolo: 'Salti di terza', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🦘', titolo: 'Saltare un gradino', testo: ['Una terza è un salto che scavalca una nota: da Do a Mi, da Re a Fa. È il salto più comune nelle canzoni.', 'Questo vocalizzo sale "a zig-zag": Do-Mi, Re-Fa, Mi-Sol… e poi torna giù.'] },
						{ tipo: 'canta', titolo: 'Zig-zag di terze', testo: 'Canta "la" sulle note a zig-zag.', pattern: serie([0, 4, 2, 5, 4, 7, 5, 2, 0], 1, 'la').concat([P(1)]), bpm: 96, giri: 4, partenza: 'basso', passo: 1, tol: 1 }
					]
				},
				{
					id: 'quinta', ico: '⛰️', titolo: 'Quinta e ottava', durata: 5,
					passi: [
						{ tipo: 'spiega', ico: '⛰️', titolo: 'I salti grandi', testo: ['La quinta è il salto da Do a Sol: è l\'inizio di "Brilla brilla la stellina". L\'ottava è il salto da un Do al Do più alto: la stessa nota, ma più acuta.', 'Nei salti grandi il trucco è pensare la nota di arrivo prima di partire, e non "spingere" per arrivarci.'] },
						{ tipo: 'canta', titolo: 'Salti di quinta', testo: 'Su e giù di una quinta, sulla "ya".', pattern: [N(0, 1, 'ya'), N(7, 2, 'ya'), N(0, 1, 'ya'), P(1)], bpm: 88, giri: 4, partenza: 'basso', passo: 1, tol: 1 },
						{ tipo: 'canta', titolo: 'Il salto d\'ottava', testo: 'Dalla nota bassa all\'ottava sopra, poi scendi per gradini.', pattern: [N(0, 1, 'a'), N(12, 2, 'a'), N(11, 0.5, 'a'), N(9, 0.5, 'a'), N(7, 0.5, 'a'), N(5, 0.5, 'a'), N(4, 0.5, 'a'), N(2, 0.5, 'a'), N(0, 1.5, 'a'), P(1)], bpm: 84, giri: 3, partenza: 'basso', passo: 1, tol: 1 }
					]
				},
				{
					id: 'intervalli', ico: '🔍', titolo: 'Riconosci i salti', durata: 3,
					passi: [
						{ tipo: 'spiega', ico: '🔍', titolo: 'Ogni salto ha un suo colore', punti: ['Seconda (un gradino): l\'inizio di "Fra Martino" (Fra-Mar…).', 'Terza: le prime tre note di "Fra Martino" (Fra-Mar-ti).', 'Quinta: l\'inizio di "Brilla brilla la stellina".', 'Ottava: la stessa nota, più in alto.'], consiglio: 'Collegare un salto a una canzone che conosci è il trucco dei musicisti per riconoscerlo.' },
						{ tipo: 'orecchio', titolo: 'Che salto è?', testo: 'Ascolta le due note e scegli il salto.', modo: 'intervallo', domande: 8 }
					]
				}
			]
		},
		{
			id: 'espressione', ico: '🎭', titolo: 'Tempo ed espressione',
			desc: 'Ritmo, legato e staccato, piano e forte, dove respirare.',
			lezioni: [
				{
					id: 'ritmo', ico: '🥁', titolo: 'Il ritmo', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🥁', titolo: 'Cantare a tempo', testo: ['Una nota giusta al momento sbagliato è comunque un errore. Il ritmo è il battito della musica, come il cuore.', 'Ascolta il battito, poi canta "ta" esattamente insieme ai colpi.'], consiglio: 'Batti il piede a tempo: aiuta moltissimo.' },
						{ tipo: 'ritmo', titolo: 'Ta - ta - ta - ta', testo: 'Canta "ta" su ogni battito.', bpm: 80, schema: [1, 1, 1, 1, 1, 1, 1, 1] },
						{ tipo: 'ritmo', titolo: 'Lunghe e corte', testo: 'Ora ci sono note lunghe e corte. Ascolta bene, poi ripeti.', bpm: 80, schema: [1, 1, 2, 0.5, 0.5, 1, 2] }
					]
				},
				{
					id: 'legato', ico: '〰️', titolo: 'Legato e staccato', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '〰️', titolo: 'Due modi di cantare', testo: ['Legato: le note sono unite, la voce non si interrompe mai, come una linea continua. È il modo delle canzoni lente.', 'Staccato: ogni nota è breve e separata, come i puntini. Si usa nelle parti allegre e ritmiche.'] },
						{ tipo: 'canta', titolo: 'Legato su "lu"', testo: 'Note tutte unite, senza buchi.', pattern: serie([0, 2, 4, 5, 4, 2, 0], 1, 'lu').concat([P(1)]), bpm: 88, giri: 3, partenza: 'basso', passo: 1, tol: 1 },
						{ tipo: 'canta', titolo: 'Staccato su "pa"', testo: 'Le stesse note, ma brevi e staccate.', pattern: [N(0, 0.5, 'pa'), P(0.5), N(2, 0.5, 'pa'), P(0.5), N(4, 0.5, 'pa'), P(0.5), N(5, 0.5, 'pa'), P(0.5), N(4, 0.5, 'pa'), P(0.5), N(2, 0.5, 'pa'), P(0.5), N(0, 0.5, 'pa'), P(1.5)], bpm: 88, giri: 3, partenza: 'basso', passo: 1, tol: 1.2 }
					]
				},
				{
					id: 'dinamica', ico: '🔊', titolo: 'Piano e forte', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🔊', titolo: 'La messa di voce', testo: ['Cantare non è solo fare le note giuste: è anche emozionare. Uno degli strumenti più forti è il volume: piano, forte, e tutto quello che c\'è in mezzo.', 'La "messa di voce" è un esercizio antico dei maestri italiani: su una sola nota parti piano, cresci fino a forte, poi torni piano. Senza cambiare nota!'], attenzione: '"Forte" non vuol dire urlare: è un suono pieno, con tanto fiato e la gola rilassata.' },
						{ tipo: 'dinamica', titolo: 'Piano → forte → piano', testo: 'Segui la barra del volume: cresci e poi torna piano, sempre sulla stessa nota.', battiti: 10, bpm: 60 }
					]
				},
				{
					id: 'frasi', ico: '💨', titolo: 'Dove respirare', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '💨', titolo: 'Respirare tra le frasi', testo: ['Nelle canzoni non si respira a caso: si respira alla fine di una frase, dove nel testo c\'è una virgola o un punto.', 'Il segreto è respirare prima di restare senza aria. Un respiro piccolo e veloce, di pancia, senza alzare le spalle.'], consiglio: 'Il simbolo 💨 negli esercizi ti dice dove prendere fiato.' },
						{ tipo: 'canta', titolo: 'Due frasi, un respiro', testo: 'Canta la prima frase, respira al 💨, poi la seconda.', pattern: serie([0, 2, 4, 5, 7, 7], 1, 'la').concat([R(1)], serie([9, 7, 5, 4, 2, 0], 1, 'la'), [P(1)]), bpm: 92, giri: 3, partenza: 'basso', passo: 1, tol: 1 }
					]
				}
			]
		},
		{
			id: 'canzoni', ico: '🎤', titolo: 'Le prime canzoni',
			desc: 'Metti insieme tutto: melodie vere, dall\'inizio alla fine.',
			lezioni: [
				{
					id: 'framartino', ico: '🔔', titolo: 'Fra Martino', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🔔', titolo: 'La prima canzone', testo: ['Fra Martino la conoscono tutti: è perfetta per cominciare perché le note sono vicine e il ritmo è semplice.', 'Ricorda tutto quello che hai imparato: postura, respiro di pancia, vocali aperte, note ferme.'] },
						{ tipo: 'canta', titolo: 'Fra Martino', testo: 'Ascolta, poi canta la canzone intera.', pattern: [].concat(sillabe([0, 2, 4, 0], 1, ['Fra', 'Mar', 'ti', 'no']), sillabe([0, 2, 4, 0], 1, ['cam', 'pa', 'na', 'ro']), [R(0.01)], sillabe([4, 5], 1, ['dor', 'mi']), [N(7, 2, 'tu?')], sillabe([4, 5], 1, ['dor', 'mi']), [N(7, 2, 'tu?')], [R(0.01)],
							[N(7, 0.5, 'suo'), N(9, 0.5, 'na'), N(7, 0.5, 'le'), N(5, 0.5, 'cam'), N(4, 1, 'pa'), N(0, 1, 'ne')], [N(7, 0.5, 'suo'), N(9, 0.5, 'na'), N(7, 0.5, 'le'), N(5, 0.5, 'cam'), N(4, 1, 'pa'), N(0, 1, 'ne')],
							[N(0, 1, 'din'), N(-5, 1, 'don'), N(0, 2, 'dan')], [N(0, 1, 'din'), N(-5, 1, 'don'), N(0, 2, 'dan')], [P(1)]), bpm: 100, giri: 1, partenza: 'melodia', tol: 1 }
					]
				},
				{
					id: 'brilla', ico: '⭐', titolo: 'Brilla brilla', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '⭐', titolo: 'Il salto di quinta', testo: ['Questa melodia la conosci come "Brilla brilla la stellina". Inizia proprio con il salto di quinta che hai allenato.', 'La cantiamo sulla sillaba "la": così pensi solo alle note.'] },
						{ tipo: 'canta', titolo: 'Brilla brilla (sulla "la")', testo: 'Ascolta, poi canta sulla "la".', pattern: [].concat(serie([0, 0, 7, 7, 9, 9], 1, 'la'), [N(7, 2, 'la')], serie([5, 5, 4, 4, 2, 2], 1, 'la'), [N(0, 2, 'la'), R(0.01)], serie([7, 7, 5, 5, 4, 4], 1, 'la'), [N(2, 2, 'la')], serie([7, 7, 5, 5, 4, 4], 1, 'la'), [N(2, 2, 'la'), R(0.01)], serie([0, 0, 7, 7, 9, 9], 1, 'la'), [N(7, 2, 'la')], serie([5, 5, 4, 4, 2, 2], 1, 'la'), [N(0, 2, 'la'), P(1)]), bpm: 104, giri: 1, partenza: 'melodia', tol: 1 }
					]
				},
				{
					id: 'inno', ico: '🇪🇺', titolo: 'Inno alla gioia', durata: 4,
					passi: [
						{ tipo: 'spiega', ico: '🎻', titolo: 'Beethoven', testo: ['L\'Inno alla gioia di Beethoven è una delle melodie più famose del mondo, ed è fatta quasi solo di note vicine.', 'Attenzione al ritmo alla fine di ogni frase: una nota più lunga e una più corta.'] },
						{ tipo: 'canta', titolo: 'Inno alla gioia (sulla "la")', testo: 'Ascolta, poi canta sulla "la".', pattern: [].concat(serie([4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4], 1, 'la'), [N(4, 1.5, 'la'), N(2, 0.5, 'la'), N(2, 2, 'la'), R(0.01)], serie([4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4], 1, 'la'), [N(2, 1.5, 'la'), N(0, 0.5, 'la'), N(0, 2, 'la'), P(1)]), bpm: 104, giri: 1, partenza: 'melodia', tol: 1 }
					]
				},
				{
					id: 'esame', ico: '🎓', titolo: 'L\'esame finale', durata: 6,
					passi: [
						{ tipo: 'spiega', ico: '🎓', titolo: 'Il tuo esame', testo: ['Sei arrivato alla fine del percorso. L\'esame mette insieme tutto: una nota tenuta, un vocalizzo, un arpeggio e una melodia.', 'Prenditi il tempo: respira, rilassa le spalle e canta con calma. Non c\'è fretta.'] },
						{ tipo: 'canta', titolo: '1. Tieni la nota', testo: 'Una nota lunga e ferma sulla "a".', pattern: [N(0, 8, 'a'), P(1)], bpm: 72, giri: 1, partenza: 'centro', tol: 0.8, ferma: true },
						{ tipo: 'canta', titolo: '2. Le cinque note', testo: 'Il vocalizzo delle cinque note.', pattern: serie([0, 2, 4, 5, 7, 5, 4, 2, 0], 1, 'a').concat([P(1)]), bpm: 104, giri: 2, partenza: 'basso', passo: 2, tol: 1 },
						{ tipo: 'canta', titolo: '3. L\'arpeggio', testo: 'Arpeggio fino all\'ottava.', pattern: serie([0, 4, 7, 12, 7, 4, 0], 1, 'a').concat([P(1)]), bpm: 96, giri: 1, partenza: 'basso', tol: 1 },
						{ tipo: 'canta', titolo: '4. Inno alla gioia', testo: 'La prima frase dell\'Inno alla gioia.', pattern: serie([4, 4, 5, 7, 7, 5, 4, 2, 0, 0, 2, 4], 1, 'la').concat([N(4, 1.5, 'la'), N(2, 0.5, 'la'), N(2, 2, 'la'), P(1)]), bpm: 104, giri: 1, partenza: 'melodia', tol: 1 },
						{ tipo: 'diploma' }
					]
				}
			]
		}
	];

	/* 5 minuti al giorno, prima di cantare */
	var RISCALDAMENTO = {
		id: 'riscaldamento', ico: '🔥', titolo: 'Riscaldamento di oggi', durata: 5, riscaldamento: true,
		passi: [
			{ tipo: 'respiro', titolo: 'Respiro di pancia', testo: 'Tre respiri lenti per partire: spalle basse, pancia che si gonfia.', schema: [['Inspira', 4], ['Trattieni', 2], ['Espira', 6]], giri: 3 },
			{ tipo: 'libero', titolo: 'Brrr con la voce', testo: 'Labbra vibranti con la voce, su una nota comoda.', obiettivo: { secondi: 5 } },
			{ tipo: 'canta', titolo: 'Sirena', testo: 'Scivola su e giù sulla "u".', pattern: [G(0, 9, 4, 'u'), G(9, 0, 4, 'u'), P(1)], bpm: 72, giri: 2, partenza: 'basso', passo: 2, tol: 1.5 },
			{ tipo: 'canta', titolo: 'Cinque note', testo: 'Il vocalizzo delle cinque note sulla "a".', pattern: serie([0, 2, 4, 5, 7, 5, 4, 2, 0], 1, 'a').concat([P(1)]), bpm: 104, giri: 4, scendi: true, partenza: 'basso', passo: 1, tol: 1 },
			{ tipo: 'canta', titolo: 'Arpeggio', testo: 'Arpeggio leggero su "no".', pattern: serie([0, 4, 7, 4, 0], 1.5, 'no').concat([P(1)]), bpm: 96, giri: 3, partenza: 'basso', passo: 1, tol: 1 },
			{ tipo: 'canta', titolo: 'Ah - ah - ah', testo: 'Staccato come una risata.', pattern: [N(0, 0.5, 'ah'), P(0.5), N(4, 0.5, 'ah'), P(0.5), N(7, 0.5, 'ah'), P(0.5), N(4, 0.5, 'ah'), P(0.5), N(0, 0.5, 'ah'), P(1.5)], bpm: 92, giri: 3, partenza: 'basso', passo: 1, tol: 1.2 }
		]
	};

	window.SV_LEZIONI = { LIVELLI: LIVELLI, RISCALDAMENTO: RISCALDAMENTO };
})();
