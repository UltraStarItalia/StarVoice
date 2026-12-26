/* StarVoice - Crea canzone: dal file audio al .txt */
(function () {
	'use strict';
	var T = window.__TAURI__, invoke = T.core.invoke, ascolta = T.event.listen;
	var $ = function (id) { return document.getElementById(id); };
	var leggi = function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
	var scrivi = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
	var json = function (k, d) { try { return JSON.parse(leggi(k, '')) || d; } catch (e) { return d; } };
	var bip = function (t) { if (window.SV) window.SV.bip(t); };
	function avviso(t) { var el = $('toast'); el.textContent = t; el.hidden = false; clearTimeout(avviso.t); avviso.t = setTimeout(function () { el.hidden = true; }, 6000); }
	function errore(t) { var el = $('errore'); el.textContent = t; el.hidden = !t; if (t) el.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
	function mostraSolo(id) { ['installa', 'modulo', 'lavoro', 'fatto'].forEach(function (s) { $(s).hidden = s !== id; }); }
	var AUDIO = ['mp3', 'm4a', 'ogg', 'opus', 'flac', 'wav', 'aac', 'wma', 'mp4', 'mkv', 'webm', 'mov', 'avi'];
	var occupato = false;

	/* ---------------- motore ---------------- */
	function controllaMotore() {
		return invoke('motore_stato').then(function (s) {
			$('piede').hidden = !s.installato;
			$('statoMotore').textContent = s.installato ? '🧠 Motore installato' + (s.gpu ? ' (scheda video)' : '') + ' · ' + (s.mb / 1024).toFixed(1).replace('.', ',') + ' GB' : '';
			if (s.daAggiornare) avviso('Il motore va aggiornato: reinstallalo con il pulsante qui sotto.');
			mostraSolo(s.installato ? 'modulo' : 'installa');
			return s;
		});
	}
	if (/Mac/i.test(navigator.platform)) $('rigaGpu').hidden = true;
	var fasiInstalla = ['uv', 'python', 'torch', 'librerie', 'modelli'];
	function segnaFase(lista, fase) {
		var i = Array.prototype.map.call(lista.children, function (li) { return li.getAttribute('data-f'); }).indexOf(fase);
		Array.prototype.forEach.call(lista.children, function (li, j) { li.classList.toggle('fatto', j < i); li.classList.toggle('ora', j === i); });
	}
	var registro = [];
	ascolta('motore-avanza', function (e) {
		segnaFase($('fasiInstalla'), e.payload.fase);
		registro.push(e.payload.riga); if (registro.length > 7) registro.shift();
		$('registro').textContent = registro.join('\n');
	});
	ascolta('motore-fine', function (e) {
		occupato = false;
		$('vaiInstalla').disabled = false; $('installazione').hidden = true;
		if (e.payload.ok) { bip('scegli'); avviso('Motore installato! Ora puoi creare le canzoni.'); controllaMotore(); }
		else errore('L\'installazione non è riuscita. Puoi riprovare: riparte da dove si era fermata.\n\n' + (e.payload.errore || ''));
	});
	$('vaiInstalla').onclick = function () {
		errore(''); occupato = true; registro = [];
		this.disabled = true; $('installazione').hidden = false; segnaFase($('fasiInstalla'), 'uv');
		invoke('motore_installa', { gpu: $('gpu').checked });
	};
	$('annullaInstalla').onclick = function () { invoke('motore_annulla'); };
	$('disinstalla').onclick = function () {
		if (!this.dataset.conferma) { this.dataset.conferma = '1'; this.textContent = 'Confermi? Tocca di nuovo per cancellare il motore'; return; }
		var b = this; b.disabled = true;
		invoke('motore_disinstalla').then(function () { avviso('Motore cancellato. Le canzoni create restano dove sono.'); b.disabled = false; b.dataset.conferma = ''; b.textContent = '🗑️ Disinstalla il motore'; controllaMotore(); }, function (e) { errore('Non riesco a cancellare il motore: ' + e); b.disabled = false; });
	};

	/* ---------------- modulo ---------------- */
	var cartelle = json('svCartelle', []), file = '', copertina = '';
	function riempiDove() {
		$('dove').innerHTML = cartelle.map(function (c, i) { return '<option value="' + i + '">' + c.replace(/[&<]/g, '') + '</option>'; }).join('') + '<option value="altra">📁 Scegli un\'altra cartella…</option>';
		var ultima = leggi('svCreaDove', '');
		var i = cartelle.indexOf(ultima); $('dove').value = String(i >= 0 ? i : 0);
	}
	riempiDove();
	$('dove').onchange = function () {
		if (this.value !== 'altra') return;
		T.dialog.open({ directory: true, title: 'Dove salvare le canzoni create' }).then(function (p) {
			if (p) { if (cartelle.indexOf(p) < 0) { cartelle.push(p); scrivi('svCartelle', JSON.stringify(cartelle)); } scrivi('svCreaDove', p); }
			riempiDove();
		});
	};
	function nomeDa(p) { return p.split(/[\\/]/).pop(); }
	function scegliFile(p) {
		var est = (p.split('.').pop() || '').toLowerCase();
		if (AUDIO.indexOf(est) < 0) { avviso('Questo file non sembra audio o video: ' + nomeDa(p)); return; }
		file = p; bip('scegli');
		var nome = nomeDa(p).replace(/\.[^.]+$/, '');
		$('nomeFile').textContent = '🎵 ' + nomeDa(p);
		$('infoFile').textContent = /^(mp4|mkv|webm|mov|avi)$/.test(est) ? 'Video: verrà usato anche come video della canzone' : 'Clicca per cambiare file';
		$('caduta').classList.add('scelto');
		var m = nome.replace(/_/g, ' ').replace(/\s*[\(\[][^)\]]*(official|video|lyrics?|audio|testo|hd|4k)[^)\]]*[\)\]]/ig, '').split(/\s+[-–]\s+/);
		if (m.length >= 2) { $('artista').value = $('artista').value || m[0].trim(); $('titolo').value = $('titolo').value || m.slice(1).join(' - ').trim(); }
		else if (!$('titolo').value) $('titolo').value = nome.trim();
		controllaModulo();
	}
	function controllaModulo() {
		var ok = file && $('artista').value.trim() && $('titolo').value.trim();
		$('crea').disabled = !ok;
		$('crea').setAttribute('data-aiuto', !file ? 'Prima scegli il file della canzone' : !ok ? 'Scrivi artista e titolo' : 'Ci vogliono alcuni minuti: puoi lasciare il programma a lavorare');
	}
	['artista', 'titolo'].forEach(function (id) { $(id).addEventListener('input', controllaModulo); });
	$('caduta').onclick = function () {
		T.dialog.open({ multiple: false, title: 'Scegli la canzone', filters: [{ name: 'Audio e video', extensions: AUDIO }] }).then(function (p) { if (p) scegliFile(p); });
	};
	$('caduta').onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.click(); } };
	ascolta('tauri://drag-enter', function () { if (!$('modulo').hidden) $('caduta').classList.add('sopra'); });
	ascolta('tauri://drag-leave', function () { $('caduta').classList.remove('sopra'); });
	ascolta('tauri://drag-drop', function (e) {
		$('caduta').classList.remove('sopra');
		var p = e.payload && e.payload.paths && e.payload.paths[0];
		if (!p || $('modulo').hidden) return;
		if (/\.(jpe?g|png|webp)$/i.test(p)) { copertina = p; $('nomeCopertina').textContent = nomeDa(p); return; }
		scegliFile(p);
	});
	$('sceltaCopertina').onclick = function () {
		T.dialog.open({ multiple: false, title: 'Scegli la copertina', filters: [{ name: 'Immagini', extensions: ['jpg', 'jpeg', 'png', 'webp'] }] }).then(function (p) { if (p) { copertina = p; $('nomeCopertina').textContent = nomeDa(p); } });
	};
	/* testo da LRCLIB (archivio libero di testi), se l'utente lo chiede */
	$('cercaTesto').onclick = function () {
		var ar = $('artista').value.trim(), ti = $('titolo').value.trim();
		if (!ar || !ti) { $('esitoTesto').textContent = 'Scrivi prima artista e titolo.'; return; }
		var b = this; b.disabled = true; $('esitoTesto').textContent = 'Cerco…';
		var ctl = window.AbortController ? new AbortController() : null; var t = setTimeout(function () { if (ctl) ctl.abort(); }, 12000);
		fetch('https://lrclib.net/api/search?artist_name=' + encodeURIComponent(ar) + '&track_name=' + encodeURIComponent(ti), { signal: ctl ? ctl.signal : undefined })
			.then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
			.then(function (l) {
				var x = (l || []).filter(function (s) { return s.plainLyrics && !s.instrumental; })[0];
				if (!x) { $('esitoTesto').textContent = 'Non l\'ho trovato: incollalo tu.'; return; }
				$('testo').value = x.plainLyrics.trim();
				$('esitoTesto').textContent = '✓ Trovato: ' + x.artistName + ' – ' + x.trackName + '. Controlla che sia giusto.';
			})
			.catch(function () { $('esitoTesto').textContent = 'Ricerca non riuscita (manca internet?). Puoi incollarlo tu.'; })
			.then(function () { clearTimeout(t); b.disabled = false; });
	};
	$('lingua').value = leggi('svCreaLingua', 'it');
	$('modello').value = leggi('svCreaModello', 'large-v3-turbo');

	/* ---------------- al lavoro ---------------- */
	var PESI = { audio: [0, 3], voce: [3, 40], parole: [43, 40], note: [83, 12], scrivo: [95, 5] };
	var NOMI = { audio: 'Preparo l\'audio…', voce: 'Separo la voce dalla musica…', parole: 'Riconosco le parole…', note: 'Misuro le note…', scrivo: 'Scrivo il .txt…' };
	var CONSIGLI = [
		'💡 Il testo giusto incollato prima rende le parole perfette e le righe ordinate.',
		'💡 Nella cartella trovi anche la voce da sola e la base senza voce: StarVoice le usa per abbassare il cantante.',
		'💡 Le note d\'oro vengono messe sulle note lunghe e ferme, di solito a fine frase.',
		'💡 Nell\'editor premi Spazio per ascoltare una riga e le frecce per spostare le note.',
		'💡 Il ritornello trovato da solo serve per il Medley e la versione corta.',
		'💡 Puoi usare il computer mentre lavora: il motore va avanti da solo.'
	];
	var inizio = 0, timer = null, ultimoPct = 0;
	function disegnaPct(p) {
		ultimoPct = Math.max(ultimoPct, p);
		var c = 2 * Math.PI * 52;
		$('arco').style.strokeDasharray = c; $('arco').style.strokeDashoffset = c * (1 - ultimoPct / 100);
		$('perc').textContent = Math.floor(ultimoPct) + '%';
	}
	function orologio() {
		var s = Math.round((performance.now() - inizio) / 1000), t = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
		var stima = '';
		if (ultimoPct > 8 && ultimoPct < 99) { var resto = s * (100 - ultimoPct) / ultimoPct; stima = ' · mancano circa ' + (resto > 90 ? Math.round(resto / 60) + ' minuti' : Math.max(10, Math.round(resto / 10) * 10) + ' secondi'); }
		$('tempo').textContent = '⏱️ ' + t + stima;
		if (s % 12 === 0) $('consiglio').textContent = CONSIGLI[(s / 12) % CONSIGLI.length];
	}
	ascolta('crea-avanza', function (e) {
		var v = e.payload;
		if (!v || !v.fase || !PESI[v.fase]) return;
		segnaFase($('fasiCrea'), v.fase);
		$('cosaFa').textContent = v.msg ? v.msg + '…' : NOMI[v.fase];
		disegnaPct(PESI[v.fase][0] + PESI[v.fase][1] * (v.pct || 0) / 100);
	});
	$('crea').onclick = function () {
		if (this.disabled) return;
		errore('');
		var vu = $('videoUrl').value.trim();
		if (vu && !/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)[A-Za-z0-9_-]{11}/.test(vu) && !/^[A-Za-z0-9_-]{11}$/.test(vu)) { errore('Il link del video non sembra un video di YouTube: correggilo o lascia il campo vuoto.'); return; }
		var dove = cartelle[parseInt($('dove').value, 10)] || cartelle[0];
		if (!dove) { errore('Prima scegli una cartella delle canzoni (dal menu: Impostazioni › Cartelle).'); return; }
		scrivi('svCreaDove', dove); scrivi('svCreaLingua', $('lingua').value); scrivi('svCreaModello', $('modello').value);
		var rich = {
			ingresso: file, uscita: dove, artista: $('artista').value.trim(), titolo: $('titolo').value.trim(), anno: $('anno').value.trim(),
			lingua: $('lingua').value, modello: $('modello').value, testo: $('testo').value, copertina: copertina
		};
		occupato = true; ultimoPct = 0; disegnaPct(0); inizio = performance.now();
		mostraSolo('lavoro'); segnaFase($('fasiCrea'), 'audio'); $('consiglio').textContent = CONSIGLI[0];
		clearInterval(timer); timer = setInterval(orologio, 1000); orologio();
		invoke('crea_canzone', { richiesta: rich }).then(finito, function (e) {
			occupato = false; clearInterval(timer); mostraSolo('modulo');
			if (String(e) !== 'Annullato.') errore('La canzone non è stata creata.\n' + e); else avviso('Creazione annullata.');
		});
	};
	$('annullaCrea').onclick = function () { invoke('motore_annulla'); };

	function finito(r) {
		occupato = false; clearInterval(timer); disegnaPct(100); bip('scegli');
		scrivi('svRiscan', '1');
		if (window.SVtrofei) window.SVtrofei.assegna(null, 'creatore');
		mostraSolo('fatto');
		$('fattoNome').textContent = $('artista').value + ' – ' + $('titolo').value;
		var min = Math.floor(r.sec / 60), sec = r.sec % 60;
		var n = [['📝', r.righe, 'righe'], ['🎵', r.note, 'note'], ['⭐', r.oro, 'note d\'oro'], ['🥁', String(r.bpm).replace('.', ','), 'BPM'], ['⏱️', min + ':' + ('0' + sec).slice(-2), 'minuti di lavoro']];
		if (r.incerte) n.push(['⚠️', r.incerte, 'note da controllare']);
		$('numeri').innerHTML = n.map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b><small>' + x[2] + '</small></div>'; }).join('');
		/* link YouTube facoltativo: scritto nel .txt come #VIDEOURL */
		var url = $('videoUrl').value.trim();
		if (url) invoke('video_online_imposta', { txt: r.fatto, url: url }).catch(function (e) { avviso(String(e)); });
		$('prova').href = 'canto.html?p=' + encodeURIComponent(r.fatto);
		$('correggi').href = 'editor.html?p=' + encodeURIComponent(r.fatto);
		$('apri').onclick = function () { invoke('apri_cartella', { percorso: r.cartella }); };
	}
	$('altra').onclick = function () {
		file = ''; copertina = ''; $('artista').value = $('titolo').value = $('anno').value = $('testo').value = $('videoUrl').value = '';
		$('nomeFile').textContent = 'Trascina qui il file della canzone'; $('infoFile').textContent = 'oppure clicca per sceglierlo · mp3, m4a, ogg, flac, wav, mp4, mkv, webm';
		$('caduta').classList.remove('scelto'); $('nomeCopertina').textContent = ''; controllaModulo(); mostraSolo('modulo');
	};

	window.addEventListener('beforeunload', function (e) { if (occupato) { e.preventDefault(); e.returnValue = ''; } });
	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && !occupato && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) location.href = 'index.html';
	});
	document.addEventListener('click', function (e) {
		var a = e.target.closest && e.target.closest('a[href="index.html"]');
		if (a && occupato && !confirm('Sta ancora lavorando. Se esci, la creazione si ferma. Vuoi uscire?')) { e.preventDefault(); e.stopPropagation(); }
		else if (a && occupato) invoke('motore_annulla');
	}, true);

	controllaMotore().catch(function (e) { errore('Non riesco a controllare il motore: ' + e); });
})();
