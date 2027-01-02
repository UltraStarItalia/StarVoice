#!/usr/bin/env python3
"""StarVoice - Crea canzone.

Da un file audio (o video) a una canzone UltraStar (.txt) già a tempo:
1. separa la voce dalla musica (Demucs, oppure Mel-Band RoFormer se si sceglie la separazione migliore)
2. riconosce le parole (Whisper, versione faster-whisper), anche in due lingue
3. mette ogni sillaba del testo al momento giusto (aligner di Tune Studio, vedi allinea.py)
4. misura l'intonazione (FCPE) e trova le note (GAME), vedi note.py
5. divide le parole in sillabe (sillabe.py), calcola BPM e GAP, trova il ritornello e sceglie le note d'oro (note tenute, a fine riga, uguali nelle righe ripetute)
6. scrive il .txt con voce e base separate, anche come duetto

Se un modello manca, usa il metodo di prima (tempi di Whisper, intonazione con YIN).
Scrive su stdout una riga JSON per ogni passo, che StarVoice mostra come barra di avanzamento.
Codice scritto da zero per StarVoice.
"""
import argparse
import difflib
import json
import math
import os
import re
import shutil
import subprocess
import sys
import time
import unicodedata

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sillabe import sillabe  # noqa: E402

T0 = time.time()



TEMPI = {}          # secondi di ogni passo, per il log
RESOCONTO = {}      # cosa hanno fatto intonazione e pulizia delle note, per il log
_FASE = [None, 0.0]


def _segna_tempo(fase):
    ora = time.time()
    if _FASE[0] is not None:
        TEMPI[_FASE[0]] = TEMPI.get(_FASE[0], 0.0) + (ora - _FASE[1])
    _FASE[0], _FASE[1] = fase, ora


def manda_tempi(esito):
    _segna_tempo(None)
    print(json.dumps({'tempi': {k: round(v) for k, v in TEMPI.items()}, 'totale': round(time.time() - T0), 'esito': esito,
                      'resoconto': RESOCONTO},
                     ensure_ascii=False), flush=True)


def avanza(fase, pct, msg=''):
    if fase != _FASE[0]:
        _segna_tempo(fase)
    print(json.dumps({'fase': fase, 'pct': round(float(pct), 1), 'msg': msg, 'sec': round(time.time() - T0)}, ensure_ascii=False), flush=True)


def dispositivo(fase, dove, nota=''):
    """Dice all'app se un passo lavora con la scheda video o con il processore."""
    import modelli
    print(json.dumps({'hw': fase, 'dove': dove, 'scheda': modelli.SCHEDA if dove == 'gpu' else '', 'nota': nota},
                     ensure_ascii=False), flush=True)


def errore(msg):
    manda_tempi('errore')
    print(json.dumps({'errore': msg}, ensure_ascii=False), flush=True)
    sys.exit(2)


# ------------------------------------------------------------------ audio
def ffmpeg_exe():
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        p = shutil.which('ffmpeg')
        if not p:
            errore('Manca ffmpeg: reinstalla il motore dalle impostazioni di Crea canzone.')
        return p


def senza_finestra():
    return {'creationflags': 0x08000000} if os.name == 'nt' else {}


def esegui(cmd):
    r = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, **senza_finestra())
    if r.returncode != 0:
        errore('Errore nel convertire l\'audio: ' + r.stderr.decode('utf-8', 'replace')[-400:])
    return r


