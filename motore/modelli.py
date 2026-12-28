"""StarVoice - i modelli di intelligenza artificiale del motore (scaricati una volta, poi controllati).

- aligner di Tune Studio: mette ogni sillaba al momento giusto (CC BY-NC 4.0, uso non commerciale)
  https://huggingface.co/tuneperfect/tunestudio-aligner
- FCPE: l'intonazione della voce cantata (MIT)  https://huggingface.co/tuneperfect/fcpe-onnx
- GAME di openvpi: trasforma la voce in note (CC BY-NC-SA 4.0, uso non commerciale)  https://github.com/openvpi/GAME
- Mel-Band RoFormer: separazione della voce più pulita, facoltativa (MIT)  https://huggingface.co/audiojs/mel-roformer

Ogni file viene controllato (dimensione e, dove la conosciamo, impronta SHA-256): se non è quello giusto non si usa.
Uso dall'installazione:  python modelli.py --cartella <cartella dei modelli> [--roformer]
Scritto da zero per StarVoice.
"""
import argparse
import hashlib
import json
import os
import shutil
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
ROFORMER = {'repo': 'audiojs/mel-roformer', 'rev': 'main', 'file': 'mel-roformer.fp16.onnx', 'bytes': 464050097}
GAME_ZIP = {'url': 'https://github.com/openvpi/GAME/releases/download/v1.0.3/GAME-1.0.3-large-onnx.zip',
            'bytes': 361619205, 'sha256': '8a5480539fe7d995800dc0efe149b83a1cd4f4e4a36aa2a1f7665f1765dcac08',
            'cartella': 'GAME-1.0.3-large-onnx'}
GAME_FILE = {'encoder.onnx': 80398908, 'segmenter.onnx': 159935922, 'estimator.onnx': 153459702,
             'dur2bd.onnx': 2632, 'bd2dur.onnx': 4569}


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
    from huggingface_hub import hf_hub_download
    dest = _cartella_hf(base, m)
    os.makedirs(dest, exist_ok=True)
    if avanza:
        avanza('Scarico ' + m['file'] + (' (%d MB)' % (m['bytes'] // 1048576) if 'bytes' in m else ''))
    p = hf_hub_download(m['repo'], m['file'], revision=m['rev'], local_dir=dest)
    if 'bytes' in m and os.path.getsize(p) != m['bytes']:
        os.remove(p)
        raise RuntimeError('Il file ' + m['file'] + ' scaricato non è quello giusto (dimensione diversa).')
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
    zipp = os.path.join(base, 'game.zip.parziale')
    if avanza:
        avanza('Scarico GAME (%d MB)' % (GAME_ZIP['bytes'] // 1048576))
    with urllib.request.urlopen(GAME_ZIP['url'], timeout=60) as r, open(zipp, 'wb') as f:
        fatti, ultimo = 0, -1
        while True:
            blocco = r.read(1 << 20)
            if not blocco:
                break
            f.write(blocco)
            fatti += len(blocco)
            pct = int(100 * fatti / GAME_ZIP['bytes'])
            if avanza and pct // 10 != ultimo:
                ultimo = pct // 10
                avanza('GAME: %d%%' % pct)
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
            'fcpe': bool(percorso_hf(base, FCPE)), 'game': game_pronto(base),
            'roformer': bool(percorso_hf(base, ROFORMER))}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--cartella', required=True)
    ap.add_argument('--roformer', action='store_true', help='scarica anche il modello della separazione migliore')
    a = ap.parse_args()
    os.makedirs(a.cartella, exist_ok=True)
    scrivi = lambda t: print(t, flush=True)
    scarica_hf(a.cartella, FCPE, scrivi)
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
