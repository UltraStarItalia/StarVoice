/* StarVoice · Guida completa: capitoli, ricerca e stampa.
 * I testi sono in js/manuale-testi.js (generato da strumenti/costruisci_manuale.py). */
(function () {
	'use strict';
	var $ = function (id) { return document.getElementById(id); };
	var T = window.SV_T || function (s) { return s; };
	var TUTTI = window.SV_MANUALE || {};
	var CAP = TUTTI[window.SV_LINGUA] || TUTTI.it || [];
	/* tra parentesi quadre ma non tasti: segnaposto dei duetti e intestazioni dei testi */
	var NON_TASTI = /^(P\d.*|Tutti|Ritornello|Chorus|Refrain|Estribillo)$/;

	function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
	function quadre(s, dentroGrassetto) {
		return s.replace(/\[([^\]]{1,20})\]/g, function (t, x) {
			return dentroGrassetto || NON_TASTI.test(x) ? '<code>[' + x + ']</code>' : '<kbd>' + x + '</kbd>';
		});
	}
	function riga(p) {
		var s = esc(p), out = '', parti = s.split('**');
		for (var i = 0; i < parti.length; i++) out += i % 2 ? '<b>' + quadre(parti[i], true) + '</b>' : quadre(parti[i], false);
		return out;
	}
	function paragrafi(lista) {
		var html = '', elenco = false;
		lista.forEach(function (p) {
			if (p.indexOf('- ') === 0) {
				if (!elenco) { html += '<ul>'; elenco = true; }
				html += '<li>' + riga(p.slice(2)) + '</li>';
			} else {
				if (elenco) { html += '</ul>'; elenco = false; }
				html += '<p>' + riga(p) + '</p>';
			}
		});
		return html + (elenco ? '</ul>' : '');
	}

	/* ---------- costruzione ---------- */
	var indice = '', testo = '';
	CAP.forEach(function (c, i) {
		indice += '<li><a href="#' + c.id + '" data-cap="' + c.id + '"><span>' + c.ico + '</span>' + esc(c.t) + '</a></li>';
		testo += '<section class="mn-capitolo" id="' + c.id + '"><h2><span class="mn-num">' + (i + 1) + '</span>' + c.ico + ' ' + esc(c.t) + '</h2>';
		c.s.forEach(function (s) {
			testo += '<div class="mn-sezione"><h3>' + esc(s.h) + '</h3>' + paragrafi(s.p) + '</div>';
		});
		testo += '</section>';
	});
	$('indice').innerHTML = indice;
	$('testo').innerHTML = testo;
	var sezioni = Array.prototype.slice.call(document.querySelectorAll('.mn-sezione'));
	var capitoli = Array.prototype.slice.call(document.querySelectorAll('.mn-capitolo'));
	var voci = Array.prototype.slice.call(document.querySelectorAll('#indice a'));
	sezioni.forEach(function (s) { s._orig = s.innerHTML; s._testo = s.textContent.toLowerCase(); });

	/* ---------- capitolo in vista evidenziato nell'indice ---------- */
	function evidenzia() {
		var att = null, cima = document.querySelector('.mn-corpo').getBoundingClientRect().top;
		capitoli.forEach(function (c) { if (!c.hidden && c.getBoundingClientRect().top - cima < 90) att = c.id; });
		if (!att) { var v = capitoli.filter(function (c) { return !c.hidden; })[0]; att = v && v.id; }
		voci.forEach(function (a) { a.classList.toggle('attivo', a.getAttribute('data-cap') === att); });
	}
	/* capture: la pagina può scorrere nel body invece che nella finestra */
	document.addEventListener('scroll', evidenzia, { passive: true, capture: true });
	voci.forEach(function (a) {
		a.addEventListener('click', function (e) {
			e.preventDefault();
			var c = $(a.getAttribute('data-cap'));
			if (c.hidden) { $('cerca').value = ''; cerca(); }
			c.scrollIntoView({ behavior: 'smooth', block: 'start' });
			history.replaceState(null, '', '#' + c.id);
		});
	});

	/* ---------- ricerca ---------- */
	function senzaAccenti(s) { return s.normalize ? s.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : s; }
	sezioni.forEach(function (s) { s._piano = senzaAccenti(s._testo); });
	function sottolinea(el, parole) {
		var giro = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodi = [], n;
		while ((n = giro.nextNode())) nodi.push(n);
		nodi.forEach(function (t) {
			var v = t.nodeValue, piano = senzaAccenti(v.toLowerCase()), pezzi = [], da = 0;
			var re = new RegExp(parole.map(function (p) { return p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('|'), 'g'), m;
			while ((m = re.exec(piano))) { if (!m[0]) break; pezzi.push([m.index, m.index + m[0].length]); }
			if (!pezzi.length) return;
			var f = document.createDocumentFragment();
			pezzi.forEach(function (p) {
				if (p[0] > da) f.appendChild(document.createTextNode(v.slice(da, p[0])));
				var mk = document.createElement('mark'); mk.textContent = v.slice(p[0], p[1]); f.appendChild(mk);
				da = p[1];
			});
			if (da < v.length) f.appendChild(document.createTextNode(v.slice(da)));
			t.parentNode.replaceChild(f, t);
		});
	}
	function cerca() {
		var q = senzaAccenti($('cerca').value.trim().toLowerCase());
		var parole = q.split(/\s+/).filter(function (p) { return p.length > 1; });
		var trovate = 0;
		sezioni.forEach(function (s) {
			s.innerHTML = s._orig;
			var ok = !parole.length || parole.every(function (p) { return s._piano.indexOf(p) >= 0; });
			s.hidden = !ok;
			if (ok && parole.length) { trovate++; sottolinea(s, parole); }
		});
		capitoli.forEach(function (c) { c.hidden = !c.querySelector('.mn-sezione:not([hidden])'); });
		voci.forEach(function (a) { a.parentNode.classList.toggle('spento', $(a.getAttribute('data-cap')).hidden); });
		$('esito').textContent = !parole.length ? '' : trovate ? trovate + ' ' + T(trovate === 1 ? 'risultato' : 'risultati') : T('Nessun risultato: prova con un\'altra parola.');
		document.body.classList.toggle('mn-ricerca', parole.length > 0);
		evidenzia();
	}
	$('cerca').addEventListener('input', cerca);

	/* ---------- tasti e stampa ---------- */
	document.addEventListener('keydown', function (e) {
		if (e.key === 'Escape' && !e.defaultPrevented) {
			if ($('cerca').value) { $('cerca').value = ''; cerca(); e.preventDefault(); return; }
			location.href = 'index.html';
		} else if ((e.key === 'f' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && document.activeElement !== $('cerca'))) {
			e.preventDefault(); $('cerca').focus(); $('cerca').select();
		}
	});
	$('stampa').onclick = function () {
		if ($('cerca').value) { $('cerca').value = ''; cerca(); }
		window.print();
	};

	/* apre un capitolo preciso: manuale.html#microfoni */
	var h = location.hash.slice(1);
	if (h && $(h)) setTimeout(function () { $(h).scrollIntoView({ block: 'start' }); evidenzia(); }, 30);
	evidenzia();
})();