def leggi_mono(ff, percorso, sr):
    r = subprocess.run([ff, '-v', 'error', '-i', percorso, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, **senza_finestra())
    if r.returncode != 0:
        errore('Non riesco a leggere ' + os.path.basename(percorso) + ': ' + r.stderr.decode('utf-8', 'replace')[-300:])
    return np.frombuffer(r.stdout, dtype=np.float32).copy()


def ha_video(ff, percorso):
    r = subprocess.run([ff, '-hide_banner', '-i', percorso], stdout=subprocess.PIPE, stderr=subprocess.PIPE, **senza_finestra())
    testo = r.stderr.decode('utf-8', 'replace')
    return bool(re.search(r'Stream #\S+.*Video:', testo)) and not re.search(r'Video: (mjpeg|png)', testo)


# ------------------------------------------------------------------ intonazione (YIN)
def leggi_stereo(ff, percorso, sr=44100):
    r = subprocess.run([ff, '-v', 'error', '-i', percorso, '-ac', '2', '-ar', str(sr), '-f', 'f32le', '-'],
                       stdout=subprocess.PIPE, stderr=subprocess.PIPE, **senza_finestra())
    if r.returncode != 0:
        errore('Non riesco a leggere ' + os.path.basename(percorso) + ': ' + r.stderr.decode('utf-8', 'replace')[-300:])
    return np.frombuffer(r.stdout, dtype=np.float32).reshape(-1, 2).T.copy()


def yin(x, sr=16000, finestra=1024, passo=160, fmin=70.0, fmax=1000.0, soglia=0.15):
    """Ritorna (midi per frame o 0, volume per frame). Un frame ogni 10 ms."""
    n = 1 + max(0, (len(x) - finestra) // passo)
    tmin, tmax = int(sr / fmax), int(sr / fmin)
    W = finestra // 2
    midi = np.zeros(n, dtype=np.float32)
    vol = np.zeros(n, dtype=np.float32)
    nfft = 1 << int(math.ceil(math.log2(finestra + W)))
    blocco = 512
    for b0 in range(0, n, blocco):
        idx = np.arange(b0, min(n, b0 + blocco))
        fr = np.stack([x[i * passo:i * passo + finestra] for i in idx]).astype(np.float64)
        if fr.shape[1] < finestra:
            fr = np.pad(fr, ((0, 0), (0, finestra - fr.shape[1])))
        vol[idx] = np.sqrt(np.mean(fr ** 2, axis=1))
        a = fr[:, :W]
        # differenza d(t) = somma (x[j]-x[j+t])^2 calcolata con la FFT
        Fa = np.fft.rfft(a, nfft)
        Fb = np.fft.rfft(fr, nfft)
        corr = np.fft.irfft(np.conj(Fa) * Fb, nfft)[:, :W]
        e_a = np.sum(a ** 2, axis=1, keepdims=True)
        cs = np.concatenate([np.zeros((fr.shape[0], 1)), np.cumsum(fr ** 2, axis=1)], axis=1)
        t = np.arange(W)
        e_b = cs[:, t + W] - cs[:, t]
        d = e_a + e_b - 2 * corr
        d[:, 0] = 0
        cum = np.cumsum(d[:, 1:], axis=1)
        cmnd = np.ones_like(d)
        cmnd[:, 1:] = d[:, 1:] * np.arange(1, W) / np.maximum(cum, 1e-12)
        for k, i in enumerate(idx):
            if vol[i] < 0.004:
                continue
            c = cmnd[k, tmin:tmax]
            sotto = np.nonzero(c < soglia)[0]
            if len(sotto):
                j = sotto[0]
                while j + 1 < len(c) and c[j + 1] < c[j]:
                    j += 1
            else:
                j = int(np.argmin(c))
                if c[j] > 0.3:
                    continue
            tau = j + tmin
            if 0 < j < len(c) - 1:
                s0, s1, s2 = c[j - 1], c[j], c[j + 1]
                den = s0 - 2 * s1 + s2
                if abs(den) > 1e-12:
                    tau += 0.5 * (s0 - s2) / den
            f0 = sr / tau
            midi[i] = 69 + 12 * math.log2(f0 / 440.0)
    return midi, vol


def mediana_mobile(v, k=5):
    out = v.copy()
    h = k // 2
    for i in range(len(v)):
        w = v[max(0, i - h):i + h + 1]
        w = w[w > 0]
        out[i] = np.median(w) if len(w) > h else 0
    return out


# ------------------------------------------------------------------ tempo (BPM)
def stima_bpm(x, sr=22050):
    passo, fin = 512, 2048
    n = 1 + (len(x) - fin) // passo
    if n < 100:
        return 120.0
    fin_w = np.hanning(fin)
    flux = np.zeros(n)
    prec = None
    for b0 in range(0, n, 1024):
        idx = range(b0, min(n, b0 + 1024))
        fr = np.stack([x[i * passo:i * passo + fin] * fin_w for i in idx])
        S = np.log1p(np.abs(np.fft.rfft(fr, axis=1)) * 10)
        if prec is not None:
            S = np.vstack([prec[None, :], S])
            diff = np.maximum(0, np.diff(S, axis=0)).sum(axis=1)
        else:
            diff = np.concatenate([[0], np.maximum(0, np.diff(S, axis=0)).sum(axis=1)])
        flux[b0:b0 + len(diff)] = diff
        prec = S[-1]
    flux -= np.convolve(flux, np.ones(16) / 16, mode='same')
    flux = np.maximum(flux, 0)
    fps = sr / passo
    ac = np.correlate(flux, flux, mode='full')[len(flux) - 1:]
    migliore, valore = 120.0, -1
    for bpm in np.arange(70, 180.5, 0.5):
        lag = 60 * fps / bpm
        s = 0
        for m in (1, 2, 4):
            l = lag * m
            i0 = int(l)
            if i0 + 1 >= len(ac):
                continue
            s += (ac[i0] * (1 - (l - i0)) + ac[i0 + 1] * (l - i0)) / m
        peso = math.exp(-0.5 * (math.log2(bpm / 115.0) / 0.9) ** 2)
        if s * peso > valore:
            valore, migliore = s * peso, bpm
    return float(migliore)


NOMI_LINGUE = {'it': 'Italian', 'en': 'English', 'es': 'Spanish', 'fr': 'French', 'de': 'German', 'pt': 'Portuguese', 'nl': 'Dutch',
               'pl': 'Polish', 'ro': 'Romanian', 'sv': 'Swedish', 'ru': 'Russian', 'ja': 'Japanese', 'ko': 'Korean', 'hu': 'Hungarian',
               'zh': 'Chinese', 'uk': 'Ukrainian', 'el': 'Greek', 'tr': 'Turkish', 'no': 'Norwegian', 'da': 'Danish', 'fi': 'Finnish',
               'cs': 'Czech', 'hr': 'Croatian'}


def normalizza(p):
    p = unicodedata.normalize('NFKD', p.lower())
    return re.sub(r'[^\w]', '', ''.join(c for c in p if not unicodedata.combining(c)))


# ------------------------------------------------------------------ il testo e chi canta
_CHI = {'p1': '1', '1': '1', 'p2': '2', '2': '2', 'p3': 'tutti', 'p1+p2': 'tutti', 'p1 + p2': 'tutti', 'p1&p2': 'tutti',
        'tutti': 'tutti', 'entrambi': 'tutti', 'insieme': 'tutti', 'both': 'tutti', 'all': 'tutti'}


def leggi_testo(testo):
    """Le righe del testo con chi le canta. Per i duetti:
    una riga "[P1]" (o "[P1: Nome]"), "[P2]", "[Tutti]" vale per le righe che seguono;
    oppure "P1: parole..." all'inizio della riga. Le altre righe tra parentesi quadre ([Ritornello]) si saltano.
    Ritorna (righe, nomi) con righe = [{'testo', 'chi'}] e nomi = {'1': 'Nome', '2': 'Nome'}."""
    righe, nomi, chi = [], {}, 'tutti'
    for r in testo.splitlines():
        r = r.strip()
        if not r:
            continue
        m = re.match(r'^\[\s*([^\]:]+?)\s*(?::\s*([^\]]*))?\]$', r)
        if m:
            k = m.group(1).strip().lower()
            if k in _CHI:
                chi = _CHI[k]
                if m.group(2) and chi in ('1', '2'):
                    nomi[chi] = m.group(2).strip()
            continue
        m = re.match(r'^(P1\s*\+\s*P2|P[123]|Tutti)\s*:\s*(.+)$', r, re.I)
        riga_chi = chi
        if m:
            riga_chi = _CHI.get(re.sub(r'\s+', '', m.group(1).lower()).replace('p1+p2', 'p1+p2'), 'tutti')
            r = m.group(2).strip()
        if r:
            righe.append({'testo': r, 'chi': riga_chi})
    return righe, nomi


def righe_da_parole(parole):
    """Il testo sentito da Whisper diviso in righe alle pause (per chi non ha il testo)."""
    righe, att = [], []
    for i, p in enumerate(parole):
        att.append(p)
        dopo = parole[i + 1] if i + 1 < len(parole) else None
        lung = p['e'] - att[0]['s']
        if dopo is None or dopo['s'] - p['e'] > 0.7 or (lung > 4.2 and dopo['s'] - p['e'] > 0.25) or lung > 7 or len(att) >= 10:
            righe.append(att)
            att = []
    import scritture
    out = []
    for r in righe:
        t = ''
        for p in r:
            # giapponese e cinese si scrivono senza spazi
            if t and not (scritture.ha_cjk(t[-1]) and scritture.ha_cjk(p['w'][:1])):
                t += ' '
            t += p['w']
        out.append(t[:1].upper() + t[1:])
    return out


def tempi_da_whisper(parole_w, parole_t):
    """Per ogni parola del testo: (inizio, fine, lingua) presi dalle parole sentite da Whisper che le corrispondono.
    Le parole che Whisper non ha sentito vanno negli spazi vuoti tra le vicine."""
    if not parole_t:
        return []
    a = [normalizza(p['w']) for p in parole_w]
    b = [normalizza(p) for p in parole_t]
    out = [None] * len(parole_t)
    lingua = [None] * len(parole_t)
    if parole_w:
        sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
        for tag, i1, i2, j1, j2 in sm.get_opcodes():
            if tag == 'equal':
                for k in range(j2 - j1):
                    w = parole_w[i1 + k]
                    out[j1 + k] = (w['s'], w['e'])
                    lingua[j1 + k] = w.get('lingua')
            elif tag == 'replace':
                s, e = parole_w[i1]['s'], parole_w[i2 - 1]['e']
                lun = [max(1, len(b[j])) for j in range(j1, j2)]
                tot, acc = sum(lun), 0
                for k, j in enumerate(range(j1, j2)):
                    out[j] = (s + (e - s) * acc / tot, s + (e - s) * (acc + lun[k]) / tot)
                    lingua[j] = parole_w[min(i2 - 1, i1 + k)].get('lingua')
                    acc += lun[k]
    for j in range(len(out)):
        if out[j] is None:
            k0 = j
            while k0 < len(out) and out[k0] is None:
                k0 += 1
            prima = out[j - 1][1] if j > 0 and out[j - 1] else (out[k0][0] - 0.4 * (k0 - j) if k0 < len(out) else 0)
            dopo = out[k0][0] if k0 < len(out) else prima + 0.4 * (k0 - j)
            if dopo - prima < 0.12 * (k0 - j):
                dopo = prima + 0.12 * (k0 - j)
            passo = (dopo - prima) / (k0 - j)
            for q in range(j, k0):
                out[q] = (max(0.0, prima + passo * (q - j)), max(0.0, prima + passo * (q - j + 0.9)))
    return [(s, max(e, s + 0.08), l) for (s, e), l in zip(out, lingua)]


def prepara_righe(righe_t, parole_w, lingua, lingua2):
    """Le righe del testo pronte per l'allineamento: parole, sillabe nella lingua della riga, tempi di riserva."""
    import scritture
    divise = [scritture.dividi_parole(r['testo']) for r in righe_t]
    tutte = [w for d in divise for w, _ in d]
    tempi = tempi_da_whisper(scritture.espandi_parole_whisper(parole_w), tutte)
    righe, k = [], 0
    for r, d in zip(righe_t, divise):
        ws = [w for w, _ in d]
        attaccate = [a for _, a in d]
        tt = tempi[k:k + len(ws)]
        k += len(ws)
        lr = lingua
        if lingua2:
            voti = [t[2] for t in tt if t[2]]
            if voti:
                lr = max(set(voti), key=voti.count)
        parole = []
        for w, t, att in zip(ws, tt, attaccate):
            parole.append({'w': w, 'sillabe': sillabe(w, lr), 's': t[0], 'e': t[1], 'attaccata': att})
        if parole:
            righe.append({'chi': r['chi'], 'lingua': lr, 'parole': parole})
    return righe


# ------------------------------------------------------------------ dal canto alle note
def tempi_sillabe_di_riserva(p, m_lisce, vol, fps=100.0):
    """Senza aligner: le sillabe in parti proporzionali alla lunghezza, spostate dove cambia la nota."""
    s, e = p['s'], p['e']
    parti = p['sillabe']
    n = len(parti)
    frame = lambda x: int(max(0, min(len(m_lisce) - 1, x * fps)))
    pesi = np.array([max(1, len(re.sub(r'\W', '', x))) for x in parti], dtype=float)
    conf = [s] + list(s + (e - s) * np.cumsum(pesi)[:-1] / pesi.sum()) + [e]
    for i in range(1, n):
        raggio = 0.35 * (e - s) / n
        f0, f1 = frame(conf[i] - raggio), frame(conf[i] + raggio)
        if f1 - f0 > 3:
            seg = m_lisce[f0:f1 + 1]
            d = np.abs(np.diff(seg)) * (seg[1:] > 0) * (seg[:-1] > 0)
            if d.max() >= 0.8:
                conf[i] = (f0 + int(np.argmax(d)) + 1) / fps
            else:
                v = vol[f0:f1 + 1]
                if len(v) and v.min() < 0.5 * v.mean():
                    conf[i] = (f0 + int(np.argmin(v))) / fps
    return [(conf[i], conf[i + 1]) for i in range(n)]


def taglia_code(righe, m_lisce, vol, fps=100.0):
    """Accorcia le note seguite da una pausa (o ultime della riga) fino all'ultimo pezzo cantato davvero:
    con il volume ad almeno metà di quello della nota (il riverbero che resta nella voce separata non conta)."""
    n = len(vol)
    tagliate = 0
    for r in righe:
        nn = r['note']
        for j, x in enumerate(nn):
            dopo = nn[j + 1]['s'] if j + 1 < len(nn) else None
            if dopo is not None and dopo - x['e'] < 0.25:
                continue
            f0, f1 = int(max(0, x['s'] * fps)), int(min(n, x['e'] * fps))
            if f1 - f0 < 8:
                continue
            v = np.asarray(vol[f0:f1], dtype=float)
            intonata = np.asarray(m_lisce[f0:f1]) > 0
            cantata = v[intonata] if intonata.sum() >= 5 else v
            livello = float(np.median(cantata[cantata >= 0.3 * np.percentile(cantata, 95)])) if len(cantata) else 0.0
            if livello <= 0:
                continue
            # la vocale tenuta resta più o meno allo stesso volume; il riverbero scende: taglio a metà volume (-6 dB)
            buoni = np.where(v >= livello * 0.5)[0]
            if not len(buoni):
                continue
            fine = (f0 + buoni[-1] + 1) / fps + 0.05            # un attimo dopo l'ultimo pezzo cantato
            fine = max(fine, x['s'] + 0.15)
            if fine < x['e'] - 0.08:
                x['e'] = fine
                tagliate += 1
    return tagliate


def costruisci(righe_in, midi, vol, bpm, altezze_game=None, sicuro=None):
    """righe_in: [{'chi', 'parole': [{'w', 'sillabe', 's', 'e', 'tempi' (facoltativo)}]}].
    altezze_game: {(riga, parola, sillaba): (altezza, seconda altezza, quando)} se GAME ha trovato le note."""
    prima = next(p for r in righe_in for p in r['parole'])
    msb = 60000.0 / (bpm * 4)          # millisecondi per battuta UltraStar
    gap = int(round(max(0.0, (prima['tempi'][0][0] if prima.get('tempi') else prima['s'])) * 1000))
    fps = 100.0
    beat = lambda s: int(round((s * 1000 - gap) / msb))
    m_lisce = mediana_mobile(midi, 7)

    def frame(s):
        return int(max(0, min(len(midi) - 1, s * fps)))

    def tono(s, e):
        seg = m_lisce[frame(s):max(frame(s) + 1, frame(e))]
        voc = seg[seg > 0]
        if len(voc) < max(2, 0.3 * len(seg)):
            return None, 0.0, 0.0
        return float(np.median(voc)), float(np.std(voc)), len(voc) / max(1, len(seg))

    righe = []
    n_parola = 0
    ottave_game = [0]
    for ir, r in enumerate(righe_in):
        riga = []
        for ip, p in enumerate(r['parole']):
            tempi = p.get('tempi') or tempi_sillabe_di_riserva(p, m_lisce, vol)
            n = len(p['sillabe'])
            for i, (a, b) in enumerate(tempi):
                t, dev, voc = tono(a, b)
                g = (altezze_game or {}).get((ir, ip, i))
                if g and g[0] is not None:
                    g0 = g[0]
                    # GAME un'ottava sopra o sotto la voce, dove i due modelli dell'intonazione sono d'accordo:
                    # vale la curva (succede nei passaggi acuti o con la voce soffiata)
                    if t is not None and sicuro is not None:
                        quota = float(np.mean(sicuro[frame(a):max(frame(a) + 1, frame(b))]))
                        salto = round((g0 - t) / 12.0)
                        if salto and quota >= 0.6 and abs(g0 - 12 * salto - t) <= 1.0:
                            g0 -= 12 * salto
                            ottave_game[0] += 1
                            if g[1] is not None:
                                g = (g0, g[1] - 12 * salto, g[2])
                    t = g0
                    voc = max(voc, 0.8)
                testo = p['sillabe'][i] + (' ' if i == n - 1 and not p.get('attaccata') else '')
                x = {'s': a, 'e': b, 't': t, 'dev': dev, 'voc': voc, 'testo': testo, 'fine_parola': i == n - 1, 'parola': n_parola}
                riga.append(x)
                # vocalizzo: la sillaba lunga cambia nota verso la fine -> nota in più con "~"
                if g and g[1] is not None and g[2] and a + 0.1 < g[2] < b - 0.1:
                    x['e'], resto = g[2], ''
                    x['testo'], resto = x['testo'].rstrip(), x['testo'][len(x['testo'].rstrip()):]
                    riga.append({'s': g[2], 'e': b, 't': g[1], 'dev': 0.5, 'voc': 0.8, 'testo': '~' + resto,
                                 'fine_parola': x['fine_parola'], 'parola': n_parola})
                    x['fine_parola'] = False
                elif not g and b - a > 0.6 and t is not None:
                    coda_t, _, cv = tono(a + (b - a) * 0.55, b)
                    testa_t, _, _ = tono(a, a + (b - a) * 0.45)
                    if coda_t is not None and testa_t is not None and abs(coda_t - testa_t) >= 1.6 and cv > 0.6:
                        meta = a + (b - a) * 0.5
                        x['e'], x['t'] = meta, testa_t
                        x['testo'], resto = x['testo'].rstrip(), x['testo'][len(x['testo'].rstrip()):]
                        riga.append({'s': meta, 'e': b, 't': coda_t, 'dev': 0.5, 'voc': cv, 'testo': '~' + resto,
                                     'fine_parola': x['fine_parola'], 'parola': n_parola})
                        x['fine_parola'] = False
            n_parola += 1
        if riga:
            righe.append({'chi': r.get('chi', 'tutti'), 'note': riga})

    note = [x for r in righe for x in r['note']]
    noti = [x['t'] for x in note if x['t'] is not None]
    if not noti:
        errore('Non ho sentito una voce intonata: controlla che il file abbia il cantato.')
    centro = float(np.median(noti))
    for i, x in enumerate(note):
        if x['t'] is None:
            vic = [note[j]['t'] for j in range(max(0, i - 3), min(len(note), i + 4)) if note[j]['t'] is not None]
            x['t'] = float(np.median(vic)) if vic else centro
            x['incerta'] = True
    # errori di ottava: riporto le note troppo lontane dalle vicine
    for i, x in enumerate(note):
        vic = [note[j]['t'] for j in range(max(0, i - 4), min(len(note), i + 5)) if j != i]
        if vic:
            m = float(np.median(vic))
            while x['t'] - m > 9:
                x['t'] -= 12
            while m - x['t'] > 9:
                x['t'] += 12
    # fine delle note prima di una pausa (soprattutto l'ultima della riga): finisce dove finisce la voce,
    # non sulla coda del riverbero. Se no il testo della riga dopo compare in ritardo.
    taglia_code(righe, m_lisce, vol, fps)
    # in battute, senza sovrapposizioni
    for x in note:
        x['b'] = beat(x['s'])
        x['l'] = max(1, beat(x['e']) - x['b'])
        x['tono'] = int(round(x['t'])) - 60
    for i in range(1, len(note)):
        p, x = note[i - 1], note[i]
        if x['b'] <= p['b']:
            x['b'] = p['b'] + 1
        if p['b'] + p['l'] > x['b']:
            p['l'] = max(1, x['b'] - p['b'])
        if p['b'] + p['l'] == x['b'] and p['l'] > 2 and not x['testo'].startswith('~') and not p['testo'].startswith('~'):
            p['l'] -= 1   # un attimo di respiro tra le sillabe, come nei .txt fatti a mano

    for x in note:
        x['oro'] = False   # le sceglie scegli_oro() dopo aver trovato il ritornello
    RESOCONTO['ottave_game'] = ottave_game[0]
    return {'note': note, 'righe': righe, 'gap': gap, 'msb': msb}



# ------------------------------------------------------------------ pulizia delle note
MAGGIORE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88]   # profili di Krumhansl-Kessler
MINORE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17]
SCALA_MAGG = [0, 2, 4, 5, 7, 9, 11]
NOMI_NOTE = ['Do', 'Do#', 'Re', 'Mib', 'Mi', 'Fa', 'Fa#', 'Sol', 'Lab', 'La', 'Sib', 'Si']


