"""StarVoice - separazione della voce più pulita con Mel-Band RoFormer (facoltativa).

Modello di Kimberley Jensen (MIT), versione ONNX di audiojs (https://huggingface.co/audiojs/mel-roformer):
prende lo spettrogramma stereo di 8 secondi (STFT 2048, passo 441, 44,1 kHz) e restituisce quello della voce.
La base è la canzone meno la voce. Più lento di Demucs (2-3 volte la durata della canzone), ma molto più pulito
quando le voci si sovrappongono o ci sono cori.
Codice scritto da zero per StarVoice (STFT e unione dei pezzi in numpy).
"""
import numpy as np

SR = 44100
N_FFT = 2048
PASSO = 441
PEZZO = 8 * SR               # 352.800 campioni = 801 frame
AVANZA = 4 * SR              # un pezzo nuovo ogni 4 secondi
SFUMA = int(0.8 * SR)        # dissolvenza tra i pezzi


def _finestra():
    return np.hanning(N_FFT + 1)[:-1].astype(np.float32)   # Hann periodica


def stft(x):
    """x: (canali, campioni) -> (canali, 1025, frame) complesso. Centrata, bordi riflessi."""
    w = _finestra()
    pad = np.pad(x, ((0, 0), (N_FFT // 2, N_FFT // 2)), mode='reflect')
    n = 1 + (pad.shape[1] - N_FFT) // PASSO
    idx = np.arange(N_FFT)[None, :] + PASSO * np.arange(n)[:, None]
    fr = pad[:, idx] * w                                   # (canali, frame, N_FFT)
    return np.fft.rfft(fr, axis=2).transpose(0, 2, 1)


def istft(S, lunghezza):
    """Inverso di stft (somma pesata delle finestre)."""
    w = _finestra()
    fr = np.fft.irfft(S.transpose(0, 2, 1), n=N_FFT, axis=2) * w   # (canali, frame, N_FFT)
    n = fr.shape[1]
    tot = N_FFT + PASSO * (n - 1)
    out = np.zeros((S.shape[0], tot), np.float64)
    peso = np.zeros(tot, np.float64)
    for k in range(n):
        out[:, k * PASSO:k * PASSO + N_FFT] += fr[:, k]
        peso[k * PASSO:k * PASSO + N_FFT] += w ** 2
    out /= np.maximum(peso, 1e-8)
    return out[:, N_FFT // 2:N_FFT // 2 + lunghezza].astype(np.float32)


def _voce_di_un_pezzo(sessione, x, nome_in, nome_out):
    S = stft(x)                                            # (2, 1025, 801)
    spec = np.stack([S[0].real, S[0].imag, S[1].real, S[1].imag])[None].astype(np.float32)
    v = sessione.run([nome_out], {nome_in: spec})[0][0]
    V = np.stack([v[0] + 1j * v[1], v[2] + 1j * v[3]])
    return istft(V, x.shape[1])


def separa(percorso_modello, stereo, avanza=None, sessione=None):
    """stereo: (2, campioni) a 44,1 kHz. Ritorna (voce, base) con la stessa forma."""
    if sessione is None:
        import onnxruntime as ort
        opz = ort.SessionOptions()
        opz.log_severity_level = 3
        sessione = ort.InferenceSession(percorso_modello, opz, providers=['CPUExecutionProvider'])
    nome_in = sessione.get_inputs()[0].name
    uscite = [o.name for o in sessione.get_outputs()]
    nome_out = 'stems_spec' if 'stems_spec' in uscite else uscite[0]
    stereo = stereo.astype(np.float32)
    n = stereo.shape[1]
    # bordi riflessi, così il primo e l'ultimo pezzo hanno la dissolvenza piena
    bordo = PEZZO - AVANZA
    x = np.pad(stereo, ((0, 0), (bordo, bordo + PEZZO)), mode='reflect' if n > bordo + PEZZO else 'constant')
    somma = np.zeros_like(x)
    pesi = np.zeros(x.shape[1], np.float32)
    rampa = np.ones(PEZZO, np.float32)
    rampa[:SFUMA] = np.linspace(0, 1, SFUMA, dtype=np.float32)
    rampa[-SFUMA:] = np.linspace(1, 0, SFUMA, dtype=np.float32)
    rampa = np.maximum(rampa, 1e-3)
    inizi = list(range(0, bordo + n + 1, AVANZA))
    for k, a in enumerate(inizi):
        pezzo = x[:, a:a + PEZZO]
        if pezzo.shape[1] < PEZZO:
            pezzo = np.pad(pezzo, ((0, 0), (0, PEZZO - pezzo.shape[1])))
        v = _voce_di_un_pezzo(sessione, pezzo, nome_in, nome_out)
        fine = min(a + PEZZO, x.shape[1])
        somma[:, a:fine] += (v * rampa)[:, :fine - a]
        pesi[a:fine] += rampa[:fine - a]
        if avanza:
            avanza(100.0 * (k + 1) / len(inizi))
    voce = (somma / np.maximum(pesi, 1e-6))[:, bordo:bordo + n]
    return voce, stereo - voce
