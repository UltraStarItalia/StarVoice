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
        import onnxruntime as ort
        opz = ort.SessionOptions()
        opz.log_severity_level = 3
        _sessioni[percorso] = ort.InferenceSession(percorso, opz, providers=['CPUExecutionProvider'])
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