def tonalita(note):
    """La scala che contiene più note (pesate per durata): {'scala': insieme di 7 note, 'nome', 'dentro' (0-1),
    'stacco' (quanto batte la seconda scala)} oppure None. Le 12 scale maggiori (che sono anche le minori naturali)
    e le 12 minori armoniche; il nome (maggiore o la relativa minore) lo decide il profilo di Krumhansl."""
    ist = np.zeros(12)
    for x in note:
        ist[(x['tono'] + 60) % 12] += max(1, x['l'])
    if ist.sum() < 30:
        return None
    prove = []
    for t in range(12):
        prove.append((set((t + k) % 12 for k in SCALA_MAGG), t, 'maggiore'))
        prove.append((set((t + k) % 12 for k in (0, 2, 3, 5, 7, 8, 11)), t, 'minore armonica'))
    punti = sorted(((sum(ist[k] for k in sc) / ist.sum(), sc, t, tipo) for sc, t, tipo in prove), key=lambda x: -x[0])
    dentro, sc, t, tipo = punti[0]
    stacco = dentro - punti[1][0]
    if tipo == 'maggiore':
        rel = (t + 9) % 12
        r_magg = np.corrcoef(ist, np.roll(MAGGIORE, t))[0, 1]
        r_min = np.corrcoef(ist, np.roll(MINORE, rel))[0, 1]
        nome = NOMI_NOTE[t] + ' maggiore' if r_magg >= r_min else NOMI_NOTE[rel] + ' minore'
    else:
        nome = NOMI_NOTE[t] + ' minore'
    return {'scala': sc, 'nome': nome, 'dentro': float(dentro), 'stacco': float(stacco)}


