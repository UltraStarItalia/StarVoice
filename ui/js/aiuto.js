/* StarVoice - spiegazioni a fumetto, suoni dei menu ed effetti comuni a tutte le pagine */
(function () {
	'use strict';
	/* modalità TV: tutto più grande, per giocare dal divano */
	try { if (localStorage.getItem('svTV') === '1') document.documentElement.classList.add('tv'); } catch (e) {}
	var bolla = null, timer = null, sopra = null;

	/* ogni title="..." diventa una spiegazione a fumetto (più bella e più veloce di quella di sistema) */
	function converti(radice) {
		var el = radice.querySelectorAll ? radice.querySelectorAll('[title]') : [];
		Array.prototype.forEach.call(el, function (e) {
			if (e.tagName === 'svg' || e.closest('svg')) return;
			var t = e.getAttribute('title'); e.removeAttribute('title');
			if (t) e.setAttribute('data-aiuto', t);
		});
		if (radice.hasAttribute && radice.hasAttribute('title')) { radice.setAttribute('data-aiuto', radice.getAttribute('title')); radice.removeAttribute('title'); }
	}
	function crea() {
		bolla = document.createElement('div'); bolla.className = 'bolla'; bolla.setAttribute('role', 'tooltip');
		document.body.appendChild(bolla);
	}
	function mostra(el) {
		var t = el.getAttribute('data-aiuto'); if (!t) return;
		if (!bolla) crea();
		/* "Testo (F)" → il tasto finisce in un riquadro a parte */
		var m = t.match(/^(.*?)\s*\(([^()]{1,14})\)$/), tasto = el.getAttribute('data-tasto') || (m && /^(tasto |[A-Z←→↑↓+−\-]|Spazio|Esc|Invio|barra)/i.test(m[2]) ? m[2] : '');
		var testo = tasto && m ? m[1] : t;
		bolla.innerHTML = '';
		var s = document.createElement('span'); s.textContent = testo; bolla.appendChild(s);
		if (tasto) { var k = document.createElement('kbd'); k.textContent = tasto.replace(/^tasto /i, ''); bolla.appendChild(k); }
		bolla.className = 'bolla';
		var r = el.getBoundingClientRect(), w = Math.min(320, window.innerWidth - 16);
		bolla.style.maxWidth = w + 'px'; bolla.style.left = '0px'; bolla.style.top = '0px';
		var b = bolla.getBoundingClientRect();
		var x = Math.max(8, Math.min(window.innerWidth - b.width - 8, r.left + r.width / 2 - b.width / 2));
		var y = r.top - b.height - 10, giu = false;
		if (y < 8) { y = r.bottom + 10; giu = true; }
		var z = parseFloat(getComputedStyle(document.body).zoom) || 1; /* modalità TV: la pagina è ingrandita */
		bolla.style.left = (x / z) + 'px'; bolla.style.top = (y / z) + 'px';
		bolla.style.setProperty('--freccia', Math.max(12, Math.min(b.width - 12, r.left + r.width / 2 - x)) + 'px');
		bolla.classList.toggle('giu', giu);
		requestAnimationFrame(function () { bolla.classList.add('vista'); });
	}
	function nascondi() { clearTimeout(timer); sopra = null; if (bolla) bolla.classList.remove('vista'); }
	document.addEventListener('mouseover', function (e) {
		var el = e.target.closest && e.target.closest('[data-aiuto]');
		if (el === sopra) return;
		nascondi(); if (!el) return;
		sopra = el; timer = setTimeout(function () { if (sopra === el) mostra(el); }, 380);
	});
	document.addEventListener('focusin', function (e) {
		var el = e.target.closest && e.target.closest('[data-aiuto]');
		if (el && e.target.matches(':focus-visible')) { nascondi(); sopra = el; timer = setTimeout(function () { mostra(el); }, 250); }
	});
	document.addEventListener('focusout', nascondi);
	document.addEventListener('mousedown', nascondi);
	document.addEventListener('scroll', nascondi, true);
	document.addEventListener('keydown', function (e) { if (e.key === 'Escape') nascondi(); });

	/* suoni leggeri dei menu, fatti al momento (niente file) */
	var actx = null;
	function suoniAttivi() { try { return localStorage.getItem('svSuoni') !== '0'; } catch (e) { return true; } }
	function bip(tipo) {
		if (!suoniAttivi()) return;
		try {
			if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
			var t = actx.currentTime, o = actx.createOscillator(), g = actx.createGain();
			var f = tipo === 'scegli' ? [660, 990] : tipo === 'indietro' ? [520, 330] : [880, 880];
			o.type = 'sine'; o.frequency.setValueAtTime(f[0], t); o.frequency.exponentialRampToValueAtTime(f[1], t + 0.09);
			g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(tipo === 'muovi' ? 0.035 : 0.06, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + (tipo === 'muovi' ? 0.07 : 0.16));
			o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + 0.2);
		} catch (e) {}
	}

	/* suoni anche fuori dal menu: muoversi con la tastiera e confermare */
	document.addEventListener('focusin', function (e) {
		var t = e.target;
		if (!t || !t.matches || !t.matches(':focus-visible') || t.closest('.riquadri')) return;
		if (/^(BUTTON|A|INPUT|SELECT|TEXTAREA|SUMMARY)$/.test(t.tagName) || t.tabIndex >= 0) bip('muovi');
	});
	document.addEventListener('click', function (e) {
		var b = e.target.closest && e.target.closest('button,summary,.spunta');
		if (!b || b.disabled || b.closest('.riquadri') || b.hasAttribute('data-muto')) return;
		bip('scegli');
	});

	/* tornare indietro: Esc, Backspace o Maiusc premuto da solo */
	function indietro() { if (window.SVtendina && SVtendina.chiudi(true)) return; bip('indietro'); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
	var soloMaiusc = false;
	document.addEventListener('keydown', function (e) {
		var campo = e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'checkbox' && e.target.type !== 'range';
		soloMaiusc = e.key === 'Shift' && !e.repeat && !campo && !document.body.classList.contains('pag-editor');
		if (e.key === 'Backspace' && !campo) { e.preventDefault(); if (window.SVtendina && SVtendina.aperta()) { SVtendina.chiudi(true); return; } indietro(); }
	}, true);
	document.addEventListener('keyup', function (e) { if (e.key === 'Shift' && soloMaiusc) { soloMaiusc = false; indietro(); } });
	document.addEventListener('pointerdown', function () { soloMaiusc = false; }, true);

	/* frecce: passano al pulsante più vicino in quella direzione (anche col joypad) */
	function visibile(el) { if (!el.offsetParent && getComputedStyle(el).position !== 'fixed') return false; var r = el.getBoundingClientRect(); return r.width > 2 && r.height > 2; }
	function focalizzabili() {
		var aperta = document.querySelector('dialog[open]'), radice = aperta || document;
		return Array.prototype.filter.call(radice.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),summary,[tabindex="0"]'), function (el) { return el.tabIndex >= 0 && !el.classList.contains('no-frecce') && visibile(el); });
	}
	function spostaFuoco(dx, dy) {
		var l = focalizzabili(), att = document.activeElement;
		if (!l.length) return;
		if (l.indexOf(att) < 0) { l[0].focus(); l[0].scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return; }
		var a = att.getBoundingClientRect(), ax = a.left + a.width / 2, ay = a.top + a.height / 2, best = null, bd = Infinity;
		l.forEach(function (el) {
			if (el === att) return;
			var b = el.getBoundingClientRect(), bx = b.left + b.width / 2, by = b.top + b.height / 2, vx = bx - ax, vy = by - ay;
			var lungo = dx ? vx * dx : vy * dy; if (lungo <= 4) return;
			var d = lungo + Math.abs(dx ? vy : vx) * 2.5;
			if (d < bd) { bd = d; best = el; }
		});
		if (best) { best.focus(); best.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
	}
	window.addEventListener('keydown', function (e) {
		if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
		var dir = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
		if (!dir) return;
		var b = document.body.classList;
		if (b.contains('pag-canto') || b.contains('pag-editor') || b.contains('pag-menu')) return;
		var t = e.target;
		if (t && t.tagName === 'TEXTAREA') return;
		if (t && t.tagName === 'INPUT' && /^(text|search|number|range|email|)$/.test(t.type || '') && dir[0] !== 0) return; /* nei campi di testo ← → muovono il cursore */
		if (t && t.tagName === 'SELECT') return;
		e.preventDefault(); spostaFuoco(dir[0], dir[1]); bip('muovi');
	});

	/* joypad (Xbox, PlayStation e simili): croce o levetta = frecce, A = conferma, B = indietro, Start = pausa */
	var padAttivo = false, padStato = {}, padTimer = {};
	function premi(tasto) {
		var el = document.activeElement && document.activeElement !== document.body ? document.activeElement : document;
		if (tasto === 'Conferma') {
			if (el !== document && el.matches && el.matches('button,a[href],summary,input[type=checkbox],input[type=radio],[tabindex="0"]')) { el.click(); return; }
			tasto = 'Enter';
		}
		if (tasto === 'Indietro') { indietro(); return; }
		el.dispatchEvent(new KeyboardEvent('keydown', { key: tasto, bubbles: true, cancelable: true }));
	}
	function leggiPad() {
		var pads = navigator.getGamepads ? navigator.getGamepads() : [];
		var p = null; for (var i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected) { p = pads[i]; break; }
		if (!p) { padAttivo = false; return; }
		var btn = function (n) { return p.buttons[n] && p.buttons[n].pressed; }, ax = p.axes || [0, 0];
		var comandi = {
			ArrowUp: btn(12) || ax[1] < -0.55, ArrowDown: btn(13) || ax[1] > 0.55, ArrowLeft: btn(14) || ax[0] < -0.55, ArrowRight: btn(15) || ax[0] > 0.55,
			Conferma: btn(0), Indietro: btn(1), ' ': btn(9), PageUp: btn(4), PageDown: btn(5), F11: btn(8) && btn(9)
		};
		var ora = performance.now();
		Object.keys(comandi).forEach(function (k) {
			if (comandi[k]) {
				var ripete = /^Arrow|^Page/.test(k);
				if (!padStato[k]) { padStato[k] = true; premi(k); padTimer[k] = ora + 380; }
				else if (ripete && ora >= padTimer[k]) { premi(k); padTimer[k] = ora + 110; }
			} else padStato[k] = false;
		});
		requestAnimationFrame(leggiPad);
	}
	window.addEventListener('gamepadconnected', function (e) {
		if (!padAttivo) { padAttivo = true; requestAnimationFrame(leggiPad); }
		var t = document.getElementById('toast');
		if (t) { t.textContent = '🎮 Joypad collegato: croce per muoverti, A per scegliere, B per tornare indietro, Start per la pausa.'; t.hidden = false; setTimeout(function () { t.hidden = true; }, 5000); }
	});
	setTimeout(function () { var pads = navigator.getGamepads ? navigator.getGamepads() : []; for (var i = 0; i < pads.length; i++) if (pads[i] && pads[i].connected && !padAttivo) { padAttivo = true; requestAnimationFrame(leggiPad); } }, 500);

	/* musica di sottofondo del menu: suonata al momento, niente file e niente diritti */
	var M = null;
	function volumeMusica() {
		try { var v = localStorage.getItem('svMusicaVol'); if (v === null) return localStorage.getItem('svMusica') === '0' ? 0 : 60; return Math.max(0, Math.min(100, parseInt(v, 10) || 0)); } catch (e) { return 60; }
	}
	function musicaAttiva() { return volumeMusica() > 0; }
	function guadagno() { return 0.9 * volumeMusica() / 100; }
	function avviaMusica() {
		if (M || !musicaAttiva()) return;
		try { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
		var c = actx, master = c.createGain(), comp = c.createDynamicsCompressor(), eco = c.createDelay(1.5), retro = c.createGain(), filtroEco = c.createBiquadFilter();
		master.gain.value = 0.0001; master.connect(comp); comp.connect(c.destination);
		var bpm = 84, b = 60 / bpm;
		eco.delayTime.value = b * 0.75; retro.gain.value = 0.38; filtroEco.type = 'lowpass'; filtroEco.frequency.value = 2400;
		eco.connect(filtroEco); filtroEco.connect(retro); retro.connect(eco); filtroEco.connect(master);
		var ACC = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 60], [55, 59, 62, 67]]; /* Lam7 Fa7+ Do Sol */
		var ARP = [0, 1, 2, 3, 2, 1, 2, 3];
		var hz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
		var t0; try { t0 = parseFloat(sessionStorage.getItem('svMusicaT0')); } catch (e) {}
		if (!t0) { t0 = Date.now(); try { sessionStorage.setItem('svMusicaT0', t0); } catch (e) {} }
		var battuta = Math.ceil((Date.now() - t0) / 1000 / (b / 2)), base = c.currentTime + 0.1 - ((Date.now() - t0) / 1000 % (b / 2));
		function suona(tipo, nota, t, dur, vol) {
			if (!(t >= c.currentTime)) return; /* nota già passata (succede appena si apre la pagina) */
			var o = c.createOscillator(), g = c.createGain();
			if (tipo === 'pad') {
				var o2 = c.createOscillator(), f = c.createBiquadFilter();
				o.type = o2.type = 'sawtooth'; o.frequency.value = hz(nota); o2.frequency.value = hz(nota); o2.detune.value = 9; o.detune.value = -7;
				f.type = 'lowpass'; f.frequency.value = 850; f.Q.value = 0.4;
				o.connect(f); o2.connect(f); f.connect(g);
				g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 1.6); g.gain.setValueAtTime(vol, t + dur - 1.2); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.8);
				o2.start(t); o2.stop(t + dur + 1);
			} else {
				o.type = tipo === 'basso' ? 'sine' : 'triangle'; o.frequency.value = hz(nota); o.connect(g);
				g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
				if (tipo === 'arp') g.connect(eco);
			}
			g.connect(master); o.start(t); o.stop(t + dur + 1);
		}
		var prossima = battuta, timer = setInterval(function () {
			while (base + (prossima - battuta) * b / 2 < c.currentTime + 0.6) {
				var t = base + (prossima - battuta) * b / 2, ottavo = prossima % 16, acc = ACC[Math.floor(prossima / 16) % ACC.length];
				if (ottavo === 0) acc.forEach(function (n) { suona('pad', n, t, b * 8, 0.018); });
				if (ottavo % 4 === 0) suona('basso', acc[0] - 12, t, b * 1.6, 0.09);
				suona('arp', acc[ARP[ottavo % 8]] + 12 + (ottavo >= 8 ? 12 : 0) * (prossima % 64 >= 32 ? 1 : 0), t, 0.32, 0.028);
				prossima++;
			}
		}, 120);
		if (c.state === 'suspended') c.resume();
		master.gain.setTargetAtTime(guadagno(), c.currentTime + 0.05, 0.8);
		M = { master: master, timer: timer };
	}
	function fermaMusica(subito) {
		if (!M) return;
		var m = M; M = null;
		m.master.gain.setTargetAtTime(0.0001, actx.currentTime, subito ? 0.04 : 0.4);
		setTimeout(function () { clearInterval(m.timer); m.master.disconnect(); }, subito ? 300 : 2000);
	}
	/* se il sistema blocca l'audio finché non tocchi qualcosa, riparte al primo tasto o clic */
	/* F11: schermo intero della finestra, ovunque */
	function schermoIntero(attivo) { if (window.__TAURI__) return window.__TAURI__.core.invoke('schermo_intero', { attivo: attivo === undefined ? null : attivo }); return Promise.resolve(false); }
	/* F11 o Alt+Invio: schermo intero (come nei giochi) */
	document.addEventListener('keydown', function (e) { if (e.key === 'F11' || (e.key === 'Enter' && e.altKey)) { e.preventDefault(); e.stopPropagation(); schermoIntero(); } }, true);
	var statoAudioScritto = false;
	function scrivi(livello, testo) { var c_ = window.__TAURI__ && window.__TAURI__.core; if (c_) c_.invoke('log_scrivi', { livello: livello, testo: (location.pathname.split('/').pop() || 'index.html') + ': ' + testo }).catch(function () {}); }
	function sblocca() {
		if (actx && actx.state === 'suspended') actx.resume().then(function () {
			/* una volta per pagina: se l'audio resta fermo lo scrivo nel log, aiuta a capire chi non sente niente */
			if (!statoAudioScritto && actx.state !== 'running') { statoAudioScritto = true; scrivi('AVVISO', 'audio fermo dopo il clic (stato ' + actx.state + ', ' + actx.sampleRate + ' Hz)'); }
		}).catch(function (e) { if (!statoAudioScritto) { statoAudioScritto = true; scrivi('AVVISO', 'audio non si sblocca: ' + e); } });
	}
	document.addEventListener('keydown', sblocca, true); document.addEventListener('pointerdown', sblocca, true);

	/* onda luminosa dove clicchi su un pulsante */
	document.addEventListener('pointerdown', function (e) {
		var el = e.target.closest && e.target.closest('button,.primario,.pulsante,.riquadro,.secondario,.playlist-btn,.caso');
		if (!el || el.disabled) return;
		var r = el.getBoundingClientRect(), o = document.createElement('i');
		var zz = parseFloat(getComputedStyle(document.body).zoom) || 1; o.className = 'onda'; o.style.left = ((e.clientX - r.left) / zz) + 'px'; o.style.top = ((e.clientY - r.top) / zz) + 'px';
		if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
		el.classList.add('con-onda'); el.appendChild(o);
		setTimeout(function () { o.remove(); }, 650);
	});

	/* uscita morbida quando si cambia pagina */
	document.addEventListener('click', function (e) {
		var a = e.target.closest && e.target.closest('a[href]');
		if (!a || e.defaultPrevented || a.target || e.ctrlKey || e.metaKey) return;
		var h = a.getAttribute('href');
		if (!h || h.charAt(0) === '#' || /^(https?:|mailto:)/.test(h)) return;
		e.preventDefault(); bip('scegli'); fermaMusica(true); document.body.classList.add('esce');
		setTimeout(function () { location.href = a.href; }, 160);
	});

	function avvia() {
		converti(document.body);
		new MutationObserver(function (lista) {
			lista.forEach(function (m) {
				if (m.type === 'attributes') { if (m.target.getAttribute('title')) converti(m.target); }
				else m.addedNodes.forEach(function (n) { if (n.nodeType === 1) converti(n); });
			});
		}).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['title'] });
	}
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', avvia); else avvia();
	/* elenco delle canzoni: su file (sempre) e, se ci sta, anche nella memoria veloce del browser */
	function compatta(l) {
		return l.map(function (c) { var o = {}; Object.keys(c).forEach(function (k) { var v = c[k]; if (v !== '' && v !== null && v !== false && v !== 0 && v !== undefined) o[k] = v; }); o.titolo = c.titolo || ''; o.artista = c.artista || ''; return o; });
	}
	/* Canzoni spostate (per esempio il disco esterno da G: a E:, o la cartella rinominata): record, preferiti,
	   playlist e statistiche sono legati al percorso del .txt. Dopo ogni ricerca delle canzoni, i percorsi che non
	   esistono più vengono ricollegati alla canzone con la stessa coda «Cartella\File.txt» (se ce n'è una sola). */
	function coda2(p) { var a = String(p).replace(/\\/g, '/').toLowerCase().split('/'); return a.slice(-2).join('/'); }
	function ricollegaPercorsi(l) {
		try {
			if (!l || !l.length) return 0;
			var esiste = {}, perCoda = {};
			l.forEach(function (c) { if (!c.percorso) return; esiste[c.percorso] = 1; var k = coda2(c.percorso); perCoda[k] = perCoda[k] ? '?' : c.percorso; });
			var RE = /[A-Za-z]:(?:\\{1,4}|\/)[^"\n\r]*?\.txt|\/(?:[^"\/\n\r]+\/)+[^"\/\n\r]*?\.txt/gi, mappa = {}, n = 0, i, k;
			function senzaEscape(x) { var y = x; while (/\\\\/.test(y)) y = y.replace(/\\\\/g, '\\'); return y; }
			function guarda(t) {
				(String(t).match(RE) || []).forEach(function (m) {
					var vero = senzaEscape(m);
					if (esiste[vero] || mappa[vero] !== undefined) return;
					var nuovo = perCoda[coda2(vero)];
					mappa[vero] = nuovo && nuovo !== '?' ? nuovo : null;
				});
			}
			var chiavi = [];
			for (i = 0; i < localStorage.length; i++) { k = localStorage.key(i); if (k && k.indexOf('sv') === 0 && k !== 'svLibreria') chiavi.push(k); }
			chiavi.forEach(function (k) { guarda(k); guarda(localStorage.getItem(k)); });
			var coppie = Object.keys(mappa).filter(function (v) { return mappa[v]; });
			if (!coppie.length) return 0;
			/* il percorso può comparire scritto così com'è o dentro JSON (anche JSON dentro JSON): sostituisco tutte le forme */
			function forme(p) { var a = [p], j = p; for (var x = 0; x < 3; x++) { j = JSON.stringify(j).slice(1, -1); if (a.indexOf(j) < 0) a.push(j); } return a; }
			function sostituisci(t) {
				coppie.forEach(function (v) { var fv = forme(v), fn = forme(mappa[v]); for (var x = fv.length - 1; x >= 0; x--) t = t.split(fv[x]).join(fn[x]); });
				return t;
			}
			chiavi.forEach(function (k) {
				var v = localStorage.getItem(k), nk = sostituisci(k), nv = sostituisci(v);
				if (nk === k && nv === v) return;
				if (nk !== k) { if (localStorage.getItem(nk) === null) localStorage.setItem(nk, nv); localStorage.removeItem(k); }
				else localStorage.setItem(k, nv);
				n++;
			});
			if (n && window.__TAURI__) window.__TAURI__.core.invoke('log_scrivi', { livello: 'INFO', testo: 'Canzoni spostate: ricollegati ' + coppie.length + ' percorsi (record, preferiti, playlist)' }).catch(function () {});
			return n;
		} catch (e) { return 0; }
	}
	function salvaLibreria(l) {
		ricollegaPercorsi(l);
		var testo = JSON.stringify(compatta(l || []));
		if (window.__TAURI__) window.__TAURI__.core.invoke('libreria_scrivi', { testo: testo }).catch(function () {});
		try { localStorage.setItem('svLibreria', testo); } catch (e) { try { localStorage.removeItem('svLibreria'); } catch (e2) {} }
	}
	function leggiLibreria() {
		var l = null; try { l = JSON.parse(localStorage.getItem('svLibreria') || 'null'); } catch (e) {}
		if (l && l.length) return Promise.resolve(l);
		if (!window.__TAURI__) return Promise.resolve(l || []);
		return window.__TAURI__.core.invoke('libreria_leggi').then(function (t) { try { return JSON.parse(t) || []; } catch (e) { return []; } }, function () { return []; });
	}
	window.SV = { salvaLibreria: salvaLibreria, leggiLibreria: leggiLibreria, ricollegaPercorsi: ricollegaPercorsi, bip: bip, suoniAttivi: suoniAttivi, musica: avviaMusica, fermaMusica: fermaMusica, musicaAttiva: musicaAttiva,
		volumeMusica: volumeMusica, schermoIntero: schermoIntero,
		tv: function (on) { try { localStorage.setItem('svTV', on ? '1' : '0'); } catch (e) {} document.documentElement.classList.toggle('tv', on); return schermoIntero(on); },
		impostaVolumeMusica: function (v) {
			v = Math.max(0, Math.min(100, Math.round(v)));
			try { localStorage.setItem('svMusicaVol', String(v)); } catch (e) {}
			if (v === 0) fermaMusica();
			else if (!M) avviaMusica();
			else M.master.gain.setTargetAtTime(guadagno(), actx.currentTime, 0.08);
			return v;
		} };
	if (document.body && document.body.hasAttribute('data-musica')) avviaMusica();
})();

