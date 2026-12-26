/* StarVoice - trofei: obiettivi da sbloccare cantando */
(function () {
	'use strict';
	var GENERALE = '★';   /* trofei non legati a un cantante (Crea canzone, editor) */
	var LISTA = [
		{ id: 'prima', icona: '🎤', nome: 'Prima canzone', desc: 'Canta la tua prima canzone fino alla fine.', ok: function (c) { return c.stat && c.stat.canzoni >= 1; } },
		{ id: 'c10', icona: '🎶', nome: 'Dieci di fila', desc: 'Canta 10 canzoni.', ok: function (c) { return c.stat && c.stat.canzoni >= 10; } },
		{ id: 'c50', icona: '💿', nome: 'Disco di platino', desc: 'Canta 50 canzoni.', ok: function (c) { return c.stat && c.stat.canzoni >= 50; } },
		{ id: 'c100', icona: '🏟️', nome: 'Tour mondiale', desc: 'Canta 100 canzoni.', ok: function (c) { return c.stat && c.stat.canzoni >= 100; } },
		{ id: 'p5000', icona: '🌟', nome: 'Bella voce', desc: 'Fai almeno 5.000 punti in una canzone intera.', ok: function (c) { return c.intera && c.punti >= 5000; } },
		{ id: 'p8000', icona: '⭐', nome: 'Star', desc: 'Fai almeno 8.000 punti in una canzone intera.', ok: function (c) { return c.intera && c.punti >= 8000; } },
		{ id: 'p9000', icona: '🌠', nome: 'Superstar', desc: 'Fai almeno 9.000 punti in una canzone intera.', ok: function (c) { return c.intera && c.punti >= 9000; } },
		{ id: 'p9500', icona: '👑', nome: 'Leggenda', desc: 'Fai almeno 9.500 punti in una canzone intera.', ok: function (c) { return c.intera && c.punti >= 9500; } },
		{ id: 'difficile', icona: '😤', nome: 'Nessuna pietà', desc: 'Fai almeno 6.000 punti con la difficoltà Difficile.', ok: function (c) { return c.intera && c.diff === 0 && c.punti >= 6000; } },
		{ id: 'oro', icona: '🥇', nome: 'Tutto d\'oro', desc: 'Prendi tutte le note d\'oro di una canzone.', ok: function (c) { return c.intera && c.oroTot > 0 && c.oroPerc >= 100; } },
		{ id: 'perfetti', icona: '💯', nome: 'Cinque perfetti', desc: 'Fai almeno 5 righe "Perfetto!" nella stessa canzone.', ok: function (c) { return c.perfette >= 5; } },
		{ id: 'duetto', icona: '👥', nome: 'In coppia', desc: 'Canta un duetto.', ok: function (c) { return c.stat && c.stat.duetti >= 1; } },
		{ id: 'duetti10', icona: '💞', nome: 'Coppia d\'oro', desc: 'Canta 10 duetti.', ok: function (c) { return c.stat && c.stat.duetti >= 10; } },
		{ id: 'medley', icona: '🎛️', nome: 'Medley!', desc: 'Arriva in fondo a un Medley di 5 ritornelli.', ok: function (c) { return c.medleyFinito; } },
		{ id: 'lingue3', icona: '🌍', nome: 'Poliglotta', desc: 'Canta canzoni in almeno 3 lingue diverse.', ok: function (c) { return c.stat && (c.stat.lingue || []).length >= 3; } },
		{ id: 'notte', icona: '🦉', nome: 'Gufo', desc: 'Canta una canzone tra mezzanotte e le 4 del mattino.', ok: function (c) { var h = new Date().getHours(); return h >= 0 && h < 4; } },
		{ id: 'ore1', icona: '⏱️', nome: 'Maratona', desc: 'Arriva a un\'ora di canto in totale.', ok: function (c) { return c.stat && c.stat.secondi >= 3600; } },
		{ id: 'sfida', icona: '⚔️', nome: 'Vincitore', desc: 'Vinci una sfida contro un altro cantante.', ok: function (c) { return c.vinto; } },
		{ id: 'party', icona: '🎉', nome: 'Re della festa', desc: 'Vinci un Party.', ok: function () { return false; } },
		{ id: 'orecchio', icona: '🎵', nome: 'Orecchio d\'oro', desc: 'Prendi 6 note su 6 in "Prova la voce".', ok: function () { return false; } },
		{ id: 'creatore', icona: '✨', nome: 'Creatore', desc: 'Crea una canzone con "Crea canzone".', generale: true, ok: function () { return false; } },
		{ id: 'correttore', icona: '✏️', nome: 'Correttore', desc: 'Salva una canzone sistemata nell\'editor.', generale: true, ok: function () { return false; } },
		{ id: 'collezione', icona: '🏆', nome: 'Collezionista', desc: 'Sblocca 15 trofei.', ok: function (c) { return c.quanti >= 15; } }
	];
	function leggi() { try { return JSON.parse(localStorage.getItem('svTrofei') || '{}') || {}; } catch (e) { return {}; } }
	function salva(t) { try { localStorage.setItem('svTrofei', JSON.stringify(t)); } catch (e) {} }
	function trova(id) { for (var i = 0; i < LISTA.length; i++) if (LISTA[i].id === id) return LISTA[i]; return null; }

	/* avviso a comparsa, in alto a destra */
	function mostra(tr, nome) {
		var box = document.getElementById('trofeiAvvisi');
		if (!box) { box = document.createElement('div'); box.id = 'trofeiAvvisi'; box.className = 'trofei-avvisi'; document.body.appendChild(box); }
		var el = document.createElement('div');
		el.className = 'trofeo-avviso';
		el.innerHTML = '<span class="ti"></span><div><small>Trofeo sbloccato!' + (nome && nome !== GENERALE ? ' · ' : '') + '<i></i></small><b></b></div>';
		el.querySelector('.ti').textContent = tr.icona; el.querySelector('b').textContent = tr.nome;
		if (nome && nome !== GENERALE) el.querySelector('i').textContent = nome;
		box.appendChild(el);
		if (window.SV) { setTimeout(function () { window.SV.bip('scegli'); }, 100); setTimeout(function () { window.SV.bip('scegli'); }, 260); }
		setTimeout(function () { el.classList.add('via'); }, 5200);
		setTimeout(function () { el.remove(); }, 6000);
	}
	/* dà un trofeo (se non c'è già). Restituisce true se è nuovo */
	function assegna(nome, id, silenzioso) {
		var tr = trova(id); if (!tr) return false;
		nome = tr.generale ? GENERALE : (nome || GENERALE);
		var t = leggi(); t[nome] = t[nome] || {};
		if (t[nome][id]) return false;
		t[nome][id] = Date.now(); salva(t);
		if (!silenzioso) mostra(tr, nome);
		if (!tr.generale && id !== 'collezione' && Object.keys(t[nome]).length >= 15) assegna(nome, 'collezione', silenzioso);
		return true;
	}
	/* controlla tutti i trofei di un cantante dopo una canzone; restituisce quelli nuovi */
	function controlla(nome, ctx) {
		var nuovi = [];
		ctx.quanti = Object.keys(leggi()[nome] || {}).length;
		LISTA.forEach(function (tr) {
			if (tr.generale) return;
			var ok = false; try { ok = tr.ok(ctx); } catch (e) {}
			if (ok && assegna(nome, tr.id, true)) nuovi.push(tr);
		});
		nuovi.forEach(function (tr, i) { setTimeout(function () { mostra(tr, nome); }, 600 + i * 900); });
		return nuovi;
	}
	window.SVtrofei = { LISTA: LISTA, GENERALE: GENERALE, leggi: leggi, assegna: assegna, controlla: controlla, trova: trova };
})();
