"""StarVoice - l'intonazione e le note della voce cantata.

- FCPE (MIT): una rete fatta per il canto che dà la frequenza della voce ogni 10 ms (0 = non canta).
  Al posto del vecchio YIN, che sbagliava più spesso le ottave e le consonanti.
- GAME di openvpi (CC BY-NC-SA 4.0, uso non commerciale): per ogni riga riceve l'audio e dove iniziano le
  sillabe, e restituisce le note (inizio, durata, se è cantata, altezza). Ogni sillaba prende così l'altezza di
  una nota vera invece della media di una curva.
Come si usano i file ONNX di GAME: documento ONNX.md del progetto GAME. Codice scritto da zero per StarVoice.
"""
import math
import os

import numpy as np

_sessioni = {}


def _sessione(percorso):
    if percorso not in _sessioni:
        import modelli
        _sessioni[percorso] = modelli.SessioneOnnx(percorso, 'note')
    return _sessioni[percorso]


# ------------------------------------------------------------------ FCPE
def intonazione_fcpe(percorso_modello, audio16):
    """(midi per frame di 10 ms, 0 dove non canta). audio16: mono 16 kHz."""
    s = _sessione(percorso_modello)
    nome_in = s.get_inputs()[0].name
    uscite = [o.name for o in s.get_outputs()]
    f0 = s.run(['f0' if 'f0' in uscite else uscite[0]], {nome_in: audio16.astype(np.float32)[None]})[0].reshape(-1)
    midi = np.zeros(len(f0), dtype=np.float32)
    ok = f0 > 30
    midi[ok] = 69 + 12 * np.log2(f0[ok] / 440.0)
    return midi


# ------------------------------------------------------------------ RMVPE
# Come il progetto RVC: spettrogramma mel (128 bande, 30-8000 Hz, finestra 1024, passo 160 a 16 kHz,
# scala "htk" con normalizzazione "slaney" come librosa, logaritmo con minimo 1e-5) → 360 classi di 20 cent.
_MEL = {}


