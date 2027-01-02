/* StarVoice - editor delle canzoni (.txt UltraStar) */
(async function () {
	'use strict';
	var T = window.__TAURI__, invoke = T.core.invoke;
	var $ = function (id) { return document.getElementById(id); };
	var tutti = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
	var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
	var PERCORSO = new URLSearchParams(location.search).get('p') || '';
	/* dove tornare: da dove è stato aperto l'editor (Crea canzone, Controllo canzoni o libreria) */
	var DA = new URLSearchParams(location.search).get('da') || '';
	var RITORNO = { crea: 'crea.html', controllo: 'controllo.html' }[DA] || 'libreria.html';
	(function () {
		var e = document.getElementById('esci'); if (!e) return;
		e.href = RITORNO;
		if (DA === 'crea') e.title = 'Torna a Crea canzone (Esc)';
		else if (DA === 'controllo') e.title = 'Torna al controllo delle canzoni (Esc)';
	})();
	function avviso(t) { var el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(avviso.t); avviso.t = setTimeout(function () { el.hidden = true; }, 4500); }
	function errore(t) { $('errore').textContent = t; $('errore').hidden = !t; }
	var NOMI = window.SV_NOTE || ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
	function nomeNota(t) { var m = t + 60; return NOMI[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }

	/* ================= lettura del .txt ================= */
	var dati;
	try { dati = await invoke('leggi_canzone', { percorso: PERCORSO }); }
	catch (e) { errore('Non riesco ad aprire la canzone: ' + e); return; }

	function leggiTxt(txt) {
		var H = [], voci = { 1: [], 2: [] }, voce = 1, rel = false, base = 0, riga = { note: [] };
		function chiudi() { riga.note.forEach(function (n, j) { if (j && /^\s/.test(n.testo)) { n.testo = n.testo.replace(/^\s+/, ''); if (!/\s$/.test(riga.note[j - 1].testo)) riga.note[j - 1].testo += ' '; } }); if (riga.note.length) { (voce === 3 ? [1, 2] : [voce]).forEach(function (v) { voci[v].push({ note: riga.note.map(function (n) { return Object.assign({}, n); }) }); }); } riga = { note: [] }; }
		txt.split(/\r?\n/).some(function (l) {
			if (l.charAt(0) === '#') {
				var i = l.indexOf(':'); if (i < 0) return false;
				var k = l.slice(1, i).trim().toUpperCase(), v = l.slice(i + 1).trim();
				if (k === 'RELATIVE') { rel = /^y/i.test(v); return false; }
				H.push([k, v]); return false;
			}
			var t = l.trim();
			if (!t) return false;
			if (t === 'E') return true;
			var p = t.match(/^P\s*(\d)/);
			if (p) { chiudi(); voce = parseInt(p[1], 10); if (voce !== 2 && voce !== 3) voce = 1; base = 0; return false; }
			if (t.charAt(0) === '-') {
				chiudi();
				var nn = t.slice(1).trim().split(/\s+/).map(Number);
				if (rel) base += isNaN(nn[1]) ? (nn[0] || 0) : nn[1];
				return false;
			}
			var m = l.match(/^\s*([:*FRG])\s+(-?\d+)\s+(\d+)\s+(-?\d+) ?(.*)$/);
			if (m) riga.note.push({ tipo: m[1] === 'G' ? 'R' : m[1], b: parseInt(m[2], 10) + base, l: parseInt(m[3], 10), t: parseInt(m[4], 10), testo: m[5] });
			return false;
		});
		chiudi();
		/* duetto: le righe uguali nelle due voci diventano "Tutti" */
		var righe = [];
		if (!voci[2].length) righe = voci[1].map(function (r) { r.chi = 'tutti'; return r; });
		else {
			var chiave = function (r) { return r.note[0].b + '|' + r.note.map(function (n) { return n.testo; }).join(''); };
			var in2 = {}; voci[2].forEach(function (r) { in2[chiave(r)] = r; });
			voci[1].forEach(function (r) { var k = chiave(r); if (in2[k]) { r.chi = 'tutti'; delete in2[k]; } else r.chi = '1'; righe.push(r); });
			Object.keys(in2).forEach(function (k) { in2[k].chi = '2'; righe.push(in2[k]); });
			righe.sort(function (a, b) { return a.note[0].b - b.note[0].b; });
		}
		return { H: H, righe: righe };
	}
	var S = leggiTxt(dati.txt);
	if (!S.righe.length) { errore('Questo file non ha note da modificare.'); return; }
	function intest(k) { for (var i = 0; i < S.H.length; i++) if (S.H[i][0] === k) return S.H[i][1]; return ''; }
	function metti(k, v) { for (var i = 0; i < S.H.length; i++) if (S.H[i][0] === k) { if (v === '' || v === null) S.H.splice(i, 1); else S.H[i][1] = String(v); return; } if (v !== '' && v !== null) S.H.push([k, String(v)]); }
	var BPM = parseFloat(intest('BPM').replace(',', '.')) || 300, MSB = 60000 / (BPM * 4);
	var GAP = parseFloat(intest('GAP').replace(',', '.')) || 0;

	/* ================= testata ================= */
	$('titolo').textContent = intest('TITLE') || 'Senza titolo';
	$('sottotitolo').textContent = intest('ARTIST');
	$('hTitolo').value = intest('TITLE'); $('hArtista').value = intest('ARTIST'); $('hAnno').value = intest('YEAR'); $('hLingua').value = intest('LANGUAGE');
	$('hBpm').value = intest('BPM'); $('hGap').value = Math.round(GAP);
	$('hP1').value = intest('DUETSINGERP1') || intest('P1'); $('hP2').value = intest('DUETSINGERP2') || intest('P2');
	[['hTitolo', 'TITLE'], ['hArtista', 'ARTIST'], ['hAnno', 'YEAR'], ['hLingua', 'LANGUAGE']].forEach(function (c) {
		$(c[0]).addEventListener('input', function () { metti(c[1], this.value.trim()); modificato(); });
	});
	$('hGap').addEventListener('change', function () { var v = parseInt(this.value, 10); if (!isNaN(v)) { storia(); GAP = v; modificato(); } this.value = Math.round(GAP); });
	tutti('[data-gap]').forEach(function (b) { b.onclick = function () { storia(); GAP += parseInt(b.getAttribute('data-gap'), 10); $('hGap').value = Math.round(GAP); modificato(); }; });
	['hP1', 'hP2'].forEach(function (id) { $(id).addEventListener('input', modificato); });
	/* video online: link YouTube → #VIDEOURL (e il vecchio #VIDEO:v=... di usdb viene riconosciuto) */
	function idYoutube(x) {
		x = String(x || '').trim();
		if (/^[A-Za-z0-9_-]{11}$/.test(x)) return x;
		var m = /(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)([A-Za-z0-9_-]{11})/.exec(x);
		return m ? m[1] : null;
	}
	var T_ = window.SV_T || function (x) { return x; };
	function statoVideo() {
		var v = $('hVideoUrl').value.trim(), id = idYoutube(v), st = $('hVideoStato');
		st.textContent = !v ? '' : id ? '✓ ' + T_('Link valido') : '⚠️ ' + T_('Non sembra un link di YouTube');
		st.className = !v ? '' : id ? 'ok' : 'no';
		return { v: v, id: id };
	}
	$('hVideoUrl').value = intest('VIDEOURL') || (/v=/.test(intest('VIDEO')) && idYoutube(intest('VIDEO')) ? 'https://www.youtube.com/watch?v=' + idYoutube(intest('VIDEO')) : '');
	statoVideo();
	$('hVideoUrl').addEventListener('input', function () {
		var r = statoVideo();
		if (!r.v) { metti('VIDEOURL', ''); modificato(); }
		else if (r.id) { metti('VIDEOURL', 'https://www.youtube.com/watch?v=' + r.id); modificato(); }
	});

	/* ================= annulla / rifai ================= */
	var indietro = [], avanti = [], sporco = false;
	function foto() { return JSON.stringify({ r: S.righe, g: GAP, i: riga, s: sel }); }
	function storia() { indietro.push(foto()); if (indietro.length > 150) indietro.shift(); avanti = []; aggiornaStoria(); }
	function ripristinaFoto(f) { var o = JSON.parse(f); S.righe = o.r; GAP = o.g; riga = clamp(o.i, 0, S.righe.length - 1); sel = o.s; $('hGap').value = Math.round(GAP); modificato(); }
	function aggiornaStoria() { $('annulla').disabled = !indietro.length; $('ripristina').disabled = !avanti.length; }
	$('annulla').onclick = function () { if (!indietro.length) return; avanti.push(foto()); ripristinaFoto(indietro.pop()); aggiornaStoria(); };
	$('ripristina').onclick = function () { if (!avanti.length) return; indietro.push(foto()); ripristinaFoto(avanti.pop()); aggiornaStoria(); };
	function modificato() {
		sporco = true; $('statoSalva').textContent = '● Modifiche non salvate'; $('statoSalva').className = 'stato-salva da-salvare';
		disegnaTutto();
	}

	/* ================= scrittura ================= */
	function scriviTxt() {
		metti('GAP', Math.round(GAP));
		/* chi salva dall'editor ha controllato la canzone: via l'avviso «automatico, da controllare» lasciato da Crea canzone */
		var autore = intest('CREATOR');
		if (/\(\s*automatico,\s*da controllare\s*\)/i.test(autore)) metti('CREATOR', autore.replace(/\s*\(\s*automatico,\s*da controllare\s*\)/i, '').trim() || 'StarVoice');
		var duetto = S.righe.some(function (r) { return r.chi !== 'tutti'; });
		['P1', 'P2', 'DUETSINGERP1', 'DUETSINGERP2'].forEach(function (k) { metti(k, ''); });
		if (duetto) { metti('P1', $('hP1').value.trim() || 'Voce 1'); metti('P2', $('hP2').value.trim() || 'Voce 2'); }
		var out = S.H.map(function (h) { return '#' + h[0] + ':' + h[1]; });
		function voce(lista) {
			lista = lista.slice().sort(function (a, b) { return a.note[0].b - b.note[0].b; });
			lista.forEach(function (r, i) {
				/* nel file lo spazio tra le parole va davanti alla parola dopo (" parola"), come vuole il controllo .txt del sito */
				var spazio = false;
				r.note.slice().sort(function (a, b) { return a.b - b.b; }).forEach(function (n, j) {
					var testo = j ? n.testo : n.testo.replace(/^\s+/, '');
					if (spazio && !/^\s/.test(testo)) testo = ' ' + testo;
					spazio = /\s$/.test(testo);
					out.push(n.tipo + ' ' + n.b + ' ' + Math.max(1, n.l) + ' ' + n.t + ' ' + testo.replace(/\s+$/, ''));
				});
				if (i < lista.length - 1) {
					var ult = r.note[r.note.length - 1], fine = ult.b + ult.l, dopo = lista[i + 1].note[0].b, p = dopo - fine;
					/* stessa regola del controllo .txt del sito */
					out.push('- ' + (p <= 1 ? dopo : p === 2 ? dopo - 1 : p <= 4 ? dopo - 2 : fine + 2));
				}
			});
		}
		if (!duetto) voce(S.righe);
		else {
			out.push('P1'); voce(S.righe.filter(function (r) { return r.chi !== '2'; }));
			out.push('P2'); voce(S.righe.filter(function (r) { return r.chi !== '1'; }));
		}
		out.push('E');
		return out.join('\n') + '\n';
	}
	function salva() {
		return invoke('salva_testo', { percorso: PERCORSO, testo: scriviTxt() }).then(function () {
			sporco = false; $('statoSalva').textContent = '✓ Salvato'; $('statoSalva').className = 'stato-salva salvato';
			if (window.SV) window.SV.bip('scegli');
			try { localStorage.setItem('svRiscan', '1'); } catch (e) {}
			// nell'elenco «Canzoni create» di Crea canzone diventa «Controllata»
			try {
				var st = JSON.parse(localStorage.getItem('svCreaStoria') || '[]'), norm = function (p) { return String(p).replace(/\\/g, '/').toLowerCase(); };
				if (st.some(function (x) { if (norm(x.txt) === norm(PERCORSO)) { x.controllata = true; return true; } return false; })) localStorage.setItem('svCreaStoria', JSON.stringify(st));
			} catch (e) {}
			if (window.SVtrofei) window.SVtrofei.assegna(null, 'correttore');
		}, function (e) { errore('Non riesco a salvare: ' + e); throw e; });
	}
	$('salva').onclick = function () { salva(); };
	$('provaCanto').href = 'canto.html?p=' + encodeURIComponent(PERCORSO);
	$('provaCanto').addEventListener('click', function (e) {
		if (!sporco) return;
		e.preventDefault(); e.stopPropagation();
		var h = this.href; salva().then(function () { location.href = h; });
	}, true);
	document.addEventListener('click', function (e) {
		var a = e.target.closest && e.target.closest('a[href]');
		if (a && sporco && a.id !== 'provaCanto' && !confirm('Ci sono modifiche non salvate. Uscire senza salvare?')) { e.preventDefault(); e.stopPropagation(); }
	}, true);
	window.addEventListener('beforeunload', function (e) { if (sporco) { e.preventDefault(); e.returnValue = ''; } });

	/* ================= audio ================= */
	var audio = new Audio(), urlMix = null, urlVoce = null, ctx = null, osc = null, gOsc = null;
	audio.preload = 'auto';
	function caricaFile(p) { return invoke('leggi_file', { percorso: p }).then(function (b) { return URL.createObjectURL(new Blob([b])); }); }
	var fileMix = dati.info.base && dati.info.voce ? dati.info.audio : dati.info.audio;
	if (!fileMix) errore('Non trovo il file audio della canzone (#MP3).');
	else caricaFile(fileMix).then(function (u) { urlMix = u; if (!audio.src) audio.src = u; }, function (e) { errore('Non riesco a leggere l\'audio: ' + e); });
	if (!dati.info.voce) { $('soloVoce').disabled = true; $('soloVoce').parentNode.setAttribute('data-aiuto', 'Questa canzone non ha la traccia della voce separata (#VOCALS)'); }
	$('soloVoce').onchange = function () {
		var t = audio.currentTime, suonava = !audio.paused;
		function cambia(u) { audio.src = u; audio.currentTime = t; audio.playbackRate = vel(); if (suonava) audio.play(); }
		if (this.checked) { if (urlVoce) cambia(urlVoce); else caricaFile(dati.info.voce).then(function (u) { urlVoce = u; cambia(u); }); }
		else if (urlMix) cambia(urlMix);
	};
	function vel() { return parseFloat($('vel').value) || 1; }
	$('vel').onchange = function () { audio.playbackRate = vel(); };
	function msDi(b) { return GAP + b * MSB; }
	function battutaOra() { return (audio.currentTime * 1000 - GAP) / MSB; }
	var fermaA = null, segui = false;
	/* posB: dove sta il cursore giallo nella riga (in battute). null = inizio della riga.
	   La pausa lo lascia dove ti sei fermato; un clic sulla riga lo sposta lì. */
	var posB = null;
	function suona(daB, aB, seguendo, preciso) {
		if (!audio.src) { avviso('L\'audio si sta ancora caricando…'); return; }
		audio.currentTime = Math.max(0, (msDi(daB) - (preciso ? 0 : 500)) / 1000);
		audio.playbackRate = vel();
		fermaA = aB === null ? null : (msDi(aB) + 400) / 1000; segui = !!seguendo;
		audio.play().catch(function (e) { errore('Non riesco a far partire l\'audio: ' + e); });
		if ($('guida').checked && !ctx) avviaGuida();
	}
	function rigaCorr() { return S.righe[riga]; }
	function inizioRiga(r) { return r.note[0].b; }
	function fineRiga(r) { var u = r.note[r.note.length - 1]; return u.b + u.l; }
	/* il cursore è dentro la riga e non alla fine? allora si riparte da lì */
	function partenza(r) { return posB !== null && posB < fineRiga(r) ? posB : null; }
	function pausa() { var bo = battutaOra(); audio.pause(); fermaA = null; var r = rigaCorr(); posB = bo > inizioRiga(r) - 3 && bo < fineRiga(r) ? bo : null; aggiornaTasti(); disegna(); }
	$('suona').onclick = function () {
		if (!audio.paused) { pausa(); return; }
		var r = rigaCorr(), da = partenza(r);
		suona(da === null ? inizioRiga(r) : da, fineRiga(r), false, da !== null);
	};
	$('suonaDa').onclick = function () {
		if (!audio.paused) { pausa(); return; }
		var r = rigaCorr(), da = partenza(r);
		suona(da === null ? inizioRiga(r) : da, null, true, da !== null);
	};
	$('suonaInizio').onclick = function () {
		var r = rigaCorr(), suonava = !audio.paused;
		posB = null;
		if (suonava) suona(inizioRiga(r), segui ? null : fineRiga(r), segui); else { aggiornaTasti(); disegna(); }
	};
	function aggiornaTasti() {
		var va = !audio.paused, riprende = !va && partenza(rigaCorr()) !== null;
		$('suona').textContent = va ? '⏸ Pausa' : riprende ? '▶ Continua' : '▶ Ascolta la riga';
	}
	audio.addEventListener('play', aggiornaTasti);
	audio.addEventListener('pause', function () { aggiornaTasti(); if (gOsc) gOsc.gain.value = 0; });
	function avviaGuida() {
		try {
			ctx = new (window.AudioContext || window.webkitAudioContext)();
			osc = ctx.createOscillator(); gOsc = ctx.createGain(); osc.type = 'triangle'; gOsc.gain.value = 0;
			osc.connect(gOsc); gOsc.connect(ctx.destination); osc.start();
		} catch (e) { ctx = null; }
	}
	$('guida').onchange = function () { if (this.checked && !ctx) avviaGuida(); if (!this.checked && gOsc) gOsc.gain.value = 0; };
	function suonaNota(t) {
		if (!ctx) avviaGuida(); if (!ctx) return;
		var o = ctx.createOscillator(), g = ctx.createGain(), n = ctx.currentTime;
		o.type = 'triangle'; o.frequency.value = 440 * Math.pow(2, (t + 60 - 69) / 12);
		g.gain.setValueAtTime(0.0001, n); g.gain.exponentialRampToValueAtTime(0.12, n + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, n + 0.35);
		o.connect(g); g.connect(ctx.destination); o.start(n); o.stop(n + 0.4);
	}

	/* ================= la voce vera, per confronto ================= */
	var AV = null;
	function caricaVoce() {
		if (AV || !$('mostraVoce').checked) { disegna(); return; }
		var p = dati.info.voce || dati.info.audio;
		if (!p) return;
		$('statoVoce').textContent = '(analizzo…)';
		invoke('analizza_voce', { percorso: p }).then(function (a) {
			AV = a; $('statoVoce').textContent = dati.info.voce ? '' : '(dalla canzone intera: meno precisa)'; disegna();
		}, function (e) { $('statoVoce').textContent = '(non riesco: ' + String(e).slice(0, 60) + ')'; });
	}
	$('mostraVoce').checked = (localStorage.getItem('svEdVoce') || '1') === '1';
	$('mostraVoce').onchange = function () { try { localStorage.setItem('svEdVoce', this.checked ? '1' : '0'); } catch (e) {} caricaVoce(); disegna(); };
	function disegnaVoce(W, H, X, Y, b0, b1, lo, hi, alto, basso) {
		if (!AV || !$('mostraVoce').checked) return;
		var t0 = Math.max(0, msDi(b0)), t1 = msDi(b1), k0 = Math.floor(t0 / AV.passo_ms), k1 = Math.min(AV.note.length - 1, Math.ceil(t1 / AV.passo_ms));
		if (k1 <= k0) return;
		var xDiK = function (k) { return X((k * AV.passo_ms - GAP) / MSB); };
		/* volume: onda in basso */
		var yb = H - basso + 4, hb = 22;
		cx.beginPath(); cx.moveTo(xDiK(k0), yb);
		for (var k = k0; k <= k1; k++) cx.lineTo(xDiK(k), yb - AV.volume[k] / 255 * hb);
		cx.lineTo(xDiK(k1), yb); cx.closePath(); cx.fillStyle = 'rgba(103,232,249,.16)'; cx.fill();
		/* nota cantata: linea azzurra, portata vicino alle note della riga (l'ottava non conta) */
		var centro = (lo + hi) / 2, giu = false;
		cx.lineWidth = 2.2; cx.strokeStyle = 'rgba(103,232,249,.9)'; cx.shadowColor = 'rgba(103,232,249,.7)'; cx.shadowBlur = 6;
		cx.beginPath();
		for (var q = k0; q <= k1; q++) {
			var v = AV.note[q];
			if (v < 0 || AV.volume[q] < 30) { giu = false; continue; }
			var t = v / 10 - 60;
			while (t - centro > 6) t -= 12;
			while (centro - t > 6) t += 12;
			var x = xDiK(q), y = Y(t);
			if (!giu) { cx.moveTo(x, y); giu = true; } else cx.lineTo(x, y);
		}
		cx.stroke(); cx.shadowBlur = 0;
	}

	/* ================= disegno ================= */
	var riga = 0, sel = 0;
	var cv = $('rullo'), cx = cv.getContext('2d'), geo = null;
	function dimensiona() { var r = cv.getBoundingClientRect(), dp = window.devicePixelRatio || 1; cv.width = Math.max(1, r.width * dp); cv.height = Math.max(1, r.height * dp); cx.setTransform(dp, 0, 0, dp, 0, 0); disegna(); }
	new ResizeObserver(dimensiona).observe(cv);
	function arrot(x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
	function disegna() {
		var W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
		cx.clearRect(0, 0, W, H);
		var r = rigaCorr(); if (!r) return;
		var b0 = inizioRiga(r) - 3, b1 = Math.max(fineRiga(r) + 3, b0 + 20);
		var tons = r.note.map(function (n) { return n.t; }), lo = Math.min.apply(null, tons) - 3, hi = Math.max.apply(null, tons) + 3;
		if (hi - lo < 14) { var c = (hi + lo) / 2; lo = Math.floor(c - 7); hi = lo + 14; }
		var padS = 54, padD = 16, alto = 18, basso = 30;
		var X = function (b) { return padS + (b - b0) / (b1 - b0) * (W - padS - padD); };
		var Y = function (t) { return alto + (hi - t) / (hi - lo) * (H - alto - basso); };
		var hN = clamp((H - alto - basso) / (hi - lo) * 0.92, 10, 26);
		geo = { X: X, Y: Y, hN: hN, b0: b0, b1: b1, lo: lo, hi: hi, pxB: (W - padS - padD) / (b1 - b0), pxT: (H - alto - basso) / (hi - lo) };
		/* righe dei toni con i nomi */
		cx.font = '600 10.5px Inter, system-ui'; cx.textAlign = 'right'; cx.textBaseline = 'middle';
		for (var t = Math.ceil(lo); t <= hi; t++) {
			var y = Y(t), doo = ((t % 12) + 12) % 12 === 0;
			cx.strokeStyle = doo ? 'rgba(167,139,250,.28)' : 'rgba(255,255,255,.05)'; cx.lineWidth = 1;
			cx.beginPath(); cx.moveTo(padS, y); cx.lineTo(W - padD, y); cx.stroke();
			if (doo || t % 2 === 0) { cx.fillStyle = doo ? '#c4b5fd' : 'rgba(255,255,255,.35)'; cx.fillText(nomeNota(t), padS - 8, y); }
		}
		/* battute */
		cx.textAlign = 'center'; cx.textBaseline = 'top';
		for (var b = Math.ceil(b0); b <= b1; b++) {
			if (b % 4) continue;
			cx.strokeStyle = b % 16 === 0 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.04)';
			cx.beginPath(); cx.moveTo(X(b), alto - 6); cx.lineTo(X(b), H - basso + 4); cx.stroke();
			if (b % 16 === 0) { cx.fillStyle = 'rgba(255,255,255,.3)'; cx.fillText(b, X(b), H - basso + 8); }
		}
		/* righe vicine, sbiadite */
		[S.righe[riga - 1], S.righe[riga + 1]].forEach(function (rr) {
			if (!rr) return;
			rr.note.forEach(function (n) { if (n.b + n.l < b0 || n.b > b1) return; cx.globalAlpha = 0.18; arrot(X(n.b), Y(n.t) - hN / 2, Math.max(4, X(n.b + n.l) - X(n.b) - 2), hN, hN / 2); cx.fillStyle = '#a78bfa'; cx.fill(); cx.globalAlpha = 1; });
		});
		/* note */
		var colori = { ':': ['#a78bfa', '#6d28d9'], '*': ['#fde68a', '#f59e0b'], 'F': ['#94a3b8', '#475569'], 'R': ['#6ee7b7', '#059669'] };
		r.note.forEach(function (n, i) {
			var x = X(n.b), w = Math.max(6, X(n.b + n.l) - x - 2), y = Y(n.t) - hN / 2, col = colori[n.tipo] || colori[':'];
			var gr = cx.createLinearGradient(0, y, 0, y + hN); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]);
			cx.save();
			if (i === sel) { cx.shadowColor = '#22d3ee'; cx.shadowBlur = 18; }
			else if (n.tipo === '*') { cx.shadowColor = 'rgba(251,191,36,.8)'; cx.shadowBlur = 12; }
			arrot(x, y, w, hN, hN / 2); cx.fillStyle = gr; cx.globalAlpha = n.tipo === 'F' ? 0.55 : 0.92; cx.fill(); cx.globalAlpha = 1;
			if (n.tipo === 'F') { cx.setLineDash([4, 3]); }
			cx.lineWidth = i === sel ? 2.5 : 1; cx.strokeStyle = i === sel ? '#22d3ee' : 'rgba(255,255,255,.35)'; cx.stroke(); cx.setLineDash([]);
			cx.restore();
			if (i === sel) { cx.fillStyle = 'rgba(34,211,238,.9)'; cx.fillRect(x + w - 3, y + 3, 2, hN - 6); }
			cx.fillStyle = '#fff'; cx.font = '700 12.5px Inter, system-ui'; cx.textAlign = 'left'; cx.textBaseline = 'bottom';
			cx.fillText(n.testo.trim() || '·', x + 2, y - 3);
			if (i === sel) { cx.fillStyle = '#67e8f9'; cx.font = '600 10.5px Inter, system-ui'; cx.textBaseline = 'top'; cx.fillText(nomeNota(n.t) + ' · ' + n.l + ' batt.', x, y + hN + 3); }
		});
		disegnaVoce(W, H, X, Y, b0, b1, lo, hi, alto, basso);
		/* cursore della musica */
		var bo = !audio.paused ? battutaOra() : posB;
		if (bo !== null && bo >= b0 && bo <= b1) {
			var xc = X(bo);
			cx.strokeStyle = '#fbbf24'; cx.lineWidth = 2; cx.shadowColor = '#fbbf24'; cx.shadowBlur = audio.paused ? 0 : 10;
			cx.beginPath(); cx.moveTo(xc, alto - 8); cx.lineTo(xc, H - basso + 6); cx.stroke(); cx.shadowBlur = 0;
			/* maniglia in alto: si prende col mouse per spostare il cursore */
			cx.fillStyle = '#fbbf24'; cx.beginPath(); cx.moveTo(xc - 7, 0); cx.lineTo(xc + 7, 0); cx.lineTo(xc, 11); cx.closePath(); cx.fill();
		}
		/* striscia del tempo in basso: un clic qui sposta il cursore */
		cx.fillStyle = 'rgba(251,191,36,.10)'; cx.fillRect(padS, H - 12, W - padS - padD, 10);
	}
	function disegnaSillabe() {
		var r = rigaCorr(), box = $('sillabe');
		box.innerHTML = '';
		r.note.forEach(function (n, i) {
			var inp = document.createElement('input');
			inp.value = n.testo; inp.size = Math.max(2, n.testo.length + 1);
			inp.className = 'sillaba t' + (n.tipo === '*' ? 'oro' : n.tipo === 'F' ? 'libera' : n.tipo === 'R' ? 'rap' : '') + (i === sel ? ' scelta' : '') + (/\s$/.test(n.testo) ? ' fine-parola' : '');
			inp.addEventListener('focus', function () { if (sel !== i) { sel = i; disegnaTutto(true); } });
			inp.addEventListener('input', function () {
				if (!inp.dataset.toccata) { storia(); inp.dataset.toccata = '1'; }
				n.testo = inp.value; inp.size = Math.max(2, inp.value.length + 1); inp.classList.toggle('fine-parola', /\s$/.test(inp.value));
				sporco = true; $('statoSalva').textContent = '● Modifiche non salvate'; $('statoSalva').className = 'stato-salva da-salvare'; disegna();
			});
			box.appendChild(inp);
		});
	}
	function disegnaTutto(nonSillabe) {
		riga = clamp(riga, 0, S.righe.length - 1);
		var r = rigaCorr(); sel = clamp(sel, 0, r.note.length - 1);
		$('numRiga').textContent = 'Riga ' + (riga + 1) + ' di ' + S.righe.length;
		$('rigaPrima').disabled = riga === 0; $('rigaDopo').disabled = riga === S.righe.length - 1;
		var n = r.note[sel];
		tutti('#tipoNota button').forEach(function (b) { b.classList.toggle('attivo', n && b.getAttribute('data-t') === n.tipo); });
		tutti('#chiCanta button').forEach(function (b) { b.classList.toggle('attivo', b.getAttribute('data-c') === r.chi); });
		$('duettoNomi').hidden = !S.righe.some(function (x) { return x.chi !== 'tutti'; });
		if (!nonSillabe) disegnaSillabe();
		else tutti('#sillabe .sillaba').forEach(function (el, i) { el.classList.toggle('scelta', i === sel); });
		disegna();
	}
	function vaiRiga(i) { riga = clamp(i, 0, S.righe.length - 1); sel = 0; posB = null; if (!audio.paused && !segui) pausa(); posB = null; aggiornaTasti(); disegnaTutto(); }
	$('rigaPrima').onclick = function () { vaiRiga(riga - 1); };
	$('rigaDopo').onclick = function () { vaiRiga(riga + 1); };

	/* ciclo: cursore, segue la canzone, nota guida */
	function ciclo() {
		requestAnimationFrame(ciclo);
		if (audio.paused) return;
		if (fermaA !== null && audio.currentTime >= fermaA) { audio.pause(); fermaA = null; posB = null; aggiornaTasti(); disegna(); return; }
		var bo = battutaOra();
		if (segui) { var r = rigaCorr(); if (bo > fineRiga(r) + 2 && riga < S.righe.length - 1 && bo >= inizioRiga(S.righe[riga + 1]) - 6) { riga++; sel = 0; posB = null; disegnaTutto(); } }
		if (gOsc) {
			var trovata = null;
			if ($('guida').checked) S.righe[riga].note.concat(S.righe[riga + 1] ? S.righe[riga + 1].note : []).some(function (n) { if (bo >= n.b && bo < n.b + n.l && n.tipo !== 'F') { trovata = n; return true; } return false; });
			if (trovata) { osc.frequency.setTargetAtTime(440 * Math.pow(2, (trovata.t + 60 - 69) / 12), ctx.currentTime, 0.01); gOsc.gain.setTargetAtTime(0.07, ctx.currentTime, 0.02); }
			else gOsc.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
		}
		disegna();
	}
	requestAnimationFrame(ciclo);

	/* ================= modifiche alle note ================= */
	function notaSel() { return rigaCorr().note[sel]; }
	function cambia(f, suonaDopo) { var n = notaSel(); if (!n) return; storia(); f(n); modificato(); if (suonaDopo) suonaNota(n.t); }
	tutti('#tipoNota button').forEach(function (b) { b.onclick = function () { cambia(function (n) { n.tipo = b.getAttribute('data-t'); }); }; });
	tutti('#chiCanta button').forEach(function (b) { b.onclick = function () { storia(); rigaCorr().chi = b.getAttribute('data-c'); modificato(); }; });
	$('dividi').onclick = function () {
		var r = rigaCorr(), n = notaSel(); if (!n) return;
		if (n.l < 2) { avviso('La nota è troppo corta per dividerla: prima allungala (Ctrl+→).'); return; }
		storia();
		var l1 = Math.floor(n.l / 2), testo = n.testo, fine = (testo.match(/\s+$/) || [''])[0], corpo = testo.slice(0, testo.length - fine.length);
		var taglio = Math.ceil(corpo.length / 2), t1 = corpo.length > 1 ? corpo.slice(0, taglio) : corpo, t2 = corpo.length > 1 ? corpo.slice(taglio) + fine : '~' + fine;
		var nuova = { tipo: n.tipo, b: n.b + l1, l: n.l - l1, t: n.t, testo: t2 };
		n.l = l1; n.testo = t1; r.note.splice(sel + 1, 0, nuova); modificato();
	};
	$('unisci').onclick = function () {
		var r = rigaCorr(), n = notaSel(), m = r.note[sel + 1];
		if (!m) { avviso('Non c\'è una nota dopo in questa riga.'); return; }
		storia(); n.l = m.b + m.l - n.b; n.testo = n.testo.replace(/\s+$/, (/^~/.test(m.testo) ? '' : '')) + m.testo.replace(/^~/, ''); r.note.splice(sel + 1, 1); modificato();
	};
	$('aggiungi').onclick = function () {
		var r = rigaCorr(), n = notaSel(); storia();
		var dopo = r.note[sel + 1], b = n.b + n.l + 1, l = dopo ? Math.max(1, Math.min(2, dopo.b - b)) : 2;
		r.note.splice(sel + 1, 0, { tipo: ':', b: b, l: l, t: n.t, testo: '~' }); sel++; modificato();
	};
	$('elimina').onclick = function () {
		var r = rigaCorr(); storia(); r.note.splice(sel, 1);
		if (!r.note.length) { S.righe.splice(riga, 1); if (!S.righe.length) { S.righe.push({ chi: 'tutti', note: [{ tipo: ':', b: 0, l: 2, t: 0, testo: '~' }] }); } }
		sel = Math.max(0, sel - 1); modificato();
	};
	$('acapo').onclick = function () {
		var r = rigaCorr(); if (sel === 0) { avviso('Scegli la nota da cui deve iniziare la nuova riga.'); return; }
		storia(); var nuova = { chi: r.chi, note: r.note.splice(sel) }; S.righe.splice(riga + 1, 0, nuova); riga++; sel = 0; modificato();
	};
	$('unisciRiga').onclick = function () {
		var r = rigaCorr(), d = S.righe[riga + 1]; if (!d) return;
		storia(); r.note = r.note.concat(d.note); S.righe.splice(riga + 1, 1); modificato();
	};
	function spostaRiga(d) { storia(); rigaCorr().note.forEach(function (n) { n.b += d; }); modificato(); }
	$('rigaSx').onclick = function () { spostaRiga(-1); };
	$('rigaDx').onclick = function () { spostaRiga(1); };

	/* ================= mouse sul rullo ================= */
	var trascina = null;
	function notaSotto(x, y) {
		if (!geo) return null;
		var r = rigaCorr();
		for (var i = r.note.length - 1; i >= 0; i--) {
			var n = r.note[i], nx = geo.X(n.b), w = Math.max(6, geo.X(n.b + n.l) - nx - 2), ny = geo.Y(n.t) - geo.hN / 2;
			if (x >= nx - 2 && x <= nx + w + 4 && y >= ny - 3 && y <= ny + geo.hN + 3) return { i: i, bordo: x >= nx + w - 7 };
		}
		return null;
	}
	/* battuta sotto il mouse, dentro la riga */
	function battutaDaX(x) { return clamp(geo.b0 + (x - geo.X(geo.b0)) / geo.pxB, geo.b0, geo.b1); }
	function suCursore(x, y) {
		if (!geo) return false;
		var bo = !audio.paused ? battutaOra() : posB;
		return (bo !== null && y <= 16 && Math.abs(geo.X(bo) - x) <= 9) || y >= cv.clientHeight - 16;
	}
	var spostaCursore = false;
	function mettiCursore(x) {
		posB = battutaDaX(x);
		if (!audio.paused) { audio.currentTime = Math.max(0, msDi(posB) / 1000); if (!segui) fermaA = (msDi(fineRiga(rigaCorr())) + 400) / 1000; }
		aggiornaTasti(); disegna();
	}
	cv.addEventListener('pointerdown', function (e) {
		var b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top, s = suCursore(x, y) ? null : notaSotto(x, y);
		if (!s) {
			if (!geo || e.button !== 0) return;
			/* clic sullo spazio vuoto, sulla maniglia o sulla striscia in basso: il cursore va lì */
			spostaCursore = true; cv.setPointerCapture(e.pointerId); mettiCursore(x); return;
		}
		sel = s.i; storia(); var n = notaSel();
		trascina = { x: x, y: y, b: n.b, l: n.l, t: n.t, bordo: s.bordo, mosso: false };
		cv.setPointerCapture(e.pointerId); disegnaTutto(true);
	});
	cv.addEventListener('pointermove', function (e) {
		var b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
		if (spostaCursore) { mettiCursore(x); return; }
		if (!trascina) { var s = suCursore(x, y) ? null : notaSotto(x, y); cv.style.cursor = s ? (s.bordo ? 'ew-resize' : 'grab') : suCursore(x, y) ? 'col-resize' : 'text'; return; }
		var n = notaSel(), db = Math.round((x - trascina.x) / geo.pxB), dt = Math.round((trascina.y - y) / geo.pxT);
		if (trascina.bordo) n.l = Math.max(1, trascina.l + db);
		else { n.b = trascina.b + db; if (n.t !== trascina.t + dt) { n.t = trascina.t + dt; suonaNota(n.t); } }
		if (db || dt) trascina.mosso = true;
		cv.style.cursor = trascina.bordo ? 'ew-resize' : 'grabbing';
		disegna();
	});
	cv.addEventListener('pointerup', function () {
		if (spostaCursore) { spostaCursore = false; return; }
		if (!trascina) return;
		if (!trascina.mosso) { indietro.pop(); aggiornaStoria(); } else { rigaCorr().note.sort(function (a, c) { return a.b - c.b; }); modificato(); }
		trascina = null;
	});
	cv.addEventListener('dblclick', function (e) {
		var b = cv.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
		if (notaSotto(x, y) || !geo) return;
		storia();
		var bb = Math.round(geo.b0 + (x - geo.X(geo.b0)) / geo.pxB), tt = Math.round(geo.hi - (y - geo.Y(geo.hi)) / geo.pxT), r = rigaCorr();
		r.note.push({ tipo: ':', b: bb, l: 2, t: tt, testo: '~' }); r.note.sort(function (a, c) { return a.b - c.b; });
		sel = r.note.findIndex(function (n) { return n.b === bb && n.t === tt; }); modificato(); suonaNota(tt);
	});

	/* ================= tastiera ================= */
	document.addEventListener('keydown', function (e) {
		var k = e.key, ctrl = e.ctrlKey || e.metaKey, inCampo = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName);
		if (ctrl && (k === 's' || k === 'S')) { e.preventDefault(); salva(); return; }
		if (ctrl && (k === 'z' || k === 'Z') && !e.shiftKey) { e.preventDefault(); $('annulla').click(); return; }
		if (ctrl && (k === 'y' || k === 'Y' || ((k === 'z' || k === 'Z') && e.shiftKey))) { e.preventDefault(); $('ripristina').click(); return; }
		if (k === 'PageUp') { e.preventDefault(); vaiRiga(riga - 1); return; }
		if (k === 'PageDown') { e.preventDefault(); vaiRiga(riga + 1); return; }
		if (inCampo && !(e.target.classList.contains('sillaba') && (k === 'Tab'))) {
			if (k === 'Escape') e.target.blur();
			return;
		}
		var r = rigaCorr(), n = notaSel();
		if (k === 'Escape') { if (!sporco || confirm('Ci sono modifiche non salvate. Uscire senza salvare?')) { sporco = false; location.href = RITORNO; } return; }
		if (k === ' ') { e.preventDefault(); $('suona').click(); }
		else if (k === 'Home') { e.preventDefault(); $('suonaInizio').click(); }
		else if (k === 'Enter' && e.shiftKey) { e.preventDefault(); $('acapo').click(); }
		else if (k === 'Enter') { e.preventDefault(); $('suonaDa').click(); }
		else if (k === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); cambia(function (x) { x.b--; }); }
		else if (k === 'ArrowRight' && e.shiftKey) { e.preventDefault(); cambia(function (x) { x.b++; }); }
		else if (k === 'ArrowLeft' && ctrl) { e.preventDefault(); cambia(function (x) { x.l = Math.max(1, x.l - 1); }); }
		else if (k === 'ArrowRight' && ctrl) { e.preventDefault(); cambia(function (x) { x.l++; }); }
		else if (k === 'ArrowLeft') { e.preventDefault(); if (sel > 0) sel--; else if (riga > 0) { riga--; sel = 99; disegnaTutto(); return; } disegnaTutto(true); }
		else if (k === 'ArrowRight') { e.preventDefault(); if (sel < r.note.length - 1) sel++; else if (riga < S.righe.length - 1) { riga++; sel = 0; disegnaTutto(); return; } disegnaTutto(true); }
		else if (k === 'ArrowUp') { e.preventDefault(); cambia(function (x) { x.t++; }, true); }
		else if (k === 'ArrowDown') { e.preventDefault(); cambia(function (x) { x.t--; }, true); }
		else if (k === 'g' || k === 'G') cambia(function (x) { x.tipo = x.tipo === '*' ? ':' : '*'; });
		else if (k === 'l' || k === 'L') cambia(function (x) { x.tipo = x.tipo === 'F' ? ':' : 'F'; });
		else if (k === 'r' || k === 'R') cambia(function (x) { x.tipo = x.tipo === 'R' ? ':' : 'R'; });
		else if (k === 'n' || k === 'N') cambia(function (x) { x.tipo = ':'; });
		else if (k === 'd' || k === 'D') $('dividi').click();
		else if (k === 'u' || k === 'U') $('unisci').click();
		else if (k === 'a' || k === 'A') $('aggiungi').click();
		else if (k === 'Delete') $('elimina').click();
		else if (k === 'F2' || k === 'e' || k === 'E') { e.preventDefault(); var el = $('sillabe').children[sel]; if (el) { el.focus(); el.select(); } }
		void n;
	});

	disegnaTutto();
	caricaVoce();
	window.__editor = { scriviTxt: scriviTxt, S: S };
})();
