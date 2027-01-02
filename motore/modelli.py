"""StarVoice - i modelli di intelligenza artificiale del motore (scaricati una volta, poi controllati).

- aligner di Tune Studio: mette ogni sillaba al momento giusto (CC BY-NC 4.0, uso non commerciale)
  https://huggingface.co/tuneperfect/tunestudio-aligner
- FCPE: l'intonazione della voce cantata (MIT)  https://huggingface.co/tuneperfect/fcpe-onnx
- GAME di openvpi: trasforma la voce in note (CC BY-NC-SA 4.0, uso non commerciale)  https://github.com/openvpi/GAME
- Mel-Band RoFormer: separazione della voce più pulita, facoltativa (MIT)  https://huggingface.co/audiojs/mel-roformer

Tutti i file si scaricano con scarica_url: prima con Python e, se Windows o l'antivirus bloccano Python
(errore 10013), con curl, che è già dentro Windows 10 e 11 (e su Mac e Linux).

Ogni file viene controllato (dimensione e, dove la conosciamo, impronta SHA-256): se non è quello giusto non si usa.
Uso dall'installazione:  python modelli.py --cartella <cartella dei modelli> [--roformer]
Scritto da zero per StarVoice.
"""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile

ALIGNER = {'repo': 'tuneperfect/tunestudio-aligner', 'rev': '4c6edce202fae335e6239c09ea17ecddcf29b42e',
           'file': 'aligner.onnx', 'bytes': 1262284621,
           'sha256': '597a1d775df8f7fe3c94310568751ef9253645b4d8cdf21bb7a3da1ab80225a1'}
ALIGNER_VOCAB = {'repo': ALIGNER['repo'], 'rev': ALIGNER['rev'], 'file': 'vocab.json'}
FCPE = {'repo': 'tuneperfect/fcpe-onnx', 'rev': 'f99224c40e48c8c84fa9935ff2cc6c3e92ec6ccf',
        'file': 'fcpe.onnx', 'bytes': 47805126,
        'sha256': '09c5717de92ddd5e4efc5177104f973d205102b2b5596ba91eeb19711cb90d12'}
# RMVPE: intonazione della voce cantata, la versione ONNX del progetto RVC (MIT). Serve a controllare FCPE:
# dove i due non sono d'accordo di un'ottava, vince quello che segue la melodia intorno.
RMVPE = {'repo': 'lj1995/VoiceConversionWebUI', 'rev': 'main', 'file': 'rmvpe.onnx'}
ROFORMER = {'repo': 'audiojs/mel-roformer', 'rev': 'main', 'file': 'mel-roformer.fp16.onnx', 'bytes': 464050097}
GAME_ZIP = {'url': 'https://github.com/openvpi/GAME/releases/download/v1.0.3/GAME-1.0.3-large-onnx.zip',
            'bytes': 361619205, 'sha256': '8a5480539fe7d995800dc0efe149b83a1cd4f4e4a36aa2a1f7665f1765dcac08',
            'cartella': 'GAME-1.0.3-large-onnx'}
GAME_FILE = {'encoder.onnx': 80398908, 'segmenter.onnx': 159935922, 'estimator.onnx': 153459702,
             'dur2bd.onnx': 2632, 'bd2dur.onnx': 4569}


# Demucs (separazione della voce): il modello htdemucs, dove lo cerca torch (TORCH_HOME/hub/checkpoints)
DEMUCS = {'url': 'https://dl.fbaipublicfiles.com/demucs/hybrid_transformer/955717e8-8726e21a.th',
          'file': '955717e8-8726e21a.th', 'sha256_inizio': '8726e21a'}
# Whisper (parole): i file che servono a faster-whisper
WHISPER_FILE = ('config.json', 'preprocessor_config.json', 'model.bin', 'tokenizer.json', 'vocabulary.')
AGENTE = 'StarVoice (https://github.com/UltraStarItalia/StarVoice)'


def _curl():
    """curl del sistema (in Windows c'è dalla versione 1803 di Windows 10)."""
    if os.name == 'nt':
        p = os.path.join(os.environ.get('SystemRoot', r'C:\Windows'), 'System32', 'curl.exe')
        if os.path.isfile(p):
            return p
    return shutil.which('curl')