/* ---------- telefono come microfono: parti comuni a tutte le pagine ---------- */
(function () {
	'use strict';
	var FRASI = ['Usa questo telefono come microfono per StarVoice.', 'Tocca per iniziare', 'Quando il telefono lo chiede, permetti il microfono. Tieni lo schermo acceso.',
		'punti', 'Troppo basso', 'Troppo alto', 'Telefono', 'Collegato', 'Inquadra di nuovo il codice QR nel programma.', 'Ci sono già 4 telefoni collegati.',
		'Non collegato: riprovo…', 'Questo browser non può usare il microfono. Prova con Chrome o Safari aggiornati.', 'Mi collego…',
		'Il microfono è bloccato: permettilo nelle impostazioni del browser per questa pagina, poi ricarica.', 'Aspetto che inizi una canzone…',
		'Solo canzoni e telecomando', 'Microfono', 'Canzoni', 'Telecomando', 'Cerca una canzone', 'Titolo o artista…', 'In coda', 'La coda è vuota: aggiungi una canzone con il +.',
		'Muoviti nei menu di StarVoice come con le frecce della tastiera.', 'Indietro', 'Pausa', 'Nessuna canzone trovata.', 'Chi la canta?', 'Chiunque'];
	function invoke() { var c = window.__TAURI__ && window.__TAURI__.core; return c ? c.invoke.apply(c, arguments) : Promise.reject('no tauri'); }
	function T(s) { return window.SV_T ? window.SV_T(s) : s; }
	var S = window.SVtelefono = {
		testi: function () {
			var o = { __note: window.SV_NOTE || null, __lingua: (window.SV_LOCALE || 'it').slice(0, 2) };
			FRASI.forEach(function (f) { o[f] = T(f); });
			return o;
		},
		avvia: function () { return invoke('telefono_avvia', { testi: S.testi() }).then(function (r) { try { localStorage.setItem('svTelefonoUsato', '1'); } catch (e) {} S.mandaCoda(); return r; }); },
		/* "telefono:2" → 2 */
		posto: function (dev) { var m = /^telefono:(\d)$/.exec(dev || ''); return m ? parseInt(m[1], 10) : 0; },
		usato: function () { try { return /telefono:/.test(localStorage.getItem('svMicrofoni') || ''); } catch (e) { return false; } },
		/* un telefono scelto prima ma non collegato adesso resta nella tendina */
		opzioneMancante: function (dispositivi, dev) {
			var p = S.posto(dev);
			if (!p || dispositivi.some(function (d) { return d.id === dev; })) return '';
			return '<option value="' + dev + '" selected>📱 ' + T('Telefono') + ' ' + p + ' (' + T('non collegato') + ')</option>';
		},
		stato: function (posto, st) { if (posto) invoke('telefono_stato', { posto: posto, stato: st }).catch(function () {}); },
		/* coda delle canzoni e nomi dei cantanti, per il telefono usato come telecomando */
		mandaCoda: function () {
			var coda = [], nomi = [], k = 1;
			try { coda = JSON.parse(localStorage.getItem('svCoda') || '[]') || []; nomi = JSON.parse(localStorage.getItem('svNomi') || '[]') || []; k = parseInt(localStorage.getItem('svGiocatori') || '1', 10) || 1; } catch (e) {}
			var cantanti = []; for (var i = 0; i < Math.max(k, nomi.filter(Boolean).length); i++) cantanti.push((nomi[i] || '').trim() || T('Giocatore') + ' ' + (i + 1));
			invoke('telefono_coda', { coda: { coda: coda.map(function (x) { return { n: x.n, chi: x.chi || null }; }), cantanti: cantanti } }).catch(function () {});
		},
		ritardo: function () { var v = 100; try { v = parseInt(localStorage.getItem('svRitardoTel') || '100', 10); } catch (e) {} return isNaN(v) ? 100 : v; }
	};
	/* se un giocatore usa il telefono, il collegamento parte subito: così il telefono si ricollega da solo */
	var usatoPrima = false; try { usatoPrima = localStorage.getItem('svTelefonoUsato') === '1'; } catch (e) {}
	if (S.usato() || usatoPrima) S.avvia().catch(function () {});
	/* dal telefono: una canzone da mettere in coda */
	var ev = window.__TAURI__ && window.__TAURI__.event;
	if (ev) ev.listen('telefono-coda', function (e) {
		var v = e.payload || {}, coda = [];
		try { coda = JSON.parse(localStorage.getItem('svCoda') || '[]') || []; } catch (er) {}
		if (v.p) {
			if (v.togli) coda = coda.filter(function (x) { return x.p !== v.p; });
			else if (!coda.some(function (x) { return x.p === v.p; })) coda.push({ p: v.p, n: v.n || v.p, chi: v.chi || undefined });
			try { localStorage.setItem('svCoda', JSON.stringify(coda)); } catch (er) {}
			S.mandaCoda();
			window.dispatchEvent(new CustomEvent('sv-coda'));
			if (!v.togli) avvisoTelefono('📱 ' + T('In coda:') + ' ' + (v.n || '') + (v.chi ? ' — 🎤 ' + v.chi : ''));
		}
	});
	/* dal telefono: un tasto del telecomando, come se fosse la tastiera */
	/* Gioca sulla TV: quando la TV si collega, il PC mostra la pagina della TV e lascia stare i microfoni */
	if (ev && !window.SV_TVWEB) ev.listen('tv-collegata', function () {
		if (!/tv\.html$/.test(location.pathname)) location.href = 'tv.html';
	});
	var TASTI = { su: 'ArrowUp', giu: 'ArrowDown', sinistra: 'ArrowLeft', destra: 'ArrowRight', indietro: 'Escape', pausa: ' ' };
	if (ev) ev.listen('telefono-tasto', function (e) {
		var t = e.payload, el = document.activeElement && document.activeElement !== document.body ? document.activeElement : document.body;
		if (t === 'invio') {
			if (el !== document.body && /^(BUTTON|A|SUMMARY)$/.test(el.tagName)) { el.click(); return; }
			premi(el, 'Enter'); return;
		}
		if (t === 'pausa' && document.getElementById('pausa')) { document.getElementById('pausa').click(); return; }
		if (TASTI[t]) premi(el, TASTI[t]);
	});
	function premi(el, key) {
		var o = { key: key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true };
		var d = new KeyboardEvent('keydown', o);
		if (el.dispatchEvent(d) && /^Arrow/.test(key) && el === document.body) {
			/* niente era selezionato: seleziona il primo elemento che si può scegliere */
			var primo = document.querySelector('.riquadro:not([hidden]), .carta a.tit, button:not([disabled]):not([hidden])');
			if (primo) primo.focus();
		}
		el.dispatchEvent(new KeyboardEvent('keyup', o));
	}
	function avvisoTelefono(t) {
		var a = document.createElement('div'); a.className = 'avviso-telefono'; a.setAttribute('data-no-traduci', ''); a.textContent = t;
		document.body.appendChild(a); setTimeout(function () { a.classList.add('via'); }, 3000); setTimeout(function () { a.remove(); }, 3600);
	}
	/* tiene la coda aggiornata anche sul telefono */
	window.addEventListener('storage', function (e) { if (e.key === 'svCoda' || e.key === 'svNomi') S.mandaCoda(); });
	if (usatoPrima || S.usato()) setTimeout(S.mandaCoda, 500);
})();

