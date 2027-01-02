/* StarVoice - schermata di canto */
(async function () {
	'use strict';
	var T = window.__TAURI__, invoke = T.core.invoke, ascolta = T.event.listen, file = T.core.convertFileSrc;
	var parametri = new URLSearchParams(location.search), PERCORSO = parametri.get('p') || '';
	var D = { coda: parametri.get('coda') ? 1 : 0, medley: parametri.get('medley') ? 1 : 0 };
	var $ = function (id) { return document.getElementById(id); };
	var tutti = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	var clamp = function (x, a, b) { return x < a ? a : (x > b ? b : x); };
	var timerToast = null;
	function errore(msg) {
		var e = $('errore'); e.textContent = msg; e.hidden = false;
		if (JUKE && !/NotAllowed/.test(msg)) setTimeout(vaiProssima, 4000); /* nel Jukebox una canzone rotta si salta */
		var t = $('toast'); if (!t) return;
		t.textContent = msg; t.hidden = false; clearTimeout(timerToast);
		timerToast = setTimeout(function () { t.hidden = true; }, 9000);
	}
	function erroreMic(err) { errore('Problema con il microfono: ' + (err && err.message ? err.message : String(err))); }
	function pulisci(t) { return t.replace(/~/g, ''); }

	/* ================= canzone dal disco ================= */
	try { var dati = await invoke('leggi_canzone', { percorso: PERCORSO }); D.txt = dati.txt; D.info = dati.info; }
	catch (e) { errore('Non riesco ad aprire la canzone: ' + e); return; }
	D.topic = PERCORSO; D.offset = null; D.record = 0; D.video = 'ok';

	/* ================= opzioni salvate ================= */
	var OPZ = {
		giocatori: leggi('svGiocatori', '1'), diff: leggi('svDiff', '2'), modo: leggi('svModo', 'punti'),
		durata: leggi('svDurata', 'intera'), pallina: leggi('svPallina', '1'), webcam: leggi('svWebcam', '0'),
		monitor: leggi('svMonitor', '0'), eco: '0', continua: leggi('svContinua', '1'), layout: leggi('svLayout', 'dietro'),
		punteggio: leggi('svPunteggio', 'giu')
	};
	if (D.medley) OPZ.durata = 'corta';
	/* Jukebox: niente punti, si va avanti da soli; le impostazioni normali non cambiano */
	var JUKE = !!parametri.get('jukebox');
	if (JUKE) { OPZ.modo = 'karaoke'; OPZ.continua = '1'; OPZ.durata = 'intera'; }
	/* Party: giocatori, nomi, durata e difficoltà li decide il Party (non cambiano le impostazioni normali) */
	var PARTY = null;
	if (parametri.get('party')) { try { PARTY = JSON.parse(leggi('svParty', 'null')); } catch (e) {} if (!PARTY || !PARTY.turno) PARTY = null; }
	if (PARTY) {
		OPZ.giocatori = String(PARTY.turno.chi.length); OPZ.durata = PARTY.corta ? 'corta' : 'intera'; OPZ.diff = PARTY.diff || '2'; OPZ.continua = '0'; OPZ.modo = 'punti';
	}
	var CHIAVI = (PARTY || JUKE) ? {} : { giocatori: 'svGiocatori', diff: 'svDiff', modo: 'svModo', durata: 'svDurata', pallina: 'svPallina', webcam: 'svWebcam', monitor: 'svMonitor', eco: 'svEco', continua: 'svContinua', layout: 'svLayout', punteggio: 'svPunteggio' };

	/* ================= salvataggio: tutto resta sul PC ================= */
	function salva() {}

	/* ================= lettura del file .txt ================= */
	function leggiTxt(raw) {
		var h = {}, tracce = { 1: { note: [], stacchi: [] }, 2: { note: [], stacchi: [] } };
		var p = 1, rel = false, base = 0;
		var righe = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
		for (var i = 0; i < righe.length; i++) {
			var r = righe[i];
			if (!r.trim()) continue;
			var c = r.charAt(0);
			if (c === '#') {
				var k = r.indexOf(':');
				if (k > 0) h[r.slice(1, k).trim().toUpperCase()] = r.slice(k + 1).trim();
				if (h.RELATIVE && /^(yes|si|1|true)$/i.test(h.RELATIVE)) rel = true;
				continue;
			}
			if (c === 'E') break;
			/* P1, P2 e anche P3 (alcuni editor lo usano per «cantano tutti e due») */
			if (c === 'P') { var np = parseInt(r.slice(1), 10); p = np === 2 ? 2 : np === 3 ? 3 : 1; base = 0; continue; }
			if (c === '-') {
				var s = r.slice(1).trim().split(/\s+/), a = parseInt(s[0], 10);
				if (isNaN(a)) continue;
				(p === 3 ? [1, 2] : [p]).forEach(function (q) { tracce[q].stacchi.push(a + base); });
				if (rel) base += (s.length > 1 ? parseInt(s[1], 10) : a);
				continue;
			}
			if (':*FRG'.indexOf(c) !== -1) {
				var m = r.match(/^(.)\s*(-?\d+)\s+(\d+)\s+(-?\d+) ?(.*)$/);
				if (!m) continue;
				(p === 3 ? [1, 2] : [p]).forEach(function (q) { tracce[q].note.push({ tipo: c, inizio: +m[2] + base, durata: +m[3], tono: +m[4], testo: m[5] }); });
			}
		}
		/* con P3 le note arrivano a pezzi: le rimetto in ordine */
		[1, 2].forEach(function (q) { tracce[q].note.sort(function (x, y) { return x.inizio - y.inizio; }); tracce[q].stacchi.sort(function (x, y) { return x - y; }); });
		return { h: h, tracce: tracce };
	}
	function costruisciRighe(t) {
		var note = t.note.slice().sort(function (a, b) { return a.inizio - b.inizio; });
		var st = t.stacchi.slice().sort(function (a, b) { return a - b; });
		var righe = [], j = 0, cur = [];
		for (var i = 0; i < note.length; i++) {
			while (j < st.length && note[i].inizio >= st[j]) { if (cur.length) { righe.push(cur); cur = []; } j++; }
			cur.push({ tipo: note[i].tipo, inizio: note[i].inizio, durata: note[i].durata, tono: note[i].tono, testo: note[i].testo, preso: 0 });
		}
		if (cur.length) righe.push(cur);
		return righe.map(function (n) {
			var min = Infinity, max = -Infinity, peso = 0;
			n.forEach(function (x) { if (x.tipo !== 'F') { min = Math.min(min, x.tono); max = Math.max(max, x.tono); } peso += pesoNota(x) * x.durata; });
			if (min === Infinity) { min = 0; max = 0; }
			return { note: n, da: n[0].inizio, a: n[n.length - 1].inizio + n[n.length - 1].durata, min: min, max: max, peso: peso, voto: null, bonus: 0 };
		});
	}
	/* F = libera, R e G = rap: si vedono ma non danno punti (come in USCE) */
	function senzaPunti(n) { return n.tipo === 'F' || n.tipo === 'R' || n.tipo === 'G'; }
	function rapNota(n) { return n.tipo === 'R' || n.tipo === 'G'; }
	function pesoNota(n) { return senzaPunti(n) ? 0 : (n.tipo === '*' ? 2 : 1); }
	function oroNota(n) { return n.tipo === '*'; }


	var S = leggiTxt(D.txt);
	/* senza mp3 ma con un link YouTube: la musica arriva dal video (se è attivo «Audio da YouTube») */
	var ytIdTxt = idYoutube(S.h.VIDEOURL) || (/v=/.test(S.h.VIDEO || '') ? idYoutube(S.h.VIDEO) : null);
	var AUDIO_YT = !D.info.audio && !D.info.base && !!ytIdTxt && leggi('svAudioYoutube', 'si') !== 'no';
	if (!D.info.audio && !D.info.base && !AUDIO_YT) {
		errore(ytIdTxt ? 'Nella cartella manca l\'mp3. Per usare la musica del video YouTube attiva «Audio da YouTube» in Impostazioni › Opzioni di gioco.' : 'Nella cartella della canzone manca il file audio (mp3).');
		return;
	}
	var num = function (v, d) { var n = parseFloat(String(v || '').replace(',', '.')); return isNaN(n) ? d : n; };
	var BPM = num(S.h.BPM, 0), GAP = num(S.h.GAP, 0);
	if (!BPM) { errore('Il file .txt non ha un #BPM valido.'); return; }
	var msBattuta = 60000 / (BPM * 4);
	var DUETTO = S.tracce[2].note.length > 0;
	if (!S.tracce[1].note.length) { errore('Nel file .txt non ci sono note.'); return; }
	if (S.h.ARTIST && S.h.TITLE) { $('titolo').textContent = S.h.TITLE; $('sottotitolo').textContent = S.h.ARTIST + (S.h.YEAR ? ' · ' + S.h.YEAR : ''); }
	if (DUETTO) $('sottotitolo').textContent += ' · 👥 duetto' + (S.h.DUETSINGERP1 || S.h.P1 ? ' (' + (S.h.DUETSINGERP1 || S.h.P1) + ' / ' + (S.h.DUETSINGERP2 || S.h.P2 || '') + ')' : '');

	/* tempo: battuta <-> millisecondi del video */
	var offset = (D.offset !== null && D.offset !== undefined) ? D.offset : (parseInt(leggi('svOff_' + D.topic, '0'), 10) || 0);
	var msVideo = function (b) { return GAP + b * msBattuta - offset; };

	/* durata corta: ritornello del medley oppure primi ~80 secondi */
	var righeBase = costruisciRighe(S.tracce[1]);
	function intervallo() {
		if (OPZ.durata !== 'corta') return { da: -Infinity, a: Infinity, medley: false };
		var ms = num(S.h.MEDLEYSTARTBEAT, NaN), me = num(S.h.MEDLEYENDBEAT, NaN);
		if (!isNaN(ms) && !isNaN(me) && me > ms) return { da: ms, a: me, medley: true };
		var rit = trovaRitornello();
		if (rit) return rit;
		for (var i = 0; i < righeBase.length; i++) if (GAP + righeBase[i].a * msBattuta > 80000) return { da: -Infinity, a: righeBase[i].a, medley: false };
		return { da: -Infinity, a: Infinity, medley: false };
	}
	/* Ritornello: la serie più lunga di frasi che si ripete uguale nel testo; dura almeno 40 secondi */
	function trovaRitornello() {
		var testi = righeBase.map(function (r) { return pulisci(r.note.map(function (n) { return n.testo; }).join('')).toLowerCase().replace(/[^a-zà-ÿ0-9]+/g, ''); });
		var migliore = null;
		for (var i = 0; i < testi.length; i++) {
			if (!testi[i]) continue;
			for (var j = i + 1; j < testi.length; j++) {
				var k = 0;
				while (j + k < testi.length && i + k < j && testi[i + k] && testi[i + k] === testi[j + k]) k++;
				if (k >= 2 && (!migliore || k > migliore.k)) migliore = { i: i, k: k };
			}
		}
		if (!migliore) return null;
		var ms = function (b) { return GAP + b * msBattuta; };
		var da = righeBase[migliore.i].da, fine = migliore.i + migliore.k - 1;
		while (fine + 1 < righeBase.length && ms(righeBase[fine].a) - ms(da) < 40000) fine++;
		return { da: da, a: righeBase[fine].a, medley: true, auto: true };
	}
	var INT = intervallo();

	/* ================= giocatori ================= */
	var COLORI = [{ ok: '#34d399', ok2: '#5eead4', nome: 'Giocatore 1' }, { ok: '#60a5fa', ok2: '#a5b4fc', nome: 'Giocatore 2' }, { ok: '#f472b6', ok2: '#f9a8d4', nome: 'Giocatore 3' }, { ok: '#fb923c', ok2: '#fdba74', nome: 'Giocatore 4' }];
	function nomi() { if (PARTY) return PARTY.turno.chi.map(function (i) { return PARTY.giocatori[i].nome; }); try { return JSON.parse(leggi('svNomi', '[]')) || []; } catch (e) { return []; } }
	/* il nome scelto dal giocatore resta com'è; quelli di serie («Giocatore 1»…) si traducono */
	function nomeDi(g) { var n = (nomi()[g.n] || '').trim() || g.col.nome; return /^Giocatore [1-4]$/.test(n) && window.SV_T ? SV_T(n) : n; }
	function configMic() { try { return JSON.parse(leggi('svMicrofoni', '[]')) || []; } catch (e) { return []; } }
	var G = [];
	function creaGiocatori() {
		var n = clamp(parseInt(OPZ.giocatori, 10) || 1, 1, 4), cm = configMic();
		var vecchi = G;
		G = [];
		for (var i = 0; i < n; i++) {
			var traccia = (i % 2 === 1 && DUETTO) ? S.tracce[2] : S.tracce[1];
			var g = vecchi[i] || { mic: { dev: (cm[i] && cm[i].dispositivo) || '', can: cm[i] ? cm[i].canale : -1 } };
			g.n = i; g.col = COLORI[i]; g.righe = costruisciRighe(traccia);
			g.idx = 0; g.tratti = []; g.tAtt = null; g.preso = 0; g.bonus = 0; g.mostrato = 0; g.giud = null; g.combo = 0; g.comboMax = 0; g.righePerfette = 0; g.righeGiudicate = 0; g.oroTot = 0; g.oroPresi = 0;
			g.storia = []; g.ultima = -1; g.ultimaT = 0; g.liv = 0;
			g.fz = FURBO.nuovo();
			calcolaTotali(g);
			G.push(g);
		}
		disegnaRigheGiocatori();
		costruisciPunteggi();
		costruisciTimeline();
	}
	function inGioco(r) { return r.da >= INT.da - 0.01 && r.a <= INT.a + 0.01; }
	function calcolaTotali(g) {
		g.totNote = 0; g.nRighe = 0;
		g.righe.forEach(function (r) { if (inGioco(r) && r.peso) { g.totNote += r.peso; g.nRighe++; } });
	}
	function punteggio(g) { return (g.totNote ? 9000 * g.preso / g.totNote : 0) + g.bonus; }

	/* ================= sincronia ================= */
	var timerSalva = null;
	function cambiaOffset(d) {
		offset += d;
		$('offset').textContent = (offset > 0 ? '+' : '') + offset + ' ms';
		scrivi('svOff_' + D.topic, offset);
		clearTimeout(timerSalva);
		if (d) { timerSalva = setTimeout(function () { salva({ o: offset }); }, 1200); costruisciTimeline(); }
	}
	cambiaOffset(0);
	tutti('[data-d]').forEach(function (b) { b.addEventListener('click', function () { cambiaOffset(parseInt(b.getAttribute('data-d'), 10)); }); });

	$('scaricaTxt').addEventListener('click', function () {
		var nuovo = Math.round(GAP - offset);
		invoke('salva_gap', { percorso: PERCORSO, gap: nuovo }).then(function () {
			avvisoBreve('Salvato nel .txt: #GAP:' + nuovo + ' (prima era ' + Math.round(GAP) + '). Una copia dell\'originale è nel file .txt.bak.');
			GAP = nuovo; offset = 0; scrivi('svOff_' + D.topic, 0); $('offset').textContent = '0 ms'; costruisciTimeline();
		}, function (e) { errore('Non riesco a salvare il file: ' + e); });
	});
	var timerAvviso = null;
	function avvisoBreve(t) { var el = $('avviso'); el.textContent = t; el.classList.add('fisso'); clearTimeout(timerAvviso); timerAvviso = setTimeout(function () { el.classList.remove('fisso'); el.textContent = ''; }, 5000); }

	/* ================= audio e video dal disco ================= */
	var yt = null, ytPronto = false, ultimoYt = 0, ultimoPerf = 0, inRiproduzione = false, segnatoOk = true, finito = false, velocita = 1;
	var voce = null, video = null, START = num(S.h.START, 0), VIDEOGAP = num(S.h.VIDEOGAP, 0);
	/* #END (millisecondi dall'inizio del file audio, come in UltraStar Deluxe): la canzone finisce lì anche se l'audio continua */
	var FINE_MS = num(S.h.END, 0), fineFatta = false;
	var audio = AUDIO_YT ? audioDaYoutube(ytIdTxt) : new Audio();
	if (!AUDIO_YT) {
		audio.preload = 'auto';
		var percorsoAudio = D.info.base || D.info.audio;
		try { var byteAudio = await invoke('leggi_file', { percorso: percorsoAudio }); audio.src = URL.createObjectURL(new Blob([byteAudio])); }
		catch (e) { audio.src = file(percorsoAudio); }
	}
	/* Lettore YouTube che fa da «file audio»: stessi comandi di un <audio> (play, pause, currentTime, volume...),
	   così note, punti e pallina seguono il video. La musica la suona il lettore ufficiale di YouTube. */
	function audioDaYoutube(id) {
		var ev = document.createElement('span'), p = null, pronto = false, t0 = 0, vol = 1, vel = 1, vuolePartire = false, timerPartenza = null;
		var a = {
			paused: true, duration: NaN, ended: false, readyState: 0, preload: 'auto', youtube: true,
			addEventListener: function (n, f) { ev.addEventListener(n, f); },
			removeEventListener: function (n, f) { ev.removeEventListener(n, f); },
			play: function () {
				a.paused = false; a.ended = false; vuolePartire = true;
				if (pronto) { try { p.playVideo(); } catch (e) {} }
				ev.dispatchEvent(new Event('play'));
				/* se dopo 6 secondi non è ancora partito (rete lenta o pubblicità), lo dico */
				clearTimeout(timerPartenza);
				timerPartenza = setTimeout(function () { if (vuolePartire && pronto && p.getPlayerState && p.getPlayerState() !== 1) avvisoBreve('YouTube sta caricando o mostra una pubblicità: la canzone parte appena il video comincia.'); }, 6000);
				return Promise.resolve();
			},
			pause: function () { a.paused = true; vuolePartire = false; if (pronto) try { p.pauseVideo(); } catch (e) {} ev.dispatchEvent(new Event('pause')); }
		};
		Object.defineProperty(a, 'currentTime', {
			get: function () { if (!pronto) return t0; try { return Math.max(0, p.getCurrentTime() - VIDEOGAP); } catch (e) { return t0; } },
			set: function (v) { t0 = Math.max(0, v); if (pronto) try { p.seekTo(t0 + VIDEOGAP, true); } catch (e) {} }
		});
		Object.defineProperty(a, 'volume', { get: function () { return vol; }, set: function (v) { vol = v; if (pronto) try { p.setVolume(Math.round(v * 100)); } catch (e) {} } });
		Object.defineProperty(a, 'playbackRate', { get: function () { return vel; }, set: function (v) { vel = v; if (pronto) try { p.setPlaybackRate(v); } catch (e) {} } });
		var cont = document.createElement('div'); cont.className = 'yt-online yt-audio'; cont.innerHTML = '<div id="ytAudio"></div>';
		$('yt').appendChild(cont);
		function guasto(msg) { if (p) try { p.destroy(); } catch (e) {} cont.remove(); errore(msg); }
		caricaApiYoutube().then(function () {
			p = new YT.Player('ytAudio', {
				videoId: id, width: '100%', height: '100%',
				playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0, origin: location.origin },
				events: {
					onReady: function () {
						pronto = true;
						try { p.unMute(); p.setVolume(Math.round(vol * 100)); p.setPlaybackRate(vel); if (t0) p.seekTo(t0 + VIDEOGAP, true); } catch (e) {}
						var f = cont.querySelector('iframe'); if (f) f.setAttribute('tabindex', '-1');
						$('yt').style.background = '#000';
						a.duration = Math.max(1, (p.getDuration() || 0) - VIDEOGAP); a.readyState = 4;
						ev.dispatchEvent(new Event('loadedmetadata'));
						if (vuolePartire) p.playVideo();
					},
					onStateChange: function (e) {
						if (e.data === 1) clearTimeout(timerPartenza);
						if (e.data === 0) { a.paused = true; a.ended = true; vuolePartire = false; ev.dispatchEvent(new Event('ended')); }
						/* YouTube l'ha messo in pausa da solo (per esempio la finestra è stata nascosta): rimetto in moto */
						if (e.data === 2 && vuolePartire) setTimeout(function () { if (vuolePartire) try { p.playVideo(); } catch (x) {} }, 300);
					},
					onError: function (e) {
						var c = e && e.data;
						guasto(c === 100 ? 'Il video YouTube di questa canzone non esiste più o è privato: senza mp3 non si può cantare.' : (c === 101 || c === 150 || c === 153) ? 'Chi ha caricato il video non permette di usarlo fuori da YouTube: senza mp3 non si può cantare. Serve un altro link YouTube o l\'mp3.' : 'Il video YouTube non funziona: senza mp3 non si può cantare.');
					}
				}
			});
		}).catch(function () { guasto('Niente internet: questa canzone non ha l\'mp3 e la musica arriva da YouTube. Collegati a internet o metti l\'mp3 nella cartella.'); });
		return a;
	}
	/* filtro karaoke: toglie quello che sta "al centro" (di solito la voce) tenendo i bassi */
	var ctxA = null, nodi = null;
	function grafo() {
		if (ctxA || voce || AUDIO_YT) return;
		try {
			ctxA = new (window.AudioContext || window.webkitAudioContext)();
			var src = ctxA.createMediaElementSource(audio);
			var dry = ctxA.createGain(), bassi = ctxA.createGain(), lati = ctxA.createGain();
			var passaBasso = ctxA.createBiquadFilter(); passaBasso.type = 'lowpass'; passaBasso.frequency.value = 170;
			var divisore = ctxA.createChannelSplitter(2), sx = ctxA.createGain(), dx = ctxA.createGain();
			dx.gain.value = -1;
			src.connect(dry); src.connect(passaBasso); passaBasso.connect(bassi);
			src.connect(divisore); divisore.connect(sx, 0); divisore.connect(dx, 1);
			sx.connect(lati); dx.connect(lati);
			dry.connect(ctxA.destination); bassi.connect(ctxA.destination); lati.connect(ctxA.destination);
			nodi = { dry: dry, bassi: bassi, lati: lati };
			applicaFiltro();
		} catch (e) { ctxA = null; }
	}
	function applicaFiltro() {
		if (!nodi) return;
		var k = 1 - parseInt($('voceVol').value, 10) / 100;
		nodi.dry.gain.value = 1 - k; nodi.bassi.gain.value = k; nodi.lati.gain.value = k * 0.9;
	}
	if (D.info.base && D.info.voce) {
		voce = new Audio(); voce.preload = 'auto'; voce.src = file(D.info.voce);
		$('voceCantante').title = 'Volume della voce del cantante (questa canzone ha la voce separata)';
		$('volume').parentNode.title = 'Volume della base (la musica senza la voce)';
		$('volMusica').firstChild.nodeValue = '🎵 ' + (window.SV_T ? window.SV_T('Base') : 'Base') + ' ';
		$('volGenerale').hidden = false;
		$('generale').value = leggi('svVolGenerale', '100');
		$('generale').addEventListener('input', function () { scrivi('svVolGenerale', this.value); aggiornaVolume(); });
	} else {
		$('voceCantante').title = 'Abbassa la voce del cantante con il filtro karaoke (funziona meglio sulle canzoni con la voce al centro)';
	}
	$('voceCantante').hidden = false;
	$('voceVol').value = leggi('svVoceVol', '100');
	$('voceVol').addEventListener('input', function () { scrivi('svVoceVol', this.value); if (voce) aggiornaVolume(); else { grafo(); applicaFiltro(); } });
	var schermo = $('yt');
	/* ---------- video online (YouTube): si guarda in diretta, senza scaricarlo ---------- */
	function idYoutube(x) {
		x = String(x || '').trim();
		if (/^[A-Za-z0-9_-]{11}$/.test(x)) return x;
		var m = /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/.exec(x);
		return m ? m[1] : null;
	}
	var ytId = AUDIO_YT ? null : ytIdTxt;
	var modoOnline = leggi('svVideoOnline', 'auto');
	/* auto: il video sul PC se c'è, altrimenti quello online · online: preferisci quello online · no: mai internet */
	var usaOnline = !!ytId && modoOnline !== 'no' && (modoOnline === 'online' || !D.info.video);
	var vOn = null;
	function avvisoVideo(t) {
		var a = document.createElement('div'); a.className = 'avviso-video'; a.textContent = (window.SV_T ? SV_T(t) : t);
		a.setAttribute('data-no-traduci', ''); palco.appendChild(a); setTimeout(function () { a.classList.add('via'); }, 5000); setTimeout(function () { a.remove(); }, 5800);
	}
	/* immagine al posto del video: se è larga (16:9) riempie lo schermo; se è quadrata o stretta (di solito la copertina)
	   si vede intera al centro, con dietro la stessa immagine ingrandita e sfocata, così non viene tagliata */
	function sfondoFisso() {
		var src = D.info.sfondo || D.info.copertina; if (!src) return;
		var u = file(src), img = new Image();
		function applica(larga) {
			tutti('#yt > .sfondo-img').forEach(function (e) { e.remove(); });
			schermo.classList.toggle('copertina-intera', !larga);
			if (larga) { schermo.style.background = 'center/cover no-repeat url("' + u + '")'; return; }
			schermo.style.background = '#000';
			['sfocata', 'intera'].forEach(function (tipo) {
				var d = document.createElement('div'); d.className = 'sfondo-img ' + tipo; d.style.backgroundImage = 'url("' + u + '")';
				schermo.insertBefore(d, schermo.firstChild && tipo === 'intera' ? schermo.firstChild.nextSibling : schermo.firstChild);
			});
		}
		img.onload = function () { applica(img.naturalWidth / img.naturalHeight >= 1.5); };
		img.onerror = function () { applica(true); };
		img.src = u;
	}
	function togliSfondo() { tutti('#yt > .sfondo-img').forEach(function (e) { e.remove(); }); schermo.classList.remove('copertina-intera'); }
	function caricaApiYoutube() {
		return new Promise(function (ok, ko) {
			if (window.YT && window.YT.Player) return ok();
			var t = setTimeout(function () { ko('tempo'); }, 9000);
			var prima = window.onYouTubeIframeAPIReady;
			window.onYouTubeIframeAPIReady = function () { clearTimeout(t); if (prima) try { prima(); } catch (e) {} ok(); };
			var sc = document.createElement('script'); sc.src = 'https://www.youtube.com/iframe_api';
			sc.onerror = function () { clearTimeout(t); ko('rete'); };
			document.head.appendChild(sc);
		});
	}
	function videoOnlineFallito(msg) {
		if (vOn && vOn.p) try { vOn.p.destroy(); } catch (e) {}
		vOn = null; var c = schermo.querySelector('.yt-online'); if (c) c.remove();
		sfondoFisso(); avvisoVideo(msg);
	}
	if (usaOnline) {
		sfondoFisso();
		var cont = document.createElement('div'); cont.className = 'yt-online'; cont.innerHTML = '<div id="ytOnline"></div>';
		schermo.appendChild(cont);
		vOn = { p: null, pronto: false, ultimoSalto: 0 };
		caricaApiYoutube().then(function () {
			if (!vOn) return;
			vOn.p = new YT.Player('ytOnline', {
				videoId: ytId, width: '100%', height: '100%',
				playerVars: { autoplay: 0, controls: 0, disablekb: 1, fs: 0, iv_load_policy: 3, modestbranding: 1, playsinline: 1, rel: 0, mute: 1, origin: location.origin },
				events: {
					onReady: function () {
						if (!vOn) return;
						vOn.pronto = true; try { vOn.p.mute(); vOn.p.setPlaybackRate(audio.playbackRate || 1); } catch (e) {}
						var f = schermo.querySelector('.yt-online iframe'); if (f) { f.setAttribute('tabindex', '-1'); f.setAttribute('allow', 'autoplay; encrypted-media'); }
						if (!audio.paused) { vOn.p.seekTo(Math.max(0, audio.currentTime + VIDEOGAP), true); vOn.p.playVideo(); }
						togliSfondo(); schermo.style.background = '#000';
					},
					onError: function (e) {
						var c = e && e.data;
						videoOnlineFallito(c === 100 ? 'Video online non trovato: forse è stato tolto o è privato.' : (c === 101 || c === 150 || c === 153) ? 'Chi ha caricato il video non permette di vederlo fuori da YouTube: canti con lo sfondo.' : 'Il video online non funziona: canti con lo sfondo.');
					}
				}
			});
		}).catch(function () { videoOnlineFallito('Niente internet: il video online non si può mostrare, canti con lo sfondo.'); });
	} else if (D.info.video) {
		video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto';
		schermo.appendChild(video);
		/* AVI, DivX, Xvid, WMV...: il programma non li sa mostrare, li converte una volta sola in MP4 */
		var DA_CONVERTIRE = /\.(avi|divx|xvid|wmv|flv|mpe?g|vob|3gp|asf|rm|rmvb|ogm|ogv|m2ts|ts)$/i;
		var preparaVideo = function () {
			if (video.dataset.prepara) return; video.dataset.prepara = '1';
			sfondoFisso();
			invoke('video_pronto', { percorso: D.info.video }).then(function (pronto) {
				if (pronto) { video.src = file(pronto); return; }
				return invoke('video_stato', { peso: false }).then(function (st) {
					var ricordata = null; try { ricordata = JSON.parse(localStorage.getItem('svVideoScelta') || 'null'); } catch (e) {}
					if (ricordata && st.presente) return converti(false, ricordata.dove, ricordata.cestino);
					/* chiedo dove salvare il video convertito e, se serve, il permesso di scaricare ffmpeg */
					var dlg = $('chiediConvertitore'), nomeV = D.info.video.split(/[\\/]/).pop(), est = (nomeV.split('.').pop() || '').toUpperCase();
					var audioNelVideo = D.info.audio && D.info.audio === D.info.video;
					$('ccFormato').textContent = est; $('ccVecchio').textContent = nomeV; $('ccNomeMp4').textContent = nomeV.replace(/\.[^.]+$/, '') + '.mp4';
					$('ccCopie').textContent = st.cartellaCopie; $('ccRigaCestino').hidden = !!audioNelVideo;
					if (ricordata) { tutti('input[name=ccDove]').forEach(function (r) { r.checked = r.value === ricordata.dove; }); $('ccCestino').checked = !!ricordata.cestino; }
					$('ccScarico').hidden = st.presente;
					$('ccSi').textContent = st.presente ? '✅ Converti' : '⬇️ Scarica e converti';
					if (!st.presente) {
						$('ccFonte').textContent = st.sistema === 'mac' ? 'evermeet.cx (versione per Mac)' : 'GitHub, progetto BtbN/FFmpeg-Builds (versione ' + (st.sistema === 'windows' ? 'per Windows' : 'per Linux') + ')';
						$('ccCartella').textContent = st.cartella; $('ccPeso').textContent = 'lo sto controllando…';
						invoke('video_stato', { peso: true }).then(function (s2) {
							var dopo = st.sistema === 'mac' ? 'circa 80 MB' : 'circa ' + (s2.mbScarico || 190) + ' MB (resta solo ffmpeg)';
							$('ccPeso').textContent = (s2.mbScarico ? s2.mbScarico + ' MB da scaricare' : 'circa ' + (st.sistema === 'mac' ? 25 : 190) + ' MB da scaricare') + ' · sul disco ' + dopo;
						});
					}
					var aggiornaCestino = function () { $('ccCestino').disabled = !document.querySelector('input[name=ccDove][value=cartella]').checked; };
					tutti('input[name=ccDove]').forEach(function (r) { r.onchange = aggiornaCestino; }); aggiornaCestino();
					$('ccSi').onclick = function () {
						var dove = document.querySelector('input[name=ccDove]:checked').value, cest = dove === 'cartella' && !audioNelVideo && $('ccCestino').checked;
						if ($('ccRicorda').checked) try { localStorage.setItem('svVideoScelta', JSON.stringify({ dove: dove, cestino: cest })); } catch (e) {}
						dlg.close(); converti(!st.presente, dove, cest);
					};
					$('ccNo').onclick = function () { dlg.close(); avvisoBreve('Va bene: canti con la copertina al posto del video.'); };
					dlg.showModal(); $('ccNo').focus();
				});
			});
			function converti(permesso, dove, cestino) {
				var el = $('preparaVideo'); el.hidden = false;
				var via = ascolta('video-avanza', function (e) {
					var p = e.payload || {};
					el.querySelector('b').textContent = p.fase === 'scarico' ? 'Scarico il convertitore video (solo la prima volta)…' : 'Preparo il video (solo la prima volta)… ' + Math.round(p.pct || 0) + '%';
					el.querySelector('i').style.width = (p.fase === 'scarico' ? 3 : (p.pct || 0)) + '%';
				});
				var lavoro = dove === 'cartella'
					? invoke('converti_video_cartella', { percorso: D.info.video, txt: PERCORSO, cestina: !!cestino, scarica: permesso })
					: invoke('converti_video', { percorso: D.info.video, scarica: permesso }).then(function (p) { return { video: p }; });
				lavoro.then(function (r) {
					video.src = file(r.video); if (inRiproduzione) video.play().catch(function () {});
					var msg = r.nome ? '🎬 Video pronto: salvato come ' + r.nome + (r.cestino ? ', il vecchio è nel Cestino' : '') : '🎬 Video pronto!';
					el.querySelector('b').textContent = msg; el.querySelector('i').style.width = '100%';
					if (r.nome) try { localStorage.setItem('svRiscan', '1'); } catch (e) {}
					setTimeout(function () { el.hidden = true; }, 4500);
				}, function (er) {
					el.querySelector('b').textContent = '🎬 Questo video non si può mostrare: ' + String(er).split('\n')[0];
					setTimeout(function () { el.hidden = true; }, 7000);
				}).finally(function () { via.then(function (f) { f(); }); });
			}
		};
		video.addEventListener('error', function () { if (!video.dataset.prepara) preparaVideo(); });
		if (DA_CONVERTIRE.test(D.info.video)) preparaVideo(); else video.src = file(D.info.video);
	} else if (D.info.sfondo || D.info.copertina) {
		sfondoFisso();
	}
	function aggiornaVolume() {
		var f = (typeof fattore === 'number' ? fattore : 1) * (voce ? parseInt($('generale').value, 10) / 100 : 1);
		audio.volume = clamp(parseInt($('volume').value, 10) / 100 * f, 0, 1);
		/* con la voce separata: 🔊 generale muove tutto, 🎵 Base solo la base, 🎙️ Voce solo la voce */
		if (voce) voce.volume = clamp(parseInt($('voceVol').value, 10) / 100 * f, 0, 1);
	}
	function statoCambiato(st) {
		inRiproduzione = (st === 1);
		$('pausa').disabled = false;
		$('pausa').textContent = st === 1 ? '⏸' : '▶';
		if (st === 1) costruisciTimeline();
		if (st === 0) mostraFine();
	}
	audio.addEventListener('play', function () { if (!voce && parseInt($('voceVol').value, 10) < 100) grafo(); if (ctxA && ctxA.state === 'suspended') ctxA.resume(); if (voce) { voce.currentTime = audio.currentTime; voce.play(); } if (video) video.play().catch(function () {}); if (vOn && vOn.pronto) { vOn.p.seekTo(Math.max(0, audio.currentTime + VIDEOGAP), true); vOn.p.playVideo(); } statoCambiato(1); });
	audio.addEventListener('pause', function () { if (voce) voce.pause(); if (video) video.pause(); if (vOn && vOn.pronto) vOn.p.pauseVideo(); statoCambiato(2); });
	audio.addEventListener('ended', function () { statoCambiato(0); });
	audio.addEventListener('loadedmetadata', function () { ytPronto = true; costruisciTimeline(); if (D.coda) setTimeout(function () { $('via').click(); }, 400); });
	if (!AUDIO_YT) audio.addEventListener('error', function () { errore('Non riesco a leggere il file audio: ' + (D.info.base || D.info.audio)); });
	/* stesso "telecomando" che usava il lettore YouTube, così il resto del codice resta uguale */
	yt = {
		getCurrentTime: function () { return audio.currentTime; },
		getDuration: function () { return audio.duration || 0; },
		getPlayerState: function () { return audio.paused ? 2 : 1; },
		playVideo: function () { audio.play().catch(function (e) { errore('Non riesco a far partire l\'audio: ' + e); }); },
		pauseVideo: function () { audio.pause(); },
		seekTo: function (s) { REG.salto(s); audio.currentTime = Math.max(0, s); if (voce) voce.currentTime = audio.currentTime; if (vOn && vOn.pronto) vOn.p.seekTo(Math.max(0, audio.currentTime + VIDEOGAP), true); },
		setVolume: function () { aggiornaVolume(); },
		isMuted: function () { return false; }, unMute: function () {},
		setPlaybackRate: function (r) { if (r !== 1) REG.rompi(); audio.playbackRate = r; if (voce) voce.playbackRate = r; if (video) video.playbackRate = r; if (vOn && vOn.pronto) try { vOn.p.setPlaybackRate(r); } catch (e) {} }
	};
	$('volume').value = leggi('svVol', '80'); aggiornaVolume();
	/* video e voce separata restano agganciati all'audio */
	setInterval(function () {
		if (video && video.readyState > 1) { var t = audio.currentTime + VIDEOGAP; if (Math.abs(video.currentTime - t) > 0.12) video.currentTime = Math.max(0, t); }
		if (voce && !audio.paused && Math.abs(voce.currentTime - audio.currentTime) > 0.06) voce.currentTime = audio.currentTime;
		/* video online: se resta indietro o va avanti di più di un terzo di secondo lo rimette a posto (al massimo ogni 2 secondi) */
		if (vOn && vOn.pronto && vOn.p.getPlayerState) {
			try {
				var st = vOn.p.getPlayerState(), tv = audio.currentTime + VIDEOGAP;
				if (!audio.paused && st !== 1 && st !== 3) vOn.p.playVideo();
				if (audio.paused && st === 1) vOn.p.pauseVideo();
				if (st === 1 && Math.abs(vOn.p.getCurrentTime() - tv) > 0.35 && performance.now() - vOn.ultimoSalto > 2000) { vOn.ultimoSalto = performance.now(); vOn.p.seekTo(Math.max(0, tv), true); }
			} catch (e) {}
		}
	}, 500);

	/* ================= riascolta l'esibizione: la voce si registra mentre canti ================= */
	var REG = (function () {
		var T_ = function (x) { return window.SV_T ? SV_T(x) : x; };
		var attiva = leggi('svRegistra', 'no') === 'si' && !PARTY && !JUKE;
		var rotta = false, partita = false, dati = null;
		var ctxR = null, musicaBuf = null, voci = [], sorgenti = [], inizioCtx = 0, inizioSec = 0, inPlay = false, durata = 0, timerBarra = null, guadMusica = null, guadVoce = null;
		function parti() { if (!attiva || rotta) return; partita = true; invoke('registra_inizia', { ms: audio.currentTime * 1000 }).catch(function () {}); }
		function pausa() { if (attiva && partita) invoke('registra_pausa').catch(function () {}); }
		/* salto avanti o indietro mentre suona: la voce riparte da un pezzo nuovo, nel punto giusto */
		function salto(s) { if (attiva && partita && !audio.paused) invoke('registra_inizia', { ms: Math.max(0, s) * 1000 }).catch(function () {}); }
		/* con la velocità cambiata voce e musica non si possono rimettere insieme */
		function rompi() { if (!attiva || rotta) return; rotta = true; pausa(); }
		function ritardoDi(i) { var g = G[i]; return ritardo + (g && window.SVtelefono && SVtelefono.posto(g.mic.dev) ? ritTel : 0); }
		function fermaSuono() {
			sorgenti.forEach(function (s) { try { s.stop(); } catch (e) {} }); sorgenti = []; inPlay = false;
			clearInterval(timerBarra); var b = $('rsPlay'); if (b) b.textContent = '▶ ' + T_('Riascolta');
		}
		function posizione() { return inPlay ? inizioSec + (ctxR.currentTime - inizioCtx) : inizioSec; }
		function suona(da) {
			fermaSuono(); if (!ctxR) return;
			if (ctxR.state === 'suspended') ctxR.resume();
			da = clamp(da, 0, durata); inizioSec = da; inizioCtx = ctxR.currentTime + 0.05; inPlay = true;
			if (musicaBuf) { var m = ctxR.createBufferSource(); m.buffer = musicaBuf; m.connect(guadMusica); m.start(inizioCtx, da); sorgenti.push(m); }
			voci.forEach(function (v) {
				v.pezzi.forEach(function (p, k) {
					var a = k + 1 < v.pezzi.length ? v.pezzi[k + 1][0] : v.buf.length;
					var lung = (a - p[0]) / v.buf.sampleRate; if (lung <= 0) return;
					var t0 = (p[1] - v.rit) / 1000, t1 = t0 + lung;
					if (t1 <= da) return;
					var dentro = Math.max(0, da - t0), s = ctxR.createBufferSource(); s.buffer = v.buf; s.connect(guadVoce);
					s.start(inizioCtx + Math.max(0, t0 - da), p[0] / v.buf.sampleRate + dentro, lung - dentro); sorgenti.push(s);
				});
			});
			$('rsPlay').textContent = '⏸ ' + T_('Pausa');
			timerBarra = setInterval(function () { var t = posizione(); barra(t); if (t >= durata) { fermaSuono(); inizioSec = 0; barra(0); } }, 200);
		}
		function mmss(s) { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2); }
		function barra(t) { var el = $('rsPos'); if (el) el.style.width = (durata ? t / durata * 100 : 0) + '%'; var tt = $('rsTempo'); if (tt) tt.textContent = mmss(t) + ' / ' + mmss(durata); }
		/* fine della canzone: chiudo i file e preparo il riquadro */
		function fine() {
			var box = $('riascolto'); if (!box) return;
			box.hidden = true;
			if (!attiva || rotta || !partita) return;
			partita = false;
			invoke('registra_fine').then(function (t) {
				try { dati = JSON.parse(t); } catch (e) { dati = null; }
				var tracce = (dati && dati.tracce || []).filter(function (x) { return x.campioni > x.freq * 3; });
				if (!tracce.length) return;
				dati.tracce = tracce;
				box.hidden = false;
				box.innerHTML = '<p class="rs-testa">🎧 ' + T_('La tua esibizione') + '<a href="voce.html" class="rs-voce">🎤 ' + T_('La tua voce') + ' →</a></p>' +
					'<div class="rs-riga"><button type="button" id="rsPlay" class="primario" disabled>⏳ ' + T_('Preparo…') + '</button>' +
					'<div class="rs-barra" id="rsBarra" title="' + T_('Tocca per andare in quel punto') + '"><i id="rsPos"></i></div><span id="rsTempo" class="rs-tempo"></span></div>' +
					'<div class="rs-riga"><label class="cursore">🎙️ ' + T_('Voce') + ' <input type="range" id="rsVoce" min="0" max="200" value="' + leggi('svRiascoltoVoce', '110') + '"></label>' +
					'<label class="cursore">🎵 ' + T_('Musica') + ' <input type="range" id="rsMusica" min="0" max="100" value="' + leggi('svRiascoltoMusica', '70') + '"></label>' +
					'<button type="button" id="rsSalva">💾 ' + T_('Salva') + '</button></div>' +
					(AUDIO_YT ? '<p class="rs-nota">' + T_('La musica arrivava da YouTube: senti e salvi solo la tua voce.') + '</p>' : '') +
					'<p class="rs-nota" id="rsEsito" aria-live="polite"></p>';
				prepara();
			}).catch(function () {});
		}
		async function prepara() {
			try {
				ctxR = new (window.AudioContext || window.webkitAudioContext)();
				guadMusica = ctxR.createGain(); guadVoce = ctxR.createGain(); guadMusica.connect(ctxR.destination); guadVoce.connect(ctxR.destination);
				volumi();
				if (!AUDIO_YT) { var bm = await invoke('leggi_file', { percorso: percorsoAudio }); musicaBuf = await ctxR.decodeAudioData(bm instanceof ArrayBuffer ? bm : new Uint8Array(bm).buffer); }
				voci = [];
				for (var i = 0; i < dati.tracce.length; i++) {
					var tr = dati.tracce[i], bv = await invoke('leggi_file', { percorso: tr.file });
					var buf = await ctxR.decodeAudioData(bv instanceof ArrayBuffer ? bv : new Uint8Array(bv).buffer);
					tr.rit = ritardoDi(tr.g);
					voci.push({ buf: buf, pezzi: tr.pezzi, rit: tr.rit });
				}
				durata = musicaBuf ? musicaBuf.duration : 0;
				voci.forEach(function (v) { var u = v.pezzi[v.pezzi.length - 1]; if (u) durata = Math.max(durata, (u[1] - v.rit) / 1000 + (v.buf.length - u[0]) / v.buf.sampleRate); });
				/* si parte un attimo prima della prima riga cantata */
				var primo = Infinity; voci.forEach(function (v) { if (v.pezzi[0]) primo = Math.min(primo, (v.pezzi[0][1] - v.rit) / 1000); });
				inizioSec = isFinite(primo) ? Math.max(0, primo - 1) : 0;
				barra(inizioSec);
				var b = $('rsPlay'); b.disabled = false; b.textContent = '▶ ' + T_('Riascolta');
				b.onclick = function () {
					/* chi riascolta non vuole che parta la canzone dopo */
					clearInterval(timerCoda); $('prossimaCoda').hidden = true;
					if (inPlay) { inizioSec = posizione(); fermaSuono(); } else suona(inizioSec);
				};
				$('rsBarra').onclick = function (ev) { var r = this.getBoundingClientRect(); var t = clamp((ev.clientX - r.left) / r.width, 0, 1) * durata; if (inPlay) suona(t); else { inizioSec = t; barra(t); } };
				$('rsVoce').oninput = function () { scrivi('svRiascoltoVoce', this.value); volumi(); };
				$('rsMusica').oninput = function () { scrivi('svRiascoltoMusica', this.value); volumi(); };
				$('rsSalva').onclick = salva;
			} catch (e) {
				var p = $('rsPlay'); if (p) { p.textContent = '⚠️ ' + T_('Non riesco a riascoltare'); }
				$('rsEsito').textContent = String(e && e.message || e);
			}
		}
		function volumi() {
			if (!guadVoce) return;
			guadVoce.gain.value = parseInt(leggi('svRiascoltoVoce', '110'), 10) / 100;
			guadMusica.gain.value = parseInt(leggi('svRiascoltoMusica', '70'), 10) / 100;
		}
		function salva() {
			var b = $('rsSalva'), esito = $('rsEsito'); b.disabled = true; esito.textContent = '⏳ ' + T_('Salvo voce e musica in un file…');
			var d = new Date(), z = function (n) { return ('0' + n).slice(-2); };
			var nome = (S.h.ARTIST ? S.h.ARTIST + ' - ' : '') + (S.h.TITLE || 'Esibizione') + ' - ' + d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + ' ' + z(d.getHours()) + '.' + z(d.getMinutes());
			invoke('esibizione_salva', { richiesta: {
				musica: AUDIO_YT ? null : percorsoAudio, ritardo: 0, nome: nome,
				vol_musica: parseInt(leggi('svRiascoltoMusica', '70'), 10) / 100, vol_voce: parseInt(leggi('svRiascoltoVoce', '110'), 10) / 100, cartella: '',
				tracce: dati.tracce.map(function (t) { return { file: t.file, freq: t.freq, pezzi: t.pezzi, rit: t.rit || 0 }; }) } })
				.then(function (p) {
					var dir = String(p).replace(/[\\/][^\\/]*$/, '');
					esito.innerHTML = '✅ ' + T_('Salvata in Musica › StarVoice') + ' <button type="button" id="rsCartella">📂 ' + T_('Apri la cartella') + '</button>';
					$('rsCartella').onclick = function () { invoke('apri_cartella', { percorso: dir }); };
					b.disabled = false;
				}, function (e) { esito.textContent = '⚠️ ' + T_('Non riesco a salvare:') + ' ' + e; b.disabled = false; });
		}
		function ricomincia() { fermaSuono(); if (ctxR) { try { ctxR.close(); } catch (e) {} ctxR = null; } musicaBuf = null; voci = []; rotta = false; partita = false; var box = $('riascolto'); if (box) box.hidden = true; }
		return { parti: parti, pausa: pausa, salto: salto, rompi: rompi, fine: fine, ricomincia: ricomincia };
	})();
	audio.addEventListener('play', function () { REG.parti(); });
	audio.addEventListener('pause', function () { REG.pausa(); });

	/* ================= la voce del profilo: quali note canti e quanto sei preciso (solo il giocatore 1, cioè il profilo in uso) ================= */
	var VOCE = (function () {
		var attiva = !PARTY && !JUKE, h = {}, sec = 0, ultimo = 0;
		function frame(g, nota, midi, ora) {
			if (!attiva || g !== G[0]) return;
			var dt = ultimo ? Math.min(250, ora - ultimo) / 1000 : 0; ultimo = ora; /* anche se lo schermo va lento (TV, PC vecchi) il tempo conta giusto */
			if (!inRiproduzione || !(midi > 0) || !nota || nota.tipo === 'F' || nota.tipo === 'R' || nota.tipo === 'G') return;
			var m = Math.round(midi); if (m < 28 || m > 96) return;
			h[m] = Math.round(((h[m] || 0) + dt) * 1000) / 1000; sec += dt;
		}
		function salva() {
			if (!attiva || sec < 10 || !window.SVvoce) return;
			attiva = false;
			var g = G[0], tot = 0, presi = 0;
			g.righe.forEach(function (r) { if (!inGioco(r) || !r.peso) return; r.note.forEach(function (n) { if (senzaPunti(n)) return; tot += n.durata; presi += Math.min(n.preso, n.durata); }); });
			var V = SVvoce.leggi();
			Object.keys(h).forEach(function (m) { V.h[m] = Math.round(((V.h[m] || 0) + h[m]) * 10) / 10; });
			V.s.push({
				d: Date.now(), t: S.h.TITLE || '', a: S.h.ARTIST || '', p: PERCORSO, sec: Math.round(sec),
				pt: OPZ.modo !== 'karaoke' ? Math.round(punteggio(g)) : null,
				pr: OPZ.modo !== 'karaoke' && tot ? Math.round(presi / tot * 100) : null,
				lo: SVvoce.quota(h, 0.1), hi: SVvoce.quota(h, 0.9), diff: g.diff !== undefined ? g.diff : parseInt(OPZ.diff, 10)
			});
			SVvoce.scrivi(V);
		}
		function azzera() { attiva = !PARTY && !JUKE; h = {}; sec = 0; ultimo = 0; }
		return { frame: frame, salva: salva, azzera: azzera };
	})();

	function tempoMs() {
		var ora = performance.now(), t = audio.currentTime * 1000;
		if (t !== ultimoYt) { ultimoYt = t; ultimoPerf = ora; }
		return (inRiproduzione ? ultimoYt + Math.min(ora - ultimoPerf, 250) * velocita : ultimoYt) + offset;
	}
	function vaiA(msV, bReset) {
		if (!yt) return;
		var bNuova = bReset !== undefined ? bReset : (msV + offset - GAP) / msBattuta;
		riavvolgi(bNuova);
		yt.seekTo(Math.max(0, msV / 1000), true);
	}
	function riavvolgi(b) {
		if (!G.length) return;
		G.forEach(function (g) {
			g.righe.forEach(function (r) {
				if (r.a < b) return;
				r.note.forEach(function (n) { if (n.inizio + n.durata > b) { g.preso -= pesoNota(n) * n.preso; n.preso = 0; n.pb = {}; } });
				if (r.voto !== null) { g.bonus -= r.bonus; r.bonus = 0; r.voto = null; }
			});
			g.preso = Math.max(0, g.preso); g.bonus = Math.max(0, g.bonus); g.tratti = []; g.tAtt = null;
		});
		finito = false; $('fine').hidden = true;
	}

	/* ================= timeline con le parti da cantare ================= */
	function costruisciTimeline() {
		var tl = $('timeline');
		if (!yt || !yt.getDuration || !G.length) return;
		var dur = yt.getDuration() * 1000; if (FINE_MS > 0 && FINE_MS < dur) dur = FINE_MS;
		if (!dur) return;
		tutti('#timeline b').forEach(function (x) { x.remove(); });
		G.forEach(function (g, i) {
			g.righe.forEach(function (r) {
				var el = document.createElement('b');
				var x0 = msVideo(r.da) / dur, x1 = msVideo(r.a) / dur;
				el.style.left = clamp(x0 * 100, 0, 100) + '%'; el.style.width = Math.max(0.15, (x1 - x0) * 100) + '%';
				if (G.length > 1) { el.className = 'g' + (i + 1); }
				if (!inGioco(r)) el.className += ' fuori';
				tl.appendChild(el);
			});
		});
		tl.dataset.dur = dur;
		disegnaOnda();
	}
	/* forma d'onda della musica dietro alla barra: si vedono silenzi, strofe e ritornelli */
	var ONDA = null, ondaChiesta = false;
	function caricaOnda() {
		if (ondaChiesta) return; ondaChiesta = true;
		var perc = D.info.audio || D.info.base; if (!perc) return;
		var chiave = 'svOnda_' + perc, salvata = null;
		try { salvata = JSON.parse(sessionStorage.getItem(chiave) || 'null'); } catch (e) {}
		if (salvata && salvata.punti) { ONDA = salvata; disegnaOnda(); return; }
		invoke('onda_audio', { percorso: perc, punti: 600 }).then(function (o) {
			ONDA = o; try { sessionStorage.setItem(chiave, JSON.stringify(o)); } catch (e) {}
			disegnaOnda();
		}, function () {});
	}
	function disegnaOnda() {
		var tl = $('timeline'); if (!tl) return;
		if (!ONDA) { caricaOnda(); return; }
		var cv = tl.querySelector('canvas.tl-onda');
		if (!cv) { cv = document.createElement('canvas'); cv.className = 'tl-onda'; tl.insertBefore(cv, tl.firstChild); }
		var w = tl.clientWidth, h = tl.clientHeight, dpr = window.devicePixelRatio || 1;
		if (!w || !h) return;
		cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
		var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
		var p = ONDA.punti, n = p.length, dur = parseFloat(tl.dataset.dur || '0') || ONDA.durata_ms;
		var frazione = Math.min(1, ONDA.durata_ms / dur); /* la musica può essere più corta del video */
		var g = c.createLinearGradient(0, 0, 0, h);
		g.addColorStop(0, '#f472b6'); g.addColorStop(.5, '#c4b5fd'); g.addColorStop(1, '#f472b6');
		c.fillStyle = g;
		var colonne = Math.max(40, Math.floor(w * frazione / 4)), larga = w * frazione / colonne;
		for (var i = 0; i < colonne; i++) {
			var a = Math.floor(i / colonne * n), b = Math.max(a + 1, Math.floor((i + 1) / colonne * n)), m = 0;
			for (var k = a; k < b && k < n; k++) m = Math.max(m, p[k]);
			var alt = Math.max(1, m / 255 * (h - 2));
			c.fillRect(i * larga, (h - alt) / 2, Math.max(1, larga - 1), alt);
		}
	}
	window.addEventListener('resize', function () { if (ONDA) disegnaOnda(); });
	/* passando col mouse sulla barra si vede il minuto */
	(function () {
		var tl = $('timeline'), et = document.createElement('span');
		tl.removeAttribute('title'); tl.removeAttribute('data-aiuto');
		et.className = 'tl-tempo'; tl.appendChild(et);
		tl.addEventListener('mousemove', function (ev) {
			var dur = parseFloat(tl.dataset.dur || '0'); if (!dur) return;
			var r = tl.getBoundingClientRect(), f = clamp((ev.clientX - r.left) / r.width, 0, 1), s = Math.round(f * dur / 1000);
			et.textContent = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
			et.style.left = (f * 100) + '%'; et.classList.add('vista');
		});
		tl.addEventListener('mouseleave', function () { et.classList.remove('vista'); });
	})();
	$('timeline').addEventListener('click', function (ev) {
		var dur = parseFloat(this.dataset.dur || '0'); if (!dur) return;
		var r = this.getBoundingClientRect();
		vaiA(clamp((ev.clientX - r.left) / r.width, 0, 1) * dur);
		if (!inRiproduzione && yt) yt.playVideo();
	});

	/* ================= microfoni (gestiti dal programma, anche più dispositivi e canali) ================= */
	var dispositivi = [], micAttivi = false, ctx = null;
	var soglia = (parseInt(leggi('svSoglia', '4'), 10) || 4) / 1000;
	var ritardo = parseInt(leggi('svRitardo', '120'), 10) || 0;
	var ritTel = window.SVtelefono ? SVtelefono.ritardo() : 100;
	/* telefono come microfono: circa 10 volte al secondo ogni telefono riceve testo, nota da cantare, punti e giudizi */
	var telUltimo = 0;
	function mandaAiTelefoni(b) {
		var ora = performance.now();
		if (!window.SVtelefono || ora - telUltimo < 100) return;
		telUltimo = ora;
		G.forEach(function (g) {
			if (!g.telP) return;
			var r = g.righe[g.idx], pr = g.righe[g.idx + 1];
			SVtelefono.stato(g.telP, {
				nome: nomeDi(g), col: g.col.ok, punti: Math.round(g.mostrato || 0),
				riga: r ? r.note.map(function (n) { return [pulisci(n.testo), n.inizio, n.durata, oroNota(n) ? 1 : 0]; }) : [],
				prossima: pr ? pulisci(pr.note.map(function (n) { return n.testo; }).join('')) : '',
				b: b, mspb: msBattuta / velocita, gioca: inRiproduzione,
				target: g.telNota, midi: g.telMidi, tol: g.diff !== undefined ? g.diff : parseInt(OPZ.diff, 10),
				giud: g.telGiud || null
			});
		});
	}
	$('ritardo').value = ritardo; $('ritardoV').textContent = ritardo + ' ms';
	$('ritardo').addEventListener('input', function () { ritardo = parseInt(this.value, 10); scrivi('svRitardo', ritardo); $('ritardoV').textContent = ritardo + ' ms'; });
	function contesto() { return null; }
	function salvaConfigMic() { scrivi('svMicrofoni', JSON.stringify(G.map(function (g) { return { dispositivo: g.mic.dev, canale: g.mic.can }; }))); }
	function assegnazioni() { return G.map(function (g, i) { return { giocatore: i, dispositivo: g.mic.dev || '', canale: parseInt(g.mic.can, 10) }; }); }
	function attivaMicrofoni() {
		return invoke('avvia_microfoni', { assegnazioni: assegnazioni() }).then(function () {
			micAttivi = true; $('micBtn').hidden = true; if (!audio.paused) REG.salto(audio.currentTime); /* microfoni accesi a canzone partita: la voce si registra da qui */ invoke('imposta_soglia', { soglia: soglia }); aggiornaMonitor();
		});
	}
	function aggiornaMonitor() {
		if (!micAttivi) return;
		invoke('imposta_cuffia', { attivo: OPZ.monitor === '1', volume: parseInt($('monVol').value, 10) / 100 * 1.2, eco: parseInt($('monEco').value, 10) / 100 });
	}
	$('monVol').value = leggi('svMonVol', '60'); $('monEco').value = leggi('svMonEco', '35');
	['monVol', 'monEco'].forEach(function (id) { $(id).addEventListener('input', function () { scrivi(id === 'monVol' ? 'svMonVol' : 'svMonEco', this.value); aggiornaMonitor(); }); });
	function riavviaMicrofoni() { salvaConfigMic(); if (micAttivi) attivaMicrofoni().catch(erroreMic); }
	ascolta('voce', function (ev) {
		var ora = performance.now();
		(ev.payload || []).forEach(function (v) { var g = G[v.g]; if (g) { g.nat = { midi: v.midi, liv: v.liv, t: ora }; if (calibra && v.g === 0) calibra.push(v.liv); FURBO.volume(g, v.liv); } });
	});
	/* avvisi sui microfoni (staccato, non trovato, due giocatori sullo stesso): si vedono ma la canzone continua */
	ascolta('errore-microfono', function (ev) {
		var msg = '🎤 ' + ev.payload, t = $('toast');
		if (!t) { var e = $('errore'); e.textContent = msg; e.hidden = false; return; }
		t.textContent = msg; t.hidden = false; clearTimeout(timerToast);
		timerToast = setTimeout(function () { t.hidden = true; }, 12000);
	});
	function elencaMicrofoni() {
		return invoke('elenca_microfoni').then(function (l) { dispositivi = l || []; disegnaRigheGiocatori(); });
	}
	function opzioniCanali(dev) {
		var d = dispositivi.filter(function (x) { return x.id === dev; })[0] || dispositivi.filter(function (x) { return x.predefinito; })[0];
		var n = d ? d.canali : 2, o = '<option value="-1">Canale: tutti</option>';
		for (var c = 0; c < n; c++) o += '<option value="' + c + '">Canale ' + (c + 1) + (n === 2 ? (c === 0 ? ' (sinistro)' : ' (destro)') : '') + '</option>';
		return o;
	}
	function disegnaRigheGiocatori() {
		var cont = $('giocatori'); cont.innerHTML = '';
		G.forEach(function (g, i) {
			var riga = document.createElement('div'); riga.className = 'gruppo giocatore g' + (i + 1);
			var opz = '<option value="">Microfono predefinito</option>' + (window.SVtelefono ? SVtelefono.opzioneMancante(dispositivi, g.mic.dev) : '') + dispositivi.map(function (d) { return '<option value="' + d.id.replace(/"/g, '&quot;') + '"' + (d.id === g.mic.dev ? ' selected' : '') + '>' + d.nome.replace(/</g, '') + (d.canali > 1 ? ' (' + d.canali + ' canali)' : '') + '</option>'; }).join('');
			riga.innerHTML = '<span class="pg" style="--c:' + g.col.ok + '">🎤</span><input class="nome" maxlength="20" style="--c:' + g.col.ok + '" value="' + nomeDi(g).replace(/"/g, '') + '" title="Nome del giocatore">' + (DUETTO && G.length > 1 ? '<span class="vocen">voce ' + (i % 2 + 1) + '</span>' : '') +
				'<select class="selmic">' + opz + '</select><select class="selcan">' + opzioniCanali(g.mic.dev) + '</select>' +
				'<select class="seldiff" title="Difficoltà di questo giocatore: Facile accetta note sbagliate fino a 2 semitoni, Media 1, Difficile solo la nota giusta"><option value="2">😊 Facile</option><option value="1">🙂 Media</option><option value="0">😤 Difficile</option></select>' +
				'<span class="livello" title="Volume del microfono (la tacca bianca è la soglia)"><i></i><b class="tacca"></b></span><b class="notalive"></b>';
			cont.appendChild(riga);
			riga.querySelector('.selcan').value = String(g.mic.can);
			g.diff = parseInt(PARTY ? OPZ.diff : leggi('svDiffG' + i, OPZ.diff), 10);
			riga.querySelector('.seldiff').value = String(g.diff);
			riga.querySelector('.seldiff').addEventListener('change', function () { g.diff = parseInt(this.value, 10); scrivi('svDiffG' + i, this.value); });
			riga.querySelector('.nome').addEventListener('input', function () { var l = nomi(); l[i] = this.value; scrivi('svNomi', JSON.stringify(l)); costruisciPunteggi(); });
			riga.querySelector('.selmic').addEventListener('change', function () { g.mic.dev = this.value; riga.querySelector('.selcan').innerHTML = opzioniCanali(g.mic.dev); g.mic.can = -1; riavviaMicrofoni(); });
			riga.querySelector('.selcan').addEventListener('change', function () { g.mic.can = parseInt(this.value, 10); riavviaMicrofoni(); });
			g.el = { liv: riga.querySelector('.livello i'), nota: riga.querySelector('.notalive'), tacca: riga.querySelector('.tacca') };
		});
		mostraTacca();
	}
	function mostraTacca() { G.forEach(function (g) { if (g.el) g.el.tacca.style.left = Math.min(100, soglia * 500) + '%'; }); }
	$('micBtn').addEventListener('click', function () { attivaMicrofoni().catch(erroreMic); });
	$('soglia').value = Math.round(soglia * 1000);
	$('soglia').addEventListener('input', function () { soglia = parseInt(this.value, 10) / 1000; scrivi('svSoglia', this.value); mostraTacca(); invoke('imposta_soglia', { soglia: soglia }); });
	controllaNuoviMicrofoni();
	window.addEventListener('beforeunload', function () { invoke('ferma_microfoni'); });

	/* ================= calibrazione: la musica suona, tu stai zitto ================= */
	var calibra = null;
	$('calibra').addEventListener('click', function () {
		var btn = this;
		if (!ytPronto) { errore('Il video si sta ancora caricando, riprova tra un attimo.'); return; }
		var parti = function () {
			var r = righeBase[0];
			calibra = [];
			btn.disabled = true;
			avvisoBreve('🤫 Calibrazione: stai in silenzio per 8 secondi, la musica suona…');
			yt.seekTo(Math.max(0, msVideo(r.da) / 1000), true); yt.playVideo();
			setTimeout(function () {
				yt.pauseVideo();
				var v = calibra.slice().sort(function (a, b) { return a - b; });
				calibra = null; btn.disabled = false;
				if (!v.length) { avvisoBreve('Non ho sentito niente dal microfono: controlla quale microfono è scelto.'); return; }
				var p95 = v[Math.floor(v.length * 0.95)] || 0;
				var nuova = clamp(Math.ceil(p95 * 1.35 * 1000), 3, 80);
				soglia = nuova / 1000; $('soglia').value = nuova; scrivi('svSoglia', nuova); mostraTacca();
				avvisoBreve(nuova >= 60 ? '⚠️ La musica arriva molto forte al microfono: abbassa il volume o usa le cuffie. Soglia impostata a ' + nuova + '.' : '✅ Fatto! Soglia impostata a ' + nuova + '. Ora la musica da sola non fa punti: premi "Inizia a cantare".');
			}, 8000);
		};
		if (micAttivi) parti();
		else attivaMicrofoni().then(parti, erroreMic);
	});


	/* ================= webcam ================= */
	var camFlusso = null;
	function aggiornaWebcam() {
		var v = $('cam');
		if (OPZ.webcam === '1') {
			if (camFlusso) return;
			navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, facingMode: 'user' } }).then(function (st) {
				camFlusso = st; v.srcObject = st; v.hidden = false; v.play();
			}).catch(function () { errore('Non riesco ad accendere la webcam.'); OPZ.webcam = '0'; segnaOpzioni(); });
		} else if (camFlusso) { camFlusso.getTracks().forEach(function (t) { t.stop(); }); camFlusso = null; v.hidden = true; }
	}

	/* ================= microfoni furbi ================= */
	/* 1. il ritardo si misura mentre canti: per ogni ritardo possibile conto quante volte la tua voce cade
	      sulla nota giusta; se uno funziona chiaramente meglio di quello in uso, passo a quello.
	   2. la musica delle casse si impara da sola: nei pezzi senza note ascolto quanto arriva al microfono
	      e sotto quel volume non lo conto come voce (come «Calibra», ma senza stare zitti 8 secondi). */
	var FURBO = (function () {
		var OFF = []; for (var o = -200; o <= 300; o += 20) OFF.push(o);
		var I0 = OFF.indexOf(0);
		function nuovo() { return { h: new Float32Array(OFF.length), n: 0, corr: 0, cambi: 0, bleed: [], voce: [], sa: 0, tUlt: 0, avvisato: 0 }; }
		function notaA(g, bb) {
			for (var k = Math.max(0, g.idx - 1); k <= Math.min(g.righe.length - 1, g.idx + 1); k++) {
				var rr = g.righe[k]; if (bb < rr.da - 1 || bb > rr.a + 1) continue;
				for (var q = 0; q < rr.note.length; q++) { var nn = rr.note[q]; if (!senzaPunti(nn) && bb >= nn.inizio && bb < nn.inizio + nn.durata) return nn; }
			}
			return null;
		}
		function vicino(g, bb) {
			for (var k = Math.max(0, g.idx - 1); k <= Math.min(g.righe.length - 1, g.idx + 1); k++) {
				var rr = g.righe[k]; if (bb >= rr.da - 3 && bb <= rr.a + 3) return true;
			}
			return false;
		}
		function frame(g, b, base, midi, ora) {
			var fz = g.fz;
			/* i conti sono in «fotogrammi da 60 al secondo», qualunque sia la velocità dello schermo */
			var peso = fz.tF ? Math.min(6, (ora - fz.tF) / 16.7) : 1; fz.tF = ora;
			if (!fz || OPZ.modo === 'karaoke' || !inRiproduzione || velocita !== 1) return;
			if (midi > 0) {
				for (var j = 0; j < OFF.length; j++) {
					var bb = b - Math.max(0, base + OFF[j]) / msBattuta, nn = notaA(g, bb);
					if (!nn) continue;
					var d = mod12(Math.round(midi) - nn.tono); if (d > 6) d -= 12;
					if (Math.abs(d) <= 1) { fz.h[j] += peso; if (j === OFF.indexOf(fz.corr) && g.nat) { fz.voce.push(g.nat.liv); if (fz.voce.length > 600) fz.voce.shift(); } }
				}
				fz.n += peso;
			}
			if (ora - fz.tUlt > 3000) { fz.tUlt = ora; decidi(g); }
		}
		function perc(a, p) { var v = a.slice().sort(function (x, y) { return x - y; }); return v[Math.min(v.length - 1, Math.floor(v.length * p))] || 0; }
		function decidi(g) {
			var fz = g.fz;
			if (fz.n > 240) {
				var best = 0; for (var j = 1; j < OFF.length; j++) if (fz.h[j] > fz.h[best]) best = j;
				var cur = OFF.indexOf(fz.corr);
				if (best !== cur && fz.h[best] > fz.h[cur] * 1.15 && fz.h[best] - fz.h[cur] > 40) { fz.corr = OFF[best]; fz.cambi++; }
			}
			for (var k = 0; k < OFF.length; k++) fz.h[k] *= 0.97;
			if (fz.bleed.length >= 150) {
				var sa = Math.min(0.06, perc(fz.bleed, 0.8) * 1.3);
				/* mai sopra metà del volume a cui canti davvero: se qualcuno parla nelle pause non ti spegne */
				if (fz.voce.length >= 60) sa = Math.min(sa, perc(fz.voce, 0.5) * 0.5);
				if (sa > soglia * 1.2) {
					fz.sa = sa;
					if (!fz.avvisato && sa > 0.012) { fz.avvisato = 1; avvisoBreve('🔊 Il microfono sente la musica delle casse: la ignoro da solo, così non fa punti.'); }
				} else fz.sa = 0;
			}
		}
		function fine() {
			var misurati = function (tel) {
				return G.filter(function (g) { var t = window.SVtelefono && SVtelefono.posto(g.mic.dev); return !!t === tel && g.fz && g.fz.cambi && g.fz.n > 600; }).map(function (g) { return g.fz.corr; });
			};
			var med = function (a) { var v = a.slice().sort(function (x, y) { return x - y; }); return v[Math.floor(v.length / 2)]; };
			var m = misurati(false), t = misurati(true), T = window.SV_T || function (x) { return x; }, msg = [];
			if (m.length && Math.abs(med(m)) >= 20) {
				var prima = ritardo; ritardo = clamp(ritardo + med(m), 0, 500); scrivi('svRitardo', ritardo);
				$('ritardo').value = ritardo; $('ritardoV').textContent = ritardo + ' ms';
				msg.push(T('Ritardo del microfono') + ': ' + prima + ' → ' + ritardo + ' ms');
			}
			if (t.length && Math.abs(med(t)) >= 20) {
				var pt = ritTel; ritTel = clamp(ritTel + med(t), 0, 600); scrivi('svRitardoTel', ritTel);
				msg.push(T('Ritardo in più dei telefoni') + ': ' + pt + ' → ' + ritTel + ' ms');
			}
			if (msg.length) avvisoBreve('🎯 ' + T('Ho misurato il ritardo mentre cantavi') + '. ' + msg.join(' · '));
		}
		/* ogni volume che arriva dal microfono: se in quel momento nessuno deve cantare, è la musica delle casse */
		function volume(g, liv) {
			var fz = g.fz;
			if (!fz || OPZ.modo === 'karaoke' || !inRiproduzione || velocita !== 1) return;
			var telP = window.SVtelefono ? SVtelefono.posto(g.mic.dev) : 0;
			var bx = (tempoMs() - GAP - (ritardo + (telP ? ritTel : 0))) / msBattuta;
			if (!G.some(function (x) { return vicino(x, bx); })) { fz.bleed.push(liv); if (fz.bleed.length > 900) fz.bleed.shift(); }
		}
		return { nuovo: nuovo, frame: frame, fine: fine, volume: volume };
	})();

	/* ================= microfoni assegnati da soli ================= */
	/* se il microfono scelto per un giocatore non c'è, prendo uno libero; se ne colleghi uno nuovo,
	   va a chi non ne ha o a chi lo divide con un altro giocatore */
	var idVisti = null;
	function eTelefono(dev) { return !!(window.SVtelefono && SVtelefono.posto(dev)); }
	function assegnaDaSoli(nuovi) {
		if (!G.length) return;
		var T = window.SV_T || function (x) { return x; }, cambiati = [];
		var c = function (id) { return dispositivi.some(function (d) { return d.id === id; }); };
		var usato = function (id, tranne) { return G.some(function (x) { return x !== tranne && x.mic.dev === id; }); };
		var liberi = function () { return dispositivi.filter(function (d) { return !eTelefono(d.id) && !usato(d.id); }); };
		G.forEach(function (g) {
			if (!g.mic.dev || eTelefono(g.mic.dev) || c(g.mic.dev)) return;
			var l = (nuovi && nuovi.length ? nuovi.filter(function (d) { return !usato(d.id); }) : []).concat(liberi())[0];
			g.mic.dev = l ? l.id : ''; g.mic.can = -1; cambiati.push([g, l ? l.nome : T('Microfono predefinito')]);
		});
		(nuovi || []).forEach(function (d) {
			if (eTelefono(d.id) || usato(d.id)) return;
			/* chi divide lo stesso microfono e canale con un giocatore prima di lui */
			var g = G.filter(function (x, i) { return i > 0 && G.slice(0, i).some(function (y) { return y.mic.dev === x.mic.dev && (y.mic.can === x.mic.can || x.mic.can < 0 || y.mic.can < 0); }); })[0];
			if (!g) return;
			g.mic.dev = d.id; g.mic.can = -1; cambiati.push([g, d.nome]);
		});
		if (!cambiati.length) return;
		salvaConfigMic(); disegnaRigheGiocatori();
		avvisoBreve('🎤 ' + cambiati.map(function (x) { return nomeDi(x[0]) + ' → ' + x[1]; }).join(' · '));
		if (micAttivi) attivaMicrofoni().catch(erroreMic);
	}
	function controllaNuoviMicrofoni() {
		invoke('elenca_microfoni').then(function (l) {
			l = l || [];
			var ids = l.map(function (d) { return d.id; }).sort().join('|');
			if (idVisti !== null && ids === idVisti) return;
			var prima = idVisti === null ? null : idVisti.split('|');
			idVisti = ids; dispositivi = l;
			var nuovi = prima ? l.filter(function (d) { return prima.indexOf(d.id) < 0; }) : [];
			disegnaRigheGiocatori();
			assegnaDaSoli(nuovi);
		}).catch(function () {});
	}
	setInterval(function () { if (!document.hidden) controllaNuoviMicrofoni(); }, 4000);

	/* ================= riconoscimento della nota ================= */
	var NOMI = window.SV_NOTE || ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
	var mod12 = function (x) { return ((x % 12) + 12) % 12; };
	function analizza(g, ora) {
		var n = g.nat;
		if (!n || ora - n.t > 200) { g.liv *= 0.9; return -1; }
		g.liv = Math.max(n.liv, g.liv * 0.9);
		/* la musica delle casse che arriva al microfono, imparata da sola: sotto quel volume non è voce */
		if (g.fz && g.fz.sa && n.liv < g.fz.sa) return -1;
		if (n.midi !== null && n.midi !== undefined) { g.ultMidi = n.midi; g.ultT = ora; return n.midi; }
		/* la voce c'è ma per un attimo non si capisce la nota: tengo l'ultima (come fa l'orecchio) */
		if (g.ultT && ora - g.ultT < 180 && n.liv >= soglia) return g.ultMidi;
		return -1;
	}

	/* ================= disegno ================= */
	var cv = $('note'), cx = cv.getContext('2d');
	/* sul browser della TV le ombre sfocate rallentano troppo: le spengo */
	if (window.SV_TVWEB) try { Object.defineProperty(cx, 'shadowBlur', { get: function () { return 0; }, set: function () {} }); } catch (e) {}
	function dimensiona() { var r = cv.getBoundingClientRect(), dp = window.devicePixelRatio || 1; cv.width = Math.max(1, Math.round(r.width * dp)); cv.height = Math.max(1, Math.round(r.height * dp)); cx.setTransform(dp, 0, 0, dp, 0, 0); }
	window.addEventListener('resize', dimensiona);
	if (window.ResizeObserver) new ResizeObserver(dimensiona).observe(cv); else dimensiona();
	var scintille = [];
	function arrot(x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
	/* riga da mostrare: si resta sulla riga finita per 3 battute (per vedere l'ultima nota), ma se la riga dopo
	   comincia prima si passa subito: nelle canzoni con le righe attaccate la pagina nuova arriva in tempo */
	function trovaRiga(righe, b) {
		for (var i = 0; i < righe.length; i++) {
			var limite = righe[i].a + 3, dopo = righe[i + 1];
			if (dopo) limite = Math.min(limite, Math.max(righe[i].a, dopo.da - 1));
			if (b < limite) return i;
		}
		return righe.length - 1;
	}

	function disegnaCorsia(g, b, Y0, H, W, sung) {
		var r = g.righe[g.idx], sulVideo = OPZ.layout === 'dietro';
		/* la barra della nota è alta quanto i semitoni accettati: più larga su Facile, sottile su Difficile */
		var tolG = g.diff !== undefined ? g.diff : parseInt(OPZ.diff, 10); if (isNaN(tolG)) tolG = 1; tolG = Math.max(0, Math.min(2, tolG));
		var lo = r.min - 4, hi = Math.max(r.max + 4, lo + 12), pad = 22;
		var X = function (bb) { return pad + (bb - r.da) / Math.max(1, r.a - r.da) * (W - pad * 2); };
		/* spazio libero per il giudizio: sopra la corsia, o sotto per il 2° cantante in un duetto a due */
		var sotto = G.length === 2 && G.indexOf(g) === 1, spG = H > 150 ? 34 : 24;
		var mSu = 14 + (sotto ? 0 : spG), mGiu = 12 + (sotto ? spG : 0);
		g.corsia = { Y0: Y0, H: H, W: W, sotto: sotto, spazio: spG };
		var Y = function (p) { return Y0 + H - mGiu - (p - lo) / (hi - lo) * (H - mSu - mGiu); };
		var hN = Math.max(14 + tolG * 5, Math.min(30 + tolG * 12, (H - mSu - mGiu) / (hi - lo) * [1.3, 2.4, 3.5][tolG]));
		cx.lineWidth = 1;
		for (var p = Math.ceil(lo); p <= hi; p++) { cx.strokeStyle = mod12(p) === 0 ? 'rgba(167,139,250,.14)' : 'rgba(255,255,255,.035)'; cx.beginPath(); cx.moveTo(0, Y(p)); cx.lineTo(W, Y(p)); cx.stroke(); }
		r.note.forEach(function (n) {
			if (n.tipo === 'F') return;
			var oro = oroNota(n), attiva = b >= n.inizio && b < n.inizio + n.durata;
			var x = X(n.inizio), w = Math.max(6, X(n.inizio + n.durata) - x - 3), y = Y(n.tono) - hN / 2;
			var gr = cx.createLinearGradient(0, y, 0, y + hN);
			/* ogni cantante ha le note nel suo colore: fondo scuro, striscia colorata dentro, bordo bianco */
			var rap = rapNota(n);
			if (rap) { gr.addColorStop(0, 'rgba(70,66,96,.55)'); gr.addColorStop(1, 'rgba(40,38,60,.45)'); }
			else if (oro) { gr.addColorStop(0, 'rgba(255,224,140,.6)'); gr.addColorStop(1, 'rgba(255,184,77,.32)'); }
			else { gr.addColorStop(0, hexA(g.col.ok, 0.42)); gr.addColorStop(1, hexA(g.col.ok2, 0.2)); }
			cx.save();
			if (!rap && (attiva || oro)) { cx.shadowColor = oro ? 'rgba(255,209,102,.85)' : hexA(g.col.ok, 0.9); cx.shadowBlur = attiva ? 20 : 8; }
			arrot(x, y, w, hN, hN / 2); cx.fillStyle = sulVideo ? 'rgba(10,8,28,.68)' : 'rgba(10,8,28,.45)'; cx.fill();
			cx.shadowBlur = 0;
			arrot(x, y, w, hN, hN / 2); cx.fillStyle = gr; cx.fill();
			cx.lineWidth = attiva ? 3 : 2.2; cx.strokeStyle = rap ? (attiva ? 'rgba(200,196,220,.7)' : 'rgba(150,146,175,.45)') : oro ? '#ffd166' : (attiva ? '#ffffff' : 'rgba(255,255,255,.82)'); cx.stroke();
			if (!rap && hN >= 14 && w > hN) {
				/* striscia interna nel colore del cantante, come una pista */
				var sp = Math.max(3, hN * 0.24);
				arrot(x + sp, y + sp, w - sp * 2, hN - sp * 2, (hN - sp * 2) / 2); cx.fillStyle = oro ? 'rgba(255,209,102,.55)' : hexA(g.col.ok, 0.55); cx.fill();
			}
			cx.restore();
			/* quanto della nota hai già preso: la nota si riempie */
			var fr = n.durata ? Math.min(1, n.preso / n.durata) : 0;
			if (fr > 0) {
				cx.save(); arrot(x, y, w, hN, hN / 2); cx.clip();
				cx.fillStyle = oro ? 'rgba(255,255,255,' + (0.25 + 0.45 * fr) + ')' : g.col.ok;
				cx.globalAlpha = oro ? 1 : 0.18 + 0.3 * fr; cx.fillRect(x, y, w, hN); cx.restore();
				if (oro && fr > 0.95) { cx.save(); cx.shadowColor = '#fff'; cx.shadowBlur = 20; cx.lineWidth = 2.5; cx.strokeStyle = '#fff'; arrot(x, y, w, hN, hN / 2); cx.stroke(); cx.restore(); }
			}
		});
		cx.lineCap = 'round';
		g.tratti.forEach(function (t) {
			var x0 = X(t.b0), x1 = Math.max(X(t.b1), x0 + 1);
			if (t.ok && t.oro) {
				/* nota d'oro presa: tratto bianco brillante con bordo del colore del giocatore */
				cx.save(); cx.shadowColor = '#fff3c4'; cx.shadowBlur = 22;
				var gr3 = cx.createLinearGradient(0, Y(t.p) - hN / 2, 0, Y(t.p) + hN / 2);
				gr3.addColorStop(0, '#ffffff'); gr3.addColorStop(1, '#fff1b8');
				arrot(x0, Y(t.p) - hN / 2 + 2, x1 - x0, hN - 4, (hN - 4) / 2); cx.fillStyle = gr3; cx.fill();
				cx.lineWidth = 2; cx.strokeStyle = g.col.ok; cx.stroke(); cx.restore();
			} else if (t.ok) {
				cx.save(); cx.shadowColor = g.col.ok; cx.shadowBlur = 14;
				var gr2 = cx.createLinearGradient(x0, 0, x1, 0);
				gr2.addColorStop(0, g.col.ok); gr2.addColorStop(1, g.col.ok2);
				arrot(x0, Y(t.p) - hN / 2 + 2, x1 - x0, hN - 4, (hN - 4) / 2); cx.fillStyle = gr2; cx.fill(); cx.restore();
			} else { cx.strokeStyle = 'rgba(255,255,255,.28)'; cx.lineWidth = 3; cx.beginPath(); cx.moveTo(x0, Y(t.p)); cx.lineTo(x1, Y(t.p)); cx.stroke(); }
		});
		if (b >= r.da - 6 && b <= r.a + 3) {
			var px = X(b), gl = cx.createLinearGradient(0, Y0, 0, Y0 + H);
			gl.addColorStop(0, 'rgba(255,209,102,0)'); gl.addColorStop(.5, 'rgba(255,209,102,.9)'); gl.addColorStop(1, 'rgba(255,209,102,0)');
			cx.strokeStyle = gl; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(px, Y0 + 4); cx.lineTo(px, Y0 + H - 4); cx.stroke();
			if (sung) {
				var sx = X(sung.b);
				cx.save(); cx.shadowColor = sung.oro ? '#fff' : (sung.ok ? g.col.ok : '#fff'); cx.shadowBlur = sung.oro ? 26 : 16;
				cx.fillStyle = sung.oro ? '#fff' : (sung.ok ? g.col.ok : 'rgba(255,255,255,.8)');
				cx.beginPath(); cx.arc(sx, Y(sung.p), sung.oro ? 8 : 6, 0, Math.PI * 2); cx.fill(); cx.restore();
				if (sung.oro) { cx.fillStyle = '#ffd166'; cx.font = '700 13px system-ui'; cx.textAlign = 'center'; cx.fillText('★', sx, Y(sung.p) - 12); }
			}
		}
		if (G.length > 1) {
			/* pallino con l'iniziale e il nome, in alto a sinistra della corsia */
			var nm = nomeDi(g), yy = Y0 + (g.corsia && g.corsia.sotto ? H - 16 : 16);
			cx.save(); cx.font = '800 12px system-ui';
			cx.fillStyle = g.col.ok; cx.beginPath(); cx.arc(18, yy, 11, 0, Math.PI * 2); cx.fill();
			cx.fillStyle = '#0b0a1e'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(nm.charAt(0).toUpperCase(), 18, yy + 0.5);
			var lw = cx.measureText(nm).width + 14;
			arrot(34, yy - 10, lw, 20, 10); cx.fillStyle = 'rgba(255,255,255,.92)'; cx.fill();
			cx.fillStyle = '#0b0a1e'; cx.textAlign = 'left'; cx.fillText(nm, 41, yy + 0.5);
			cx.restore();
			g.etich = { x: 34 + lw + 10, y: yy }; /* qui accanto va «Prossima riga tra…», così non copre le note */
			if (g.giud && performance.now() - g.giud.t < 1500) {
				var al = 1 - (performance.now() - g.giud.t) / 1500;
				cx.globalAlpha = al; cx.fillStyle = g.giud.c; cx.font = '800 18px system-ui'; cx.textAlign = 'center'; cx.fillText(window.SV_T ? SV_T(g.giud.testo) : g.giud.testo, W / 2, Y0 + 20); cx.globalAlpha = 1;
			}
		}
		g.geo = { X: X, Y: Y };
	}

	/* ================= testo e pallina ================= */
	var pallinaEl = $('pallina'), costruita = [-1, -1], spans = [[], []];
	function costruisciRiga(k, g) {
		costruita[k] = g.idx;
		var cont = $(k === 0 ? 'riga' : 'riga2'); cont.innerHTML = ''; spans[k] = [];
		g.righe[g.idx].note.forEach(function (n) {
			var s = document.createElement('span'); s.textContent = pulisci(n.testo);
			if (oroNota(n)) s.className = 'oro'; if (n.tipo === 'F') s.className = 'libero'; if (rapNota(n)) s.className = 'rap';
			cont.appendChild(s); spans[k].push(s);
		});
		if (k === 0) { var p = g.righe[g.idx + 1]; $('prossima').textContent = p ? pulisci(p.note.map(function (n) { return n.testo; }).join('')) : ''; }
	}
	function aggiornaRiga(k, g, b) {
		var r = g.righe[g.idx];
		for (var i = 0; i < r.note.length; i++) {
			var n = r.note[i], p = (b - n.inizio) / n.durata, dentro = p > 0 && p < 1;
			spans[k][i].style.setProperty('--p', (clamp(p, 0, 1) * 100).toFixed(1) + '%');
			spans[k][i].classList.toggle('ora', dentro);
		}
		/* scia luminosa che arriva da sinistra e tocca la prima sillaba quando si deve cantare */
		var arr = $(k === 0 ? 'arrivo' : 'arrivo2'), prima = r.note[0], el0 = spans[k][0];
		var prec = g.righe[g.idx - 1], libero = prec ? (r.da - prec.a) * msBattuta : 4000;
		var lead = clamp(libero * 0.9, 900, 3200), manca = (prima.inizio - b) * msBattuta / velocita;
		if (arr && el0 && manca > 0 && manca < lead && inRiproduzione) {
			var pr = 1 - manca / lead, testa = el0.offsetLeft;
			arr.style.top = (el0.offsetTop + $(k === 0 ? 'riga' : 'riga2').offsetTop) + 'px';
			arr.style.height = el0.offsetHeight + 'px';
			arr.style.width = Math.max(0, testa * pr) + 'px';
			arr.style.opacity = Math.min(1, pr * 1.6);
			arr.classList.toggle('vicino', pr > 0.85);
		} else if (arr) { arr.style.opacity = 0; }
		if (k !== 0) return;
		if (OPZ.pallina !== '1' || !spans[0].length || b < r.da - 8 || b > r.a + 3) { pallinaEl.style.opacity = 0; return; }
		var centro = function (j) { var el = spans[0][j]; return el.offsetLeft + el.offsetWidth / 2; };
		var alto = spans[0][0].offsetTop, x, salto, i0 = -1;
		for (i = 0; i < r.note.length; i++) if (b >= r.note[i].inizio) i0 = i;
		if (i0 < 0) { var t0 = clamp((b - (r.da - 8)) / 8, 0, 1); x = centro(0) - (1 - t0) * 60; salto = Math.sin(Math.PI * t0) * 26; }
		else if (i0 >= r.note.length - 1) {
			/* ultima sillaba: la pallina scorre fino in fondo alla parola mentre la canti */
			var ul = r.note[r.note.length - 1], eu = spans[0][r.note.length - 1], tu = clamp((b - ul.inizio) / Math.max(0.5, ul.durata), 0, 1);
			x = centro(r.note.length - 1) + (eu.offsetLeft + eu.offsetWidth - 6 - centro(r.note.length - 1)) * tu; salto = 0;
		}
		else {
			var a = r.note[i0], z = r.note[i0 + 1], t = clamp((b - a.inizio) / Math.max(0.5, z.inizio - a.inizio), 0, 1);
			x = centro(i0) + (centro(i0 + 1) - centro(i0)) * t; salto = Math.sin(Math.PI * t) * Math.min(34, 10 + (z.inizio - a.inizio) * 3);
		}
		pallinaEl.style.opacity = 1;
		pallinaEl.style.transform = 'translate(' + (x - 7).toFixed(1) + 'px,' + (alto - 16 - salto).toFixed(1) + 'px)';
	}

	/* ================= giudizi e punteggi ================= */
	/* Come in UltraStar Deluxe: a fine riga un riquadro con il giudizio (da "orribile!" a "perfetto!")
	   e i punti bonus, che sale verso il punteggio; sotto il punteggio una barra che diventa verde se canti bene. */
	var GIUDIZI = [null, ['Orribile!', '#ef4444'], ['Mediocre!', '#f97316'], ['Scarso!', '#f59e0b'], ['Non male!', '#eab308'],
		['Buono!', '#a3e635'], ['Ottimo!', '#4ade80'], ['Eccezionale!', '#2dd4bf'], ['Perfetto!', '#fde047']];
	function giudica(g, r) {
		if (r.voto !== null || !r.peso || !inGioco(r) || OPZ.modo === 'karaoke') return;
		var fatto = 0; r.note.forEach(function (n) { fatto += pesoNota(n) * Math.min(n.preso, n.durata); });
		var q = fatto / r.peso; r.voto = q;
		var perfezione = clamp(q * 1.08, 0, 1); /* un piccolo aiuto, come in UltraStar: non serve essere perfetti al 100% */
		r.bonus = g.nRighe ? 1000 / g.nRighe * perfezione : 0; g.bonus += r.bonus;
		var voto = Math.round(perfezione * 8);
		/* combo: note prese bene una dopo l'altra (almeno metà della nota) */
		r.note.forEach(function (n) {
			if (senzaPunti(n) || !n.durata) return;
			if (n.preso / n.durata >= 0.5) { g.combo = (g.combo || 0) + 1; g.comboMax = Math.max(g.comboMax || 0, g.combo); } else g.combo = 0;
			if (oroNota(n)) { g.oroTot = (g.oroTot || 0) + 1; if (n.preso / n.durata >= 0.8) g.oroPresi = (g.oroPresi || 0) + 1; }
		});
		if (voto === 8) g.righePerfette = (g.righePerfette || 0) + 1;
		g.righeGiudicate = (g.righeGiudicate || 0) + 1;
		mostraCombo(g);
		g.rbMeta = clamp((g.rbMeta === undefined ? 0.5 : g.rbMeta) + (voto / 20 - 0.26), 0, 1);
		if (voto > 0) popupRiga(g, voto, Math.round(r.bonus));
		if (voto === 8) { var pl = $('palco'); pl.classList.remove('lampo'); void pl.offsetWidth; pl.classList.add('lampo'); }
	}
	var contaGiud = 0;
	/* colore #rrggbb con trasparenza */
	function hexA(h, a) { var n = parseInt(h.slice(1), 16); return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')'; }
	function popupRiga(g, voto, bonus) {
		var box = cv.parentNode, c = g.corsia; if (!box || !c) return;
		var gd = GIUDIZI[voto], el = document.createElement('div');
		el.className = 'popup-riga v' + voto + (c.sotto ? ' giu' : '');
		/* al centro della propria corsia, nello spazio lasciato libero dalle note */
		el.style.left = (cv.offsetLeft + c.W / 2) + 'px';
		el.style.top = (cv.offsetTop + (c.sotto ? c.Y0 + c.H - c.spazio / 2 - 4 : c.Y0 + c.spazio / 2 + 4)) + 'px';
		el.style.setProperty('--ps', c.spazio > 30 ? 1 : 0.8);
		el.style.setProperty('--pc', gd[1]);
		el.innerHTML = '<b>' + (window.SV_T ? SV_T(gd[0]) : gd[0]) + '</b>' + (bonus > 0 ? '<small>+' + bonus + '</small>' : '');
		box.appendChild(el);
		setTimeout(function () { el.remove(); }, 1500);
		g.telGiud = { id: 'g' + (++contaGiud), testo: window.SV_T ? SV_T(gd[0]) : gd[0], col: gd[1], bonus: bonus, voto: voto };
	}
	function costruisciPunteggi() {
		$('punteggi').innerHTML = G.map(function (g) { return '<div class="punti" style="--c:' + g.col.ok + '">' + (G.length > 1 ? '<em>' + nomeDi(g).replace(/[<>&]/g, '') + '</em>' : '') + '<span>0</span><small>/ 10000</small><b class="combo" hidden></b><i class="barra-voto"><b></b></i></div>'; }).join('');
		G.forEach(function (g, i) { var box = $('punteggi').children[i]; g.elPunti = box.querySelector('span'); g.elBarra = box.querySelector('.barra-voto b'); g.elCombo = box.querySelector('.combo'); g.rbPos = 0.5; g.rbMeta = 0.5; });
	}
	/* "Combo 12": compare da 5 note di fila, con un piccolo salto quando cresce */
	function mostraCombo(g) {
		var el = g.elCombo; if (!el) return;
		var c = g.combo || 0;
		el.hidden = c < 5;
		if (c >= 5) { el.textContent = 'Combo ' + c; el.classList.remove('salta'); void el.offsetWidth; el.classList.add('salta'); }
	}
	var record = Math.max(D.record || 0, parseInt(leggi('svRec_' + D.topic, '0'), 10) || 0);
	$('record').textContent = record;

	/* ================= record, statistiche e medley ================= */
	function leggiJson(k, d) { try { return JSON.parse(leggi(k, '')) || d; } catch (e) { return d; } }
	function salvaRisultati() {
		var adesso = Date.now(), secondi = Math.max(0, Math.round(audio.currentTime - START)), nuovi = [];
		var stat = leggiJson('svStat', {});
		G.forEach(function (g) {
			var nome = nomeDi(g), pt = Math.round(punteggio(g));
			var s0 = stat[nome] || { canzoni: 0, totale: 0, migliore: 0, secondi: 0, ultima: 0, titoloMigliore: '' };
			s0.canzoni++; s0.totale += pt; s0.secondi += secondi; s0.ultima = adesso;
			if (pt > s0.migliore) { s0.migliore = pt; s0.titoloMigliore = (S.h.ARTIST || '') + ' - ' + (S.h.TITLE || ''); }
			if (DUETTO && G.length > 1) s0.duetti = (s0.duetti || 0) + 1;
			var lingua = (S.h.LANGUAGE || '').trim().toLowerCase();
			if (lingua) { s0.lingue = s0.lingue || []; if (s0.lingue.indexOf(lingua) < 0) s0.lingue.push(lingua); }
			stat[nome] = s0;
			nuovi.push({ nome: nome, punti: pt, data: adesso, diff: OPZ.diff, gioc: G.length });
		});
		scrivi('svStat', JSON.stringify(stat));
		var h = '';
		/* trofei */
		var trofeiNuovi = [];
		if (window.SVtrofei && OPZ.modo !== 'karaoke') {
			var migliorePt = Math.max.apply(null, G.map(function (g) { return Math.round(punteggio(g)); }));
			var medleyFinito = false;
			if (D.medley) { var cc = coda(), pp = posInCoda(); medleyFinito = pp >= 0 && pp + 1 >= cc.length && cc.length >= 3; }
			G.forEach(function (g) {
				var nome = nomeDi(g), pt = Math.round(punteggio(g)), oroTot = 0, oroPreso = 0, perfette = 0;
				g.righe.forEach(function (r) { if (!inGioco(r) || !r.peso) return; if ((r.voto || 0) >= .9) perfette++; r.note.forEach(function (n) { if (oroNota(n)) { oroTot += n.durata; oroPreso += Math.min(n.preso, n.durata); } }); });
				var ctx = { punti: pt, intera: OPZ.durata === 'intera', diff: g.diff !== undefined ? g.diff : parseInt(OPZ.diff, 10), oroTot: oroTot, oroPerc: oroTot ? oroPreso / oroTot * 100 : 0,
					perfette: perfette, stat: stat[nome], medleyFinito: medleyFinito, vinto: G.length > 1 && pt === migliorePt && G.filter(function (x) { return Math.round(punteggio(x)) === pt; }).length === 1 };
				window.SVtrofei.controlla(nome, ctx).forEach(function (t) { trofeiNuovi.push({ t: t, nome: nome }); });
			});
		}
		if (trofeiNuovi.length) h += '<div class="trofei-fine"><p class="dett">🏅 Trofei sbloccati</p>' + trofeiNuovi.map(function (x) { return '<span><b>' + x.t.icona + '</b> ' + x.t.nome + (G.length > 1 ? ' <small>' + x.nome.replace(/[<>&]/g, '') + '</small>' : '') + '</span>'; }).join('') + '</div>';
		if (OPZ.durata === 'intera') {
			var cl = leggiJson('svClassifica', {});
			var lista = (cl[PERCORSO] || []).concat(nuovi).sort(function (a, b) { return b.punti - a.punti; }).slice(0, 10);
			cl[PERCORSO] = lista; scrivi('svClassifica', JSON.stringify(cl));
			var DIFF = { '2': 'facile', '1': 'media', '0': 'difficile' };
			h = '<div class="classifica"><p class="dett">🏆 Classifica di questa canzone</p><ol>' + lista.slice(0, 5).map(function (x) {
				var nuovo = nuovi.indexOf(x) >= 0;
				return '<li class="' + (nuovo ? 'nuovo' : '') + '"><b>' + String(x.nome).replace(/[<>&]/g, '') + '</b> <span>' + x.punti + '</span> <small>' + new Date(x.data).toLocaleDateString((window.SV_LOCALE || 'it-IT')) + ' · ' + (DIFF[x.diff] || '') + '</small></li>';
			}).join('') + '</ol></div>';
		}
		if (D.medley) {
			var m = leggiJson('svMedleyGiro', { canzoni: 0, totali: {} });
			m.canzoni++;
			G.forEach(function (g) { var n = nomeDi(g); m.totali[n] = (m.totali[n] || 0) + Math.round(punteggio(g)); });
			try { sessionStorage.setItem('svMedleyGiro', JSON.stringify(m)); } catch (e) {}
			var c = coda(), pos = posInCoda(), ultimo = pos < 0 || pos + 1 >= c.length;
			var nomiM = Object.keys(m.totali).sort(function (a, b) { return m.totali[b] - m.totali[a]; });
			h += '<div class="medleytot"><p class="dett">🎶 Medley: canzone ' + m.canzoni + (c.length ? ' di ' + c.length : '') + (ultimo ? ' — finito!' : '') + '</p>' +
				nomiM.map(function (n) { return '<p><b>' + n.replace(/[<>&]/g, '') + '</b> ' + m.totali[n] + ' punti</p>'; }).join('') + '</div>';
			if (ultimo) try { sessionStorage.removeItem('svMedleyGiro'); } catch (e) {}
		}
		return h;
	}
	if (D.medley) { leggiJson = (function (orig) { return function (k, d) { if (k === 'svMedleyGiro') { try { return JSON.parse(sessionStorage.getItem(k)) || d; } catch (e) { return d; } } return orig(k, d); }; })(leggiJson); }

	/* 8 livelli a fine canzone, dal più alto */
	var LIVELLI = [
		[9500, 'StarVoice!', '🌟', 'S+', '#fde047'], [8800, 'Superstar', '⭐', 'S', '#facc15'], [8000, 'Rockstar', '🤘', 'A+', '#f472b6'],
		[7000, 'In classifica', '📈', 'A', '#a78bfa'], [5500, 'Gruppo spalla', '🎸', 'B', '#60a5fa'], [4000, 'Serata al karaoke', '🍻', 'C', '#34d399'],
		[2000, 'Cantante da doccia', '🚿', 'D', '#5eead4'], [0, 'Prova microfono', '🎙️', 'E', '#94a3b8']];
	function livelloDi(tot) { for (var i = 0; i < LIVELLI.length; i++) if (tot >= LIVELLI[i][0]) return LIVELLI[i]; return LIVELLI[LIVELLI.length - 1]; }
	function mostraFine() {
		if (finito) return; finito = true;
		if (yt && yt.getPlayerState && yt.getPlayerState() === 1 && INT.a !== Infinity) yt.pauseVideo();
		G.forEach(function (g) { g.righe.forEach(function (r) { giudica(g, r); }); });
		var html = '';
		if (OPZ.modo === 'karaoke') html = JUKE ? '<p class="voto">📻 Jukebox</p>' : '<p class="voto">Bravo! 🎤</p>';
		else {
			var migliore = 0;
			html = '<div class="esiti">' + G.map(function (g) {
				var tot = Math.round(punteggio(g)); migliore = Math.max(migliore, tot);
				var lv = livelloDi(tot), T_ = window.SV_T || function (x) { return x; };
				var oroTot = 0, oroPreso = 0, barre = '', righeV = [];
				g.righe.forEach(function (r) {
					if (!inGioco(r) || !r.peso) return;
					r.note.forEach(function (n) { if (oroNota(n)) { oroTot += n.durata; oroPreso += Math.min(n.preso, n.durata); } });
					var q = r.voto || 0; righeV.push({ q: q, t: pulisci(r.note.map(function (n) { return n.testo; }).join('')).trim() });
					barre += '<i style="height:' + Math.max(4, q * 100) + '%;background:' + (q >= .7 ? g.col.ok : (q >= .4 ? '#ffd166' : '#f87171')) + '" title="' + Math.round(q * 100) + '%"></i>';
				});
				var peggiori = righeV.slice().sort(function (a, b) { return a.q - b.q; }).slice(0, 3).filter(function (x) { return x.q < 0.7; });
				return '<div class="esito" style="--c:' + g.col.ok + '">' + (G.length > 1 ? '<p class="chi">' + nomeDi(g).replace(/[<>&]/g, '') + '</p>' : '') +
					'<div class="livello-fine" style="--lc:' + lv[4] + '"><span class="lf-ico">' + lv[2] + '</span><span class="lf-sigla">' + lv[3] + '</span><b>' + T_(lv[1]) + '</b></div>' +
					'<p class="tot"><span>' + tot + '</span><small> punti</small></p>' +
					'<div class="stat-fine"><div><b>' + (g.comboMax || 0) + '</b><small>' + T_('Combo massimo') + '</small></div><div><b>' + (g.righePerfette || 0) + '<em>/' + righeV.length + '</em></b><small>' + T_('Righe perfette') + '</small></div><div><b>' + (g.oroTot ? (g.oroPresi || 0) + '<em>/' + g.oroTot + '</em>' : '—') + '</b><small>' + T_('Note d\'oro') + '</small></div></div>' +
					'<div class="scala-livelli" title="' + T_('Gli 8 livelli') + '">' + LIVELLI.slice().reverse().map(function (x) { return '<i class="' + (x === lv ? 'su' : '') + '" style="--lc:' + x[4] + '" title="' + T_(x[1]) + ' · ' + x[0] + '+">' + x[3] + '</i>'; }).join('') + '</div>' +
					'<div class="barre" title="Precisione riga per riga">' + barre + '</div>' +
					(peggiori.length ? '<p class="dett">Da ripassare:</p><ul class="peggiori">' + peggiori.map(function (x) { return '<li>' + x.t.replace(/[<>&]/g, '') + ' <em>' + Math.round(x.q * 100) + '%</em></li>'; }).join('') + '</ul>' : '') +
					'</div>';
			}).join('') + '</div>';
			if (G.length > 1) {
				var ord = G.slice().sort(function (x, y) { return punteggio(y) - punteggio(x); });
				var pari = Math.round(punteggio(ord[0])) === Math.round(punteggio(ord[1]));
				html = '<p class="voto">' + (pari ? 'Pareggio!' : 'Vince ' + nomeDi(ord[0]).replace(/[<>&]/g, '') + '!') + '</p>' + html;
			}
			html += salvaRisultati();
			if (migliore > record && OPZ.durata === 'intera') { $('recordFine').textContent = '🏆 Nuovo record!'; record = migliore; $('record').textContent = migliore; scrivi('svRec_' + D.topic, migliore); }
			else $('recordFine').textContent = OPZ.durata === 'corta' ? 'Versione corta: la classifica vale solo per la canzone intera.' : 'Record: ' + record;
		}
		if (PARTY) {
			/* i punti tornano al Party */
			try { var P = JSON.parse(leggi('svParty', 'null')); if (P && P.turno) { P.esito = { punti: G.map(function (g) { return Math.round(punteggio(g)); }) }; scrivi('svParty', JSON.stringify(P)); } } catch (e) {}
			html = '<div class="party-ritorno"><a href="party.html" class="primario grande pulsante-a">🎉 Torna al Party</a><small id="partyConto">Si torna da soli tra 10 secondi…</small></div>' + html;
			var sec = 10, tm = setInterval(function () { sec--; var el = $('partyConto'); if (el) el.textContent = 'Si torna da soli tra ' + sec + ' secondi…'; if (sec <= 0) { clearInterval(tm); location.href = 'party.html'; } }, 1000);
		}
		$('resoconto').innerHTML = html;
		$('fine').hidden = false;
		REG.fine(); VOCE.salva(); FURBO.fine();
		prossimaDallaCoda();
	}

	/* ================= playlist ================= */
	function coda() {
		if (JUKE) { try { return JSON.parse(sessionStorage.getItem('svJukebox')) || []; } catch (e) { return []; } }
		try { return JSON.parse(leggi('svCoda', '[]')) || []; } catch (e) { return []; }
	}
	function salvaCoda(c) { if (JUKE) { try { sessionStorage.setItem('svJukebox', JSON.stringify(c)); } catch (e) {} } else scrivi('svCoda', JSON.stringify(c)); disegnaCoda(); if (window.SVtelefono) SVtelefono.mandaCoda(); }
	window.addEventListener('sv-coda', function () { disegnaCoda(); });
	function posInCoda() { var c = coda(); for (var i = 0; i < c.length; i++) if (c[i].p === PERCORSO) return i; return -1; }
	function disegnaCoda() {
		var c = coda(), el = $('coda');
		if (!c.length) { el.hidden = true; return; }
		var pos = posInCoda();
		el.hidden = false;
		el.innerHTML = '<div class="testa-coda"><b>🎶 Playlist (' + c.length + ')</b><button id="svuota">Svuota</button></div><ol>' + c.map(function (x, i) {
			return '<li class="' + (i === pos ? 'ora' : '') + '"><a href="' + (x.p ? 'canto.html?p=' + encodeURIComponent(x.p) : '?t=' + x.t) + '&coda=1' + (D.medley ? '&medley=1' : '') + (JUKE ? '&jukebox=1' : '') + '">' + String(x.n).replace(/[<>&]/g, '') + '</a><button data-via="' + i + '" title="Togli">✕</button></li>';
		}).join('') + '</ol>';
		$('svuota').onclick = function () { salvaCoda([]); };
		tutti('#coda [data-via]').forEach(function (b) { b.onclick = function () { var c2 = coda(); c2.splice(parseInt(b.getAttribute('data-via'), 10), 1); salvaCoda(c2); }; });
	}
	var timerCoda = null;
	function prossimaDallaCoda() {
		var c = coda(), pos = posInCoda(), el = $('prossimaCoda');
		if (OPZ.continua !== '1' || pos < 0 || pos + 1 >= c.length) { el.hidden = true; return; }
		var nx = c[pos + 1], sec = D.medley ? 4 : JUKE ? 5 : 10;
		el.hidden = false;
		var scrivi2 = function () { el.innerHTML = '▶ Prossima: <b>' + String(nx.n).replace(/[<>&]/g, '') + '</b> tra ' + sec + ' s <button id="fermaCoda">Ferma</button>'; $('fermaCoda').onclick = function () { clearInterval(timerCoda); el.hidden = true; }; };
		scrivi2();
		clearInterval(timerCoda);
		timerCoda = setInterval(function () { sec--; if (sec <= 0) { clearInterval(timerCoda); vaiProssima(); } else scrivi2(); }, 1000);
	}
	function vaiProssima() { var c = coda(), pos = posInCoda(); if (pos >= 0 && pos + 1 < c.length) location.href = 'canto.html?p=' + encodeURIComponent(c[pos + 1].p) + '&coda=1' + (D.medley ? '&medley=1' : '') + (JUKE ? '&jukebox=1' : ''); }
	disegnaCoda();
	/* canzoni cantate di recente (per la libreria) e "tocca a…" se nella coda è scelto chi canta */
	(function () {
		try {
			var r = JSON.parse(leggi('svRecenti', '[]')) || [];
			r = r.filter(function (x) { return x.p !== PERCORSO; }); r.unshift({ p: PERCORSO, t: Date.now() });
			scrivi('svRecenti', JSON.stringify(r.slice(0, 60)));
		} catch (e) {}
		var c = coda(), pos = posInCoda();
		if (pos >= 0 && c[pos].chi && $('pVia')) {
			var el = document.createElement('p'); el.className = 'tocca-a'; el.setAttribute('data-no-traduci', '');
			el.innerHTML = '🎤 ' + (window.SV_T ? SV_T('Tocca a:') : 'Tocca a:') + ' <b>' + String(c[pos].chi).replace(/[<>&]/g, '') + '</b>';
			$('pVia').parentNode.insertBefore(el, $('pVia'));
		}
	})();

	/* ================= ciclo principale ================= */
	var ultimoFrame = 0, inUscita = false;
	function ciclo(ora) {
		requestAnimationFrame(ciclo);
		if (FINE_MS > 0 && !fineFatta && inRiproduzione && audio.currentTime * 1000 >= FINE_MS) { fineFatta = true; audio.pause(); statoCambiato(0); return; }
		if (!G.length) return;
		var ms = tempoMs(), b = (ms - GAP) / msBattuta;
		var dt = ultimoFrame ? (ora - ultimoFrame) / msBattuta * velocita : 0;
		ultimoFrame = ora;
		var punti = OPZ.modo !== 'karaoke', tol = parseInt(OPZ.diff, 10);
		var W = cv.clientWidth, H = cv.clientHeight;
		/* pulisce tutta la tela in pixel veri: se la misura in CSS non coincide (zoom, cambio formato) non restano strisce */
		cx.save(); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height); cx.restore();
		var hC = H / G.length;

		G.forEach(function (g, k) {
			var i = trovaRiga(g.righe, b);
			if (i !== g.idx) { for (var j = 0; j < i; j++) giudica(g, g.righe[j]); g.idx = i; g.tratti = []; g.tAtt = null; }
			var r = g.righe[g.idx], nota = null, rN = r;
			var telP = window.SVtelefono ? SVtelefono.posto(g.mic.dev) : 0;
			var baseR = ritardo + (telP ? ritTel : 0);
			var bE = b - (baseR + (g.fz ? g.fz.corr : 0)) * velocita / msBattuta;
			[g.righe[g.idx - 1], r].forEach(function (rr) { if (!rr) return; for (var q = 0; q < rr.note.length; q++) { var nn = rr.note[q]; if (bE >= nn.inizio && bE < nn.inizio + nn.durata) { nota = nn; rN = rr; } } });
			var midi = analizza(g, ora), sung = null;
			FURBO.frame(g, b, baseR, midi, ora);
			VOCE.frame(g, nota, midi, ora);
			if (g.el) { g.el.liv.style.width = Math.min(100, g.liv * 500) + '%'; g.el.nota.textContent = midi > 0 ? NOMI[mod12(Math.round(midi))] : ''; }
			if (punti && inRiproduzione && midi > 0 && b >= INT.da - 1 && b <= INT.a + 1) {
				var ok = false, pos, oro = false;
				if (nota && !senzaPunti(nota)) {
					var d = mod12(Math.round(midi) - nota.tono); if (d > 6) d -= 12;
					ok = Math.abs(d) <= (g.diff !== undefined ? g.diff : tol); oro = oroNota(nota);
					pos = ok ? nota.tono : nota.tono + d;
					if (ok && inGioco(rN)) { var kb = Math.floor(bE); if (kb >= nota.inizio && kb < nota.inizio + nota.durata) { if (!nota.pb) nota.pb = {}; if (!nota.pb[kb]) { nota.pb[kb] = 1; nota.preso = Math.min(nota.durata, nota.preso + 1); g.preso += pesoNota(nota); if (nota.preso >= nota.durata && !nota.stella && g.geo) { nota.stella = 1; stelle(g.geo.X(nota.inizio + nota.durata), g.geo.Y(nota.tono), oro); } } } }
				} else { var c0 = Math.round((r.min + r.max) / 2), dd = mod12(Math.round(midi) - c0); if (dd > 6) dd -= 12; pos = c0 + dd; }
				sung = { p: pos, ok: ok, b: bE, oro: oro && ok };
				if (bE >= r.da - 1 && bE <= r.a + 1) {
					if (g.tAtt && g.tAtt.ok === ok && g.tAtt.p === pos && bE - g.tAtt.b1 < 0.8) g.tAtt.b1 = bE;
					else { g.tAtt = { b0: bE, b1: bE + 0.05, p: pos, ok: ok, oro: oro }; g.tratti.push(g.tAtt); }
				}
				if (ok && g.geo && Math.random() < (oro ? 0.7 : 0.12)) { scintilla(g.geo.X(bE), g.geo.Y(pos), oro ? '#fff6d5' : g.col.ok2); if (oro) scintilla(g.geo.X(bE), g.geo.Y(pos), '#ffd166'); }
			} else if (g.tAtt && bE - g.tAtt.b1 > 0.8) g.tAtt = null;
			if (telP) { g.telP = telP; g.telNota = nota && nota.tipo !== 'F' ? nota.tono : null; g.telMidi = midi > 0 ? midi : null; } else g.telP = 0;
			if (punti) disegnaCorsia(g, b, k * hC, hC, W, sung);
			if (k > 0) { cx.strokeStyle = 'rgba(255,255,255,.08)'; cx.beginPath(); cx.moveTo(0, k * hC); cx.lineTo(W, k * hC); cx.stroke(); }
			g.mostrato += (punteggio(g) - g.mostrato) * 0.15;
			if (g.elPunti) g.elPunti.textContent = Math.round(g.mostrato);
			if (g.elBarra) {
				g.rbPos += (g.rbMeta - g.rbPos) * 0.1; if (Math.abs(g.rbMeta - g.rbPos) < 0.005) g.rbPos = g.rbMeta;
				g.elBarra.style.width = (g.rbPos * 100).toFixed(1) + '%';
				g.elBarra.style.background = 'hsl(' + Math.round(clamp((g.rbPos - 0.22) / 0.55, 0, 1) * 120) + ',85%,55%)';
			}
		});
		/* scintille */
		for (var s = scintille.length - 1; s >= 0; s--) {
			var sp = scintille[s]; sp.v -= 0.025; sp.x += sp.dx; sp.y += sp.dy; sp.dy += 0.06;
			if (sp.v <= 0) { scintille.splice(s, 1); continue; }
			cx.globalAlpha = sp.v; cx.fillStyle = sp.c; cx.beginPath();
			if (sp.stella) { var rr = 2 + 4 * sp.v; for (var q = 0; q < 8; q++) { var aa = q * Math.PI / 4, rq = q % 2 ? rr * 0.35 : rr; cx.lineTo(sp.x + Math.cos(aa) * rq, sp.y + Math.sin(aa) * rq); } cx.closePath(); }
			else cx.arc(sp.x, sp.y, 2.2, 0, Math.PI * 2);
			cx.fill();
		}
		cx.globalAlpha = 1;

		/* testi: giocatore 1 sempre, giocatore 2 solo nei duetti */
		if (costruita[0] !== G[0].idx) costruisciRiga(0, G[0]);
		aggiornaRiga(0, G[0], b);
		var due = G.length > 1 && DUETTO;
		$('riga2').hidden = !due;
		if (due) { if (costruita[1] !== G[1].idx) costruisciRiga(1, G[1]); aggiornaRiga(1, G[1], b); }

		/* avvisi */
		/* "Prossima riga tra…": nei duetti solo nella corsia di chi aspetta il suo pezzo */
		function testoAttesa(g) {
			var rr = g.righe[g.idx]; if (!inRiproduzione || !rr || b >= rr.da) return '';
			var sec = (rr.da - b) * msBattuta / 1000 / velocita;
			return sec > 2.5 ? '♪ ' + (window.SV_T ? SV_T('Prossima riga tra') : 'Prossima riga tra') + ' ' + Math.ceil(sec) + ' s' : '';
		}
		var perCorsia = DUETTO && G.length > 1 && OPZ.modo !== 'karaoke';
		if (!$('avviso').classList.contains('fisso')) $('avviso').textContent = perCorsia ? '' : testoAttesa(G[0]);
		mandaAiTelefoni(b);
		if (perCorsia) G.forEach(function (g, k) {
			if (!g.elAttesa) { g.elAttesa = document.createElement('div'); g.elAttesa.className = 'avviso avviso-corsia'; $('note').parentNode.appendChild(g.elAttesa); }
			/* accanto al nome del giocatore, sul bordo della sua corsia: le note in arrivo restano libere */
			if (g.etich) { g.elAttesa.style.left = (cv.offsetLeft + g.etich.x) + 'px'; g.elAttesa.style.top = (cv.offsetTop + g.etich.y) + 'px'; }
			else g.elAttesa.style.top = ((k + 0.5) / G.length * 100) + '%';
			var t = testoAttesa(g); if (g.elAttesa.textContent !== t) g.elAttesa.textContent = t;
		});
		else G.forEach(function (g) { if (g.elAttesa && g.elAttesa.textContent) g.elAttesa.textContent = ''; });
		var dur = parseFloat($('timeline').dataset.dur || '0');
		if (dur) $('tlpos').style.left = clamp((ms - offset) / dur * 100, 0, 100) + '%';
		var fineB = INT.a !== Infinity ? INT.a : G[0].righe[G[0].righe.length - 1].a;
		if (inRiproduzione && b > fineB + (INT.a !== Infinity ? 4 : 16) && !finito && !inUscita) {
			if (INT.a !== Infinity) { inUscita = true; dissolvenza(fattore, 0, 1500, function () { inUscita = false; yt.pauseVideo(); mostraFine(); }); }
			else mostraFine();
		}
	}
	/* nota presa tutta: una piccola esplosione di stelline (come gli "effetti del canto" di UltraStar) */
	function stelle(x, y, oro) {
		for (var i = 0; i < (oro ? 14 : 8); i++) { var a = Math.random() * Math.PI * 2, v = 1 + Math.random() * 2.2; scintille.push({ x: x, y: y, dx: Math.cos(a) * v, dy: Math.sin(a) * v - 1, v: 1, c: oro ? '#ffe28a' : '#ffffff', stella: true }); }
	}
	function scintilla(x, y, c) { scintille.push({ x: x, y: y, dx: (Math.random() - .5) * 3, dy: -Math.random() * 2.5, v: 1, c: c }); if (scintille.length > 300) scintille.splice(0, 60); }

	/* ================= comandi ================= */
	var timerDiss = null, fattore = 1;
	function dissolvenza(da, a, ms, poi) {
		clearInterval(timerDiss); var t0 = performance.now();
		fattore = da; aggiornaVolume();
		timerDiss = setInterval(function () { var p = Math.min(1, (performance.now() - t0) / ms); fattore = da + (a - da) * p; aggiornaVolume(); if (p >= 1) { clearInterval(timerDiss); if (poi) poi(); } }, 40);
	}
	var timerConto = null;
	function contoRovescia(poi) {
		clearInterval(timerConto);
		var vecchio = $('contoRovescia'); if (vecchio) vecchio.remove();
		$('partenza').classList.add('via');
		var el = document.createElement('div'), n = 3;
		el.id = 'contoRovescia'; el.className = 'conto-rovescia';
		el.innerHTML = '<b>3</b><small>' + (window.SV_T ? SV_T('Leggi la prima riga…') : 'Leggi la prima riga…') + '</small>';
		$('palco').appendChild(el);
		timerConto = setInterval(function () {
			n--;
			if (n > 0) { var b = el.querySelector('b'); b.textContent = n; b.style.animation = 'none'; void b.offsetWidth; b.style.animation = ''; return; }
			clearInterval(timerConto); el.remove(); poi();
		}, 800);
	}
	function riparti() {
		clearInterval(timerConto); var cr = $('contoRovescia'); if (cr) cr.remove();
		fattore = 1; REG.ricomincia(); VOCE.azzera();
		creaGiocatori();
		if (micAttivi) attivaMicrofoni().catch(erroreMic);
		finito = false; $('fine').hidden = true; clearInterval(timerCoda);
		costruita = [-1, -1];
		var inizio = INT.da !== -Infinity ? Math.max(0, msVideo(INT.da) - 3000) : 0;
		yt.seekTo(Math.max(START, inizio / 1000), true);
		/* se il testo parte subito (nei primi 2,5 secondi) prima si legge la prima riga con un conto alla rovescia */
		var primo = G.length && G[0].righe[0] ? msVideo(G[0].righe[0].da) : Infinity;
		if (INT.da === -Infinity && primo - Math.max(START * 1000, inizio) < 2500) contoRovescia(function () { yt.playVideo(); });
		else yt.playVideo();
		if (INT.da !== -Infinity) dissolvenza(0, 1, 2500);
		$('via').textContent = '↺ Ricomincia';
		setTimeout(function () { if (!inRiproduzione && D.coda) avvisoBreve('Premi "Inizia a cantare" per far partire la canzone.'); }, 2500);
	}
	$('via').addEventListener('click', function () {
		if (!ytPronto) { errore('Il video si sta ancora caricando, riprova tra un attimo.'); return; }
		if (micAttivi || OPZ.modo === 'karaoke') { riparti(); return; }
		attivaMicrofoni().then(riparti, function (err) { erroreMic(err); riparti(); });
	});
	$('ancora').addEventListener('click', riparti);
	$('pausa').addEventListener('click', function () { if (!yt) return; if (inRiproduzione) yt.pauseVideo(); else yt.playVideo(); });
	/* un clic sullo schermo di gioco (note, testo, video) mette in pausa o fa ripartire; i pulsanti e i menu funzionano come prima */
	$('palco').addEventListener('click', function (ev) {
		if (ev.button !== 0 || !$('partenza').classList.contains('via') || $('pausa').disabled || !$('fine').hidden) return;
		if (ev.target.closest('button, a, input, select, textarea, label, dialog, .barravideo, .timeline, .partenza, .fine, [data-no-pausa]')) return;
		if (window.getSelection && String(window.getSelection())) return;
		$('pausa').click();
	});
	$('indietro5').addEventListener('click', function () { if (yt) vaiA(Math.max(0, yt.getCurrentTime() * 1000 - 5000)); });
	$('ripeti').addEventListener('click', function () {
		if (!yt) return;
		var r = G[0].righe[G[0].idx], b = (tempoMs() - GAP) / msBattuta;
		if (b < r.da && G[0].idx > 0) r = G[0].righe[G[0].idx - 1];
		vaiA(Math.max(0, msVideo(r.da) - 1500), r.da - 0.01);
		if (!inRiproduzione) yt.playVideo();
	});
	$('volume').addEventListener('input', function () { var v = parseInt(this.value, 10); scrivi('svVol', v); if (yt && yt.setVolume) { yt.setVolume(v); if (v > 0 && yt.isMuted && yt.isMuted()) yt.unMute(); } });
	$('vel').addEventListener('change', function () { velocita = parseFloat(this.value); if (yt && yt.setPlaybackRate) yt.setPlaybackRate(velocita); });

	/* opzioni a pulsanti */
	function segnaOpzioni() {
		tutti('.seg').forEach(function (s) {
			var k = s.getAttribute('data-opz');
			tutti('.seg[data-opz="' + k + '"] button').forEach(function (b) { b.classList.toggle('attivo', b.getAttribute('data-v') === OPZ[k]); });
		});
		$('palco').classList.toggle('karaoke', OPZ.modo === 'karaoke');
		$('palco').classList.toggle('dietro', OPZ.layout === 'dietro');
		$('app').classList.toggle('con-palco', OPZ.layout === 'dietro');
		/* punteggio in basso a destra, subito sopra il testo (dove guardano gli occhi), oppure in alto come prima */
		var pt = $('punteggi'), giu = OPZ.punteggio !== 'su';
		if (giu && pt.parentNode.classList.contains('hud')) { var ts = document.querySelector('.testi'); ts.parentNode.insertBefore(pt, ts); }
		else if (!giu && !pt.parentNode.classList.contains('hud')) document.querySelector('.hud').insertBefore(pt, document.querySelector('.hud').firstChild);
		pt.classList.toggle('in-basso', giu);
	}
	tutti('.seg button').forEach(function (b) {
		b.addEventListener('click', function () {
			var k = b.parentNode.getAttribute('data-opz'), v = b.getAttribute('data-v');
			if (OPZ[k] === v) return;
			OPZ[k] = v; if (CHIAVI[k]) scrivi(CHIAVI[k], v);
			segnaOpzioni();
			if (k === 'giocatori') { creaGiocatori(); riavviaMicrofoni(); }
			if (k === 'diff') { G.forEach(function (g, i) { scrivi('svDiffG' + i, v); }); disegnaRigheGiocatori(); }
			if (k === 'durata') { INT = intervallo(); G.forEach(calcolaTotali); costruisciTimeline(); if (OPZ.durata === 'corta') avvisoBreve(INT.medley ? 'Versione corta: solo il ritornello indicato nel .txt.' : 'Questo .txt non indica il ritornello: la versione corta dura circa 80 secondi.'); }
			if (k === 'monitor') { if (v === '1' && !ctx) avvisoBreve('Premi "Prova il microfono" per sentirti in cuffia.'); aggiornaMonitor(); }
			if (k === 'webcam') aggiornaWebcam();

		});
	});

	/* dimensione video e formato schermo */
	var palco = $('palco'), app = $('app');
	/* "Prossima riga tra…" sta al centro di tutta l'area di gioco, non solo delle note */
	palco.appendChild($('avviso'));
	function impostaDim(v) {
		palco.classList.remove('dim-s', 'dim-m', 'dim-l'); palco.classList.add('dim-' + v); scrivi('svDim', v);
		tutti('[data-dim]').forEach(function (b) { b.classList.toggle('attivo', b.getAttribute('data-dim') === v); });
	}
	function impostaFormato() {
		var f = $('formato').value; scrivi('svFormato', f);
		var rapp = window.innerWidth / window.innerHeight;
		var largo = f === '219' || f === '329' || (f === 'auto' && rapp > 2.05);
		palco.classList.toggle('affianca', largo && (f !== 'auto' || window.innerWidth > 1100));
		palco.classList.toggle('super', f === '329' || (f === 'auto' && rapp > 3));
		app.classList.toggle('largo', palco.classList.contains('affianca'));
		/* con il video dietro alle note: 16:9, 21:9 o 32:9 = riquadro di quella forma al centro; auto = tutto lo schermo */
		var rn = { '169': 16 / 9, '219': 21 / 9, '329': 32 / 9 }[f];
		palco.classList.toggle('fmt', !!rn);
		if (rn) palco.style.setProperty('--rn', rn); else palco.style.removeProperty('--rn');
		if (!impostaFormato.inCorso) { impostaFormato.inCorso = true; setTimeout(function () { window.dispatchEvent(new Event('resize')); impostaFormato.inCorso = false; }, 30); }
	}
	tutti('[data-dim]').forEach(function (b) { b.addEventListener('click', function () { impostaDim(b.getAttribute('data-dim')); }); });
	$('formato').value = leggi('svFormato', 'auto');
	$('formato').addEventListener('change', impostaFormato);
	window.addEventListener('resize', impostaFormato);
	impostaDim(leggi('svDim', 'm')); impostaFormato();

	function schermoIntero() {
		if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
		var fn = app.requestFullscreen || app.webkitRequestFullscreen;
		if (fn) fn.call(app); else errore('Questo browser non permette lo schermo intero.');
	}
	$('intero').addEventListener('click', schermoIntero);
	function aggiornaIntero() { var on = !!(document.fullscreenElement || document.webkitFullscreenElement); app.classList.toggle('intero', on); $('intero').textContent = on ? '✕' : '⛶'; $('intero').title = on ? 'Esci da schermo intero (F)' : 'Schermo intero (F)'; setTimeout(impostaFormato, 50); }
	document.addEventListener('fullscreenchange', aggiornaIntero);
	document.addEventListener('webkitfullscreenchange', aggiornaIntero);

	document.addEventListener('keydown', function (ev) {
		if (ev.target && /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
		if (ev.key === ' ') { ev.preventDefault(); $('pausa').click(); }
		else if (ev.key === 'f' || ev.key === 'F') schermoIntero();
		else if (ev.key === 'r' || ev.key === 'R') $('ripeti').click();
		else if (ev.key === 'ArrowLeft') $('indietro5').click();
		else if (ev.key === '+') cambiaOffset(10);
		else if (ev.key === '-') cambiaOffset(-10);
	});

	/* ================= palco: video dietro le note ================= */
	var luce = parseInt(leggi('svLuce', '70'), 10) || 70;
	$('luce').value = luce; palco.style.setProperty('--luce', luce / 100);
	$('luce').addEventListener('input', function () { palco.style.setProperty('--luce', this.value / 100); scrivi('svLuce', this.value); });
	if (!D.info.video && !usaOnline && !AUDIO_YT && !D.info.sfondo && !D.info.copertina) palco.classList.add('senza-video');
	else if (!D.info.video && !usaOnline && !AUDIO_YT) palco.classList.add('solo-immagine');
	/* i comandi sopra il video spariscono se non muovi il mouse mentre canti */
	var timerQuieto = null;
	function sveglia() {
		palco.classList.remove('quieto'); clearTimeout(timerQuieto);
		timerQuieto = setTimeout(function () { if (inRiproduzione && OPZ.layout === 'dietro' && !palco.querySelector('.barravideo:hover')) palco.classList.add('quieto'); }, 2600);
	}
	palco.addEventListener('pointermove', sveglia); palco.addEventListener('pointerdown', sveglia);
	audio.addEventListener('pause', function () { palco.classList.remove('quieto'); });
	audio.addEventListener('play', sveglia);

	/* schermata di partenza con copertina e pulsante grande */
	var S0 = S.h || {};
	$('pTitolo').textContent = S0.TITLE || D.info.titolo || '';
	$('pArtista').textContent = S0.ARTIST || D.info.artista || '';
	var info = [];
	if (S0.YEAR) info.push(S0.YEAR);
	if (S0.LANGUAGE) info.push(S0.LANGUAGE);
	if (DUETTO) info.push('👥 Duetto');
	if (AUDIO_YT) info.push('🌐 Musica e video da YouTube'); else if (usaOnline) info.push('🌐 Video online'); else if (D.info.video) info.push('🎬 Video');
	if (D.medley) info.push('🎶 Medley');
	if (JUKE) info.unshift('📻 Jukebox: le canzoni vanno avanti da sole');
	if (PARTY) { info.unshift('🎉 Party: tocca a ' + nomi().join(' e ')); var ind = document.querySelector('.barra .indietro'); if (ind) { ind.href = 'party.html'; ind.setAttribute('data-aiuto', 'Torna al Party (Esc)'); } }
	var recP = 0; try { recP = parseInt(localStorage.getItem('svRec_' + PERCORSO), 10) || 0; } catch (e) {}
	if (recP) info.push('🏆 Record ' + recP);
	$('pInfo').textContent = info.join(' · ');
	if (D.info.copertina) $('pCopertina').src = file(D.info.copertina); else $('pCopertina').hidden = true;
	if (D.info.sfondo || D.info.copertina) $('partenza').style.setProperty('--sfondo', 'url("' + file(D.info.sfondo || D.info.copertina) + '")');
	$('pVia').addEventListener('click', function () { $('via').click(); });
	$('pMic').addEventListener('click', function () { $('micBtn').click(); });
	new MutationObserver(function () { $('pMic').hidden = $('micBtn').hidden; if ($('micBtn').hidden) $('pNota').textContent = '🎙️ Microfoni accesi: canta qualcosa e guarda la barra del volume del tuo giocatore.'; }).observe($('micBtn'), { attributes: true, attributeFilter: ['hidden'] });
	audio.addEventListener('play', function () { $('partenza').classList.add('via'); });
	if (D.coda) $('partenza').classList.add('via');

	document.addEventListener('keydown', function (ev) {
		if (ev.target && /INPUT|SELECT|TEXTAREA/.test(ev.target.tagName)) return;
		if (ev.key === 'Escape' && !document.fullscreenElement) {
			/* mentre canti, il primo Esc (o Maiusc) mette in pausa: così non esci per sbaglio */
			if (inRiproduzione) { yt.pauseVideo(); avvisoBreve('Pausa. Premi di nuovo Esc o Maiusc per tornare alla libreria, Spazio per continuare.'); return; }
			location.href = PARTY ? 'party.html' : 'libreria.html';
		}
		else if (ev.key === 'Enter' && !inRiproduzione && !$('partenza').classList.contains('via') && ev.target.tagName !== 'BUTTON') { ev.preventDefault(); $('via').click(); }
	});

	segnaOpzioni();
	creaGiocatori();
	requestAnimationFrame(ciclo);
})();