def pulisci_note(dati):
    """1) unisce i pezzetti "~" della stessa altezza dentro una sillaba; 2) se la tonalità è chiara, porta nella
    scala le note brevissime fuori tonalità in mezzo a note giuste (di solito un errore di mezzo tono)."""
    note, righe = dati['note'], dati['righe']
    unite = 0
    for r in righe:
        nn, tenute = r['note'], []
        for x in nn:
            p = tenute[-1] if tenute else None
            if (p is not None and x['testo'].startswith('~') and x['tono'] == p['tono'] and x['parola'] == p['parola']
                    and x['b'] - (p['b'] + p['l']) <= 1):
                resto = x['testo'][1:]
                p['l'] = x['b'] + x['l'] - p['b']
                p['e'] = x['e']
                p['testo'] = p['testo'].rstrip() + resto if resto.strip() == '' else p['testo'] + resto
                p['fine_parola'] = x['fine_parola']
                unite += 1
                continue
            tenute.append(x)
        r['note'] = tenute
    dati['note'] = note = [x for r in righe for x in r['note']]
    esito = {'unite': unite, 'corrette': 0}
    k = tonalita(note)
    if not k:
        return esito
    esito['tonalita'] = k['nome']
    esito['note_nella_scala'] = round(100 * k['dentro'])
    # solo se la scala è chiara: quasi tutte le note dentro e nessun'altra scala vicina
    if k['dentro'] < 0.88 or k['stacco'] < 0.03:
        esito['motivo'] = 'tonalità poco chiara: note lasciate come sono'
        return esito
    scala = k['scala']
    for rg in righe:
        nn = rg['note']
        for j, x in enumerate(nn):
            if x['l'] > 2 or (x['tono'] + 60) % 12 in scala or x.get('oro'):
                continue
            vicine = [nn[j - 1]] if j > 0 else []
            vicine += [nn[j + 1]] if j + 1 < len(nn) else []
            if not vicine or any((v['tono'] + 60) % 12 not in scala for v in vicine):
                continue   # anche le vicine sono fuori scala: è voluto (un passaggio cromatico)
            grezza = x['t'] - 60
            candidati = [c for c in (x['tono'] - 1, x['tono'] + 1) if (c + 60) % 12 in scala]
            if not candidati:
                continue
            c = min(candidati, key=lambda c: abs(c - grezza))
            if abs(c - grezza) <= 1.0:
                x['tono'] = c
                esito['corrette'] += 1
    return esito


def segna_libere(dati, parole_w=None, midi=None, vol=None, sicuro=None):
    """Il testo tra parentesi tonde spesso lo canta il coro ("in doubt (always be in)"): quelle note diventano libere
    (F, si vedono ma non danno punti). Ma a volte tra parentesi c'è la cantante stessa ("(Woa h-oh)"): allora restano
    normali. Per ogni pezzo tra parentesi tre indizi che lo canta la voce principale:
    - Whisper ha sentito quelle parole in quel momento (di solito sente la voce principale, non il coro);
    - l'intonazione è chiara (una voce sola: i due modelli sono d'accordo);
    - il volume è come quello del resto della canzone (il coro di solito è più basso).
    Si rende libero solo se non c'è nessun indizio (Gabriele: «se non si distinguono bene, meglio non fare niente»):
    nel dubbio il pezzo resta normale, e nell'editor si può sempre rendere libero a mano. Una parentesi aperta continua nella riga dopo solo se lì si
    chiude; se no vale fino a fine riga (così una parentesi dimenticata non rende libera tutta la canzone)."""
    righe = dati['righe']
    gruppi, attuale, dentro = [], None, False
    for ir, r in enumerate(righe):
        for x in r['note']:
            t = x['testo']
            if '(' in t and not dentro:
                dentro, attuale = True, []
                gruppi.append(attuale)
            if dentro:
                attuale.append(x)
            if ')' in t and t.rfind(')') > t.rfind('('):
                dentro = False
        if dentro:
            dopo = ''.join(x['testo'] for x in righe[ir + 1]['note']) if ir + 1 < len(righe) else ''
            if ')' not in dopo or (0 <= dopo.find('(') < dopo.find(')')):
                dentro = False
    fps = 100.0
    vol_tipico = None
    if vol is not None and midi is not None:
        n = min(len(vol), len(midi))
        cantato = vol[:n][midi[:n] > 0]
        vol_tipico = float(np.median(cantato)) if len(cantato) > 50 else None

    def frame(t, lung):
        return int(max(0, min(lung - 1, t * fps)))

    libere = principali = 0
    for g in gruppi:
        s0, e1 = min(x.get('s', 0) for x in g), max(x.get('e', 0) for x in g)
        voti = 0
        # 1) Whisper ha sentito quelle parole lì?
        if parole_w:
            mie = [normalizza(w) for w in re.findall(r"[^\s()~]+", ' '.join(x['testo'] for x in g)) if normalizza(w)]
            sentite = [normalizza(w['w']) for w in parole_w if w['e'] > s0 - 0.6 and w['s'] < e1 + 0.6]
            if mie and sentite:
                trovate = sum(1 for m in mie if any(difflib.SequenceMatcher(None, m, q).ratio() >= 0.6 for q in sentite))
                if trovate / len(mie) >= 0.5:
                    voti += 1
        # 2) intonazione chiara e 3) volume normale
        if midi is not None and e1 > s0:
            a, b = frame(s0, len(midi)), frame(e1, len(midi)) + 1
            seg = midi[a:b]
            if len(seg):
                chiara = (seg > 0) & (sicuro[a:b] if sicuro is not None and len(sicuro) >= b else (seg > 0))
                if float(np.mean(chiara)) >= 0.6:
                    voti += 1
            if vol_tipico and vol is not None:
                v = vol[a:min(b, len(vol))]
                if len(v) and float(np.median(v)) >= 0.5 * vol_tipico:
                    voti += 1
        if voti >= 1:
            principali += len(g)
            continue
        for x in g:
            x['libera'] = True
        libere += len(g)
    return {'libere': libere, 'tenute': principali}


