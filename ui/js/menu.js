/* StarVoice - menu principale */
(function () {
	'use strict';
	var $ = function (id) { return document.getElementById(id); };
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var json = function (k, d) { try { return JSON.parse(leggi(k, '')) || d; } catch (e) { return d; } };
	var num = function (n) { return Number(n).toLocaleString((window.SV_LOCALE || 'it-IT')); };
	var bip = function (t) { if (window.SV) window.SV.bip(t); };

	if (leggi('svGuidaFatta', '') !== '1') { location.replace('guida.html'); return; }

	/* ---------- riassunto: canzoni, video, record ---------- */
	var canzoni = json('svLibreria', []), stat = json('svStat', {});
	if (!canzoni.length && window.SV) window.SV.leggiLibreria().then(function (l) { if (l.length && !canzoni.length) { canzoni = l; riassunto(); } });
	function riassunto() {
	var conVideo = canzoni.filter(function (c) { return c.video; }).length, duetti = canzoni.filter(function (c) { return c.duetto; }).length;
	var nomi = Object.keys(stat).sort(function (a, b) { return stat[b].migliore - stat[a].migliore; });
	$('nCanzoni').textContent = canzoni.length ? num(canzoni.length) + ' canzoni pronte' : 'Scegli la cartella delle canzoni';
	if (nomi.length) $('migliore').textContent = '🥇 ' + nomi[0] + ' · ' + num(stat[nomi[0]].migliore);
	var r = '';
	if (canzoni.length) r += '<span><b>' + num(canzoni.length) + '</b> canzoni</span><span><b>' + num(conVideo) + '</b> con video</span><span><b>' + num(duetti) + '</b> duetti</span>';
	if (nomi.length) r += '<span><b>' + nomi.length + '</b> ' + (nomi.length === 1 ? 'cantante' : 'cantanti') + '</span>';
	$('riassunto').innerHTML = r;
	}
	riassunto();
	/* all'avvio del programma ricontrolla le cartelle in silenzio (le canzoni aggiunte compaiono da sole) */
	var cartelle = json('svCartelle', []), giaCercate = false;
	try { giaCercate = sessionStorage.getItem('svScansione') === '1'; } catch (e) {}
	if (cartelle.length && !giaCercate && window.__TAURI__) window.__TAURI__.core.invoke('cerca_canzoni', { cartelle: cartelle }).then(function (l) {
		canzoni = l || [];
		window.SV.salvaLibreria(canzoni); try { sessionStorage.setItem('svScansione', '1'); } catch (e) {}
		riassunto();
	});

	/* ---------- spiegazione in basso, come nelle console ---------- */
	function descrivi(el) { $('descrizione').textContent = (el && el.getAttribute('data-desc')) || 'Scegli cosa fare.'; }
	function gruppo() { return $('impostazioni').hidden ? $('principale') : $('impostazioni'); }
	function riquadri() { return Array.prototype.slice.call(gruppo().querySelectorAll('.riquadro')); }
	document.addEventListener('focusin', function (e) { var t = e.target.closest('.riquadro'); if (t) { descrivi(t); bip('muovi'); } });
	document.addEventListener('mouseover', function (e) { var t = e.target.closest('.riquadro'); if (t && t !== document.activeElement) t.focus({ preventScroll: true }); });

	/* ---------- frecce: va al riquadro più vicino nella direzione premuta ---------- */
	function sposta(dx, dy) {
		var l = riquadri(), att = document.activeElement;
		if (l.indexOf(att) < 0) { l[0].focus(); return; }
		var a = att.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bd = Infinity;
		l.forEach(function (el) {
			if (el === att) return;
			var b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, vx = bx - ax, vy = by - ay;
			var lungo = dx ? vx * dx : vy * dy; if (lungo <= 4) return;
			var d = lungo + Math.abs(dx ? vy : vx) * 2.2;
			if (d < bd) { bd = d; best = el; }
		});
		if (best) best.focus();
	}
	document.addEventListener('keydown', function (e) {
		if (e.key === 'F1') { e.preventDefault(); bip('scegli'); location.href = 'manuale.html'; return; }
		if ($('comeSiGioca').open || $('finestraEsci').open || $('finestraLingua').open || $('finestraNovita').open) return;
		var k = e.key;
		var suMusica = document.activeElement && document.activeElement.closest && document.activeElement.closest('#musica');
		if (suMusica && (k === 'ArrowRight' || k === 'ArrowLeft')) { e.preventDefault(); volume(window.SV.volumeMusica() + (k === 'ArrowRight' ? 5 : -5)); bip('muovi'); return; }
		if (k === 'ArrowRight') { e.preventDefault(); sposta(1, 0); }
		else if (k === 'ArrowLeft') { e.preventDefault(); sposta(-1, 0); }
		else if (k === 'ArrowDown') { e.preventDefault(); sposta(0, 1); }
		else if (k === 'ArrowUp') { e.preventDefault(); sposta(0, -1); }
		else if (k === 'Escape' && !$('impostazioni').hidden) { e.preventDefault(); mostraImpostazioni(false); }
		else if (k === 'Escape' && !window.SV_TVWEB && !$('finestraEsci').open && !$('finestraLingua').open) { e.preventDefault(); chiediUscita(); }
		else if (k === 'Enter' && document.activeElement && document.activeElement.classList.contains('spento')) bip('indietro');
	});

	/* ---------- effetto 3D e riflesso che segue il mouse ---------- */
	document.addEventListener('pointermove', function (e) {
		var t = e.target.closest && e.target.closest('.riquadro');
		if (!t) return;
		var b = t.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
		t.style.setProperty('--rx', ((0.5 - y) * 7).toFixed(2) + 'deg');
		t.style.setProperty('--ry', ((x - 0.5) * 9).toFixed(2) + 'deg');
		t.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); t.style.setProperty('--my', (y * 100).toFixed(1) + '%');
	});
	document.addEventListener('pointerout', function (e) {
		var t = e.target.closest && e.target.closest('.riquadro');
		if (t && !t.contains(e.relatedTarget)) { t.style.setProperty('--rx', '0deg'); t.style.setProperty('--ry', '0deg'); }
	});

	/* ---------- sottomenu impostazioni ---------- */
	function mostraImpostazioni(on) {
		bip(on ? 'scegli' : 'indietro');
		$('principale').hidden = on; $('impostazioni').hidden = !on;
		riquadri()[0].focus();
	}
	$('apriImpostazioni').onclick = function () { mostraImpostazioni(true); };
	$('chiudiImpostazioni').onclick = function () { mostraImpostazioni(false); };
	function segnaSuoni() { $('suoniStato').textContent = window.SV && window.SV.suoniAttivi() ? 'Accesi' : 'Spenti'; }
	$('suoni').onclick = function () { try { localStorage.setItem('svSuoni', window.SV.suoniAttivi() ? '0' : '1'); } catch (e) {} segnaSuoni(); bip('scegli'); };
	segnaSuoni();
	/* volume della musica da 0 a 100 */
	function segnaMusica() { var v = window.SV ? window.SV.volumeMusica() : 60; $('musicaVol').value = v; $('musicaStato').textContent = v ? v : 'Spenta'; $('musicaVol').style.setProperty('--p', v + '%'); }
	function volume(v) { window.SV.impostaVolumeMusica(v); segnaMusica(); }
	$('musicaVol').addEventListener('input', function () { volume(parseInt(this.value, 10)); });
	segnaMusica();
	/* modalità TV */
	function tvAttiva() { return leggi('svTV', '0') === '1'; }
	function segnaTV() { $('tvStato').textContent = tvAttiva() ? 'Accesa · schermo intero' : 'Spenta'; }
	$('modoTV').onclick = function () { window.SV.tv(!tvAttiva()); segnaTV(); bip('scegli'); };
	segnaTV();
	var tvFatta = false; try { tvFatta = sessionStorage.getItem('svTVavvio') === '1'; sessionStorage.setItem('svTVavvio', '1'); } catch (e) {}
	if (tvAttiva() && !tvFatta && window.SV) window.SV.schermoIntero(true);
	/* spazio usato da convertitore e video convertiti */
	function segnaSpazio() {
		if (!window.__TAURI__) return;
		window.__TAURI__.core.invoke('video_stato', { peso: false }).then(function (s) {
			var mb = function (n) { return n >= 1024 ? (n / 1024).toFixed(1).replace('.', ',') + ' GB' : n + ' MB'; };
			$('spazioStato').textContent = (s.mbConvertitore || s.mbCopie) ? 'Convertitore ' + mb(s.mbConvertitore) + ' · video ' + mb(s.mbCopie) : 'Niente da cancellare';
			$('spazioVideo').dataset.vuoto = (s.mbConvertitore || s.mbCopie) ? '' : '1';
		});
	}
	segnaSpazio();
	$('spazioVideo').onclick = function () { bip('scegli'); location.href = 'spazio.html'; };
	function chiediUscita() { bip('indietro'); $('finestraEsci').showModal(); }
	$('esci').onclick = chiediUscita;
	$('esciNo').onclick = function () { $('finestraEsci').close(); };
	$('esciSi').onclick = function () {
		if (window.SV) window.SV.fermaMusica(true);
		document.body.classList.add('esce');
		setTimeout(function () { window.__TAURI__.core.invoke('esci'); }, 250);
	};
	$('apriAiuto').onclick = function () { bip('scegli'); $('comeSiGioca').showModal(); };
	$('apriGuida').onclick = function () { bip('scegli'); location.href = 'manuale.html'; };
	Array.prototype.forEach.call(document.querySelectorAll('.spento'), function (el) { el.addEventListener('click', function () { bip('indietro'); el.classList.remove('scuoti'); void el.offsetWidth; el.classList.add('scuoti'); }); });

	/* ---------- cielo stellato che si muove piano ---------- */
	var cv = $('stelle'), cx = cv.getContext('2d'), stelle = [], W = 0, H = 0;
	function dimensiona() {
		var dp = window.devicePixelRatio || 1; W = innerWidth; H = innerHeight;
		cv.width = W * dp; cv.height = H * dp; cx.setTransform(dp, 0, 0, dp, 0, 0);
		stelle = []; for (var i = 0; i < Math.round(W * H / 9000); i++) stelle.push({ x: Math.random() * W, y: Math.random() * H, z: Math.random(), f: Math.random() * 6.28 });
	}
	var fermo = matchMedia('(prefers-reduced-motion: reduce)').matches;
	/* cambiare misura svuota la tela: se le stelle sono ferme vanno ridisegnate */
	addEventListener('resize', function () { dimensiona(); if (fermo) cielo(performance.now()); }); dimensiona();
	function cielo(t) {
		cx.clearRect(0, 0, W, H);
		stelle.forEach(function (s) {
			if (!fermo) { s.y -= 0.05 + s.z * 0.18; if (s.y < -4) { s.y = H + 4; s.x = Math.random() * W; } }
			var a = 0.25 + 0.55 * s.z * (0.6 + 0.4 * Math.sin(t / 900 + s.f));
			cx.globalAlpha = a; cx.fillStyle = s.z > 0.85 ? '#ffe9b0' : '#e0d9ff';
			cx.beginPath(); cx.arc(s.x, s.y, 0.5 + s.z * 1.3, 0, 6.28); cx.fill();
		});
		cx.globalAlpha = 1;
		if (!fermo) requestAnimationFrame(cielo);
	}
	requestAnimationFrame(cielo);

	riquadri()[0].focus({ preventScroll: true });
	descrivi(riquadri()[0]);

	// Lingua del programma: finestra con le bandiere
	(function () {
		var el = $('lingua'), fin = $('finestraLingua');
		if (!el || !fin) return;
		var ora = window.SV_LINGUA || 'it';
		var bott = fin.querySelectorAll('.scelta-lingua');
		Array.prototype.forEach.call(bott, function (b) {
			var l = b.getAttribute('data-l');
			if (l === ora) { b.classList.add('attiva'); $('linguaStato').innerHTML = b.innerHTML; }
			b.onclick = function () {
				if (l === ora) { fin.close(); return; }
				try { localStorage.setItem('svLingua', l); } catch (e) {}
				location.replace('index.html?impostazioni=1');
			};
		});
		el.onclick = function () {
			bip('scegli');
			fin.showModal();
			var att = fin.querySelector('.scelta-lingua.attiva') || bott[0];
			att.focus();
		};
		$('linguaChiudi').onclick = function () { fin.close(); };
		fin.addEventListener('keydown', function (e) {
			var i = Array.prototype.indexOf.call(bott, document.activeElement);
			if (i < 0) return;
			if (e.key === 'ArrowDown' || e.key === 'ArrowRight') { e.preventDefault(); bott[(i + 1) % bott.length].focus(); }
			if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') { e.preventDefault(); bott[(i + bott.length - 1) % bott.length].focus(); }
		});
		if (/impostazioni=1/.test(location.search)) {
			setTimeout(function () { mostraImpostazioni(true); el.focus(); }, 50);
		}
	})();

	// Difficoltà per tutti (la stessa che si sceglie prima di cantare)
	(function () {
		var box = $('difficolta'); if (!box) return;
		var bott = box.querySelectorAll('button');
		function segna() { var v = localStorage.getItem('svDiff') || '2'; Array.prototype.forEach.call(bott, function (b) { b.classList.toggle('attivo', b.getAttribute('data-v') === v); }); }
		function imposta(v) {
			try { localStorage.setItem('svDiff', v); for (var i = 0; i < 4; i++) localStorage.setItem('svDiffG' + i, v); } catch (e) {}
			segna(); bip('scegli');
		}
		Array.prototype.forEach.call(bott, function (b) { b.onclick = function (e) { e.stopPropagation(); imposta(b.getAttribute('data-v')); }; });
		box.addEventListener('keydown', function (e) {
			if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
			var ord = ['2', '1', '0'], i = ord.indexOf(localStorage.getItem('svDiff') || '2');
			var j = i + (e.key === 'ArrowRight' ? 1 : -1);
			if (j < 0 || j > 2) return;
			e.preventDefault(); e.stopPropagation(); imposta(ord[j]);
		});
		segna();
	})();

	/* ---------- aggiornamento automatico: StarVoice lo scarica da solo all'avvio, qui si sceglie quando installarlo ---------- */
	(function () {
		var c = window.__TAURI__ && window.__TAURI__.core, ev = window.__TAURI__ && window.__TAURI__.event;
		if (!c) return;
		var T = window.SV_T || function (x) { return x; }, rimandato = false;
		function mostra(s) {
			if (!s || !s.pronto || rimandato) return;
			ultimo = s; $('aggVersione').textContent = s.versione; $('aggiornamento').hidden = false;
		}
		c.invoke('aggiornamento_stato').then(mostra).catch(function () {});
		if (ev) ev.listen('aggiornamento', function (e) { mostra(e.payload); });
		$('aggDopo').onclick = function () { rimandato = true; $('aggiornamento').hidden = true; };
		/* novità: il changelog preso da GitHub, solo le versioni dopo quella installata (anche se ne hai saltate) */
		var ultimo = null;
		function numeri(v) { return String(v || '').replace(/^v/, '').split('.').map(function (n) { return parseInt(n, 10) || 0; }); }
		function dopo(a, b) { var x = numeri(a), y = numeri(b); for (var i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; }
		function esc(t) { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
		function riga(t) { return esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>'); }
		function disegna(md, attuale, nuova) {
			var out = [], dentro = false, lista = false;
			md.split(/\r?\n/).forEach(function (l) {
				var v = l.match(/^##\s+(\d+\.\d+\.\d+)(.*)$/);
				if (v) {
					if (lista) { out.push('</ul>'); lista = false; }
					dentro = (!attuale || dopo(v[1], attuale)) && (!nuova || !dopo(v[1], nuova));
					if (dentro) out.push('<h3>' + esc(v[1] + v[2]) + '</h3>');
					return;
				}
				if (!dentro) return;
				var h = l.match(/^###\s+(.*)$/), p = l.match(/^\s*[-*]\s+(.*)$/);
				if (h) { if (lista) { out.push('</ul>'); lista = false; } out.push('<h4>' + riga(h[1]) + '</h4>'); }
				else if (p) { if (!lista) { out.push('<ul>'); lista = true; } out.push('<li>' + riga(p[1]) + '</li>'); }
			});
			if (lista) out.push('</ul>');
			return out.join('');
		}
		$('aggNovita').onclick = function () {
			var s = ultimo || {};
			if (!s.attuale && window.__TAURI__.app) { window.__TAURI__.app.getVersion().then(function (v) { s.attuale = v; ultimo = s; $('aggNovita').onclick(); }).catch(function () {}); if (!s.provato) { s.provato = true; return; } }
			$('novitaDa').textContent = s.attuale ? T('Dalla versione') + ' ' + s.attuale + ' ' + T('alla') + ' ' + s.versione : '';
			$('novitaTesto').innerHTML = '<p>⏳ ' + esc(T('Carico le novità…')) + '</p>';
			$('finestraNovita').showModal();
			fetch('https://raw.githubusercontent.com/UltraStarItalia/StarVoice/main/docs/CHANGELOG.md', { cache: 'no-store' })
				.then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
				.then(function (md) { var h = disegna(md, s.attuale, s.versione); $('novitaTesto').innerHTML = h || '<p>' + esc(T('Nessuna novità trovata per questa versione.')) + '</p>'; })
				.catch(function () { $('novitaTesto').innerHTML = '<p>' + esc(T('Non riesco a caricare le novità: controlla la connessione a internet.')) + '</p>'; });
		};
		$('novitaAggiorna').onclick = function () { $('finestraNovita').close(); $('aggOra').click(); };
		$('aggOra').onclick = function () {
			var b = this; b.disabled = true; b.textContent = '⏳ ' + T('Installo…');
			c.invoke('aggiornamento_installa').catch(function (e) { b.disabled = false; b.textContent = '⚠️ ' + e; });
		};
	})();
	/* Crea canzone: quante canzoni create aspettano un controllo nell'editor */
	(function () {
		try {
			var n = JSON.parse(localStorage.getItem('svCreaStoria') || '[]').filter(function (x) { return !x.controllata; }).length;
			var t = document.querySelector('a.riquadro[href="crea.html"] small');
			if (n && t) { t.textContent = '⏳ ' + n + ' ' + (window.SV_T || function (x) { return x; })('da controllare'); t.classList.add('da-controllare'); }
		} catch (e) {}
	})();
})();