def _con_python(url, dest, totale, avanza, nome):
    req = urllib.request.Request(url, headers={'User-Agent': AGENTE})
    with urllib.request.urlopen(req, timeout=60) as r, open(dest, 'wb') as f:
        totale = totale or int(r.headers.get('Content-Length') or 0)
        annuncia(nome, totale)
        fatti, ultimo = 0, -1
        while True:
            blocco = r.read(1 << 20)
            if not blocco:
                break
            f.write(blocco)
            fatti += len(blocco)
            if avanza and totale:
                pct = int(100 * fatti / totale)
                if pct // 10 != ultimo:
                    ultimo = pct // 10
                    avanza('%s: %d%%' % (nome, pct))


ANNUNCIATI = set()


def annuncia(nome, totale):
    """Riga come quelle di uv ("Downloading torch (2.4GiB)"): StarVoice la usa per la percentuale e il tempo che manca."""
    if totale and nome not in ANNUNCIATI:
        ANNUNCIATI.add(nome)
        print('Downloading %s (%.1fMiB)' % (nome, totale / 1048576), flush=True)


def _con_curl(url, dest, avanza, nome):
    c = _curl()
    if not c:
        raise RuntimeError('curl non trovato')
    if avanza:
        avanza(nome + ': scarico con curl…')
    # -C - riprende un file a metà; --retry riprova da solo se la connessione cade
    r = subprocess.run([c, '-L', '--fail', '--silent', '--show-error', '--retry', '3', '-C', '-', '-A', AGENTE,
                        '-o', dest, url], capture_output=True, text=True,
                       creationflags=0x08000000 if os.name == 'nt' else 0)
    if r.returncode != 0:
        raise RuntimeError((r.stderr or '').strip() or 'curl ha dato errore %d' % r.returncode)


def scarica_url(url, dest, totale=None, avanza=None, nome=None):
    """Scarica url in dest (prima in dest.parziale, poi lo rinomina). Ritorna dest."""
    nome = nome or os.path.basename(dest)
    os.makedirs(os.path.dirname(dest) or '.', exist_ok=True)
    tmp = dest + '.parziale'
    if totale:
        annuncia(nome, totale - (os.path.getsize(tmp) if os.path.exists(tmp) else 0))
    try:
        if os.path.exists(tmp) and _curl():
            raise OSError('file a metà: lo riprendo con curl')
        _con_python(url, tmp, totale, avanza, nome)
    except Exception as e1:
        try:
            _con_curl(url, tmp, avanza, nome)
        except Exception as e2:
            raise RuntimeError('Non riesco a scaricare %s.\nCon Python: %s\nCon curl: %s\n'
                               'Se hai un antivirus o un firewall, controlla che non blocchi StarVoice.' % (nome, e1, e2))
    if totale and os.path.getsize(tmp) != totale:
        os.remove(tmp)
        raise RuntimeError('Il file ' + nome + ' scaricato non è completo. Riprova.')
    os.replace(tmp, dest)
    return dest


def _leggi_json(url):
    p = os.path.join(os.environ.get('TEMP') or os.environ.get('TMPDIR') or '/tmp', 'sv-%d.json' % os.getpid())
    try:
        scarica_url(url, p, nome='elenco dei file')
        with open(p, encoding='utf-8') as f:
            return json.load(f)
    finally:
        try:
            os.remove(p)
        except OSError:
            pass


def demucs_pronto(torch_home):
    return os.path.isfile(os.path.join(torch_home, 'hub', 'checkpoints', DEMUCS['file']))


def scarica_demucs(torch_home, avanza=None):
    dest = os.path.join(torch_home, 'hub', 'checkpoints', DEMUCS['file'])
    if os.path.isfile(dest):
        return dest
    if avanza:
        avanza('Scarico il modello della voce (Demucs, circa 80 MB)')
    scarica_url(DEMUCS['url'], dest, avanza=avanza, nome='Demucs')
    if not impronta(dest).startswith(DEMUCS['sha256_inizio']):
        os.remove(dest)
        raise RuntimeError('Il modello Demucs scaricato non è quello giusto.')
    return dest


