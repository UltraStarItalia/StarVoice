#!/usr/bin/env python3
"""StarVoice - Crea canzone.

Da un file audio (o video) a una canzone UltraStar (.txt) già a tempo:
1. separa la voce dalla musica (Demucs)
2. riconosce le parole e quando vengono dette (Whisper, versione faster-whisper)
3. misura le note della voce (YIN, scritto qui)
4. divide le parole in sillabe, calcola BPM e GAP, sceglie le note d'oro e il ritornello
5. scrive il .txt con voce e base separate

Scrive su stdout una riga JSON per ogni passo, che StarVoice mostra come barra di avanzamento.
Codice scritto da zero per StarVoice (idee simili a UltraSinger, licenza MIT).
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

T0 = time.time()


def avanza(fase, pct, msg=''):
    print(json.dumps({'fase': fase, 'pct': round(float(pct), 1), 'msg': msg, 'sec': round(time.time() - T0)}, ensure_ascii=False), flush=True)


def errore(msg):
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


# ------------------------------------------------------------------ testo
LINGUE_SILLABE = {'it': 'it_IT', 'en': 'en_US', 'es': 'es', 'fr': 'fr', 'de': 'de_DE', 'pt': 'pt_PT', 'nl': 'nl_NL',
                  'pl': 'pl_PL', 'ro': 'ro_RO', 'sv': 'sv', 'hu': 'hu_HU', 'cs': 'cs_CZ', 'da': 'da_DK', 'ru': 'ru_RU', 'hr': 'hr_HR'}
NOMI_LINGUE = {'it': 'Italian', 'en': 'English', 'es': 'Spanish', 'fr': 'French', 'de': 'German', 'pt': 'Portuguese', 'nl': 'Dutch',
               'pl': 'Polish', 'ro': 'Romanian', 'sv': 'Swedish', 'ru': 'Russian', 'ja': 'Japanese', 'ko': 'Korean', 'hu': 'Hungarian'}


def sillabatore(lingua):
    try:
        import pyphen
        return pyphen.Pyphen(lang=LINGUE_SILLABE.get(lingua, 'en_US'))
    except Exception:
        return None


VOCALI = 'aeiouyàèéìíòóùúäöüâêîôûæœ'


def sillabe(parola, syl):
    """'sottovoce' -> ['sot','to','vo','ce'] (punteggiatura attaccata all'ultima)."""
    m = re.match(r'^(\W*)(.*?)(\W*)$', parola, re.U)
    pre, corpo, post = m.group(1), m.group(2), m.group(3)
    if not corpo:
        return [parola]
    parti = None
    if syl and len(corpo) > 3:
        parti = syl.inserted(corpo, hyphen='\x00').split('\x00')
    if not parti or len(parti) == 1:
        # di riserva: una sillaba per gruppo di vocali
        parti = re.findall(r'[^' + VOCALI + r']*[' + VOCALI + r']+(?:[^' + VOCALI + r']*$)?', corpo, re.I) or [corpo]
        if ''.join(parti) != corpo:
            parti = [corpo]
    parti[0] = pre + parti[0]
    parti[-1] = parti[-1] + post
    return parti


def normalizza(p):
    p = unicodedata.normalize('NFKD', p.lower())
    return re.sub(r'[^\w]', '', ''.join(c for c in p if not unicodedata.combining(c)))


def allinea_testo(parole_w, testo):
    """Il testo scritto dall'utente comanda: prende i tempi da Whisper e le parole (e gli a capo) dal testo."""
    righe = [r.strip() for r in testo.splitlines() if r.strip() and not re.match(r'^\[.*\]$', r.strip())]
    giuste = []
    for i, r in enumerate(righe):
        for j, p in enumerate(r.split()):
            giuste.append({'w': p, 'fine_riga': j == len(r.split()) - 1, 'riga': i})
    if not giuste or not parole_w:
        return None
    a = [normalizza(p['w']) for p in parole_w]
    b = [normalizza(p['w']) for p in giuste]
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    out = [None] * len(giuste)
    for tag, i1, i2, j1, j2 in sm.get_opcodes():
        if tag == 'equal':
            for k in range(j2 - j1):
                out[j1 + k] = (parole_w[i1 + k]['s'], parole_w[i1 + k]['e'])
        elif tag == 'replace' or (tag == 'delete'):
            if tag == 'delete':
                continue
            s, e = parole_w[i1]['s'], parole_w[i2 - 1]['e']
            lun = [max(1, len(b[j])) for j in range(j1, j2)]
            tot, acc = sum(lun), 0
            for k, j in enumerate(range(j1, j2)):
                out[j] = (s + (e - s) * acc / tot, s + (e - s) * (acc + lun[k]) / tot)
                acc += lun[k]
    # parole del testo che Whisper non ha sentito: le metto negli spazi vuoti tra le vicine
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
                out[q] = (prima + passo * (q - j), prima + passo * (q - j + 0.9))
    risultato = []
    for g, t in zip(giuste, out):
        risultato.append({'w': g['w'], 's': t[0], 'e': max(t[1], t[0] + 0.08), 'fine_riga': g['fine_riga'], 'p': 1.0})
    return risultato


# ------------------------------------------------------------------ dal canto alle note
def costruisci(parole, midi, vol, bpm, lingua, durata_s, usa_righe_testo=False):
    syl = sillabatore(lingua)
    msb = 60000.0 / (bpm * 4)          # millisecondi per battuta UltraStar
    gap = int(round(parole[0]['s'] * 1000))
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

    note = []   # {b, l, t(midi), testo, oro, riga, stab}
    for k, p in enumerate(parole):
        s, e = p['s'], p['e']
        if k + 1 < len(parole):
            e = min(e, parole[k + 1]['s'] - 0.02)
        e = max(e, s + 0.06)
        parti = sillabe(p['w'].strip(), syl)
        n = len(parti)
        # confini delle sillabe: in parti proporzionali alla lunghezza, spostati dove cambia la nota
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
        for i in range(n):
            a, b = conf[i], conf[i + 1]
            t, dev, voc = tono(a, b)
            testo = parti[i] + (' ' if i == n - 1 else '')
            note.append({'s': a, 'e': b, 't': t, 'dev': dev, 'voc': voc, 'testo': testo, 'fine_parola': i == n - 1,
                         'fine_riga': p.get('fine_riga', False) and i == n - 1, 'parola': k})
            # vocalizzo: la sillaba lunga cambia nota verso la fine -> nota in più con "~"
            if b - a > 0.6 and t is not None:
                coda_t, _, cv = tono(a + (b - a) * 0.55, b)
                testa_t, _, _ = tono(a, a + (b - a) * 0.45)
                if coda_t is not None and testa_t is not None and abs(coda_t - testa_t) >= 1.6 and cv > 0.6:
                    ultima = note[-1]
                    meta = a + (b - a) * 0.5
                    ultima['e'], ultima['t'] = meta, testa_t
                    ultima['testo'], resto = ultima['testo'].rstrip(), ultima['testo'][len(ultima['testo'].rstrip()):]
                    note.append({'s': meta, 'e': b, 't': coda_t, 'dev': 0.5, 'voc': cv, 'testo': '~' + resto,
                                 'fine_parola': ultima['fine_parola'], 'fine_riga': ultima['fine_riga'], 'parola': k})
                    ultima['fine_parola'] = ultima['fine_riga'] = False

    # note senza intonazione: prendono quella delle vicine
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
        if p['b'] + p['l'] == x['b'] and p['l'] > 2 and not p['testo'].startswith('~'):
            p['l'] -= 1   # un attimo di respiro tra le sillabe, come nei .txt fatti a mano

    # righe
    righe, att = [], []
    for i, x in enumerate(note):
        att.append(x)
        if i == len(note) - 1:
            break
        nx = note[i + 1]
        pausa = nx['s'] - x['e']
        lung = x['e'] - att[0]['s']
        parole_riga = len({y['parola'] for y in att})
        if usa_righe_testo:
            spezza = x['fine_riga']
        else:
            spezza = x['fine_parola'] and (pausa > 0.55 or (lung > 4.2 and pausa > 0.12) or lung > 7 or parole_riga >= 10)
        if spezza:
            righe.append(att)
            att = []
    if att:
        righe.append(att)

    # note d'oro: lunghe, ferme e ben intonate (circa 1 su 14), meglio se a fine riga
    candidate = []
    for r in righe:
        for j, x in enumerate(r):
            dur = x['e'] - x['s']
            if x['l'] >= 3 and dur >= 0.35 and not x.get('incerta'):
                punti = dur * (1.0 / (1.0 + x['dev'])) * x['voc'] * (1.35 if j == len(r) - 1 else 1.0)
                candidate.append((punti, id(x)))
    candidate.sort(reverse=True)
    quante = max(1, int(round(len(note) / 14.0))) if candidate else 0
    d_oro = {c[1] for c in candidate[:quante]}
    for x in note:
        x['oro'] = id(x) in d_oro
    return {'note': note, 'righe': righe, 'gap': gap, 'msb': msb}


def trova_ritornello(righe, msb, gap):
    """La sequenza più lunga di righe uguali che si ripete (almeno 2 righe e ~25 secondi)."""
    chiavi = [normalizza(''.join(x['testo'] for x in r)) for r in righe]
    n, migliore = len(chiavi), None
    for i in range(n):
        for j in range(i + 1, n):
            k = 0
            while j + k < n and i + k < j and chiavi[i + k] == chiavi[j + k] and chiavi[i + k]:
                k += 1
            if k >= 2:
                inizio, fine = righe[i][0]['b'], righe[i + k - 1][-1]['b'] + righe[i + k - 1][-1]['l']
                sec = (fine - inizio) * msb / 1000
                if migliore is None or (k, sec) > (migliore[0], migliore[3]):
                    migliore = (k, inizio, fine, sec)
    if not migliore:
        return None
    k, inizio, fine, sec = migliore
    return inizio, fine


def scrivi_txt(percorso, intest, dati):
    linee = ['#' + k + ':' + str(v) for k, v in intest if v not in (None, '')]
    righe = dati['righe']
    for ir, r in enumerate(righe):
        for x in r:
            tipo = '*' if x['oro'] else ':'
            testo = x['testo']
            if x is r[-1]:
                testo = testo.rstrip()
            linee.append('%s %d %d %d %s' % (tipo, x['b'], x['l'], x['tono'], testo))
        if ir < len(righe) - 1:
            fine = r[-1]['b'] + r[-1]['l']
            dopo = righe[ir + 1][0]['b']
            linee.append('- %d' % (fine + max(0, (dopo - fine) // 2) if dopo - fine > 2 else fine))
    linee.append('E')
    with open(percorso, 'w', encoding='utf-8', newline='\r\n') as f:
        f.write('\n'.join(linee) + '\n')


def pulisci_nome(s):
    return re.sub(r'[\\/:*?"<>|]+', ' ', s).strip().rstrip('.') or 'Canzone'


# ------------------------------------------------------------------ principale
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ingresso', required=True)
    ap.add_argument('--uscita', required=True, help='cartella delle canzoni: dentro crea "Artista - Titolo"')
    ap.add_argument('--artista', default='')
    ap.add_argument('--titolo', default='')
    ap.add_argument('--lingua', default='')
    ap.add_argument('--modello', default='large-v3-turbo')
    ap.add_argument('--testo', default='', help='file con il testo giusto (facoltativo)')
    ap.add_argument('--copertina', default='')
    ap.add_argument('--anno', default='')
    ap.add_argument('--gpu', action='store_true')
    ap.add_argument('--modelli', default='')
    ap.add_argument('--prova-parole', default='', help='solo per le prove: parole già pronte in JSON')
    ap.add_argument('--senza-separazione', action='store_true', help='solo per le prove')
    a = ap.parse_args()

    if not os.path.isfile(a.ingresso):
        errore('Il file non esiste: ' + a.ingresso)
    nome = os.path.splitext(os.path.basename(a.ingresso))[0]
    if not (a.artista and a.titolo) and ' - ' in nome:
        aa, tt = nome.split(' - ', 1)
        a.artista, a.titolo = a.artista or aa.strip(), a.titolo or tt.strip()
    a.artista, a.titolo = a.artista or 'Sconosciuto', a.titolo or nome
    base = pulisci_nome(a.artista + ' - ' + a.titolo)
    dest = os.path.join(a.uscita, base)
    os.makedirs(dest, exist_ok=True)
    lavoro = os.path.join(dest, '.starvoice-lavoro')
    os.makedirs(lavoro, exist_ok=True)
    ff = ffmpeg_exe()

    # 1. audio
    avanza('audio', 2, 'Preparo l\'audio')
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
    wav = os.path.join(lavoro, 'mix.wav')
    esegui([ff, '-v', 'error', '-y', '-i', a.ingresso, '-vn', '-ac', '2', '-ar', '44100', wav])
    avanza('audio', 100)

    # 2. voce e base
    voce_wav, base_wav = wav, None
    if not a.senza_separazione:
        avanza('voce', 0, 'Separo la voce dalla musica')
        cmd = [sys.executable, '-m', 'demucs', '--two-stems=vocals', '-n', 'htdemucs', '-o', lavoro, '-d', 'cuda' if a.gpu else 'cpu', wav]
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
        if pr.wait() != 0:
            if a.gpu:
                errore('La separazione con la scheda video non è riuscita. Riprova togliendo "Usa la scheda video".\n' + '\n'.join(coda[-5:]))
            errore('La separazione della voce non è riuscita.\n' + '\n'.join(coda[-5:]))
        uscita_d = os.path.join(lavoro, 'htdemucs', 'mix')
        voce_wav, base_wav = os.path.join(uscita_d, 'vocals.wav'), os.path.join(uscita_d, 'no_vocals.wav')
        esegui([ff, '-v', 'error', '-y', '-i', voce_wav, '-c:a', 'libmp3lame', '-b:a', '192k', os.path.join(dest, base + ' [voce].mp3')])
        esegui([ff, '-v', 'error', '-y', '-i', base_wav, '-c:a', 'libmp3lame', '-b:a', '256k', os.path.join(dest, base + ' [base].mp3')])
        avanza('voce', 100)

    v16 = leggi_mono(ff, voce_wav, 16000)
    durata = len(v16) / 16000.0

    # 3. parole
    if a.prova_parole:
        with open(a.prova_parole, encoding='utf-8') as f:
            parole = json.load(f)
        lingua = a.lingua or 'it'
    else:
        avanza('parole', 0, 'Riconosco le parole (la prima volta scarico il modello)')
        try:
            from faster_whisper import WhisperModel
        except Exception as e:
            errore('Il motore non è installato bene (Whisper): ' + str(e))
        modello = None
        prove = [('cuda', 'float16'), ('cpu', 'int8')] if a.gpu else [('cpu', 'int8')]
        for dev, ct in prove:
            try:
                modello = WhisperModel(a.modello, device=dev, compute_type=ct, download_root=a.modelli or None, cpu_threads=max(1, (os.cpu_count() or 4) - 1))
                break
            except Exception as e:
                ultimo = e
        if modello is None:
            errore('Non riesco a caricare il modello delle parole: ' + str(ultimo))
        avanza('parole', 3, 'Ascolto la voce')
        prompt = None
        if a.testo and os.path.isfile(a.testo):
            with open(a.testo, encoding='utf-8', errors='replace') as f:
                prompt = ' '.join(f.read().split())[:600]
        def trascrivi(m):
            segmenti, info = m.transcribe(v16, language=a.lingua or None, word_timestamps=True, vad_filter=True,
                                          vad_parameters={'min_silence_duration_ms': 700}, beam_size=5,
                                          condition_on_previous_text=False, initial_prompt=prompt)
            out = []
            for sg in segmenti:
                for w in (sg.words or []):
                    if w.word.strip():
                        out.append({'w': w.word.strip(), 's': float(w.start), 'e': float(w.end), 'p': float(w.probability)})
                avanza('parole', 3 + 97 * min(1.0, sg.end / max(1.0, durata)))
            return out, info
        try:
            parole, info = trascrivi(modello)
        except Exception as e:
            if not a.gpu:
                errore('Il riconoscimento delle parole non è riuscito: ' + str(e))
            avanza('parole', 3, 'La scheda video non va: continuo con il processore (più lento)')
            modello = WhisperModel(a.modello, device='cpu', compute_type='int8', download_root=a.modelli or None)
            parole, info = trascrivi(modello)
        lingua = a.lingua or info.language
        if not parole:
            errore('Non ho riconosciuto parole: forse la canzone è strumentale o la voce è troppo bassa.')
    usa_righe = False
    if a.testo and os.path.isfile(a.testo):
        with open(a.testo, encoding='utf-8', errors='replace') as f:
            allineate = allinea_testo(parole, f.read())
        if allineate:
            parole, usa_righe = allineate, True
    avanza('parole', 100)

    # 4. note
    avanza('note', 5, 'Misuro le note')
    midi, vol = yin(v16)
    avanza('note', 60, 'Calcolo il tempo')
    mix22 = leggi_mono(ff, wav, 22050)
    bpm = stima_bpm(mix22)
    avanza('note', 80, 'Divido le sillabe')
    dati = costruisci(parole, midi, vol, bpm, lingua, durata, usa_righe)
    rit = trova_ritornello(dati['righe'], dati['msb'], dati['gap'])
    avanza('note', 100)

    # 5. scrittura
    avanza('scrivo', 30, 'Scrivo il .txt')
    copertina = ''
    if a.copertina and os.path.isfile(a.copertina):
        copertina = base + ' [CO]' + os.path.splitext(a.copertina)[1].lower()
        shutil.copyfile(a.copertina, os.path.join(dest, copertina))
    intest = [('TITLE', a.titolo), ('ARTIST', a.artista), ('LANGUAGE', NOMI_LINGUE.get(lingua, lingua)), ('YEAR', a.anno),
              ('CREATOR', 'StarVoice (automatico, da controllare)'), ('MP3', base + '.mp3'), ('COVER', copertina), ('VIDEO', video),
              ('VOCALS', base + ' [voce].mp3' if base_wav else ''), ('INSTRUMENTAL', base + ' [base].mp3' if base_wav else ''),
              ('BPM', ('%.2f' % bpm).rstrip('0').rstrip('.').replace('.', ',')), ('GAP', dati['gap'])]
    if rit:
        intest += [('MEDLEYSTARTBEAT', rit[0]), ('MEDLEYENDBEAT', rit[1]),
                   ('PREVIEWSTART', ('%.2f' % ((dati['gap'] + rit[0] * dati['msb']) / 1000)).replace('.', ','))]
    txt = os.path.join(dest, base + '.txt')
    if os.path.exists(txt):
        shutil.copyfile(txt, txt + '.bak')
    scrivi_txt(txt, intest, dati)
    shutil.rmtree(lavoro, ignore_errors=True)
    note = dati['note']
    print(json.dumps({'fatto': txt, 'cartella': dest, 'righe': len(dati['righe']), 'note': len(note),
                      'oro': sum(1 for x in note if x['oro']), 'parole': len(parole), 'bpm': round(bpm, 2),
                      'incerte': sum(1 for x in note if x.get('incerta')), 'lingua': lingua, 'ritornello': bool(rit),
                      'separata': bool(base_wav), 'sec': round(time.time() - T0)}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
