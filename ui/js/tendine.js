// Tendine (menu a scelta) di StarVoice: sostituiscono l'elenco grigio di Windows
// con uno nello stile del programma, con le bandiere vere al posto delle emoji
// (Windows non disegna le bandiere emoji). Il <select> originale resta nascosto
// e riceve valore ed eventi, così il resto del codice non cambia.
(function () {
	'use strict';
	var BAND = {
		it: '<svg viewBox="0 0 3 2"><rect width="1" height="2" fill="#009246"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ce2b37"/></svg>',
		fr: '<svg viewBox="0 0 3 2"><rect width="1" height="2" fill="#0055a4"/><rect x="1" width="1" height="2" fill="#fff"/><rect x="2" width="1" height="2" fill="#ef4135"/></svg>',
		es: '<svg viewBox="0 0 3 2"><rect width="3" height="2" fill="#aa151b"/><rect y=".5" width="3" height="1" fill="#f1bf00"/></svg>',
		de: '<svg viewBox="0 0 5 3"><rect width="5" height="1" fill="#000"/><rect y="1" width="5" height="1" fill="#dd0000"/><rect y="2" width="5" height="1" fill="#ffce00"/></svg>',
		gb: '<svg viewBox="0 0 60 40"><rect width="60" height="40" fill="#012169"/><path d="M0 0L60 40M60 0L0 40" stroke="#fff" stroke-width="8"/><path d="M0 0L60 40M60 0L0 40" stroke="#c8102e" stroke-width="3"/><path d="M30 0V40M0 20H60" stroke="#fff" stroke-width="12"/><path d="M30 0V40M0 20H60" stroke="#c8102e" stroke-width="7"/></svg>',
		pt: '<svg viewBox="0 0 3 2"><rect width="3" height="2" fill="#da291c"/><rect width="1.2" height="2" fill="#046a38"/></svg>',
		nl: '<svg viewBox="0 0 3 3"><rect width="3" height="1" fill="#ae1c28"/><rect y="1" width="3" height="1" fill="#fff"/><rect y="2" width="3" height="1" fill="#21468b"/></svg>',
		pl: '<svg viewBox="0 0 8 5"><rect width="8" height="5" fill="#dc143c"/><rect width="8" height="2.5" fill="#fff"/></svg>',
		ro: '<svg viewBox="0 0 3 2"><rect width="1" height="2" fill="#002b7f"/><rect x="1" width="1" height="2" fill="#fcd116"/><rect x="2" width="1" height="2" fill="#ce1126"/></svg>'
	};
	BAND.en = BAND.gb;
	var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
	/* "🇮🇹 Italiano" → bandiera disegnata + testo */
	function contenuto(testo) {
		var t = String(testo || '').trim();
		var cp = Array.from(t);
		var a = cp[0] ? cp[0].codePointAt(0) : 0, b = cp[1] ? cp[1].codePointAt(0) : 0;
		if (a >= 0x1F1E6 && a <= 0x1F1FF && b >= 0x1F1E6 && b <= 0x1F1FF) {
			var cc = String.fromCharCode(a - 0x1F1E6 + 97) + String.fromCharCode(b - 0x1F1E6 + 97);
			var resto = cp.slice(2).join('').trim();
			if (BAND[cc]) return '<span class="tb-band">' + BAND[cc] + '</span><span class="tb-testo">' + esc(resto) + '</span>';
		}
		return '<span class="tb-testo">' + esc(t) + '</span>';
	}
	window.SVbandiera = function (cc) { return BAND[cc] || ''; };

	var aperta = null; /* { sel, lista, btn, i } */
	function chiudi(rifocus) {
		if (!aperta) return false;
		var a = aperta; aperta = null;
		a.lista.remove(); a.btn.setAttribute('aria-expanded', 'false'); a.btn.classList.remove('aperta');
		if (rifocus) a.btn.focus();
		return true;
	}
	function scegli(sel, i) {
		if (sel.selectedIndex !== i) {
			sel.selectedIndex = i;
			sel.dispatchEvent(new Event('input', { bubbles: true }));
			sel.dispatchEvent(new Event('change', { bubbles: true }));
		}
		aggiorna(sel);
		if (window.SV && SV.bip) SV.bip('scegli');
	}
	function evidenzia(i) {
		if (!aperta) return;
		var li = aperta.lista.children;
		if (!li.length) return;
		i = Math.max(0, Math.min(li.length - 1, i));
		for (var k = 0; k < li.length; k++) li[k].classList.toggle('su', k === i);
		aperta.i = i; li[i].focus({ preventScroll: true }); li[i].scrollIntoView({ block: 'nearest' });
	}
	function apri(sel, btn) {
		chiudi();
		if (sel.disabled) return;
		var lista = document.createElement('ul');
		lista.className = 'tendina-lista'; lista.setAttribute('role', 'listbox'); lista.setAttribute('data-no-traduci', '');
		Array.prototype.forEach.call(sel.options, function (o, i) {
			var li = document.createElement('li');
			li.setAttribute('role', 'option'); li.tabIndex = -1;
			if (o.disabled) li.className = 'spento';
			if (i === sel.selectedIndex) li.setAttribute('aria-selected', 'true');
			li.innerHTML = contenuto(o.textContent);
			li.onclick = function (e) { e.stopPropagation(); if (o.disabled) return; scegli(sel, i); chiudi(true); };
			li.onmousemove = function () { if (aperta && aperta.i !== i) evidenzia(i); };
			lista.appendChild(li);
		});
		document.body.appendChild(lista);
		var r = btn.getBoundingClientRect(), z = parseFloat(getComputedStyle(document.body).zoom) || 1;
		var h = Math.min(lista.scrollHeight, 340), sotto = window.innerHeight - r.bottom - 10, sopra = r.top - 10;
		lista.style.minWidth = (r.width / z) + 'px';
		lista.style.left = (Math.min(r.left, window.innerWidth - Math.max(r.width, lista.offsetWidth * z) - 8) / z) + 'px';
		if (sotto >= Math.min(h, 200) || sotto >= sopra) { lista.style.top = ((r.bottom + 6) / z) + 'px'; lista.style.maxHeight = (Math.min(340, sotto) / z) + 'px'; }
		else { lista.style.top = ((r.top - 6 - Math.min(h, sopra)) / z) + 'px'; lista.style.maxHeight = (Math.min(340, sopra) / z) + 'px'; }
		btn.setAttribute('aria-expanded', 'true'); btn.classList.add('aperta');
		aperta = { sel: sel, lista: lista, btn: btn, i: sel.selectedIndex };
		lista.addEventListener('keydown', function (e) {
			var k = e.key;
			if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Home' || k === 'End' || k === 'PageDown' || k === 'PageUp') {
				e.preventDefault(); e.stopPropagation();
				var n = aperta.lista.children.length;
				evidenzia(k === 'ArrowDown' ? aperta.i + 1 : k === 'ArrowUp' ? aperta.i - 1 : k === 'Home' || k === 'PageUp' ? 0 : n - 1);
			} else if (k === 'Enter' || k === ' ') {
				e.preventDefault(); e.stopPropagation();
				var o = sel.options[aperta.i];
				if (o && !o.disabled) scegli(sel, aperta.i);
				chiudi(true);
			} else if (k === 'Escape' || k === 'Tab') {
				e.preventDefault(); e.stopPropagation(); chiudi(true);
			} else if (k.length === 1) { /* salta all'opzione che inizia con quella lettera */
				var l = k.toLowerCase(), li = aperta.lista.children;
				for (var q = 1; q <= li.length; q++) { var j = (aperta.i + q) % li.length; if (li[j].textContent.trim().toLowerCase().indexOf(l) === 0) { evidenzia(j); break; } }
				e.stopPropagation();
			}
		});
		evidenzia(Math.max(0, sel.selectedIndex));
	}
	function aggiorna(sel) {
		var t = sel._tendina; if (!t) return;
		var o = sel.options[sel.selectedIndex];
		var testo = o ? o.textContent : '';
		var firma = testo + '|' + sel.disabled + '|' + sel.options.length + '|' + (sel.hidden || sel.style.display === 'none');
		if (t.firma === firma) return;
		t.firma = firma;
		t.btn.innerHTML = contenuto(testo) + '<span class="tb-freccia" aria-hidden="true"></span>';
		t.btn.disabled = sel.disabled;
		t.box.hidden = sel.hidden || sel.style.display === 'none';
	}
	function migliora(sel) {
		if (sel._tendina || sel.multiple || sel.size > 1 || sel.classList.contains('nativo')) return;
		var box = document.createElement('span');
		box.className = 'tendina ' + sel.className.split(/\s+/).filter(Boolean).map(function (c) { return 'td-' + c; }).join(' ');
		box.setAttribute('data-no-traduci', '');
		var btn = document.createElement('button');
		btn.type = 'button'; btn.className = 'tendina-btn';
		btn.setAttribute('aria-haspopup', 'listbox'); btn.setAttribute('aria-expanded', 'false');
		var aiuto = sel.getAttribute('data-aiuto') || sel.getAttribute('title');
		if (aiuto) { btn.setAttribute('data-aiuto', aiuto); sel.removeAttribute('title'); sel.removeAttribute('data-aiuto'); }
		if (sel.id) btn.setAttribute('data-per', sel.id);
		box.appendChild(btn);
		sel.parentNode.insertBefore(box, sel.nextSibling);
		sel.classList.add('sel-nascosto'); sel.tabIndex = -1; sel.setAttribute('aria-hidden', 'true');
		sel._tendina = { box: box, btn: btn, firma: '' };
		btn.onclick = function (e) { e.stopPropagation(); if (aperta && aperta.sel === sel) chiudi(true); else apri(sel, btn); };
		btn.addEventListener('keydown', function (e) {
			if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.altKey || e.key === 'Enter' || e.key === ' ' || e.key === 'F4') { e.preventDefault(); e.stopPropagation(); apri(sel, btn); }
		});
		sel.addEventListener('change', function () { aggiorna(sel); });
		/* un <label> che contiene il select apre la tendina */
		var lab = sel.closest('label');
		if (lab) lab.addEventListener('click', function (e) { if (e.target === lab) { e.preventDefault(); btn.focus(); } });
		aggiorna(sel);
	}
	function tutte() { Array.prototype.forEach.call(document.querySelectorAll('select'), migliora); }
	/* il codice cambia valori e opzioni dei select: li ricontrollo spesso (costa pochissimo) */
	setInterval(function () {
		Array.prototype.forEach.call(document.querySelectorAll('select.sel-nascosto'), aggiorna);
		if (aperta && !document.body.contains(aperta.btn)) chiudi();
	}, 300);
	new MutationObserver(function (lista) {
		for (var i = 0; i < lista.length; i++) if (lista[i].addedNodes.length) { tutte(); break; }
	}).observe(document.documentElement, { childList: true, subtree: true });
	document.addEventListener('mousedown', function (e) { if (aperta && !aperta.lista.contains(e.target) && !aperta.btn.contains(e.target)) chiudi(); }, true);
	window.addEventListener('resize', function () { chiudi(); });
	document.addEventListener('scroll', function (e) { if (aperta && !aperta.lista.contains(e.target)) chiudi(); }, true);
	window.SVtendina = { chiudi: chiudi, aperta: function () { return !!aperta; }, aggiorna: tutte };
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', tutte); else tutte();
})();
