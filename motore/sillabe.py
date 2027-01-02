"""StarVoice - divisione delle parole in sillabe, come si cantano.

pyphen (i dizionari di sillabazione di LibreOffice) per tutte le lingue che conosce.
Per l'inglese, dove la sillabazione scritta e quella cantata sono diverse, ci sono regole in più:
- la "e" muta in fondo non fa sillaba ("time", "love");
- "-es" e "-ed" in fondo fanno sillaba solo dopo certi suoni ("wish-es", "want-ed", ma "loves", "played");
- le parole corte che pyphen non divide ("baby", "only", "over") si dividono sui gruppi di vocali.
Scritto da zero per StarVoice.
"""
import re

LINGUE_SILLABE = {'it': 'it_IT', 'en': 'en_US', 'es': 'es', 'fr': 'fr', 'de': 'de_DE', 'pt': 'pt_PT', 'nl': 'nl_NL',
                  'pl': 'pl_PL', 'ro': 'ro_RO', 'sv': 'sv', 'hu': 'hu_HU', 'cs': 'cs_CZ', 'da': 'da_DK', 'ru': 'ru_RU', 'hr': 'hr_HR',
                  'no': 'nb_NO', 'uk': 'uk_UA', 'el': 'el_GR', 'sk': 'sk_SK', 'ca': 'ca', 'eo': 'eo'}
# finlandese e turco non hanno un dizionario: si dividono sui gruppi di vocali (VOCALI le comprende)

VOCALI = 'aeiouyàèéìíòóùúäöüâêîôûæœåøıãõ' + 'аеёиоуыэюяіїє' + 'αεηιουωάέήίόύώϊϋΐΰ'
_cache = {}


def sillabatore(lingua):
    if lingua not in _cache:
        try:
            import pyphen
            _cache[lingua] = pyphen.Pyphen(lang=LINGUE_SILLABE.get(lingua, 'en_US'))
        except Exception:
            _cache[lingua] = None
    return _cache[lingua]


# ------------------------------------------------------------------ inglese cantato
_DIGRAMMI = ('th', 'sh', 'ch', 'ph', 'wh', 'gh', 'ck', 'ng', 'qu')
_RESTANO_A_SINISTRA = ('ck', 'ng', 'gh')       # "back-ing", "sing-er", "laugh-ing"


def _nuclei_inglesi(p):
    """Posizioni (inizio, fine) dei gruppi di vocali che si cantano, in una parola inglese minuscola."""
    gruppi = [(m.start(), m.end()) for m in re.finditer(r'[aeiou]+|(?<=[^aeiou])y|y(?=[^aeiou]|$)', p)]
    # "y" all'inizio è una consonante ("you", "yes")
    gruppi = [g for g in gruppi if not (g[0] == 0 and p[0] == 'y' and len(p) > 1 and p[1] in 'aeiou')]
    if len(gruppi) < 2:
        return gruppi
    ult = gruppi[-1]
    coda = p[ult[0]:]
    prima = p[:ult[0]]
    # "-le" dopo consonante si canta ("lit-tle", "ta-ble")
    if coda == 'e' and re.search(r'[^aeiouy]l$', prima):
        return gruppi
    # "e" muta in fondo ("time", "love", "there")
    if coda == 'e':
        return gruppi[:-1]
    # "-es" muto, tranne dopo s, z, x, ch, sh, ge, ce ("wish-es", "kiss-es", "chang-es")
    if coda == 'es' and not re.search(r'(s|z|x|ch|sh|g|c)$', prima):
        return gruppi[:-1]
    # "-ed" muto, tranne dopo t e d ("want-ed", "need-ed")
    if coda == 'ed' and not re.search(r'[td]$', prima):
        return gruppi[:-1]
    return gruppi


