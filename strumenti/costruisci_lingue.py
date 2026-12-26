"""Unisce strumenti/traduzioni*.tsv in ui/js/lingue.js (dizionario per StarVoice)."""
import glob, json, os

QUI = os.path.dirname(os.path.abspath(__file__))
LINGUE = ['en', 'fr', 'es', 'de']
diz = {l: {} for l in LINGUE}
for nome in sorted(glob.glob(os.path.join(QUI, 'traduzioni*.tsv'))):
    for n, riga in enumerate(open(nome, encoding='utf-8'), 1):
        p = riga.rstrip('\n').split('\t')
        if len(p) != 5 or p[0] == 'it':
            continue
        for i, l in enumerate(LINGUE):
            if p[i + 1].strip():
                diz[l][p[0].strip()] = p[i + 1].strip()

out = os.path.join(QUI, '..', 'ui', 'js', 'lingue.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('// Generato da strumenti/costruisci_lingue.py: non modificare a mano.\n')
    f.write('window.SV_DIZ = ' + json.dumps(diz, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('frasi:', {l: len(d) for l, d in diz.items()}, '->', os.path.normpath(out))
