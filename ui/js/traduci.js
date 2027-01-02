// Traduzione dell'interfaccia di StarVoice (it di base, poi en/fr/es/de/eo).
// Le chiavi sono le frasi italiane (strumenti/traduzioni*.tsv → js/lingue.js).
(function () {
	'use strict';
	var LINGUE = ['it', 'en', 'fr', 'es', 'de', 'eo'];
	var lingua = null;
	try { lingua = localStorage.getItem('svLingua'); } catch (e) {}
	if (LINGUE.indexOf(lingua) < 0) {
		lingua = String(navigator.language || 'it').slice(0, 2).toLowerCase();
		if (LINGUE.indexOf(lingua) < 0) lingua = 'en';
	}
	var DIZ = (window.SV_DIZ && window.SV_DIZ[lingua]) || null;
	var LOCALE = { it: 'it-IT', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', de: 'de-DE', eo: 'eo' }[lingua];
	document.documentElement.lang = lingua;

	// Nomi delle note: Do Re Mi per it/fr/es, lettere per en/de.
	var NOTE = {
		it: ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'],
		fr: ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'],
		es: ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'],
		en: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'],
		de: ['C', 'Cis', 'D', 'Dis', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H'],
		eo: ['Do', 'Do#', 'Re', 'Re#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si']
	}[lingua];
	window.SV_NOTE = NOTE;
	window.SV_LOCALE = LOCALE;
	window.SV_LINGUA = lingua;

	// Chiavi ordinate dalla più lunga, per le sostituzioni dentro frasi più grandi.
	var lunghe = DIZ ? Object.keys(DIZ).filter(function (k) { return k.length >= 3; })
		.sort(function (a, b) { return b.length - a.length; }) : [];
	var lettera = /[A-Za-zÀ-ÿ]/;

	function traduci(s) {
		if (!DIZ || !s) return s;
		var t = s.trim();
		if (!t || !lettera.test(t)) return s;
		if (DIZ[t]) return s.replace(t, DIZ[t]);
		// Senza emoji o simboli iniziali (es. "🏠 Menu")
		var m = t.match(/^([^A-Za-zÀ-ÿ0-9"«(]+)(.+)$/);
		if (m && DIZ[m[2].trim()]) return s.replace(m[2].trim(), DIZ[m[2].trim()]);
		var r = s, cambiato = false;
		for (var i = 0; i < lunghe.length; i++) {
			var k = lunghe[i];
			var p = r.indexOf(k);
			while (p >= 0) {
				var prima = p > 0 ? r[p - 1] : ' ', dopo = r[p + k.length] || ' ';
				if (!lettera.test(prima) && !lettera.test(dopo)) {
					r = r.slice(0, p) + DIZ[k] + r.slice(p + k.length);
					cambiato = true;
					p = r.indexOf(k, p + DIZ[k].length);
				} else p = r.indexOf(k, p + 1);
			}
			if (r.length < 3) break;
		}
		return cambiato ? r : s;
	}

	// Titoli, artisti e testi delle canzoni non si traducono mai.
	var NO = '[data-no-traduci],.tit,.artista,#titolo,#sottotitolo,#pTitolo,#pArtista,.riga,#tit,#art,#fattoNome,.vc-testa>b,.vc-testa>small,#classifica small,.no-traduci';
	var ATTR = ['title', 'placeholder', 'aria-label', 'data-aiuto', 'data-desc', 'alt'];
	var fatti = new WeakMap();
	function nodo(n) {
		if (n.nodeType === 3) {
			var par = n.parentNode;
			if (par && /^(SCRIPT|STYLE|TEXTAREA)$/.test(par.nodeName)) return;
			if (par && par.closest && par.closest(NO)) return;
			if (fatti.get(n) === n.nodeValue) return;
			var v = traduci(n.nodeValue);
			if (v !== n.nodeValue) n.nodeValue = v;
			fatti.set(n, n.nodeValue);
			return;
		}
		if (n.nodeType !== 1) return;
		if (/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.nodeName) || (n.matches && n.matches(NO))) return;
		for (var i = 0; i < ATTR.length; i++) {
			var a = n.getAttribute(ATTR[i]);
			if (a) { var v2 = traduci(a); if (v2 !== a) n.setAttribute(ATTR[i], v2); }
		}
		if (n.nodeName === 'INPUT' && /^(button|submit)$/.test(n.type) && n.value) n.value = traduci(n.value);
		for (var c = n.firstChild; c; c = c.nextSibling) nodo(c);
	}

	window.SV_T = function (s) { return traduci(s); };

	/* Pulsanti in alto tutti uguali: icona sopra, scritta sotto, stessa altezza.
	   Funziona da solo anche sui pulsanti aggiunti o cambiati dopo. */
	var SEL_PULS = '.testata:has(.logo) > a:not(.logo), .testata:has(.logo) > button';
	function ordinaPulsante(b) {
		if (b.querySelector('.ico')) return;
		var t = b.textContent.trim();
		var m = t.match(/^([^A-Za-zÀ-ÿ0-9]+?)\s+(.+)$/);
		var ico = m ? m[1] : '•', lbl = m ? m[2] : t;
		b.textContent = '';
		var i = document.createElement('span'); i.className = 'ico'; i.textContent = ico;
		var l = document.createElement('span'); l.className = 'lbl'; l.textContent = lbl;
		b.appendChild(i); b.appendChild(l);
		b.classList.add('puls-testata');
	}
	function ordinaTutti() {
		try { Array.prototype.forEach.call(document.querySelectorAll(SEL_PULS), ordinaPulsante); } catch (e) {}
	}
	function avviaPulsanti() {
		ordinaTutti();
		var h = document.querySelector('.testata');
		if (h) new MutationObserver(ordinaTutti).observe(h, { childList: true, subtree: true });
	}
	if (document.body) avviaPulsanti(); else document.addEventListener('DOMContentLoaded', avviaPulsanti);
	if (DIZ) {
		var al = window.alert, co = window.confirm;
		window.alert = function (m) { return al.call(window, traduci(String(m))); };
		window.confirm = function (m) { return co.call(window, traduci(String(m))); };
	}
	document.title = traduci(document.title);
	if (!DIZ) return;

	function avvia() {
		nodo(document.body);
		new MutationObserver(function (lista) {
			lista.forEach(function (m) {
				if (m.type === 'characterData') nodo(m.target);
				else if (m.type === 'attributes') {
					var a = m.target.getAttribute(m.attributeName);
					if (a) { var v = traduci(a); if (v !== a) m.target.setAttribute(m.attributeName, v); }
				} else m.addedNodes.forEach(nodo);
			});
		}).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
	}
	if (document.body) avvia(); else document.addEventListener('DOMContentLoaded', avvia);
})();