# nomi dei modelli di faster-whisper 1.1.1 → repository su Hugging Face (come faster_whisper.utils._MODELS)
REPO_WHISPER = {
    'tiny.en': 'Systran/faster-whisper-tiny.en', 'tiny': 'Systran/faster-whisper-tiny',
    'base.en': 'Systran/faster-whisper-base.en', 'base': 'Systran/faster-whisper-base',
    'small.en': 'Systran/faster-whisper-small.en', 'small': 'Systran/faster-whisper-small',
    'medium.en': 'Systran/faster-whisper-medium.en', 'medium': 'Systran/faster-whisper-medium',
    'large-v1': 'Systran/faster-whisper-large-v1', 'large-v2': 'Systran/faster-whisper-large-v2',
    'large-v3': 'Systran/faster-whisper-large-v3', 'large': 'Systran/faster-whisper-large-v3',
    'distil-large-v2': 'Systran/faster-distil-whisper-large-v2',
    'distil-medium.en': 'Systran/faster-distil-whisper-medium.en',
    'distil-small.en': 'Systran/faster-distil-whisper-small.en',
    'distil-large-v3': 'Systran/faster-distil-whisper-large-v3',
    'large-v3-turbo': 'mobiuslabsgmbh/faster-whisper-large-v3-turbo',
    'turbo': 'mobiuslabsgmbh/faster-whisper-large-v3-turbo',
}


def repo_whisper(nome):
    if '/' in nome:
        return nome
    if nome in REPO_WHISPER:
        return REPO_WHISPER[nome]
    try:
        from faster_whisper.utils import _MODELS
        if nome in _MODELS:
            return _MODELS[nome]
    except Exception:
        pass
    raise RuntimeError('Non conosco il modello di Whisper «' + nome + '».')


def cartella_whisper(base, nome):
    return os.path.join(base, 'whisper', repo_whisper(nome).replace('/', '__'))


def whisper_pronto(base, nome):
    c = cartella_whisper(base, nome)
    return os.path.isfile(os.path.join(c, 'model.bin')) and os.path.isfile(os.path.join(c, 'pronto.txt'))


