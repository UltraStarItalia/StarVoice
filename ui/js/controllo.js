/* StarVoice - controllo delle canzoni */
(function () {
	'use strict';
	var T = window.__TAURI__, invoke = T.core.invoke;
	var $ = function (id) { return document.getElementById(id); };
	var esc = function (s) { return String(s || '').replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
	var cartelle = []; try { cartelle = JSON.parse(localStorage.getItem('svCartelle') || '[]'); } catch (e) {}
	/* filtro a scelta multipla: errori, avvisi, consigli (si accendono e spengono da soli) */
	var esiti = [], scelte = (localStorage.getItem('svControlloGravita') || 'errore,avviso').split(',').filter(function (g) { return /^(errore|avviso|info)$/.test(g); });
	var PESO = { errore: 0, avviso: 1, info: 2 };
	function passa(p) { return !scelte.length || scelte.indexOf(p.gravita) >= 0; }
	function mostra() {
		var q = $('cerca').value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), n = { errore: 0, avviso: 0, info: 0 }, ok = 0;
		esiti.forEach(function (e) { if (!e.problemi.length) ok++; e.problemi.forEach(function (p) { n[p.gravita]++; }); });
		$('riassunto').innerHTML = '<span class="r-err"><b>' + n.errore + '</b> errori</span><span class="r-avv"><b>' + n.avviso + '</b> avvisi</span><span class="r-info"><b>' + n.info + '</b> consigli</span><span class="r-ok"><b>' + ok + '</b> canzoni perfette su ' + esiti.length + '</span>';
		Array.prototype.forEach.call($('filtro').querySelectorAll('button'), function (b) {
			var g = b.getAttribute('data-g'), on = scelte.indexOf(g) >= 0;
			b.classList.toggle('attivo', on); b.setAttribute('aria-pressed', on ? 'true' : 'false');
			var c = b.querySelector('.n'); if (c) c.textContent = n[g];
		});
		var lista = esiti.filter(function (e) {
			if (q && (e.artista + ' ' + e.titolo).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().indexOf(q) < 0) return false;
			return e.problemi.some(passa);
		});
		lista.sort(function (a, b) { return Math.min.apply(null, a.problemi.map(function (p) { return PESO[p.gravita]; })) - Math.min.apply(null, b.problemi.map(function (p) { return PESO[p.gravita]; })); });
		var max = 300;
		$('elenco').innerHTML = lista.slice(0, max).map(function (e) {
			var enc = encodeURIComponent(e.percorso);
			return '<div class="voce-controllo"><div class="vc-testa"><b>' + esc(e.titolo) + '</b><small>' + esc(e.artista) + '</small>' +
				'<span class="vc-azioni"><a class="pulsante" href="editor.html?da=controllo&p=' + enc + '" title="Apri nell\'editor per correggere">✏️ Editor</a><button data-apri="' + esc(e.cartella) + '" title="Apri la cartella della canzone">📁</button><a class="pulsante" href="canto.html?p=' + enc + '" title="Prova a cantarla">🎤</a></span></div>' +
				'<ul>' + e.problemi.filter(passa).sort(function (a, b) { return PESO[a.gravita] - PESO[b.gravita]; }).map(function (p) { return '<li class="g-' + p.gravita + '">' + esc(p.testo) + '</li>'; }).join('') + '</ul></div>';
		}).join('') + (lista.length > max ? '<p class="aiuto">…e altre ' + (lista.length - max) + ' canzoni: usa la ricerca per trovarle.</p>' : '');
		$('vuoto').hidden = lista.length > 0;
	}
	$('elenco').addEventListener('click', function (e) { var b = e.target.closest('[data-apri]'); if (b) invoke('apri_cartella', { percorso: b.getAttribute('data-apri') }); });
	Array.prototype.forEach.call($('filtro').querySelectorAll('button'), function (b) {
		b.onclick = function () {
			var g = b.getAttribute('data-g');
			if (scelte.indexOf(g) >= 0) scelte = scelte.filter(function (x) { return x !== g; }); else scelte.push(g);
			localStorage.setItem('svControlloGravita', scelte.join(','));
			if (window.SV) SV.bip('scegli');
			mostra();
		};
	});
	$('cerca').addEventListener('input', mostra);
	$('vai').onclick = function () {
		if (!cartelle.length) { $('stato').textContent = 'Prima scegli una cartella delle canzoni (Impostazioni › Cartelle).'; return; }
		var b = this, t0 = performance.now(); b.disabled = true; $('stato').textContent = '🔎 Controllo in corso…';
		invoke('controlla_canzoni', { cartelle: cartelle }).then(function (r) {
			esiti = r || []; b.disabled = false; b.textContent = '🔁 Controlla di nuovo';
			$('stato').textContent = esiti.length + ' canzoni controllate in ' + ((performance.now() - t0) / 1000).toFixed(1).replace('.', ',') + ' secondi.';
			$('risultati').hidden = false; mostra();
		}, function (e) { b.disabled = false; $('stato').textContent = 'Errore: ' + e; });
	};
	document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) location.href = 'libreria.html'; });
	$('vai').click();
})();