def scegli_oro(dati):
    """Note d'oro come nei .txt fatti a mano: poche, sulle note tenute davvero.
    - la nota deve durare molto più delle altre della sua riga (non una sillaba qualsiasi un po' lunga);
    - meglio l'ultima nota della riga o quella prima di una pausa, dove il cantante tiene la vocale;
    - al massimo una per riga, mai due attaccate;
    - le righe che si ripetono (il ritornello) hanno l'oro sulla stessa sillaba ogni volta, e vengono prima."""
    righe, note = dati['righe'], dati['note']
    for x in note:
        x['oro'] = False
    gruppi = {}
    for r in righe:
        nn = r['note']
        if len(nn) < 2:
            continue
        chiave = normalizza(''.join(x['testo'] for x in nn))
        med = float(np.median([x['e'] - x['s'] for x in nn]))
        for j, x in enumerate(nn):
            dur = x['e'] - x['s']
            if x['l'] < 3 or dur < 0.4 or x.get('incerta') or x.get('libera') or dur < 1.8 * med:
                continue
            fine = j == len(nn) - 1 or nn[j + 1]['s'] - x['e'] > 0.25
            punti = dur * (1.0 / (1.0 + x['dev'])) * x['voc'] * (2.0 if fine else 0.6)
            g = gruppi.setdefault((chiave, j), [0.0, []])
            g[0] += punti
            g[1].append(x)
    quante = max(1, int(round(len(note) / 16.0))) if gruppi else 0
    fatte, righe_con_oro = 0, set()
    for (chiave, j), (punti, membri) in sorted(gruppi.items(), key=lambda kv: -kv[1][0]):
        if fatte >= quante:
            break
        if chiave in righe_con_oro:
            continue
        righe_con_oro.add(chiave)
        for x in membri:
            x['oro'] = True
            fatte += 1

def trova_ritornello(righe, msb, gap):
    """La sequenza più lunga di righe uguali che si ripete (almeno 2 righe e ~25 secondi)."""
    chiavi = [normalizza(''.join(x['testo'] for x in r['note'])) for r in righe]
    n, migliore = len(chiavi), None
    for i in range(n):
        for j in range(i + 1, n):
            k = 0
            while j + k < n and i + k < j and chiavi[i + k] == chiavi[j + k] and chiavi[i + k]:
                k += 1
            if k >= 2:
                inizio, fine = righe[i]['note'][0]['b'], righe[i + k - 1]['note'][-1]['b'] + righe[i + k - 1]['note'][-1]['l']
                sec = (fine - inizio) * msb / 1000
                if migliore is None or (k, sec) > (migliore[0], migliore[3]):
                    migliore = (k, inizio, fine, sec)
    if not migliore:
        return None
    k, inizio, fine, sec = migliore
    return inizio, fine



def spazi_davanti(testi):
    """Lo spazio tra le parole va davanti alla parola dopo (" parola"), come vogliono il controllo .txt
    del sito e i vecchi editor UltraStar, e non in fondo alla sillaba. Mai spazi in fondo alla riga."""
    out, spazio = [], False
    for i, t in enumerate(testi):
        t = t.lstrip() if i == 0 else t
        if spazio and not t.startswith(' '):
            t = ' ' + t
        spazio = t.endswith(' ')
        out.append(t.rstrip())
    return out


def cambio_riga(fine, dopo):
    """Dove mettere il "-" tra due righe, con la stessa regola del controllo .txt del sito:
    2 battute dopo la fine se la pausa è lunga, se no subito prima della riga dopo."""
    p = dopo - fine
    if p <= 1:
        return dopo
    if p == 2:
        return dopo - 1
    if p <= 4:
        return dopo - 2
    return fine + 2

def scrivi_txt(percorso, intest, dati, nomi=None):
    linee = ['#' + k + ':' + str(v) for k, v in intest if v not in (None, '')]
    righe = dati['righe']
    duetto = any(r['chi'] in ('1', '2') for r in righe)
    if duetto:
        nomi = nomi or {}
        i = next((k for k, l in enumerate(linee) if l.startswith('#GAP:')), len(linee))
        linee[i + 1:i + 1] = ['#P1:' + nomi.get('1', 'Voce 1'), '#P2:' + nomi.get('2', 'Voce 2')]

    def voce(lista):
        for ir, r in enumerate(lista):
            nn = r['note']
            testi = spazi_davanti([x['testo'] for x in nn])
            for x, testo in zip(nn, testi):
                linee.append('%s %d %d %d %s' % ('F' if x.get('libera') else '*' if x['oro'] else ':', x['b'], x['l'], x['tono'], testo))
            if ir < len(lista) - 1:
                fine = nn[-1]['b'] + nn[-1]['l']
                dopo = lista[ir + 1]['note'][0]['b']
                linee.append('- %d' % cambio_riga(fine, dopo))
    if not duetto:
        voce(righe)
    else:
        linee.append('P1')
        voce([r for r in righe if r['chi'] != '2'])
        linee.append('P2')
        voce([r for r in righe if r['chi'] != '1'])
    linee.append('E')
    with open(percorso, 'w', encoding='utf-8', newline='\r\n') as f:
        f.write('\n'.join(linee) + '\n')
    return duetto


def pulisci_nome(s):
    return re.sub(r'[\\/:*?"<>|]+', ' ', s).strip().rstrip('.') or 'Canzone'


# ------------------------------------------------------------------ parole (Whisper)
def carica_whisper(a):
    try:
        from faster_whisper import WhisperModel
    except Exception as e:
        errore('Il motore non è installato bene (Whisper): ' + str(e))
    prove = [('cuda', 'float16'), ('cpu', 'int8')] if a.gpu and not getattr(a, 'whisper_cpu', False) else [('cpu', 'int8')]
    quale = a.modello
    gia = None
    try:
        # già scaricato dalle versioni precedenti (cartella di Hugging Face)?
        from faster_whisper.utils import download_model
        gia = download_model(a.modello, cache_dir=a.modelli or None, local_files_only=True)
    except Exception:
        gia = None
    if gia:
        quale = gia
    elif a.cartella_ai:
        import modelli
        # il modello in una cartella normale, scaricato da noi (va anche se l'antivirus blocca Python)
        try:
            quale = modelli.scarica_whisper(a.cartella_ai, a.modello, lambda t: avanza('parole', 0, t))
        except Exception as e:
            print('Avviso: ' + str(e), file=sys.stderr, flush=True)
            quale = a.modello
    ultimo = None
    for dev, ct in prove:
        try:
            m = WhisperModel(quale, device=dev, compute_type=ct, download_root=a.modelli or None,
                             cpu_threads=max(1, (os.cpu_count() or 4) - 1))
            if dev == 'cuda':
                # prova di un secondo: se alla scheda video manca qualcosa lo scopro adesso, non a metà canzone
                list(m.transcribe(np.zeros(16000, np.float32), language='en')[0])
            dispositivo('parole', 'gpu' if dev == 'cuda' else 'cpu',
                        'Whisper non parte sulla scheda video: ' + str(ultimo)[:120] if ultimo and dev == 'cpu' else '')
            return m
        except Exception as e:
            ultimo = e
            print('Avviso: Whisper con ' + dev + ' non va: ' + str(e)[:200], file=sys.stderr, flush=True)
    errore('Non riesco a caricare il modello delle parole: ' + str(ultimo))


