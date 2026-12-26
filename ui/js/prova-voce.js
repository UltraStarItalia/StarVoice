/* StarVoice - Prova la voce: come i vocalizzi, il programma suona una nota e ti aiuta a cantarla */
(function () {
	'use strict';
	var $ = function (id) { return document.getElementById(id); };
	if (!$('provaVoce')) return;
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	var NOMI = window.SV_NOTE || ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
	/* la scala Do Re Mi Fa Sol La: bassa per le voci da uomo, un'ottava sopra per donne e bambini */
	var SCALE = { bassa: [48, 50, 52, 53, 55, 57], alta: [60, 62, 64, 65, 67, 69] };
	var TENERE = 1200, TEMPO_MAX = 12000;
	var ctx = null, bordone = null, stato = null;

	/* ---------- suono della nota (un po' come un pianoforte morbido) ---------- */
	function audio() { if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); return ctx; }
	var hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
	function suona(midi, durata, vol) {
		var c = audio(), t = c.currentTime, g = c.createGain();
		[[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12]].forEach(function (a) {
			var o = c.createOscillator(), go = c.createGain();
			o.type = a[1]; o.frequency.value = hz(midi) * a[0]; go.gain.value = a[2];
			o.connect(go); go.connect(g); o.start(t); o.stop(t + durata + 0.3);
		});
		g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.25, t + 0.03);
		g.gain.setTargetAtTime((vol || 0.25) * 0.6, t + 0.1, 0.4); g.gain.setTargetAtTime(0.0001, t + durata, 0.08);
		g.connect(c.destination);
	}
	function avviaBordone(midi) {
		fermaBordone();
		var c = audio(), o = c.createOscillator(), g = c.createGain();
		o.type = 'triangle'; o.frequency.value = hz(midi); g.gain.value = 0.0001; g.gain.setTargetAtTime(0.05, c.currentTime, 0.2);
		o.connect(g); g.connect(c.destination); o.start();
		bordone = { o: o, g: g };
	}
	function fermaBordone() { if (!bordone) return; var b = bordone; bordone = null; b.g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.05); setTimeout(function () { b.o.stop(); }, 300); }
	function applauso() { [72, 76, 79, 84].forEach(function (m, i) { setTimeout(function () { suona(m, 0.18, 0.12); }, i * 70); }); }

	/* ---------- scelte ---------- */
	var voce = leggi('svVoceTipo', 'alta');
	function segnaVoce() { Array.prototype.forEach.call($('pvVoce').children, function (b) { b.classList.toggle('attivo', b.getAttribute('data-v') === voce); }); }
	Array.prototype.forEach.call($('pvVoce').children, function (b) { b.onclick = function () { voce = b.getAttribute('data-v'); scrivi('svVoceTipo', voce); segnaVoce(); if (!stato) disegnaSpartito(null); }; });
	segnaVoce();
	$('pvCuffie').checked = leggi('svPvCuffie', '0') === '1';
	$('pvCuffie').onchange = function () { scrivi('svPvCuffie', this.checked ? '1' : '0'); };
	function riempiChi() {
		var n = window.SVguida ? window.SVguida.quanti() : 1, nomi = []; try { nomi = JSON.parse(leggi('svNomi', '[]')) || []; } catch (e) {}
		var prima = $('pvChi').value;
		$('pvChi').innerHTML = '';
		for (var i = 0; i < n; i++) { var o = document.createElement('option'); o.value = i; o.textContent = '🎤 ' + ((nomi[i] || '').trim() || 'Giocatore ' + (i + 1)); $('pvChi').appendChild(o); }
		if (prima && parseInt(prima, 10) < n) $('pvChi').value = prima;
		$('pvChi').hidden = n < 2;
	}
	document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('#quanti')) setTimeout(riempiChi, 50); });
	riempiChi();

	/* ---------- pentagramma: dove sta la nota, più in alto = più acuta ---------- */
	var SP = { y0: 30, passo: 9, x0: 110, dx: 72 };   /* y0 = riga in alto (Fa5), passo = mezza distanza tra le righe */
	/* posizione sul pentagramma in chiave di violino: gradini dalla riga in alto (Fa5) */
	var GRADINO = { 60: 10, 62: 9, 64: 8, 65: 7, 67: 6, 69: 5, 71: 4, 72: 3 };
	function yDi(m) {
		/* anche i semitoni e le note "a metà": interpolo tra i gradini vicini */
		var chiavi = [60, 62, 64, 65, 67, 69, 71, 72];
		m = Math.max(57, Math.min(74, m));
		if (m <= 60) return SP.y0 + (10 + (60 - m) / 2) * SP.passo;
		if (m >= 72) return SP.y0 + (3 - (m - 72) / 2) * SP.passo;
		for (var i = 0; i < chiavi.length - 1; i++) if (m >= chiavi[i] && m <= chiavi[i + 1]) {
			var f = (m - chiavi[i]) / (chiavi[i + 1] - chiavi[i]);
			return SP.y0 + (GRADINO[chiavi[i]] + (GRADINO[chiavi[i + 1]] - GRADINO[chiavi[i]]) * f) * SP.passo;
		}
		return SP.y0 + 6 * SP.passo;
	}
	function disegnaSpartito(cantata) {
		var svg = $('pvSpartito'); if (!svg) return;
		var note = stato ? stato.note : SCALE[voce], att = stato ? stato.i : -1, sposta = note[0] < 60 ? 12 : 0, h = '';
		for (var r = 0; r < 5; r++) { var y = SP.y0 + r * 2 * SP.passo; h += '<line x1="20" x2="545" y1="' + y + '" y2="' + y + '" class="riga"/>'; }
		h += '<text x="26" y="' + (SP.y0 + 8 * SP.passo + 14) + '" class="chiave">𝄞</text>';
		note.forEach(function (m0, i) {
			var m = m0 + sposta, x = SP.x0 + i * SP.dx, y = yDi(m), cl = i < att ? (stato.risultati[i] ? 'fatta' : 'saltata') : i === att ? 'ora' : 'dopo';
			if (m <= 60) h += '<line x1="' + (x - 17) + '" x2="' + (x + 17) + '" y1="' + yDi(60) + '" y2="' + yDi(60) + '" class="riga"/>';
			h += '<g class="nota ' + cl + '"><ellipse cx="' + x + '" cy="' + y + '" rx="11" ry="8" transform="rotate(-18 ' + x + ' ' + y + ')"/>' +
				'<line x1="' + (x + 10) + '" x2="' + (x + 10) + '" y1="' + y + '" y2="' + (y - 40) + '" class="gambo"/>' +
				'<text x="' + x + '" y="140" class="nome">' + NOMI[m0 % 12] + (cl === 'fatta' ? ' ✓' : '') + '</text></g>';
		});
		if (cantata !== null && cantata !== undefined && att >= 0) {
			/* la tua voce: la riporto vicino alla nota da cantare (l'ottava non conta) */
			var obiettivo = note[att] + sposta, d = ((cantata - obiettivo) % 12 + 18) % 12 - 6, ys = yDi(obiettivo + d), xs = SP.x0 + att * SP.dx;
			h += '<line x1="' + (xs - 30) + '" x2="' + (xs + 30) + '" y1="' + ys + '" y2="' + ys + '" class="scia"/><circle cx="' + (xs - 26) + '" cy="' + ys + '" r="7" class="tu"/><text x="' + (xs - 40) + '" y="' + (ys + 4) + '" class="tu-t">tu</text>';
		}
		svg.innerHTML = h;
	}
	disegnaSpartito(null);

	/* ---------- il gioco ---------- */
	function arco(p) { var c = 2 * Math.PI * 52; $('pvArco').style.strokeDasharray = c; $('pvArco').style.strokeDashoffset = c * (1 - Math.max(0, Math.min(1, p))); }
	function inizia() {
		var soglia = (parseInt(leggi('svSoglia', '4'), 10) || 4) / 1000;
		if (window.SVguida) window.SVguida.soglia(soglia); /* durante la prova vale la soglia vera, come quando canti */
		stato = { note: SCALE[voce], i: -1, risultati: [], g: parseInt($('pvChi').value || '0', 10), sentita: 0, intonata: 0, letture: 0 };
		$('pvEsito').hidden = true; $('pvGioco').hidden = false; $('pvVia').disabled = true;
		prossima();
	}
	function prossima() {
		fermaBordone();
		stato.i++;
		if (stato.i >= stato.note.length) return fine();
		var m = stato.note[stato.i];
		stato.fase = 'ascolta'; stato.tenuto = 0; stato.d = null; stato.inizio = 0; stato.ultimo = 0;
		$('pvPasso').textContent = 'Nota ' + (stato.i + 1) + ' di ' + stato.note.length;
		$('pvNota').textContent = NOMI[m % 12]; $('pvAiuto').textContent = 'ascolta';
		$('pvFase').textContent = '👂 Ascolta la nota…'; $('pvConsiglio').textContent = ' ';
		$('pvGioco').className = 'pv-gioco'; arco(0); muoviPallina(null); disegnaSpartito(null);
		suona(m, 1.4);
		clearTimeout(stato.timer);
		stato.timer = setTimeout(function () {
			if (!stato) return;
			stato.fase = 'canta'; stato.inizio = performance.now();
			$('pvFase').textContent = '🎤 Ora cantala tu: "aaa…"'; $('pvAiuto').textContent = 'canta';
			if ($('pvCuffie').checked) avviaBordone(m);
			stato.timer = setTimeout(function () { if (stato && stato.fase === 'canta') esito(false); }, TEMPO_MAX);
		}, 1700);
	}
	function muoviPallina(d) {
		var p = $('pvPallina');
		if (d === null) { p.style.opacity = '0.25'; p.style.left = '50%'; return; }
		p.style.opacity = '1'; p.style.left = (50 + Math.max(-6, Math.min(6, d)) / 6 * 46) + '%';
	}
	document.addEventListener('sv-voce', function (e) {
		var v = e.detail;
		if (!stato || stato.fase !== 'canta' || v.g !== stato.g) return;
		var ora = performance.now(), dt = stato.ultimo ? Math.min(60, ora - stato.ultimo) : 16;
		stato.ultimo = ora; stato.letture++;
		var soglia = (parseInt(leggi('svSoglia', '4'), 10) || 4) / 1000;
		if (v.liv >= soglia) stato.sentita++;
		if (!v.midi) {
			if (ora - (stato.tNota || 0) > 400) { muoviPallina(null); $('pvConsiglio').textContent = v.liv >= soglia ? 'Ti sento, ma non capisco la nota: canta una "aaa" lunga e ferma' : 'Non ti sento: canta più forte o avvicina il microfono'; $('pvGioco').className = 'pv-gioco'; }
			return;
		}
		stato.intonata++; stato.tNota = ora;
		/* l'ottava non conta (come nel gioco): conta solo se è la stessa nota */
		var m = stato.note[stato.i], d = ((v.midi - m) % 12 + 18) % 12 - 6;
		stato.d = stato.d === null ? d : stato.d + (d - stato.d) * 0.35;
		muoviPallina(stato.d); disegnaSpartito(stato.note[stato.i] + stato.d);
		var ad = Math.abs(stato.d);
		if (ad <= 0.6) { stato.tenuto += dt; $('pvConsiglio').textContent = '🎯 Perfetto! Tieni così…'; $('pvGioco').className = 'pv-gioco ok'; }
		else if (ad <= 1.4) { stato.tenuto += dt * 0.6; $('pvConsiglio').textContent = stato.d < 0 ? 'Quasi! Un pochino più in alto ⬆' : 'Quasi! Un pochino più in basso ⬇'; $('pvGioco').className = 'pv-gioco quasi'; }
		else { stato.tenuto = Math.max(0, stato.tenuto - dt * 0.5); $('pvConsiglio').textContent = stato.d < 0 ? 'Più in alto ⬆' : 'Più in basso ⬇'; $('pvGioco').className = 'pv-gioco lontano'; }
		arco(stato.tenuto / TENERE);
		if (stato.tenuto >= TENERE) esito(true);
	});
	function esito(preso) {
		clearTimeout(stato.timer); fermaBordone();
		stato.fase = 'esito'; stato.risultati.push(preso);
		var m = stato.note[stato.i];
		$('pvFase').textContent = preso ? '✅ Presa! Bravo' : '⏱️ Questa la saltiamo';
		$('pvGioco').className = 'pv-gioco ' + (preso ? 'ok' : '');
		if (preso) { arco(1); applauso(); }
		stato.timer = setTimeout(prossima, preso ? 900 : 1200);
		void m;
	}
	function fine(fermato) {
		clearTimeout(stato && stato.timer); fermaBordone();
		if (window.SVguida) window.SVguida.soglia(0.0005);
		$('pvGioco').hidden = true; $('pvVia').disabled = false; $('pvVia').textContent = '🔁 Rifai la prova';
		if (!stato) return;
		var prese = stato.risultati.filter(Boolean).length, tot = stato.risultati.length, msg;
		var righe = stato.risultati.map(function (ok, i) { return '<span class="' + (ok ? 'si' : 'no') + '">' + NOMI[stato.note[i] % 12] + (ok ? ' ✓' : ' ✗') + '</span>'; }).join('');
		if (fermato && !tot) { stato = null; $('pvEsito').hidden = true; return; }
		if (stato.letture > 30 && stato.sentita < stato.letture * 0.1) msg = '🔇 <b>Il microfono non ti sente.</b> Controlla di aver scelto il microfono giusto qui sopra e che la sua barra si muova quando parli. Se la barra si muove poco, rifai la "misura del silenzio".';
		else if (stato.sentita > 20 && stato.intonata < stato.sentita * 0.3) msg = '🤔 <b>Ti sento ma capisco poco le note.</b> Prova a cantare una "aaa" lunga e ferma, più vicino al microfono. Se c\'è musica o rumore forte nella stanza, abbassalo.';
		else if (prese >= tot - 1) msg = '🎉 <b>Tutto a posto!</b> Il microfono capisce bene le tue note: sei pronto per cantare.';
		else if (prese >= Math.ceil(tot / 2)) msg = '👍 <b>Il microfono funziona.</b> Qualche nota è sfuggita: è normale all\'inizio. Nel gioco, con la difficoltà Facile, valgono anche le note vicine.';
		else msg = '🙂 <b>Il microfono funziona, ma le note sono difficili da prendere.</b> Prova con l\'altra voce (bassa/alta) o con le cuffie. Nel gioco puoi usare la difficoltà Facile.';
		$('pvEsito').innerHTML = '<div class="pv-righe">' + righe + '</div><p>' + msg + '</p><p class="aiuto">' + prese + ' note prese su ' + tot + '.</p>';
		$('pvEsito').hidden = false;
		if (prese === tot && tot >= 6 && window.SVtrofei) { var nomiG = []; try { nomiG = JSON.parse(leggi('svNomi', '[]')) || []; } catch (e) {} window.SVtrofei.assegna((nomiG[stato.g] || '').trim() || 'Giocatore ' + (stato.g + 1), 'orecchio'); }
		stato = null;
	}
	$('pvVia').onclick = inizia;
	$('pvRiascolta').onclick = function () {
		if (!stato) return;
		var m = stato.note[stato.i];
		if (stato.fase === 'canta' && !$('pvCuffie').checked) {
			/* senza cuffie mi fermo un attimo di ascoltare, sennò il microfono sente la nota */
			stato.fase = 'ascolta'; $('pvFase').textContent = '👂 Ascolta la nota…';
			suona(m, 1.4); setTimeout(function () { if (stato && stato.fase === 'ascolta') { stato.fase = 'canta'; $('pvFase').textContent = '🎤 Ora cantala tu: "aaa…"'; } }, 1700);
		} else suona(m, 1.4, 0.18);
	};
	$('pvSalta').onclick = function () { if (stato && stato.fase !== 'esito') esito(false); };
	$('pvStop').onclick = function () { fine(true); };
	window.addEventListener('beforeunload', function () { fermaBordone(); });
})();
