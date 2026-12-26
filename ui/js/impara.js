/* StarVoice · Impara a cantare: il motore delle lezioni e degli esercizi. */
(function () {
	'use strict';
	var TAURI = window.__TAURI__ || {};
	var invoke = TAURI.core ? TAURI.core.invoke : function () { return Promise.reject('no tauri'); };
	var ascolta = TAURI.event ? TAURI.event.listen : function () { return Promise.resolve(function () {}); };
	var T = window.SV_T || function (s) { return s; };
	var NOMI = window.SV_NOTE || ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
	var LZ = window.SV_LEZIONI;
	var $ = function (id) { return document.getElementById(id); };
	var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
	var json = function (k, d) { try { return JSON.parse(localStorage.getItem(k) || '') || d; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	/* testo tradotto e sicuro per l'HTML */
	var tt = function (s) { return esc(T(s)); };
	var nomeNota = function (m) { return NOMI[((Math.round(m) % 12) + 12) % 12]; };
	var clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };

	/* ---------------------------------------------------------------- dati salvati */
	var DATI = json('svImpara', {});
	DATI.fatte = DATI.fatte || {};
	DATI.storia = DATI.storia || [];
	function salvaDati() { scrivi('svImpara', JSON.stringify(DATI)); }
	function voce() { return DATI.voce || { basso: 52, alto: 67, stimata: true }; }
	var TUTTE = [];
	LZ.LIVELLI.forEach(function (lv) { lv.lezioni.forEach(function (l) { l.livello = lv; TUTTE.push(l); }); });
	function sbloccata(i) { return DATI.tutto || i === 0 || DATI.fatte[TUTTE[i - 1].id] != null || DATI.fatte[TUTTE[i].id] != null; }
	function tipoVoce(v) {
		var c = (v.basso + v.alto) / 2;
		return c < 54 ? 'basso' : c < 58 ? 'baritono' : c < 62 ? 'tenore' : c < 66 ? 'contralto' : c < 70 ? 'mezzosoprano' : 'soprano';
	}
	function registraPrecisione(p) {
		var oggi = new Date().toISOString().slice(0, 10), u = DATI.storia[DATI.storia.length - 1];
		if (u && u.d === oggi) { u.p = (u.p * u.n + p) / (u.n + 1); u.n++; } else DATI.storia.push({ d: oggi, p: p, n: 1 });
		DATI.storia = DATI.storia.slice(-60);
		salvaDati();
	}
	function stelleDa(p) { return p >= 0.85 ? 3 : p >= 0.65 ? 2 : 1; }
	function stelline(n, tot) { var s = ''; for (var i = 0; i < (tot || 3); i++) s += i < n ? '★' : '☆'; return s; }

	/* ---------------------------------------------------------------- pagina del percorso */
	function disegnaPercorso() {
		var v = voce();
		$('voceTesto').textContent = DATI.voce ? T('da') + ' ' + nomeNota(v.basso) + ' ' + T('a') + ' ' + nomeNota(v.alto) + ' (' + (v.alto - v.basso + 1) + ' ' + T('note') + ')' : T('Non ancora misurata');
		$('voceTipo').textContent = DATI.voce ? T('Voce probabile:') + ' ' + T(tipoVoce(v)) + ' (' + T('indicativo') + ')' : T('Fai il test: gli esercizi si adatteranno alla tua voce.');
		$('voceTest').textContent = DATI.voce ? '📏 ' + T('Rifai il test') : '📏 ' + T('Fai il test');
		var fatte = TUTTE.filter(function (l) { return DATI.fatte[l.id] != null; }).length;
		var stelle = TUTTE.reduce(function (a, l) { return a + (DATI.fatte[l.id] || 0); }, 0);
		$('progTesto').textContent = fatte + ' ' + T('lezioni su') + ' ' + TUTTE.length;
		$('progStelle').textContent = '★ ' + stelle + ' / ' + TUTTE.length * 3;
		disegnaGrafico();
		$('sbloccaTutto').hidden = !!DATI.tutto;
		var cont = $('livelli'); cont.innerHTML = '';
		var idx = 0;
		LZ.LIVELLI.forEach(function (lv, n) {
			var sez = document.createElement('section'); sez.className = 'imp-livello';
			var fatteLv = lv.lezioni.filter(function (l) { return DATI.fatte[l.id] != null; }).length;
			sez.innerHTML = '<div class="imp-lv-testa"><span class="imp-lv-num">' + (n + 1) + '</span><div><h2>' + esc(lv.ico) + ' ' + tt(lv.titolo) + '</h2><p>' + tt(lv.desc) + '</p></div><span class="imp-lv-fatte">' + fatteLv + '/' + lv.lezioni.length + '</span></div><div class="imp-lezioni"></div>';
			var griglia = sez.querySelector('.imp-lezioni');
			lv.lezioni.forEach(function (l) {
				var i = idx++, aperta = sbloccata(i), st = DATI.fatte[l.id];
				var b = document.createElement('button'); b.type = 'button';
				b.className = 'imp-lez' + (st != null ? ' fatta' : '') + (aperta ? '' : ' chiusa');
				b.disabled = !aperta;
				b.innerHTML = '<span class="imp-lez-ico">' + (aperta ? esc(l.ico) : '🔒') + '</span><b>' + tt(l.titolo) + '</b><small>' + (st != null ? '<span class="imp-stelle">' + stelline(st) + '</span>' : '⏱ ' + l.durata + ' min') + '</small>';
				b.title = aperta ? T(l.titolo) : T('Completa la lezione prima per sbloccarla');
				b.onclick = function () { apriLezione(l); };
				griglia.appendChild(b);
			});
			cont.appendChild(sez);
		});
	}
	function disegnaGrafico() {
		var cv = $('progGrafico'), cx = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
		var w = cv.clientWidth || 200, h = cv.clientHeight || 48;
		cv.width = w * dpr; cv.height = h * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, w, h);
		var s = DATI.storia.slice(-14);
		if (s.length < 2) { cx.fillStyle = '#8e8eab'; cx.font = '11px system-ui'; cx.textAlign = 'center'; cx.fillText(T('Qui vedrai i tuoi progressi'), w / 2, h / 2 + 4); return; }
		cx.strokeStyle = 'rgba(255,255,255,.08)'; cx.beginPath(); cx.moveTo(0, h - 4); cx.lineTo(w, h - 4); cx.stroke();
		var g = cx.createLinearGradient(0, 0, w, 0); g.addColorStop(0, '#a78bfa'); g.addColorStop(1, '#34d399');
		cx.strokeStyle = g; cx.lineWidth = 2.5; cx.lineJoin = 'round'; cx.beginPath();
		s.forEach(function (p, i) { var x = 4 + i * (w - 8) / (s.length - 1), y = h - 4 - p.p * (h - 10); if (i) cx.lineTo(x, y); else cx.moveTo(x, y); });
		cx.stroke();
		var u = s[s.length - 1]; cx.fillStyle = '#34d399'; cx.font = 'bold 11px system-ui'; cx.textAlign = 'right'; cx.fillText(Math.round(u.p * 100) + '%', w - 2, 11);
	}

	/* ---------------------------------------------------------------- microfono */
	var VOCE = { midi: null, liv: 0, t: 0 };
	var micAttivo = false, livMostrato = 0;
	var soglia = (parseInt(localStorage.getItem('svSoglia') || '4', 10) || 4) / 1000;
	ascolta('voce', function (ev) {
		(ev.payload || []).forEach(function (v) {
			if (v.g !== 0) return;
			VOCE.midi = v.midi || null; VOCE.liv = v.liv || 0; VOCE.t = performance.now();
		});
	});
	function avviaMic() {
		if (micAttivo) return;
		micAttivo = true;
		var c = json('svMicrofoni', [])[0] || { dispositivo: '', canale: -1 };
		invoke('avvia_microfoni', { assegnazioni: [{ giocatore: 0, dispositivo: c.dispositivo || '', canale: isNaN(parseInt(c.canale, 10)) ? -1 : parseInt(c.canale, 10) }] })
			.then(function () { invoke('imposta_soglia', { soglia: soglia }); })
			.catch(function (e) { micAttivo = false; avviso(T('Non riesco ad aprire il microfono:') + ' ' + e); });
	}
	function fermaMic() { if (!micAttivo) return; micAttivo = false; invoke('ferma_microfoni').catch(function () {}); }
	window.addEventListener('beforeunload', fermaMic);
	function voceFresca() { return performance.now() - VOCE.t < 220; }
	function cantando() { return voceFresca() && VOCE.midi != null && VOCE.midi > 0; }
	function suono(thr) { return voceFresca() && VOCE.liv > thr; }
	/* il pallino del microfono in basso */
	(function giraMic() {
		requestAnimationFrame(giraMic);
		var l = voceFresca() ? VOCE.liv : 0;
		livMostrato = Math.max(l, livMostrato * 0.9);
		var i = $('micStato').querySelector('b'); if (i) i.style.width = Math.min(100, livMostrato * 500) + '%';
	})();

	/* ---------------------------------------------------------------- suoni: pianoforte, clic, scivolata */
	var AC = null, master = null;
	function audio() {
		if (!AC) {
			AC = new (window.AudioContext || window.webkitAudioContext)();
			master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
		}
		if (AC.state === 'suspended') AC.resume();
		return AC;
	}
	var freq = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
	function piano(m, quando, durata, vol) {
		var a = audio(), f = freq(m), t = quando || a.currentTime, v = (vol || 0.5) * 0.5, fine = t + Math.max(durata + 0.35, 1.1);
		var filtro = a.createBiquadFilter(); filtro.type = 'lowpass'; filtro.frequency.setValueAtTime(Math.min(9000, f * 8), t); filtro.frequency.exponentialRampToValueAtTime(Math.min(4000, f * 3), fine);
		var g = a.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(v * 0.35, t + 0.25); g.gain.setTargetAtTime(v * 0.12, t + 0.25, durata * 0.6 + 0.2);
		g.gain.setTargetAtTime(0.0001, t + durata, 0.12);
		filtro.connect(g); g.connect(master);
		[[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.12], [1.003, 'sine', 0.5]].forEach(function (p) {
			var o = a.createOscillator(), og = a.createGain(); o.type = p[1]; o.frequency.value = f * p[0]; og.gain.value = p[2];
			o.connect(og); og.connect(filtro); o.start(t); o.stop(fine + 0.5);
		});
	}
	function accordo(m, quando, durata) { [0, 4, 7].forEach(function (s) { piano(m + s - 12 * (m > 62 ? 1 : 0), quando, durata, 0.32); }); piano(m - 12, quando, durata, 0.25); }
	function clic(quando, forte) {
		var a = audio(), t = quando || a.currentTime, o = a.createOscillator(), g = a.createGain();
		o.type = 'square'; o.frequency.value = forte ? 1600 : 1100;
		g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(forte ? 0.22 : 0.13, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
		o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.08);
	}
	function scivola(da, a2, quando, durata) {
		var a = audio(), t = quando, o = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain(), f = a.createBiquadFilter();
		o.type = 'triangle'; o2.type = 'sine'; f.type = 'lowpass'; f.frequency.value = 2500;
		[o, o2].forEach(function (x, k) { x.frequency.setValueAtTime(freq(da) * (k ? 2 : 1), t); x.frequency.exponentialRampToValueAtTime(freq(a2) * (k ? 2 : 1), t + durata); });
		g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.08); g.gain.setValueAtTime(0.2, t + durata - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, t + durata + 0.05);
		o.connect(f); o2.connect(f); f.connect(g); g.connect(master); o.start(t); o2.start(t); o.stop(t + durata + 0.1); o2.stop(t + durata + 0.1);
	}
	function silenzia() {
		if (!AC) return;
		var vecchio = master; master = AC.createGain(); master.gain.value = 0.55; master.connect(AC.destination);
		vecchio.gain.setTargetAtTime(0, AC.currentTime, 0.02); setTimeout(function () { try { vecchio.disconnect(); } catch (e) {} }, 300);
	}

	/* ---------------------------------------------------------------- canvas comune */
	function prepara(cv) {
		var dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
		if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
		var cx = cv.getContext('2d'); cx.setTransform(dpr, 0, 0, dpr, 0, 0); cx.clearRect(0, 0, w, h);
		return { cx: cx, w: w, h: h };
	}
	function righe(c, lo, hi, sx) {
		var cx = c.cx, rh = (c.h - 20) / (hi - lo);
		for (var m = Math.ceil(lo); m <= hi; m++) {
			var y = c.h - 10 - (m - lo) * rh, nat = [0, 2, 4, 5, 7, 9, 11].indexOf(((m % 12) + 12) % 12) >= 0;
			cx.strokeStyle = nat ? 'rgba(255,255,255,.07)' : 'rgba(255,255,255,.03)';
			cx.beginPath(); cx.moveTo(sx, y); cx.lineTo(c.w, y); cx.stroke();
			if ((nat && rh > 9) || (rh <= 9 && ((m % 12) + 12) % 12 === 0)) { cx.fillStyle = 'rgba(220,220,236,.38)'; cx.font = '11px system-ui'; cx.textAlign = 'right'; cx.fillText(nomeNota(m), sx - 6, y + 4); }
		}
		return function (m) { return c.h - 10 - (m - lo) * rh; };
	}
	function rrect(cx, x, y, w, h, r) { r = Math.min(r, h / 2, w / 2); cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }

	/* ---------------------------------------------------------------- lezione */
	var LEZ = null, IP = 0, RIS = [], pulizia = [], fatto = false;
	function quandoEsci(f) { pulizia.push(f); }
	function puliscitutto() { pulizia.forEach(function (f) { try { f(); } catch (e) {} }); pulizia = []; silenzia(); }
	function usaMic(l) { return l.passi.some(function (p) { return /soffio|libero|estensione|canta|ritmo|dinamica/.test(p.tipo); }); }
	function apriLezione(l) {
		LEZ = l; IP = 0; RIS = l.passi.map(function () { return undefined; });
		$('percorso').hidden = true; $('lezione').hidden = false;
		$('lezIco').textContent = l.ico; $('lezTitolo').textContent = T(l.titolo);
		if (usaMic(l)) avviaMic();
		mostraPasso();
		window.scrollTo(0, 0);
	}
	function chiudiLezione() {
		puliscitutto(); fermaMic(); LEZ = null;
		$('lezione').hidden = true; $('percorso').hidden = false; disegnaPercorso();
	}
	function puntini() {
		var c = $('lezPuntini'); c.innerHTML = '';
		LEZ.passi.forEach(function (p, i) { var s = document.createElement('i'); s.className = (i < IP ? 'fatto' : '') + (i === IP ? ' ora' : ''); c.appendChild(s); });
	}
	function pronto(punteggio) {
		fatto = true;
		if (punteggio !== undefined) RIS[IP] = punteggio;
		$('passoAvanti').disabled = false;
		$('passoAvanti').classList.add('pulsa');
	}
	function mostraPasso() {
		puliscitutto();
		fatto = false;
		$('passoAvanti').hidden = false; $('passoIndietro').hidden = false;
		var p = LEZ.passi[IP], box = $('passo');
		box.innerHTML = ''; box.className = 'imp-passo tipo-' + p.tipo;
		puntini();
		$('passoIndietro').disabled = IP === 0;
		$('passoAvanti').classList.remove('pulsa');
		$('passoAvanti').textContent = IP === LEZ.passi.length - 1 ? T('Fine') + ' ✔' : T('Avanti') + ' ▶';
		var con = !/spiega|pianoforte|diploma/.test(p.tipo);
		$('passoSalta').hidden = !con;
		$('passoAvanti').disabled = con;
		$('micStato').hidden = !/soffio|libero|estensione|canta|ritmo|dinamica/.test(p.tipo);
		(PASSI[p.tipo] || PASSI.spiega)(p, box);
		var primo = box.querySelector('button.primario') || $('passoAvanti');
		if (primo && !primo.disabled) setTimeout(function () { try { primo.focus({ preventScroll: true }); } catch (e) {} }, 50);
	}
	function avanti() {
		if (!LEZ) return;
		if (IP < LEZ.passi.length - 1) { IP++; mostraPasso(); window.scrollTo(0, 0); return; }
		fineLezione();
	}
	function fineLezione() {
		puliscitutto();
		var punti = RIS.filter(function (r) { return typeof r === 'number'; });
		var media = punti.length ? punti.reduce(function (a, b) { return a + b; }, 0) / punti.length : 1;
		var st = stelleDa(media);
		if (!LEZ.riscaldamento) { DATI.fatte[LEZ.id] = Math.max(DATI.fatte[LEZ.id] || 0, st); salvaDati(); }
		var i = TUTTE.indexOf(LEZ), dopo = TUTTE[i + 1];
		var box = $('passo'); box.className = 'imp-passo tipo-fine';
		$('lezPuntini').querySelectorAll('i').forEach(function (x) { x.className = 'fatto'; });
		var msg = st === 3 ? 'Eccezionale! Hai fatto un lavoro da vero cantante.' : st === 2 ? 'Molto bene! Ripeti la lezione domani e diventerà facile.' : 'Lezione completata! Rifalla quando vuoi per migliorare.';
		box.innerHTML = '<div class="imp-fine"><div class="imp-fine-stelle">' + stelline(st) + '</div><h2>' + tt(LEZ.riscaldamento ? 'Voce pronta!' : 'Lezione completata!') + '</h2><p>' + tt(LEZ.riscaldamento ? 'La voce è calda: ora puoi cantare le tue canzoni.' : msg) + '</p>' +
			(punti.length ? '<p class="imp-muto">' + tt('Precisione media:') + ' <b>' + Math.round(media * 100) + '%</b></p>' : '') +
			'<div class="imp-fine-pulsanti"><button type="button" id="fineRifai">🔁 ' + tt('Rifai la lezione') + '</button>' +
			(LEZ.riscaldamento ? '<a class="pulsante primario" href="libreria.html">🎵 ' + tt('Vai alle canzoni') + '</a>' : dopo ? '<button type="button" class="primario" id="fineDopo">' + tt('Prossima lezione') + ' ▶</button>' : '<a class="pulsante primario" href="libreria.html">🎵 ' + tt('Canta una canzone vera') + '</a>') +
			'<button type="button" id="fineLezioni">📚 ' + tt('Tutte le lezioni') + '</button></div></div>';
		$('passoAvanti').hidden = true; $('passoIndietro').hidden = true; $('passoSalta').hidden = true; $('micStato').hidden = true;
		$('fineRifai').onclick = function () { apriLezione(LEZ); };
		$('fineLezioni').onclick = chiudiLezione;
		if ($('fineDopo')) { $('fineDopo').onclick = function () { apriLezione(dopo); }; $('fineDopo').focus(); }
		if (st >= 2 && window.SVsuono) try { SVsuono('trofeo'); } catch (e) {}
	}
	$('lezEsci').onclick = chiudiLezione;
	$('passoAvanti').onclick = function () { if (!this.disabled) avanti(); };
	$('passoSalta').onclick = function () { if (RIS[IP] === undefined) RIS[IP] = 0; avanti(); };
	$('passoIndietro').onclick = function () { if (IP > 0) { IP--; mostraPasso(); } };
	document.addEventListener('keydown', function (e) {
		if (e.key !== 'Escape' || e.defaultPrevented) return;
		if (document.querySelector('dialog[open]')) return;
		e.preventDefault();
		if (LEZ) chiudiLezione(); else location.href = 'index.html';
	});

	/* ---------------------------------------------------------------- avviso breve */
	function avviso(t) {
		var a = document.createElement('div'); a.className = 'imp-avviso'; a.setAttribute('data-no-traduci', ''); a.textContent = t; document.body.appendChild(a);
		setTimeout(function () { a.classList.add('via'); }, 2600); setTimeout(function () { a.remove(); }, 3200);
	}
	function testa(p, box) {
		var h = document.createElement('div'); h.className = 'imp-p-testa';
		h.innerHTML = '<h2>' + tt(p.titolo || '') + '</h2>' + (p.testo && typeof p.testo === 'string' ? '<p>' + tt(p.testo) + '</p>' : '');
		box.appendChild(h);
		return h;
	}
	function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
	function ogniFrame(f) { var vivo = true, ferma = function () { vivo = false; }; (function giro() { if (!vivo) return; f(); requestAnimationFrame(giro); })(); quandoEsci(ferma); return ferma; }
	function dopo(ms, f) { var id = setTimeout(f, ms); quandoEsci(function () { clearTimeout(id); }); return id; }

	/* ================================================================ i tipi di passo */
	var PASSI = {};

	PASSI.spiega = function (p, box) {
		var c = el('div', 'imp-spiega');
		c.innerHTML = (p.ico ? '<div class="imp-spiega-ico">' + esc(p.ico) + '</div>' : '') + '<div class="imp-spiega-testo"><h2>' + tt(p.titolo || '') + '</h2>' +
			(Array.isArray(p.testo) ? p.testo.map(function (t) { return '<p>' + tt(t) + '</p>'; }).join('') : '') +
			(p.punti ? '<ul>' + p.punti.map(function (t) { return '<li>' + tt(t) + '</li>'; }).join('') + '</ul>' : '') +
			(p.consiglio ? '<p class="imp-consiglio">💡 ' + tt(p.consiglio) + '</p>' : '') +
			(p.attenzione ? '<p class="imp-attenzione">⚠️ ' + tt(p.attenzione) + '</p>' : '') + '</div>';
		box.appendChild(c);
		pronto();
	};

	PASSI.guida = function (p, box) {
		testa(p, box);
		var lista = el('ol', 'imp-guida'), via = el('button', 'primario', '▶ ' + tt('Inizia'));
		p.azioni.forEach(function (a) { var li = el('li', '', '<span>' + tt(a[0]) + '</span><i class="imp-barra"><b></b></i>'); lista.appendChild(li); });
		box.appendChild(lista); box.appendChild(el('div', 'imp-centro')).appendChild(via);
		via.onclick = function () {
			via.hidden = true;
			var i = 0;
			(function prossima() {
				var li = lista.children[i]; if (!li) { pronto(); return; }
				Array.prototype.forEach.call(lista.children, function (x, k) { x.classList.toggle('ora', k === i); x.classList.toggle('fatta', k < i); });
				var b = li.querySelector('.imp-barra b'), durata = p.azioni[i][1] * 1000, t0 = performance.now();
				clic(null, true);
				ogniFrame(function () { b.style.width = Math.min(100, (performance.now() - t0) / durata * 100) + '%'; });
				dopo(durata, function () { li.classList.add('fatta'); li.classList.remove('ora'); i++; prossima(); });
			})();
		};
	};

	PASSI.respiro = function (p, box) {
		testa(p, box);
		var giro = el('div', 'imp-respiro'), cerchio = el('div', 'imp-cerchio', '<b></b><small></small>'), info = el('p', 'imp-muto imp-centro-t', '');
		giro.appendChild(cerchio); box.appendChild(giro); box.appendChild(info);
		if (p.attenzione) box.appendChild(el('p', 'imp-attenzione', '⚠️ ' + tt(p.attenzione)));
		var via = el('button', 'primario', '▶ ' + tt('Inizia')); box.appendChild(el('div', 'imp-centro')).appendChild(via);
		cerchio.querySelector('b').textContent = T('Pronto?');
		via.onclick = function () {
			via.hidden = true;
			var fasi = [], g, k;
			for (g = 0; g < p.giri; g++) for (k = 0; k < p.schema.length; k++) fasi.push({ nome: p.schema[k][0], s: p.schema[k][1], g: g });
			var i = 0, scala = 0.55;
			(function fase() {
				var f = fasi[i]; if (!f) { cerchio.querySelector('b').textContent = T('Bravo!'); cerchio.querySelector('small').textContent = ''; cerchio.style.transform = 'scale(.75)'; pronto(); return; }
				info.textContent = T('Respiro') + ' ' + (f.g + 1) + ' / ' + p.giri;
				cerchio.querySelector('b').textContent = T(f.nome);
				cerchio.className = 'imp-cerchio ' + (/Inspira/.test(f.nome) ? 'su' : /Espira/.test(f.nome) ? 'giu' : 'fermo');
				var a = scala, b2 = /Inspira/.test(f.nome) ? 1 : /Espira/.test(f.nome) ? 0.55 : scala, t0 = performance.now(), d = f.s * 1000;
				if (/Inspira|Espira/.test(f.nome)) clic(null, /Inspira/.test(f.nome));
				ogniFrame(function () {
					var x = clamp((performance.now() - t0) / d, 0, 1), e = 0.5 - Math.cos(Math.PI * x) / 2;
					scala = a + (b2 - a) * e; cerchio.style.transform = 'scale(' + scala.toFixed(3) + ')';
					cerchio.querySelector('small').textContent = Math.ceil(f.s - x * f.s) || '';
				});
				dopo(d, function () { puliscitutto2(); i++; fase(); });
			})();
		};
		/* ferma solo il disegno della fase precedente */
		function puliscitutto2() { var ultimo = pulizia.length - 2; if (ultimo >= 0) { try { pulizia[ultimo](); } catch (e) {} pulizia.splice(ultimo, 1); } }
	};

	PASSI.soffio = function (p, box) {
		testa(p, box);
		var w = el('div', 'imp-soffio');
		w.innerHTML = '<div class="imp-tempo"><b id="sfT">0.0</b><small>' + tt('secondi') + '</small></div><div class="imp-obiettivo"><i id="sfB"></i><span style="left:100%">🎯 ' + p.obiettivo + ' s</span></div><p class="imp-muto imp-centro-t" id="sfInfo"></p><p class="imp-centro-t">' + tt('Il tuo record:') + ' <b id="sfR">—</b></p>';
		box.appendChild(w);
		var via = el('button', 'primario', '▶ ' + tt('Pronto: inizia')); box.appendChild(el('div', 'imp-centro')).appendChild(via);
		var migliore = 0;
		via.onclick = function () {
			via.hidden = true;
			var info = $('sfInfo'), rumore = 0, n = 0, t0 = performance.now(), stato = 'misura', inizio = 0, ultimoSuono = 0;
			info.textContent = T('Un attimo di silenzio…');
			ogniFrame(function () {
				var ora = performance.now(), l = voceFresca() ? VOCE.liv : 0;
				if (stato === 'misura') { rumore = Math.max(rumore, l); n++; if (ora - t0 > 700) { stato = 'attesa'; info.textContent = T('Respira… e quando vuoi fai "sssss"'); } return; }
				var thr = Math.max(0.004, soglia * 1.2, rumore * 2.2), sente = l > thr;
				if (stato === 'attesa' && sente) { stato = 'via'; inizio = ora; ultimoSuono = ora; info.textContent = T('Così! Continua…'); }
				if (stato === 'via') {
					if (sente) ultimoSuono = ora;
					var dur = (ultimoSuono - inizio) / 1000;
					$('sfT').textContent = dur.toFixed(1); $('sfB').style.width = Math.min(100, dur / p.obiettivo * 100) + '%';
					if (ora - ultimoSuono > 650) {
						stato = 'fine'; migliore = Math.max(migliore, dur); $('sfR').textContent = migliore.toFixed(1) + ' s';
						info.textContent = dur >= p.obiettivo ? T('Fantastico! Obiettivo raggiunto.') : dur >= p.obiettivo * 0.6 ? T('Bene! Con un po\' di pratica arriverai all\'obiettivo.') : T('Riprova: respira più a fondo, con la pancia, e lascia uscire l\'aria più piano.');
						via.textContent = '🔁 ' + T('Riprova'); via.hidden = false;
						puliscitutto(); pronto(Math.min(1, migliore / p.obiettivo));
					}
				}
			});
		};
	};

	PASSI.libero = function (p, box) {
		testa(p, box);
		var w = el('div', 'imp-libero');
		w.innerHTML = '<canvas class="imp-tela"></canvas><div class="imp-lato"><small>' + tt('La tua nota') + '</small><b class="imp-nota-grande">—</b><div class="imp-obiettivo piccolo"><i></i></div><small class="imp-ob-testo"></small></div>';
		box.appendChild(w);
		var cv = w.querySelector('canvas'), notaEl = w.querySelector('.imp-nota-grande'), barra = w.querySelector('.imp-obiettivo i'), obT = w.querySelector('.imp-ob-testo');
		var traccia = [], voc = 0, minM = 999, maxM = -999, ultimo = performance.now(), ok = false;
		var ob = p.obiettivo || { secondi: 5 }, v = voce();
		ogniFrame(function () {
			var ora = performance.now(), dt = Math.min(0.1, (ora - ultimo) / 1000); ultimo = ora;
			var m = cantando() ? VOCE.midi : null;
			traccia.push({ t: ora, m: m }); while (traccia.length && ora - traccia[0].t > 6000) traccia.shift();
			if (m != null) { voc += dt; minM = Math.min(minM, m); maxM = Math.max(maxM, m); notaEl.textContent = nomeNota(m); } else notaEl.textContent = '—';
			var prog = ob.secondi ? voc / ob.secondi : (maxM > minM ? (maxM - minM) / ob.salita : 0);
			barra.style.width = Math.min(100, prog * 100) + '%';
			obT.textContent = ob.secondi ? Math.min(ob.secondi, voc).toFixed(1) + ' / ' + ob.secondi + ' s' : Math.min(ob.salita, Math.max(0, Math.round(maxM - minM))) + ' / ' + ob.salita + ' ' + T('note');
			if (!ok && prog >= 1) { ok = true; obT.textContent = '✅ ' + T('Fatto!'); pronto(1); }
			var c = prepara(cv), lo = v.basso - 5, hi = v.alto + 5, Y = righe(c, lo, hi, 40);
			c.cx.lineWidth = 4; c.cx.lineCap = 'round'; c.cx.strokeStyle = '#a78bfa'; c.cx.beginPath();
			var su = false;
			traccia.forEach(function (q) { var x = 40 + (c.w - 60) * (1 - (ora - q.t) / 6000); if (q.m == null) { su = false; return; } var y = Y(clamp(q.m, lo, hi)); if (su) c.cx.lineTo(x, y); else c.cx.moveTo(x, y); su = true; });
			c.cx.stroke();
			if (m != null) { c.cx.fillStyle = '#fff'; c.cx.beginPath(); c.cx.arc(c.w - 20, Y(clamp(m, lo, hi)), 7, 0, 7); c.cx.fill(); }
		});
	};

	PASSI.pianoforte = function (p, box) {
		testa(p, box);
		var k = el('div', 'imp-tastiera'), bianchi = [0, 2, 4, 5, 7, 9, 11, 12], neri = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 };
		bianchi.forEach(function (s, i) {
			var b = el('button', 'bianco', '<span>' + esc(nomeNota(60 + s)) + '</span>'); b.type = 'button'; b.style.left = (i * 12.5) + '%';
			b.onclick = function () { piano(60 + s, null, 0.8, 0.7); b.classList.add('giu'); setTimeout(function () { b.classList.remove('giu'); }, 200); };
			k.appendChild(b);
		});
		Object.keys(neri).forEach(function (s) {
			s = parseInt(s, 10); var b = el('button', 'nero', '<span>' + esc(nomeNota(60 + s)) + '</span>'); b.type = 'button'; b.style.left = ((neri[s] + 1) * 12.5 - 3.6) + '%';
			b.onclick = function () { piano(60 + s, null, 0.8, 0.7); b.classList.add('giu'); setTimeout(function () { b.classList.remove('giu'); }, 200); };
			k.appendChild(b);
		});
		box.appendChild(k);
		var sc = el('button', '', '🎵 ' + tt('Ascolta la scala')); sc.type = 'button';
		sc.onclick = function () { var a = audio(), t = a.currentTime + 0.05; bianchi.forEach(function (s, i) { piano(60 + s, t + i * 0.42, 0.4, 0.6); }); };
		box.appendChild(el('div', 'imp-centro')).appendChild(sc);
		pronto();
	};

	PASSI.orecchio = function (p, box) {
		testa(p, box);
		var w = el('div', 'imp-orecchio');
		w.innerHTML = '<div class="imp-domanda"><span class="imp-q-num"></span><button type="button" class="primario imp-ascolta">🔊 ' + tt('Ascolta') + '</button></div><div class="imp-risposte"></div><p class="imp-esito imp-centro-t"></p>';
		box.appendChild(w);
		var risp = w.querySelector('.imp-risposte'), esito = w.querySelector('.imp-esito'), num = w.querySelector('.imp-q-num'), bAsc = w.querySelector('.imp-ascolta');
		var INT = [[2, 'Seconda'], [4, 'Terza'], [7, 'Quinta'], [12, 'Ottava']];
		var giuste = 0, n = 0, Q = null, sentita = false;
		function nuova() {
			if (n >= p.domande) {
				var sc = giuste / p.domande;
				esito.innerHTML = '<b>' + giuste + ' / ' + p.domande + '</b> — ' + tt(sc >= 0.85 ? 'Ottimo orecchio!' : sc >= 0.6 ? 'Bene! L\'orecchio sta migliorando.' : 'Non è facile: rifallo qualche volta, migliora in fretta.');
				risp.innerHTML = ''; bAsc.hidden = true; num.textContent = '';
				var r = el('button', '', '🔁 ' + tt('Rifai il quiz')); r.type = 'button'; r.onclick = function () { giuste = 0; n = 0; bAsc.hidden = false; nuova(); }; risp.appendChild(r);
				pronto(sc); return;
			}
			n++; sentita = false; esito.textContent = '';
			num.textContent = T('Domanda') + ' ' + n + ' / ' + p.domande;
			var base = 55 + Math.floor(Math.random() * 12), salto, giusta, opz;
			if (p.modo === 'intervallo') { var x = INT[Math.floor(Math.random() * INT.length)]; salto = x[0]; giusta = x[0]; opz = INT.map(function (i) { return [i[0], T(i[1])]; }); }
			else {
				salto = p.salti[0] + Math.floor(Math.random() * (p.salti[1] - p.salti[0] + 1));
				if (Math.random() < 0.5) salto = -salto;
				if (p.modo === 'uguale') { if (Math.random() < 0.45) salto = 0; giusta = salto === 0 ? 'u' : 'd'; opz = [['u', '= ' + T('Uguali')], ['d', '≠ ' + T('Diverse')]]; }
				else { giusta = salto > 0 ? 'su' : 'giu'; opz = [['su', '⬆️ ' + T('Più alta')], ['giu', '⬇️ ' + T('Più bassa')]]; }
			}
			Q = { a: base, b: base + salto, giusta: giusta };
			risp.innerHTML = '';
			opz.forEach(function (o) {
				var b = el('button', 'imp-risposta', esc(o[1])); b.type = 'button'; b.disabled = true;
				b.onclick = function () {
					var ok = o[0] === Q.giusta; if (ok) giuste++;
					Array.prototype.forEach.call(risp.children, function (x) { x.disabled = true; });
					b.classList.add(ok ? 'giusta' : 'sbagliata');
					if (!ok) Array.prototype.forEach.call(risp.children, function (x, k) { if (opz[k][0] === Q.giusta) x.classList.add('giusta'); });
					esito.textContent = ok ? '✅ ' + T('Giusto!') : '❌ ' + T('No, era:') + ' ' + opz.filter(function (z) { return z[0] === Q.giusta; })[0][1];
					dopo(ok ? 900 : 1600, nuova);
				};
				risp.appendChild(b);
			});
			bAsc.focus();
		}
		bAsc.onclick = function () {
			var a = audio(), t = a.currentTime + 0.05;
			piano(Q.a, t, 0.7, 0.7); piano(Q.b, t + 0.85, 0.7, 0.7);
			if (!sentita) { sentita = true; dopo(1500, function () { Array.prototype.forEach.call(risp.children, function (x) { x.disabled = false; }); if (risp.firstChild) risp.firstChild.focus(); }); }
		};
		nuova();
	};

	PASSI.estensione = function (p, box) {
		testa({ titolo: 'Il test della tua voce' }, box);
		var w = el('div', 'imp-estensione');
		w.innerHTML = '<div class="imp-est-fasi"><span class="on" id="esF1">1 · ' + tt('La nota più bassa') + '</span><span id="esF2">2 · ' + tt('La nota più alta') + '</span><span id="esF3">3 · ' + tt('Risultato') + '</span></div>' +
			'<p class="imp-est-istr" id="esIstr"></p><div class="imp-libero"><canvas class="imp-tela"></canvas><div class="imp-lato"><small>' + tt('La tua nota') + '</small><b class="imp-nota-grande" id="esNota">—</b><small id="esTrov"></small></div></div>';
		box.appendChild(w);
		var bOk = el('button', 'primario', ''), bRif = el('button', '', '↺ ' + tt('Ricomincia questa parte')); bOk.type = bRif.type = 'button';
		var piede = box.appendChild(el('div', 'imp-centro')); piede.appendChild(bRif); piede.appendChild(bOk);
		var fase = 'basso', trovato = null, basso = null, finestra = [], traccia = [];
		function istruzioni() {
			$('esIstr').innerHTML = fase === 'basso'
				? tt('Canta "ooo" su una nota comoda, poi scendi piano piano, una nota alla volta. Fermati sulla nota più bassa che riesci a tenere senza sforzo, e tienila per un secondo.')
				: tt('Ora canta "iii" su una nota comoda e sali piano piano. Fermati sulla nota più alta che riesci a tenere senza sforzo. Non urlare: se la gola tira, fermati.');
			bOk.textContent = '✔ ' + T(fase === 'basso' ? 'Questa è la mia nota più bassa' : 'Questa è la mia nota più alta');
			bOk.disabled = true; trovato = null; $('esTrov').textContent = '';
		}
		istruzioni();
		bRif.onclick = istruzioni;
		bOk.onclick = function () {
			if (trovato == null) return;
			if (fase === 'basso') { basso = trovato; fase = 'alto'; $('esF1').className = 'fatto'; $('esF2').className = 'on'; istruzioni(); return; }
			var alto = trovato;
			if (alto - basso < 5) { avviso(T('Non sono riuscito a misurare bene: riproviamo.')); fase = 'basso'; $('esF1').className = 'on'; $('esF2').className = ''; istruzioni(); return; }
			DATI.voce = { basso: Math.round(basso), alto: Math.round(alto), data: Date.now() }; salvaDati();
			$('esF2').className = 'fatto'; $('esF3').className = 'on';
			puliscitutto();
			var v = DATI.voce;
			w.querySelector('.imp-libero').outerHTML = '<div class="imp-est-ris"><div class="imp-est-barra"><span style="left:' + ((v.basso - 36) / 48 * 100) + '%;width:' + ((v.alto - v.basso) / 48 * 100) + '%"></span></div>' +
				'<h3>' + tt('La tua voce va da') + ' <b>' + esc(nomeNota(v.basso)) + '</b> ' + tt('a') + ' <b>' + esc(nomeNota(v.alto)) + '</b>: ' + (v.alto - v.basso + 1) + ' ' + tt('note') + '</h3>' +
				'<p>' + tt('Voce probabile:') + ' <b>' + tt(tipoVoce(v)) + '</b> (' + tt('indicativo') + ')</p><p class="imp-muto">' + tt('Da adesso tutti gli esercizi useranno le note della tua voce. Con l\'allenamento l\'estensione cresce: rifai il test ogni tanto.') + '</p></div>';
			$('esIstr').textContent = ''; piede.remove();
			pronto(1);
		};
		var cv = w.querySelector('canvas');
		ogniFrame(function () {
			var ora = performance.now(), m = cantando() ? VOCE.midi : null;
			traccia.push({ t: ora, m: m }); while (traccia.length && ora - traccia[0].t > 6000) traccia.shift();
			finestra.push({ t: ora, m: m }); while (finestra.length && ora - finestra[0].t > 800) finestra.shift();
			$('esNota').textContent = m != null ? nomeNota(m) : '—';
			/* nota tenuta ferma per quasi un secondo */
			if (finestra.length >= 5 && ora - finestra[0].t > 650 && finestra.every(function (q) { return q.m != null; })) {
				var med = finestra.reduce(function (a, q) { return a + q.m; }, 0) / finestra.length;
				var dev = Math.sqrt(finestra.reduce(function (a, q) { return a + (q.m - med) * (q.m - med); }, 0) / finestra.length);
				if (dev < 0.6 && (trovato == null || (fase === 'basso' ? med < trovato - 0.5 : med > trovato + 0.5)) && (fase === 'basso' || med > basso + 2)) {
					trovato = Math.round(med); bOk.disabled = false;
					$('esTrov').textContent = (fase === 'basso' ? '⬇️ ' : '⬆️ ') + T('trovata:') + ' ' + nomeNota(trovato);
				}
			}
			var c = prepara(cv), lo = 34, hi = 84, Y = righe(c, lo, hi, 40);
			if (basso != null) { c.cx.fillStyle = 'rgba(52,211,153,.18)'; c.cx.fillRect(40, Y(basso) - 2, c.w - 40, 4); }
			if (trovato != null) { c.cx.fillStyle = 'rgba(253,224,71,.5)'; c.cx.fillRect(40, Y(trovato) - 2, c.w - 40, 4); }
			c.cx.lineWidth = 4; c.cx.lineCap = 'round'; c.cx.strokeStyle = '#a78bfa'; c.cx.beginPath();
			var su = false;
			traccia.forEach(function (q) { var x = 40 + (c.w - 60) * (1 - (ora - q.t) / 6000); if (q.m == null) { su = false; return; } var y = Y(clamp(q.m, lo, hi)); if (su) c.cx.lineTo(x, y); else c.cx.moveTo(x, y); su = true; });
			c.cx.stroke();
		});
	};

	/* ---------------------------------------------------------------- l'esercizio con le note */
	function eventi(pattern) {
		var pos = 0, ev = [];
		pattern.forEach(function (e) {
			if (e.p != null) ev.push({ inizio: pos, d: e.p, pausa: true, respiro: !!e.respiro });
			else ev.push({ inizio: pos, d: e.d, s: e.s, a: e.a, t: e.t });
			pos += e.p != null ? e.p : e.d;
		});
		return { ev: ev, L: pos };
	}
	function tonalita(p, mn, mx) {
		var v = voce(), lo = v.basso + 1, hi = v.alto - 1;
		if (hi - lo < mx - mn) { lo = v.basso; hi = v.alto; }
		if (hi - lo < mx - mn) { var c = (v.basso + v.alto) / 2; lo = Math.round(c - (mx - mn) / 2); hi = lo + (mx - mn); }
		var minT = lo - mn, maxT = Math.max(minT, hi - mx), passo = p.passo || 1, seq = [], k, t;
		if (p.partenza === 'caso') { for (k = 0; k < p.giri; k++) seq.push(minT + Math.floor(Math.random() * (maxT - minT + 1))); return seq; }
		t = p.partenza === 'basso' ? minT : Math.round((minT + maxT) / 2);
		if (passo < 0) t = Math.min(maxT, t - passo * Math.floor(p.giri / 2));
		for (k = 0; k < (p.giri || 1); k++) { var x = t + k * passo; if (x > maxT || x < minT) break; seq.push(x); }
		if (!seq.length) seq.push(clamp(t, minT, maxT));
		if (p.scendi && seq.length > 1) seq = seq.concat(seq.slice(0, -1).reverse());
		return seq;
	}
	PASSI.canta = function (p, box) {
		testa(p, box);
		var E = eventi(p.pattern), note = E.ev.filter(function (e) { return !e.pausa; });
		var mn = Math.min.apply(null, note.map(function (e) { return Math.min(e.s, e.a != null ? e.a : e.s); }));
		var mx = Math.max.apply(null, note.map(function (e) { return Math.max(e.s, e.a != null ? e.a : e.s); }));
		var seq = tonalita(p, mn, mx), tol = p.tol || 1, battito = 60000 / (p.bpm || 90);
		var w = el('div', 'imp-canta');
		w.innerHTML = '<div class="imp-fase"><span class="imp-fase-et">' + tt('Premi Inizia quando sei pronto') + '</span><span class="imp-giro"></span></div>' +
			'<div class="imp-libero"><canvas class="imp-tela alta"></canvas><div class="imp-lato"><small>' + tt('Nota da cantare') + '</small><b class="imp-nota-grande imp-obj">—</b><small>' + tt('La tua nota') + '</small><b class="imp-nota-media imp-tua">—</b><div class="imp-punteggi"></div></div></div>' +
			'<p class="imp-esito imp-centro-t"></p>';
		box.appendChild(w);
		var cv = w.querySelector('canvas'), faseEt = w.querySelector('.imp-fase-et'), giroEt = w.querySelector('.imp-giro'), esito = w.querySelector('.imp-esito'), punteggiEl = w.querySelector('.imp-punteggi');
		var objEl = w.querySelector('.imp-obj'), tuaEl = w.querySelector('.imp-tua');
		var via = el('button', 'primario', '▶ ' + tt('Inizia')), stop = el('button', '', '⏹ ' + tt('Ferma')); via.type = stop.type = 'button'; stop.hidden = true;
		var piede = box.appendChild(el('div', 'imp-centro')); piede.appendChild(stop); piede.appendChild(via);
		var insieme = !!DATI.cuffie, punteggi = [], G = null, attivo = false;
		/* disegno a riposo: le note del primo giro */
		var lo0 = seq[0] + mn - 3, hi0 = seq[0] + mx + 3;
		function scala(t) { var lo = t + mn - 3, hi = t + mx + 3; if (hi - lo < 12) { var c = (lo + hi) / 2; lo = c - 6; hi = c + 6; } return [lo, hi]; }
		function disegna(t, x, fase, traccia) {
			var c = prepara(cv), r = scala(t), Y = righe(c, r[0], r[1], 44), cx = c.cx, sx = 50, larg = c.w - sx - 16;
			var X = function (b) { return sx + b / E.L * larg; }, rh = (c.h - 20) / (r[1] - r[0]), hN = clamp(rh * 0.8, 10, 26);
			E.ev.forEach(function (e) {
				if (e.pausa) { if (e.respiro) { cx.font = '20px system-ui'; cx.textAlign = 'center'; cx.fillText('💨', X(e.inizio), 24); } return; }
				var att = x != null && x >= e.inizio && x < e.inizio + e.d;
				var col = fase === 'canta' ? (att ? 'rgba(52,211,153,.55)' : 'rgba(167,139,250,.32)') : (att ? 'rgba(253,224,71,.6)' : 'rgba(167,139,250,.32)');
				var bordo = att ? '#fff' : 'rgba(196,181,253,.7)';
				if (e.a != null) {
					cx.lineCap = 'round'; cx.lineWidth = hN; cx.strokeStyle = col; cx.beginPath(); cx.moveTo(X(e.inizio) + hN / 2, Y(t + e.s)); cx.lineTo(X(e.inizio + e.d) - hN / 2, Y(t + e.a)); cx.stroke();
				} else {
					rrect(cx, X(e.inizio) + 1.5, Y(t + e.s) - hN / 2, Math.max(6, X(e.inizio + e.d) - X(e.inizio) - 3), hN, hN / 2);
					cx.fillStyle = col; cx.fill(); cx.lineWidth = 1.5; cx.strokeStyle = bordo; cx.stroke();
				}
				if (e.t) { cx.fillStyle = att ? '#fff' : 'rgba(236,232,255,.8)'; cx.font = (att ? 'bold ' : '') + '13px system-ui'; cx.textAlign = 'center'; cx.fillText(e.t, X(e.inizio + e.d / 2), Math.min(Y(t + e.s), e.a != null ? Y(t + e.a) : 1e9) - hN / 2 - 6); }
			});
			if (traccia) {
				cx.lineWidth = 4; cx.lineCap = 'round';
				for (var i = 1; i < traccia.length; i++) {
					var a = traccia[i - 1], b = traccia[i];
					if (a.y == null || b.y == null || b.x - a.x > 0.6) continue;
					cx.strokeStyle = b.ok ? '#34d399' : '#fb923c'; cx.beginPath(); cx.moveTo(X(a.x), Y(a.y)); cx.lineTo(X(b.x), Y(b.y)); cx.stroke();
				}
			}
			if (x != null && x >= 0) {
				cx.strokeStyle = fase === 'canta' ? 'rgba(52,211,153,.9)' : 'rgba(253,224,71,.85)'; cx.lineWidth = 2;
				cx.beginPath(); cx.moveTo(X(x), 8); cx.lineTo(X(x), c.h - 8); cx.stroke();
				if (fase === 'canta' && cantando()) { var d = VOCE.midi - (G && G.target != null ? G.target : t); d -= 12 * Math.round(d / 12); var yy = (G && G.target != null ? G.target : t) + d; cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(X(x), Y(clamp(yy, r[0], r[1])), 7, 0, 7); cx.fill(); }
			}
		}
		disegna(seq[0], null, '', null);
		function target(t, x) {
			for (var i = 0; i < E.ev.length; i++) {
				var e = E.ev[i]; if (e.pausa || x < e.inizio || x >= e.inizio + e.d) continue;
				/* un attimo di tolleranza all'attacco di ogni nota */
				if ((x - e.inizio) * battito < 110) return { salta: true };
				return { m: t + (e.a != null ? e.s + (e.a - e.s) * (x - e.inizio) / e.d : e.s) };
			}
			return null;
		}
		function giro(k) {
			if (k >= seq.length) return finito();
			var t = seq[k], a = audio(), ora = performance.now(), avvio = 0.15;
			var tA = a.currentTime + avvio, tP = ora + avvio * 1000;
			giroEt.textContent = seq.length > 1 ? T('Giro') + ' ' + (k + 1) + ' / ' + seq.length : '';
			var b = function (n) { return n * battito / 1000; };
			/* accordo della tonalità */
			accordo(t, tA, b(1));
			var inizioAscolto = 1, inizioCanto, fine;
			function suonaNote(da) { E.ev.forEach(function (e) { if (e.pausa) return; if (e.a != null) scivola(t + e.s, t + e.a, tA + b(da + e.inizio), b(e.d)); else piano(t + e.s, tA + b(da + e.inizio), b(e.d) * 0.95, 0.55); }); }
			if (insieme) { inizioCanto = 3; clic(tA + b(1), true); clic(tA + b(2), false); suonaNote(inizioCanto); fine = inizioCanto + E.L; }
			else { suonaNote(inizioAscolto); inizioCanto = inizioAscolto + E.L + 2; clic(tA + b(inizioAscolto + E.L), true); clic(tA + b(inizioAscolto + E.L + 1), false); fine = inizioCanto + E.L; }
			G = { ok: 0, tot: 0, voc: 0, diffs: [], traccia: [], target: null };
			var chiuso = false, fermaGiro = null;
			fermaGiro = ogniFrame(function () {
				if (chiuso) return;
				var bt = (performance.now() - tP) / battito, fase, x;
				if (bt < 0) return;
				if (!insieme && bt >= inizioAscolto && bt < inizioAscolto + E.L) { fase = 'ascolta'; x = bt - inizioAscolto; faseEt.textContent = '👂 ' + T('Ascolta'); faseEt.className = 'imp-fase-et ascolta'; }
				else if (bt >= inizioCanto && bt < fine) { fase = 'canta'; x = bt - inizioCanto; faseEt.textContent = '🎤 ' + T('Ora tu!'); faseEt.className = 'imp-fase-et canta'; }
				else if (bt < inizioCanto) { fase = 'pronto'; x = null; faseEt.textContent = bt < 1 ? '🎹 ' + T('Ascolta l\'accordo') : '⏱ ' + T('Pronto…') + ' ' + Math.max(1, Math.ceil(inizioCanto - bt)); faseEt.className = 'imp-fase-et'; }
				else { chiuso = true; if (fermaGiro) fermaGiro(); return fineGiro(k); }
				var tg = x != null ? target(t, x) : null;
				G.target = tg && tg.m != null ? tg.m : G.target;
				window.__impT = fase === 'canta' && tg && tg.m != null ? tg.m : null;
				objEl.textContent = tg && tg.m != null ? nomeNota(tg.m) : (fase === 'canta' ? '·' : '—');
				var m = cantando() ? VOCE.midi : null;
				tuaEl.textContent = m != null ? nomeNota(m) : '—';
				if (fase === 'canta') {
					var punto = { x: x, y: null, ok: false };
					if (tg && tg.m != null) {
						G.tot++;
						if (m != null) {
							var d = m - tg.m; d -= 12 * Math.round(d / 12);
							G.voc++; G.diffs.push(d);
							punto.y = tg.m + d; punto.ok = Math.abs(d) <= tol; if (punto.ok) G.ok++;
						}
					} else if (m != null && G.target != null) { var d2 = m - G.target; d2 -= 12 * Math.round(d2 / 12); punto.y = G.target + d2; punto.ok = true; }
					G.traccia.push(punto);
				}
				disegna(t, x, fase, G.traccia);
			});
		}
		function fineGiro(k) {
			var sc = G.tot ? G.ok / G.tot : 0;
			punteggi.push(sc);
			var span = el('span', 'imp-pt ' + (sc >= 0.85 ? 'oro' : sc >= 0.65 ? 'ok' : sc >= 0.4 ? 'medio' : 'basso'), Math.round(sc * 100) + '%');
			punteggiEl.appendChild(span);
			esito.textContent = consiglio(sc, G, p);
			faseEt.textContent = (sc >= 0.65 ? '👍 ' : '🙂 ') + Math.round(sc * 100) + '%'; faseEt.className = 'imp-fase-et';
			dopo(1300, function () { if (attivo) giro(k + 1); });
		}
		function finito() {
			attivo = false; stop.hidden = true; via.hidden = false; via.textContent = '🔁 ' + T('Rifai');
			var media = punteggi.reduce(function (a, b) { return a + b; }, 0) / Math.max(1, punteggi.length);
			faseEt.textContent = stelline(stelleDa(media)) + '  ' + T('Precisione:') + ' ' + Math.round(media * 100) + '%';
			registraPrecisione(media);
			pronto(Math.max(RIS[IP] || 0, media));
		}
		via.onclick = function () {
			puliscitutto(); punteggi = []; punteggiEl.innerHTML = ''; esito.textContent = '';
			insieme = !!DATI.cuffie; attivo = true; via.hidden = true; stop.hidden = false;
			quandoEsci(function () { attivo = false; });
			giro(0);
		};
		stop.onclick = function () { puliscitutto(); attivo = false; stop.hidden = true; via.hidden = false; via.textContent = '▶ ' + T('Inizia'); faseEt.textContent = T('Premi Inizia quando sei pronto'); faseEt.className = 'imp-fase-et'; disegna(seq[0], null, '', null); };
		void lo0; void hi0;
	};
	function consiglio(sc, G, p) {
		var assente = G.tot ? 1 - G.voc / G.tot : 1;
		if (assente > 0.6) return T('Non ti ho sentito bene: canta un po\' più forte o avvicinati al microfono.');
		var media = G.diffs.length ? G.diffs.reduce(function (a, b) { return a + b; }, 0) / G.diffs.length : 0;
		var dev = G.diffs.length ? Math.sqrt(G.diffs.reduce(function (a, b) { return a + (b - media) * (b - media); }, 0) / G.diffs.length) : 0;
		if (sc >= 0.85) return T('Bravissimo! Note precise.');
		if (media < -0.35) return T('Eri un po\' calante (sotto la nota): pensa la nota più in alto e sostieni il fiato.');
		if (media > 0.35) return T('Eri un po\' crescente (sopra la nota): rilassa la gola e non spingere.');
		if (p.ferma && dev > 0.45) return T('La nota era giusta ma ballava: tieni il fiato costante, con la pancia.');
		if (assente > 0.3) return T('A volte la voce spariva: tieni il suono fino alla fine di ogni nota.');
		if (sc >= 0.65) return T('Molto bene! Continua così.');
		return T('Ascolta bene il pianoforte e "pensa" ogni nota prima di cantarla.');
	}

	PASSI.ritmo = function (p, box) {
		testa(p, box);
		var w = el('div', 'imp-ritmo');
		w.innerHTML = '<div class="imp-fase"><span class="imp-fase-et">' + tt('Premi Inizia quando sei pronto') + '</span><span class="imp-battito"></span></div><canvas class="imp-tela bassa"></canvas><p class="imp-esito imp-centro-t"></p>';
		box.appendChild(w);
		var cv = w.querySelector('canvas'), faseEt = w.querySelector('.imp-fase-et'), batt = w.querySelector('.imp-battito'), esito = w.querySelector('.imp-esito');
		var via = el('button', 'primario', '▶ ' + tt('Inizia')); via.type = 'button'; box.appendChild(el('div', 'imp-centro')).appendChild(via);
		var attese = [], pos = 0; p.schema.forEach(function (d) { attese.push({ b: pos, d: d }); pos += d; });
		var L = Math.ceil(pos), battito = 60000 / p.bpm, nota = Math.round((voce().basso + voce().alto) / 2);
		function disegna(x, fase, colpi) {
			var c = prepara(cv), cx = c.cx, sx = 20, larg = c.w - 40, X = function (b) { return sx + b / L * larg; };
			for (var i = 0; i <= L; i++) { cx.strokeStyle = 'rgba(255,255,255,' + (i % 4 ? 0.06 : 0.14) + ')'; cx.beginPath(); cx.moveTo(X(i), 10); cx.lineTo(X(i), c.h - 10); cx.stroke(); }
			attese.forEach(function (a) {
				var att = x != null && x >= a.b && x < a.b + a.d;
				rrect(cx, X(a.b) + 2, c.h / 2 - 16, Math.max(8, X(a.b + Math.min(a.d, 1) * 0.8) - X(a.b)), 32, 10);
				cx.fillStyle = a.esito === true ? 'rgba(52,211,153,.6)' : a.esito === false ? 'rgba(251,146,60,.45)' : att ? 'rgba(253,224,71,.6)' : 'rgba(167,139,250,.35)'; cx.fill();
				cx.fillStyle = '#fff'; cx.font = 'bold 13px system-ui'; cx.textAlign = 'left'; cx.fillText('ta', X(a.b) + 9, c.h / 2 + 5);
			});
			(colpi || []).forEach(function (b) { cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(X(b), c.h - 18, 5, 0, 7); cx.fill(); });
			if (x != null) { cx.strokeStyle = fase === 'canta' ? '#34d399' : '#fde047'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(X(x), 6); cx.lineTo(X(x), c.h - 6); cx.stroke(); }
		}
		disegna(null, '', null);
		via.onclick = function () {
			puliscitutto(); via.hidden = true; esito.textContent = '';
			attese.forEach(function (a) { delete a.esito; });
			var a = audio(), tA = a.currentTime + 0.15, tP = performance.now() + 150, b = function (n) { return n * battito / 1000; };
			var insieme = !!DATI.cuffie, iA = 4, iC = insieme ? 4 : iA + L + 4, fine = iC + L + 1;
			for (var i = 0; i < 4; i++) clic(tA + b(i), i === 0);
			if (!insieme) { for (i = 0; i < L; i++) clic(tA + b(iA + i), i % 4 === 0); attese.forEach(function (x) { piano(nota, tA + b(iA + x.b), b(x.d) * 0.6, 0.6); }); for (i = 0; i < 4; i++) clic(tA + b(iA + L + i), i === 0); }
			else { for (i = 0; i < L; i++) clic(tA + b(iC + i), i % 4 === 0); }
			var colpi = [], sotto = true, ultimoSotto = 0, rumore = 0, chiuso = false;
			ogniFrame(function () {
				if (chiuso) return;
				var ora = performance.now(), bt = (ora - tP) / battito, l = voceFresca() ? VOCE.liv : 0, fase, x = null;
				if (bt < 0) return;
				batt.classList.toggle('on', (bt % 1) < 0.15);
				if (bt < iA && !insieme) { fase = 'conta'; faseEt.textContent = '⏱ ' + (4 - Math.floor(bt)); rumore = Math.max(rumore, l); }
				else if (!insieme && bt < iA + L) { fase = 'ascolta'; x = bt - iA; faseEt.textContent = '👂 ' + T('Ascolta'); }
				else if (bt < iC) { fase = 'conta'; faseEt.textContent = '⏱ ' + T('Pronto…') + ' ' + Math.ceil(iC - bt); rumore = Math.max(rumore, l * 0.5); }
				else if (bt < fine) { fase = 'canta'; x = bt - iC; faseEt.textContent = '🎤 ' + T('Ora tu: "ta"!'); }
				else { chiuso = true; return valuta(colpi); }
				var thr = Math.max(0.006, soglia * 1.5, rumore * 2);
				if (fase === 'canta') {
					if (l < thr * 0.6) { if (!sotto) ultimoSotto = ora; sotto = true; }
					else if (l > thr && sotto && ora - ultimoSotto > 70) { sotto = false; colpi.push(x - 0.04); }
				}
				disegna(x, fase, colpi);
			});
		};
		function valuta(colpi) {
			var usati = {}, giusti = 0, finestra = 180 / battito;
			attese.forEach(function (a) {
				var mig = -1, md = 1e9;
				colpi.forEach(function (c, i) { var d = Math.abs(c - a.b); if (!usati[i] && d < md) { md = d; mig = i; } });
				a.esito = mig >= 0 && md <= finestra; if (a.esito) { usati[mig] = true; giusti++; }
			});
			var extra = colpi.length - giusti, sc = Math.max(0, (giusti - extra * 0.5) / attese.length);
			disegna(null, '', colpi);
			faseEt.textContent = stelline(stelleDa(sc)) + '  ' + giusti + ' / ' + attese.length;
			esito.textContent = sc >= 0.85 ? T('Perfettamente a tempo!') : colpi.length === 0 ? T('Non ti ho sentito: canta "ta" più forte, vicino al microfono.') : extra > 2 ? T('Troppi "ta": canta solo quando c\'è una nota.') : T('Quasi! Batti il piede a tempo e riprova.');
			via.hidden = false; via.textContent = '🔁 ' + T('Rifai');
			registraPrecisione(sc);
			pronto(Math.max(RIS[IP] || 0, sc));
		}
	};

	PASSI.dinamica = function (p, box) {
		testa(p, box);
		var w = el('div', 'imp-dinamica');
		w.innerHTML = '<div class="imp-fase"><span class="imp-fase-et">' + tt('Prima misuriamo il tuo "forte"') + '</span></div><canvas class="imp-tela bassa"></canvas><p class="imp-esito imp-centro-t"></p>';
		box.appendChild(w);
		var cv = w.querySelector('canvas'), faseEt = w.querySelector('.imp-fase-et'), esito = w.querySelector('.imp-esito');
		var via = el('button', 'primario', '▶ ' + tt('Inizia')); via.type = 'button'; box.appendChild(el('div', 'imp-centro')).appendChild(via);
		var nota = Math.round((voce().basso + voce().alto) / 2), L = p.battiti || 10, battito = 60000 / (p.bpm || 60);
		var obiettivo = function (x) { return 0.15 + 0.85 * Math.sin(Math.PI * clamp(x / L, 0, 1)); };
		function disegna(x, tr) {
			var c = prepara(cv), cx = c.cx, sx = 20, larg = c.w - 40, X = function (b) { return sx + b / L * larg; }, Y = function (v) { return c.h - 14 - v * (c.h - 28); };
			cx.fillStyle = 'rgba(167,139,250,.18)'; cx.beginPath(); cx.moveTo(X(0), Y(0));
			for (var i = 0; i <= 60; i++) { var b = i / 60 * L; cx.lineTo(X(b), Y(obiettivo(b) + 0.12)); }
			for (i = 60; i >= 0; i--) { b = i / 60 * L; cx.lineTo(X(b), Y(Math.max(0, obiettivo(b) - 0.12))); }
			cx.closePath(); cx.fill();
			cx.fillStyle = 'rgba(220,220,236,.5)'; cx.font = '12px system-ui'; cx.textAlign = 'left'; cx.fillText(T('piano'), X(0) + 4, Y(0.08)); cx.textAlign = 'center'; cx.fillText(T('forte'), X(L / 2), 14); cx.textAlign = 'right'; cx.fillText(T('piano'), X(L) - 4, Y(0.08));
			cx.lineWidth = 4; cx.lineCap = 'round';
			for (i = 1; i < (tr || []).length; i++) { var a = tr[i - 1], q = tr[i]; if (a.v == null || q.v == null) continue; cx.strokeStyle = q.ok ? '#34d399' : '#fb923c'; cx.beginPath(); cx.moveTo(X(a.x), Y(a.v)); cx.lineTo(X(q.x), Y(q.v)); cx.stroke(); }
			if (x != null) { cx.strokeStyle = '#fde047'; cx.lineWidth = 2; cx.beginPath(); cx.moveTo(X(x), 6); cx.lineTo(X(x), c.h - 6); cx.stroke(); }
		}
		disegna(null, null);
		via.onclick = function () {
			puliscitutto(); via.hidden = true; esito.textContent = '';
			var a = audio(); piano(nota, a.currentTime + 0.05, 1.2, 0.7);
			faseEt.textContent = '🔊 ' + T('Canta questa nota forte (senza urlare) per 2 secondi…');
			var vals = [], t0 = performance.now() + 1400, maxL = 0, fase = 'misura', tr = [], ok = 0, tot = 0, tC = 0;
			ogniFrame(function () {
				var ora = performance.now();
				if (fase === 'misura') {
					if (ora < t0) return;
					if (voceFresca() && VOCE.liv > soglia) vals.push(VOCE.liv);
					if (ora - t0 > 2600) {
						vals.sort(function (x, y) { return x - y; });
						maxL = vals.length > 10 ? vals[Math.floor(vals.length * 0.85)] : 0;
						if (maxL <= soglia * 1.5) { faseEt.textContent = T('Non ti ho sentito: riprova più vicino al microfono.'); via.hidden = false; via.textContent = '🔁 ' + T('Riprova'); puliscitutto(); return; }
						fase = 'pronto'; tC = ora + 2000; faseEt.textContent = '⏱ ' + T('Ora: parti piano, cresci fino a forte, poi torna piano.');
						piano(nota, audio().currentTime + 0.05, 1, 0.6);
					}
					return;
				}
				if (fase === 'pronto') { if (ora >= tC) fase = 'canta'; disegna(null, tr); return; }
				var x = (ora - tC) / battito;
				if (x >= L) {
					puliscitutto(); var sc = tot ? ok / tot : 0;
					faseEt.textContent = stelline(stelleDa(sc)) + '  ' + Math.round(sc * 100) + '%';
					esito.textContent = sc >= 0.75 ? T('Bellissima messa di voce!') : T('Prova a cambiare il volume più piano e in modo uniforme, senza scatti.');
					via.hidden = false; via.textContent = '🔁 ' + T('Rifai');
					registraPrecisione(sc); pronto(Math.max(RIS[IP] || 0, sc));
					return;
				}
				faseEt.textContent = '🎤 ' + (x < L / 2 ? T('Cresci…') : T('Torna piano…'));
				var v = voceFresca() && VOCE.liv > soglia * 0.8 ? clamp(Math.sqrt(VOCE.liv / maxL), 0, 1.2) : null, g = obiettivo(x);
				tot++; var bene = v != null && Math.abs(v - g) < 0.25; if (bene) ok++;
				tr.push({ x: x, v: v, ok: bene });
				disegna(x, tr);
			});
		};
	};

	PASSI.diploma = function (p, box) {
		var nome = (json('svNomi', [])[0] || '').trim() || T('Cantante');
		var stelle = TUTTE.reduce(function (a, l) { return a + (DATI.fatte[l.id] || 0); }, 0);
		box.appendChild(el('div', 'imp-diploma', '<div class="imp-dip-ico">🎓</div><small>' + tt('StarVoice · Impara a cantare') + '</small><h2>' + tt('Diploma di cantante principiante') + '</h2><p>' + tt('Consegnato a') + '</p><h3>' + esc(nome) + '</h3><p>' + tt('per aver completato tutto il percorso: respiro, intonazione, vocalizzi, scale, ritmo ed espressione.') + '</p><p class="imp-stelle grande">★ ' + stelle + '</p><small>' + esc(new Date().toLocaleDateString(window.SV_LOCALE || 'it-IT')) + '</small>'));
		pronto();
	};

	/* ---------------------------------------------------------------- avvio */
	$('cuffie').checked = !!DATI.cuffie;
	$('cuffie').onchange = function () { DATI.cuffie = this.checked; salvaDati(); };
	$('voceTest').onclick = function () { apriLezione(TUTTE.filter(function (l) { return l.id === 'test'; })[0]); };
	$('riscalda').onclick = function () { apriLezione(LZ.RISCALDAMENTO); };
	$('sbloccaTutto').onclick = function () { DATI.tutto = true; salvaDati(); disegnaPercorso(); };
	disegnaPercorso();
	var q = new URLSearchParams(location.search);
	if (q.get('riscaldamento')) apriLezione(LZ.RISCALDAMENTO);
	window.SVimpara = { apri: function (id) { var l = TUTTE.filter(function (x) { return x.id === id; })[0] || LZ.RISCALDAMENTO; apriLezione(l); } };
})();