def _trascrivi(modello, audio, lingua, prompt, durata, inizio=0.0, avanza_parole=True):
    segmenti, info = modello.transcribe(audio, language=lingua or None, word_timestamps=True, vad_filter=True,
                                        vad_parameters={'min_silence_duration_ms': 700}, beam_size=5,
                                        condition_on_previous_text=False, initial_prompt=prompt)
    out, segs = [], []
    for sg in segmenti:
        ws = []
        for w in (sg.words or []):
            if w.word.strip():
                ws.append({'w': w.word.strip(), 's': inizio + float(w.start), 'e': inizio + float(w.end), 'p': float(w.probability)})
        if ws:
            segs.append(ws)
            out.extend(ws)
        if avanza_parole:
            avanza('parole', 3 + 77 * min(1.0, sg.end / max(1.0, durata)))
    return out, segs, info


def _probabilita_lingue(modello, pezzo):
    """{lingua: probabilità} per un pezzo di voce."""
    try:
        _, _, tutte = modello.detect_language(pezzo)
        return dict(tutte)
    except Exception:
        _, info = modello.transcribe(pezzo, language=None, beam_size=1, without_timestamps=True)
        return dict(info.all_language_probs or [(info.language, info.language_probability)])


def trascrivi(modello, v16, lingua, lingua2, prompt, durata):
    """Le parole sentite, ognuna con la sua lingua. Con due lingue, ogni frase va nella lingua più probabile
    tra le due e viene riascoltata in quella lingua (Whisper altrimenti traduce le frasi dell'altra lingua)."""
    parole, segs, info = _trascrivi(modello, v16, lingua, prompt, durata)
    l1 = lingua or info.language
    for w in parole:
        w['lingua'] = l1
    if not lingua2 or lingua2 == l1 or not segs:
        return parole, l1
    nuove = []
    for k, ws in enumerate(segs):
        s, e = max(0.0, ws[0]['s'] - 0.15), min(durata, ws[-1]['e'] + 0.15)
        pezzo = v16[int(s * 16000):int(e * 16000)]
        if len(pezzo) < 16000:
            pezzo = np.pad(pezzo, (0, 16000 - len(pezzo)))
        pr = _probabilita_lingue(modello, pezzo)
        if pr.get(lingua2, 0) > pr.get(l1, 0):
            altre, _, _ = _trascrivi(modello, pezzo, lingua2, None, durata, inizio=s, avanza_parole=False)
            for w in altre:
                w['lingua'] = lingua2
            nuove.extend(altre if altre else ws)
        else:
            nuove.extend(ws)
        avanza('parole', 80 + 20 * (k + 1) / len(segs), 'Controllo la lingua di ogni frase')
    return nuove, l1


# ------------------------------------------------------------------ cache del lavoro (per "Ascolta la voce")
def chiave_file(p):
    st = os.stat(p)
    return '%s|%d|%d' % (os.path.abspath(p), st.st_size, int(st.st_mtime))


def leggi_json(p):
    try:
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return None


def scrivi_json(p, v):
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(v, f, ensure_ascii=False)


# ------------------------------------------------------------------ voce e base
def demucs_una_volta(wav, lavoro, dispositivo):
    """Fa girare Demucs; ritorna (riuscito, ultime righe)."""
    cmd = [sys.executable, '-m', 'demucs', '--two-stems=vocals', '-n', 'htdemucs', '-o', lavoro, '-d', dispositivo, wav]
    pr = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, **senza_finestra())
    buf, coda = b'', []
    while True:
        c = pr.stdout.read(1)
        if not c:
            break
        if c in (b'\r', b'\n'):
            riga = buf.decode('utf-8', 'replace'); buf = b''
            coda = (coda + [riga])[-20:]
            m = re.search(r'(\d+)%\|', riga)
            if m:
                avanza('voce', int(m.group(1)))
        else:
            buf += c
    return pr.wait() == 0, coda


def separa_demucs(a, wav, lavoro):
    if os.environ.get('TORCH_HOME'):
        import modelli
        try:
            modelli.scarica_demucs(os.environ['TORCH_HOME'], lambda t: avanza('voce', 0, t))
        except Exception as e:
            print('Avviso: ' + str(e), file=sys.stderr, flush=True)
    dispositivo('voce', 'gpu' if a.gpu else 'cpu')
    ok, coda = demucs_una_volta(wav, lavoro, 'cuda' if a.gpu else 'cpu')
    if not ok and a.gpu:
        dispositivo('voce', 'cpu', 'Demucs non è riuscito sulla scheda video')
        # con la scheda video non è andata (memoria piena, scheda troppo nuova o troppo vecchia): riprovo col processore
        print('Avviso: Demucs con la scheda video non è riuscito, riprovo con il processore.\n' + '\n'.join(coda[-5:]), file=sys.stderr, flush=True)
        avanza('voce', 0, 'La scheda video non ce la fa: riprovo con il processore (più lento)')
        ok, coda = demucs_una_volta(wav, lavoro, 'cpu')
    if not ok:
        errore('La separazione della voce non è riuscita.\n' + '\n'.join(coda[-5:]))
    d = os.path.join(lavoro, 'htdemucs', 'mix')
    return os.path.join(d, 'vocals.wav'), os.path.join(d, 'no_vocals.wav')


def separa_roformer(a, ff, wav, lavoro):
    import modelli
    import roformer
    import soundfile as sf
    avanza('voce', 0, 'Separazione migliore: preparo il modello')
    p = modelli.scarica_hf(a.cartella_ai, modelli.ROFORMER, lambda t: avanza('voce', 0, t))
    stereo = leggi_stereo(ff, wav, 44100)
    avanza('voce', 1, 'Separo la voce (modo migliore, ci vuole un po\' di più)')
    voce, base = roformer.separa(p, stereo, lambda pct: avanza('voce', pct))
    d = os.path.join(lavoro, 'roformer')
    os.makedirs(d, exist_ok=True)
    vw, bw = os.path.join(d, 'vocals.wav'), os.path.join(d, 'no_vocals.wav')
    sf.write(vw, voce.T, 44100, subtype='FLOAT')
    sf.write(bw, base.T, 44100, subtype='FLOAT')
    return vw, bw


