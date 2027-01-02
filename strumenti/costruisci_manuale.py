"""Unisce strumenti/manuale/*.py in ui/js/manuale-testi.js (la Guida completa di StarVoice).
Controlla che tutte le lingue abbiano gli stessi capitoli, le stesse sezioni e lo stesso numero di paragrafi."""
import json, os, re, runpy, sys

QUI = os.path.dirname(os.path.abspath(__file__))
LINGUE = ['it', 'en', 'fr', 'es', 'de', 'eo']
dati = {l: runpy.run_path(os.path.join(QUI, 'manuale', l + '.py'))['CAPITOLI'] for l in LINGUE}

errori = []
base = dati['it']
for l in LINGUE[1:]:
    d = dati[l]
    if [c[0] for c in d] != [c[0] for c in base]:
        errori.append(f'{l}: capitoli diversi')
        continue
    for ci, (cb, cl) in enumerate(zip(base, d)):
        if cb[1] != cl[1]:
            errori.append(f'{l}/{cb[0]}: icona diversa')
        if len(cb[3]) != len(cl[3]):
            errori.append(f'{l}/{cb[0]}: {len(cl[3])} sezioni invece di {len(cb[3])}')
            continue
        for si, (sb, sl) in enumerate(zip(cb[3], cl[3])):
            if len(sb[1]) != len(sl[1]):
                errori.append(f'{l}/{cb[0]}/{si + 1}: {len(sl[1])} paragrafi invece di {len(sb[1])}')
                continue
            for pb, pl in zip(sb[1], sl[1]):
                if pb.startswith('- ') != pl.startswith('- '):
                    errori.append(f'{l}/{cb[0]}/{si + 1}: elenco diverso in «{pl[:40]}»')
                if pl.count('**') % 2:
                    errori.append(f'{l}/{cb[0]}/{si + 1}: grassetto non chiuso in «{pl[:40]}»')
                if len(re.findall(r'\[[^\]]+\]', pb)) != len(re.findall(r'\[[^\]]+\]', pl)):
                    errori.append(f'{l}/{cb[0]}/{si + 1}: tasti diversi in «{pl[:50]}»')
if errori:
    print('\n'.join(errori))
    sys.exit(1)

uscita = {l: [{'id': c[0], 'ico': c[1], 't': c[2], 's': [{'h': s[0], 'p': s[1]} for s in c[3]]} for c in dati[l]] for l in LINGUE}
out = os.path.join(QUI, '..', 'ui', 'js', 'manuale-testi.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('// Generato da strumenti/costruisci_manuale.py (testi in strumenti/manuale): non modificare a mano.\n')
    f.write('window.SV_MANUALE = ' + json.dumps(uscita, ensure_ascii=False, separators=(',', ':')) + ';\n')
n = sum(len(s[1]) for c in base for s in c[3])
print(f'capitoli: {len(base)}, paragrafi per lingua: {n} ->', os.path.normpath(out))