def _taglia_inglese(p):
    """Divide sui gruppi di vocali: una consonante va con la sillaba dopo, due o più si dividono."""
    nuclei = _nuclei_inglesi(p)
    if len(nuclei) < 2:
        return [p]
    tagli = []
    for (a0, a1), (b0, b1) in zip(nuclei, nuclei[1:]):
        cons = p[a1:b0]
        if not cons:                       # due vocali che si cantano separate ("re-al" non lo sappiamo: stanno insieme)
            tagli.append(b0)
        elif len(cons) == 1:
            tagli.append(a1)
        else:
            k = 1
            if cons[:2] in _RESTANO_A_SINISTRA:
                k = 2
            elif cons[-2:] in _DIGRAMMI and len(cons) == 2:
                k = 0                      # "fa-ther", "mo-ther"
            elif re.match(r'[bcdfgkpt][lr]$', cons[-2:]) and len(cons) == 2:
                k = 0                      # "a-pril", "se-cret"
            tagli.append(a1 + k)
    parti, ini = [], 0
    for t in tagli:
        if ini < t < len(p):
            parti.append(p[ini:t])
            ini = t
    parti.append(p[ini:])
    return parti


def _quante_cantate(p):
    return max(1, len(_nuclei_inglesi(p)))


def _sillabe_inglesi(corpo, syl):
    low = corpo.lower()
    if not re.fullmatch(r"[a-z']+", low):
        return None
    attese = _quante_cantate(low.replace("'", ''))
    if attese == 1:
        return [corpo]
    parti = syl.inserted(corpo, hyphen='\x00').split('\x00') if syl else [corpo]
    # pezzi senza vocale cantata si attaccano al precedente
    if len(parti) > 1:
        unite = [parti[0]]
        for x in parti[1:]:
            if not re.search(r'[aeiouy]', x.lower()) or (x.lower() in ('e', 'es', 'ed') and len(unite)):
                unite[-1] += x
            else:
                unite.append(x)
        parti = unite
    if len(parti) == attese:
        return parti
    # pyphen non è d'accordo con il canto: divido io, rispettando maiuscole e apostrofi
    tagli = _taglia_inglese(low)
    out, i = [], 0
    for t in tagli:
        out.append(corpo[i:i + len(t)])
        i += len(t)
    return out if ''.join(out) == corpo and len(out) > 1 else parti


# ------------------------------------------------------------------ tutte le lingue
def sillabe(parola, lingua):
    """'sottovoce' -> ['sot','to','vo','ce'] (punteggiatura attaccata alla prima e all'ultima)."""
    m = re.match(r'^(\W*)(.*?)(\W*)$', parola, re.U)
    pre, corpo, post = m.group(1), m.group(2), m.group(3)
    if not corpo:
        return [parola]
    syl = sillabatore(lingua)
    import scritture
    parti = scritture.sillabe_asiatiche(corpo)     # giapponese, cinese, coreano: una per carattere o blocco
    if lingua == 'en' and not parti:
        parti = _sillabe_inglesi(corpo, syl)
    if not parti:
        if syl and len(corpo) > 3:
            parti = syl.inserted(corpo, hyphen='\x00').split('\x00')
        if not parti or len(parti) == 1:
            # di riserva: una sillaba per gruppo di vocali
            parti = re.findall(r'[^' + VOCALI + r']*[' + VOCALI + r']+(?:[^' + VOCALI + r']*$)?', corpo, re.I) or [corpo]
            if ''.join(parti) != corpo:
                parti = [corpo]
    parti = list(parti)
    # italiano, spagnolo, portoghese: pyphen non stacca mai una vocale sola all'inizio ("amo-re" -> "a-mo-re")
    if lingua in ('it', 'es', 'pt') and re.match(r'^[aeiouàèéìòóù][bcdfglmnprstvz][aeiouàèéìòóù]', parti[0], re.I):
        parti[0:1] = [parti[0][0], parti[0][1:]]
    parti[0] = pre + parti[0]
    parti[-1] = parti[-1] + post
    return parti