/* ---------- registro (log): gli errori delle pagine finiscono nel file di log, per l'assistenza ---------- */
(function () {
	'use strict';
	var c = window.__TAURI__ && window.__TAURI__.core;
	if (!c) return;
	var pagina = (location.pathname.split('/').pop() || 'index.html').replace(/^t-/, '');
	var visti = {}, quanti = 0;
	function scrivi(livello, testo) {
		/* niente doppioni e al massimo 30 righe per pagina, così un errore ripetuto non riempie il file */
		if (visti[testo] || quanti > 30) return;
		visti[testo] = 1; quanti++;
		c.invoke('log_scrivi', { livello: livello, testo: pagina + ': ' + testo }).catch(function () {});
	}
	window.SVlog = scrivi;
	window.addEventListener('error', function (e) {
		if (e.target && e.target !== window && e.target.tagName) { if (!/^(SCRIPT|LINK)$/.test(e.target.tagName)) return; scrivi('PAGINA', 'non carica ' + e.target.tagName.toLowerCase() + ' ' + String(e.target.src || e.target.href || '').split('/').pop()); return; }
		scrivi('PAGINA', (e.message || 'errore') + ' (' + String(e.filename || '').split('/').pop() + ':' + (e.lineno || 0) + ')');
	}, true);
	window.addEventListener('unhandledrejection', function (e) {
		var r = e.reason; scrivi('PAGINA', 'operazione non riuscita: ' + (r && r.message ? r.message : String(r)));
	});
})();

/* ---------- canzoni nuove senza riavviare: il programma osserva le cartelle delle canzoni ---------- */
(function () {
	'use strict';
	var c = window.__TAURI__ && window.__TAURI__.core;
	if (!c) return;
	var cartelle = []; try { cartelle = JSON.parse(localStorage.getItem('svCartelle') || '[]') || []; } catch (e) {}
	if (cartelle.length) c.invoke('osserva_cartelle', { cartelle: cartelle }).catch(function () {});
})();