# ------------------------------------------------------------------ principale
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ingresso', required=True)
    ap.add_argument('--uscita', required=True, help='cartella delle canzoni: dentro crea "Artista - Titolo"')
    ap.add_argument('--nome-cartella', default='', help='nome della cartella da creare al posto di "Artista - Titolo"')
    ap.add_argument('--artista', default='')
    ap.add_argument('--titolo', default='')
    ap.add_argument('--lingua', default='')
    ap.add_argument('--lingua2', default='', help='seconda lingua della canzone (facoltativa)')
    ap.add_argument('--modello', default='large-v3-turbo')
    ap.add_argument('--testo', default='', help='file con il testo giusto (facoltativo)')
    ap.add_argument('--copertina', default='')
    ap.add_argument('--anno', default='')
    ap.add_argument('--gpu', action='store_true')
    ap.add_argument('--modelli', default='', help='cartella dei modelli di Whisper')
    ap.add_argument('--cartella-ai', default='', help='cartella dei modelli aligner, FCPE, GAME, RoFormer')
    ap.add_argument('--separazione', default='demucs', choices=['demucs', 'roformer'])
    ap.add_argument('--solo-testo', action='store_true', help='solo voce e parole: restituisce il testo sentito')
    ap.add_argument('--prova-parole', default='', help='solo per le prove: parole già pronte in JSON')
    ap.add_argument('--senza-separazione', action='store_true', help='solo per le prove')
    ap.add_argument('--voce-pronta', default='', help='voce già separata (rifare una canzone): salta la separazione')
    ap.add_argument('--base-pronta', default='', help='base già separata, insieme a --voce-pronta')
    a = ap.parse_args()
    if not os.path.isfile(a.ingresso):
        errore('Il file non esiste: ' + a.ingresso)
    if not a.cartella_ai:
        a.cartella_ai = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'modelli')
    import modelli as _m
    _m.SEGNALA = dispositivo
    if a.gpu:
        va, chi = _m.prepara_gpu()
        if va:
            print('Scheda video: ' + chi, file=sys.stderr, flush=True)
        else:
            a.gpu = False
            dispositivo('audio', 'cpu', 'Scheda video non usata: ' + chi)
    nome = os.path.splitext(os.path.basename(a.ingresso))[0]
    if not (a.artista and a.titolo) and ' - ' in nome:
        aa, tt = nome.split(' - ', 1)
        a.artista, a.titolo = a.artista or aa.strip(), a.titolo or tt.strip()
    a.artista, a.titolo = a.artista or 'Sconosciuto', a.titolo or nome
    base = pulisci_nome(a.artista + ' - ' + a.titolo)
    # la cartella dice che la canzone l'ha creata StarVoice (i file dentro restano «Artista - Titolo»)
    cartella_nome = pulisci_nome(a.nome_cartella) if a.nome_cartella else pulisci_nome(base + ' (StarVoice)')
    dest = os.path.join(a.uscita, cartella_nome)
    os.makedirs(dest, exist_ok=True)
    lavoro = os.path.join(dest, '.starvoice-lavoro')
    os.makedirs(lavoro, exist_ok=True)
    chiave = {'ingresso': chiave_file(a.ingresso), 'separazione': 'nessuna' if a.senza_separazione else a.separazione}
    if leggi_json(os.path.join(lavoro, 'chiave.json')) != chiave:
        shutil.rmtree(lavoro, ignore_errors=True)
        os.makedirs(lavoro, exist_ok=True)
        scrivi_json(os.path.join(lavoro, 'chiave.json'), chiave)
    # controllo subito che Whisper si carichi: meglio un errore adesso che dopo mezz'ora di separazione
    try:
        import importlib
        importlib.import_module('faster_whisper.utils')
    except Exception as e:
        errore('Il motore non è installato bene (Whisper): ' + str(e) + '. Riprova: StarVoice prova a sistemarlo da solo.')
    ff = ffmpeg_exe()
    import modelli
    ai = modelli.stato(a.cartella_ai)

    # 1. audio
    avanza('audio', 2, 'Preparo l\'audio')
    wav = os.path.join(lavoro, 'mix.wav')
    if not os.path.isfile(wav):
        esegui([ff, '-v', 'error', '-y', '-i', a.ingresso, '-vn', '-ac', '2', '-ar', '44100', wav])
    avanza('audio', 100)

    # 2. voce e base
    voce_wav, base_wav = wav, None
    fatta = leggi_json(os.path.join(lavoro, 'voce.json'))
    if fatta and os.path.isfile(fatta['voce']) and os.path.isfile(fatta['base']):
        voce_wav, base_wav = fatta['voce'], fatta['base']
        avanza('voce', 100, 'Voce già separata')
    elif a.voce_pronta and a.base_pronta and os.path.isfile(a.voce_pronta) and os.path.isfile(a.base_pronta):
        # rifare una canzone: la voce e la base ci sono già, non serve separarle di nuovo
        avanza('voce', 0, 'Uso la voce e la base già separate')
        voce_wav, base_wav = os.path.join(lavoro, 'voce-pronta.wav'), os.path.join(lavoro, 'base-pronta.wav')
        esegui([ff, '-v', 'error', '-y', '-i', a.voce_pronta, '-vn', '-ac', '2', '-ar', '44100', voce_wav])
        esegui([ff, '-v', 'error', '-y', '-i', a.base_pronta, '-vn', '-ac', '2', '-ar', '44100', base_wav])
        scrivi_json(os.path.join(lavoro, 'voce.json'), {'voce': voce_wav, 'base': base_wav})
        avanza('voce', 100, 'Voce già separata')
    elif not a.senza_separazione:
        avanza('voce', 0, 'Separo la voce dalla musica')
        if a.separazione == 'roformer':
            try:
                voce_wav, base_wav = separa_roformer(a, ff, wav, lavoro)
            except Exception as e:
                avanza('voce', 0, 'La separazione migliore non va (' + str(e)[:120] + '): uso quella normale')
                voce_wav, base_wav = separa_demucs(a, wav, lavoro)
        else:
            voce_wav, base_wav = separa_demucs(a, wav, lavoro)
        scrivi_json(os.path.join(lavoro, 'voce.json'), {'voce': voce_wav, 'base': base_wav})
        avanza('voce', 100)
    v16 = leggi_mono(ff, voce_wav, 16000)
    durata = len(v16) / 16000.0

    # 3. parole
    prompt = None
    testo_utente = ''
    if a.testo and os.path.isfile(a.testo):
        with open(a.testo, encoding='utf-8', errors='replace') as f:
            testo_utente = f.read()
        prompt = ' '.join(re.sub(r'^\s*\[.*\]\s*$|^\s*(P1\s*\+\s*P2|P[123]|Tutti)\s*:', '', testo_utente, flags=re.M | re.I).split())[:600] or None
    if a.prova_parole:
        with open(a.prova_parole, encoding='utf-8') as f:
            parole_w = json.load(f)
        lingua = a.lingua or 'it'
    else:
        cache_p = os.path.join(lavoro, 'parole.json')
        chiave_p = {'modello': a.modello, 'lingua': a.lingua, 'lingua2': a.lingua2}
        c = leggi_json(cache_p)
        if c and c.get('chiave') == chiave_p:
            parole_w, lingua = c['parole'], c['lingua']
            avanza('parole', 100, 'Parole già riconosciute')
        else:
            avanza('parole', 0, 'Riconosco le parole (la prima volta scarico il modello)')
            modello = carica_whisper(a)
            avanza('parole', 3, 'Ascolto la voce')
            try:
                parole_w, lingua = trascrivi(modello, v16, a.lingua, a.lingua2, prompt, durata)
            except Exception as e:
                if not a.gpu:
                    errore('Il riconoscimento delle parole non è riuscito: ' + str(e))
                avanza('parole', 3, 'La scheda video non va: continuo con il processore (più lento)')
                a.whisper_cpu = True
                modello = carica_whisper(a)
                parole_w, lingua = trascrivi(modello, v16, a.lingua, a.lingua2, prompt, durata)
            del modello
            scrivi_json(cache_p, {'chiave': chiave_p, 'parole': parole_w, 'lingua': lingua})
        if not parole_w and not testo_utente:
            errore('Non ho riconosciuto parole: forse la canzone è strumentale o la voce è troppo bassa.')
    avanza('parole', 100)
    if a.solo_testo:
        print(json.dumps({'testo': '\n'.join(righe_da_parole(parole_w)), 'lingua': lingua, 'sec': round(time.time() - T0)},
                         ensure_ascii=False), flush=True)
        return

    # 4. il testo, chi canta, le sillabe
    if testo_utente.strip():
        righe_t, nomi = leggi_testo(testo_utente)
    else:
        righe_t, nomi = [{'testo': r, 'chi': 'tutti'} for r in righe_da_parole(parole_w)], {}
    if not righe_t:
        errore('Il testo è vuoto.')
    righe = prepara_righe(righe_t, parole_w, lingua, a.lingua2)

    # 5. ogni sillaba al suo posto
    metodo = 'whisper'
    if ai['aligner']:
        try:
            import allinea
            avanza('allineo', 0, 'Metto le sillabe a tempo (la prima volta carico il modello)')
            lettere, vuoto, n_classi = allinea.carica_vocabolario(modelli.percorso_hf(a.cartella_ai, modelli.ALIGNER_VOCAB))
            emi_p = os.path.join(lavoro, 'emissioni.npy')
            if os.path.isfile(emi_p):
                lp = np.load(emi_p)
            else:
                ses = modelli.SessioneOnnx(modelli.percorso_hf(a.cartella_ai, modelli.ALIGNER), 'allineo')
                lp = allinea.emissioni(ses, v16, lambda pct: avanza('allineo', 5 + 85 * pct / 100, 'Ascolto ogni lettera'))
                del ses
                np.save(emi_p, lp)
            avanza('allineo', 92, 'Cerco il posto di ogni sillaba')
            allinea.allinea(righe, lp, v16, lettere, vuoto, n_classi)
            metodo = 'aligner'
        except Exception as e:
            for r in righe:
                for p in r['parole']:
                    p.pop('tempi', None)
            avanza('allineo', 0, 'Uso i tempi di Whisper (' + str(e)[:120] + ')')
    avanza('allineo', 100)

    # 6. intonazione e note
    avanza('note', 5, 'Misuro l\'intonazione')
    usato_fcpe = False
    if ai['fcpe']:
        try:
            import note as nt
            midi = nt.intonazione_fcpe(modelli.percorso_hf(a.cartella_ai, modelli.FCPE), v16)
            vol = nt.volume_10ms(v16)
            n = min(len(midi), len(vol))
            midi, vol = midi[:n], vol[:n]
            usato_fcpe = True
        except Exception as e:
            avanza('note', 5, 'Uso il metodo semplice per l\'intonazione (' + str(e)[:100] + ')')
    sicuro = None
    if usato_fcpe:
        # secondo parere sull'intonazione (RMVPE): corregge gli errori di ottava di FCPE
        try:
            import note as nt
            p_rm = modelli.percorso_hf(a.cartella_ai, modelli.RMVPE)
            if not p_rm:
                avanza('note', 5, 'Scarico il secondo modello dell\'intonazione (una volta sola)')
                p_rm = modelli.scarica_hf(a.cartella_ai, modelli.RMVPE, lambda t: avanza('note', 5, t))
            avanza('note', 6, 'Controllo l\'intonazione con un secondo modello')
            rm = nt.intonazione_rmvpe(p_rm, v16)
            midi, sicuro, resoconto = nt.unisci_intonazione(midi, rm)
            RESOCONTO['intonazione'] = resoconto
        except Exception as e:
            RESOCONTO['intonazione'] = {'usato': False, 'motivo': str(e)[:150]}
            print('Avviso: RMVPE non usato: ' + str(e)[:200], file=sys.stderr, flush=True)
    if not usato_fcpe:
        midi, vol = yin(v16)
    if metodo != 'aligner':
        m_lisce = mediana_mobile(midi, 7)
        for r in righe:
            for p in r['parole']:
                p['tempi'] = tempi_sillabe_di_riserva(p, m_lisce, vol)
    altezze = None
    if ai['game']:
        try:
            import note as nt
            gm = nt.Game(modelli.cartella_game(a.cartella_ai), modelli.lingue_game(a.cartella_ai))
            v44 = leggi_mono(ff, voce_wav, 44100)
            altezze = {}
            for ir, r in enumerate(righe):
                if not all(p.get('tempi') for p in r['parole']):
                    continue
                ts = [t for p in r['parole'] for t in p['tempi']]
                s0, e0 = max(0.0, ts[0][0] - 0.2), min(durata, ts[-1][1] + 0.2)
                inizi = [t[0] - s0 for p in r['parole'] for t in p['tempi']]
                trovate = gm.note(nt.pezzo(v44, 44100, s0, e0), inizi, r.get('lingua', ''))
                sill = [(t[0] - s0, t[1] - s0) for p in r['parole'] for t in p['tempi']]
                alt = nt.altezze_da_note(trovate, sill)
                k = 0
                for ip, p in enumerate(r['parole']):
                    for i in range(len(p['tempi'])):
                        h1, h2, q = alt[k]
                        altezze[(ir, ip, i)] = (h1, h2, q + s0 if q is not None else None)
                        k += 1
                avanza('note', 10 + 70 * (ir + 1) / len(righe), 'Trovo le note (riga %d di %d)' % (ir + 1, len(righe)))
            if not altezze:
                altezze = None
        except Exception as e:
            altezze = None
            avanza('note', 80, 'Uso il metodo semplice per le note (' + str(e)[:100] + ')')
    avanza('note', 82, 'Calcolo il tempo')
    mix22 = leggi_mono(ff, wav, 22050)
    bpm = stima_bpm(mix22)
    avanza('note', 92, 'Divido le sillabe')
    dati = costruisci(righe, midi, vol, bpm, altezze, sicuro)
    avanza('note', 96, 'Pulisco le note')
    RESOCONTO['note'] = pulisci_note(dati)
    RESOCONTO['note'].update(segna_libere(dati, parole_w, midi, vol, sicuro))
    rit = trova_ritornello(dati['righe'], dati['msb'], dati['gap'])
    scegli_oro(dati)
    avanza('note', 100)

    # 7. scrittura
    avanza('scrivo', 10, 'Salvo audio, voce e base')
    mp3 = os.path.join(dest, base + '.mp3')
    if os.path.abspath(a.ingresso) != os.path.abspath(mp3):
        if a.ingresso.lower().endswith('.mp3'):
            shutil.copyfile(a.ingresso, mp3)
        else:
            esegui([ff, '-v', 'error', '-y', '-i', a.ingresso, '-vn', '-c:a', 'libmp3lame', '-b:a', '256k', mp3])
    video = ''
    if ha_video(ff, a.ingresso):
        video = base + os.path.splitext(a.ingresso)[1].lower()
        if os.path.abspath(a.ingresso) != os.path.abspath(os.path.join(dest, video)):
            shutil.copyfile(a.ingresso, os.path.join(dest, video))
    if base_wav:
        esegui([ff, '-v', 'error', '-y', '-i', voce_wav, '-c:a', 'libmp3lame', '-b:a', '192k', os.path.join(dest, base + ' [voce].mp3')])
        esegui([ff, '-v', 'error', '-y', '-i', base_wav, '-c:a', 'libmp3lame', '-b:a', '256k', os.path.join(dest, base + ' [base].mp3')])
    avanza('scrivo', 70, 'Scrivo il .txt')
    copertina = ''
    if re.match(r'https?://', a.copertina or ''):
        # copertina trovata online: la scarico adesso (se non riesce, la canzone si crea lo stesso, senza copertina)
        try:
            import modelli
            scaricata = modelli.scarica_url(a.copertina, os.path.join(lavoro, 'copertina-online'), nome='copertina')
            with open(scaricata, 'rb') as f:
                testa = f.read(12)
            est = '.png' if testa.startswith(b'\x89PNG') else '.webp' if testa[8:12] == b'WEBP' else '.jpg'
            if len(testa) < 12 or not (est != '.jpg' or testa.startswith(b'\xff\xd8')):
                raise RuntimeError('non è un\'immagine')
            a.copertina = scaricata + est
            os.replace(scaricata, a.copertina)
        except Exception as e:
            print('Avviso: copertina online non scaricata: ' + str(e)[:200], file=sys.stderr, flush=True)
            avanza('scrivo', 70, 'Copertina online non scaricata: continuo senza')
            a.copertina = ''
    if a.copertina and os.path.isfile(a.copertina):
        copertina = base + ' [CO]' + os.path.splitext(a.copertina)[1].lower()
        shutil.copyfile(a.copertina, os.path.join(dest, copertina))
    lingue = [lingua] + ([a.lingua2] if a.lingua2 and a.lingua2 != lingua and any(r.get('lingua') == a.lingua2 for r in righe) else [])
    intest = [('TITLE', a.titolo), ('ARTIST', a.artista), ('LANGUAGE', ', '.join(NOMI_LINGUE.get(l, l) for l in lingue)), ('YEAR', a.anno),
              ('CREATOR', 'StarVoice (automatico, da controllare)'), ('MP3', base + '.mp3'), ('COVER', copertina), ('VIDEO', video),
              ('VOCALS', base + ' [voce].mp3' if base_wav else ''), ('INSTRUMENTAL', base + ' [base].mp3' if base_wav else ''),
              ('BPM', ('%.2f' % bpm).rstrip('0').rstrip('.').replace('.', ',')), ('GAP', dati['gap'])]
    if rit:
        intest += [('MEDLEYSTARTBEAT', rit[0]), ('MEDLEYENDBEAT', rit[1]),
                   ('PREVIEWSTART', ('%.2f' % ((dati['gap'] + rit[0] * dati['msb']) / 1000)).replace('.', ','))]
    txt = os.path.join(dest, base + '.txt')
    if os.path.exists(txt):
        shutil.copyfile(txt, txt + '.bak')
    duetto = scrivi_txt(txt, intest, dati, nomi)
    shutil.rmtree(lavoro, ignore_errors=True)
    note_tutte = dati['note']
    manda_tempi('fatto')
    print(json.dumps({'fatto': txt, 'cartella': dest, 'righe': len(dati['righe']), 'note': len(note_tutte),
                      'oro': sum(1 for x in note_tutte if x['oro']), 'parole': sum(len(r['parole']) for r in righe), 'bpm': round(bpm, 2),
                      'incerte': sum(1 for x in note_tutte if x.get('incerta')), 'lingua': lingua, 'ritornello': bool(rit),
                      'separata': bool(base_wav), 'duetto': duetto, 'metodo': metodo, 'fcpe': usato_fcpe, 'game': bool(altezze),
                      'sec': round(time.time() - T0)}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
