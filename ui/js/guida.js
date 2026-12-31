/* StarVoice - prima configurazione guidata */
(function () {
	'use strict';
	var T = window.__TAURI__, invoke = T.core.invoke, ascolta = T.event.listen;
	var $ = function (id) { return document.getElementById(id); };
	var tutti = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	var json = function (k, d) { try { return JSON.parse(leggi(k, '')) || d; } catch (e) { return d; } };
	var clamp = function (x, a, b) { return x < a ? a : (x > b ? b : x); };
	var NOMI_NOTE = window.SV_NOTE || ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
	var COLORI = ['#34d399', '#60a5fa', '#f472b6', '#fb923c'];
	function avviso(t) { var el = $('toast'); el.textContent = t; el.hidden = false; setTimeout(function () { el.hidden = true; }, 7000); }

	/* ---------- passi ---------- */
	function vai(n) {
		tutti('.passo').forEach(function (p) { p.hidden = p.getAttribute('data-passo') !== String(n); });
		tutti('#passi li').forEach(function (li, i) { li.classList.toggle('attivo', i === n - 1); li.classList.toggle('fatto', i < n - 1); });
		if (n >= 2) avviaMicrofoni();
		window.scrollTo({ top: 0, behavior: 'smooth' }); /* ogni passo riparte dall'alto */
	}
	tutti('[data-vai]').forEach(function (b) { b.onclick = function () { vai(parseInt(b.getAttribute('data-vai'), 10)); }; });
	var passo = function () { var p = tutti('.passo').filter(function (x) { return !x.hidden; })[0]; return p ? parseInt(p.getAttribute('data-passo'), 10) : 1; };
	/* Esc (o Maiusc, o Backspace) torna al passo prima; al primo passo torna al menu se la guida era già stata fatta */
	document.addEventListener('keydown', function (e) {
		if (e.key !== 'Escape' || (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName))) return;
		if (document.body.classList.contains('solo-microfoni')) { $('soloMenu').click(); return; }
		if (passo() > 1) vai(passo() - 1);
		else if (leggi('svGuidaFatta', '') === '1') invoke('ferma_microfoni').finally(function () { location.href = 'index.html'; });
	});

	/* ---------- 1. cartella ---------- */
	var cartelle = json('svCartelle', []);
	function mostraCartelle() { $('esitoCartella').textContent = cartelle.length ? '✓ ' + cartelle.join(' · ') : ''; }
	mostraCartelle();
	$('sceltaCartella').onclick = function () {
		T.dialog.open({ directory: true, multiple: false, title: 'Scegli la cartella delle canzoni UltraStar' }).then(function (c) {
			if (!c) return;
			if (cartelle.indexOf(c) < 0) cartelle.push(c);
			scrivi('svCartelle', JSON.stringify(cartelle));
			mostraCartelle();
			$('esitoCartella').textContent += ' — cerco le canzoni…';
			invoke('cerca_canzoni', { cartelle: cartelle }).then(function (l) {
				if (window.SV) window.SV.salvaLibreria(l || []);
				$('esitoCartella').textContent = '✓ ' + cartelle.join(' · ') + ' — trovate ' + (l || []).length + ' canzoni';
			});
		});
	};

	/* ---------- 2. cantanti e microfoni ---------- */
	var quanti = clamp(parseInt(leggi('svGiocatori', '1'), 10) || 1, 1, 4);
	var conf = json('svMicrofoni', []), nomi = json('svNomi', []), dispositivi = [], avviati = false;
	function segnaQuanti() { tutti('#quanti button').forEach(function (b) { b.classList.toggle('attivo', b.getAttribute('data-v') === String(quanti)); }); }
	tutti('#quanti button').forEach(function (b) { b.onclick = function () { quanti = parseInt(b.getAttribute('data-v'), 10); scrivi('svGiocatori', String(quanti)); segnaQuanti(); disegnaRighe(); riavvia(); }; });
	segnaQuanti();
	function opzCanali(dev) {
		var d = dispositivi.filter(function (x) { return x.id === dev; })[0] || dispositivi.filter(function (x) { return x.predefinito; })[0];
		var n = d ? d.canali : 2, o = '<option value="-1">Canale: tutti</option>';
		for (var c = 0; c < n; c++) o += '<option value="' + c + '">Canale ' + (c + 1) + (n === 2 ? (c === 0 ? ' (sinistro)' : ' (destro)') : '') + '</option>';
		return o;
	}
	function disegnaRighe() {
		var cont = $('righeMic'); cont.innerHTML = '';
		for (var i = 0; i < quanti; i++) {
			(function (i) {
				var c = conf[i] || { dispositivo: '', canale: -1 };
				var r = document.createElement('div'); r.className = 'gruppo giocatore';
				r.innerHTML = '<span class="pg" style="--c:' + COLORI[i] + '">🎤</span><input class="nome" maxlength="20" style="--c:' + COLORI[i] + '" placeholder="Giocatore ' + (i + 1) + '" value="' + (nomi[i] || '').replace(/"/g, '') + '">' +
					'<select class="selmic"><option value="">Microfono predefinito</option>' + (window.SVtelefono ? SVtelefono.opzioneMancante(dispositivi, c.dispositivo) : '') + dispositivi.map(function (d) { return '<option value="' + d.id.replace(/"/g, '&quot;') + '"' + (d.id === c.dispositivo ? ' selected' : '') + '>' + d.nome.replace(/</g, '') + (d.canali > 1 ? ' (' + d.canali + ' canali)' : '') + '</option>'; }).join('') + '</select>' +
					'<select class="selcan">' + opzCanali(c.dispositivo) + '</select><span class="livello"><i></i><b class="tacca"></b></span><b class="notalive"></b>';
				cont.appendChild(r);
				r.querySelector('.selcan').value = String(c.canale);
				r.querySelector('.nome').oninput = function () { nomi[i] = this.value; scrivi('svNomi', JSON.stringify(nomi)); };
				r.querySelector('.selmic').onchange = function () { conf[i] = { dispositivo: this.value, canale: -1 }; r.querySelector('.selcan').innerHTML = opzCanali(this.value); salvaConf(); riavvia(); };
				r.querySelector('.selcan').onchange = function () { conf[i] = { dispositivo: (conf[i] || {}).dispositivo || '', canale: parseInt(this.value, 10) }; salvaConf(); riavvia(); };
			})(i);
		}
		mostraTacca();
	}
	function salvaConf() { conf = conf.slice(0, 4); for (var i = 0; i < 4; i++) conf[i] = conf[i] || { dispositivo: '', canale: -1 }; scrivi('svMicrofoni', JSON.stringify(conf)); }
	function assegnazioni() { var a = []; for (var i = 0; i < quanti; i++) { var c = conf[i] || { dispositivo: '', canale: -1 }; a.push({ giocatore: i, dispositivo: c.dispositivo || '', canale: parseInt(c.canale, 10) }); } return a; }
	function riavvia() { if (avviati) invoke('avvia_microfoni', { assegnazioni: assegnazioni() }); }
	function avviaMicrofoni() {
		if (avviati) return;
		avviati = true;
		invoke('elenca_microfoni').then(function (l) { dispositivi = l || []; disegnaRighe(); cercaSingstar(); });
		invoke('avvia_microfoni', { assegnazioni: assegnazioni() });
		invoke('imposta_soglia', { soglia: 0.0005 });
	}
	/* microfoni USB doppi per PlayStation (e simili): blu = canale sinistro, rosso = destro */
	function cercaSingstar() {
		var d = dispositivi.filter(function (x) { return /usbmic|singstar|wireless mic/i.test(x.nome); })[0];
		$('singstarTrovati').hidden = !d;
		if (!d) return;
		$('singstarConfigura').onclick = function () {
			quanti = Math.max(2, quanti); scrivi('svGiocatori', String(quanti)); segnaQuanti();
			conf[0] = { dispositivo: d.id, canale: d.canali > 1 ? 0 : -1 };
			conf[1] = { dispositivo: d.id, canale: d.canali > 1 ? 1 : -1 };
			salvaConf(); disegnaRighe(); riavvia();
			avviso(d.canali > 1 ? 'Fatto: blu = giocatore 1, rosso = giocatore 2. Parla in ognuno per provarli.' : 'Windows vede il microfono con 1 solo canale: apri la guida qui sotto e fai il passo 4 (2 canali).');
		};
	}
	$('singstarGuida').onclick = function () { $('finestraSingstar').showModal(); };
	$('singstarChiudi').onclick = function () { $('finestraSingstar').close(); };
	var raccolta = null, livelli = [0, 0, 0, 0];
	ascolta('voce', function (ev) {
		var ora = performance.now();
		(ev.payload || []).forEach(function (v) {
			livelli[v.g] = Math.max(v.liv, livelli[v.g] * 0.9);
			var r = $('righeMic').children[v.g];
			if (r) {
				r.querySelector('.livello i').style.width = Math.min(100, livelli[v.g] * 500) + '%';
				r.querySelector('.notalive').textContent = v.midi ? NOMI_NOTE[((Math.round(v.midi) % 12) + 12) % 12] : '';
			}
			if (raccolta) raccolta.push({ t: ora, g: v.g, liv: v.liv });
			document.dispatchEvent(new CustomEvent('sv-voce', { detail: v }));
		});
	});
	/* ---------- telefono come microfono ---------- */
	var SV_T = window.SV_T || function (x) { return x; };
	var telUltimo = 0, telVisti = '', telInizio = 0;
	function nomeGiocatore(i) { return (nomi[i] || '').trim() || SV_T('Giocatore') + ' ' + (i + 1); }
	function giocatoreDel(posto) { for (var i = 0; i < quanti; i++) if (conf[i] && conf[i].dispositivo === 'telefono:' + posto) return i; return -1; }
	function disegnaTelefoni(l) {
		var cont = $('telElenco'); cont.innerHTML = '';
		if (!l.length) {
			cont.innerHTML = '<p class="nota">' + SV_T('Nessun telefono collegato per ora.') + '</p>'
				+ (telInizio && Date.now() - telInizio > 30000 ? '<p class="nota avviso-firewall">🛡️ ' + SV_T('Il telefono non riesce ad aprire la pagina? Di solito è il firewall di Windows: se è comparsa la finestra «Sicurezza di Windows», scegli «Consenti». Il telefono deve essere sullo stesso Wi-Fi del PC e la rete del PC deve essere «Privata» (Impostazioni di Windows › Rete e Internet).') + '</p>' : '');
			return;
		}
		l.forEach(function (t) {
			var r = document.createElement('div'); r.className = 'tb-tel' + (t.attivo ? ' on' : '');
			var g = giocatoreDel(t.posto), opz = '<option value="-1">' + SV_T('Nessun giocatore') + '</option>';
			for (var i = 0; i < 4; i++) opz += '<option value="' + i + '"' + (i === g ? ' selected' : '') + '>🎤 ' + nomeGiocatore(i).replace(/</g, '') + '</option>';
			r.innerHTML = '<span class="pallino"></span><b>📱 ' + SV_T('Telefono') + ' ' + t.posto + (t.nome ? ' · ' + t.nome.replace(/</g, '') : '') + '</b><small>' + SV_T(t.attivo ? 'collegato' : 'non collegato') + '</small><select class="tb-chi" title="Chi canta con questo telefono">' + opz + '</select>';
			cont.appendChild(r);
			r.querySelector('select').onchange = function () {
				var i = parseInt(this.value, 10), dev = 'telefono:' + t.posto;
				for (var k = 0; k < 4; k++) if (conf[k] && conf[k].dispositivo === dev) conf[k] = { dispositivo: '', canale: -1 };
				if (i >= 0) { conf[i] = { dispositivo: dev, canale: -1 }; if (i + 1 > quanti) { quanti = i + 1; scrivi('svGiocatori', String(quanti)); segnaQuanti(); } }
				salvaConf(); disegnaRighe(); riavvia(); disegnaTelefoni(l);
			};
		});
	}
	function controllaTelefoni() {
		invoke('telefono_elenco').then(function (l) {
			l = l || [];
			var firma = JSON.stringify(l);
			if (firma === telVisti) return;
			var nuovi = l.filter(function (t) { return t.attivo && telVisti.indexOf('"posto":' + t.posto + ',') < 0; });
			telVisti = firma;
			disegnaTelefoni(l);
			invoke('elenca_microfoni').then(function (d) { dispositivi = d || []; disegnaRighe(); });
			/* un telefono appena collegato e non ancora usato da nessuno: lo do al primo giocatore senza telefono */
			nuovi.forEach(function (t) {
				if (giocatoreDel(t.posto) >= 0) return;
				for (var i = 0; i < quanti; i++) if (!SVtelefono.posto((conf[i] || {}).dispositivo) && !(conf[i] || {}).dispositivo) { conf[i] = { dispositivo: 'telefono:' + t.posto, canale: -1 }; salvaConf(); disegnaRighe(); riavvia(); disegnaTelefoni(l); avviso(SV_T('Telefono') + ' ' + t.posto + ' → ' + nomeGiocatore(i)); return; }
			});
		}).catch(function () {});
	}
	$('telCollega').onclick = function () {
		var b = this; b.disabled = true;
		SVtelefono.avvia().then(function (ind) {
			$('telQr').innerHTML = ind.qr;
			$('telUrl').textContent = ind.url;
			$('telAltri').hidden = !ind.altri.length;
			$('telAltri').textContent = ind.altri.length ? SV_T('Se non si apre, prova:') + ' ' + ind.altri.join('  ·  ') : '';
			$('telPannello').hidden = false; b.hidden = true;
			telInizio = Date.now();
			controllaTelefoni(); setInterval(controllaTelefoni, 1500);
			/* dopo 30 secondi senza telefoni mostro il consiglio sul firewall */
			setTimeout(function () { if (telVisti === '[]' || telVisti === '') { telVisti = 'x'; controllaTelefoni(); } }, 31000);
		}).catch(function (e) { b.disabled = false; avviso(String(e)); });
	};
	$('telRitardo').value = SVtelefono.ritardo(); $('telRitardoV').textContent = SVtelefono.ritardo() + ' ms';
	$('telRitardo').oninput = function () { scrivi('svRitardoTel', this.value); $('telRitardoV').textContent = this.value + ' ms'; };
	/* se un telefono è già assegnato, il pannello si apre da solo */
	if (SVtelefono.usato()) setTimeout(function () { $('telCollega').click(); }, 300);
	/* mentre si provano i microfoni, il telefono mostra il nome, il colore e la nota che sente il PC */
	document.addEventListener('sv-voce', function (e) {
		var v = e.detail, c = conf[v.g], p = c && SVtelefono.posto(c.dispositivo);
		if (!p || performance.now() - telUltimo < 90) return;
		telUltimo = performance.now();
		for (var i = 0; i < quanti; i++) { var pp = SVtelefono.posto((conf[i] || {}).dispositivo); if (pp) SVtelefono.stato(pp, { nome: nomeGiocatore(i), col: COLORI[i], punti: 0, riga: [], messaggio: SV_T('Collegato! Prova a cantare: sul PC si muove la tua barra.'), midi: i === v.g ? v.midi : null, target: null, gioca: false, b: 0, mspb: 0 }); }
	});

	window.SVguida = { quanti: function () { return quanti; }, soglia: function (s) { invoke('imposta_soglia', { soglia: s }); } };
	ascolta('errore-microfono', function (ev) { avviso('Microfono: ' + ev.payload); });

	/* ---------- 3. silenzio → soglia ---------- */
	var soglia = (parseInt(leggi('svSoglia', '4'), 10) || 4) / 1000;
	function mostraTacca() { tutti('.tacca').forEach(function (t) { t.style.left = Math.min(100, soglia * 500) + '%'; }); }
	$('misuraSilenzio').onclick = function () {
		var b = this; b.disabled = true; raccolta = [];
		$('esitoSilenzio').textContent = '🤫 Ascolto… stai zitto';
		setTimeout(function () {
			var v = raccolta.map(function (x) { return x.liv; }).sort(function (a, c) { return a - c; });
			raccolta = null; b.disabled = false;
			if (!v.length) { $('esitoSilenzio').textContent = 'Non sento nessun microfono: torna indietro e controlla.'; return; }
			var p95 = v[Math.floor(v.length * 0.95)];
			soglia = clamp(p95 * 1.6, 0.003, 0.08);
			scrivi('svSoglia', String(Math.round(soglia * 1000)));
			mostraTacca();
			$('esitoSilenzio').textContent = soglia >= 0.05 ? '⚠️ C\'è parecchio rumore (soglia ' + Math.round(soglia * 1000) + '). Se puoi, abbassa la musica o allontana il microfono da ventole e casse.' : '✓ Fatto! Soglia impostata a ' + Math.round(soglia * 1000) + '.';
		}, 3000);
	};

	/* ---------- 4. bip → ritardo ---------- */
	var ritardo = parseInt(leggi('svRitardo', '120'), 10) || 120;
	function mostraRitardo() { $('ritardo').value = ritardo; $('ritardoV').textContent = ritardo + ' ms'; }
	mostraRitardo();
	$('ritardo').oninput = function () { ritardo = parseInt(this.value, 10); scrivi('svRitardo', String(ritardo)); mostraRitardo(); };

	/* ---------- regolazioni del microfono (Impostazioni › Microfoni) ---------- */
	(function () {
		function segnaMon() { var v = leggi('svMonitor', '0'); tutti('#rmMonitor button').forEach(function (b) { b.classList.toggle('attivo', b.getAttribute('data-v') === v); }); }
		function cuffia() { invoke('imposta_cuffia', { attivo: leggi('svMonitor', '0') === '1', volume: parseInt(leggi('svMonVol', '60'), 10) / 100 * 1.2, eco: parseInt(leggi('svMonEco', '35'), 10) / 100 }).catch(function () {}); }
		tutti('#rmMonitor button').forEach(function (b) { b.onclick = function () { scrivi('svMonitor', b.getAttribute('data-v')); segnaMon(); cuffia(); }; });
		$('rmMonVol').value = leggi('svMonVol', '60'); $('rmMonEco').value = leggi('svMonEco', '35');
		$('rmMonVol').oninput = function () { scrivi('svMonVol', this.value); cuffia(); };
		$('rmMonEco').oninput = function () { scrivi('svMonEco', this.value); cuffia(); };
		function segnaSoglia() { $('rmSoglia').value = Math.round(soglia * 1000); $('rmSogliaV').textContent = Math.round(soglia * 1000); }
		$('rmSoglia').oninput = function () {
			soglia = parseInt(this.value, 10) / 1000; scrivi('svSoglia', this.value); segnaSoglia(); mostraTacca();
			invoke('imposta_soglia', { soglia: soglia }).catch(function () {});
		};
		function segnaRit() { $('rmRitardo').value = ritardo; $('rmRitardoV').textContent = ritardo + ' ms'; }
		$('rmRitardo').oninput = function () { ritardo = parseInt(this.value, 10); scrivi('svRitardo', String(ritardo)); segnaRit(); mostraRitardo(); };
		segnaMon(); segnaSoglia(); segnaRit(); mostraTacca();
		window.SVguida = window.SVguida || {}; window.SVguida.aggiornaRegolazioni = function () { segnaSoglia(); segnaRit(); };
	})();
	$('misuraRitardo').onclick = function () {
		var b = this; b.disabled = true;
		var ctx = new (window.AudioContext || window.webkitAudioContext)();
		var BIP = 6, PASSO = 0.9, DURATA = 0.12, inizioCtx = ctx.currentTime + 0.4, inizioPerf = performance.now() + 400;
		for (var i = 0; i < BIP; i++) {
			var o = ctx.createOscillator(), g = ctx.createGain(), t = inizioCtx + i * PASSO;
			o.frequency.value = 880; o.type = 'square';
			g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.5, t + 0.005); g.gain.setValueAtTime(0.5, t + DURATA); g.gain.linearRampToValueAtTime(0, t + DURATA + 0.01);
			o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + DURATA + 0.05);
		}
		raccolta = [];
		$('esitoRitardo').textContent = '🔊 Ascolta i bip… non parlare';
		setTimeout(function () {
			var dati = raccolta.filter(function (x) { return x.g === 0; }); raccolta = null; b.disabled = false; ctx.close();
			var ritardi = [];
			for (var i = 0; i < BIP; i++) {
				var t0 = inizioPerf + i * PASSO * 1000;
				var fin = dati.filter(function (x) { return x.t >= t0 - 100 && x.t < t0 + PASSO * 1000 - 100; });
				if (fin.length < 5) continue;
				var base = Math.min.apply(null, fin.slice(0, 4).map(function (x) { return x.liv; }));
				var picco = Math.max.apply(null, fin.map(function (x) { return x.liv; }));
				if (picco < base * 3 + 0.002) continue;
				var meta = base + (picco - base) * 0.5;
				for (var k = 0; k < fin.length; k++) if (fin[k].t >= t0 && fin[k].liv >= meta) { ritardi.push(fin[k].t - t0); break; }
			}
			if (ritardi.length < 3) { $('esitoRitardo').textContent = 'Non ho sentito abbastanza bene i bip (' + ritardi.length + ' su 6). Alza il volume o avvicina il microfono alle casse e riprova. Intanto puoi regolarlo a mano qui sotto.'; return; }
			ritardi.sort(function (a, c) { return a - c; });
			var med = ritardi[Math.floor(ritardi.length / 2)];
			ritardo = clamp(Math.round(med / 10) * 10, 0, 500);
			scrivi('svRitardo', String(ritardo)); mostraRitardo();
			$('esitoRitardo').textContent = '✓ Misurato: ' + ritardo + ' ms (sentiti ' + ritardi.length + ' bip su 6).';
		}, 400 + BIP * PASSO * 1000 + 500);
	};

	/* ---------- fine ---------- */
	$('fine').onclick = function () {
		salvaConf();
		scrivi('svGuidaFatta', '1');
		invoke('ferma_microfoni').finally(function () { location.href = 'index.html'; });
	};
	window.addEventListener('beforeunload', function () { invoke('ferma_microfoni'); });
	/* dalle Impostazioni › Microfoni: solo cantanti e microfoni, senza rifare tutta la guida */
	if (new URLSearchParams(location.search).get('solo') === 'microfoni' && leggi('svGuidaFatta', '') === '1') {
		document.body.classList.add('solo-microfoni');
		document.querySelector('.testata p').textContent = 'Cantanti e microfoni';
		var av = document.querySelector('.passo[data-passo="2"] .avanti');
		av.innerHTML = '<button id="soloMenu" title="Torna al menu senza salvare (Esc)">← Menu</button><span class="spazio"></span>' +
			'<button id="soloAltro" title="Misura di nuovo il silenzio della stanza e il ritardo del microfono">🤫 Rifai anche silenzio e ritardo</button>' +
			'<button id="soloSalva" class="primario">✓ Salva</button>';
		$('soloMenu').onclick = function () { invoke('ferma_microfoni').finally(function () { location.href = 'index.html'; }); };
		$('soloSalva').onclick = function () { salvaConf(); avviso('Microfoni salvati.'); invoke('ferma_microfoni').finally(function () { location.href = 'index.html'; }); };
		$('soloAltro').onclick = function () { salvaConf(); document.body.classList.remove('solo-microfoni'); vai(3); };
		vai(2);
	} else vai(1);
})();
