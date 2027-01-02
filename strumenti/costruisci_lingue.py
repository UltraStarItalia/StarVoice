"""Unisce strumenti/traduzioni*.tsv in ui/js/lingue.js (dizionario per StarVoice).
traduzioniNN.tsv: it, en, fr, es, de e, facoltativa, una sesta colonna eo (esperanto).
esperanto.tsv: it, eo (la traduzione in esperanto di tutte le frasi fatte prima del 2/1/2027)."""
import glob, json, os

QUI = os.path.dirname(os.path.abspath(__file__))
LINGUE = ['en', 'fr', 'es', 'de', 'eo']
diz = {l: {} for l in LINGUE}
tutte = set()
for nome in sorted(glob.glob(os.path.join(QUI, 'traduzioni*.tsv'))):
    for n, riga in enumerate(open(nome, encoding='utf-8'), 1):
        p = riga.rstrip('\n').split('\t')
        if len(p) not in (5, 6) or p[0] == 'it':
            continue
        tutte.add(p[0].strip())
        for i, l in enumerate(LINGUE):
            if i + 1 < len(p) and p[i + 1].strip():
                diz[l][p[0].strip()] = p[i + 1].strip()
eo = os.path.join(QUI, 'esperanto.tsv')
if os.path.exists(eo):
    for riga in open(eo, encoding='utf-8'):
        p = riga.rstrip('\n').split('\t')
        if len(p) == 2 and p[0] != 'it' and p[1].strip():
            diz['eo'].setdefault(p[0].strip(), p[1].strip())

out = os.path.join(QUI, '..', 'ui', 'js', 'lingue.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('// Generato da strumenti/costruisci_lingue.py: non modificare a mano.\n')
    f.write('window.SV_DIZ = ' + json.dumps(diz, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('frasi:', {l: len(d) for l, d in diz.items()}, '->', os.path.normpath(out))
manca = sorted(k for k in tutte if k not in diz['eo'])
if manca:
    print('ATTENZIONE: %d frasi senza esperanto, per esempio: %s' % (len(manca), manca[:5]))
