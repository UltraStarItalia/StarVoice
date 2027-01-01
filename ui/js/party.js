/* StarVoice - Party: sfida a turni, squadre, eliminazione */
(function () {
	'use strict';
	var T = window.__TAURI__, file = T.core.convertFileSrc;
	var $ = function (id) { return document.getElementById(id); };
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	var json = function (k, d) { try { return JSON.parse(leggi(k, '')) || d; } catch (e) { return d; } };
	var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
	var bip = function (t) { if (window.SV) window.SV.bip(t); };
	var num = function (n) { return Number(n).toLocaleString((window.SV_LOCALE || 'it-IT')); };
	var SQUADRE = [{ nome: 'Squadra Blu', col: '#60a5fa' }, { nome: 'Squadra Rosa', col: '#f472b6' }, { nome: 'Squadra Verde', col: '#4ade80' }, { nome: 'Squadra Oro', col: '#fbbf24' }];
	var numSq = Math.max(2, Math.min(4, parseInt(leggi('svPartyNumSq', '2'), 10) || 2));
	function nSq() { return P && P.numSq ? P.numSq : numSq; }
	var LINGUE = { it: /ital/i, en: /engl|ingl/i, es: /span|espa|spagn/i, fr: /fren|fran/i, de: /germ|deut|tedes/i };

	var P = json('svParty', null), LIB = json('svLibreria', []);
	if (!LIB.length && window.SV) window.SV.leggiLibreria().then(function (l) { LIB = l || []; });
	function salva() { scrivi('svParty', JSON.stringify(P)); }
	function mostraSolo(id) { ['prepara', 'gioco', 'fine'].forEach(function (s) { $(s).hidden = s !== id; }); $('nuovo').hidden = id === 'prepara'; }

	/* ================= preparazione ================= */
	var modo = leggi('svPartyModo', 'sfida');
	var nomi = json('svPartyNomi', null);
	if (!nomi) { nomi = json('svNomi', []).filter(function (n) { return n && n.trim(); }); while (nomi.length < 3) nomi.push(''); }
	var squadraDi = json('svPartySquadre', []);
	function segnaModo() {
		Array.prototype.forEach.call($('modi').children, function (b) { b.classList.toggle('attivo', b.getAttribute('data-m') === modo); });
		$('rigaGiri').hidden = modo === 'eliminazione';
		$('avvisoSquadre').hidden = modo !== 'squadre';
		$('rigaSquadre').hidden = modo !== 'squadre';
		Array.prototype.forEach.call($('numSquadre').children, function (b) { b.classList.toggle('attivo', +b.getAttribute('data-n') === numSq); });
		disegnaGiocatori();
	}
	function squadraDel(i) { return squadraDi[i] !== undefined && squadraDi[i] < numSq ? squadraDi[i] : i % numSq; }
	function rigaCantante(n, i, num, colonne) {
		var sq = squadraDel(i), sposta = '';
		if (colonne) {
			sposta = (sq > 0 ? '<button class="sposta" data-sposta="' + i + '" data-dir="-1" title="Sposta nella squadra a sinistra">◀</button>' : '') +
				(sq < numSq - 1 ? '<button class="sposta" data-sposta="' + i + '" data-dir="1" title="Sposta nella squadra a destra">▶</button>' : '');
		}
		return '<div class="g-party">' + (colonne ? '' : '<span class="num">' + num + '</span>') + '<input value="' + esc(n) + '" placeholder="Nome" maxlength="18" data-i="' + i + '">' +
			sposta + (nomi.length > 2 ? '<button class="togli" data-via="' + i + '" title="Togli">✕</button>' : '') + '</div>';
	}
	function disegnaGiocatori() {
		var g = $('giocatori');
		if (modo === 'squadre') {
			/* una colonna per squadra: Blu nella prima, Rosa nella seconda e così via */
			g.className = 'giocatori-party squadre-col';
			g.style.setProperty('--n', numSq);
			var h = '';
			for (var q = 0; q < numSq; q++) {
				var membri = nomi.map(function (n, i) { return i; }).filter(function (i) { return squadraDel(i) === q; });
				h += '<div class="col-squadra" style="--c:' + SQUADRE[q].col + '"><h3>' + SQUADRE[q].nome + ' <small>' + membri.length + '</small></h3>' +
					membri.map(function (i, k) { return rigaCantante(nomi[i], i, k + 1, true); }).join('') +
					'<button class="agg-squadra" data-agg="' + q + '"' + (nomi.length >= 8 ? ' disabled' : '') + ' title="Aggiungi un cantante a questa squadra">＋ Aggiungi</button></div>';
			}
			g.innerHTML = h;
			$('aggiungi').hidden = true;
		} else {
			g.className = 'giocatori-party';
			g.innerHTML = nomi.map(function (n, i) { return rigaCantante(n, i, i + 1, false); }).join('');
			$('aggiungi').hidden = false;
		}
		$('aggiungi').disabled = nomi.length >= 8;
	}
	$('giocatori').addEventListener('input', function (e) { var i = e.target.getAttribute('data-i'); if (i !== null) { nomi[i] = e.target.value; scrivi('svPartyNomi', JSON.stringify(nomi)); } });
	function salvaSquadre() { squadraDi = nomi.map(function (n, i) { return squadraDel(i); }); scrivi('svPartySquadre', JSON.stringify(squadraDi)); scrivi('svPartyNomi', JSON.stringify(nomi)); }
	$('giocatori').addEventListener('click', function (e) {
		var v = e.target.closest('[data-via]'), s = e.target.closest('[data-sposta]'), a = e.target.closest('[data-agg]');
		if (v) { var i = +v.getAttribute('data-via'); salvaSquadre(); nomi.splice(i, 1); squadraDi.splice(i, 1); salvaSquadre(); disegnaGiocatori(); }
		if (s) { var k = +s.getAttribute('data-sposta'); salvaSquadre(); squadraDi[k] = Math.max(0, Math.min(numSq - 1, squadraDel(k) + (+s.getAttribute('data-dir')))); salvaSquadre(); disegnaGiocatori(); bip('scegli'); }
		if (a && nomi.length < 8) {
			var q = +a.getAttribute('data-agg'); salvaSquadre(); nomi.push(''); squadraDi.push(q); salvaSquadre(); disegnaGiocatori();
			var ins = $('giocatori').querySelector('input[data-i="' + (nomi.length - 1) + '"]'); if (ins) ins.focus();
		}
	});
	$('aggiungi').onclick = function () { if (nomi.length < 8) { nomi.push(''); disegnaGiocatori(); var ins = $('giocatori').querySelectorAll('input'); ins[ins.length - 1].focus(); } };
	Array.prototype.forEach.call($('modi').children, function (b) { b.onclick = function () { modo = b.getAttribute('data-m'); scrivi('svPartyModo', modo); segnaModo(); }; });
	$('giri').value = leggi('svPartyGiri', '2');  $('corta').value = leggi('svPartyCorta', '1'); $('diff').value = leggi('svDiff', '2');

	/* ================= canzoni a caso ================= */
	function pesca(escludi) {
		var lib = LIB.filter(function (c) { return c.audio && !c.duetto; });
		var scelte = P && P.lingua ? [].concat(P.lingua).filter(function (k) { return LINGUE[k]; }) : [];
		var l = scelte.length ? lib.filter(function (c) { return scelte.some(function (k) { return LINGUE[k].test(c.lingua || ''); }); }) : lib;
		if (!l.length) l = lib;
		var libere = l.filter(function (c) { return (P.usate || []).indexOf(c.percorso) < 0 && c.percorso !== escludi; });
		if (!libere.length) { P.usate = []; libere = l; }
		var c = libere[Math.floor(Math.random() * libere.length)];
		if (!c) return null;
		P.usate = (P.usate || []).concat([c.percorso]);
		return { p: c.percorso, titolo: c.titolo, artista: c.artista, cop: c.copertina || '' };
	}

	/* lingue delle canzoni: se ne possono scegliere più di una (nessuna = tutte) */
	var lingueScelte = leggi('svPartyLingua', '').split(',').filter(function (k) { return LINGUE[k]; });
	function segnaLingue() {
		Array.prototype.forEach.call($('lingueParty').querySelectorAll('button'), function (b) {
			var k = b.getAttribute('data-l');
			var on = k ? lingueScelte.indexOf(k) >= 0 : !lingueScelte.length;
			b.classList.toggle('attivo', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
		});
	}
	Array.prototype.forEach.call($('lingueParty').querySelectorAll('button'), function (b) {
		var k = b.getAttribute('data-l');
		if (k && window.SVbandiera) { var sp = b.querySelector('.tb-band'); if (sp) sp.innerHTML = SVbandiera(k === 'en' ? 'gb' : k); }
		b.onclick = function () {
			if (!k) lingueScelte = [];
			else if (lingueScelte.indexOf(k) >= 0) lingueScelte = lingueScelte.filter(function (x) { return x !== k; });
			else lingueScelte.push(k);
			scrivi('svPartyLingua', lingueScelte.join(',')); segnaLingue(); bip('scegli');
		};
	});
	segnaLingue();

	/* ================= turni ================= */
	function vivi() { return P.giocatori.map(function (g, i) { return i; }).filter(function (i) { return !P.giocatori[i].fuori; }); }
	function preparaGiro() {
		P.coda = [];
		if (P.modo === 'sfida') {
			vivi().forEach(function (i) { P.coda.push({ chi: [i], canzone: null }); });
		} else if (P.modo === 'squadre') {
			/* a ogni turno canta un cantante per squadra, tutti insieme sulla stessa canzone */
			var gruppi = [];
			for (var q = 0; q < nSq(); q++) gruppi.push(P.giocatori.map(function (g, i) { return i; }).filter(function (i) { return P.giocatori[i].squadra === q; }));
			var n = Math.max.apply(null, gruppi.map(function (g) { return g.length; }));
			for (var k = 0; k < n; k++) P.coda.push({ chi: gruppi.map(function (g) { return g[(k + P.giro) % g.length]; }), canzone: null, stessa: false });
		} else {
			var canz = pesca();
			vivi().forEach(function (i) { P.coda.push({ chi: [i], canzone: canz }); });
			P.giocatori.forEach(function (g) { g.giroPunti = null; });
		}
	}
	function prossimoTurno() {
		if (!P.coda.length) {
			/* fine del giro */
			if (P.modo === 'eliminazione') {
				var v = vivi();
				if (v.length > 1) {
					var minimo = Math.min.apply(null, v.map(function (i) { return P.giocatori[i].giroPunti || 0; }));
					var ultimi = v.filter(function (i) { return (P.giocatori[i].giroPunti || 0) === minimo; });
					var esce = ultimi.sort(function (x, y) { return P.giocatori[x].punti - P.giocatori[y].punti; })[0];
					P.giocatori[esce].fuori = true; P.giocatori[esce].uscitoAl = P.giro + 1;
					P.ultimo = '🔥 Esce ' + P.giocatori[esce].nome + ' (' + num(minimo) + ' punti in questo giro)';
				}
				if (vivi().length <= 1) return finePartita();
			} else if (P.giro + 1 >= P.giri) return finePartita();
			P.giro++; preparaGiro();
		}
		P.turno = P.coda.shift();
		if (!P.turno.canzone) P.turno.canzone = pesca();
		salva(); mostraTurno();
	}
	function mostraTurno() {
		mostraSolo('gioco');
		var t = P.turno, c = t.canzone;
		$('giro').textContent = P.modo === 'eliminazione' ? 'Giro ' + (P.giro + 1) + ' · in gara ' + vivi().length : 'Giro ' + (P.giro + 1) + ' di ' + P.giri;
		$('chi').innerHTML = t.chi.map(function (i) {
			var g = P.giocatori[i];
			return '<span style="--c:' + (P.modo === 'squadre' ? SQUADRE[g.squadra].col : '#f9a8d4') + '">' + esc(g.nome) + '</span>';
		}).join('<i> contro </i>');
		if (!c) { $('tit').textContent = 'Nessuna canzone nella libreria'; $('art').textContent = 'Aggiungi una cartella delle canzoni dal menu'; $('canta').removeAttribute('href'); }
		else {
			$('tit').textContent = c.titolo; $('art').textContent = c.artista;
			$('cop').src = c.cop ? file(c.cop) : ''; $('cop').hidden = !c.cop;
			$('canta').href = 'canto.html?p=' + encodeURIComponent(c.p) + '&party=1';
		}
		$('cambia').hidden = P.modo === 'eliminazione';
		$('ultimo').textContent = P.ultimo || '';
		disegnaClassifica();
	}
	function disegnaClassifica() {
		var righe;
		if (P.modo === 'squadre') {
			righe = SQUADRE.slice(0, nSq()).map(function (s, k) { return { nome: s.nome, punti: P.squadre[k], col: s.col, sotto: P.giocatori.filter(function (g) { return g.squadra === k; }).map(function (g) { return g.nome; }).join(', ') }; });
		} else righe = P.giocatori.map(function (g) { return { nome: g.nome, punti: g.punti, fuori: g.fuori, col: '#f9a8d4' }; });
		righe.sort(function (a, b) { return (a.fuori ? 1 : 0) - (b.fuori ? 1 : 0) || b.punti - a.punti; });
		$('classifica').innerHTML = righe.map(function (r) { return '<li class="' + (r.fuori ? 'fuori' : '') + '" style="--c:' + r.col + '"><b>' + esc(r.nome) + '</b><span>' + num(r.punti) + '</span>' + (r.sotto ? '<small>' + esc(r.sotto) + '</small>' : '') + (r.fuori ? '<small>eliminato</small>' : '') + '</li>'; }).join('');
	}
	$('cambia').onclick = function () { P.turno.canzone = pesca(P.turno.canzone && P.turno.canzone.p); salva(); mostraTurno(); bip('scegli'); };
	$('salta').onclick = function () { P.esito = { punti: P.turno.chi.map(function () { return 0; }), saltato: true }; registraEsito(); };

	/* il canto torna qui con i punti */
	function registraEsito() {
		var e = P.esito; P.esito = null;
		if (!e || !P.turno) return;
		var t = P.turno, parti = [];
		t.chi.forEach(function (i, k) {
			var pt = Math.round(e.punti[k] || 0), g = P.giocatori[i];
			g.punti += pt;
			if (P.modo === 'squadre') P.squadre[g.squadra] += pt;
			if (P.modo === 'eliminazione') g.giroPunti = pt;
			parti.push(g.nome + ' +' + num(pt));
		});
		P.ultimo = e.saltato ? '⏭ Turno saltato' : '🎤 ' + parti.join(' · ');
		P.turno = null;
		salva();
		prossimoTurno();
	}

	/* ================= fine ================= */
	function finePartita() {
		P.finito = true; P.turno = null; salva();
		mostraSolo('fine');
		var classifica;
		if (P.modo === 'squadre') {
			classifica = SQUADRE.slice(0, nSq()).map(function (s, k) { return { nome: s.nome, punti: P.squadre[k], membri: P.giocatori.filter(function (g) { return g.squadra === k; }) }; }).sort(function (a, b) { return b.punti - a.punti; });
		} else {
			classifica = P.giocatori.map(function (g) { return { nome: g.nome, punti: g.punti, uscito: g.uscitoAl || 99, membri: [g] }; });
			classifica.sort(function (a, b) { return P.modo === 'eliminazione' ? (b.uscito - a.uscito || b.punti - a.punti) : b.punti - a.punti; });
		}
		var med = ['🥇', '🥈', '🥉'], ordine = [1, 0, 2];
		$('podio').innerHTML = ordine.filter(function (k) { return classifica[k]; }).map(function (k) {
			return '<div class="gradino g' + (k + 1) + '"><span class="med">' + med[k] + '</span><b>' + esc(classifica[k].nome) + '</b><small>' + num(classifica[k].punti) + ' punti</small><i></i></div>';
		}).join('');
		$('vince').textContent = '🎉 Vince ' + classifica[0].nome + '!';
		$('finale').innerHTML = classifica.map(function (r) { return '<li><b>' + esc(r.nome) + '</b> <span>' + num(r.punti) + '</span></li>'; }).join('');
		if (window.SVtrofei) classifica[0].membri.forEach(function (g) { window.SVtrofei.assegna(g.nome, 'party'); });
		coriandoli(); bip('scegli');
	}
	$('rigioca').onclick = function () { if (P && P.numSq) numSq = P.numSq; avvia(P.modo, P.giocatori.map(function (g) { return g.nome; }), P.giocatori.map(function (g) { return g.squadra; })); };
	$('nuovo').onclick = function () {
		if (!this.dataset.conferma) { this.dataset.conferma = '1'; this.textContent = 'Confermi? Il Party in corso si perde'; return; }
		this.dataset.conferma = ''; this.textContent = '✨ Nuovo Party';
		P = null; scrivi('svParty', 'null'); mostraSolo('prepara'); segnaModo();
	};

	/* ================= avvio ================= */
	/* l'errore si deve vedere: riquadro rosso accanto al pulsante, il pulsante trema e la pagina ci arriva */
	function erroreParty(msg) {
		var e = $('errore');
		e.textContent = '⚠️ ' + msg; /* la traduzione la fa traduci.js */
		bip('indietro');
		var v = $('via'); v.classList.remove('scuoti'); void v.offsetWidth; v.classList.add('scuoti');
		e.scrollIntoView({ behavior: 'smooth', block: 'center' });
	}
	function avvia(m, elenco, squadre) {
		var lib = LIB;
		if (!lib.length) { erroreParty('La libreria è vuota: scegli prima una cartella delle canzoni.'); return; }
		/* nelle squadre basta un cantante per squadra */
		var minimo = m === 'squadre' ? Math.max(2, numSq) : m === 'eliminazione' ? 3 : 2;
		/* nomi vuoti tolti insieme alla loro squadra, così le squadre restano giuste */
		var coppie = elenco.map(function (n, i) { return [n.trim(), squadre[i]]; }).filter(function (c) { return c[0]; });
		elenco = coppie.map(function (c) { return c[0]; }); squadre = coppie.map(function (c) { return c[1]; });
		if (elenco.length < minimo) { erroreParty('Per questo gioco servono almeno ' + minimo + ' cantanti con il nome.'); return; }
		var doppi = elenco.filter(function (n, i) { return elenco.indexOf(n) !== i; });
		if (doppi.length) { erroreParty('Due cantanti hanno lo stesso nome: ' + doppi[0]); return; }
		P = {
			modo: m, giri: parseInt($('giri').value, 10) || 2, giro: 0, lingua: lingueScelte.slice(), corta: $('corta').value === '1', diff: $('diff').value, usate: [],
			giocatori: elenco.map(function (n, i) { return { nome: n, punti: 0, squadra: squadre[i] !== undefined && squadre[i] < numSq ? squadre[i] : i % numSq, fuori: false }; }),
			squadre: [0, 0, 0, 0].slice(0, numSq), numSq: numSq, ultimo: ''
		};
		if (m === 'squadre') {
			for (var q = 0; q < numSq; q++) if (!P.giocatori.some(function (g) { return g.squadra === q; })) { P = null; erroreParty('Ogni squadra deve avere almeno un cantante.'); return; }
		}
		scrivi('svPartyGiri', $('giri').value); scrivi('svPartyLingua', lingueScelte.join(',')); scrivi('svPartyCorta', $('corta').value);
		$('errore').textContent = '';
		preparaGiro(); bip('scegli');
		P.turno = null; prossimoTurno();
	}
	$('via').onclick = function () { avvia(modo, nomi.slice(), nomi.map(function (n, i) { return squadraDi[i] !== undefined && squadraDi[i] < numSq ? squadraDi[i] : i % numSq; })); };
	Array.prototype.forEach.call($('numSquadre').children, function (b) {
		b.onclick = function () { numSq = +b.getAttribute('data-n'); scrivi('svPartyNumSq', String(numSq)); squadraDi = nomi.map(function (n, i) { return squadraDi[i] !== undefined && squadraDi[i] < numSq ? squadraDi[i] : i % numSq; }); scrivi('svPartySquadre', JSON.stringify(squadraDi)); while (nomi.length < numSq * 2 && nomi.length < 8) nomi.push(''); segnaModo(); bip('scegli'); };
	});

	/* coriandoli della vittoria */
	function coriandoli() {
		var cv = $('coriandoli'), cx = cv.getContext('2d'), W = cv.width = innerWidth, H = cv.height = innerHeight, pezzi = [], t0 = performance.now();
		var col = ['#fde68a', '#f472b6', '#8b5cf6', '#22d3ee', '#4ade80', '#fb923c'];
		for (var i = 0; i < 180; i++) pezzi.push({ x: Math.random() * W, y: -Math.random() * H, v: 2 + Math.random() * 4, a: Math.random() * 6, r: (Math.random() - .5) * .2, c: col[i % col.length], s: 5 + Math.random() * 7 });
		(function giro(t) {
			cx.clearRect(0, 0, W, H);
			pezzi.forEach(function (p) { p.y += p.v; p.x += Math.sin(p.y / 40) * 1.2; p.a += p.r; cx.save(); cx.translate(p.x, p.y); cx.rotate(p.a); cx.fillStyle = p.c; cx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); cx.restore(); });
			if (t - t0 < 7000) requestAnimationFrame(giro); else cx.clearRect(0, 0, W, H);
		})(t0);
	}

	document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) location.href = 'index.html'; });

	if (P && P.finito) { mostraSolo('prepara'); segnaModo(); }
	else if (P && P.esito) registraEsito();
	else if (P && P.turno) mostraTurno();
	else { mostraSolo('prepara'); segnaModo(); }
})();