def scarica_whisper(base, nome, avanza=None):
    """Scarica un modello di faster-whisper in una cartella normale e ritorna la cartella."""
    c = cartella_whisper(base, nome)
    if whisper_pronto(base, nome):
        return c
    repo = repo_whisper(nome)
    elenco = _leggi_json('https://huggingface.co/api/models/%s/tree/main' % repo)
    voci = [v for v in elenco if v.get('type') == 'file' and
            any(v['path'] == n or (n.endswith('.') and v['path'].startswith(n)) for n in WHISPER_FILE)]
    if not any(v['path'] == 'model.bin' for v in voci):
        raise RuntimeError('Il modello ' + nome + ' non si trova su Hugging Face.')
    for v in voci:
        dest = os.path.join(c, v['path'])
        if os.path.isfile(dest) and os.path.getsize(dest) == v.get('size'):
            continue
        if avanza and v.get('size', 0) > 10 << 20:
            avanza('Scarico il modello delle parole (%d MB)' % (v['size'] // 1048576))
        scarica_url('https://huggingface.co/%s/resolve/main/%s' % (repo, v['path']), dest,
                    totale=v.get('size'), avanza=avanza, nome=v['path'])
        oid = (v.get('lfs') or {}).get('oid')
        if oid and impronta(dest) != oid:
            os.remove(dest)
            raise RuntimeError('Il file ' + v['path'] + ' del modello delle parole non è quello giusto.')
    with open(os.path.join(c, 'pronto.txt'), 'w') as f:
        f.write(repo)
    return c


def impronta(percorso):
    h = hashlib.sha256()
    with open(percorso, 'rb') as f:
        for blocco in iter(lambda: f.read(1 << 22), b''):
            h.update(blocco)
    return h.hexdigest()


def _cartella_hf(base, m):
    return os.path.join(base, m['repo'].replace('/', '__'))


def percorso_hf(base, m):
    """Il file del modello se c'è già ed è quello giusto (solo la dimensione: veloce), altrimenti None."""
    p = os.path.join(_cartella_hf(base, m), m['file'])
    if os.path.isfile(p) and ('bytes' not in m or os.path.getsize(p) == m['bytes']):
        return p
    return None


def scarica_hf(base, m, avanza=None):
    """Scarica un file da Hugging Face nella cartella dei modelli e lo controlla. Ritorna il percorso."""
    p = percorso_hf(base, m)
    if p:
        return p
    p = os.path.join(_cartella_hf(base, m), m['file'])
    if avanza:
        avanza('Scarico ' + m['file'] + (' (%d MB)' % (m['bytes'] // 1048576) if 'bytes' in m else ''))
    scarica_url('https://huggingface.co/%s/resolve/%s/%s' % (m['repo'], m['rev'], m['file']), p,
                totale=m.get('bytes'), avanza=avanza, nome=m['file'])
    if 'sha256' in m and impronta(p) != m['sha256']:
        os.remove(p)
        raise RuntimeError('Il file ' + m['file'] + ' scaricato non è quello giusto (impronta diversa).')
    return p


def cartella_game(base):
    return os.path.join(base, 'game-1.0.3')


def game_pronto(base):
    c = cartella_game(base)
    return all(os.path.isfile(os.path.join(c, n)) and os.path.getsize(os.path.join(c, n)) == b for n, b in GAME_FILE.items())


def scarica_game(base, avanza=None):
    if game_pronto(base):
        return cartella_game(base)
    c = cartella_game(base)
    os.makedirs(c, exist_ok=True)
    zipp = os.path.join(base, 'game.zip')
    if avanza:
        avanza('Scarico GAME (%d MB)' % (GAME_ZIP['bytes'] // 1048576))
    scarica_url(GAME_ZIP['url'], zipp, totale=GAME_ZIP['bytes'], avanza=avanza, nome='GAME')
    if os.path.getsize(zipp) != GAME_ZIP['bytes'] or impronta(zipp) != GAME_ZIP['sha256']:
        os.remove(zipp)
        raise RuntimeError('Il pacchetto GAME scaricato non è quello giusto.')
    with zipfile.ZipFile(zipp) as z:
        nomi = set(z.namelist())
        for nome in list(GAME_FILE) + ['config.json']:
            dentro = GAME_ZIP['cartella'] + '/' + nome
            if dentro not in nomi:
                if nome == 'config.json':
                    continue
                raise RuntimeError('Nel pacchetto GAME manca ' + nome)
            with z.open(dentro) as src, open(os.path.join(c, nome), 'wb') as dst:
                shutil.copyfileobj(src, dst)
    os.remove(zipp)
    if not game_pronto(base):
        raise RuntimeError('I file di GAME non sono completi.')
    return c


def lingue_game(base):
    """La tabella delle lingue di GAME (dal suo config.json): {'en': 1, ...}. 0 = tutte."""
    try:
        with open(os.path.join(cartella_game(base), 'config.json'), encoding='utf-8') as f:
            return json.load(f).get('languages') or {}
    except Exception:
        return {'en': 1}


def stato(base):
    return {'aligner': bool(percorso_hf(base, ALIGNER)) and bool(percorso_hf(base, ALIGNER_VOCAB)),
            'fcpe': bool(percorso_hf(base, FCPE)), 'rmvpe': bool(percorso_hf(base, RMVPE)), 'game': game_pronto(base),
            'roformer': bool(percorso_hf(base, ROFORMER))}


# ------------------------------------------------------------------ scheda video o processore
# GPU: True se la scheda video NVIDIA si può usare; SCHEDA: il suo nome; SEGNALA(fase, dove, nota) lo dice a crea.py
GPU = False
SCHEDA = ''
SEGNALA = None


def segnala(fase, dove, nota=''):
    if SEGNALA:
        try:
            SEGNALA(fase, dove, nota)
        except Exception:
            pass


def prepara_gpu():
    """Controlla la scheda video NVIDIA (con PyTorch) e rende disponibili le sue librerie CUDA anche a
    onnxruntime e a Whisper. Ritorna (va, nome della scheda o motivo)."""
    global GPU, SCHEDA
    try:
        import torch
    except Exception as e:
        GPU = False
        return False, 'PyTorch non si carica (' + str(e)[:100] + ')'
    # in Windows le librerie CUDA (cuBLAS, cuDNN) arrivano con PyTorch: le faccio trovare anche agli altri
    lib = os.path.join(os.path.dirname(torch.__file__), 'lib')
    if os.name == 'nt' and os.path.isdir(lib):
        try:
            os.add_dll_directory(lib)
        except Exception:
            pass
        os.environ['PATH'] = lib + os.pathsep + os.environ.get('PATH', '')
    try:
        if not torch.cuda.is_available():
            GPU = False
            return False, 'la scheda video NVIDIA non si trova (driver da aggiornare?)'
        SCHEDA = torch.cuda.get_device_name(0)
        GPU = True
        return True, SCHEDA
    except Exception as e:
        GPU = False
        return False, str(e)[:120]


class SessioneOnnx:
    """Una sessione di onnxruntime sulla scheda video se si può, se no sul processore.
    Se la scheda video si ferma a metà (memoria piena), rifà il pezzo con il processore:
    il risultato è lo stesso, cambia solo la velocità."""

    def __init__(self, percorso, fase):
        import onnxruntime as ort
        self.percorso, self.fase, self.ort = percorso, fase, ort
        self.dove = 'cpu'
        self.s = None
        if GPU and 'CUDAExecutionProvider' in ort.get_available_providers():
            try:
                self.s = ort.InferenceSession(percorso, self._opz(), providers=[
                    ('CUDAExecutionProvider', {'device_id': 0, 'arena_extend_strategy': 'kSameAsRequested'}),
                    'CPUExecutionProvider'])
                if self.s.get_providers()[0] == 'CUDAExecutionProvider':
                    self.dove = 'gpu'
            except Exception as e:
                self.s = None
                print('Avviso: onnxruntime con la scheda video non parte: ' + str(e)[:200], file=sys.stderr, flush=True)
        if self.s is None or self.dove == 'cpu':
            self.s = ort.InferenceSession(percorso, self._opz(), providers=['CPUExecutionProvider'])
        segnala(fase, self.dove, '' if self.dove == 'gpu' or not GPU else 'questo passo non parte sulla scheda video')

    def _opz(self):
        o = self.ort.SessionOptions()
        o.log_severity_level = 3
        return o

    def get_inputs(self):
        return self.s.get_inputs()

    def get_outputs(self):
        return self.s.get_outputs()

    def run(self, uscite, ingressi):
        try:
            return self.s.run(uscite, ingressi)
        except Exception as e:
            if self.dove != 'gpu':
                raise
            print('Avviso: la scheda video si è fermata, continuo con il processore: ' + str(e)[:200], file=sys.stderr, flush=True)
            self.s = self.ort.InferenceSession(self.percorso, self._opz(), providers=['CPUExecutionProvider'])
            self.dove = 'cpu'
            segnala(self.fase, 'cpu', 'la scheda video si è fermata (memoria piena?)')
            return self.s.run(uscite, ingressi)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cartella', required=True)
    ap.add_argument('--roformer', action='store_true', help='scarica anche il modello della separazione migliore')
    ap.add_argument('--torch', default='', help='TORCH_HOME: scarica anche il modello di Demucs')
    ap.add_argument('--whisper', default='', help='nome del modello di Whisper da scaricare')
    a = ap.parse_args()
    os.makedirs(a.cartella, exist_ok=True)
    scrivi = lambda t: print(t, flush=True)
    if a.torch:
        scarica_demucs(a.torch, scrivi)
        scrivi('Modello della voce pronto')
    if a.whisper:
        try:  # già scaricato con le versioni precedenti?
            from faster_whisper.utils import download_model
            download_model(a.whisper, cache_dir=os.environ.get('HF_HOME') or None, local_files_only=True)
        except Exception:
            scarica_whisper(a.cartella, a.whisper, scrivi)
        scrivi('Modello delle parole pronto')
    scarica_hf(a.cartella, FCPE, scrivi)
    try:  # il secondo modello dell'intonazione è un aiuto: se non si scarica, si va avanti con FCPE
        scarica_hf(a.cartella, RMVPE, scrivi)
    except Exception as e:
        print('Avviso: RMVPE non scaricato: ' + str(e)[:200], file=sys.stderr, flush=True)
    scrivi('Modello dell\'intonazione pronto')
    scarica_game(a.cartella, scrivi)
    scrivi('Modello delle note pronto')
    scarica_hf(a.cartella, ALIGNER_VOCAB, scrivi)
    scarica_hf(a.cartella, ALIGNER, scrivi)
    scrivi('Modello delle sillabe pronto')
    if a.roformer:
        scarica_hf(a.cartella, ROFORMER, scrivi)
        scrivi('Modello della separazione migliore pronto')


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('Errore: ' + str(e), file=sys.stderr, flush=True)
        sys.exit(1)
