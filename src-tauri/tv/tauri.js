/* StarVoice sulla TV: fa credere alle pagine di essere dentro al programma.
   I comandi vanno al PC con fetch, gli eventi (voce dei microfoni, tasti del telefono) arrivano con EventSource,
   i file delle canzoni si leggono da /tv/file. */
(function () {
	if (window.__TAURI__) return;
	window.SV_TVWEB = true;
	var html = document.documentElement;
	html.classList.add('sv-tvweb');

	/* impostazioni del PC: la prima volta tutte, poi sempre le cartelle delle canzoni */
	try {
		var x = new XMLHttpRequest();
		x.open('GET', '/tv/impostazioni', false); x.send(null);
		if (x.status === 200) {
			var imp = JSON.parse(x.responseText || '{}') || {}, prima = localStorage.getItem('svTvPreso') !== '1';
			/* cose solo della TV (ritardo, schermo, coda, preferiti...): prese dal PC solo se mancano */
			var proprie = { svRitardo: 1, svTV: 1, svCoda: 1, svPreferiti: 1, svRecenti: 1, svPlaylist: 1, svLibRaccolta: 1, svGuidaFatta: 1 };
			Object.keys(imp).forEach(function (k) {
				if (k === 'svLibreria' || k === 'svTvPreso') return;
				if (prima || !proprie[k] || localStorage.getItem(k) === null) localStorage.setItem(k, imp[k]);
			});
			localStorage.setItem('svTvPreso', '1');
			/* sulla TV tutto più grande, come nella modalità TV del programma */
			if (prima) localStorage.setItem('svTV', '1');
		}
	} catch (e) {}

	function file(p) { return '/tv/file?p=' + encodeURIComponent(p); }
	function manda(cmd, args) {
		return fetch('/tv/invoke', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cmd: cmd, args: args || {} }), credentials: 'same-origin' })
			.then(function (r) { if (r.status === 403) { location.href = '/'; throw 'Scrivi di nuovo il codice'; } return r.json(); })
			.then(function (j) { if (j && Object.prototype.hasOwnProperty.call(j, 'err')) throw j.err; return j ? j.ok : null; });
	}
	function schermoIntero(attivo) {
		var dentro = !!(document.fullscreenElement || document.webkitFullscreenElement);
		var vuole = attivo === null || attivo === undefined ? !dentro : !!attivo;
		try {
			if (vuole && !dentro) (html.requestFullscreen || html.webkitRequestFullscreen).call(html);
			else if (!vuole && dentro) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
		} catch (e) {}
		return Promise.resolve(vuole);
	}
	function invoke(cmd, args) {
		args = args || {};
		switch (cmd) {
			case 'leggi_file':
				return fetch(file(args.percorso), { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw 'Non trovo il file sul PC.'; return r.arrayBuffer(); });
			case 'schermo_intero': return schermoIntero(args.attivo);
			case 'esci': location.href = '/index.html'; return Promise.resolve(null);
			case 'apri_cartella': return Promise.resolve(null);
		}
		return manda(cmd, args);
	}

	/* eventi dal PC */
	var ascoltatori = {}, sorgente = null;
	function apri() {
		sorgente = new EventSource('/tv/eventi');
		sorgente.onmessage = function (m) {
			var d; try { d = JSON.parse(m.data); } catch (e) { return; }
			(ascoltatori[d.e] || []).slice().forEach(function (f) { try { f({ event: d.e, payload: d.p }); } catch (e) { if (window.console) console.error(e); } });
		};
	}
	function listen(nome, f) {
		if (!sorgente) apri();
		(ascoltatori[nome] = ascoltatori[nome] || []).push(f);
		return Promise.resolve(function () { var a = ascoltatori[nome]; if (a) { var i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } });
	}
	/* la pagina resta collegata anche se nessuno ascolta, così il PC sa che la TV c'è */
	apri();

	window.__TAURI__ = {
		core: { invoke: invoke, convertFileSrc: file },
		event: { listen: listen, emit: function () { return Promise.resolve(); } },
		dialog: { open: function () { alert('Le cartelle delle canzoni si scelgono dal PC.'); return Promise.resolve(null); } }
	};

	/* telecomando LG: Indietro (461) fa come Esc; i tasti colorati come scorciatoie */
	document.addEventListener('keydown', function (e) {
		var k = e.keyCode, nuovo = null;
		if (k === 461 || k === 10009) nuovo = { key: 'Escape', code: 'Escape', keyCode: 27 };
		else if (k === 415 || k === 19) nuovo = { key: ' ', code: 'Space', keyCode: 32 };
		if (!nuovo) return;
		e.preventDefault(); e.stopPropagation();
		var ev = new KeyboardEvent('keydown', { key: nuovo.key, code: nuovo.code, bubbles: true, cancelable: true });
		try { Object.defineProperty(ev, 'keyCode', { get: function () { return nuovo.keyCode; } }); } catch (x) {}
		(document.activeElement || document.body).dispatchEvent(ev);
	}, true);
})();
