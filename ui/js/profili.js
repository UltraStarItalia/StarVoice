/* Profili: ogni persona della famiglia ha i suoi record, i progressi di «Impara a cantare»,
   i preferiti e le sue scelte di gioco. Le cose del PC (cartelle, microfoni, ritardo...) restano in comune.
   Funziona così: i dati del profilo in uso stanno nelle solite chiavi; quando cambi profilo li metto da parte
   (svPD_<id>) e carico quelli dell'altro. Così il resto del programma non deve cambiare. */
(function () {
	'use strict';
	if (window.SVprofili) return;
	var T = function (s) { return window.SV_T ? window.SV_T(s) : s; };
	var LS = window.localStorage;
	var UGUALI = ['svPreferiti', 'svRecenti', 'svPlaylist', 'svStat', 'svTrofei', 'svTrofeiChi', 'svDiff', 'svModo', 'svDurata', 'svPallina',
		'svWebcam', 'svLayout', 'svLuce', 'svVol', 'svVoceVol', 'svVoceTipo', 'svMusica', 'svMusicaVol', 'svSuoni', 'svDim', 'svOrd',
		'svPerPagina', 'svLibLingue', 'svAnteprima', 'svVideoOnline', 'svAudioYoutube', 'svContinua', 'svFormato', 'svEdVoce', 'svControlloGravita', 'svEco', 'svLibPg', 'svVoce'];
	var PREFISSI = ['svRec_', 'svImpara', 'svDiffG'];
	function personale(k) { return UGUALI.indexOf(k) >= 0 || PREFISSI.some(function (p) { return k.indexOf(p) === 0; }); }
	function json(k, d) { try { var v = JSON.parse(LS.getItem(k) || ''); return v === null || v === undefined ? d : v; } catch (e) { return d; } }
	function scrivi(k, v) { try { LS.setItem(k, v); return true; } catch (e) { return false; } }

	/* avatar già pronti: emoji su un cerchio colorato */
	var AVATAR = [
		['🎤', '#8b5cf6', '#ec4899'], ['🎸', '#f97316', '#ef4444'], ['🦄', '#f472b6', '#a78bfa'], ['🐱', '#f59e0b', '#fb7185'],
		['🐶', '#a16207', '#f59e0b'], ['🦊', '#ea580c', '#facc15'], ['🐼', '#334155', '#94a3b8'], ['🐸', '#16a34a', '#84cc16'],
		['🐯', '#f97316', '#fde047'], ['🦁', '#d97706', '#fbbf24'], ['🐵', '#92400e', '#d6a36a'], ['🐧', '#0ea5e9', '#1e293b'],
		['🦉', '#7c3aed', '#a16207'], ['🐙', '#db2777', '#f472b6'], ['🦋', '#2563eb', '#22d3ee'], ['🌟', '#eab308', '#f97316'],
		['🔥', '#dc2626', '#f59e0b'], ['🌈', '#06b6d4', '#a855f7'], ['🍕', '#f59e0b', '#dc2626'], ['🎧', '#4f46e5', '#06b6d4'],
		['👑', '#ca8a04', '#a855f7'], ['🚀', '#1d4ed8', '#9333ea'], ['⚽', '#15803d', '#4ade80'], ['🎮', '#7c3aed', '#2563eb']
	];

	function profili() {
		var l = json('svProfili', null);
		if (!l || !l.length) {
			/* prima volta: un profilo con i dati che ci sono già */
			var nome = (json('svNomi', [])[0] || '').trim() || 'Giocatore 1';
			l = [{ id: 'p1', nome: nome, avatar: { tipo: 'emoji', i: 0 }, pin: null }];
			scrivi('svProfili', JSON.stringify(l)); scrivi('svProfiloAttivo', 'p1');
		}
		return l;
	}
	function salvaProfili(l) { return scrivi('svProfili', JSON.stringify(l)); }
	function attivo() { var l = profili(), id = LS.getItem('svProfiloAttivo'); return l.filter(function (p) { return p.id === id; })[0] || l[0]; }

	function avatarHTML(p, cls) {
		var a = (p && p.avatar) || { tipo: 'emoji', i: 0 };
		if (a.tipo === 'foto' && a.dato) return '<span class="avatar ' + (cls || '') + '" style="background-image:url(' + a.dato + ')"></span>';
		var x = AVATAR[a.i % AVATAR.length] || AVATAR[0];
		return '<span class="avatar ' + (cls || '') + '" style="--a1:' + x[1] + ';--a2:' + x[2] + '"><i>' + x[0] + '</i></span>';
	}
	function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

	function hash(id, pin) {
		var dati = new TextEncoder().encode('starvoice:' + id + ':' + pin);
		if (!(window.crypto && crypto.subtle)) { var h = 0; for (var i = 0; i < dati.length; i++) h = (h * 31 + dati[i]) | 0; return Promise.resolve('x' + h); }
		return crypto.subtle.digest('SHA-256', dati).then(function (b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); });
	}

	/* mette da parte i dati del profilo in uso */
	function metti(id) {
		var o = {};
		for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k && personale(k)) o[k] = LS.getItem(k); }
		var testo = JSON.stringify(o);
		if (scrivi('svPD_' + id, testo)) return true;
		/* memoria piena: l'elenco delle canzoni è anche su file, lo tolgo da qui e riprovo */
		try { LS.removeItem('svLibreria'); } catch (e) {}
		return scrivi('svPD_' + id, testo);
	}
	function cambia(id) {
		var ora = attivo();
		if (ora && ora.id === id) { try { sessionStorage.setItem('svProfiloScelto', '1'); } catch (e) {} return; }
		var nuovo = profili().filter(function (p) { return p.id === id; })[0]; if (!nuovo) return;
		if (!metti(ora.id)) { alert(T('Non riesco a salvare i dati di questo profilo: la memoria del programma è piena. Il profilo non è stato cambiato.')); return; }
		var via = []; for (var i = 0; i < LS.length; i++) { var k = LS.key(i); if (k && personale(k)) via.push(k); }
		via.forEach(function (k) { LS.removeItem(k); });
		var d = json('svPD_' + id, {}); Object.keys(d).forEach(function (k) { scrivi(k, d[k]); });
		/* ora i suoi dati sono quelli in uso: la copia di riserva si rifà al prossimo cambio, così non occupa spazio due volte */
		LS.removeItem('svPD_' + id);
		scrivi('svProfiloAttivo', id);
		/* il primo cantante prende il nome del profilo */
		var n = json('svNomi', []); n[0] = nuovo.nome; scrivi('svNomi', JSON.stringify(n));
		try { sessionStorage.setItem('svProfiloScelto', '1'); } catch (e) {}
		location.reload();
	}

	/* ---------- finestra del PIN ---------- */
	function chiediPin(p, motivo) {
		return new Promise(function (ok) {
			if (!p.pin) return ok(true);
			var d = document.createElement('dialog'); d.className = 'finestra pin-finestra'; d.setAttribute('data-no-traduci', '');
			d.innerHTML = '<div class="pin-testa">' + avatarHTML(p, 'grande') + '<b>' + esc(p.nome) + '</b><small>' + esc(T(motivo || 'Scrivi il PIN di questo profilo')) + '</small></div>' +
				'<input class="pin-campo" type="password" inputmode="numeric" maxlength="4" autocomplete="off" aria-label="PIN">' +
				'<p class="pin-errore" aria-live="polite"></p>' +
				'<div class="pin-tasti">' + ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'].map(function (t) { return '<button type="button" data-t="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
				'<button type="button" class="pulsante pin-annulla">' + esc(T('Annulla')) + '</button>';
			document.body.appendChild(d);
			var campo = d.querySelector('.pin-campo'), err = d.querySelector('.pin-errore'), finito = false;
			function chiudi(v) { if (finito) return; finito = true; try { d.close(); } catch (e) {} d.remove(); ok(v); }
			function prova() {
				if (campo.value.length < 4) return;
				hash(p.id, campo.value).then(function (h) {
					if (h === p.pin) chiudi(true);
					else { err.textContent = T('PIN sbagliato'); campo.value = ''; d.querySelector('.pin-tasti').classList.add('scuoti'); setTimeout(function () { d.querySelector('.pin-tasti').classList.remove('scuoti'); }, 450); }
				});
			}
			d.querySelectorAll('.pin-tasti button').forEach(function (b) {
				b.onclick = function () {
					var t = b.getAttribute('data-t');
					if (t === '⌫') campo.value = campo.value.slice(0, -1);
					else if (t === '✓') prova();
					else if (campo.value.length < 4) { campo.value += t; if (campo.value.length === 4) prova(); }
					err.textContent = '';
				};
			});
			campo.addEventListener('input', function () { campo.value = campo.value.replace(/\D/g, '').slice(0, 4); err.textContent = ''; if (campo.value.length === 4) prova(); });
			campo.addEventListener('keydown', function (e) { if (e.key === 'Enter') prova(); });
			d.querySelector('.pin-annulla').onclick = function () { chiudi(false); };
			d.addEventListener('cancel', function (e) { e.preventDefault(); chiudi(false); });
			d.showModal(); campo.focus();
		});
	}
	function entra(p) { chiediPin(p, 'Scrivi il PIN per entrare').then(function (si) { if (si) cambia(p.id); }); }

	/* ---------- «Chi canta?» all'avvio, se i profili sono più di uno ---------- */
	function scegli(obbligatorio) {
		var l = profili();
		var d = document.createElement('div'); d.className = 'chi-canta'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', T('Chi canta?'));
		var att = attivo();
		d.innerHTML = '<div class="chi-box"><h2>' + esc(T('Chi canta?')) + '</h2><p>' + esc(T('Scegli il tuo profilo: record e progressi sono tuoi.')) + '</p><div class="chi-lista">' +
			l.map(function (p) {
				return '<button type="button" class="chi-prof' + (p.id === att.id ? ' attivo' : '') + '" data-id="' + p.id + '">' + avatarHTML(p, 'grande') + '<b data-no-traduci>' + esc(p.nome) + '</b>' + (p.pin ? '<small>🔒 PIN</small>' : '<small>&nbsp;</small>') + '</button>';
			}).join('') + '<a class="chi-prof chi-nuovo" href="profili.html?nuovo=1"><span class="avatar grande nuovo"><i>＋</i></span><b>' + esc(T('Nuovo profilo')) + '</b><small>&nbsp;</small></a></div>' +
			(obbligatorio ? '' : '<button type="button" class="pulsante chi-chiudi">' + esc(T('Chiudi')) + '</button>') + '</div>';
		document.body.appendChild(d);
		function via() { d.remove(); document.removeEventListener('keydown', tasti, true); }
		d.querySelectorAll('button.chi-prof').forEach(function (b) {
			b.onclick = function () { var p = l.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0]; if (p.id === att.id) { try { sessionStorage.setItem('svProfiloScelto', '1'); } catch (e) {} via(); return; } entra(p); };
		});
		var c = d.querySelector('.chi-chiudi'); if (c) c.onclick = via;
		function tasti(e) {
			if (document.querySelector('dialog[open]')) return;
			var bs = Array.prototype.slice.call(d.querySelectorAll('.chi-prof')), i = bs.indexOf(document.activeElement);
			if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { bs[Math.min(bs.length - 1, i + 1)].focus(); e.preventDefault(); e.stopPropagation(); }
			else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { bs[Math.max(0, i - 1)].focus(); e.preventDefault(); e.stopPropagation(); }
			else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!obbligatorio) via(); else { try { sessionStorage.setItem('svProfiloScelto', '1'); } catch (x) {} via(); } }
		}
		document.addEventListener('keydown', tasti, true);
		var a = d.querySelector('.chi-prof.attivo') || d.querySelector('.chi-prof'); if (a) a.focus();
	}

	/* ---------- avatar in alto a destra: si cambia profilo da ogni pagina ---------- */
	function metteAvatar() {
		if (/canto\.html|party\.html/.test(location.pathname)) return;
		var dove = document.querySelector('.marchio') || document.querySelector('.testata');
		if (!dove || dove.querySelector('.profilo-btn')) return;
		var p = attivo(), b = document.createElement('button');
		b.type = 'button'; b.title = T('Profilo: cambia o gestisci i profili');
		if (dove.classList.contains('testata')) {
			/* nelle pagine: come gli altri pulsanti in alto (icona sopra, scritta sotto) */
			b.className = 'profilo-btn puls-testata';
			b.innerHTML = '<span class="ico">' + avatarHTML(p, 'piccolo') + '</span><span class="lbl" data-no-traduci>' + esc(p.nome) + '</span>';
		} else {
			b.className = 'profilo-btn';
			b.innerHTML = avatarHTML(p) + '<span data-no-traduci>' + esc(p.nome) + '</span>';
		}
		var esci = dove.querySelector('#esci'); if (esci) dove.insertBefore(b, esci); else dove.appendChild(b);
		b.onclick = function () {
			var l = profili();
			var m = document.querySelector('.profilo-menu'); if (m) { m.remove(); return; }
			m = document.createElement('div'); m.className = 'profilo-menu';
			m.innerHTML = (l.length > 1 ? l.map(function (x) { return '<button type="button" data-id="' + x.id + '"' + (x.id === p.id ? ' class="attivo"' : '') + '>' + avatarHTML(x, 'piccolo') + '<span data-no-traduci>' + esc(x.nome) + '</span>' + (x.pin ? ' 🔒' : '') + '</button>'; }).join('') : '') +
				'<a href="voce.html">🎤 ' + esc(T('La tua voce')) + '</a>' +
				'<a href="profili.html">⚙️ ' + esc(T('Gestisci i profili')) + '</a>';
			document.body.appendChild(m);
			var r = b.getBoundingClientRect(); m.style.top = (r.bottom + 8) + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
			m.querySelectorAll('button').forEach(function (x) { x.onclick = function () { m.remove(); var q = l.filter(function (y) { return y.id === x.getAttribute('data-id'); })[0]; if (q.id !== p.id) entra(q); }; });
			setTimeout(function () { document.addEventListener('click', function fuori(e) { if (!m.contains(e.target) && e.target !== b) { m.remove(); document.removeEventListener('click', fuori); } }); }, 0);
		};
	}

	/* ---------- la voce del profilo: estensione e canzoni adatte (usato da canto, libreria e pagina «La tua voce») ---------- */
	var SVvoce = {
		leggi: function () { var v = json('svVoce', null); if (!v || typeof v !== 'object') v = {}; v.h = v.h || {}; v.s = v.s || []; return v; },
		scrivi: function (v) { v.s = v.s.slice(-300); return scrivi('svVoce', JSON.stringify(v)); },
		/* la nota sotto cui sta la quota q del tempo cantato */
		quota: function (h, q) {
			var k = Object.keys(h).map(Number).sort(function (a, b) { return a - b; }), tot = 0, c = 0;
			k.forEach(function (n) { tot += h[n]; }); if (!tot) return null;
			for (var i = 0; i < k.length; i++) { c += h[k[i]]; if (c >= tot * q) return k[i]; }
			return k[k.length - 1];
		},
		secondi: function (h) { var t = 0; Object.keys(h).forEach(function (n) { t += h[n]; }); return t; },
		/* comoda = dove canti di più (dal 20% all'80% del tempo); piena = fin dove arrivi (dal 3% al 97%), allargata con il test di Impara */
		estensione: function () {
			var v = SVvoce.leggi(), sec = SVvoce.secondi(v.h), imp = json('svImpara', {}), test = imp && imp.voce && !imp.voce.stimata ? imp.voce : null, e = null;
			if (sec >= 60) e = { cLo: SVvoce.quota(v.h, 0.2), cHi: SVvoce.quota(v.h, 0.8), fLo: SVvoce.quota(v.h, 0.03), fHi: SVvoce.quota(v.h, 0.97), sec: sec, daCanzoni: true };
			if (test) {
				if (!e) e = { cLo: test.basso + 2, cHi: test.alto - 2, fLo: test.basso, fHi: test.alto, sec: sec, daCanzoni: false };
				else { e.fLo = Math.min(e.fLo, test.basso); e.fHi = Math.max(e.fHi, test.alto); }
				e.test = { basso: test.basso, alto: test.alto };
			}
			if (e && e.cHi < e.cLo) { var c = Math.round((e.cLo + e.cHi) / 2); e.cLo = e.cHi = c; }
			return e;
		},
		/* quanto una canzone sta nella voce: 0 = perfetta. L'ottava si può cambiare (gli uomini cantano le canzoni delle donne un'ottava sotto) */
		adatta: function (c, e) {
			if (!e || c.basso == null || c.alto == null) return null;
			var meglio = null;
			[-24, -12, 0, 12, 24].forEach(function (k) {
				var lo = c.basso + k, hi = c.alto + k;
				var fuori = Math.max(0, e.fLo - lo) + Math.max(0, hi - e.fHi), scomodo = Math.max(0, e.cLo - lo) + Math.max(0, hi - e.cHi);
				var punti = fuori * 3 + scomodo * 0.5 + Math.abs((lo + hi) / 2 - (e.cLo + e.cHi) / 2) * 0.1;
				if (!meglio || punti < meglio.punti) meglio = { punti: punti, fuori: fuori, k: k };
			});
			return meglio;
		}
	};
	window.SVvoce = SVvoce;

	window.SVprofili = { profili: profili, salva: salvaProfili, attivo: attivo, cambia: cambia, entra: entra, scegli: scegli, avatarHTML: avatarHTML, AVATAR: AVATAR, hash: hash, chiediPin: chiediPin, metti: metti, personale: personale };

	function avvio() {
		profili();
		metteAvatar();
		var inizio = /index\.html$|\/$/.test(location.pathname) && !/impostazioni=1/.test(location.search);
		var scelto = false; try { scelto = sessionStorage.getItem('svProfiloScelto') === '1'; } catch (e) {}
		if (inizio && !scelto && profili().length > 1) scegli(true);
	}
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvio); else avvio();
})();
