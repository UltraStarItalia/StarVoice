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
	/* errori del motore: al posto delle righe tecniche in inglese una spiegazione semplice;
	   il testo originale va nel log (per l'assistenza) e resta in «Dettagli per l'assistenza», chiuso */
	var SPIEGAZIONI = [
		[/SameFileError|are the same file/i, 'Un file che hai scelto (l\'audio o la copertina) è già nella cartella dove StarVoice salva la canzone, e non si può copiare su sé stesso. In «Dove salvarla» scegli un\'altra cartella, oppure sposta audio e copertina fuori da quella cartella.'],
		[/out of memory|MemoryError|Unable to allocate|bad_alloc/i, 'Il computer ha finito la memoria mentre creava la canzone. Chiudi gli altri programmi e riprova; se succede ancora, scegli la precisione «Veloce».'],
		[/No space left|Errno 28|disk full/i, 'Il disco è pieno. Libera un po\' di spazio, oppure in «Dove salvarla» scegli un altro disco, e riprova.'],
		[/PermissionError|Permission denied|Errno 13|Accesso negato|Access is denied/i, 'StarVoice non può scrivere nella cartella scelta: forse un file è aperto in un altro programma o la cartella è protetta. Chiudi gli altri programmi, oppure in «Dove salvarla» scegli un\'altra cartella, e riprova.'],
		[/FileNotFoundError|No such file|Errno 2\b/i, 'Un file non si trova più: forse è stato spostato, rinominato o cancellato. Scegli di nuovo il file della canzone e riprova.'],
		[/Invalid data found|could not find codec|moov atom not found|Error opening input/i, 'Non riesco a leggere il file audio: forse è rovinato o in un formato particolare. Prova a convertirlo in mp3 e riprova.'],
		[/ModuleNotFoundError|ImportError|DLL load failed|non riesco ad avviare il motore/i, 'Il motore di Crea canzone sembra incompleto. Disinstallalo e installalo di nuovo, poi riprova.']
	];
	function spiega(e) {
		var grezzo = String(e || '').trim();
		var tecnico = /Traceback|Errno|Exception|Error\b|si è fermato senza finire|non riesco ad avviare il motore/.test(grezzo);
		var frase = '';
		if (tecnico) {
			for (var i = 0; i < SPIEGAZIONI.length && !frase; i++) if (SPIEGAZIONI[i][0].test(grezzo)) frase = SPIEGAZIONI[i][1];
			if (!frase) frase = 'Si è verificato un problema imprevisto. Riprova; se succede ancora, vai in Impostazioni › Assistenza, salva il log e mandalo sul forum.';
		} else frase = grezzo;
		return { grezzo: grezzo, tecnico: tecnico, frase: frase };
	}
	function erroreCrea(e, titolo) {
		titolo = titolo || 'La canzone non è stata creata.';
		var sp = spiega(e), grezzo = sp.grezzo, tecnico = sp.tecnico, frase = sp.frase;
		invoke('log_scrivi', { livello: 'CREA', testo: titolo + ' ' + grezzo }).catch(function () {});
		var el = $('errore'), T = window.SV_T || function (s) { return s; };
		el.innerHTML = '';
		var b = document.createElement('b'); b.textContent = T(titolo); el.appendChild(b);
		var p = document.createElement('p'); p.className = 'errore-frase'; p.textContent = T(frase); el.appendChild(p);
		if (tecnico) {
			var d = document.createElement('details'); d.className = 'errore-dettagli';
			var s = document.createElement('summary'); s.textContent = T('Dettagli per l\'assistenza'); d.appendChild(s);
			var pre = document.createElement('pre'); pre.setAttribute('data-no-traduci', ''); pre.textContent = grezzo; d.appendChild(pre);
			el.appendChild(d);
		}
		el.hidden = false; el.scrollIntoView({ behavior: 'smooth', block: 'center' });
	}
	function mostraSolo(id) {
		['installa', 'modulo', 'lavoro', 'fatto'].forEach(function (s) { $(s).hidden = s !== id; });
		if (typeof disegnaCoda === 'function') disegnaCoda();
		if (typeof disegnaStoria === 'function') disegnaStoria();
	}
	var AUDIO = ['mp3', 'm4a', 'ogg', 'opus', 'flac', 'wav', 'aac', 'wma', 'mp4', 'mkv', 'webm', 'mov', 'avi'];
	var occupato = false, ascoltando = false, inCorsa = false;

	/* ---------------- motore ---------------- */
	function controllaMotore() {
		return invoke('motore_stato').then(function (s) {
			$('piede').hidden = !s.installato;
			mostraDove(s);
			$('statoMotore').textContent = s.installato ? '🧠 Motore installato' + (s.gpu ? ' (scheda video)' : '') + ' · ' + (s.mb / 1024).toFixed(1).replace('.', ',') + ' GB' : '';
			if (s.daAggiornare) avviso('Il motore va aggiornato: reinstallalo con il pulsante qui sotto.');
			mostraSolo(s.installato ? 'modulo' : 'installa');
			return s;
		});
	}
	/* dove installare il motore (per esempio su un altro disco se C: è pieno) */
	function gb(b) { return (b / 1073741824).toFixed(b < 10737418240 ? 1 : 0).replace('.', ',') + ' GB'; }
	function mostraDove(s) {
		$('doveCartella').textContent = s.cartella;
		$('doveNormale').hidden = !!s.predefinita;
		var servono = $('gpu').checked ? 10 : 6, l = $('doveLibero');
		if (s.liberi != null) {
			l.textContent = '· ' + tr('liberi') + ' ' + gb(s.liberi);
			l.classList.toggle('poco', s.liberi < servono * 1073741824);
			if (s.liberi < servono * 1073741824) l.textContent += ' ⚠️ ' + tr('non bastano');
		} else l.textContent = '';
	}
	$('doveCambia').onclick = function () {
		T.dialog.open({ directory: true, title: 'Dove installare il motore di Crea canzone' }).then(function (p) {
			if (!p) return;
			invoke('motore_cartella', { dentro: p }).then(function (s) { errore(''); mostraDove(s); avviso('Il motore andrà in ' + s.cartella); }, function (e) { errore(String(e)); });
		});
	};
	$('doveNormale').onclick = function () {
		invoke('motore_cartella', { dentro: '' }).then(function (s) { errore(''); mostraDove(s); }, function (e) { errore(String(e)); });
	};
	$('gpu').addEventListener('change', function () { invoke('motore_stato').then(mostraDove).catch(function () {}); });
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
	/* avanzamento dello scaricamento: quanto, a che velocità e quanto manca (circa) */
	var tr = window.SV_T || function (x) { return x; }, faseScarica = '';
	function mb(b) { return b >= 1073741824 ? (b / 1073741824).toFixed(2).replace('.', ',') + ' GB' : Math.round(b / 1048576) + ' MB'; }
	function durata(s) {
		if (s < 60) return Math.max(1, Math.round(s / 5) * 5) + ' s';
		var m = Math.round(s / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';
	}
	ascolta('motore-velocita', function (e) {
		var p = e.payload, box = $('scaricamento');
		if (p.fase !== faseScarica) { faseScarica = p.fase; $('barraScarica').style.width = '0'; }
		if (!p.scaricati && !p.totale) { box.hidden = true; return; }
		box.hidden = false;
		/* il totale annunciato non conta i file piccoli: non mostro mai più del totale */
		if (p.totale > 0 && p.scaricati > p.totale) p.scaricati = p.totale;
		var t = tr('Scaricati') + ' ' + mb(p.scaricati);
		if (p.totale > 0) {
			var pct = Math.min(99, Math.floor(100 * p.scaricati / p.totale));
			$('barraScarica').style.width = pct + '%'; box.classList.remove('senza-totale');
			t += ' ' + tr('di') + ' ' + mb(p.totale) + ' (' + pct + '%)';
			if (p.velocita > 20000 && p.totale > p.scaricati) t += ' · ' + tr('mancano circa') + ' ' + durata((p.totale - p.scaricati) / p.velocita);
		} else box.classList.add('senza-totale');
		if (p.velocita > 0) t += ' · ' + (p.velocita / 1048576).toFixed(1).replace('.', ',') + ' MB/s';
		$('testoScarica').textContent = t;
	});
	ascolta('motore-fine', function (e) {
		occupato = false; $('scaricamento').hidden = true; faseScarica = '';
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
		if (file !== p) { $('testoVoce').value = ''; $('esitoVoce').textContent = ''; }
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
		var T = window.SV_T || function (x) { return x; };
		$('crea').disabled = !ok || ascoltando;
		$('crea').textContent = T(inCorsa ? '➕ Metti in coda' : '✨ Crea la canzone');
		$('ascoltaVoce').disabled = (!ok && !ascoltando) || (inCorsa && !ascoltando);
		$('ascoltaVoce').textContent = T(ascoltando ? '✋ Ferma' : '👂 Ascolta la voce');
		$('ascoltaVoce').setAttribute('data-aiuto', inCorsa ? 'Aspetta che finisca la canzone in corso: il motore fa una cosa alla volta' : '');
		$('crea').setAttribute('data-aiuto', !file ? 'Prima scegli il file della canzone' : !ok ? 'Scrivi artista e titolo' : inCorsa ? 'Va in coda: parte da sola appena finisce la canzone in corso' : 'Ci vogliono alcuni minuti: puoi lasciare il programma a lavorare');
	}
	['artista', 'titolo'].forEach(function (id) { $(id).addEventListener('input', controllaModulo); });
	/* ---------- rifare una canzone che c'è già (mp3 + txt della libreria) ---------- */
	var rifai = null, librCrea = [];
	/* il testo di una canzone UltraStar: le sillabe unite in parole e righe, con [P1]/[P2] nei duetti */
	function testoDaTxt(txt) {
		var righe = [], riga = '', cantante = '', duetto = /^P\s*[12]\s*$/m.test(txt);
		function chiudi() { var r = riga.replace(/\s+/g, ' ').trim(); if (r) righe.push(r); riga = ''; }
		txt.split(/\r?\n/).forEach(function (l) {
			if (/^P\s*([12])\s*$/.test(l)) {
				chiudi(); var c = l.replace(/\D/g, '');
				if (c !== cantante) { cantante = c; righe.push('[P' + c + ']'); }
				return;
			}
			if (l[0] === '-') { chiudi(); return; }
			var m = /^[:*FRG] +-?\d+ +\d+ +-?\d+ ?(.*)$/.exec(l);
			if (!m) return;
			var sill = m[1].replace(/~/g, '');
			riga += sill;
		});
		chiudi();
		return (duetto ? righe : righe.filter(function (r) { return !/^\[P[12]\]$/.test(r); })).join('\n');
	}
	var LINGUE = { italian: 'it', italiano: 'it', english: 'en', inglese: 'en', spanish: 'es', 'español': 'es', spagnolo: 'es', french: 'fr', 'français': 'fr', francese: 'fr', german: 'de', deutsch: 'de', tedesco: 'de', portuguese: 'pt', 'português': 'pt', portoghese: 'pt',
		dutch: 'nl', olandese: 'nl', polish: 'pl', polacco: 'pl', romanian: 'ro', rumeno: 'ro', japanese: 'ja', giapponese: 'ja', korean: 'ko', coreano: 'ko',
		chinese: 'zh', cinese: 'zh', russian: 'ru', russo: 'ru', ukrainian: 'uk', ucraino: 'uk', greek: 'el', greco: 'el', turkish: 'tr', turco: 'tr',
		swedish: 'sv', svedese: 'sv', norwegian: 'no', norvegese: 'no', danish: 'da', danese: 'da', finnish: 'fi', finlandese: 'fi',
		czech: 'cs', ceco: 'cs', hungarian: 'hu', ungherese: 'hu', croatian: 'hr', croato: 'hr' };
	function elencoRifai() {
		var norm = function (x) { return String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); };
		var q = norm($('rifaiCerca').value.trim()), l = $('rifaiLista');
		var trovate = librCrea.filter(function (c) { return c.audio && (!q || norm(c.artista + ' ' + c.titolo).indexOf(q) >= 0); })
			.sort(function (a, b) { return (a.artista + a.titolo).localeCompare(b.artista + b.titolo); }).slice(0, 200);
		l.innerHTML = '';
		if (!trovate.length) { l.innerHTML = '<p class="aiuto">' + (librCrea.length ? tr('Nessuna canzone trovata.') : tr('La libreria è vuota: prima scegli la cartella delle canzoni.')) + '</p>'; return; }
		trovate.forEach(function (c) {
			var b = document.createElement('button'); b.type = 'button'; b.className = 'voce-rifai';
			var t = document.createElement('b'); t.textContent = c.titolo; var a = document.createElement('span'); a.textContent = c.artista + (c.anno ? ' · ' + c.anno : '') + (c.duetto ? ' · ' + tr('duetto') : '');
			b.appendChild(t); b.appendChild(a); b.onclick = function () { scegliRifai(c); };
			l.appendChild(b);
		});
	}
	function scegliRifai(c) {
		invoke('leggi_canzone', { percorso: c.percorso }).then(function (r) {
			var info = r.info || c;
			if (!info.audio) { errore('Questa canzone non ha il file audio.'); return; }
			$('finestraRifai').close();
			$('artista').value = info.artista || ''; $('titolo').value = info.titolo || ''; $('anno').value = /^\d{4}$/.test(info.anno || '') ? info.anno : '';
			file = ''; scegliFile(info.audio);
			$('testo').value = testoDaTxt(r.txt || ''); $('dettTesto').open = true;
			var lg = LINGUE[(info.lingua || '').trim().toLowerCase()]; if (lg && $('lingua').querySelector('option[value="' + lg + '"]')) $('lingua').value = lg;
			if (info.copertina) { copertina = info.copertina; $('nomeCopertina').textContent = nomeDa(info.copertina); }
			/* la nuova versione non deve mai finire sopra l'originale, anche se l'originale è già «(StarVoice)» */
			var nuova = info.artista + ' - ' + info.titolo + ' (StarVoice)', vecchia = String(c.percorso || '').split(/[\\/]/).slice(-2, -1)[0] || '';
			if (vecchia.toLowerCase() === nuova.toLowerCase()) nuova = info.artista + ' - ' + info.titolo + ' (StarVoice 2)';
			rifai = { cartella: nuova, audio: info.audio, voce: info.voce || '', base: info.base || '' };
			$('rifaiInfo').textContent = '🔁 ' + tr('Rifaccio') + ' «' + info.artista + ' - ' + info.titolo + '»: ' + tr('la nuova versione va nella cartella') + ' «' + rifai.cartella + '».'
				+ (rifai.voce && rifai.base ? ' ' + tr('Voce e base ci sono già: salto la separazione e faccio prima.') : '');
			$('rifaiInfo').hidden = false; $('rifaiTogli').hidden = false;
			controllaModulo(); errore('');
		}, function (e) { errore('Non riesco a leggere la canzone: ' + e); });
	}
	$('rifaiApri').onclick = function () {
		(window.SV ? window.SV.leggiLibreria() : Promise.resolve([])).then(function (l) {
			librCrea = l || []; $('rifaiCerca').value = ''; elencoRifai(); $('finestraRifai').showModal(); $('rifaiCerca').focus();
		});
	};
	$('rifaiCerca').addEventListener('input', elencoRifai);
	$('rifaiChiudi').onclick = function () { $('finestraRifai').close(); };
	$('rifaiTogli').onclick = function () {
		rifai = null; $('rifaiInfo').hidden = true; this.hidden = true;
		$('testo').value = ''; $('artista').value = ''; $('titolo').value = ''; $('anno').value = '';
		file = ''; copertina = ''; $('nomeCopertina').textContent = ''; $('caduta').classList.remove('scelto');
		$('nomeFile').textContent = tr('Trascina qui il file della canzone'); controllaModulo();
	};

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
	/* anno da internet: prima MusicBrainz (l'anno della prima uscita), se no iTunes; vince l'anno più vecchio */
	function normale(s) {
		return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
			.replace(/\([^)]*\)|\[[^\]]*\]/g, '').replace(/&/g, 'and').replace(/[^a-z0-9]/g, '');
	}
	function stessoArtista(a, b) { a = normale(a); b = normale(b); return !!a && !!b && (a === b || a.indexOf(b) >= 0 || b.indexOf(a) >= 0); }
	function annoDa(d) { var m = /^(\d{4})/.exec(d || ''); var y = m ? parseInt(m[1], 10) : 0; return y >= 1900 && y <= new Date().getFullYear() ? y : 0; }
	function piuVecchio(lista) { var y = lista.filter(Boolean); return y.length ? Math.min.apply(null, y) : 0; }
	function scarica(url, ms) {
		var ctl = window.AbortController ? new AbortController() : null, t = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 10000);
		return fetch(url, { signal: ctl ? ctl.signal : undefined, headers: { Accept: 'application/json' } })
			.then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
			.then(function (j) { clearTimeout(t); return j; }, function (e) { clearTimeout(t); throw e; });
	}
	function annoMusicBrainz(ar, ti) {
		var q = 'recording:"' + ti.replace(/"/g, '') + '" AND artist:"' + ar.replace(/"/g, '') + '"';
		return scarica('https://musicbrainz.org/ws/2/recording?fmt=json&limit=50&query=' + encodeURIComponent(q)).then(function (j) {
			return piuVecchio((j.recordings || []).filter(function (r) {
				var chi = (r['artist-credit'] || []).map(function (c) { return c.name || (c.artist && c.artist.name) || ''; }).join(' ');
				return (r.score || 0) >= 80 && normale(r.title) === normale(ti) && stessoArtista(chi, ar);
			}).map(function (r) { return annoDa(r['first-release-date']); }));
		});
	}
	function annoItunes(ar, ti) {
		return scarica('https://itunes.apple.com/search?media=music&entity=song&limit=50&term=' + encodeURIComponent(ar + ' ' + ti)).then(function (j) {
			return piuVecchio((j.results || []).filter(function (r) {
				return normale(r.trackName) === normale(ti) && stessoArtista(r.artistName, ar);
			}).map(function (r) { return annoDa(r.releaseDate); }));
		});
	}
	$('cercaAnno').onclick = function () {
		var ar = $('artista').value.trim(), ti = $('titolo').value.trim(), b = this, t = window.SV_T || function (x) { return x; };
		if (!ar || !ti) { avviso(t('Scrivi prima artista e titolo.')); return; }
		b.disabled = true; b.textContent = '⏳';
		var fonte = 'MusicBrainz';
		annoMusicBrainz(ar, ti).catch(function () { return 0; }).then(function (y) {
			if (y) return y;
			fonte = 'iTunes';
			return annoItunes(ar, ti).catch(function () { return -1; });
		}).then(function (y) {
			if (y > 0) { $('anno').value = String(y); avviso('✓ ' + t('Anno trovato') + ': ' + y + ' (' + fonte + '). ' + t('Controlla che sia giusto.')); }
			else if (y === 0) avviso(t('Non ho trovato l\'anno: scrivilo tu.'));
			else avviso(t('Ricerca non riuscita (manca internet?). Puoi scriverlo tu.'));
		}).then(function () { b.disabled = false; b.textContent = '🔍'; });
	};
	/* copertina da internet: iTunes (grande, 1000×1000) e Cover Art Archive (MusicBrainz); si sceglie guardandole.
	   Si scarica solo quando la canzone viene creata (la scarica il motore) */
	function copertineItunes(ar, ti) {
		return scarica('https://itunes.apple.com/search?media=music&entity=song&limit=50&term=' + encodeURIComponent(ar + ' ' + ti)).then(function (j) {
			return (j.results || []).filter(function (r) {
				return r.artworkUrl100 && normale(r.trackName) === normale(ti) && stessoArtista(r.artistName, ar);
			}).map(function (r) {
				return { mini: r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/300x300bb.'), url: r.artworkUrl100.replace(/\/\d+x\d+bb\./, '/1000x1000bb.'),
					nome: r.collectionName || r.trackName, anno: annoDa(r.releaseDate), fonte: 'iTunes' };
			});
		});
	}
	function copertineMusicBrainz(ar, ti) {
		var q = 'recording:"' + ti.replace(/"/g, '') + '" AND artist:"' + ar.replace(/"/g, '') + '"';
		return scarica('https://musicbrainz.org/ws/2/recording?fmt=json&limit=50&query=' + encodeURIComponent(q)).then(function (j) {
			var gruppi = {};
			(j.recordings || []).filter(function (r) {
				var chi = (r['artist-credit'] || []).map(function (c) { return c.name || (c.artist && c.artist.name) || ''; }).join(' ');
				return (r.score || 0) >= 80 && normale(r.title) === normale(ti) && stessoArtista(chi, ar);
			}).forEach(function (r) {
				(r.releases || []).forEach(function (rel) {
					var g = rel['release-group']; if (!g || !g.id || gruppi[g.id]) return;
					var tipo = g['primary-type'] || '';
					gruppi[g.id] = { mini: 'https://coverartarchive.org/release-group/' + g.id + '/front-250', url: 'https://coverartarchive.org/release-group/' + g.id + '/front',
						nome: rel.title || g.title || '', anno: annoDa(rel.date), fonte: 'MusicBrainz', peso: tipo === 'Album' ? 0 : tipo === 'Single' ? 1 : 2 };
				});
			});
			return Object.keys(gruppi).map(function (k) { return gruppi[k]; })
				.sort(function (a, b) { return a.peso - b.peso || (a.anno || 9999) - (b.anno || 9999); }).slice(0, 6);
		});
	}
	function mostraCopertinaScelta(c) {
		var el = $('nomeCopertina'); el.textContent = '';
		var im = document.createElement('img'); im.className = 'cop-scelta'; im.src = c.mini; im.alt = ''; el.appendChild(im);
		var s = document.createElement('span'); s.setAttribute('data-no-traduci', ''); s.textContent = c.nome + (c.anno ? ' · ' + c.anno : '') + ' (' + c.fonte + ')'; el.appendChild(s);
	}
	$('cercaCopertina').onclick = function () {
		var ar = $('artista').value.trim(), ti = $('titolo').value.trim(), t = window.SV_T || function (x) { return x; };
		if (!ar || !ti) { avviso(t('Scrivi prima artista e titolo.')); return; }
		var g = $('copGriglia'); g.innerHTML = ''; $('copEsito').textContent = t('Cerco…'); $('finestraCopertine').showModal();
		var viste = {}, quante = 0, errori = 0;
		function aggiungi(lista) {
			lista.forEach(function (c) {
				if (viste[c.url]) return; viste[c.url] = true; quante++;
				var b = document.createElement('button'); b.type = 'button'; b.className = 'cop-scheda'; b.title = t('Scegli questa copertina');
				var im = document.createElement('img'); im.loading = 'lazy'; im.alt = ''; im.src = c.mini;
				im.onerror = function () { b.remove(); controlla(); };
				var d = document.createElement('span'); d.setAttribute('data-no-traduci', ''); d.textContent = c.nome + (c.anno ? ' · ' + c.anno : '');
				var f = document.createElement('small'); f.textContent = c.fonte;
				b.appendChild(im); b.appendChild(d); b.appendChild(f);
				b.onclick = function () { copertina = c.url; mostraCopertinaScelta(c); $('finestraCopertine').close(); bip('scegli'); };
				g.appendChild(b);
			});
		}
		var finite = 0;
		function controlla() {
			if (finite < 2) return;
			var n = g.children.length;
			$('copEsito').textContent = n ? t('Clicca quella che ti piace. La scarico quando crei la canzone.') : errori === 2 ? t('Ricerca non riuscita (manca internet?). Puoi sceglierla dal computer.') : t('Non ho trovato copertine: puoi sceglierla dal computer.');
		}
		[copertineItunes, copertineMusicBrainz].forEach(function (cerca) {
			cerca(ar, ti).then(aggiungi, function () { errori++; }).then(function () { finite++; controlla(); });
		});
	};
	$('copChiudi').onclick = function () { $('finestraCopertine').close(); };
	$('lingua').value = leggi('svCreaLingua', 'it');
	$('lingua2').value = leggi('svCreaLingua2', '');
	$('separazione').value = leggi('svCreaSeparazione', 'demucs');
	$('modello').value = leggi('svCreaModello', 'large-v3-turbo');

	/* ---------------- al lavoro ---------------- */
	var PESI = { audio: [0, 3], voce: [3, 32], parole: [35, 30], allineo: [65, 15], note: [80, 15], scrivo: [95, 5] };
	var NOMI = { audio: 'Preparo l\'audio…', voce: 'Separo la voce dalla musica…', parole: 'Riconosco le parole…', allineo: 'Metto le sillabe a tempo…', note: 'Trovo le note…', scrivo: 'Scrivo il .txt…' };
	var CONSIGLI = [
		'💡 Il testo giusto incollato prima rende le parole perfette e le righe ordinate.',
		'💡 Ogni sillaba viene messa a tempo ascoltando la voce lettera per lettera.',
		'💡 Per un duetto scrivi [P1] e [P2] nel testo prima delle righe di ciascun cantante.',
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
	var restoLiscio = 0;
	function orologio() {
		var s = Math.round((performance.now() - inizio) / 1000), t = Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
		var stima = '';
		/* tempo che manca: da quanto è servito finora per arrivare alla percentuale attuale, ammorbidito per non saltare */
		if (ultimoPct >= 2 && ultimoPct < 99 && s >= 15) {
			var resto = s * (100 - ultimoPct) / ultimoPct;
			restoLiscio = restoLiscio ? Math.max(0, restoLiscio - 1) * 0.85 + resto * 0.15 : resto;
			var r = restoLiscio, fine = new Date(Date.now() + r * 1000);
			var quando = ('0' + fine.getHours()).slice(-2) + ':' + ('0' + fine.getMinutes()).slice(-2);
			stima = ' · ' + tr('mancano circa') + ' ' + (r > 90 ? Math.round(r / 60) + ' min' : Math.max(10, Math.round(r / 10) * 10) + ' s') +
				' · ' + tr('finisce verso le') + ' ' + quando;
		}
		$('tempo').textContent = '⏱️ ' + t + stima;
		if (s % 12 === 0) $('consiglio').textContent = CONSIGLI[(s / 12) % CONSIGLI.length];
	}
	/* scheda video o processore: il motore lo dice per ogni passo */
	function mostraHw(v) {
		var t = window.SV_T || function (x) { return x; }, gpu = v.dove === 'gpu';
		var li = document.querySelector('#fasiCrea li[data-f="' + v.hw + '"]');
		if (li) {
			var b = li.querySelector('.hw') || li.appendChild(document.createElement('span'));
			b.className = 'hw ' + (gpu ? 'hw-gpu' : 'hw-cpu');
			b.textContent = gpu ? t('⚡ scheda video') : t('🧮 processore');
			b.title = v.nota || '';
		}
		var el = $('hwCrea');
		el.hidden = false; el.className = 'cc-hw ' + (gpu ? 'hw-gpu' : 'hw-cpu'); el.textContent = '';
		var a = document.createElement('span'); a.textContent = gpu ? 'Sto usando la scheda video' : 'Sto usando il processore'; el.appendChild(a);
		if (gpu && v.scheda) { var s = document.createElement('span'); s.setAttribute('data-no-traduci', ''); s.textContent = ' · ' + v.scheda; el.appendChild(s); }
		if (v.nota) { var n = document.createElement('small'); n.textContent = v.nota; el.appendChild(n); }
	}
	function azzeraHw() {
		$('hwCrea').hidden = true;
		Array.prototype.forEach.call(document.querySelectorAll('#fasiCrea .hw'), function (b) { b.remove(); });
	}
	ascolta('crea-avanza', function (e) {
		var v = e.payload;
		if (v && v.hw) { if (!ascoltando) mostraHw(v); return; }
		if (!v || !v.fase || !PESI[v.fase]) return;
		if (ascoltando) {
			var quota = { audio: [0, 3], voce: [3, 57], parole: [60, 40] }[v.fase] || [0, 0];
			var t = window.SV_T || function (x) { return x; };
			$('esitoVoce').textContent = t(v.msg || NOMI[v.fase].replace('…', '')) + '… ' + Math.floor(quota[0] + quota[1] * (v.pct || 0) / 100) + '%';
			return;
		}
		segnaFase($('fasiCrea'), v.fase);
		$('cosaFa').textContent = v.msg ? v.msg + '…' : NOMI[v.fase];
		disegnaPct(PESI[v.fase][0] + PESI[v.fase][1] * (v.pct || 0) / 100);
		var riga = corrente && document.querySelector('#codaLista [data-id="' + corrente.id + '"] .cc-stato');
		if (riga) riga.textContent = '⚙️ ' + (window.SV_T ? SV_T('In corso') : 'In corso') + ' · ' + Math.floor(ultimoPct) + '%';
	});
	function richiesta(soloTesto) {
		var dove = cartelle[parseInt($('dove').value, 10)] || cartelle[0];
		if (!dove) { errore('Prima scegli una cartella delle canzoni (dal menu: Impostazioni › Cartelle).'); return null; }
		scrivi('svCreaDove', dove); scrivi('svCreaLingua', $('lingua').value); scrivi('svCreaModello', $('modello').value);
		scrivi('svCreaLingua2', $('lingua2').value); scrivi('svCreaSeparazione', $('separazione').value);
		var destra = document.querySelector('input[name="quale"]:checked').value === 'dx';
		return {
			ingresso: file, uscita: dove, artista: $('artista').value.trim(), titolo: $('titolo').value.trim(), anno: $('anno').value.trim(),
			lingua: $('lingua').value, modello: $('modello').value, testo: soloTesto ? $('testo').value : $(destra ? 'testoVoce' : 'testo').value,
			copertina: copertina, lingua2: $('lingua2').value === $('lingua').value ? '' : $('lingua2').value,
			separazione: $('separazione').value, solo_testo: !!soloTesto, nome_cartella: rifai ? rifai.cartella : '',
			voce_pronta: rifai && rifai.voce && rifai.base && file === rifai.audio ? rifai.voce : '',
			base_pronta: rifai && rifai.voce && rifai.base && file === rifai.audio ? rifai.base : ''
		};
	}
	/* "Ascolta la voce": separa la voce e scrive le parole sentite, da confrontare con il testo online */
	$('ascoltaVoce').onclick = function () {
		if (ascoltando) { invoke('motore_annulla'); return; }
		if (this.disabled) return;
		errore('');
		var rich = richiesta(true);
		if (!rich) return;
		ascoltando = true; occupato = true; controllaModulo();
		$('esitoVoce').textContent = 'Comincio…';
		invoke('crea_canzone', { richiesta: rich }).then(function (r) {
			ascoltando = false; occupato = false; controllaModulo(); bip('scegli');
			$('testoVoce').value = r.testo || '';
			$('esitoVoce').textContent = r.testo ? '✓ Fatto. Correggilo se serve, poi confronta i due testi.' : 'Non ho sentito parole.';
			if (r.testo && !$('testo').value.trim()) document.querySelector('input[name="quale"][value="dx"]').checked = true;
			if ($('testo').value.trim() && r.testo) confronta();
		}, function (e) {
			ascoltando = false; occupato = false; controllaModulo();
			$('esitoVoce').textContent = '';
			if (String(e) !== 'Annullato.') erroreCrea(e, 'Non sono riuscito ad ascoltare la voce.'); else avviso('Ascolto fermato.');
		});
	};
	/* confronto parola per parola (la sequenza comune più lunga) */
	function parole(t) {
		return t.split(/\n/).filter(function (r) { return !/^\s*\[.*\]\s*$/.test(r); }).join(' ')
			.replace(/^\s*(P1\s*\+\s*P2|P[123]|Tutti)\s*:/gim, ' ').split(/\s+/).filter(Boolean);
	}
	function chiave(w) { return w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w']/g, ''); }
	function esc(t) { return t.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
	function confronta() {
		var a = parole($('testo').value), b = parole($('testoVoce').value);
		if (!a.length || !b.length) { $('esitoConfronto').textContent = 'Servono tutti e due i testi.'; $('confronto').hidden = true; return; }
		a = a.slice(0, 1500); b = b.slice(0, 1500);
		var ka = a.map(chiave), kb = b.map(chiave), n = a.length, m = b.length;
		var L = []; for (var i = 0; i <= n; i++) L.push(new Uint16Array(m + 1));
		for (i = n - 1; i >= 0; i--) for (var j = m - 1; j >= 0; j--) L[i][j] = ka[i] === kb[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
		var out = [], diversi = 0; i = 0; j = 0;
		while (i < n || j < m) {
			if (i < n && j < m && ka[i] === kb[j]) { out.push(esc(a[i])); i++; j++; }
			else if (j < m && (i >= n || L[i][j + 1] >= L[i + 1][j])) { out.push('<mark class="solo-dx">' + esc(b[j]) + '</mark>'); j++; diversi++; }
			else { out.push('<mark class="solo-sx">' + esc(a[i]) + '</mark>'); i++; diversi++; }
		}
		$('confronto').innerHTML = '<div class="legenda"><span><mark class="solo-sx">blu</mark> solo nel testo online</span><span><mark class="solo-dx">rosa</mark> solo in quello sentito</span></div>' + out.join(' ');
		$('confronto').hidden = false;
		var uguali = Math.round(100 * L[0][0] / Math.max(n, m));
		var t = window.SV_T || function (x) { return x; };
		$('esitoConfronto').textContent = diversi ? t('Testi uguali') + ': ' + uguali + '% · ' + t('Parole diverse') + ': ' + diversi : t('✓ I due testi sono uguali');
	}
	$('confronta').onclick = confronta;

	/* ---------------- coda: più canzoni, una dopo l'altra ---------------- */
	var coda = json('svCreaCoda', []), corrente = null, giro = [];
	/* StarVoice chiuso (o PC spento) a coda aperta: la canzone a metà torna in attesa e riparte da dove era (il lavoro fatto resta nella sua cartella) */
	var dallaVoltaPrima = coda.some(function (c) { return c.stato === 'attesa' || c.stato === 'lavoro'; });
	coda.forEach(function (c) { if (c.stato === 'lavoro') { c.stato = 'attesa'; c.interrotta = true; } });
	function salvaCoda() { scrivi('svCreaCoda', JSON.stringify(coda)); }
	function escH(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
	function inAttesa() { return coda.filter(function (c) { return c.stato === 'attesa'; }); }
	function disegnaCoda() {
		var T = window.SV_T || function (x) { return x; };
		var vis = coda.length && $('installa').hidden;
		$('coda').hidden = !vis;
		if (!vis) return;
		var attese = inAttesa(), primaAttesa = attese[0];
		$('codaLista').innerHTML = coda.map(function (c) {
			var st = '', az = '';
			if (c.stato === 'attesa') {
				st = c.interrotta ? '⏸️ ' + T('Interrotta: riparte da dove era arrivata') : '⏳ ' + T('In attesa');
				if (c !== primaAttesa) az += '<button class="piccolo" data-su="' + c.id + '" title="' + escH(T('Sposta prima')) + '">↑</button>';
				az += '<button class="piccolo" data-togli="' + c.id + '" title="' + escH(T('Togli dalla coda')) + '">✕</button>';
			} else if (c.stato === 'lavoro') st = '⚙️ ' + T('In corso') + ' · ' + Math.floor(ultimoPct) + '%';
			else if (c.stato === 'fatta') {
				st = '✅ ' + T('Pronta') + (c.esito && c.esito.righe ? ' · ' + c.esito.righe + ' ' + T('righe') : '');
				az = '<a class="pulsante piccolo" href="canto.html?p=' + encodeURIComponent(c.esito.fatto) + '" title="' + escH(T('Prova a cantarla')) + '">🎤</a>' +
					'<a class="pulsante piccolo" href="editor.html?da=crea&p=' + encodeURIComponent(c.esito.fatto) + '" title="' + escH(T('Correggi nell\'editor')) + '">✏️</a>' +
					'<button class="piccolo" data-apri="' + c.id + '" title="' + escH(T('Apri la cartella')) + '">📁</button>';
			} else {
				st = '⚠️ ' + T('Non creata');
				az = '<button class="piccolo" data-riprova="' + c.id + '" title="' + escH(T('Rimettila in coda')) + '">↻</button><button class="piccolo" data-togli="' + c.id + '" title="' + escH(T('Togli dalla coda')) + '">✕</button>';
			}
			return '<li class="cc-voce st-' + c.stato + '" data-id="' + c.id + '"><div class="cc-info"><b data-no-traduci>' + escH(c.nome) + '</b><span class="cc-stato">' + st + '</span>' +
				(c.stato === 'errore' && c.msg ? '<small class="cc-errore">' + escH(T(c.msg)) + '</small>' : '') + '</div><div class="cc-azioni">' + az + '</div></li>';
		}).join('');
		$('codaRiprendi').hidden = inCorsa || !attese.length;
		scriviConto();
		$('codaPulisci').hidden = !coda.some(function (c) { return c.stato === 'fatta' || c.stato === 'errore'; });
		$('codaNota').textContent = T(inCorsa ? 'Le canzoni partono da sole, una dopo l\'altra. Puoi usare il computer mentre lavora.' : attese.length ? (dallaVoltaPrima ? 'Queste canzoni sono rimaste in coda dall\'ultima volta: premi «Riprendi la coda» per continuare.' : 'La coda è ferma: premi «Riprendi la coda» per continuare.') : 'Coda finita.');
	}
	$('codaLista').onclick = function (e) {
		var b = e.target.closest('button'); if (!b) return;
		var id = b.dataset.togli || b.dataset.su || b.dataset.apri || b.dataset.riprova, i = coda.findIndex(function (c) { return String(c.id) === id; });
		if (i < 0) return;
		if (b.dataset.togli) coda.splice(i, 1);
		else if (b.dataset.su) { var prec = coda.slice(0, i).map(function (c, k) { return c.stato === 'attesa' ? k : -1; }).filter(function (k) { return k >= 0; }).pop(); if (prec !== undefined) { var x = coda.splice(i, 1)[0]; coda.splice(prec, 0, x); } }
		else if (b.dataset.apri) { invoke('apri_cartella', { percorso: coda[i].esito.cartella }); return; }
		else if (b.dataset.riprova) { coda[i].stato = 'attesa'; coda[i].msg = ''; if (!inCorsa) { salvaCoda(); avviaCoda(); return; } }
		bip('scegli'); salvaCoda(); disegnaCoda();
	};
	$('codaPulisci').onclick = function () { coda = coda.filter(function (c) { return c.stato === 'attesa' || c.stato === 'lavoro'; }); salvaCoda(); disegnaCoda(); };
	$('codaRiprendi').onclick = function () { avviaCoda(); };

	function pulisciModulo() {
		rifai = null; $('rifaiInfo').hidden = true; $('rifaiTogli').hidden = true;
		file = ''; copertina = ''; $('artista').value = $('titolo').value = $('anno').value = $('testo').value = $('testoVoce').value = $('videoUrl').value = '';
		$('esitoVoce').textContent = $('esitoConfronto').textContent = $('esitoTesto').textContent = ''; $('confronto').hidden = true;
		document.querySelector('input[name="quale"][value="sx"]').checked = true;
		$('nomeFile').textContent = 'Trascina qui il file della canzone'; $('infoFile').textContent = 'oppure clicca per sceglierlo · mp3, m4a, ogg, flac, wav, mp4, mkv, webm';
		$('caduta').classList.remove('scelto'); $('nomeCopertina').textContent = ''; controllaModulo();
	}
	/* durante la creazione il modulo si apre sotto, per preparare la prossima */
	function vistaLavoro(preparo) {
		mostraSolo('lavoro');
		$('modulo').hidden = !preparo; $('chiudiModulo').hidden = !preparo; $('preparaAltra').hidden = !!preparo;
		if (preparo) $('modulo').scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
	$('preparaAltra').onclick = function () { bip('scegli'); errore(''); pulisciModulo(); vistaLavoro(true); };
	$('chiudiModulo').onclick = function () { pulisciModulo(); vistaLavoro(false); window.scrollTo({ top: 0, behavior: 'smooth' }); };

	$('crea').onclick = function () {
		if (this.disabled) return;
		errore('');
		var vu = $('videoUrl').value.trim();
		if (vu && !/(?:v=|youtu\.be\/|shorts\/|embed\/|live\/)[A-Za-z0-9_-]{11}/.test(vu) && !/^[A-Za-z0-9_-]{11}$/.test(vu)) { errore('Il link del video non sembra un video di YouTube: correggilo o lascia il campo vuoto.'); return; }
		var rich = richiesta(false);
		if (!rich) return;
		var v = { id: Date.now(), rich: rich, video: vu, nome: rich.artista + ' – ' + rich.titolo, stato: 'attesa' };
		coda.push(v); salvaCoda();
		if (inCorsa) {
			bip('scegli');
			avviso((window.SV_T ? SV_T('In coda') : 'In coda') + ': ' + v.nome);
			pulisciModulo(); vistaLavoro(false); window.scrollTo({ top: 0, behavior: 'smooth' });
		} else avviaCoda();
	};
	$('annullaCrea').onclick = function () { invoke('motore_annulla'); };

	function avviaCoda() { giro = []; prossima(); }
	/* ---------------- canzoni create: restano qui per riaprirle nell'editor più tardi ----------------
	   svCreaStoria: [{ txt, cartella, nome, quando, righe, controllata }]; «controllata» la mette l'editor quando salvi */
	var storiaTutte = false;
	function storia() { return json('svCreaStoria', []); }
	function aggiungiStoria(v, r) {
		var s = storia().filter(function (x) { return x.txt !== r.fatto; });
		s.unshift({ txt: r.fatto, cartella: r.cartella, nome: v.nome, quando: Date.now(), righe: r.righe || 0, controllata: false });
		scrivi('svCreaStoria', JSON.stringify(s.slice(0, 100)));
		disegnaStoria();
	}
	function quandoFa(ms) {
		var T = window.SV_T || function (x) { return x; }, d = new Date(ms), oggi = new Date();
		var ieri = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 1);
		var ora = d.toLocaleTimeString(window.SV_LOCALE || 'it-IT', { hour: '2-digit', minute: '2-digit' });
		if (d.toDateString() === oggi.toDateString()) return T('oggi') + ' ' + ora;
		if (d.toDateString() === ieri.toDateString()) return T('ieri') + ' ' + ora;
		return d.toLocaleDateString(window.SV_LOCALE || 'it-IT', { day: 'numeric', month: 'short', year: d.getFullYear() === oggi.getFullYear() ? undefined : 'numeric' });
	}
	function disegnaStoria() {
		var T = window.SV_T || function (x) { return x; };
		var tutte = storia(), vis = tutte.length && $('installa').hidden;
		$('storia').hidden = !vis;
		if (!vis) return;
		var solo = $('storiaSolo').checked, lista = tutte.filter(function (x) { return !solo || !x.controllata; });
		var mostra = storiaTutte ? lista : lista.slice(0, 8);
		$('storiaLista').innerHTML = mostra.map(function (c) {
			var st = (c.controllata ? '✅ ' + T('Controllata') : '⏳ ' + T('Da controllare')) + ' · ' + escH(quandoFa(c.quando)) + (c.righe ? ' · ' + c.righe + ' ' + T('righe') : '');
			return '<li class="cc-voce ' + (c.controllata ? 'st-fatta' : 'st-dacontrollare') + '" data-txt="' + escH(c.txt) + '"><div class="cc-info"><b data-no-traduci>' + escH(c.nome) + '</b><span class="cc-stato">' + st + '</span></div><div class="cc-azioni">' +
				'<a class="pulsante piccolo" href="editor.html?da=crea&p=' + encodeURIComponent(c.txt) + '" title="' + escH(T('Correggi nell\'editor')) + '">✏️</a>' +
				'<a class="pulsante piccolo" href="canto.html?p=' + encodeURIComponent(c.txt) + '" title="' + escH(T('Prova a cantarla')) + '">🎤</a>' +
				'<button class="piccolo" data-apri-storia="' + escH(c.cartella) + '" title="' + escH(T('Apri la cartella')) + '">📁</button>' +
				'<button class="piccolo" data-togli-storia title="' + escH(T('Togli dall\'elenco (la canzone resta sul disco)')) + '">✕</button></div></li>';
		}).join('') || '<li class="cc-vuota">' + escH(T('Nessuna canzone da controllare.')) + '</li>';
		$('storiaTutte').hidden = storiaTutte || lista.length <= 8;
		$('storiaTutte').textContent = T('Mostra tutte') + ' (' + lista.length + ')';
	}
	$('storiaLista').addEventListener('click', function (e) {
		var b = e.target.closest('button'); if (!b) return;
		if (b.hasAttribute('data-apri-storia')) { invoke('apri_cartella', { percorso: b.getAttribute('data-apri-storia') }); return; }
		if (b.hasAttribute('data-togli-storia')) {
			var txt = b.closest('li').getAttribute('data-txt');
			scrivi('svCreaStoria', JSON.stringify(storia().filter(function (x) { return x.txt !== txt; })));
			disegnaStoria();
		}
	});
	$('storiaSolo').checked = leggi('svCreaStoriaSolo', '') === '1';
	$('storiaSolo').addEventListener('change', function () { scrivi('svCreaStoriaSolo', this.checked ? '1' : ''); disegnaStoria(); });
	$('storiaTutte').onclick = function () { storiaTutte = true; disegnaStoria(); };
	/* le canzoni già pronte nella coda (create prima di questa versione) entrano anche qui */
	(function () {
		var s = storia(), c = false;
		coda.forEach(function (v) {
			if (v.stato === 'fatta' && v.esito && v.esito.fatto && !s.some(function (x) { return x.txt === v.esito.fatto; })) {
				s.push({ txt: v.esito.fatto, cartella: v.esito.cartella, nome: v.nome, quando: Date.now(), righe: v.esito.righe || 0, controllata: false }); c = true;
			}
		});
		if (c) scrivi('svCreaStoria', JSON.stringify(s.slice(0, 100)));
	})();
	disegnaStoria();
	/* «3 / 4»: questa è la terza delle quattro di questo giro (fatte + questa + in attesa); si aggiorna se ne aggiungi altre */
	function scriviConto() {
		if (!inCorsa || !corrente) return;
		var tot = giro.length + 1 + inAttesa().length;
		$('oraNome').textContent = '🎤 ' + corrente.nome + (tot > 1 ? ' · ' + (giro.length + 1) + ' / ' + tot : '');
	}
	function prossima() {
		var v = inAttesa()[0];
		if (!v) return fineCoda();
		inCorsa = true; occupato = true; corrente = v; v.stato = 'lavoro'; delete v.interrotta; dallaVoltaPrima = false; salvaCoda();
		ultimoPct = 0; restoLiscio = 0; disegnaPct(0); inizio = performance.now();
		scriviConto();
		segnaFase($('fasiCrea'), 'audio'); $('cosaFa').textContent = NOMI.audio; $('consiglio').textContent = CONSIGLI[0]; azzeraHw();
		vistaLavoro(!$('modulo').hidden && $('lavoro').hidden === false && !$('chiudiModulo').hidden);
		controllaModulo();
		clearInterval(timer); timer = setInterval(orologio, 1000); orologio();
		invoke('crea_canzone', { richiesta: v.rich }).then(function (r) {
			v.stato = 'fatta'; v.esito = { fatto: r.fatto, cartella: r.cartella, righe: r.righe };
			giro.push({ v: v, r: r }); salvaCoda();
			aggiungiStoria(v, r);
			scrivi('svRiscan', '1'); bip('scegli');
			if (window.SVtrofei) window.SVtrofei.assegna(null, 'creatore');
			if (v.video) invoke('video_online_imposta', { txt: r.fatto, url: v.video }).catch(function (e) { avviso(String(e)); });
			prossima();
		}, function (e) {
			clearInterval(timer);
			if (String(e) === 'Annullato.') {
				/* annullata: torna in attesa e la coda si ferma */
				v.stato = 'attesa'; corrente = null; inCorsa = false; occupato = false; salvaCoda();
				avviso(inAttesa().length > 1 ? 'Creazione annullata. Le altre canzoni restano in coda.' : 'Creazione annullata.');
				if (coda.length === 1) { coda = []; salvaCoda(); }
				mostraSolo('modulo'); controllaModulo(); return;
			}
			var sp = spiega(e);
			invoke('log_scrivi', { livello: 'CREA', testo: 'La canzone non è stata creata (' + v.nome + '): ' + sp.grezzo }).catch(function () {});
			if (!giro.length && !inAttesa().some(function (c) { return c !== v; }) && coda.length === 1) {
				/* una sola canzone: come prima, errore in alto e modulo ancora compilato */
				coda = []; salvaCoda(); corrente = null; inCorsa = false; occupato = false;
				mostraSolo('modulo'); controllaModulo(); erroreCrea(e); return;
			}
			v.stato = 'errore'; v.msg = sp.frase; giro.push({ v: v, errore: true }); salvaCoda();
			prossima();
		});
	}
	function fineCoda() {
		inCorsa = false; occupato = false; corrente = null; clearInterval(timer); controllaModulo();
		var fatte = giro.filter(function (g) { return !g.errore; });
		if (giro.length === 1 && fatte.length === 1 && coda.length === 1) {
			/* una sola canzone: la schermata «Canzone pronta!» di sempre */
			coda = []; salvaCoda(); finito(fatte[0].r, fatte[0].v); return;
		}
		var modAperto = !$('chiudiModulo').hidden;
		mostraSolo('modulo'); $('chiudiModulo').hidden = true;
		if (!modAperto) pulisciModulo();
		if (giro.length) {
			var T = window.SV_T || function (x) { return x; };
			avviso('🎉 ' + T('Coda finita') + ': ' + fatte.length + ' ' + T(fatte.length === 1 ? 'canzone pronta' : 'canzoni pronte') + (giro.length > fatte.length ? ', ' + (giro.length - fatte.length) + ' ' + T('non riuscite') : ''));
			$('coda').scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}

	function finito(r, v) {
		disegnaPct(100);
		mostraSolo('fatto');
		$('fattoNome').textContent = v.nome;
		var min = Math.floor(r.sec / 60), sec = r.sec % 60;
		var n = [['📝', r.righe, 'righe'], ['🎵', r.note, 'note'], ['⭐', r.oro, 'note d\'oro'], ['🥁', String(r.bpm).replace('.', ','), 'BPM'], ['⏱️', min + ':' + ('0' + sec).slice(-2), 'minuti di lavoro']];
		if (r.incerte) n.push(['⚠️', r.incerte, 'note da controllare']);
		if (r.duetto) n.push(['👥', '2', 'voci (duetto)']);
		if (r.metodo === 'aligner') n.push(['🎯', '✓', 'sillabe a tempo']);
		$('numeri').innerHTML = n.map(function (x) { return '<div><span>' + x[0] + '</span><b>' + x[1] + '</b><small>' + x[2] + '</small></div>'; }).join('');
		$('prova').href = 'canto.html?p=' + encodeURIComponent(r.fatto);
		$('correggi').href = 'editor.html?da=crea&p=' + encodeURIComponent(r.fatto);
		$('apri').onclick = function () { invoke('apri_cartella', { percorso: r.cartella }); };
	}
	$('altra').onclick = function () { pulisciModulo(); mostraSolo('modulo'); };

	window.addEventListener('beforeunload', function (e) { if (occupato) { e.preventDefault(); e.returnValue = ''; } });
	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && !occupato && !/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) location.href = 'index.html';
	});
	document.addEventListener('click', function (e) {
		var a = e.target.closest && e.target.closest('a[href="index.html"]');
		var msg = inAttesa().length ? 'Sta ancora lavorando. Se esci, la canzone in corso si ferma; le altre restano in coda e le riprendi quando torni. Vuoi uscire?' : 'Sta ancora lavorando. Se esci, la creazione si ferma. Vuoi uscire?';
		if (a && occupato && !confirm(window.SV_T ? SV_T(msg) : msg)) { e.preventDefault(); e.stopPropagation(); }
		else if (a && occupato) { if (corrente) { corrente.stato = 'attesa'; salvaCoda(); } invoke('motore_annulla'); }
	}, true);

	controllaMotore().catch(function (e) { errore('Non riesco a controllare il motore: ' + e); });
})();
