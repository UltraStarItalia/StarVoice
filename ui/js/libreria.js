/* StarVoice - libreria delle canzoni */
(function () {
	'use strict';
	var T = window.__TAURI__, invoke = T.core.invoke, file = T.core.convertFileSrc;
	var $ = function (id) { return document.getElementById(id); };
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	var json = function (k, d) { try { return JSON.parse(leggi(k, '')) || d; } catch (e) { return d; } };
	var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
	function avviso(t) { var el = $('toast'); el.textContent = t; el.hidden = false; setTimeout(function () { el.hidden = true; }, 7000); }

	var cartelle = json('svCartelle', []);
	var canzoni = json('svLibreria', []);
	var F = { raccolta: '', q: '', in: 'tutto', ord: leggi('svOrd', 'artista'), duo: false, vid: false, lingue: [], lettera: '', pg: 1, gen: '', ed: '', dec: '' };
	/* per cercare senza badare ad accenti e maiuscole: «perche» trova «Perché» */
	function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
	function decennio(c) { var y = parseInt(c.anno, 10); return y >= 1900 && y < 2100 ? String(Math.floor(y / 10) * 10) : ''; }
	function nomeDecennio(d) {
		var n = parseInt(d, 10), corto = n < 2000 ? String(n).slice(2) : String(n);
		switch (window.SV_LINGUA) {
			case 'en': return n + 's';
			case 'de': return n + 'er';
			case 'fr': return 'Années ' + corto;
			case 'es': return 'Años ' + corto;
			case 'eo': return 'Jaroj ' + corto;
			default: return n < 2000 ? "Anni '" + corto : 'Anni ' + corto;
		}
	}
	try { F.lingue = (sessionStorage.getItem('svLibLingue') || '').split(',').filter(Boolean); F.raccolta = sessionStorage.getItem('svLibRaccolta') || ''; } catch (e) {}
	/* canzoni per pagina: scelta salvata; 0 = tutte */
	var SV_T = window.SV_T || function (x) { return x; };
	var G_PAGINE = 1;
	var SCELTE_PER = [24, 48, 60, 96, 0];
	var PER = parseInt(leggi('svPerPagina', '60'), 10); if (SCELTE_PER.indexOf(PER) < 0) PER = 60;
	try { F.pg = parseInt(sessionStorage.getItem('svLibPg') || '1', 10) || 1; } catch (e) {}
	function vaiPagina(n) { F.pg = n; try { sessionStorage.setItem('svLibPg', String(n)); } catch (e) {} mostra(); window.scrollTo(0, 0); }
	/* numeri delle pagine: la prima, l'ultima e quelle vicine, con … in mezzo */
	function numeriPagine(pg, tot) {
		var v = [], k;
		for (k = 1; k <= tot; k++) if (k === 1 || k === tot || Math.abs(k - pg) <= 2) v.push(k);
		var out = [];
		v.forEach(function (n, i) { if (i && n - v[i - 1] > 1) out.push(n - v[i - 1] === 2 ? n - 1 : 0); out.push(n); });
		return out;
	}
	function disegnaPagine(pagine, totale) {
		var da = totale ? (F.pg - 1) * (PER || totale) + 1 : 0, a = PER ? Math.min(totale, F.pg * PER) : totale;
		var h = '<div class="pag-info">' + da + '–' + a + ' ' + SV_T('di') + ' ' + totale + '</div><div class="pag-numeri">';
		if (pagine > 1) {
			h += '<button type="button" class="pag-freccia" data-pg="1" title="' + SV_T('Prima pagina') + '"' + (F.pg === 1 ? ' disabled' : '') + '>⏮</button>';
			h += '<button type="button" class="pag-freccia" data-pg="' + (F.pg - 1) + '" title="' + SV_T('Pagina precedente (PagSu)') + '"' + (F.pg === 1 ? ' disabled' : '') + '>◀</button>';
			numeriPagine(F.pg, pagine).forEach(function (n) {
				h += n === 0 ? '<span class="pag-puntini">…</span>' : '<button type="button" class="pag-num' + (n === F.pg ? ' attivo' : '') + '" data-pg="' + n + '"' + (n === F.pg ? ' aria-current="page"' : '') + '>' + n + '</button>';
			});
			h += '<button type="button" class="pag-freccia" data-pg="' + (F.pg + 1) + '" title="' + SV_T('Pagina successiva (PagGiù)') + '"' + (F.pg === pagine ? ' disabled' : '') + '>▶</button>';
			h += '<button type="button" class="pag-freccia" data-pg="' + pagine + '" title="' + SV_T('Ultima pagina') + '"' + (F.pg === pagine ? ' disabled' : '') + '>⏭</button>';
		}
		h += '</div><label class="pag-per">' + SV_T('Per pagina') + ' <select id="perPagina">' + SCELTE_PER.map(function (n) { return '<option value="' + n + '"' + (n === PER ? ' selected' : '') + '>' + (n ? n : SV_T('Tutte')) + '</option>'; }).join('') + '</select></label>';
		$('pagine').innerHTML = h;
		/* la stessa scelta, in piccolo, anche in alto vicino al numero di canzoni */
		$('pagineSu').innerHTML = pagine > 1 ? '<button type="button" class="pag-freccia" data-pg="' + (F.pg - 1) + '" title="' + SV_T('Pagina precedente (PagSu)') + '"' + (F.pg === 1 ? ' disabled' : '') + '>◀</button><span>' + SV_T('Pagina') + ' ' + F.pg + ' / ' + pagine + '</span><button type="button" class="pag-freccia" data-pg="' + (F.pg + 1) + '" title="' + SV_T('Pagina successiva (PagGiù)') + '"' + (F.pg === pagine ? ' disabled' : '') + '>▶</button>' : '';
		$('perPagina').onchange = function () {
			/* resta sulla stessa canzone: calcola la pagina dove finisce la prima canzone visibile */
			var primo = (F.pg - 1) * (PER || 1e9);
			PER = parseInt(this.value, 10) || 0; scrivi('svPerPagina', String(PER));
			vaiPagina(PER ? Math.floor(primo / PER) + 1 : 1);
		};
	}

	/* ---------- bandierine ---------- */
	var BAND = {
		it: '<svg class="band" viewBox="0 0 3 2"><rect width="1" height="2" fill="#009246"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ce2b37"/></svg>',
		fr: '<svg class="band" viewBox="0 0 3 2"><rect width="1" height="2" fill="#002654"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ce1126"/></svg>',
		es: '<svg class="band" viewBox="0 0 3 2"><rect width="3" height="2" fill="#aa151b"/><rect y=".5" width="3" height="1" fill="#f1bf00"/></svg>',
		de: '<svg class="band" viewBox="0 0 5 3"><rect width="5" height="1" fill="#000"/><rect y="1" width="5" height="1" fill="#dd0000"/><rect y="2" width="5" height="1" fill="#ffce00"/></svg>',
		en: '<svg class="band" viewBox="0 0 60 30"><path d="M0 0v30h60V0z" fill="#012169"/><path d="M0 0l60 30m0-30L0 30" stroke="#fff" stroke-width="6"/><path d="M0 0l60 30m0-30L0 30" stroke="#C8102E" stroke-width="2.5"/><path d="M30 0v30M0 15h60" stroke="#fff" stroke-width="10"/><path d="M30 0v30M0 15h60" stroke="#C8102E" stroke-width="6"/></svg>',
		pt: '<svg class="band" viewBox="0 0 3 2"><rect width="3" height="2" fill="#da291c"/><rect width="1.2" height="2" fill="#046a38"/></svg>',
		mondo: '<svg class="band tondo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#1e3a8a"/><path d="M4 9c3 1 4-2 7-1s2 4 5 3 3-3 5-2M3 15c3-1 5 2 8 1s4-3 7-1 2 2 3 1" stroke="#34d399" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>'
	};
	var LINGUE = [
		['it', 'Italiano', /ital/i], ['en', 'Inglese', /engl|ingl/i], ['es', 'Spagnolo', /span|espa|spagn/i],
		['fr', 'Francese', /fren|fran/i], ['de', 'Tedesco', /germ|deut|tedes/i], ['pt', 'Portoghese', /portu/i]
	];
	function codiceLingua(c) {
		for (var i = 0; i < LINGUE.length; i++) if (LINGUE[i][2].test(c.lingua || '')) return LINGUE[i][0];
		return c.lingua ? 'altre' : '';
	}

	/* ---------- cartelle ---------- */
	function scegliCartella() {
		return T.dialog.open({ directory: true, multiple: false, title: 'Scegli la cartella delle canzoni UltraStar' }).then(function (c) {
			if (!c) return false;
			if (cartelle.indexOf(c) < 0) cartelle.push(c);
			scrivi('svCartelle', JSON.stringify(cartelle));
			return true;
		});
	}
	function disegnaCartelle() {
		$('listaCartelle').innerHTML = cartelle.length ? cartelle.map(function (c, i) { return '<li><span>' + esc(c) + '</span><button data-togli="' + i + '" title="Togli">✕</button></li>'; }).join('') : '<li class="nota">Nessuna cartella.</li>';
		Array.prototype.forEach.call(document.querySelectorAll('[data-togli]'), function (b) {
			b.onclick = function () { cartelle.splice(parseInt(b.getAttribute('data-togli'), 10), 1); scrivi('svCartelle', JSON.stringify(cartelle)); disegnaCartelle(); };
		});
	}
	function cercaCanzoni(silenzioso) {
		if (!cartelle.length) { mostra(); return; }
		silenzioso = silenzioso === true;
		if (!silenzioso || !canzoni.length) $('carica').hidden = false;
		$('aggiornaTesta').classList.add('gira');
		var inizio = performance.now(), prima = {};
		canzoni.forEach(function (c) { prima[c.percorso] = 1; });
		invoke('cerca_canzoni', { cartelle: cartelle }).then(function (lista) {
			var nuove = (lista || []).filter(function (c) { return !prima[c.percorso]; }).length, tolte = canzoni.length + nuove - (lista || []).length;
			canzoni = lista || [];
			window.SV.salvaLibreria(canzoni); try { sessionStorage.setItem('svScansione', '1'); } catch (e) {}
			$('carica').hidden = true; $('aggiornaTesta').classList.remove('gira');
			if (!silenzioso) avviso('Trovate ' + canzoni.length + ' canzoni in ' + ((performance.now() - inizio) / 1000).toFixed(1) + ' secondi' + (nuove ? ', di cui ' + nuove + ' nuove' : '') + '.');
			else if (nuove || tolte) avviso((nuove ? '✨ ' + nuove + (nuove === 1 ? ' canzone nuova' : ' canzoni nuove') : '') + (nuove && tolte ? ' · ' : '') + (tolte ? tolte + ' non ci sono più' : ''));
			mostra();
		}, function (e) { $('carica').hidden = true; $('aggiornaTesta').classList.remove('gira'); avviso('Errore nella ricerca: ' + e); });
	}
	$('primaCartella').onclick = function () { scegliCartella().then(function (ok) { if (ok) { cercaCanzoni(); osserva(); } }); };
	$('aggiungiCartella').onclick = function () { scegliCartella().then(function (ok) { if (ok) { disegnaCartelle(); cercaCanzoni(); osserva(); } }); };
	/* le cartelle sono osservate: canzoni aggiunte o tolte compaiono da sole, senza riavviare */
	function osserva() { invoke('osserva_cartelle', { cartelle: cartelle }).catch(function () {}); }
	var ascoltaEv = window.__TAURI__ && window.__TAURI__.event ? window.__TAURI__.event.listen : null;
	if (ascoltaEv) ascoltaEv('canzoni-cambiate', function () { invoke('canzoni_cambiate').catch(function () {}); cercaCanzoni(true); });
	$('aggiorna').onclick = function () { cercaCanzoni(); };
	$('aggiornaTesta').onclick = function () { cercaCanzoni(); };
	$('cartelleBtn').onclick = function () { var p = $('pannelloCartelle'); p.hidden = !p.hidden; disegnaCartelle(); };

	/* ---------- playlist ---------- */
	function coda() { return json('svCoda', []); }
	/* ---------- preferiti, recenti, playlist salvate ---------- */
	function preferiti() { return json('svPreferiti', []); }
	function recenti() { return json('svRecenti', []); }
	function playlists() { return json('svPlaylist', []); }
	function nomeCanzone(p) { var c = canzoni.filter(function (x) { return x.percorso === p; })[0]; return c ? c.artista + ' - ' + c.titolo : p.split(/[\\/]/).slice(-2, -1)[0] || p; }
	function cantanti() { var n = json('svNomi', []), k = Math.max(1, parseInt(leggi('svGiocatori', '1'), 10) || 1), out = []; for (var i = 0; i < Math.max(k, n.filter(Boolean).length); i++) out.push((n[i] || '').trim() || SV_T('Giocatore') + ' ' + (i + 1)); return out; }
	function salvaCoda(c) { scrivi('svCoda', JSON.stringify(c)); aggiornaPlaylist(); if (window.SVtelefono) SVtelefono.mandaCoda(); }
	/* canzone aggiunta dal telefono */
	window.addEventListener('sv-coda', function () { aggiornaPlaylist(); mostra(); if ($('dlgCoda').open) disegnaFinestraCoda(); });
	function aggiornaPlaylist() {
		/* un solo pulsante: apre la coda (da lì si canta, si riordina e si salvano le playlist) */
		var q = coda(), b = $('playlistBtn'), g2 = $('gestisciCoda');
		b.hidden = true; b.href = q.length ? 'canto.html?p=' + encodeURIComponent(q[0].p) + '&coda=1' : '#';
		if (g2) { var lb = g2.querySelector('.lbl'); (lb || g2).textContent = (lb ? '' : '📋 ') + SV_T('Playlist') + (q.length ? ' (' + q.length + ')' : ''); }
	}

	/* ---------- finestra coda e playlist ---------- */
	function disegnaFinestraCoda() {
		var q = coda(), chi = cantanti();
		$('codaVuota').hidden = q.length > 0; $('codaCanta').hidden = !q.length; $('codaSvuota').hidden = !q.length;
		$('codaLista').innerHTML = q.map(function (x, i) {
			var opz = '<option value="">' + esc(SV_T('Chi canta?')) + '</option>' + chi.map(function (n) { return '<option' + (x.chi === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('');
			return '<li><span class="cl-num">' + (i + 1) + '</span><span class="cl-nome">' + esc(x.n || nomeCanzone(x.p)) + '</span>' +
				'<select class="cl-chi" data-i="' + i + '" title="' + esc(SV_T('Chi canta questa canzone')) + '">' + opz + '</select>' +
				'<button type="button" data-su="' + i + '" title="' + esc(SV_T('Sposta su')) + '"' + (i ? '' : ' disabled') + '>▲</button><button type="button" data-giu="' + i + '" title="' + esc(SV_T('Sposta giù')) + '"' + (i < q.length - 1 ? '' : ' disabled') + '>▼</button><button type="button" data-togli="' + i + '" title="' + esc(SV_T('Togli dalla coda')) + '">✕</button></li>';
		}).join('');
		$('codaCanta').href = q.length ? 'canto.html?p=' + encodeURIComponent(q[0].p) + '&coda=1' : '#';
		var pl = playlists();
		$('plVuota').hidden = pl.length > 0;
		$('plLista').innerHTML = pl.map(function (x, i) {
			return '<li><b>📋 ' + esc(x.nome) + '</b><small>' + x.canzoni.length + ' ' + esc(SV_T('canzoni')) + '</small><button type="button" data-carica="' + i + '">▶ ' + esc(SV_T('Metti in coda')) + '</button><button type="button" data-aggiungi="' + i + '">＋ ' + esc(SV_T('Aggiungi alla coda')) + '</button><button type="button" class="pl-elimina" data-elimina="' + i + '" title="' + esc(SV_T('Elimina la playlist')) + '">🗑️</button></li>';
		}).join('');
	}
	$('gestisciCoda').onclick = function () { disegnaFinestraCoda(); $('dlgCoda').showModal(); };
	$('codaChiudi').onclick = function () { $('dlgCoda').close(); mostra(); };
	$('dlgCoda').addEventListener('close', function () { mostra(); });
	$('codaSvuota').onclick = function () { salvaCoda([]); disegnaFinestraCoda(); };
	$('codaSalva').onclick = function () {
		var q = coda(), nome = $('nomePlaylist').value.trim();
		if (!q.length) return;
		if (!nome) { $('nomePlaylist').focus(); $('nomePlaylist').classList.add('scuoti'); setTimeout(function () { $('nomePlaylist').classList.remove('scuoti'); }, 500); return; }
		var pl = playlists().filter(function (x) { return x.nome !== nome; });
		pl.push({ nome: nome, canzoni: q.map(function (x) { return x.p; }) });
		scrivi('svPlaylist', JSON.stringify(pl)); $('nomePlaylist').value = ''; disegnaFinestraCoda();
	};
	$('dlgCoda').addEventListener('change', function (e) {
		var s2 = e.target.closest('.cl-chi'); if (!s2) return;
		var q = coda(), i = parseInt(s2.getAttribute('data-i'), 10); if (!q[i]) return;
		if (s2.value) q[i].chi = s2.value; else delete q[i].chi;
		salvaCoda(q);
	});
	$('dlgCoda').addEventListener('click', function (e) {
		var b = e.target.closest('button'); if (!b) return;
		var q = coda(), pl = playlists(), k;
		if ((k = b.getAttribute('data-su')) !== null) { k = +k; if (k > 0) { var t1 = q[k]; q[k] = q[k - 1]; q[k - 1] = t1; salvaCoda(q); } }
		else if ((k = b.getAttribute('data-giu')) !== null) { k = +k; if (k < q.length - 1) { var t2 = q[k]; q[k] = q[k + 1]; q[k + 1] = t2; salvaCoda(q); } }
		else if ((k = b.getAttribute('data-togli')) !== null) { q.splice(+k, 1); salvaCoda(q); }
		else if ((k = b.getAttribute('data-carica')) !== null || (k = b.getAttribute('data-aggiungi')) !== null) {
			var x = pl[+k]; if (!x) return;
			var nuove = x.canzoni.filter(function (p) { return canzoni.some(function (c) { return c.percorso === p; }); }).map(function (p) { return { p: p, n: nomeCanzone(p) }; });
			if (b.hasAttribute('data-carica')) q = nuove; else nuove.forEach(function (n) { if (!q.some(function (y) { return y.p === n.p; })) q.push(n); });
			salvaCoda(q);
		}
		else if ((k = b.getAttribute('data-elimina')) !== null) {
			if (!b.classList.contains('conferma')) { b.classList.add('conferma'); b.textContent = SV_T('Sicuro?'); return; }
			pl.splice(+k, 1); scrivi('svPlaylist', JSON.stringify(pl));
			if (F.raccolta.indexOf('pl:') === 0) F.raccolta = '';
		}
		else return;
		disegnaFinestraCoda();
	});

	/* ---------- filtri ---------- */
	/* un solo «confronto» per tutti gli ordinamenti: localeCompare ogni volta era lento con migliaia di canzoni */
	var ORDINE = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
	function record(c) { return parseInt(leggi('svRec_' + c.percorso, '0'), 10) || 0; }
	function filtrate() {
		var q = norm(F.q.trim());
		var pref = F.raccolta === 'pref' ? preferiti() : null, rec = F.raccolta === 'rec' ? recenti().map(function (x) { return x.p; }) : null;
		var pl = /^pl:/.test(F.raccolta) ? (playlists()[parseInt(F.raccolta.slice(3), 10)] || { canzoni: [] }).canzoni : null;
		var est = F.raccolta === 'voce' && window.SVvoce ? SVvoce.estensione() : null, adatta = {};
		var l = canzoni.filter(function (c) {
			if (F.raccolta === 'voce') { var a = SVvoce.adatta(c, est); if (!a || a.fuori > 1) return false; adatta[c.percorso] = a.punti; }
			if (pref && pref.indexOf(c.percorso) < 0) return false;
			if (rec && rec.indexOf(c.percorso) < 0) return false;
			if (pl && pl.indexOf(c.percorso) < 0) return false;
			if (F.duo && !c.duetto) return false;
			if (F.vid && !c.video && !c.videoOnline) return false;
			if (F.lingue.length && F.lingue.indexOf(codiceLingua(c)) < 0) return false;
			if (F.gen && (c.genere || '').trim().toLowerCase() !== F.gen) return false;
			if (F.ed && (c.edizione || '').trim().toLowerCase() !== F.ed) return false;
			if (F.dec && decennio(c) !== F.dec) return false;
			if (F.lettera) {
				var p = (c.artista || c.titolo || '').trim().charAt(0).toUpperCase();
				if (F.lettera === '#' ? /[A-Z]/.test(p) : p !== F.lettera) return false;
			}
			if (q) {
				var dove = F.in === 'artista' ? c.artista : (F.in === 'titolo' ? c.titolo : c.artista + ' ' + c.titolo);
				if (norm(dove).indexOf(q) < 0) return false;
			}
			return true;
		});
		var cmp = ORDINE.compare;
		if (F.ord === 'artista') l.sort(function (a, b) { return cmp(a.artista, b.artista) || cmp(a.titolo, b.titolo); });
		if (F.ord === 'titolo') l.sort(function (a, b) { return cmp(a.titolo, b.titolo) || cmp(a.artista, b.artista); });
		if (F.ord === 'recenti') l.sort(function (a, b) { return b.modificato - a.modificato; });
		if (F.ord === 'anno') l.sort(function (a, b) { return (parseInt(b.anno, 10) || 0) - (parseInt(a.anno, 10) || 0); });
		if (F.ord === 'record') { var rr = {}; l.forEach(function (c) { rr[c.percorso] = record(c); }); l.sort(function (a, b) { return rr[b.percorso] - rr[a.percorso]; }); }
		/* recenti e playlist: nel loro ordine (le ultime cantate per prime) */
		if (rec) l.sort(function (a, b) { return rec.indexOf(a.percorso) - rec.indexOf(b.percorso); });
		if (pl) l.sort(function (a, b) { return pl.indexOf(a.percorso) - pl.indexOf(b.percorso); });
		/* per la tua voce: prima quelle che ti stanno meglio */
		if (est) l.sort(function (a, b) { return adatta[a.percorso] - adatta[b.percorso]; });
		return l;
	}
	function disegnaRaccolte() {
		var pf = preferiti().length, rc = recenti().length, h = '';
		var chip = function (k, testo, n, titolo) { return '<a href="#" data-raccolta="' + k + '" class="' + (F.raccolta === k ? 'attivo' : '') + '" title="' + esc(titolo || '') + '">' + testo + (n != null ? ' <small>' + n + '</small>' : '') + '</a>'; };
		h += chip('', '🎵 ' + SV_T('Tutte'), null, SV_T('Tutte le canzoni'));
		h += chip('pref', '❤️ ' + SV_T('Preferiti'), pf, SV_T('Le canzoni con il cuore'));
		h += chip('rec', '🕘 ' + SV_T('Cantate di recente'), rc, SV_T('Le ultime canzoni cantate, dalla più recente'));
		if (window.SVvoce && SVvoce.estensione()) h += chip('voce', '🎤 ' + SV_T('Per la tua voce'), null, SV_T('Le canzoni che stanno nella tua voce, dalla più adatta'));
		playlists().forEach(function (x, i) { h += chip('pl:' + i, '📋 ' + esc(x.nome), x.canzoni.length, SV_T('Playlist salvata')); });
		$('raccolte').innerHTML = h;
	}
	function disegnaLingue() {
		var conta = {};
		canzoni.forEach(function (c) { var k = codiceLingua(c); if (k) conta[k] = (conta[k] || 0) + 1; });
		var h = '<a href="#" data-lingua="" class="' + (!F.lingue.length ? 'attivo' : '') + '">Tutte le lingue</a>';
		LINGUE.forEach(function (L) { if (conta[L[0]]) h += '<a href="#" data-lingua="' + L[0] + '" class="' + (F.lingue.indexOf(L[0]) >= 0 ? 'attivo' : '') + '" aria-pressed="' + (F.lingue.indexOf(L[0]) >= 0) + '">' + BAND[L[0]] + L[1] + ' <small>' + conta[L[0]] + '</small></a>'; });
		if (conta.altre) h += '<a href="#" data-lingua="altre" class="' + (F.lingue.indexOf('altre') >= 0 ? 'attivo' : '') + '">' + BAND.mondo + 'Altre <small>' + conta.altre + '</small></a>';
		$('lingue').innerHTML = h;
	}
	/* menu Genere, Edizione e Decennio: compaiono solo se le canzoni hanno quei dati */
	var firmaFiltri = '';
	function disegnaFiltri() {
		var firma = canzoni.length + '|' + (canzoni[0] && canzoni[0].percorso);
		if (firma === firmaFiltri) return;
		firmaFiltri = firma;
		function riempi(id, chiave, tutti, nome, ordina) {
			var conta = {}, testo = {};
			canzoni.forEach(function (c) { var v = chiave(c); if (!v) return; var k = v.trim().toLowerCase(); if (!k) return; conta[k] = (conta[k] || 0) + 1; testo[k] = testo[k] || v.trim(); });
			var k = Object.keys(conta).sort(ordina || function (a, b) { return ORDINE.compare(testo[a], testo[b]); });
			var el = $(id); el.hidden = k.length < 2;
			el.innerHTML = '<option value="">' + tutti + '</option>' + k.map(function (x) { return '<option value="' + esc(x) + '">' + esc(nome ? nome(x) : testo[x]) + ' (' + conta[x] + ')</option>'; }).join('');
			el.value = F[id === 'fGen' ? 'gen' : id === 'fEd' ? 'ed' : 'dec'];
			if (el.value === '' && F[id === 'fGen' ? 'gen' : id === 'fEd' ? 'ed' : 'dec']) F[id === 'fGen' ? 'gen' : id === 'fEd' ? 'ed' : 'dec'] = '';
		}
		riempi('fGen', function (c) { return c.genere; }, '🎼 ' + SV_T('Tutti i generi'));
		riempi('fEd', function (c) { return c.edizione; }, '💿 ' + SV_T('Tutte le edizioni'));
		riempi('fDec', decennio, '📅 ' + SV_T('Tutti i decenni'), nomeDecennio, function (a, b) { return a - b; });
	}
	function disegnaLettere() {
		var h = '<a href="#" data-lettera="" class="' + (F.lettera === '' ? 'attivo' : '') + '">Tutti</a>';
		'#ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(function (c) { h += '<a href="#" data-lettera="' + c + '" class="' + (F.lettera === c ? 'attivo' : '') + '">' + c + '</a>'; });
		$('lettere').innerHTML = h;
	}
	function mostra() {
		$('benvenuto').hidden = cartelle.length > 0;
		$('strumenti').hidden = !cartelle.length;
		if (!cartelle.length) return;
		disegnaRaccolte(); disegnaLingue(); disegnaFiltri(); disegnaLettere();
		var l = filtrate(), q = coda();
		$('conta').textContent = l.length + ' ' + SV_T('canzoni') + (l.length !== canzoni.length ? ' ' + SV_T('su') + ' ' + canzoni.length : '');
		$('azzera').hidden = !(F.raccolta || F.q || F.duo || F.vid || F.lingue.length || F.lettera || F.gen || F.ed || F.dec);
		var pagine = PER ? Math.max(1, Math.ceil(l.length / PER)) : 1;
		F.pg = Math.max(1, Math.min(F.pg, pagine));
		try { sessionStorage.setItem('svLibPg', String(F.pg)); } catch (e) {}
		var parte = PER ? l.slice((F.pg - 1) * PER, F.pg * PER) : l;
		var prefSet = {}; preferiti().forEach(function (p) { prefSet[p] = 1; });
		$('griglia').innerHTML = parte.map(function (c) {
			var inCoda = q.some(function (x) { return x.p === c.percorso; }), cuore = prefSet[c.percorso];
			var rec = record(c), k = codiceLingua(c);
			var img = c.copertina ? '<img loading="lazy" src="' + file(c.copertina) + '" alt="">' : '<span class="noimg">🎵</span>';
			var badge = (c.duetto ? '<span class="b duo">👥 duetto</span>' : '') + (!c.audio && !c.base ? (c.videoOnline ? '<span class="b online" title="Manca l\'mp3: musica e video arrivano da YouTube, serve internet">🌐 audio da YouTube</span>' : '<span class="b no" title="Nella cartella manca l\'mp3">⚠️ manca l\'mp3</span>') : c.video ? '<span class="b ok">🎬 video</span>' : c.videoOnline ? '<span class="b online" title="Video guardato da YouTube, serve internet">🌐 video online</span>' : '') + (c.base && c.voce ? '<span class="b ok">🎙️ voce separata</span>' : '') + (rec ? '<span class="b rec">🏆 ' + rec + '</span>' : '');
			return '<div class="carta" data-p="' + esc(c.percorso) + '"><button class="aggiungi no-frecce' + (inCoda ? ' in' : '') + '" type="button" title="' + (inCoda ? 'Togli dalla playlist' : 'Aggiungi alla playlist') + '">' + (inCoda ? '✓' : '＋') + '</button>' +
				'<button class="cuore no-frecce' + (cuore ? ' si' : '') + '" type="button" title="' + (cuore ? SV_T('Togli dai preferiti') : SV_T('Aggiungi ai preferiti')) + '">' + (cuore ? '♥' : '♡') + '</button>' + '<a class="modifica no-frecce" href="editor.html?p=' + encodeURIComponent(c.percorso) + '" title="Correggi note, testo e tempo nell\'editor">✏️</a>' + '<a class="mini quadrata" tabindex="-1" href="canto.html?p=' + encodeURIComponent(c.percorso) + '">' + img + (k && BAND[k] ? '<span class="flag">' + BAND[k] + '</span>' : '') + '</a>' +
				'<div class="info"><a class="tit" href="canto.html?p=' + encodeURIComponent(c.percorso) + '">' + esc(c.titolo) + '</a><a class="artista no-frecce" href="#" data-artista="' + esc(c.artista) + '">' + esc(c.artista) + (c.anno ? ' · ' + esc(c.anno) : '') + '</a><div class="badge">' + badge + '</div></div></div>';
		}).join('');
		$('vuoto').hidden = l.length > 0;
		$('pagine').hidden = !l.length;
		if (!l.length) $('pagineSu').innerHTML = '';
		if (l.length) disegnaPagine(pagine, l.length);
		G_PAGINE = pagine;
		aggiornaPlaylist();
	}

	/* ---------- eventi ---------- */
	var timerQ = null;
	$('q').addEventListener('input', function () { clearTimeout(timerQ); var v = this.value; timerQ = setTimeout(function () { F.q = v; F.pg = 1; mostra(); }, 150); });
	$('in').onchange = function () { F.in = this.value; mostra(); };
	$('ord').value = F.ord;
	$('ord').onchange = function () { F.ord = this.value; scrivi('svOrd', F.ord); mostra(); };
	$('duo').onchange = function () { F.duo = this.checked; F.pg = 1; mostra(); };
	$('vid').onchange = function () { F.vid = this.checked; F.pg = 1; mostra(); };
	$('azzera').onclick = function (e) { e.preventDefault(); F.raccolta = ''; try { sessionStorage.removeItem('svLibRaccolta'); } catch (er) {} F.q = ''; F.duo = F.vid = false; F.lingue = []; F.lettera = ''; F.gen = F.ed = F.dec = ''; F.pg = 1; $('q').value = ''; $('duo').checked = $('vid').checked = false; $('fGen').value = $('fEd').value = $('fDec').value = ''; mostra(); };
	$('fGen').onchange = function () { F.gen = this.value; F.pg = 1; mostra(); };
	$('fEd').onchange = function () { F.ed = this.value; F.pg = 1; mostra(); };
	$('fDec').onchange = function () { F.dec = this.value; F.pg = 1; mostra(); };
	document.addEventListener('click', function (e) {
		var t = e.target.closest ? e.target : e.target.parentNode;
		var a;
		if ((a = t.closest('[data-raccolta]'))) {
			e.preventDefault(); F.raccolta = a.getAttribute('data-raccolta');
			try { sessionStorage.setItem('svLibRaccolta', F.raccolta); } catch (er) {}
			F.pg = 1; mostra(); return;
		}
		if ((a = t.closest('.cuore'))) {
			e.preventDefault();
			var pc = a.closest('.carta').getAttribute('data-p'), pr = preferiti(), ip = pr.indexOf(pc);
			if (ip >= 0) pr.splice(ip, 1); else pr.unshift(pc);
			scrivi('svPreferiti', JSON.stringify(pr)); mostra(); return;
		}
		if ((a = t.closest('[data-lingua]'))) {
			/* più lingue insieme: ogni tocco accende o spegne quella lingua; "Tutte" le toglie tutte */
			e.preventDefault();
			var k = a.getAttribute('data-lingua');
			if (!k) F.lingue = [];
			else if (F.lingue.indexOf(k) >= 0) F.lingue = F.lingue.filter(function (x) { return x !== k; });
			else F.lingue.push(k);
			try { sessionStorage.setItem('svLibLingue', F.lingue.join(',')); } catch (er) {}
			F.pg = 1; mostra();
		}
		else if ((a = t.closest('[data-lettera]'))) { e.preventDefault(); F.lettera = a.getAttribute('data-lettera'); F.pg = 1; mostra(); }
		else if ((a = t.closest('[data-pg]'))) { e.preventDefault(); if (!a.disabled) vaiPagina(parseInt(a.getAttribute('data-pg'), 10)); }
		else if ((a = t.closest('[data-artista]'))) { e.preventDefault(); F.q = a.getAttribute('data-artista'); F.in = 'artista'; $('q').value = F.q; $('in').value = 'artista'; F.pg = 1; mostra(); }
		else if ((a = t.closest('.aggiungi'))) {
			e.preventDefault();
			var carta = a.closest('.carta'), p = carta.getAttribute('data-p'), q = coda(), i = -1;
			q.forEach(function (x, j) { if (x.p === p) i = j; });
			if (i >= 0) q.splice(i, 1);
			else { var c = canzoni.filter(function (x) { return x.percorso === p; })[0]; q.push({ p: p, n: c ? c.artista + ' - ' + c.titolo : p }); }
			salvaCoda(q); mostra();
		}
	});
	$('caso').onclick = function (e) {
		e.preventDefault();
		var l = filtrate(); if (!l.length) return;
		location.href = 'canto.html?p=' + encodeURIComponent(l[Math.floor(Math.random() * l.length)].percorso);
	};

	/* ---------- anteprima passando sopra una canzone ---------- */
	var anteprimaOn = leggi('svAnteprima', '1') === '1', lettore = new Audio(), timerAnt = null, cartaAnt = null, timerSfuma = null;
	$('ant').checked = anteprimaOn;
	$('ant').onchange = function () { anteprimaOn = this.checked; scrivi('svAnteprima', anteprimaOn ? '1' : '0'); fermaAnteprima(); };
	function fermaAnteprima() {
		clearTimeout(timerAnt); clearInterval(timerSfuma); cartaAnt = null;
		if (!lettore.paused) {
			var v = lettore.volume;
			timerSfuma = setInterval(function () { v -= 0.08; if (v <= 0) { clearInterval(timerSfuma); lettore.pause(); } else lettore.volume = v; }, 30);
		}
		Array.prototype.forEach.call(document.querySelectorAll('.carta.suona'), function (c) { c.classList.remove('suona'); });
	}
	function suona(carta) {
		var c = canzoni.filter(function (x) { return x.percorso === carta.getAttribute('data-p'); })[0];
		if (!c || !c.audio) return;
		clearInterval(timerSfuma);
		lettore.src = file(c.audio); lettore.volume = 0;
		lettore.onloadedmetadata = function () {
			var inizio = c.anteprima > 0 ? c.anteprima : (lettore.duration || 120) * 0.35;
			lettore.currentTime = Math.min(inizio, Math.max(0, (lettore.duration || 0) - 15));
			lettore.play().then(function () {
				carta.classList.add('suona');
				var v = 0; timerSfuma = setInterval(function () { v += 0.05; lettore.volume = Math.min(0.7, v); if (v >= 0.7) clearInterval(timerSfuma); }, 40);
				timerAnt = setTimeout(fermaAnteprima, 15000);
			}).catch(function (e) { var c_ = window.__TAURI__ && window.__TAURI__.core; if (c_ && !String(e).match(/AbortError/)) c_.invoke('log_scrivi', { livello: 'AVVISO', testo: 'libreria: anteprima non parte: ' + e }).catch(function () {}); });
		};
	}
	$('griglia').addEventListener('mouseover', function (e) {
		if (!anteprimaOn) return;
		var carta = e.target.closest && e.target.closest('.carta');
		if (!carta || carta === cartaAnt) return;
		fermaAnteprima(); cartaAnt = carta;
		timerAnt = setTimeout(function () { if (cartaAnt === carta) suona(carta); }, 650);
	});
	$('griglia').addEventListener('mouseleave', fermaAnteprima);
	window.addEventListener('blur', fermaAnteprima);

	/* ---------- medley: scegli tu quante canzoni, lingue, generi, anni ed edizioni ---------- */
	var MD = json('svMedleyOpz', { quante: 5, lingue: [], generi: [], decenni: [], edizioni: [], pref: false, duo: false, vid: false, rit: false });
	function mdChiave(tipo, c) {
		if (tipo === 'lingue') return codiceLingua(c);
		if (tipo === 'generi') return (c.genere || '').trim().toLowerCase();
		if (tipo === 'decenni') return decennio(c);
		return (c.edizione || '').trim().toLowerCase();
	}
	function mdCandidate(tranne) {
		var pref = MD.pref ? preferiti() : null;
		return canzoni.filter(function (c) {
			if (!c.audio) return false;
			if (pref && pref.indexOf(c.percorso) < 0) return false;
			if (MD.duo && !c.duetto) return false;
			if (MD.vid && !c.video && !c.videoOnline) return false;
			if (MD.rit && !c.medley) return false;
			return ['lingue', 'generi', 'decenni', 'edizioni'].every(function (t) { return t === tranne || !MD[t].length || MD[t].indexOf(mdChiave(t, c)) >= 0; });
		});
	}
	function mdChips(tipo, id, max) {
		/* i conti tengono conto delle altre scelte, così si vede subito quante ne restano */
		var conta = {}, nomi = {};
		mdCandidate(tipo).forEach(function (c) { var k = mdChiave(tipo, c); if (!k) return; conta[k] = (conta[k] || 0) + 1; if (!nomi[k]) nomi[k] = tipo === 'generi' ? (c.genere || '').trim() : tipo === 'edizioni' ? (c.edizione || '').trim() : k; });
		var chiavi = Object.keys(conta);
		if (tipo === 'decenni') chiavi.sort(function (a, b) { return a - b; });
		else if (tipo === 'lingue') chiavi.sort(function (a, b) { var ia = LINGUE.findIndex(function (L) { return L[0] === a; }), ib = LINGUE.findIndex(function (L) { return L[0] === b; }); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
		else chiavi.sort(function (a, b) { return conta[b] - conta[a]; });
		MD[tipo].forEach(function (k) { if (chiavi.indexOf(k) < 0) { chiavi.push(k); conta[k] = 0; nomi[k] = nomi[k] || k; } });
		if (max) chiavi = chiavi.filter(function (k, i) { return i < max || MD[tipo].indexOf(k) >= 0; });
		var etich = function (k) {
			if (tipo === 'lingue') { var L = LINGUE.filter(function (x) { return x[0] === k; })[0]; return L ? BAND[k] + L[1] : BAND.mondo + SV_T('Altre'); }
			if (tipo === 'decenni') return nomeDecennio(k);
			return String(nomi[k]).replace(/&/g, '&amp;').replace(/</g, '&lt;');
		};
		var h = '<button type="button" class="md-chip' + (!MD[tipo].length ? ' attivo' : '') + '" data-md="' + tipo + '" data-k="">' + SV_T(tipo === 'lingue' ? 'Tutte le lingue' : tipo === 'generi' ? 'Tutti i generi' : tipo === 'decenni' ? 'Tutti gli anni' : 'Tutte le edizioni') + '</button>';
		chiavi.forEach(function (k) { h += '<button type="button" class="md-chip' + (MD[tipo].indexOf(k) >= 0 ? ' attivo' : '') + '" data-md="' + tipo + '" data-k="' + String(k).replace(/"/g, '&quot;') + '">' + etich(k) + ' <small>' + conta[k] + '</small></button>'; });
		$(id).innerHTML = h;
		$(id).closest('.md-gruppo').hidden = chiavi.length < 2 && !MD[tipo].length;
	}
	function mdDisegna() {
		mdChips('lingue', 'mdLingue'); mdChips('generi', 'mdGeneri', 16); mdChips('decenni', 'mdDecenni'); mdChips('edizioni', 'mdEdizioni', 12);
		$('mdQuante').value = MD.quante; $('mdQuanteV').textContent = MD.quante;
		$('mdPref').checked = MD.pref; $('mdDuo').checked = MD.duo; $('mdVid').checked = MD.vid; $('mdRit').checked = MD.rit;
		var n = mdCandidate().length;
		$('mdConto').textContent = n < 2 ? SV_T('Con queste scelte ci sono meno di 2 canzoni: togline qualcuna.') :
			n < MD.quante ? SV_T('Ne trovo solo') + ' ' + n + ': ' + SV_T('il medley avrà') + ' ' + n + ' ' + SV_T('canzoni.') :
			n + ' ' + SV_T('canzoni vanno bene: ne pesco') + ' ' + MD.quante + ' ' + SV_T('a caso.');
		$('mdConto').classList.toggle('poche', n < MD.quante);
		$('mdVia').disabled = n < 2;
		scrivi('svMedleyOpz', JSON.stringify(MD));
	}
	$('dlgMedley').addEventListener('click', function (e) {
		var b = e.target.closest('.md-chip'); if (!b) return;
		var t = b.dataset.md, k = b.dataset.k;
		if (!k) MD[t] = [];
		else { var i = MD[t].indexOf(k); if (i >= 0) MD[t].splice(i, 1); else MD[t].push(k); }
		mdDisegna();
	});
	$('mdQuante').oninput = function () { MD.quante = parseInt(this.value, 10) || 5; mdDisegna(); };
	[['mdPref', 'pref'], ['mdDuo', 'duo'], ['mdVid', 'vid'], ['mdRit', 'rit']].forEach(function (x) { $(x[0]).onchange = function () { MD[x[1]] = this.checked; mdDisegna(); }; });
	$('mdAnnulla').onclick = function () { $('dlgMedley').close(); };
	// Invio fa partire il medley (Esc chiude la finestra)
	$('dlgMedley').addEventListener('keydown', function (e) {
		if (e.key !== 'Enter' || e.target.tagName === 'BUTTON') return;
		e.preventDefault(); if (!$('mdVia').disabled) $('mdVia').click();
	});
	$('medleyBtn').onclick = function (e) {
		e.preventDefault();
		if (canzoni.filter(function (c) { return c.audio; }).length < 2) { avviso('Servono almeno 2 canzoni per un medley.'); return; }
		mdDisegna(); $('dlgMedley').showModal(); $('mdVia').focus();
	};
	$('mdVia').onclick = function () {
		var l = mdCandidate();
		if (l.length < 2) return;
		for (var i = l.length - 1; i > 0; i--) { var k = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[k]; l[k] = t; }
		var scelte = l.slice(0, MD.quante).map(function (c) { return { p: c.percorso, n: c.artista + ' - ' + c.titolo }; });
		scrivi('svCoda', JSON.stringify(scelte));
		try { sessionStorage.removeItem('svMedleyGiro'); } catch (er) {}
		location.href = 'canto.html?p=' + encodeURIComponent(scelte[0].p) + '&coda=1&medley=1';
	};

	/* ---------- jukebox: canzoni a caso una dopo l'altra, senza punti ---------- */
	$('jukeboxBtn').onclick = function (e) {
		e.preventDefault();
		var l = filtrate().filter(function (c) { return c.audio; });
		if (!l.length) { avviso('Nessuna canzone trovata.'); return; }
		for (var i = l.length - 1; i > 0; i--) { var k = Math.floor(Math.random() * (i + 1)), t = l[i]; l[i] = l[k]; l[k] = t; }
		var scelte = l.slice(0, 200).map(function (c) { return { p: c.percorso, n: c.artista + ' - ' + c.titolo }; });
		try { sessionStorage.setItem('svJukebox', JSON.stringify(scelte)); } catch (er) {}
		location.href = 'canto.html?p=' + encodeURIComponent(scelte[0].p) + '&coda=1&jukebox=1';
	};


	/* ---------- avvio ---------- */
	if (leggi('svGuidaFatta', '') !== '1') { location.replace('guida.html'); return; }
	if (!canzoni.length && window.SV) { window.SV.leggiLibreria().then(function (l) { canzoni = l || []; avvio(); }); return; }
	avvio();
	function avvio() {
	var par = new URLSearchParams(location.search);
	if (par.get('duo')) { F.duo = true; $('duo').checked = true; }
	if (par.get('raccolta') === 'voce') F.raccolta = 'voce';
	mostra();
	if (par.get('caso') && canzoni.length) { $('caso').click(); return; }
	if (par.get('medley') && canzoni.length) { $('medleyBtn').click(); return; }
	if (par.get('jukebox') && canzoni.length) { $('jukeboxBtn').click(); return; }
	if (par.get('pannello') === 'record') { location.replace('record.html'); return; }
	if (par.get('pannello') === 'cartelle' && cartelle.length) $('cartelleBtn').click();
	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !document.querySelector('dialog[open]')) location.href = 'index.html';
		if (e.key === '/' && e.target.tagName !== 'INPUT') { e.preventDefault(); $('q').focus(); }
		/* PagSu / PagGiù: pagina precedente e successiva */
		if ((e.key === 'PageDown' || e.key === 'PageUp') && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !document.querySelector('dialog[open]')) {
			var n = F.pg + (e.key === 'PageDown' ? 1 : -1);
			if (n >= 1 && n <= G_PAGINE) { e.preventDefault(); vaiPagina(n); }
		}
	});
	/* a ogni avvio del programma ricontrolla le cartelle da solo, così trova le canzoni aggiunte */
	var giaCercate = false; try { giaCercate = sessionStorage.getItem('svScansione') === '1'; } catch (e) {}
	if (cartelle.length && (!canzoni.length || leggi('svRiscan', '') === '1' || !giaCercate)) { scrivi('svRiscan', ''); cercaCanzoni(canzoni.length > 0); invoke('canzoni_cambiate').catch(function () {}); }
	/* cambiate mentre eri in un'altra pagina */
	else if (cartelle.length) invoke('canzoni_cambiate').then(function (si) { if (si) cercaCanzoni(true); }).catch(function () {});
	}
})();