def _filtri_mel(sr=16000, n_fft=1024, n_mels=128, fmin=30.0, fmax=8000.0):
    chiave = (sr, n_fft, n_mels, fmin, fmax)
    if chiave not in _MEL:
        hz2mel = lambda f: 2595.0 * np.log10(1.0 + np.asarray(f, np.float64) / 700.0)
        mel2hz = lambda m: 700.0 * (10.0 ** (np.asarray(m, np.float64) / 2595.0) - 1.0)
        freq_fft = np.linspace(0, sr / 2, n_fft // 2 + 1)
        punti = mel2hz(np.linspace(hz2mel(fmin), hz2mel(fmax), n_mels + 2))
        diff = np.diff(punti)
        rampe = punti[:, None] - freq_fft[None, :]
        w = np.zeros((n_mels, len(freq_fft)))
        for i in range(n_mels):
            giu = -rampe[i] / diff[i]
            su = rampe[i + 2] / diff[i + 1]
            w[i] = np.maximum(0, np.minimum(giu, su))
        w *= (2.0 / (punti[2:n_mels + 2] - punti[:n_mels]))[:, None]
        _MEL[chiave] = w.astype(np.float32)
    return _MEL[chiave]


def mel_rmvpe(audio16):
    """(128, frame) con un frame ogni 10 ms, centrato come torch.stft(center=True, pad riflesso)."""
    n_fft, passo = 1024, 160
    x = np.pad(audio16.astype(np.float32), (n_fft // 2, n_fft // 2), mode='reflect')
    n = 1 + (len(x) - n_fft) // passo
    finestra = (0.5 - 0.5 * np.cos(2 * np.pi * np.arange(n_fft) / n_fft)).astype(np.float32)  # hann periodica
    filtri = _filtri_mel()
    out = np.empty((filtri.shape[0], n), np.float32)
    for a in range(0, n, 2000):  # a blocchi, per non usare troppa memoria
        b = min(n, a + 2000)
        idx = np.arange(a, b)[:, None] * passo + np.arange(n_fft)[None, :]
        mag = np.abs(np.fft.rfft(x[idx] * finestra, axis=1)).astype(np.float32)
        out[:, a:b] = (filtri @ mag.T)
    return np.log(np.maximum(out, 1e-5))


_CENTS = 20.0 * np.arange(360) + 1997.3794084376191


def intonazione_rmvpe(percorso_modello, audio16, soglia=0.03):
    """(midi per frame di 10 ms, 0 dove non canta), come intonazione_fcpe."""
    s = _sessione(percorso_modello)
    mel = mel_rmvpe(audio16)
    n = mel.shape[1]

    def corri(m):
        k = m.shape[1]
        m = np.pad(m, ((0, 0), (0, 32 * ((k - 1) // 32 + 1) - k)))
        h = s.run([s.get_outputs()[0].name], {s.get_inputs()[0].name: m[None].astype(np.float32)})[0]
        return np.asarray(h, np.float32).reshape(-1, 360)[:k]
    # a pezzi di 32 secondi con 1 secondo in comune per parte: meno memoria (anche sulla scheda video)
    PEZZO, BORDO = 3200, 100
    if n <= PEZZO + 2 * BORDO:
        sal = corri(mel)
    else:
        sal = np.zeros((n, 360), np.float32)
        for a in range(0, n, PEZZO):
            b = min(n, a + PEZZO)
            a0, b0 = max(0, a - BORDO), min(n, b + BORDO)
            sal[a:b] = corri(mel[:, a0:b0])[a - a0:a - a0 + (b - a)]
    centro = np.argmax(sal, axis=1)
    salp = np.pad(sal, ((0, 0), (4, 4)))
    cents = np.pad(_CENTS, (4, 4))
    idx = centro[:, None] + np.arange(9)[None, :]
    w = np.take_along_axis(salp, idx, axis=1)
    c = (w * cents[idx]).sum(1) / np.maximum(w.sum(1), 1e-9)
    c[sal.max(1) <= soglia] = 0
    midi = np.zeros(n, np.float32)
    ok = c > 0
    f0 = 10.0 * 2.0 ** (c[ok] / 1200.0)
    midi[ok] = 69 + 12 * np.log2(f0 / 440.0)
    return midi


def unisci_intonazione(fcpe, rmvpe, raggio=50):
    """Mette insieme le due curve (midi ogni 10 ms). Ritorna (curva, sicuro, resoconto).
    - dove cantano tutte e due e sono d'accordo (entro 1 semitono): la media, e il frame è "sicuro";
    - dove sono lontane circa un'ottava (o due): vince quella più vicina alla melodia dei frame sicuri intorno;
    - negli altri casi resta FCPE (come prima). Dove canta solo uno dei due si tiene FCPE.
    Se i due non sono quasi mai d'accordo, RMVPE non è affidabile qui e si usa solo FCPE."""
    n = min(len(fcpe), len(rmvpe))
    f, r = fcpe[:n].astype(np.float32), rmvpe[:n].astype(np.float32)
    out = fcpe.astype(np.float32).copy()
    sicuro = np.zeros(len(fcpe), bool)
    entrambi = (f > 0) & (r > 0)
    if entrambi.sum() < 50:
        return out, sicuro, {'usato': False, 'motivo': 'troppo pochi frame cantati'}
    d = r - f
    accordo = entrambi & (np.abs(d) <= 1.0)
    quota = float(accordo.sum()) / float(entrambi.sum())
    if quota < 0.4:
        return out, sicuro, {'usato': False, 'motivo': 'i due modelli non sono d\'accordo (%d%%)' % round(100 * quota)}
    out[:n][accordo] = (f[accordo] + r[accordo]) / 2
    sicuro[:n] = accordo
    ottava = entrambi & ~accordo & (np.abs(np.abs(d) - 12) <= 1.0) | entrambi & ~accordo & (np.abs(np.abs(d) - 24) <= 1.0)
    # melodia di riferimento: media dei frame sicuri in una finestra di ±raggio frame (±0,5 s)
    somma = np.concatenate([[0], np.cumsum(np.where(accordo, out[:n], 0.0))])
    conta = np.concatenate([[0], np.cumsum(accordo.astype(np.int64))])
    corretti = 0
    for i in np.nonzero(ottava)[0]:
        a, b = max(0, i - raggio), min(n, i + raggio + 1)
        k = conta[b] - conta[a]
        if k < 5:
            continue
        rif = (somma[b] - somma[a]) / k
        if abs(r[i] - rif) + 0.5 < abs(f[i] - rif):
            out[i] = r[i]
            corretti += 1
    return out, sicuro, {'usato': True, 'accordo': round(100 * quota), 'ottave_corrette': int(corretti)}


def volume_10ms(audio16):
    n = max(1, len(audio16) // 160)
    x = audio16[:n * 160].reshape(n, 160)
    return np.sqrt(np.mean(x.astype(np.float32) ** 2, axis=1))


# ------------------------------------------------------------------ GAME
class Game:
    """Le note di una riga con GAME. cartella: i 5 file .onnx; lingue: tabella del suo config.json."""
    PASSI = 8          # passi del campionamento a diffusione (più passi = confini più precisi, più lento)
    SOGLIA = 0.2
    RAGGIO = 2
    SR = 44100

    def __init__(self, cartella, lingue=None, sessioni=None):
        self.s = sessioni or {n: _sessione(os.path.join(cartella, n + '.onnx')) for n in ('encoder', 'segmenter', 'estimator', 'dur2bd', 'bd2dur')}
        self.lingue = lingue or {}
        self.ingressi = {n: {i.name for i in s.get_inputs()} for n, s in self.s.items()}

    def _corri(self, nome, dati):
        s = self.s[nome]
        feed = {k: v for k, v in dati.items() if k in self.ingressi[nome]}
        uscite = [o.name for o in s.get_outputs()]
        return dict(zip(uscite, s.run(None, feed)))

    def note(self, audio44, inizi_sillabe, lingua=''):
        """audio44: mono 44,1 kHz della riga. inizi_sillabe: secondi dall'inizio del pezzo (confini noti).
        Ritorna [(inizio, fine, cantata, midi)] in secondi dall'inizio del pezzo."""
        durata = len(audio44) / self.SR
        if durata < 0.2:
            return []
        enc = self._corri('encoder', {'waveform': audio44.astype(np.float32)[None],
                                      'duration': np.array([durata], np.float32)})
        x_seg, x_est, maskT = enc['x_seg'], enc['x_est'], enc['maskT']
        punti = sorted(t for t in inizi_sillabe if 0.02 < t < durata - 0.02)
        confini_s = [0.0] + punti + [durata]
        durate = np.diff(np.array(confini_s, np.float32))
        noti = self._corri('dur2bd', {'durations': durate[None], 'known_durations': durate[None], 'maskT': maskT})
        noti = next(iter(noti.values()))
        bd = noti
        lingua_id = np.array([int(self.lingue.get(lingua, 0))], np.int64)
        if 'segmenter' in self.s:
            for i in range(self.PASSI):
                out = self._corri('segmenter', {
                    'x_seg': x_seg, 'language': lingua_id, 'known_boundaries': noti, 'prev_boundaries': bd,
                    't': np.array([i / self.PASSI], np.float32), 'maskT': maskT,
                    'threshold': np.array(self.SOGLIA, np.float32), 'radius': np.array(self.RAGGIO, np.int64)})
                bd = out.get('boundaries', next(iter(out.values())))
        d = self._corri('bd2dur', {'boundaries': bd, 'maskT': maskT})
        durations, maskN = d['durations'], d['maskN']
        e = self._corri('estimator', {'x_est': x_est, 'boundaries': bd, 'maskT': maskT, 'maskN': maskN,
                                      'threshold': np.array(self.SOGLIA, np.float32)})
        presenza, altezze = e['presence'][0], e['scores'][0]
        out, t = [], 0.0
        for k in range(durations.shape[1]):
            if not bool(maskN[0, k]):
                break
            du = float(durations[0, k])
            out.append((t, t + du, bool(presenza[k]), float(altezze[k])))
            t += du
        return out


def altezze_da_note(note, sillabe, minimo=0.06):
    """Per ogni sillaba (s, e): l'altezza della nota cantata che la copre di più, e un'eventuale seconda
    altezza se la sillaba è lunga e la voce cambia nota (vocalizzo). None dove non c'è una nota cantata."""
    out = []
    for s, e in sillabe:
        sopra = []
        for a, b, cantata, m in note:
            if not cantata:
                continue
            c = min(b, e) - max(a, s)
            if c >= minimo:
                sopra.append((c, a, b, m))
        if not sopra:
            out.append((None, None, None))
            continue
        migliore = max(sopra, key=lambda x: x[0])
        # vocalizzo: due note diverse di almeno un semitono, entrambe lunghe almeno 0,15 s dentro la sillaba
        lunghe = sorted([x for x in sopra if x[0] >= 0.15], key=lambda x: x[1])
        if e - s > 0.5 and len(lunghe) >= 2 and abs(lunghe[-1][3] - lunghe[0][3]) >= 1.0:
            out.append((lunghe[0][3], lunghe[-1][3], max(s + 0.1, lunghe[-1][1])))
            continue
        out.append((migliore[3], None, None))
    return out


def pezzo(audio, sr, s, e):
    a, b = max(0, int(s * sr)), min(len(audio), int(math.ceil(e * sr)))
    return audio[a:b].astype(np.float32)
